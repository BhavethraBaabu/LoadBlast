"use client";

import type { MetricSnapshotMessage } from "@/types/loadtest";

interface Props {
  snapshot: MetricSnapshotMessage | null;
}

export function PercentileCards({ snapshot }: Props) {
  const cards = [
    { label: "rps", value: snapshot ? snapshot.rps.toFixed(1) : "—", unit: "req/s" },
    { label: "p50", value: snapshot ? snapshot.p50_ms.toFixed(0) : "—", unit: "ms" },
    { label: "p90", value: snapshot ? snapshot.p90_ms.toFixed(0) : "—", unit: "ms" },
    { label: "p99", value: snapshot ? snapshot.p99_ms.toFixed(0) : "—", unit: "ms" },
    {
      label: "errors",
      value: snapshot ? (snapshot.error_rate * 100).toFixed(1) : "—",
      unit: "%",
      warn: snapshot ? snapshot.error_rate > 0 : false,
    },
    {
      label: "active",
      value: snapshot ? String(snapshot.active_requests) : "—",
      unit: "reqs",
    },
  ];

  return (
    <div className="stat-grid">
      {cards.map((card) => (
        <div key={card.label} className="stat-card">
          <div className="stat-label">{card.label}</div>
          <div className={`stat-value ${card.warn ? "stat-warn" : ""}`}>
            {card.value}
            <span className="stat-unit">{card.unit}</span>
          </div>
        </div>
      ))}
    </div>
  );
}
