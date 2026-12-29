import Link from "next/link";
import { CategoryIcon } from "@/components/category-icon";
import { formatShortDateID, formatSignedIDR } from "@/lib/format";
import type { LedgerTransactionItem } from "@/lib/queries";
import { cn } from "@/lib/utils";

const MAX_ENTRIES = 14;

function scopeTag(trx: LedgerTransactionItem): { text: string; className: string } {
  if (trx.propertySlug === "fahrin") return { text: "FAHRIN", className: "text-cyan" };
  if (trx.propertySlug === "karmel") return { text: "KARMEL", className: "text-karmel" };
  return { text: "PERSONAL", className: "text-personal" };
}

export function RecentLogs({
  transactions,
}: {
  transactions: readonly LedgerTransactionItem[];
}) {
  const latest = transactions.slice(0, MAX_ENTRIES);

  const grouped = new Map<string, LedgerTransactionItem[]>();
  for (const trx of latest) {
    const list = grouped.get(trx.occurredAt) ?? [];
    list.push(trx);
    grouped.set(trx.occurredAt, list);
  }
  const days = Array.from(grouped.entries());

  return (
    <div className="space-y-4">
      <h3 className="font-display text-[11px] leading-relaxed text-paper">
        latest logs
      </h3>

      {days.length === 0 ? (
        <p className="border-2 border-dashed border-border p-4 text-center text-sm text-muted-foreground">
          Nothing logged yet. Tap + to add your first entry.
        </p>
      ) : (
        days.map(([date, items]) => (
          <div key={date} className="space-y-1.5">
            <p className="font-label text-sm font-bold text-pink">
              Logged on {formatShortDateID(date)}
            </p>
            <ul className="divide-y-2 divide-border border-2 border-border bg-surface">
              {items.map((trx) => {
                const tag = scopeTag(trx);
                return (
                  <li
                    key={trx.id}
                    className="flex min-h-14 items-center gap-3 px-3 py-2"
                  >
                    <CategoryIcon
                      name={trx.categoryIcon}
                      className={cn("h-4 w-4 shrink-0", tag.className)}
                    />
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="truncate text-sm font-semibold">
                          {trx.categoryName}
                        </span>
                        <span className={cn("px-tag", tag.className)}>
                          {tag.text}
                        </span>
                      </div>
                      {trx.note ? (
                        <p className="truncate text-xs text-muted-foreground">
                          {trx.note}
                        </p>
                      ) : null}
                    </div>
                    <span
                      className={cn(
                        "shrink-0 text-sm font-bold tabular-nums",
                        trx.type === "income" ? "text-income" : "text-expense"
                      )}
                    >
                      {formatSignedIDR(trx.amount, trx.type)}
                    </span>
                  </li>
                );
              })}
            </ul>
          </div>
        ))
      )}

      <Link
        href="/transactions"
        className="flex min-h-11 items-center justify-center font-label text-sm font-bold text-cyan underline decoration-2 underline-offset-4"
      >
        Open full ledger
      </Link>
    </div>
  );
}
