"use client";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { formatMonthLabel, getTodayWIB, shiftYearMonth } from "@/lib/format";
import { cn } from "@/lib/utils";

const PATH_LABELS: Record<string, string> = {
  "/kos": "KOS_ROOMS",
  "/transactions": "DAILY_LEDGER",
  "/settings": "SETTINGS",
};

function firstSegmentLabel(pathname: string): string {
  const key = Object.keys(PATH_LABELS).find((k) => pathname.startsWith(k));
  return key ? (PATH_LABELS[key] ?? "KOSWEB") : "KOSWEB";
}

export function RetroHeader() {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const isDashboard = pathname === "/";

  const month = searchParams.get("month") ?? getTodayWIB().slice(0, 7);
  const view = searchParams.get("view") === "normalized" ? "normalized" : "cash";
  const prev = shiftYearMonth(month, -1);
  const next = shiftYearMonth(month, 1);

  return (
    <header className="mb-6 flex flex-col gap-4 md:flex-row md:items-start md:justify-between">
      <div className="order-2 flex flex-wrap items-center justify-center gap-3 md:order-1 md:justify-start md:pt-3">
        {isDashboard ? (
          <>
            <div className="flex items-center border-4 border-plum bg-plum text-paper shadow-[3px_3px_0_var(--pink)]">
              <Link
                href={`/?month=${prev}&view=${view}`}
                aria-label="Previous month"
                className="flex h-11 w-11 items-center justify-center hover:text-sun"
              >
                <ChevronLeft className="h-4 w-4" />
              </Link>
              <span className="min-w-[96px] px-1 text-center font-label text-sm font-bold text-cyan tabular-nums">
                {formatMonthLabel(month)}
              </span>
              <Link
                href={`/?month=${next}&view=${view}`}
                aria-label="Next month"
                className="flex h-11 w-11 items-center justify-center hover:text-sun"
              >
                <ChevronRight className="h-4 w-4" />
              </Link>
            </div>

            <div
              role="group"
              aria-label="View mode"
              className="flex border-4 border-plum bg-plum shadow-[3px_3px_0_var(--pink)]"
            >
              <Link
                href={`/?month=${month}&view=cash`}
                aria-current={view === "cash" ? "true" : undefined}
                className={cn(
                  "flex h-11 min-w-[68px] items-center justify-center px-3 font-label text-sm font-bold",
                  view === "cash"
                    ? "bg-cyan text-ink"
                    : "text-paper hover:text-sun"
                )}
              >
                CASH
              </Link>
              <Link
                href={`/?month=${month}&view=normalized`}
                aria-current={view === "normalized" ? "true" : undefined}
                className={cn(
                  "flex h-11 min-w-[68px] items-center justify-center px-3 font-label text-sm font-bold",
                  view === "normalized"
                    ? "bg-cyan text-ink"
                    : "text-paper hover:text-sun"
                )}
              >
                NORM
              </Link>
            </div>
          </>
        ) : (
          <p className="wash-text font-label text-sm font-bold">
            C:\KOSWEB\{firstSegmentLabel(pathname)}
          </p>
        )}
      </div>

      <p
        className="logo-kosweb order-1 hidden text-center text-[34px] md:order-2 md:block md:text-right"
        aria-label="KOSWEB"
      >
        KOSWEB
      </p>
    </header>
  );
}
