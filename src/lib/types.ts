export type ActionResult<T = void> =
  | { ok: true; data: T }
  | { ok: false; error: string };

export type PropertySlug = "fahrin" | "karmel";

export type RoomStatus = "occupied" | "vacant" | "booked";

export type TransactionType = "income" | "expense";

export type TransactionScope = "kos" | "personal";

export type PaymentKind = "monthly" | "bundle_3m" | "dp" | "settlement";

export type RecurrenceFrequency = "monthly" | "every_n_days";

export type DashboardViewMode = "cash" | "normalized";

export type RoomDueStatus = "paid" | "due_soon" | "overdue" | "booked" | "vacant";

export interface RoomDueState {
  status: RoomDueStatus;
  daysDiff: number | null;
  label: string;
}

export interface MonthlySummary {
  yearMonth: string;
  viewMode: DashboardViewMode;
  fahrinIncome: number;
  fahrinOps: number;
  fahrinNet: number;
  karmelIncome: number;
  karmelOps: number;
  karmelNet: number;
  totalKosNet: number;
  personalSpend: number;
  finalSurplus: number;
}

export type BudgetBurnStatus = "ok" | "warning" | "over";

export interface BudgetBurnItem {
  categoryId: number;
  categoryName: string;
  icon: string | null;
  budget: number;
  spent: number;
  remaining: number;
  percent: number;
  status: BudgetBurnStatus;
  dailyAllowance: number | null;
}

export interface TrendPoint {
  yearMonth: string;
  monthLabel: string;
  fahrinNet: number;
  karmelNet: number;
  personalSpend: number;
}
