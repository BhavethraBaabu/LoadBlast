"use client";

import { useEffect, useState } from "react";
import { API_BASE_URL, checkHealth, createTest, stopTest } from "@/lib/api";
import { useLoadTestSocket } from "@/hooks/useLoadTestSocket";
import { TestConfigForm } from "@/components/TestConfigForm";
import { LiveMetricsChart } from "@/components/LiveMetricsChart";
import { PercentileCards } from "@/components/PercentileCards";
import { TestStatusBar } from "@/components/TestStatusBar";
import { SummaryCard } from "@/components/SummaryCard";
import type { TestConfig } from "@/types/loadtest";

type BackendStatus = "checking" | "ok" | "down";

export default function DashboardPage() {
  const [backendStatus, setBackendStatus] = useState<BackendStatus>("checking");
  const [testId, setTestId] = useState<string | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [stopping, setStopping] = useState(false);

  const {
    connectionStatus,
    testState,
    latest,
    history,
    errorDetail,
    isTerminal,
  } = useLoadTestSocket(testId);

  useEffect(() => {
    checkHealth()
      .then(() => setBackendStatus("ok"))
      .catch(() => setBackendStatus("down"));
  }, []);

  // Reset the "stopping" spinner once the test actually reaches a
  // terminal state, in case the stop request resolves before the
  // WebSocket confirms it.
  useEffect(() => {
    if (isTerminal) setStopping(false);
  }, [isTerminal]);

  async function handleStartTest(config: TestConfig) {
    setSubmitError(null);
    try {
      const res = await createTest(config);
      setTestId(res.test_id);
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : "Failed to start test");
    }
  }

  async function handleStop() {
    if (!testId) return;
    setStopping(true);
    try {
      await stopTest(testId);
    } catch {
      setStopping(false);
    }
  }

  function handleNewTest() {
    setTestId(null);
  }

  const isRunning = testId !== null && !isTerminal;

  return (
    <main className="page">
      <header className="page-header">
        <div className="logo">
          <span className="logo-bracket">[</span>
          LOADBLAST
          <span className="logo-bracket">]</span>
        </div>
        <div className="backend-pill" title={API_BASE_URL}>
          <span
            className={`dot ${
              backendStatus === "ok"
                ? "dot-ok"
                : backendStatus === "down"
                ? "dot-down"
                : "dot-checking"
            }`}
          />
          backend {backendStatus === "checking" ? "checking…" : backendStatus}
        </div>
      </header>

      {backendStatus === "down" && (
        <div className="banner-error">
          Can&apos;t reach the backend at <code>{API_BASE_URL}</code>. Confirm
          it&apos;s deployed and <code>NEXT_PUBLIC_API_URL</code> is set
          correctly, or that your local server is running on port 8000.
        </div>
      )}

      <div className="layout">
        <section className="panel config-panel">
          <div className="panel-title">configure test</div>
          <TestConfigForm onSubmit={handleStartTest} disabled={isRunning} />
          {submitError && <div className="form-error">{submitError}</div>}

          {!testId && (
            <p className="hint-block">
              Point this at any public HTTP endpoint. Localhost and private
              IPs are blocked as targets — try{" "}
              <code>https://httpbin.org/get</code> to start.
            </p>
          )}
        </section>

        <section className="panel results-panel">
          {!testId ? (
            <div className="empty-state">
              <span>no test running — configure one on the left to begin</span>
            </div>
          ) : (
            <>
              <TestStatusBar
                testId={testId}
                testState={testState}
                connectionStatus={connectionStatus}
                errorDetail={errorDetail}
                onStop={handleStop}
                stopping={stopping}
              />

              <PercentileCards snapshot={latest} />

              <div className="chart-wrap">
                <LiveMetricsChart history={history} />
              </div>

              <SummaryCard testState={testState} snapshot={latest} />

              {isTerminal && (
                <button className="secondary-button" onClick={handleNewTest}>
                  start a new test
                </button>
              )}
            </>
          )}
        </section>
      </div>

      <footer className="page-footer">
        FastAPI · asyncio · WebSockets · Next.js · TypeScript
      </footer>
    </main>
  );
}
