"""
In-process state for active/completed tests.

Scope decision: in-memory only, no database. State is lost on server
restart. This is fine for a single-process demo tool — documented as a
named tradeoff in the README. The obvious upgrade path is swapping this
dict for a SQLite-backed store without touching the route handlers,
since they only interact with this module's functions.
"""

from __future__ import annotations

import asyncio
import uuid
from dataclasses import dataclass, field

from fastapi import WebSocket

from app.load_generator import LoadGenerator, LoadTestParams
from app.models import TestConfig, TestState


@dataclass
class TestSession:
    test_id: str
    config: TestConfig
    generator: LoadGenerator
    state: TestState = TestState.PENDING
    task: asyncio.Task | None = None
    error_detail: str | None = None


class ConnectionManager:
    """Tracks WebSocket clients per test_id and broadcasts messages to them."""

    def __init__(self) -> None:
        self._connections: dict[str, set[WebSocket]] = {}

    async def connect(self, test_id: str, websocket: WebSocket) -> None:
        await websocket.accept()
        self._connections.setdefault(test_id, set()).add(websocket)

    def disconnect(self, test_id: str, websocket: WebSocket) -> None:
        if test_id in self._connections:
            self._connections[test_id].discard(websocket)
            if not self._connections[test_id]:
                del self._connections[test_id]

    async def broadcast(self, test_id: str, message: dict) -> None:
        """Send `message` to every client watching this test_id.

        Dead connections are pruned silently — a client disconnecting
        mid-test must not crash the broadcast loop for everyone else.
        """
        for ws in list(self._connections.get(test_id, [])):
            try:
                await ws.send_json(message)
            except Exception:
                self.disconnect(test_id, ws)


class SessionStore:
    """Holds all TestSession objects in memory, keyed by test_id."""

    def __init__(self) -> None:
        self._sessions: dict[str, TestSession] = {}

    def create(self, config: TestConfig) -> TestSession:
        test_id = uuid.uuid4().hex[:12]
        params = LoadTestParams(
            target_url=config.target_url,
            method=config.method.value,
            concurrency=config.concurrency,
            duration_seconds=config.duration_seconds,
            ramp_up_seconds=config.ramp_up_seconds,
            request_timeout_seconds=config.request_timeout_seconds,
        )
        session = TestSession(
            test_id=test_id,
            config=config,
            generator=LoadGenerator(params),
        )
        self._sessions[test_id] = session
        return session

    def get(self, test_id: str) -> TestSession | None:
        return self._sessions.get(test_id)


# Module-level singletons — fine for a single-process app (see PRD 3.2).
sessions = SessionStore()
connections = ConnectionManager()
