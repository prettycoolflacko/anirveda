"use client";

import { CategoryIcon } from "@/components/category-icon";
import { useQuickAdd } from "@/components/quick-add-context";
import { formatIDR } from "@/lib/format";
import type { BudgetBurnItem } from "@/lib/types";
import { cn } from "@/lib/utils";

function anchorIdFor(name: string): string | undefined {
  if (name === "Uang Saku") return "bill-uangsaku";
  if (name === "Gym") return "bill-gym";
  return undefined;
}

export function BudgetProgressSection({
  items,
}: {
  items: readonly BudgetBurnItem[];
}) {
  const { openQuickAdd } = useQuickAdd();

  if (items.length === 0) return null;

  const fixedNames = new Set(["Uang Saku", "Gym"]);
  const variableItems = items.filter((item) => !fixedNames.has(item.categoryName));
  const fixedItems = items.filter((item) => fixedNames.has(item.categoryName));

  return (
    <section className="space-y-3" aria-label="Personal budgets">
      <h3 className="font-display text-[11px] leading-relaxed text-paper">
        personal budgets
      </h3>

      <div className="space-y-2.5">
        {variableItems.map((item) => {
          const width = Math.min(100, Math.max(0, item.percent));
          const tone =
            item.status === "over"
              ? "text-pink"
              : item.status === "warning"
                ? "text-sun"
                : "text-cyan";

          return (
            <button
              key={item.categoryId}
              type="button"
              onClick={() =>
                openQuickAdd({ type: "expense", categoryId: item.categoryId })
              }
              className="block min-h-11 w-full border-2 border-border bg-surface p-3 text-left hover:border-cyan"
              aria-label={`${item.categoryName}: ${formatIDR(item.spent)} of ${formatIDR(item.budget)}. Tap to log.`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="flex items-center gap-2 text-sm font-bold">
                  <CategoryIcon name={item.icon} className={cn("h-4 w-4", tone)} />
                  {item.categoryName}
                </span>
                <span className="text-xs text-muted-foreground tabular-nums">
                  <span className={cn("font-bold", tone)}>
                    {formatIDR(item.spent)}
                  </span>{" "}
                  / {formatIDR(item.budget)}
                </span>
              </div>

              <div className={cn("px-bar mt-2.5", tone)}>
                <div className="px-bar-fill" style={{ width: `${width}%` }} />
              </div>

              <div className="mt-2 flex items-center justify-between text-xs tabular-nums">
                <span
                  className={cn(
                    "font-bold",
                    item.remaining < 0 ? "text-pink" : "text-paper"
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

      {fixedItems.length > 0 ? (
        <div className="grid grid-cols-2 gap-2.5">
          {fixedItems.map((item) => {
            const isPaid = item.spent >= item.budget;
            return (
              <button
                key={item.categoryId}
                id={anchorIdFor(item.categoryName)}
                type="button"
                onClick={() =>
                  openQuickAdd({ type: "expense", categoryId: item.categoryId })
                }
                className="min-h-11 scroll-mt-6 border-2 border-border bg-surface p-3 text-left hover:border-cyan"
              >
                <div className="flex items-center justify-between gap-1">
                  <span className="flex items-center gap-1.5 text-sm font-bold">
                    <CategoryIcon
                      name={item.icon}
                      className="h-3.5 w-3.5 text-personal"
                    />
                    {item.categoryName}
                  </span>
                  <span
                    className={cn(
                      "px-tag",
                      isPaid ? "text-mint" : "text-muted-foreground"
                    )}
                  >
                    {isPaid ? "LOGGED" : `${item.percent}%`}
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
