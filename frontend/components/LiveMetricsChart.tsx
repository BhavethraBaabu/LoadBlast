"use client";

import {
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
  CartesianGrid,
} from "recharts";
import type { ChartPoint } from "@/hooks/useLoadTestSocket";

interface Props {
  history: ChartPoint[];
}

function CustomTooltip({ active, payload, label }: any) {
  if (!active || !payload || !payload.length) return null;
  return (
    <div className="chart-tooltip">
      <div className="chart-tooltip-time">{Number(label).toFixed(1)}s</div>
      {payload.map((entry: any) => (
        <div key={entry.dataKey} className="chart-tooltip-row">
          <span style={{ color: entry.color }}>{entry.name}</span>
          <span>
            {entry.value.toFixed(1)}
            {entry.dataKey === "rps" ? " req/s" : "ms"}
          </span>
        </div>
      ))}
    </div>
  );
}

export function LiveMetricsChart({ history }: Props) {
  if (history.length === 0) {
    return (
      <div className="chart-empty">
        <span>waiting for first data point…</span>
      </div>
    );
  }

  return (
    <ResponsiveContainer width="100%" height={280}>
      <LineChart data={history} margin={{ top: 8, right: 12, bottom: 0, left: -8 }}>
        <CartesianGrid stroke="#1f2926" strokeDasharray="3 3" vertical={false} />
        <XAxis
          dataKey="elapsed_s"
          stroke="#7a8a82"
          fontSize={11}
          fontFamily="var(--font-mono)"
          tickFormatter={(v: number) => `${v.toFixed(0)}s`}
          tickLine={false}
        />
        <YAxis
          stroke="#7a8a82"
          fontSize={11}
          fontFamily="var(--font-mono)"
          tickLine={false}
          width={48}
        />
        <Tooltip content={<CustomTooltip />} />
        <Line
          type="monotone"
          dataKey="rps"
          name="rps"
          stroke="#4ade80"
          strokeWidth={2}
          dot={false}
          isAnimationActive={false}
        />
        <Line
          type="monotone"
          dataKey="p90_ms"
          name="p90 latency"
          stroke="#fbbf24"
          strokeWidth={1.5}
          dot={false}
          isAnimationActive={false}
        />
      </LineChart>
    </ResponsiveContainer>
  );
}
