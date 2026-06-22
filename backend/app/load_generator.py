"""
LoadGenerator: the core concurrency engine of LoadBlast.

WHY A SEMAPHORE:
-----------------
If we just fired off `concurrency` requests with asyncio.gather and let
each one immediately schedule its replacement, we'd have no real control
over how many requests are in flight at once — a slow target or a bug
could let hundreds of tasks pile up unbounded, which doesn't model
"50 concurrent users" in any meaningful way and can exhaust the client's
own connection pool or memory.

asyncio.Semaphore(concurrency) solves this directly: each worker task
must acquire the semaphore before sending a request, and releases it only
after the response (or error) comes back. That means at most `concurrency`
requests are ever in flight simultaneously — which is exactly the
behavior we want to simulate and exactly the number the metrics need to
report as "active_requests".

WHY WORKER TASKS INSTEAD OF "FIRE AND FORGET":
------------------------------------------------
Rather than spawning a brand new task per request, we run a fixed pool of
`concurrency` long-lived worker coroutines, each looping: acquire ->
request -> release -> repeat, until the deadline. This avoids the
overhead of creating/destroying thousands of asyncio Tasks for a
long-running test and makes ramp-up trivial to implement (see
`_ramp_factor`): we simply don't start a worker until its ramp-up moment
arrives, rather than dynamically resizing a semaphore mid-flight (which
asyncio.Semaphore doesn't support cleanly).

GRACEFUL CANCELLATION:
------------------------
`stop()` sets an asyncio.Event. Every worker checks this event on each
loop iteration and exits cleanly instead of being killed mid-request,
so an in-flight request is allowed to finish (or hit its own timeout)
rather than being abruptly cancelled, which keeps metrics accurate.
"""

from __future__ import annotations

import asyncio
import time
from dataclasses import dataclass

import httpx

from app.metrics import MetricsAggregator


@dataclass
class LoadTestParams:
    target_url: str
    method: str = "GET"
    concurrency: int = 10
    duration_seconds: int = 10
    ramp_up_seconds: int = 0
    request_timeout_seconds: float = 10.0


class LoadGenerator:
    """
    Drives concurrent HTTP requests at a target URL for a fixed duration,
    recording results into a MetricsAggregator as it goes.

    Usage:
        gen = LoadGenerator(params)
        await gen.run()                  # blocks until duration elapses
        gen.metrics.snapshot()           # current stats at any time
    """

    def __init__(self, params: LoadTestParams) -> None:
        self.params = params
        self.metrics = MetricsAggregator()
        self._stop_event = asyncio.Event()
        self._semaphore = asyncio.Semaphore(params.concurrency)
        self._start_time: float | None = None

    def stop(self) -> None:
        """Signal all workers to exit after their current iteration."""
        self._stop_event.set()

    def _deadline_reached(self) -> bool:
        assert self._start_time is not None
        return (time.monotonic() - self._start_time) >= self.params.duration_seconds

    def _ramp_unlocked_worker_count(self) -> int:
        """
        How many of the `concurrency` workers are allowed to be active
        right now, given ramp_up_seconds. Linear ramp from 1 -> concurrency.
        """
        if self.params.ramp_up_seconds <= 0:
            return self.params.concurrency
        assert self._start_time is not None
        elapsed = time.monotonic() - self._start_time
        if elapsed >= self.params.ramp_up_seconds:
            return self.params.concurrency
        fraction = elapsed / self.params.ramp_up_seconds
        unlocked = max(1, int(fraction * self.params.concurrency))
        return unlocked

    async def _worker(self, worker_index: int, client: httpx.AsyncClient) -> None:
        """
        One persistent worker. Loops until stopped or the deadline passes.
        `worker_index` lets us hold ramp-up workers back until their
        unlock time, without resizing the semaphore.
        """
        while not self._stop_event.is_set() and not self._deadline_reached():
            # Ramp-up gate: higher-indexed workers wait until enough time
            # has passed for them to be "unlocked".
            if worker_index >= self._ramp_unlocked_worker_count():
                await asyncio.sleep(0.1)
                continue

            async with self._semaphore:
                self.metrics.active_requests += 1
                started = time.monotonic()
                try:
                    response = await client.request(
                        self.params.method,
                        self.params.target_url,
                        timeout=self.params.request_timeout_seconds,
                    )
                    latency_ms = (time.monotonic() - started) * 1000
                    success = response.status_code < 400
                    self.metrics.record(latency_ms, success)
                except (httpx.TimeoutException, httpx.TransportError, httpx.HTTPError):
                    # Network errors / timeouts count as failed requests,
                    # not crashes — a single bad request must never take
                    # down the whole test loop.
                    latency_ms = (time.monotonic() - started) * 1000
                    self.metrics.record(latency_ms, success=False)
                finally:
                    self.metrics.active_requests -= 1

    async def run(self) -> None:
        """Run the full test: spin up `concurrency` workers and wait for completion."""
        self._start_time = time.monotonic()
        self.metrics = MetricsAggregator()  # fresh aggregator for this run

        limits = httpx.Limits(
            max_connections=self.params.concurrency * 2,
            max_keepalive_connections=self.params.concurrency,
        )
        async with httpx.AsyncClient(limits=limits, follow_redirects=True) as client:
            workers = [
                asyncio.create_task(self._worker(i, client))
                for i in range(self.params.concurrency)
            ]
            await asyncio.gather(*workers, return_exceptions=True)
