"use client";

import type { TestState } from "@/types/loadtest";

interface Props {
  testId: string | null;
  testState: TestState | null;
  connectionStatus: "idle" | "connecting" | "open" | "closed" | "error";
  errorDetail: string | null;
  onStop: () => void;
  stopping: boolean;
}

const STATE_LABEL: Record<TestState, string> = {
  pending: "starting…",
  running: "running",
  completed: "completed",
  stopped: "stopped",
  error: "error",
};

const STATE_CLASS: Record<TestState, string> = {
  pending: "badge-pending",
  running: "badge-running",
  completed: "badge-completed",
  stopped: "badge-stopped",
  error: "badge-error",
};

export function TestStatusBar({
  testId,
  testState,
  connectionStatus,
  errorDetail,
  onStop,
  stopping,
}: Props) {
  if (!testId) return null;

  return (
    <div className="status-bar">
      <div className="status-bar-left">
        <span className={`badge ${testState ? STATE_CLASS[testState] : "badge-pending"}`}>
          ● {testState ? STATE_LABEL[testState] : "connecting…"}
        </span>
        <span className="status-bar-id">id: {testId}</span>
        {connectionStatus === "error" && (
          <span className="status-bar-warn">socket error — retry by restarting the test</span>
        )}
      </div>

      {testState === "running" && (
        <button onClick={onStop} disabled={stopping} className="stop-button">
          {stopping ? "stopping…" : "stop test"}
        </button>
      )}

      {errorDetail && <div className="status-bar-error">{errorDetail}</div>}
    </div>
  );
}
