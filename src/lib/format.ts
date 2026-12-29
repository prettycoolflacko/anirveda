const ISO_DATE_REGEX = /^(\d{4})-(\d{2})-(\d{2})$/;
const YEAR_MONTH_REGEX = /^(\d{4})-(\d{2})$/;

const SHORT_MONTHS_ID = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "Mei",
  "Jun",
  "Jul",
  "Agu",
  "Sep",
  "Okt",
  "Nov",
  "Des",
] as const;

const idrIntegerFormatter = new Intl.NumberFormat("id-ID", {
  maximumFractionDigits: 0,
  minimumFractionDigits: 0,
});

const compactDecimalFormatter = new Intl.NumberFormat("id-ID", {
  maximumFractionDigits: 1,
  minimumFractionDigits: 0,
});

export interface DateParts {
  year: number;
  month: number; // 1-12
  day: number; // 1-31
}

export function formatIDR(amount: number): string {
  const whole = Math.round(amount);
  const absFormatted = idrIntegerFormatter.format(Math.abs(whole));
  return whole < 0 ? `-Rp ${absFormatted}` : `Rp ${absFormatted}`;
}

export function formatSignedIDR(
  amount: number,
  type: "income" | "expense"
): string {
  const whole = Math.abs(Math.round(amount));
  const formatted = idrIntegerFormatter.format(whole);
  return type === "income" ? `+Rp ${formatted}` : `-Rp ${formatted}`;
}

export function formatCompactIDR(amount: number): string {
  const whole = Math.round(amount);
  if (whole === 0) return "0";
  const sign = whole < 0 ? "-" : "";
  const abs = Math.abs(whole);

  if (abs >= 1_000_000) {
    const millions = Math.round((abs / 1_000_000) * 10) / 10;
    return `${sign}${compactDecimalFormatter.format(millions)} jt`;
  }
  if (abs >= 1_000) {
    const thousands = Math.round(abs / 1_000);
    return `${sign}${idrIntegerFormatter.format(thousands)} rb`;
  }
  return `${sign}${idrIntegerFormatter.format(abs)}`;
}

/** Short Rupiah label for nav copy: 263000 -> "263k", 1500000 -> "1.5M". */
export function formatShortK(amount: number): string {
  const whole = Math.round(amount);
  if (whole >= 1_000_000) {
    const millions = Math.round((whole / 1_000_000) * 10) / 10;
    return `${String(millions)}M`;
  }
  if (whole >= 1_000) {
    return `${String(Math.round(whole / 1_000))}k`;
  }
  return String(whole);
}

export function formatThousandInput(raw: string | number): string {
  const digits = String(raw).replace(/\D/g, "");
  if (!digits) return "";
  const parsed = Number.parseInt(digits, 10);
  if (!Number.isSafeInteger(parsed) || parsed <= 0) return "";
  return idrIntegerFormatter.format(parsed);
}

export function parseThousandInput(formatted: string): number {
  const digits = formatted.replace(/\D/g, "");
  if (!digits) return 0;
  const parsed = Number.parseInt(digits, 10);
  if (!Number.isSafeInteger(parsed) || parsed < 0) return 0;
  return parsed;
}

/**
 * Returns today's date in Asia/Jakarta (WIB, UTC+7) formatted as YYYY-MM-DD.
 * Never use new Date().toISOString().slice(0, 10).
 */
export function getTodayWIB(now: Date = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Jakarta",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);
}

