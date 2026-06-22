"""
Day 3: REST + WebSocket API wrapping the Day 2 LoadGenerator.

Routes:
  POST /tests              -> create + start a test, returns {test_id}
  POST /tests/{id}/stop    -> request graceful stop of a running test
  GET  /tests/{id}         -> current status + latest metrics (TestSummary)
  WS   /ws/tests/{id}      -> live MetricSnapshot messages every ~500ms

Background task pattern:
-------------------------
POST /tests must return immediately with a test_id — it must NOT block
until the test finishes (a load test can run up to 120 seconds). We
achieve this with asyncio.create_task(), which schedules the test to run
concongruently with the rest of the FastAPI event loop. A second
background task per test handles broadcasting snapshots over the
WebSocket every 500ms while the first task is still running.
"""

from __future__ import annotations

import asyncio
import logging

from fastapi import APIRouter, HTTPException, WebSocket, WebSocketDisconnect
from pydantic import ValidationError

from app.models import MetricSnapshot, StatusMessage, TestConfig, TestState, TestSummary
from app.state import TestSession, connections, sessions

logger = logging.getLogger("loadblast")

router = APIRouter()

SNAPSHOT_INTERVAL_SECONDS = 0.5


async def _broadcast_loop(session: TestSession) -> None:
    """Pushes a MetricSnapshot to all connected WebSocket clients every
    SNAPSHOT_INTERVAL_SECONDS, until the test's run task completes."""
    while session.task is not None and not session.task.done():
        snap = session.generator.metrics.snapshot()
        message = MetricSnapshot(test_id=session.test_id, **snap)
        await connections.broadcast(session.test_id, message.model_dump())
        await asyncio.sleep(SNAPSHOT_INTERVAL_SECONDS)


async def _run_session(session: TestSession) -> None:
    """Drives a session through its full lifecycle: running -> terminal state."""
    session.state = TestState.RUNNING
    await connections.broadcast(
        session.test_id,
        StatusMessage(test_id=session.test_id, state=TestState.RUNNING).model_dump(),
    )

    broadcaster = asyncio.create_task(_broadcast_loop(session))

    try:
        await session.generator.run()
        # If stop() was called, generator.run() still returns normally
        # (workers exit their loop), so we check the stop flag to decide
        # the final state.
        if session.generator._stop_event.is_set():
            session.state = TestState.STOPPED
        else:
            session.state = TestState.COMPLETED
    except Exception as exc:  # a single bad request is caught inside the
        # worker already; this guards against unexpected generator-level
        # failures (e.g. bad event loop state) so the session always
        # reaches a terminal status instead of hanging forever.
        logger.exception("Load test %s failed", session.test_id)
        session.state = TestState.ERROR
        session.error_detail = str(exc)
    finally:
        broadcaster.cancel()
        # Send one final snapshot + status so the frontend gets the
        # exact final numbers, not whatever the last 500ms tick had.
        final_snap = session.generator.metrics.snapshot()
        await connections.broadcast(
            session.test_id,
            MetricSnapshot(test_id=session.test_id, **final_snap).model_dump(),
        )
        await connections.broadcast(
            session.test_id,
            StatusMessage(
                test_id=session.test_id,
                state=session.state,
                detail=session.error_detail,
            ).model_dump(),
        )


@router.post("/tests")
async def create_test(config: TestConfig) -> dict:
    """Validate config, start the test as a background task, return immediately."""
    session = sessions.create(config)
    session.task = asyncio.create_task(_run_session(session))
    return {"test_id": session.test_id, "state": session.state.value}


@router.post("/tests/{test_id}/stop")
async def stop_test(test_id: str) -> dict:
    session = sessions.get(test_id)
    if session is None:
        raise HTTPException(status_code=404, detail="test_id not found")
    if session.state != TestState.RUNNING:
        return {"test_id": test_id, "state": session.state.value, "detail": "test is not running"}
    session.generator.stop()
    return {"test_id": test_id, "state": "stopping"}


@router.get("/tests/{test_id}", response_model=TestSummary)
async def get_test(test_id: str) -> TestSummary:
    session = sessions.get(test_id)
    if session is None:
        raise HTTPException(status_code=404, detail="test_id not found")
    snap = session.generator.metrics.snapshot()
    return TestSummary(
        test_id=session.test_id,
        state=session.state,
        config=session.config,
        elapsed_s=snap["elapsed_s"],
        total_requests=snap["total_requests"],
        total_errors=session.generator.metrics.total_errors,
        rps=snap["rps"],
        p50_ms=snap["p50_ms"],
        p90_ms=snap["p90_ms"],
        p99_ms=snap["p99_ms"],
        error_rate=snap["error_rate"],
    )


@router.websocket("/ws/tests/{test_id}")
async def websocket_test_stream(websocket: WebSocket, test_id: str) -> None:
    session = sessions.get(test_id)
    if session is None:
        await websocket.close(code=4404, reason="test_id not found")
        return

    await connections.connect(test_id, websocket)

    # Send an immediate snapshot on connect so a client that joins
    # mid-test isn't staring at a blank chart for 500ms.
    snap = session.generator.metrics.snapshot()
    await websocket.send_json(MetricSnapshot(test_id=test_id, **snap).model_dump())
    await websocket.send_json(
        StatusMessage(test_id=test_id, state=session.state).model_dump()
    )

    try:
        # We don't expect incoming messages, but we must keep awaiting
        # receive() to detect disconnects — otherwise a closed socket
        # would only be noticed when we next tried to send to it.
        while True:
            await websocket.receive_text()
    except WebSocketDisconnect:
        pass
    finally:
        connections.disconnect(test_id, websocket)
