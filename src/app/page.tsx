import Link from "next/link";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { AppShell } from "@/components/app-shell";
import { BudgetProgressSection } from "@/components/budget-progress-card";
import { DueActionsBanner } from "@/components/due-actions-banner";
import { QuickPayUtilities } from "@/components/quick-pay-utilities";
import { TrendChartCard } from "@/components/trend-chart";
import {
  computeBudgetBurn,
  computeMonthlySummary,
  computeSixMonthTrend,
  getRoomDueState,
} from "@/lib/finance";
import {
  addDays,
  formatCompactIDR,
  formatIDR,
  formatMonthLabel,
  getTodayWIB,
  isValidYearMonth,
  shiftYearMonth,
} from "@/lib/format";
import {
  getFinanceDataset,
  getRecurringRulesWithMeta,
  getRoomsWithMeta,
} from "@/lib/queries";
import type { DashboardViewMode } from "@/lib/types";
import { cn } from "@/lib/utils";

export const dynamic = "force-dynamic";

interface DashboardPageProps {
  searchParams: Promise<{
    month?: string;
    view?: string;
  }>;
}

export default async function DashboardPage({
  searchParams,
}: DashboardPageProps) {
  const params = await searchParams;
  const todayWIB = getTodayWIB();
  const currentYearMonth = todayWIB.slice(0, 7);

  const selectedMonth =
    params.month && isValidYearMonth(params.month)
      ? params.month
      : currentYearMonth;
  const viewMode: DashboardViewMode =
    params.view === "normalized" ? "normalized" : "cash";

  const prevMonth = shiftYearMonth(selectedMonth, -1);
  const nextMonth = shiftYearMonth(selectedMonth, 1);

  const dataset = getFinanceDataset();
  const rooms = getRoomsWithMeta();
  const recurringRules = getRecurringRulesWithMeta();

  const summary = computeMonthlySummary({
    yearMonth: selectedMonth,
    viewMode,
    transactions: dataset.transactions,
    rentPayments: dataset.rentPayments,
    recurringRules: dataset.recurringRules,
  });

  const budgetItems = computeBudgetBurn({
    categories: dataset.categories,
    transactions: dataset.transactions,
    yearMonth: selectedMonth,
    todayWIB,
  });

  const trendData = computeSixMonthTrend({
    yearMonth: selectedMonth,
    viewMode,
    transactions: dataset.transactions,
    rentPayments: dataset.rentPayments,
    recurringRules: dataset.recurringRules,
  });

  const fahrinRooms = rooms.filter((r) => r.propertySlug === "fahrin");
  const karmelRooms = rooms.filter((r) => r.propertySlug === "karmel");
  const fahrinOccupied = fahrinRooms.filter((r) => r.status === "occupied").length;
  const karmelOccupied = karmelRooms.filter((r) => r.status === "occupied").length;

  // Action Needed Queue: rooms due within 5 days / overdue, bills due within 2 days / overdue
  const dueRooms = rooms.filter((r) => {
    const state = getRoomDueState(r, todayWIB).status;
    return state === "overdue" || state === "due_soon";
  });
  const billThreshold = addDays(todayWIB, 2);
  const dueBills = recurringRules.filter(
    (rule) => rule.isActive && rule.nextDueDate <= billThreshold
  );
  const utilityRules = recurringRules.filter(
    (rule) =>
      rule.isActive &&
      rule.propertySlug !== null &&
      (rule.categoryName === "Wi-Fi" || rule.categoryName === "Listrik PLN")
  );

  const monthHasTransactions = dataset.transactions.some(
    (t) => t.occurredAt.slice(0, 7) === selectedMonth
  );

  return (
    <AppShell>
      {/* Top Sticky Header */}
      <header className="sticky top-0 z-20 -mx-4 mb-4 flex h-14 items-center justify-between border-b border-border/60 bg-background/90 px-4 backdrop-blur-md md:mx-0 md:mb-5 md:rounded-2xl md:border md:bg-surface/90 md:px-3">
        <div className="flex items-center">
          <Link
            href={`/?month=${prevMonth}&view=${viewMode}`}
            aria-label="Previous month"
            className="flex h-11 w-11 items-center justify-center rounded-xl text-muted-foreground transition-colors hover:bg-elevated hover:text-foreground"
          >
            <ChevronLeft className="h-4 w-4" />
          </Link>
          <span className="min-w-[82px] text-center text-sm font-semibold text-foreground tabular-nums">
            {formatMonthLabel(selectedMonth)}
          </span>
          <Link
            href={`/?month=${nextMonth}&view=${viewMode}`}
            aria-label="Next month"
            className="flex h-11 w-11 items-center justify-center rounded-xl text-muted-foreground transition-colors hover:bg-elevated hover:text-foreground"
          >
            <ChevronRight className="h-4 w-4" />
          </Link>
        </div>

        <div className="flex h-9 items-center rounded-full bg-elevated p-0.5">
          <Link
            href={`/?month=${selectedMonth}&view=cash`}
            className={cn(
              "flex h-8 items-center rounded-full px-3 text-xs font-semibold transition-colors",
              viewMode === "cash"
                ? "bg-surface text-foreground shadow-sm"
                : "text-muted-foreground hover:text-foreground"
            )}
          >
            Cash
          </Link>
          <Link
            href={`/?month=${selectedMonth}&view=normalized`}
            className={cn(
              "flex h-8 items-center rounded-full px-3 text-xs font-semibold transition-colors",
              viewMode === "normalized"
                ? "bg-surface text-foreground shadow-sm"
                : "text-muted-foreground hover:text-foreground"
            )}
          >
            Norm
          </Link>
        </div>
      </header>

      <div className="space-y-5">
        {/* Hero KPI Card — Final Net Surplus */}
        <section>
          <div className="rounded-2xl border border-border bg-surface p-4">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                Net Surplus
              </span>
              <span className="rounded-full bg-elevated px-2.5 py-0.5 text-[11px] font-medium text-muted-foreground">
                Kos Net - Personal
              </span>
            </div>

            <p
              className={cn(
                "mt-2 text-3xl font-bold tracking-tight tabular-nums",
                summary.finalSurplus >= 0 ? "text-income" : "text-expense"
              )}
            >
              {formatIDR(summary.finalSurplus)}
            </p>

            <div className="mt-3 grid grid-cols-2 gap-3 border-t border-border pt-3">
              <div>
                <p className="text-[11px] text-muted-foreground">
                  Kos Net Profit
                </p>
                <p className="mt-0.5 text-sm font-semibold text-income tabular-nums">
                  {summary.totalKosNet >= 0 ? "+" : ""}
                  {formatIDR(summary.totalKosNet)}
                </p>
              </div>
              <div className="border-l border-border pl-3">
                <p className="text-[11px] text-muted-foreground">
                  Personal Spend
                </p>
                <p
                  className={cn(
                    "mt-0.5 text-sm font-semibold tabular-nums",
                    summary.personalSpend > 0
                      ? "text-expense"
                      : "text-muted-foreground"
                  )}
                >
                  {summary.personalSpend > 0 ? "-" : ""}
                  {formatIDR(summary.personalSpend)}
                </p>
              </div>
            </div>
          </div>

          {viewMode === "normalized" ? (
            <p className="mt-1.5 px-1 text-[11px] text-muted-foreground">
              3-month bundles &amp; 20-day Listrik prorated monthly.
            </p>
          ) : null}
        </section>

        {/* Per-Property Mini Cards */}
        <section className="grid grid-cols-2 gap-3">
          <Link
            href="/kos?property=fahrin"
            className="rounded-2xl border border-t-2 border-border border-t-indigo-400 bg-surface p-3.5 transition-transform hover:border-zinc-700 active:scale-[0.98]"
          >
            <div className="flex items-center justify-between gap-1">
              <span className="truncate text-xs font-semibold text-fahrin">
                Putra Fahrin
              </span>
              <span className="rounded bg-elevated px-1.5 py-0.5 text-[10px] font-semibold text-muted-foreground tabular-nums">
                {fahrinOccupied}/{fahrinRooms.length}
              </span>
            </div>
            <p className="mt-1.5 text-lg font-bold tracking-tight text-foreground tabular-nums">
              {formatIDR(summary.fahrinNet)}
            </p>
            <p className="mt-1 truncate text-[11px] text-muted-foreground tabular-nums">
              In {formatCompactIDR(summary.fahrinIncome)} · Ops{" "}
              {formatCompactIDR(summary.fahrinOps)}
            </p>
          </Link>

          <Link
            href="/kos?property=karmel"
            className="rounded-2xl border border-t-2 border-border border-t-teal-400 bg-surface p-3.5 transition-transform hover:border-zinc-700 active:scale-[0.98]"
          >
            <div className="flex items-center justify-between gap-1">
              <span className="truncate text-xs font-semibold text-karmel">
                Kos Karmel
              </span>
              <span className="rounded bg-elevated px-1.5 py-0.5 text-[10px] font-semibold text-muted-foreground tabular-nums">
                {karmelOccupied}/{karmelRooms.length}
              </span>
            </div>
            <p className="mt-1.5 text-lg font-bold tracking-tight text-foreground tabular-nums">
              {formatIDR(summary.karmelNet)}
            </p>
            <p className="mt-1 truncate text-[11px] text-muted-foreground tabular-nums">
              In {formatCompactIDR(summary.karmelIncome)} · Ops{" "}
              {formatCompactIDR(summary.karmelOps)}
            </p>
          </Link>
        </section>

        {/* 1-Tap Wi-Fi & Listrik Payment Buttons */}
        <QuickPayUtilities rules={utilityRules} todayWIB={todayWIB} />

        {/* Action Needed Queue (hidden when empty) */}
        <DueActionsBanner
          dueRooms={dueRooms}
          dueBills={dueBills}
          todayWIB={todayWIB}
        />

        {/* Empty-month hint */}
        {!monthHasTransactions ? (
          <div className="rounded-2xl border border-dashed border-border bg-surface/50 px-4 py-5 text-center text-xs text-muted-foreground">
            No transactions in {formatMonthLabel(selectedMonth)} yet — tap{" "}
            <strong className="text-income">+</strong> to log.
          </div>
        ) : null}

        {/* Personal Budget Burn Cards */}
        <BudgetProgressSection items={budgetItems} />

        {/* 6-Month Comparison Chart */}
        <TrendChartCard data={trendData} viewMode={viewMode} />
      </div>
    </AppShell>
  );
}
