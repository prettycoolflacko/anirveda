import { AppShell } from "@/components/app-shell";
import { BudgetProgressSection } from "@/components/budget-progress-card";
import { DueActionsBanner } from "@/components/due-actions-banner";
import {
  OverviewContent,
  type PropertyOverview,
} from "@/components/overview-content";
import { QuickPayUtilities } from "@/components/quick-pay-utilities";
import { RecentLogs } from "@/components/recent-logs";
import { RetroWindow } from "@/components/retro-window";
import { RoomsPanel } from "@/components/rooms-panel";
import { TrendChartContent } from "@/components/trend-chart";
import { getAvailableArtFiles } from "@/lib/art";
import {
  computeBudgetBurn,
  computeMonthlySummary,
  computeSixMonthTrend,
  getRoomDueState,
} from "@/lib/finance";
import {
  addDays,
  formatMonthLabel,
  formatShortK,
  getTodayWIB,
  isValidYearMonth,
} from "@/lib/format";
import {
  getFinanceDataset,
  getLedgerTransactions,
  getRecurringRulesWithMeta,
  getRoomPaymentHistory,
  getRoomsWithMeta,
  type RecurringRuleWithMeta,
} from "@/lib/queries";
import type { DashboardViewMode, PropertySlug } from "@/lib/types";

export const dynamic = "force-dynamic";

interface DashboardPageProps {
  searchParams: Promise<{
    month?: string;
    view?: string;
  }>;
}

function describeOps(
  rules: readonly RecurringRuleWithMeta[],
  slug: PropertySlug
): string {
  const listrik = rules.find(
    (r) => r.propertySlug === slug && r.categoryName === "Listrik PLN"
  );
  const wifi = rules.find(
    (r) => r.propertySlug === slug && r.categoryName === "Wi-Fi"
  );
  const parts: string[] = [];
  if (listrik) {
    parts.push(`Listrik ${formatShortK(listrik.amount)}/${listrik.intervalDays ?? 20}d`);
  }
  if (wifi) {
    parts.push(`Wi-Fi ${formatShortK(wifi.amount)}`);
  }
  return parts.join(" + ") || "No recurring ops";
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

  const dataset = getFinanceDataset();
  const rooms = getRoomsWithMeta();
  const recurringRules = getRecurringRulesWithMeta();
  const history = getRoomPaymentHistory();
  const ledger = getLedgerTransactions();
  const mascotExists = getAvailableArtFiles().includes("mascot.png");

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

  const fahrin: PropertyOverview = {
    occupied: fahrinRooms.filter((r) => r.status === "occupied").length,
    total: fahrinRooms.length,
    income: summary.fahrinIncome,
    ops: summary.fahrinOps,
    net: summary.fahrinNet,
    opsNote: describeOps(recurringRules, "fahrin"),
  };
  const karmel: PropertyOverview = {
    occupied: karmelRooms.filter((r) => r.status === "occupied").length,
    total: karmelRooms.length,
    income: summary.karmelIncome,
    ops: summary.karmelOps,
    net: summary.karmelNet,
    opsNote: describeOps(recurringRules, "karmel"),
  };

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

  const monthIsEmpty = !dataset.transactions.some(
    (t) => t.occurredAt.slice(0, 7) === selectedMonth
  );

  const collectedByProperty: Record<PropertySlug, number> = {
    fahrin: 0,
    karmel: 0,
  };
  for (const trx of dataset.transactions) {
    if (
      trx.scope === "kos" &&
      trx.type === "income" &&
      trx.occurredAt.slice(0, 7) === currentYearMonth &&
      trx.propertySlug !== null
    ) {
      collectedByProperty[trx.propertySlug] += trx.amount;
    }
  }

  return (
    <AppShell>
      <div className="space-y-7">
        <RetroWindow id="overview" title="overview.exe">
          <OverviewContent
            summary={summary}
            viewMode={viewMode}
            monthLabel={formatMonthLabel(selectedMonth)}
            fahrin={fahrin}
            karmel={karmel}
            monthIsEmpty={monthIsEmpty}
            mascotExists={mascotExists}
          />
        </RetroWindow>

        <RetroWindow id="alerts_budgets" title="alerts_budgets.exe">
          <div className="space-y-5">
            <h2 className="px-heading text-[14px] md:text-base">
              due bills &amp; budgets
            </h2>
            <DueActionsBanner
              dueRooms={dueRooms}
              dueBills={dueBills}
              todayWIB={todayWIB}
            />
            <QuickPayUtilities rules={utilityRules} todayWIB={todayWIB} />
            <BudgetProgressSection items={budgetItems} />
          </div>
        </RetroWindow>

        <RetroWindow id="kos_ledger" title="kos_ledger.exe">
          <div className="space-y-6">
            <h2 className="px-heading text-[14px] md:text-base">
              kos rooms &amp; latest logs
            </h2>
            <RoomsPanel
              rooms={rooms}
              history={history}
              initialProperty="fahrin"
              todayWIB={todayWIB}
              collectedByProperty={collectedByProperty}
            />
            <RecentLogs transactions={ledger} />
          </div>
        </RetroWindow>

        <RetroWindow id="cashflow" title="cashflow.exe">
          <TrendChartContent data={trendData} viewMode={viewMode} />
        </RetroWindow>
      </div>
    </AppShell>
  );
}
