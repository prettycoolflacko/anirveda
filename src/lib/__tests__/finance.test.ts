import { describe, expect, it } from "vitest";
import {
  computeBudgetBurn,
  computeMonthlySummary,
  getCoveredYearMonths,
  getRoomDueState,
  type FinanceCategory,
  type FinanceRecurringRule,
  type FinanceRentPayment,
  type FinanceTransaction,
} from "@/lib/finance";

const baseRules: FinanceRecurringRule[] = [
  {
    id: 1,
    categoryName: "Listrik PLN",
    propertySlug: "fahrin",
    amount: 200_000,
    frequency: "every_n_days",
    intervalDays: 20,
    isActive: true,
  },
  {
    id: 2,
    categoryName: "Listrik PLN",
    propertySlug: "karmel",
    amount: 200_000,
    frequency: "every_n_days",
    intervalDays: 20,
    isActive: true,
  },
];

describe("finance Cash vs Normalized View calculations", () => {
  it("prorates a 3-month Rp 2.1M Fahrin bundle across exact 3 months without 4th-month double count", () => {
    const months = getCoveredYearMonths("2026-12-15", 3);
    expect(months).toEqual(["2026-12", "2027-01", "2027-02"]);

    const transactions: FinanceTransaction[] = [
      {
        id: 1,
        categoryId: 1,
        categoryName: "Sewa Kamar",
        propertySlug: "fahrin",
        type: "income",
        scope: "kos",
        amount: 2_100_000,
        occurredAt: "2026-12-15",
      },
    ];
    const rentPayments: FinanceRentPayment[] = [
      {
        id: 1,
        roomId: 1,
        propertySlug: "fahrin",
        transactionId: 1,
        monthsCovered: 3,
        periodStart: "2026-12-15",
        periodEnd: "2027-03-15",
        normalizedMonthly: 700_000,
      },
    ];

    const decCash = computeMonthlySummary({
      yearMonth: "2026-12",
      viewMode: "cash",
      transactions,
      rentPayments,
      recurringRules: baseRules,
    });
    expect(decCash.fahrinIncome).toBe(2_100_000);

    for (const ym of ["2026-12", "2027-01", "2027-02"]) {
      const norm = computeMonthlySummary({
        yearMonth: ym,
        viewMode: "normalized",
        transactions,
        rentPayments,
        recurringRules: baseRules,
      });
      expect(norm.fahrinIncome).toBe(700_000);
    }

    // Must NOT spill into March 2027
    const marNorm = computeMonthlySummary({
      yearMonth: "2027-03",
      viewMode: "normalized",
      transactions,
      rentPayments,
      recurringRules: baseRules,
    });
    expect(marNorm.fahrinIncome).toBe(0);
  });

  it("handles DP + Settlement without double-counting in Normalized View", () => {
    // K-01 (Rp 550k): Rp 200k DP on Dec 25 + Rp 350k settlement on Jan 1
    const transactions: FinanceTransaction[] = [
      {
        id: 1,
        categoryId: 1,
        categoryName: "Sewa Kamar",
        propertySlug: "karmel",
        type: "income",
        scope: "kos",
        amount: 200_000,
        occurredAt: "2026-12-25",
      },
      {
        id: 2,
        categoryId: 1,
        categoryName: "Sewa Kamar",
        propertySlug: "karmel",
        type: "income",
        scope: "kos",
        amount: 350_000,
        occurredAt: "2027-01-01",
      },
    ];
    const rentPayments: FinanceRentPayment[] = [
      {
        id: 1,
        roomId: 6,
        propertySlug: "karmel",
        transactionId: 1,
        monthsCovered: 0,
        periodStart: "2026-12-25",
        periodEnd: "2026-12-25",
        normalizedMonthly: 0,
      },
      {
        id: 2,
        roomId: 6,
        propertySlug: "karmel",
        transactionId: 2,
        monthsCovered: 1,
        periodStart: "2027-01-01",
        periodEnd: "2027-02-01",
        normalizedMonthly: 550_000,
      },
    ];

    expect(
      computeMonthlySummary({
        yearMonth: "2026-12",
        viewMode: "cash",
        transactions,
        rentPayments,
        recurringRules: baseRules,
      }).karmelIncome
    ).toBe(200_000);

    expect(
      computeMonthlySummary({
        yearMonth: "2027-01",
        viewMode: "cash",
        transactions,
        rentPayments,
        recurringRules: baseRules,
      }).karmelIncome
    ).toBe(350_000);

    expect(
      computeMonthlySummary({
        yearMonth: "2026-12",
        viewMode: "normalized",
        transactions,
        rentPayments,
        recurringRules: baseRules,
      }).karmelIncome
    ).toBe(0);

    expect(
      computeMonthlySummary({
        yearMonth: "2027-01",
        viewMode: "normalized",
        transactions,
        rentPayments,
        recurringRules: baseRules,
      }).karmelIncome
    ).toBe(550_000);
  });

  it("normalizes two 20-day Listrik tokens in one month from Rp 400k cash to Rp 300k normalized", () => {
    const transactions: FinanceTransaction[] = [
      {
        id: 1,
        categoryId: 2,
        categoryName: "Listrik PLN",
        propertySlug: "karmel",
        type: "expense",
        scope: "kos",
        amount: 200_000,
        occurredAt: "2026-12-03",
      },
      {
        id: 2,
        categoryId: 2,
        categoryName: "Listrik PLN",
        propertySlug: "karmel",
        type: "expense",
        scope: "kos",
        amount: 200_000,
        occurredAt: "2026-12-23",
      },
    ];

    const cash = computeMonthlySummary({
      yearMonth: "2026-12",
      viewMode: "cash",
      transactions,
      rentPayments: [],
      recurringRules: baseRules,
    });
    expect(cash.karmelOps).toBe(400_000);

    const norm = computeMonthlySummary({
      yearMonth: "2026-12",
      viewMode: "normalized",
      transactions,
      rentPayments: [],
      recurringRules: baseRules,
    });
    expect(norm.karmelOps).toBe(300_000);
    expect(norm.fahrinOps).toBe(300_000);
  });

  it("computes personal budget burn thresholds and daily allowance", () => {
    const categories: FinanceCategory[] = [
      {
        id: 6,
        name: "Bensin",
        type: "expense",
        scope: "personal",
        monthlyBudget: 1_000_000,
        icon: "fuel",
      },
      {
        id: 7,
        name: "GoFood",
        type: "expense",
        scope: "personal",
        monthlyBudget: 500_000,
        icon: "utensils",
      },
    ];
    const transactions: FinanceTransaction[] = [
      {
        id: 1,
        categoryId: 6,
        categoryName: "Bensin",
        propertySlug: null,
        type: "expense",
        scope: "personal",
        amount: 800_000,
        occurredAt: "2026-12-10",
      },
      {
        id: 2,
        categoryId: 7,
        categoryName: "GoFood",
        propertySlug: null,
        type: "expense",
        scope: "personal",
        amount: 550_000,
        occurredAt: "2026-12-15",
      },
    ];

    const burn = computeBudgetBurn({
      categories,
      transactions,
      yearMonth: "2026-12",
      todayWIB: "2026-12-28", // 4 days left inclusive (28, 29, 30, 31)
    });

    const bensin = burn.find((b) => b.categoryName === "Bensin");
    const gofood = burn.find((b) => b.categoryName === "GoFood");

    expect(bensin?.status).toBe("warning");
    expect(bensin?.remaining).toBe(200_000);
    expect(bensin?.dailyAllowance).toBe(50_000);

    expect(gofood?.status).toBe("over");
    expect(gofood?.remaining).toBe(-50_000);
    expect(gofood?.dailyAllowance).toBe(0);
  });

  it("derives room due statuses correctly", () => {
    expect(
      getRoomDueState({ status: "occupied", paidUntil: "2027-01-10" }, "2026-12-28")
        .status
    ).toBe("paid");
    expect(
      getRoomDueState({ status: "occupied", paidUntil: "2027-01-01" }, "2026-12-28")
        .status
    ).toBe("due_soon");
    expect(
      getRoomDueState({ status: "occupied", paidUntil: "2026-12-26" }, "2026-12-28")
        .status
    ).toBe("overdue");
    expect(
      getRoomDueState({ status: "booked", paidUntil: null }, "2026-12-28").status
    ).toBe("booked");
    expect(
      getRoomDueState({ status: "vacant", paidUntil: null }, "2026-12-28").status
    ).toBe("vacant");
  });
});
