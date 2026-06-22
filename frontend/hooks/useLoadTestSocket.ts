"use client";

/**
 * useLoadTestSocket
 * ------------------
 * Owns the WebSocket connection for a single running test and exposes its
 * state via a single useReducer, rather than several useState calls.
 *
 * WHY A REDUCER INSTEAD OF SCATTERED useState:
 * Every incoming WebSocket message needs to update several pieces of
 * state together and consistently — the latest snapshot, the rolling
 * history array the chart reads from, and the test's lifecycle state.
 * With separate useState calls, a fast burst of messages (every 500ms,
 * but bursts can still overlap with React's batching boundaries) risks
 * those pieces of state drifting out of sync with each other — e.g. the
 * chart history updating but the "current state" badge lagging behind
 * on a stale render. A single reducer makes every update atomic: one
 * dispatch, one consistent next state, computed from the previous state
 * in one place.
 *
 * WHY history IS APPENDED HERE, NOT IN THE CHART COMPONENT:
 * The chart component should be a pure rendering of an array — it
 * shouldn't need to know anything about WebSockets, reconnects, or
 * message types. Building the array here keeps that separation clean.
 */

import { useCallback, useEffect, useReducer, useRef } from "react";
import { wsUrlForTest } from "@/lib/api";
import type {
  LoadTestWsMessage,
  MetricSnapshotMessage,
  TestState,
} from "@/types/loadtest";

export interface ChartPoint {
  elapsed_s: number;
  rps: number;
  p50_ms: number;
  p90_ms: number;
  p99_ms: number;
}

interface SocketState {
  connectionStatus: "idle" | "connecting" | "open" | "closed" | "error";
  testState: TestState | null;
  latest: MetricSnapshotMessage | null;
  history: ChartPoint[];
  errorDetail: string | null;
}

type Action =
  | { type: "CONNECTING" }
  | { type: "OPEN" }
  | { type: "MESSAGE"; payload: LoadTestWsMessage }
  | { type: "CLOSED" }
  | { type: "SOCKET_ERROR" }
  | { type: "RESET" };

const initialState: SocketState = {
  connectionStatus: "idle",
  testState: null,
  latest: null,
  history: [],
  errorDetail: null,
};

// Cap history length so a long-running test doesn't grow the chart's
// dataset unboundedly — a sliding window is plenty for a live view.
const MAX_HISTORY_POINTS = 240; // ~2 minutes at 500ms intervals

function reducer(state: SocketState, action: Action): SocketState {
  switch (action.type) {
    case "CONNECTING":
      return { ...initialState, connectionStatus: "connecting" };

    case "OPEN":
      return { ...state, connectionStatus: "open" };

    case "MESSAGE": {
      const msg = action.payload;
      if (msg.type === "snapshot") {
        const point: ChartPoint = {
          elapsed_s: msg.elapsed_s,
          rps: msg.rps,
          p50_ms: msg.p50_ms,
          p90_ms: msg.p90_ms,
          p99_ms: msg.p99_ms,
        };
        const nextHistory = [...state.history, point].slice(-MAX_HISTORY_POINTS);
        return { ...state, latest: msg, history: nextHistory };
      }
      // status message
      return {
        ...state,
        testState: msg.state,
        errorDetail: msg.detail ?? null,
      };
    }

    case "CLOSED":
      return { ...state, connectionStatus: "closed" };

    case "SOCKET_ERROR":
      return { ...state, connectionStatus: "error" };

    case "RESET":
      return initialState;

    default:
      return state;
  }
}

export function useLoadTestSocket(testId: string | null) {
  const [state, dispatch] = useReducer(reducer, initialState);
  const socketRef = useRef<WebSocket | null>(null);

  useEffect(() => {
    if (!testId) {
      dispatch({ type: "RESET" });
      return;
    }

    dispatch({ type: "CONNECTING" });
    const ws = new WebSocket(wsUrlForTest(testId));
    socketRef.current = ws;

    ws.onopen = () => dispatch({ type: "OPEN" });

    ws.onmessage = (event) => {
      try {
        const parsed: LoadTestWsMessage = JSON.parse(event.data);
        dispatch({ type: "MESSAGE", payload: parsed });
      } catch {
        // Malformed message — ignore rather than crash the UI.
      }
    };

    ws.onerror = () => dispatch({ type: "SOCKET_ERROR" });
    ws.onclose = () => dispatch({ type: "CLOSED" });

    // Cleanup: always close the socket when testId changes or the
    // component unmounts, so we never leak connections.
    return () => {
      ws.close();
      socketRef.current = null;
    };
  }, [testId]);

  const isTerminal =
    state.testState === "completed" ||
    state.testState === "stopped" ||
    state.testState === "error";

  return {
    connectionStatus: state.connectionStatus,
    testState: state.testState,
    latest: state.latest,
    history: state.history,
    errorDetail: state.errorDetail,
    isTerminal,
  };
}
