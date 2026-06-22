"""
MetricsAggregator: turns a stream of per-request results into the
numbers a load testing dashboard actually needs — RPS, latency
percentiles, and error rate.

Why percentiles instead of average latency?
---------------------------------------------
Average latency hides the experience of your slowest users. If 99 requests
take 20ms and 1 request takes 2000ms, the average (~40ms) looks fine, but
p99 (2000ms) tells you something is badly wrong for 1% of traffic. p99 is
the standard "tail latency" signal used in real perf/SRE work because it
reflects what your worst-served users actually experience — averages get
washed out by the bulk of fast requests.

How percentiles are calculated here:
---------------------------------------------
We keep every individual request's latency in a list, sort it, and index
into the sorted list at the appropriate fraction. This is the "nearest-rank"
method:
    index = ceil(p / 100 * N) - 1   (clamped into [0, N-1])
This is recomputed fresh from the full sample on every snapshot — not
estimated incrementally — so it's always exactly correct for a single
process. (A streaming/incremental percentile estimator like t-digest
would be the production-scale answer if memory became a concern at very
high request volumes; not needed at the scale this tool targets.)
"""

from __future__ import annotations

import math
import time
from dataclasses import dataclass, field


@dataclass
class RequestResult:
    """One completed request's outcome."""

    latency_ms: float
    success: bool
    timestamp: float = field(default_factory=time.monotonic)


def _percentile(sorted_values: list[float], pct: float) -> float:
    """Nearest-rank percentile from an already-sorted list."""
    n = len(sorted_values)
    if n == 0:
        return 0.0
    idx = math.ceil(pct / 100 * n) - 1
    idx = max(0, min(idx, n - 1))
    return sorted_values[idx]


class MetricsAggregator:
    """
    Accumulates RequestResults for one test run and computes live stats.

    Concurrency note: this is mutated only from coroutines running on the
    same asyncio event loop (no OS threads involved), so plain list
    appends are safe — a list.append() is not a yield point, so no two
    coroutines can interleave in the middle of it.
    """

    def __init__(self) -> None:
        self._results: list[RequestResult] = []
        self._start_time = time.monotonic()
        self.active_requests = 0

    def record(self, latency_ms: float, success: bool) -> None:
        self._results.append(RequestResult(latency_ms=latency_ms, success=success))

    def snapshot(self) -> dict:
        """Compute current stats from all results so far."""
        elapsed = max(time.monotonic() - self._start_time, 1e-6)
        total = len(self._results)
        errors = sum(1 for r in self._results if not r.success)

        latencies = sorted(r.latency_ms for r in self._results)

        return {
            "elapsed_s": round(elapsed, 2),
            "rps": round(total / elapsed, 2),
            "p50_ms": round(_percentile(latencies, 50), 2),
            "p90_ms": round(_percentile(latencies, 90), 2),
            "p99_ms": round(_percentile(latencies, 99), 2),
            "error_rate": round(errors / total, 4) if total else 0.0,
            "total_requests": total,
            "active_requests": self.active_requests,
        }

    @property
    def total_requests(self) -> int:
        return len(self._results)

    @property
    def total_errors(self) -> int:
        return sum(1 for r in self._results if not r.success)
