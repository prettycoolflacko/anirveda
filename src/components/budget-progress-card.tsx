"use client";

import { CategoryIcon } from "@/components/category-icon";
import { useQuickAdd } from "@/components/quick-add-context";
import { formatIDR } from "@/lib/format";
import type { BudgetBurnItem } from "@/lib/types";
import { cn } from "@/lib/utils";

const FIXED_PERSONAL_NAMES = new Set(["Uang Saku", "Gym"]);

export function BudgetProgressSection({
  items,
}: {
  items: readonly BudgetBurnItem[];
}) {
  const { openQuickAdd } = useQuickAdd();

  if (items.length === 0) return null;

  const variableItems = items.filter(
    (item) => !FIXED_PERSONAL_NAMES.has(item.categoryName)
  );
  const fixedItems = items.filter((item) =>
    FIXED_PERSONAL_NAMES.has(item.categoryName)
  );

  return (
    <section className="space-y-3">
      <h2 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
        Personal Budgets
      </h2>

      {/* Daily variable caps (Bensin, GoFood, etc.) */}
      <div className="space-y-2.5">
        {variableItems.map((item) => {
          const barWidth = Math.min(100, Math.max(0, item.percent));
          const barColor =
            item.status === "over"
              ? "bg-red-500"
              : item.status === "warning"
                ? "bg-amber-400"
                : "bg-violet-400";

          return (
            <button
              key={item.categoryId}
              type="button"
              onClick={() =>
                openQuickAdd({ type: "expense", categoryId: item.categoryId })
              }
              className="w-full rounded-2xl border border-border bg-surface p-4 text-left transition-transform hover:border-zinc-700 active:scale-[0.99]"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-violet-500/15 text-personal">
                    <CategoryIcon name={item.icon} className="h-3.5 w-3.5" />
                  </div>
                  <span className="text-sm font-semibold text-foreground">
                    {item.categoryName}
                  </span>
                </div>
                <span className="text-xs font-medium text-muted-foreground tabular-nums">
                  <span className="font-semibold text-foreground">
                    {formatIDR(item.spent)}
                  </span>{" "}
                  / {formatIDR(item.budget)}
                </span>
              </div>

              <div className="mt-3 h-2.5 w-full overflow-hidden rounded-full bg-elevated">
                <div
                  className={cn("h-full rounded-full transition-all", barColor)}
                  style={{ width: `${barWidth}%` }}
                />
              </div>

              <div className="mt-2 flex items-center justify-between text-xs tabular-nums">
                <span
                  className={cn(
                    "font-medium",
                    item.remaining < 0
                      ? "text-expense"
                      : item.status === "warning"
                        ? "text-warning"
                        : "text-muted-foreground"
                  )}
                >
                  {item.remaining < 0
                    ? `Over ${formatIDR(Math.abs(item.remaining))}`
                    : `Sisa ${formatIDR(item.remaining)}`}
                </span>
                {item.dailyAllowance !== null ? (
                  <span className="text-muted-foreground">
                    ~{formatIDR(item.dailyAllowance)}/hari
                  </span>
                ) : (
                  <span className="text-muted-foreground">{item.percent}%</span>
                )}
              </div>
            </button>
          );
        })}
      </div>

      {/* Fixed recurring personal allocations (Uang Saku, Gym) */}
      {fixedItems.length > 0 ? (
        <div className="grid grid-cols-2 gap-2.5">
          {fixedItems.map((item) => {
            const isPaid = item.spent >= item.budget;
            return (
              <button
                key={item.categoryId}
                type="button"
                onClick={() =>
                  openQuickAdd({ type: "expense", categoryId: item.categoryId })
                }
                className="rounded-xl border border-border bg-surface p-3 text-left transition-transform hover:border-zinc-700 active:scale-[0.98]"
              >
                <div className="flex items-center justify-between gap-1">
                  <span className="flex items-center gap-1.5 text-xs font-semibold text-foreground">
                    <CategoryIcon
                      name={item.icon}
                      className="h-3.5 w-3.5 text-personal"
                    />
                    {item.categoryName}
                  </span>
                  <span
                    className={cn(
                      "rounded-full px-1.5 py-0.5 text-[10px] font-semibold",
                      isPaid
                        ? "bg-emerald-500/15 text-income"
                        : "bg-elevated text-muted-foreground"
                    )}
                  >
                    {isPaid ? "Logged" : `${item.percent}%`}
                  </span>
                </div>
                <p className="mt-1.5 text-xs text-muted-foreground tabular-nums">
                  {formatIDR(item.spent)} / {formatIDR(item.budget)}
                </p>
              </button>
            );
          })}
        </div>
      ) : null}
    </section>
  );
}
