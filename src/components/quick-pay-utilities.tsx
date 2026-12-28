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
}

function getShortLabel(rule: RecurringRuleWithMeta, compact: boolean): string {
  const isWifi = rule.categoryName === "Wi-Fi";
  const prefix = isWifi ? "Wi-Fi" : "Listrik";
  if (compact) return `Pay ${prefix}`;
  const propLabel = rule.propertySlug === "fahrin" ? "Fahrin" : "Karmel";
  return `${prefix} ${propLabel}`;
}

function getDueSubtext(nextDueDate: string, todayWIB: string): {
  text: string;
  tone: "muted" | "warning" | "overdue";
} {
  const days = diffDays(todayWIB, nextDueDate);
  if (days < 0) {
    return { text: `Overdue ${Math.abs(days)}d`, tone: "overdue" };
  }
  if (days === 0) {
    return { text: "Due today", tone: "warning" };
  }
  if (days === 1) {
    return { text: "Due tomorrow", tone: "warning" };
  }
  if (days <= 2) {
    return { text: `Due in ${days}d`, tone: "warning" };
  }
  return { text: `Next ${formatDayMonthID(nextDueDate)}`, tone: "muted" };
}

export function QuickPayUtilities({
  rules,
  propertyFilter,
  compact = false,
  todayWIB,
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
      const propRank = (slug: PropertySlug | null) =>
        slug === "fahrin" ? 0 : 1;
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

  return (
    <section className={cn("space-y-2.5", compact && "space-y-2")}>
      {!compact ? (
        <div className="flex items-center justify-between">
          <h2 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
            Quick Pay Bills
          </h2>
          <span className="text-[11px] text-muted-foreground">
            1-tap exact price
          </span>
        </div>
      ) : null}

      <div className="grid grid-cols-2 gap-2.5">
        {sortedRules.map((rule) => {
          const isWifi = rule.categoryName === "Wi-Fi";
          const isFahrin = rule.propertySlug === "fahrin";
          const isPayingThis = isPending && payingRuleId === rule.id;
          const due = getDueSubtext(rule.nextDueDate, today);

          return (
            <button
              key={rule.id}
              type="button"
              disabled={isPending}
              onClick={() => handleQuickPay(rule)}
              className={cn(
                "flex min-h-[64px] w-full items-center gap-2.5 rounded-2xl border border-border bg-surface p-3 text-left transition-all active:scale-[0.98] disabled:opacity-60",
                isFahrin
                  ? "hover:border-indigo-400/60"
                  : "hover:border-teal-400/60"
              )}
            >
              <div
                className={cn(
                  "flex h-9 w-9 shrink-0 items-center justify-center rounded-xl",
                  isWifi
                    ? isFahrin
                      ? "bg-indigo-500/15 text-fahrin"
                      : "bg-teal-500/15 text-karmel"
                    : "bg-amber-500/15 text-warning"
                )}
              >
                {isPayingThis ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : isWifi ? (
                  <Wifi className="h-4 w-4" aria-hidden="true" />
                ) : (
                  <Zap className="h-4 w-4" aria-hidden="true" />
                )}
              </div>

              <div className="min-w-0 flex-1">
                <p className="truncate text-xs font-semibold text-foreground">
                  {getShortLabel(rule, compact)}
                </p>
                <p className="mt-0.5 text-xs font-bold text-foreground tabular-nums">
                  {formatIDR(rule.amount)}
                </p>
                <p
                  className={cn(
                    "truncate text-[10px] tabular-nums",
                    due.tone === "overdue"
                      ? "font-medium text-expense"
                      : due.tone === "warning"
                        ? "font-medium text-warning"
                        : "text-muted-foreground"
                  )}
                >
                  {due.text}
                </p>
              </div>
            </button>
          );
        })}
      </div>
    </section>
  );
}
