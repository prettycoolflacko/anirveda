"use client";

import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Loader2, Wifi, Zap } from "lucide-react";
import { toast } from "sonner";
import { confirmRecurringBill } from "@/app/actions/recurring";
import {
  diffDays,
  formatDayMonthID,
  formatIDR,
  formatShortDateID,
  getTodayWIB,
} from "@/lib/format";
import type { RecurringRuleWithMeta } from "@/lib/queries";
import type { PropertySlug } from "@/lib/types";
import { cn } from "@/lib/utils";

interface QuickPayUtilitiesProps {
  rules: readonly RecurringRuleWithMeta[];
  propertyFilter?: PropertySlug;
  compact?: boolean;
  todayWIB?: string;
  /** When set, buttons get no page-level anchor ids (used on /kos). */
  idPrefix?: string;
}

function getShortLabel(rule: RecurringRuleWithMeta, compact: boolean): string {
  const prefix = rule.categoryName === "Wi-Fi" ? "Wi-Fi" : "Listrik";
  if (compact) return `Pay ${prefix}`;
  const propLabel = rule.propertySlug === "fahrin" ? "Fahrin" : "Karmel";
  return `${prefix} ${propLabel}`;
}

function getDueSubtext(
  nextDueDate: string,
  todayWIB: string
): { text: string; tone: "muted" | "warning" | "overdue" } {
  const days = diffDays(todayWIB, nextDueDate);
  if (days < 0) return { text: `Overdue ${Math.abs(days)}d`, tone: "overdue" };
  if (days === 0) return { text: "Due today", tone: "warning" };
  if (days === 1) return { text: "Due tomorrow", tone: "warning" };
  if (days <= 2) return { text: `Due in ${days}d`, tone: "warning" };
  return { text: `Next ${formatDayMonthID(nextDueDate)}`, tone: "muted" };
}

export function QuickPayUtilities({
  rules,
  propertyFilter,
  compact = false,
  todayWIB,
  idPrefix,
}: QuickPayUtilitiesProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [payingRuleId, setPayingRuleId] = useState<number | null>(null);
  const today = todayWIB ?? getTodayWIB();

  const sortedRules = useMemo(() => {
    const filtered = rules.filter(
      (r) =>
        r.isActive &&
        r.propertySlug !== null &&
        (r.categoryName === "Wi-Fi" || r.categoryName === "Listrik PLN") &&
        (propertyFilter === undefined || r.propertySlug === propertyFilter)
    );
    return [...filtered].sort((a, b) => {
      const catRank = (name: string) => (name === "Wi-Fi" ? 0 : 1);
      const diffCat = catRank(a.categoryName) - catRank(b.categoryName);
      if (diffCat !== 0) return diffCat;
      const propRank = (slug: PropertySlug | null) => (slug === "fahrin" ? 0 : 1);
      return propRank(a.propertySlug) - propRank(b.propertySlug);
    });
  }, [rules, propertyFilter]);

  if (sortedRules.length === 0) return null;

  function handleQuickPay(rule: RecurringRuleWithMeta) {
    if (isPending) return;
    setPayingRuleId(rule.id);

    startTransition(async () => {
      try {
        const res = await confirmRecurringBill({
          ruleId: rule.id,
          amount: rule.amount,
          occurredAt: getTodayWIB(),
          note: null,
        });

        if (!res.ok) {
          toast.error(res.error);
          return;
        }

        toast.success(
          `Paid ${rule.title} · ${formatIDR(rule.amount)} (next ${formatShortDateID(res.data.nextDueDate)})`
        );
        router.refresh();
      } finally {
        setPayingRuleId(null);
      }
    });
  }

  const seenCategories = new Set<string>();

  return (
    <section className="space-y-2.5" aria-label="Quick pay bills">
      {!compact ? (
        <h3 className="font-display text-[11px] leading-relaxed text-paper">
          fixed bills, 1-tap pay
        </h3>
      ) : null}

      <div className="grid grid-cols-2 gap-2.5">
        {sortedRules.map((rule) => {
          const isWifi = rule.categoryName === "Wi-Fi";
          const isFahrin = rule.propertySlug === "fahrin";
          const isPayingThis = isPending && payingRuleId === rule.id;
          const due = getDueSubtext(rule.nextDueDate, today);

          let anchorId: string | undefined;
          if (!idPrefix && !seenCategories.has(rule.categoryName)) {
            anchorId = isWifi ? "bill-wifi" : "bill-listrik";
          }
          seenCategories.add(rule.categoryName);

          return (
            <button
              key={rule.id}
              id={anchorId}
              type="button"
              disabled={isPending}
              onClick={() => handleQuickPay(rule)}
              className={cn(
                "flex min-h-14 w-full scroll-mt-6 items-center gap-2 border-2 bg-surface p-2.5 text-left active:translate-x-0.5 active:translate-y-0.5 disabled:opacity-60 sm:gap-2.5 sm:p-3",
                isFahrin ? "border-cyan" : "border-blush"
              )}
            >
              <span
                className={cn(
                  "flex h-7 w-7 shrink-0 items-center justify-center border-2 sm:h-9 sm:w-9",
                  isWifi
                    ? isFahrin
                      ? "border-cyan text-cyan"
                      : "border-blush text-karmel"
                    : "border-sun text-sun"
                )}
              >
                {isPayingThis ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin sm:h-4 sm:w-4" />
                ) : isWifi ? (
                  <Wifi className="h-3.5 w-3.5 sm:h-4 sm:w-4" aria-hidden="true" />
                ) : (
                  <Zap className="h-3.5 w-3.5 sm:h-4 sm:w-4" aria-hidden="true" />
                )}
              </span>

              <span className="min-w-0 flex-1">
                <span className="block text-[11px] leading-tight font-bold sm:text-[13px]">
                  {getShortLabel(rule, compact)}
                </span>
                <span className="mt-0.5 block text-xs font-bold text-income tabular-nums sm:text-sm">
                  {formatIDR(rule.amount)}
                </span>
                <span
                  className={cn(
                    "block truncate text-[10px] tabular-nums sm:text-[11px]",
                    due.tone === "overdue"
                      ? "font-bold text-pink"
                      : due.tone === "warning"
                        ? "font-bold text-sun"
                        : "text-muted-foreground"
                  )}
                >
                  {due.text}
                </span>
              </span>
            </button>
          );
        })}
      </div>
    </section>
  );
}
