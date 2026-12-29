"use client";

import {
  Bar,
  CartesianGrid,
  ComposedChart,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { formatCompactIDR, formatIDR } from "@/lib/format";
import type { DashboardViewMode, TrendPoint } from "@/lib/types";

interface TooltipPayloadEntry {
  name?: string;
  value?: number;
  color?: string;
}

function CustomChartTooltip({
  active,
  payload,
  label,
}: {
  active?: boolean;
  payload?: readonly TooltipPayloadEntry[];
  label?: string;
}) {
  if (!active || !payload || payload.length === 0) return null;
  return (
    <div className="border-2 border-pink bg-ink p-3 text-xs shadow-[3px_3px_0_var(--plum)]">
      <p className="mb-1.5 font-label text-sm font-bold text-paper">{label}</p>
      <div className="space-y-1">
        {payload.map((entry, idx) => (
          <div key={idx} className="flex items-center justify-between gap-4">
            <span className="flex items-center gap-1.5 text-muted-foreground">
              <span
                className="h-2 w-2"
                style={{ backgroundColor: entry.color ?? "var(--paper)" }}
              />
              {entry.name}
            </span>
            <span className="font-bold text-paper tabular-nums">
              {formatIDR(Number(entry.value ?? 0))}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

export function TrendChartContent({
  data,
  viewMode,
}: {
  data: readonly TrendPoint[];
  viewMode: DashboardViewMode;
}) {
  return (
    <div>
      <h3 className="font-display text-[11px] leading-relaxed text-paper">
        {viewMode === "normalized"
          ? "6-month normalized p&l"
          : "6-month cash flow"}
      </h3>
      <div className="mt-2 mb-3 flex flex-wrap items-center gap-4 text-xs text-muted-foreground">
        <span className="flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 bg-cyan" />
          Fahrin net
        </span>
        <span className="flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 bg-pink" />
          Karmel net
        </span>
        <span className="flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 bg-sun" />
          Personal spend
        </span>
      </div>

      <div className="h-[220px] w-full">
        <ResponsiveContainer width="100%" height="100%">
          <ComposedChart
            data={[...data]}
            margin={{ top: 8, right: 6, left: -8, bottom: 0 }}
          >
            <CartesianGrid
              strokeDasharray="2 4"
              stroke="var(--line)"
              vertical={false}
            />
            <XAxis
              dataKey="monthLabel"
              tick={{ fill: "var(--dim)", fontSize: 12 }}
              axisLine={{ stroke: "var(--line)" }}
              tickLine={false}
            />
            <YAxis
              tickFormatter={(value: number) => formatCompactIDR(value)}
              tick={{ fill: "var(--dim)", fontSize: 12 }}
              axisLine={false}
              tickLine={false}
              width={58}
            />
            <Tooltip
              cursor={{ fill: "var(--panel-raised)" }}
              content={<CustomChartTooltip />}
            />
            <Bar
              dataKey="fahrinNet"
              name="Fahrin net"
              fill="var(--cyan)"
              maxBarSize={18}
            />
            <Bar
              dataKey="karmelNet"
              name="Karmel net"
              fill="var(--pink)"
              maxBarSize={18}
            />
            <Line
              type="linear"
              dataKey="personalSpend"
              name="Personal spend"
              stroke="var(--sun)"
              strokeWidth={3}
              dot={{ r: 3, fill: "var(--sun)", strokeWidth: 0 }}
              activeDot={{ r: 5 }}
            />
          </ComposedChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}
