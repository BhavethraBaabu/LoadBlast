"""
Day 2 stop-gate script.

Run this directly to verify the LoadGenerator + MetricsAggregator work
correctly BEFORE wiring them into FastAPI routes or a WebSocket.

Usage:
    python -m app.run_test
    python -m app.run_test --url https://httpbin.org/delay/1 --concurrency 50 --duration 10
    python -m app.run_test --url https://httpbin.org/get --concurrency 20 --duration 5 --ramp-up 3

What "correct" looks like:
    - RPS should roughly track concurrency / average_latency_seconds
    - p50 <= p90 <= p99 always (sorted percentiles, sanity check)
    - error_rate should be 0.0 against a stable public endpoint
    - Ctrl+C should stop cleanly within ~1 second, no hanging tasks,
      no unhandled exceptions printed
"""

from __future__ import annotations

import argparse
import asyncio
import sys

from app.load_generator import LoadGenerator, LoadTestParams


async def main() -> None:
    parser = argparse.ArgumentParser(description="LoadBlast Day 2 CLI test")
    parser.add_argument("--url", default="https://httpbin.org/delay/1")
    parser.add_argument("--method", default="GET")
    parser.add_argument("--concurrency", type=int, default=50)
    parser.add_argument("--duration", type=int, default=10)
    parser.add_argument("--ramp-up", type=int, default=0)
    args = parser.parse_args()

    params = LoadTestParams(
        target_url=args.url,
        method=args.method,
        concurrency=args.concurrency,
        duration_seconds=args.duration,
        ramp_up_seconds=args.ramp_up,
    )

    generator = LoadGenerator(params)

    print(f"Starting load test:")
    print(f"  target_url   = {params.target_url}")
    print(f"  method       = {params.method}")
    print(f"  concurrency  = {params.concurrency}")
    print(f"  duration     = {params.duration_seconds}s")
    print(f"  ramp_up      = {params.ramp_up_seconds}s")
    print()

    run_task = asyncio.create_task(generator.run())

    # Print a live snapshot once per second while the test runs.
    try:
        while not run_task.done():
            await asyncio.sleep(1)
            s = generator.metrics.snapshot()
            print(
                f"[{s['elapsed_s']:>5.1f}s] "
                f"rps={s['rps']:>7.2f}  "
                f"p50={s['p50_ms']:>7.1f}ms  "
                f"p90={s['p90_ms']:>7.1f}ms  "
                f"p99={s['p99_ms']:>7.1f}ms  "
                f"errors={s['error_rate']*100:>5.1f}%  "
                f"total={s['total_requests']:>5}  "
                f"active={s['active_requests']:>3}"
            )
    except KeyboardInterrupt:
        print("\nStopping early (Ctrl+C received)...")
        generator.stop()

    await run_task

    final = generator.metrics.snapshot()
    print()
    print("=== Final results ===")
    print(f"  total_requests = {final['total_requests']}")
    print(f"  errors         = {final['error_rate']*100:.1f}%")
    print(f"  rps            = {final['rps']}")
    print(f"  p50            = {final['p50_ms']}ms")
    print(f"  p90            = {final['p90_ms']}ms")
    print(f"  p99            = {final['p99_ms']}ms")

    # Sanity check: percentiles should be monotonically non-decreasing
    assert final["p50_ms"] <= final["p90_ms"] <= final["p99_ms"], (
        "Percentile sanity check failed — p50 <= p90 <= p99 should always hold"
    )
    print("\n✓ Percentile sanity check passed (p50 <= p90 <= p99)")


if __name__ == "__main__":
    try:
        asyncio.run(main())
    except KeyboardInterrupt:
        sys.exit(0)
