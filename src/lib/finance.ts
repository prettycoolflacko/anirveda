import {
  diffDays,
  formatShortMonth,
  getDaysLeftInMonth,
  getMonthRange,
  getTrailingMonths,
  shiftYearMonth,
} from "@/lib/format";
import type {
  BudgetBurnItem,
  BudgetBurnStatus,
  DashboardViewMode,
  MonthlySummary,
  PropertySlug,
  RecurrenceFrequency,
  RoomDueState,
  RoomStatus,
  TransactionScope,
  TransactionType,
  TrendPoint,
} from "@/lib/types";

export interface FinanceTransaction {
  id: number;
  categoryId: number;
  categoryName: string;
  propertySlug: PropertySlug | null;
  type: TransactionType;
  scope: TransactionScope;
  amount: number;
  occurredAt: string;
}

export interface FinanceRentPayment {
  id: number;
  roomId: number;
  propertySlug: PropertySlug;
  transactionId: number;
  monthsCovered: number;
  periodStart: string;
  periodEnd: string;
  normalizedMonthly: number;
}

export interface FinanceRecurringRule {
  id: number;
  categoryName: string;
  propertySlug: PropertySlug | null;
  amount: number;
  frequency: RecurrenceFrequency;
  intervalDays: number | null;
  isActive: boolean;
}

export interface FinanceCategory {
  id: number;
  name: string;
  type: TransactionType;
  scope: TransactionScope;
  monthlyBudget: number;
  icon: string | null;
}

export interface FinanceRoomForDue {
  status: RoomStatus;
  paidUntil: string | null;
}

export const SEWA_KAMAR_CATEGORY_NAME = "Sewa Kamar";
export const LISTRIK_CATEGORY_NAME = "Listrik PLN";

/**
 * Returns the exact `monthsCovered` consecutive YYYY-MM strings starting at periodStart.
 * Using count-based months guarantees a mid-month 3-month bundle never spills into a 4th month.
 */
export function getCoveredYearMonths(
  periodStart: string,
  monthsCovered: number
): string[] {
  if (monthsCovered <= 0) return [];
  const startYM = periodStart.slice(0, 7);
  const months: string[] = [];
  for (let i = 0; i < monthsCovered; i += 1) {
    months.push(shiftYearMonth(startYM, i));
  }
  return months;
}

export function getNormalizedListrikByProperty(
  recurringRules: readonly FinanceRecurringRule[]
): Map<PropertySlug, number> {
  const map = new Map<PropertySlug, number>();
  for (const rule of recurringRules) {
    if (
      !rule.isActive ||
      rule.frequency !== "every_n_days" ||
      rule.categoryName !== LISTRIK_CATEGORY_NAME ||
      !rule.propertySlug ||
      !rule.intervalDays ||
      rule.intervalDays <= 0
    ) {
      continue;
    }
    const normalized = Math.round((rule.amount * 30) / rule.intervalDays);
    map.set(rule.propertySlug, (map.get(rule.propertySlug) ?? 0) + normalized);
  }
  return map;
}

export function computeMonthlySummary(params: {
  yearMonth: string;
  viewMode: DashboardViewMode;
  transactions: readonly FinanceTransaction[];
  rentPayments: readonly FinanceRentPayment[];
  recurringRules: readonly FinanceRecurringRule[];
}): MonthlySummary {
  const { yearMonth, viewMode, transactions, rentPayments, recurringRules } =
    params;
  const { start, endExclusive } = getMonthRange(yearMonth);

  const normalizedListrik =
    viewMode === "normalized"
      ? getNormalizedListrikByProperty(recurringRules)
      : new Map<PropertySlug, number>();

  let fahrinIncome = 0;
  let fahrinOps = 0;
  let karmelIncome = 0;
  let karmelOps = 0;
  let personalSpend = 0;

  for (const trx of transactions) {
    if (trx.occurredAt < start || trx.occurredAt >= endExclusive) continue;

    if (trx.scope === "personal") {
      if (trx.type === "expense") {
        personalSpend += trx.amount;
      }
      continue;
    }

    // Kos scope
    if (trx.type === "income") {
      // In Normalized View, raw Sewa Kamar cash entries are replaced below by rent_payments.
      if (
        viewMode === "normalized" &&
        trx.categoryName === SEWA_KAMAR_CATEGORY_NAME
      ) {
        continue;
      }
      if (trx.propertySlug === "fahrin") fahrinIncome += trx.amount;
      else if (trx.propertySlug === "karmel") karmelIncome += trx.amount;
    } else {
      // In Normalized View, raw Listrik PLN entries are replaced by 30-day normalized rule amounts.
      if (
        viewMode === "normalized" &&
        trx.categoryName === LISTRIK_CATEGORY_NAME &&
        trx.propertySlug !== null &&
        normalizedListrik.has(trx.propertySlug)
      ) {
        continue;
      }
      if (trx.propertySlug === "fahrin") fahrinOps += trx.amount;
      else if (trx.propertySlug === "karmel") karmelOps += trx.amount;
    }
  }

  if (viewMode === "normalized") {
    for (const rp of rentPayments) {
      if (rp.monthsCovered <= 0 || rp.normalizedMonthly <= 0) continue;
      const covered = getCoveredYearMonths(rp.periodStart, rp.monthsCovered);
      if (!covered.includes(yearMonth)) continue;

      if (rp.propertySlug === "fahrin") fahrinIncome += rp.normalizedMonthly;
      else if (rp.propertySlug === "karmel") karmelIncome += rp.normalizedMonthly;
    }

    fahrinOps += normalizedListrik.get("fahrin") ?? 0;
    karmelOps += normalizedListrik.get("karmel") ?? 0;
  }

  const fahrinNet = fahrinIncome - fahrinOps;
  const karmelNet = karmelIncome - karmelOps;
  const totalKosNet = fahrinNet + karmelNet;
  const finalSurplus = totalKosNet - personalSpend;

  return {
    yearMonth,
    viewMode,
    fahrinIncome,
    fahrinOps,
    fahrinNet,
    karmelIncome,
    karmelOps,
    karmelNet,
    totalKosNet,
    personalSpend,
    finalSurplus,
  };
}

