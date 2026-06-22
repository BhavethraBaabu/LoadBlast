"use client";

import { useEffect, useState } from "react";
import { API_BASE_URL, checkHealth } from "@/lib/api";

type Status = "checking" | "ok" | "down";

export default function HomePage() {
  const [status, setStatus] = useState<Status>("checking");
  const [service, setService] = useState<string | null>(null);
  const [lastChecked, setLastChecked] = useState<string | null>(null);

  async function runCheck() {
    setStatus("checking");
    try {
      const data = await checkHealth();
      setService(data.service);
      setStatus("ok");
    } catch {
      setStatus("down");
    } finally {
      setLastChecked(new Date().toLocaleTimeString());
    }
  }

  useEffect(() => {
    runCheck();
  }, []);

  return (
    <main style={styles.main}>
      <div style={styles.scanline} aria-hidden />

      <div style={styles.header}>
        <div style={styles.logo}>
          <span style={styles.logoBracket}>[</span>
          LOADBLAST
          <span style={styles.logoBracket}>]</span>
        </div>
        <div style={styles.tagline}>browser-based load testing, in real time</div>
      </div>

      <div style={styles.panel}>
        <div style={styles.panelHeader}>
          <span style={styles.panelLabel}>SYSTEM CHECK</span>
          <span style={styles.panelDim}>day 1 — deploy pipeline</span>
        </div>

        <div style={styles.row}>
          <span style={styles.rowLabel}>frontend</span>
          <span style={styles.statusOk}>● online</span>
        </div>

        <div style={styles.row}>
          <span style={styles.rowLabel}>backend</span>
          <StatusBadge status={status} />
        </div>

        <div style={styles.row}>
          <span style={styles.rowLabel}>endpoint</span>
          <span style={styles.mono}>{API_BASE_URL}</span>
        </div>

        {service && (
          <div style={styles.row}>
            <span style={styles.rowLabel}>service id</span>
            <span style={styles.mono}>{service}</span>
          </div>
        )}

        {lastChecked && (
          <div style={styles.row}>
            <span style={styles.rowLabel}>last checked</span>
            <span style={styles.mono}>{lastChecked}</span>
          </div>
        )}

        <button style={styles.button} onClick={runCheck}>
          re-check connection
        </button>
      </div>

      {status === "down" && (
        <div style={styles.errorNote}>
          Can&apos;t reach the backend at <code>{API_BASE_URL}</code>. If
          you&apos;re running locally, make sure the FastAPI server is up
          (<code>uvicorn app.main:app --reload --port 8000</code>). If
          deployed, confirm <code>NEXT_PUBLIC_API_URL</code> is set
          correctly in Vercel and that CORS on the backend allows this
          origin.
        </div>
      )}

      <footer style={styles.footer}>
        FastAPI · asyncio · WebSockets · Next.js · TypeScript
      </footer>
    </main>
  );
}

function StatusBadge({ status }: { status: Status }) {
  if (status === "checking") {
    return <span style={styles.statusChecking}>● checking</span>;
  }
  if (status === "ok") {
    return <span style={styles.statusOk}>● online</span>;
  }
  return <span style={styles.statusDown}>● unreachable</span>;
}

const styles: Record<string, React.CSSProperties> = {
  main: {
    minHeight: "100vh",
    display: "flex",
    flexDirection: "column",
    alignItems: "center",
    justifyContent: "center",
    padding: "24px",
    position: "relative",
    overflow: "hidden",
  },
  scanline: {
    position: "absolute",
    inset: 0,
    pointerEvents: "none",
    backgroundImage:
      "repeating-linear-gradient(0deg, rgba(255,255,255,0.015) 0px, rgba(255,255,255,0.015) 1px, transparent 1px, transparent 3px)",
  },
  header: {
    textAlign: "center",
    marginBottom: "32px",
  },
  logo: {
    fontFamily: "var(--font-mono)",
    fontSize: "32px",
    fontWeight: 700,
    letterSpacing: "0.08em",
    color: "var(--text)",
  },
  logoBracket: {
    color: "var(--accent)",
  },
  tagline: {
    fontFamily: "var(--font-mono)",
    fontSize: "13px",
    color: "var(--text-dim)",
    marginTop: "8px",
  },
  panel: {
    background: "var(--bg-panel)",
    border: "1px solid var(--line)",
    borderRadius: "6px",
    padding: "24px",
    width: "100%",
    maxWidth: "440px",
    fontFamily: "var(--font-mono)",
  },
  panelHeader: {
    display: "flex",
    justifyContent: "space-between",
    alignItems: "baseline",
    marginBottom: "16px",
    paddingBottom: "12px",
    borderBottom: "1px solid var(--line)",
  },
  panelLabel: {
    fontSize: "12px",
    letterSpacing: "0.1em",
    color: "var(--text-dim)",
  },
  panelDim: {
    fontSize: "11px",
    color: "var(--text-dim)",
  },
  row: {
    display: "flex",
    justifyContent: "space-between",
    alignItems: "center",
    fontSize: "13px",
    padding: "8px 0",
  },
  rowLabel: {
    color: "var(--text-dim)",
  },
  mono: {
    fontFamily: "var(--font-mono)",
    fontSize: "12px",
    color: "var(--text)",
    wordBreak: "break-all",
    textAlign: "right",
    maxWidth: "260px",
  },
  statusOk: {
    color: "var(--accent)",
  },
  statusDown: {
    color: "var(--error)",
  },
  statusChecking: {
    color: "var(--warn)",
  },
  button: {
    marginTop: "20px",
    width: "100%",
    padding: "10px",
    background: "transparent",
    border: "1px solid var(--accent-dim)",
    borderRadius: "4px",
    color: "var(--accent)",
    fontSize: "12px",
    letterSpacing: "0.05em",
    cursor: "pointer",
  },
  errorNote: {
    marginTop: "20px",
    maxWidth: "440px",
    fontSize: "12px",
    lineHeight: 1.6,
    color: "var(--text-dim)",
    background: "var(--bg-panel)",
    border: "1px solid var(--line)",
    borderRadius: "6px",
    padding: "16px",
  },
  footer: {
    marginTop: "40px",
    fontSize: "11px",
    color: "var(--text-dim)",
    fontFamily: "var(--font-mono)",
    letterSpacing: "0.05em",
  },
};