export function getDaysInMonth(year: number, month: number): number {
  // Day 0 of next month (month is 1-indexed) gives the last day of target month.
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

export function parseISODate(dateStr: string): DateParts | null {
  const match = ISO_DATE_REGEX.exec(dateStr);
  if (!match) return null;

  const yearStr = match[1];
  const monthStr = match[2];
  const dayStr = match[3];
  if (!yearStr || !monthStr || !dayStr) return null;

  const year = Number.parseInt(yearStr, 10);
  const month = Number.parseInt(monthStr, 10);
  const day = Number.parseInt(dayStr, 10);

  if (month < 1 || month > 12) return null;
  const maxDay = getDaysInMonth(year, month);
  if (day < 1 || day > maxDay) return null;

  return { year, month, day };
}

export function isValidISODate(dateStr: string): boolean {
  return parseISODate(dateStr) !== null;
}

export function isValidYearMonth(yearMonth: string): boolean {
  const match = YEAR_MONTH_REGEX.exec(yearMonth);
  if (!match) return false;
  const monthStr = match[2];
  if (!monthStr) return false;
  const month = Number.parseInt(monthStr, 10);
  return month >= 1 && month <= 12;
}

export function formatISODate(parts: DateParts): string {
  const y = String(parts.year).padStart(4, "0");
  const m = String(parts.month).padStart(2, "0");
  const d = String(parts.day).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function addDays(dateStr: string, days: number): string {
  const parts = parseISODate(dateStr);
  if (!parts) {
    throw new Error(`Invalid ISO date: ${dateStr}`);
  }
  const ms = Date.UTC(parts.year, parts.month - 1, parts.day) + days * 86_400_000;
  const d = new Date(ms);
  return formatISODate({
    year: d.getUTCFullYear(),
    month: d.getUTCMonth() + 1,
    day: d.getUTCDate(),
  });
}

/**
 * Returns (toDate - fromDate) in whole calendar days.
 */
export function diffDays(fromDate: string, toDate: string): number {
  const from = parseISODate(fromDate);
  const to = parseISODate(toDate);
  if (!from || !to) {
    throw new Error(`Invalid ISO date range: ${fromDate} .. ${toDate}`);
  }
  const fromMs = Date.UTC(from.year, from.month - 1, from.day);
  const toMs = Date.UTC(to.year, to.month - 1, to.day);
  return Math.round((toMs - fromMs) / 86_400_000);
}

/**
 * Adds months while clamping day-of-month to the target month's length
 * and preserving anchorDay (e.g. room.billing_day) when possible.
 *
 * Examples:
 * - addMonthsClamped("2026-01-31", 1) -> "2026-02-28"
 * - addMonthsClamped("2026-01-31", 3) -> "2026-04-30"
 * - addMonthsClamped("2026-02-28", 1, 31) -> "2026-03-31"
 */
export function addMonthsClamped(
  dateStr: string,
  months: number,
  anchorDay?: number | null
): string {
  const parts = parseISODate(dateStr);
  if (!parts) {
    throw new Error(`Invalid ISO date: ${dateStr}`);
  }
  const totalMonths = parts.year * 12 + (parts.month - 1) + months;
  const targetYear = Math.floor(totalMonths / 12);
  const targetMonth = (totalMonths % 12 + 12) % 12 + 1;
  const daysInTargetMonth = getDaysInMonth(targetYear, targetMonth);
  const desiredDay =
    anchorDay !== undefined && anchorDay !== null && anchorDay >= 1
      ? Math.min(anchorDay, 31)
      : parts.day;
  const clampedDay = Math.min(desiredDay, daysInTargetMonth);

  return formatISODate({
    year: targetYear,
    month: targetMonth,
    day: clampedDay,
  });
}

export function getMonthRange(yearMonth: string): {
  start: string;
  endExclusive: string;
} {
  if (!isValidYearMonth(yearMonth)) {
    throw new Error(`Invalid yearMonth: ${yearMonth}`);
  }
  const start = `${yearMonth}-01`;
  const nextMonth = shiftYearMonth(yearMonth, 1);
  return {
    start,
    endExclusive: `${nextMonth}-01`,
  };
}

export function shiftYearMonth(yearMonth: string, deltaMonths: number): string {
  const match = YEAR_MONTH_REGEX.exec(yearMonth);
  if (!match || !match[1] || !match[2]) {
    throw new Error(`Invalid yearMonth: ${yearMonth}`);
  }
  const year = Number.parseInt(match[1], 10);
  const month = Number.parseInt(match[2], 10);
  const totalMonths = year * 12 + (month - 1) + deltaMonths;
  const targetYear = Math.floor(totalMonths / 12);
  const targetMonth = (totalMonths % 12 + 12) % 12 + 1;
  return `${String(targetYear).padStart(4, "0")}-${String(targetMonth).padStart(2, "0")}`;
}

export function getTrailingMonths(yearMonth: string, count: number): string[] {
  const result: string[] = [];
  for (let i = count - 1; i >= 0; i -= 1) {
    result.push(shiftYearMonth(yearMonth, -i));
  }
  return result;
}

/**
 * Remaining days in the given month inclusive of today (only for the current WIB month).
 * Returns null for past or future months.
 */
export function getDaysLeftInMonth(
  yearMonth: string,
  todayWIB: string
): number | null {
  if (!isValidYearMonth(yearMonth) || !isValidISODate(todayWIB)) return null;
  if (todayWIB.slice(0, 7) !== yearMonth) return null;
  const parts = parseISODate(todayWIB);
  if (!parts) return null;
  const totalDays = getDaysInMonth(parts.year, parts.month);
  return Math.max(1, totalDays - parts.day + 1);
}

export function formatMonthLabel(yearMonth: string): string {
  const match = YEAR_MONTH_REGEX.exec(yearMonth);
  if (!match || !match[1] || !match[2]) return yearMonth;
  const monthIdx = Number.parseInt(match[2], 10) - 1;
  const label = SHORT_MONTHS_ID[monthIdx] ?? match[2];
  return `${label} ${match[1]}`;
}

export function formatShortMonth(yearMonth: string): string {
  const match = YEAR_MONTH_REGEX.exec(yearMonth);
  if (!match || !match[2]) return yearMonth;
  const monthIdx = Number.parseInt(match[2], 10) - 1;
  return SHORT_MONTHS_ID[monthIdx] ?? match[2];
}

export function formatShortDateID(dateStr: string): string {
  const parts = parseISODate(dateStr);
  if (!parts) return dateStr;
  const monthLabel = SHORT_MONTHS_ID[parts.month - 1] ?? String(parts.month);
  return `${parts.day} ${monthLabel} ${parts.year}`;
}

export function formatDayMonthID(dateStr: string): string {
  const parts = parseISODate(dateStr);
  if (!parts) return dateStr;
  const monthLabel = SHORT_MONTHS_ID[parts.month - 1] ?? String(parts.month);
  return `${parts.day} ${monthLabel}`;
}

export function formatRelativeDateHeader(
  dateStr: string,
  todayWIB: string
): string {
  const diff = diffDays(dateStr, todayWIB);
  const short = formatDayMonthID(dateStr);
  if (diff === 0) return `Hari ini · ${short}`;
  if (diff === 1) return `Kemarin · ${short}`;
  return formatShortDateID(dateStr);
}
