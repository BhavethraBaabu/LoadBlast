"use client";

import type { MetricSnapshotMessage, TestState } from "@/types/loadtest";

interface Props {
  testState: TestState | null;
  snapshot: MetricSnapshotMessage | null;
}

export function SummaryCard({ testState, snapshot }: Props) {
  if (!snapshot) return null;
  if (testState !== "completed" && testState !== "stopped") return null;

  return (
    <div className="summary-card">
      <div className="summary-card-title">
        {testState === "completed" ? "test completed" : "test stopped early"}
      </div>
      <div className="summary-grid">
        <div>
          <span className="summary-label">total requests</span>
          <span className="summary-value">{snapshot.total_requests}</span>
        </div>
        <div>
          <span className="summary-label">duration</span>
          <span className="summary-value">{snapshot.elapsed_s.toFixed(1)}s</span>
        </div>
        <div>
          <span className="summary-label">avg rps</span>
          <span className="summary-value">{snapshot.rps.toFixed(1)}</span>
        </div>
        <div>
          <span className="summary-label">error rate</span>
          <span className="summary-value">{(snapshot.error_rate * 100).toFixed(1)}%</span>
        </div>
        <div>
          <span className="summary-label">p50 / p90 / p99</span>
          <span className="summary-value">
            {snapshot.p50_ms.toFixed(0)} / {snapshot.p90_ms.toFixed(0)} / {snapshot.p99_ms.toFixed(0)} ms
          </span>
        </div>
      </div>
    </div>
  );
}
