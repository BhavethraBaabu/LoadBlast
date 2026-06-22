/**
 * These types mirror backend/app/models.py exactly. If you change a field
 * on the Pydantic side, update it here too — this is the contract between
 * the two halves of the app.
 */

export type HttpMethod = "GET" | "POST" | "PUT" | "DELETE";

export type TestState =
  | "pending"
  | "running"
  | "completed"
  | "stopped"
  | "error";

export interface TestConfig {
  target_url: string;
  method: HttpMethod;
  concurrency: number;
  duration_seconds: number;
  ramp_up_seconds: number;
  request_timeout_seconds: number;
}

/** What POST /tests returns immediately (does not wait for the test to finish). */
export interface CreateTestResponse {
  test_id: string;
  state: TestState;
}

/** Broadcast over the WebSocket every ~500ms while a test runs. Mirrors MetricSnapshot. */
export interface MetricSnapshotMessage {
  type: "snapshot";
  test_id: string;
  elapsed_s: number;
  rps: number;
  p50_ms: number;
  p90_ms: number;
  p99_ms: number;
  error_rate: number;
  total_requests: number;
  active_requests: number;
}

/** Broadcast on state transitions. Mirrors StatusMessage. */
export interface StatusMessageEvent {
  type: "status";
  test_id: string;
  state: TestState;
  detail?: string | null;
}

/** Discriminated union — frontend code should switch on `.type`. */
export type LoadTestWsMessage = MetricSnapshotMessage | StatusMessageEvent;

/** Returned by GET /tests/{id}. Mirrors TestSummary. */
export interface TestSummary {
  test_id: string;
  state: TestState;
  config: TestConfig;
  elapsed_s: number;
  total_requests: number;
  total_errors: number;
  rps: number;
  p50_ms: number;
  p90_ms: number;
  p99_ms: number;
  error_rate: number;
}
