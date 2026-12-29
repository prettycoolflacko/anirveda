import Link from "next/link";
import { ArtSlot } from "@/components/art-slot";
import { formatIDR } from "@/lib/format";
import type { DashboardViewMode, MonthlySummary } from "@/lib/types";
import { cn } from "@/lib/utils";

export interface PropertyOverview {
  occupied: number;
  total: number;
  income: number;
  ops: number;
  net: number;
  opsNote: string;
}

interface OverviewContentProps {
  summary: MonthlySummary;
  viewMode: DashboardViewMode;
  monthLabel: string;
  fahrin: PropertyOverview;
  karmel: PropertyOverview;
  monthIsEmpty: boolean;
  mascotExists?: boolean;
}

function PropertyBox({
  slug,
  name,
  data,
}: {
  slug: "fahrin" | "karmel";
  name: string;
  data: PropertyOverview;
}) {
  const isFahrin = slug === "fahrin";
  return (
    <Link
      href={`/kos?property=${slug}`}
      className={cn(
        "block border-4 bg-surface p-3 shadow-[4px_4px_0_var(--plum)] hover:bg-elevated",
        isFahrin ? "border-cyan" : "border-blush"
      )}
    >
      <div className="flex items-start justify-between gap-2">
        <h3
          className={cn(
            "font-display text-[11px] leading-relaxed",
            isFahrin ? "text-cyan" : "text-karmel"
          )}
        >
          {name} ({data.total} rooms)
        </h3>
        <span className="px-tag shrink-0 text-paper">
          {data.occupied}/{data.total}
        </span>
      </div>

      <p
        className={cn(
          "mt-3 text-2xl font-bold tabular-nums",
          data.net >= 0 ? "text-income" : "text-expense"
        )}
      >
        {formatIDR(data.net)}
      </p>
      <p className="text-xs text-muted-foreground">property net profit</p>

      <dl className="mt-3 space-y-1 text-sm tabular-nums">
        <div className="flex justify-between gap-2">
          <dt className="text-muted-foreground">Income</dt>
          <dd className="font-bold text-income">{formatIDR(data.income)}</dd>
        </div>
        <div className="flex justify-between gap-2">
          <dt className="text-muted-foreground">Ops</dt>
          <dd className="font-bold text-expense">{formatIDR(data.ops)}</dd>
        </div>
      </dl>
      <p className="mt-2 text-xs text-muted-foreground tabular-nums">
        {data.opsNote}
      </p>
    </Link>
  );
}

export function OverviewContent({
  summary,
  viewMode,
  monthLabel,
  fahrin,
  karmel,
  monthIsEmpty,
  mascotExists = false,
}: OverviewContentProps) {
  const positive = summary.finalSurplus >= 0;

  return (
    <div className="space-y-5">
      <div className="text-center">
        <h2 className="px-heading text-[15px] md:text-lg">
          kos &amp; cash flow hub!!
        </h2>
        <p className="mt-2 text-sm text-muted-foreground">
          {monthLabel} ·{" "}
          {viewMode === "normalized"
            ? "Normalized View (3-mo & 20-day prorated)"
            : "Cash View"}
        </p>
      </div>

      <div className="border-4 border-pink bg-surface p-4 text-center shadow-[4px_4px_0_var(--plum)]">
        <p className="font-label text-sm font-bold text-paper">Net Surplus</p>
        <p
          className={cn(
            "mt-1 text-[32px] leading-tight font-bold tracking-tight tabular-nums md:text-5xl",
            positive ? "text-mint" : "text-pink"
          )}
        >
          {formatIDR(summary.finalSurplus)}
        </p>
        <div className="mt-4 grid grid-cols-2 gap-3 border-t-2 border-dashed border-border pt-3">
          <div>
            <p className="text-xs text-muted-foreground">Kos Net Profit</p>
            <p
              className={cn(
                "mt-0.5 text-base font-bold tabular-nums md:text-lg",
                summary.totalKosNet >= 0 ? "text-mint" : "text-pink"
              )}
            >
              {summary.totalKosNet >= 0 ? "+" : ""}
              {formatIDR(summary.totalKosNet)}
            </p>
          </div>
          <div className="border-l-2 border-dashed border-border pl-3">
            <p className="text-xs text-muted-foreground">Personal Spend</p>
            <p
              className={cn(
                "mt-0.5 text-base font-bold tabular-nums md:text-lg",
                summary.personalSpend > 0 ? "text-pink" : "text-muted-foreground"
              )}
            >
              {summary.personalSpend > 0 ? "-" : ""}
              {formatIDR(summary.personalSpend)}
            </p>
          </div>
        </div>
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        <PropertyBox slug="fahrin" name="Kos Putra Fahrin" data={fahrin} />
        <PropertyBox slug="karmel" name="Kos Karmel" data={karmel} />
      </div>

      {monthIsEmpty ? (
        <p className="border-2 border-dashed border-border p-3 text-center text-sm text-muted-foreground">
          Nothing logged in {monthLabel} yet. Tap + to add the first entry.
        </p>
      ) : null}

      <div className="flex justify-center">
        <ArtSlot
          file="mascot.png"
          width={180}
          height={180}
          label="Mascot slot 180x180 (public/art/mascot.png)"
          exists={mascotExists}
        />
      </div>
    </div>
  );
}
