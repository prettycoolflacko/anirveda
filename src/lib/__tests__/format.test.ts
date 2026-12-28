import { describe, expect, it } from "vitest";
import {
  addDays,
  addMonthsClamped,
  diffDays,
  formatCompactIDR,
  formatIDR,
  getDaysLeftInMonth,
  getTodayWIB,
  isValidISODate,
} from "@/lib/format";

describe("format & WIB date helpers", () => {
  it("computes today in Asia/Jakarta (WIB) across midnight UTC boundary", () => {
    // 2026-12-27 18:30 UTC is 2026-12-28 01:30 WIB
    const utcEvening = new Date("2026-12-27T18:30:00.000Z");
    expect(getTodayWIB(utcEvening)).toBe("2026-12-28");

    // 2026-12-27 16:59 UTC is 2026-12-27 23:59 WIB
    const justBeforeMidnight = new Date("2026-12-27T16:59:00.000Z");
    expect(getTodayWIB(justBeforeMidnight)).toBe("2026-12-27");
  });

  it("validates real ISO calendar dates", () => {
    expect(isValidISODate("2026-02-28")).toBe(true);
    expect(isValidISODate("2024-02-29")).toBe(true);
    expect(isValidISODate("2026-02-29")).toBe(false);
    expect(isValidISODate("2026-13-01")).toBe(false);
    expect(isValidISODate("2026-1-1")).toBe(false);
  });

  it("adds days accurately across month and year boundaries", () => {
    expect(addDays("2026-12-20", 20)).toBe("2027-01-09");
    expect(addDays("2026-02-15", 20)).toBe("2026-03-07");
    expect(addDays("2024-02-15", 20)).toBe("2024-03-06"); // leap year
    expect(diffDays("2026-12-20", "2027-01-09")).toBe(20);
  });

  it("clamps months properly and preserves anchor billing day", () => {
    expect(addMonthsClamped("2026-01-31", 1)).toBe("2026-02-28");
    expect(addMonthsClamped("2024-01-31", 1)).toBe("2024-02-29"); // leap year
    expect(addMonthsClamped("2026-01-31", 3)).toBe("2026-04-30");
    expect(addMonthsClamped("2026-02-28", 1, 31)).toBe("2026-03-31");
    expect(addMonthsClamped("2026-11-30", 3, 30)).toBe("2027-02-28");
  });

  it("computes remaining days in month only for current month", () => {
    expect(getDaysLeftInMonth("2026-12", "2026-12-28")).toBe(4);
    expect(getDaysLeftInMonth("2026-12", "2026-12-31")).toBe(1);
    expect(getDaysLeftInMonth("2026-11", "2026-12-28")).toBeNull();
  });

  it("formats IDR integers properly", () => {
    expect(formatIDR(3_113_000)).toBe("Rp 3.113.000");
    expect(formatIDR(-50_000)).toBe("-Rp 50.000");
    expect(formatCompactIDR(3_500_000)).toBe("3,5 jt");
    expect(formatCompactIDR(563_000)).toBe("563 rb");
    expect(formatCompactIDR(0)).toBe("0");
  });
});