export function computeBudgetBurn(params: {
  categories: readonly FinanceCategory[];
  transactions: readonly FinanceTransaction[];
  yearMonth: string;
  todayWIB: string;
}): BudgetBurnItem[] {
  const { categories, transactions, yearMonth, todayWIB } = params;
  const { start, endExclusive } = getMonthRange(yearMonth);
  const daysLeftInMonth = getDaysLeftInMonth(yearMonth, todayWIB);

  const spentByCategory = new Map<number, number>();
  for (const trx of transactions) {
    if (
      trx.scope !== "personal" ||
      trx.type !== "expense" ||
      trx.occurredAt < start ||
      trx.occurredAt >= endExclusive
    ) {
      continue;
    }
    spentByCategory.set(
      trx.categoryId,
      (spentByCategory.get(trx.categoryId) ?? 0) + trx.amount
    );
  }

  return categories
    .filter(
      (cat) =>
        cat.scope === "personal" &&
        cat.type === "expense" &&
        cat.monthlyBudget > 0
    )
    .map((cat) => {
      const spent = spentByCategory.get(cat.id) ?? 0;
      const remaining = cat.monthlyBudget - spent;
      const percent = Math.round((spent / cat.monthlyBudget) * 100);
      let status: BudgetBurnStatus = "ok";
      if (percent >= 100) status = "over";
      else if (percent >= 80) status = "warning";

      const dailyAllowance =
        daysLeftInMonth !== null
          ? Math.floor(Math.max(0, remaining) / daysLeftInMonth)
          : null;

      return {
        categoryId: cat.id,
        categoryName: cat.name,
        icon: cat.icon,
        budget: cat.monthlyBudget,
        spent,
        remaining,
        percent,
        status,
        dailyAllowance,
      };
    });
}

export function getRoomDueState(
  room: FinanceRoomForDue,
  todayWIB: string
): RoomDueState {
  if (room.status === "vacant") {
    return { status: "vacant", daysDiff: null, label: "Vacant" };
  }
  if (room.status === "booked") {
    return { status: "booked", daysDiff: null, label: "Booked (DP)" };
  }
  if (!room.paidUntil) {
    return { status: "overdue", daysDiff: null, label: "Unpaid" };
  }

  const days = diffDays(todayWIB, room.paidUntil);
  if (days < 0) {
    const overdueDays = Math.abs(days);
    return {
      status: "overdue",
      daysDiff: days,
      label: `Overdue ${overdueDays}d`,
    };
  }
  if (days <= 5) {
    return {
      status: "due_soon",
      daysDiff: days,
      label: days === 0 ? "Due today" : `Due ${days}d`,
    };
  }
  return { status: "paid", daysDiff: days, label: "Paid" };
}

export function computeSixMonthTrend(params: {
  yearMonth: string;
  viewMode: DashboardViewMode;
  transactions: readonly FinanceTransaction[];
  rentPayments: readonly FinanceRentPayment[];
  recurringRules: readonly FinanceRecurringRule[];
}): TrendPoint[] {
  const months = getTrailingMonths(params.yearMonth, 6);
  return months.map((ym) => {
    const summary = computeMonthlySummary({
      yearMonth: ym,
      viewMode: params.viewMode,
      transactions: params.transactions,
      rentPayments: params.rentPayments,
      recurringRules: params.recurringRules,
    });
    return {
      yearMonth: ym,
      monthLabel: formatShortMonth(ym),
      fahrinNet: summary.fahrinNet,
      karmelNet: summary.karmelNet,
      personalSpend: summary.personalSpend,
    };
  });
}
