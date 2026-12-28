"use client";

import { useEffect, useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  ChevronLeft,
  ChevronRight,
  Download,
  Loader2,
  Search,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";
import {
  clearTransactions,
  deleteTransaction,
  updateTransaction,
} from "@/app/actions/transactions";
import { CategoryIcon } from "@/components/category-icon";
import { ResponsiveSheet } from "@/components/responsive-sheet";
import {
  formatIDR,
  formatMonthLabel,
  formatRelativeDateHeader,
  formatSignedIDR,
  formatThousandInput,
  parseThousandInput,
  shiftYearMonth,
} from "@/lib/format";
import type { LedgerTransactionItem } from "@/lib/queries";
import type { PropertySlug, TransactionScope, TransactionType } from "@/lib/types";
import { cn } from "@/lib/utils";

type ScopeFilter = "all" | "fahrin" | "karmel" | "personal";
type TypeFilter = "all" | TransactionType;

interface CategoryOption {
  id: number;
  name: string;
  type: TransactionType;
  scope: TransactionScope;
  icon: string | null;
}

interface PropertyOption {
  id: number;
  slug: PropertySlug;
  name: string;
}

export function LedgerView({
  transactions,
  categories,
  properties,
  initialMonth,
  todayWIB,
}: {
  transactions: readonly LedgerTransactionItem[];
  categories: readonly CategoryOption[];
  properties: readonly PropertyOption[];
  initialMonth: string;
  todayWIB: string;
}) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();

  const [month, setMonth] = useState(initialMonth);
  const [scopeFilter, setScopeFilter] = useState<ScopeFilter>("all");
  const [typeFilter, setTypeFilter] = useState<TypeFilter>("all");
  const [categoryFilter, setCategoryFilter] = useState<number | "all">("all");
  const [searchQuery, setSearchQuery] = useState("");

  const [editing, setEditing] = useState<LedgerTransactionItem | null>(null);
  const [editAmount, setEditAmount] = useState("");
  const [editCategoryId, setEditCategoryId] = useState<number>(0);
  const [editPropertyId, setEditPropertyId] = useState<number | null>(null);
  const [editDate, setEditDate] = useState("");
  const [editNote, setEditNote] = useState("");
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [clearSheetOpen, setClearSheetOpen] = useState(false);

  useEffect(() => {
    if (!editing) return;
    setEditAmount(formatThousandInput(editing.amount));
    setEditCategoryId(editing.categoryId);
    setEditPropertyId(editing.propertyId);
    setEditDate(editing.occurredAt);
    setEditNote(editing.note ?? "");
    setConfirmDelete(false);
  }, [editing]);

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return transactions.filter((trx) => {
      if (trx.occurredAt.slice(0, 7) !== month) return false;
      if (scopeFilter === "personal" && trx.scope !== "personal") return false;
      if (
        (scopeFilter === "fahrin" || scopeFilter === "karmel") &&
        trx.propertySlug !== scopeFilter
      ) {
        return false;
      }
      if (typeFilter !== "all" && trx.type !== typeFilter) return false;
      if (categoryFilter !== "all" && trx.categoryId !== categoryFilter) {
        return false;
      }
      if (q) {
        const hay =
          `${trx.categoryName} ${trx.note ?? ""} ${trx.propertyName ?? ""}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [transactions, month, scopeFilter, typeFilter, categoryFilter, searchQuery]);

  const groupedByDate = useMemo(() => {
    const map = new Map<string, LedgerTransactionItem[]>();
    for (const trx of filtered) {
      const list = map.get(trx.occurredAt) ?? [];
      list.push(trx);
      map.set(trx.occurredAt, list);
    }
    return Array.from(map.entries()).sort((a, b) => b[0].localeCompare(a[0]));
  }, [filtered]);

  const totals = useMemo(() => {
    let income = 0;
    let expense = 0;
    for (const trx of filtered) {
      if (trx.type === "income") income += trx.amount;
      else expense += trx.amount;
    }
    return { income, expense };
  }, [filtered]);

  const editSelectedCat = categories.find((c) => c.id === editCategoryId);
  const editNeedsProperty = editSelectedCat?.scope === "kos";

  function handleSaveEdit(event: React.FormEvent) {
    event.preventDefault();
    if (!editing) return;
    const amount = parseThousandInput(editAmount);
    if (amount <= 0) {
      toast.error("Amount must be greater than 0");
      return;
    }

    startTransition(async () => {
      const res = await updateTransaction({
        id: editing.id,
        categoryId: editCategoryId,
        propertyId: editNeedsProperty ? editPropertyId : null,
        amount,
        occurredAt: editDate,
        note: editNote.trim() || null,
      });

      if (!res.ok) {
        toast.error(res.error);
        return;
      }

      toast.success("Transaction updated");
      setEditing(null);
      router.refresh();
    });
  }

  function handleDelete() {
    if (!editing) return;
    startTransition(async () => {
      const res = await deleteTransaction({ id: editing.id });
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      toast.success(
        editing.rentPayment
          ? "Rent transaction deleted & room paid until updated"
          : "Transaction deleted"
      );
      setEditing(null);
      router.refresh();
    });
  }

  const hasActiveFilters =
    scopeFilter !== "all" ||
    typeFilter !== "all" ||
    categoryFilter !== "all" ||
    searchQuery.trim().length > 0;

  function resetFilters() {
    setScopeFilter("all");
    setTypeFilter("all");
    setCategoryFilter("all");
    setSearchQuery("");
  }

  function handleClearShown() {
    if (filtered.length === 0) return;
    startTransition(async () => {
      const res = await clearTransactions({
        mode: "ids",
        ids: filtered.map((trx) => trx.id),
      });
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      toast.success(`Cleared ${res.data.deletedCount} transactions`);
      setClearSheetOpen(false);
      router.refresh();
    });
  }

  function handleClearAll() {
    startTransition(async () => {
      const res = await clearTransactions({ mode: "all" });
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      toast.success(`Cleared all ${res.data.deletedCount} transactions`);
      setClearSheetOpen(false);
      router.refresh();
    });
  }

  const scopeChips: Array<{ value: ScopeFilter; label: string }> = [
    { value: "all", label: "All" },
    { value: "fahrin", label: "Putra Fahrin" },
    { value: "karmel", label: "Karmel" },
    { value: "personal", label: "Personal" },
  ];

  return (
    <div className="space-y-4 pt-4 md:pt-0">
      {/* Header Row */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center rounded-xl border border-border bg-surface">
          <button
            type="button"
            onClick={() => setMonth((m) => shiftYearMonth(m, -1))}
            aria-label="Previous month"
            className="flex h-11 w-11 items-center justify-center rounded-l-xl text-muted-foreground hover:text-foreground"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>
          <span className="min-w-[82px] text-center text-sm font-semibold text-foreground tabular-nums">
            {formatMonthLabel(month)}
          </span>
          <button
            type="button"
            onClick={() => setMonth((m) => shiftYearMonth(m, 1))}
            aria-label="Next month"
            className="flex h-11 w-11 items-center justify-center rounded-r-xl text-muted-foreground hover:text-foreground"
          >
            <ChevronRight className="h-4 w-4" />
          </button>
        </div>

        <div className="flex items-center gap-2">
          <a
            href={`/api/export?month=${month}`}
            className="flex h-11 items-center gap-2 rounded-xl border border-border bg-surface px-3.5 text-xs font-semibold text-foreground transition-colors hover:bg-elevated"
          >
            <Download className="h-3.5 w-3.5 text-income" />
            Export CSV
          </a>
          {transactions.length > 0 ? (
            <button
              type="button"
              onClick={() => setClearSheetOpen(true)}
              aria-label="Clear transaction listing"
              className="flex h-11 items-center gap-1.5 rounded-xl border border-red-500/30 bg-red-500/10 px-3 text-xs font-semibold text-expense transition-colors hover:bg-red-500/15"
            >
              <Trash2 className="h-3.5 w-3.5" />
              Clear
            </button>
          ) : null}
        </div>
      </div>

      {/* Scope Filter Chips */}
      <div className="no-scrollbar flex gap-2 overflow-x-auto pb-0.5">
        {scopeChips.map((chip) => {
          const active = scopeFilter === chip.value;
          return (
            <button
              key={chip.value}
              type="button"
              onClick={() => setScopeFilter(chip.value)}
              className={cn(
                "min-h-[40px] shrink-0 rounded-full border px-3.5 text-xs font-semibold transition-colors",
                active
                  ? chip.value === "fahrin"
                    ? "border-indigo-400 bg-indigo-500/15 text-fahrin"
                    : chip.value === "karmel"
                      ? "border-teal-400 bg-teal-500/15 text-karmel"
                      : chip.value === "personal"
                        ? "border-violet-400 bg-violet-500/15 text-personal"
                        : "border-emerald-400 bg-emerald-500/15 text-income"
                  : "border-border bg-surface text-muted-foreground hover:text-foreground"
              )}
            >
              {chip.label}
            </button>
          );
        })}
      </div>

      {/* Search + Type & Category Filters */}
      <div className="space-y-2">
        <div className="relative">
          <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search notes or category..."
            className="h-11 w-full rounded-xl border border-border bg-surface pr-3 pl-9 text-sm text-foreground outline-none placeholder:text-muted-foreground focus:border-emerald-400"
          />
        </div>
        <div className="grid grid-cols-2 gap-2">
          <select
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value as TypeFilter)}
            aria-label="Filter by type"
            className="h-11 w-full rounded-xl border border-border bg-surface px-3 py-0 text-xs font-medium leading-11 text-foreground outline-none focus:border-emerald-400"
          >
            <option value="all">All Types</option>
            <option value="income">Income</option>
            <option value="expense">Expense</option>
          </select>
          <select
            value={categoryFilter === "all" ? "all" : String(categoryFilter)}
            onChange={(e) =>
              setCategoryFilter(
                e.target.value === "all" ? "all" : Number(e.target.value)
              )
            }
            aria-label="Filter by category"
            className="h-11 w-full rounded-xl border border-border bg-surface px-3 py-0 text-xs font-medium leading-11 text-foreground outline-none focus:border-emerald-400"
          >
            <option value="all">All Categories</option>
            {categories.map((cat) => (
              <option key={cat.id} value={cat.id}>
                {cat.name}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Mini Summary Bar */}
      <div className="grid grid-cols-2 gap-2 rounded-xl border border-border bg-surface p-3 text-xs tabular-nums">
        <div>
          <span className="text-muted-foreground">Inflow: </span>
          <span className="font-semibold text-income">
            +{formatIDR(totals.income)}
          </span>
        </div>
        <div className="text-right">
          <span className="text-muted-foreground">Outflow: </span>
          <span className="font-semibold text-expense">
            -{formatIDR(totals.expense)}
          </span>
        </div>
      </div>

      {/* Grouped Transaction List */}
      {groupedByDate.length === 0 ? (
        <div className="space-y-3 rounded-2xl border border-dashed border-border bg-surface/50 px-4 py-10 text-center text-sm text-muted-foreground">
          <p>No transactions matching filters in {formatMonthLabel(month)}.</p>
          {hasActiveFilters ? (
            <button
              type="button"
              onClick={resetFilters}
              className="inline-flex min-h-[40px] items-center rounded-xl border border-border bg-surface px-4 text-xs font-semibold text-foreground hover:bg-elevated"
            >
              Reset filters
            </button>
          ) : null}
        </div>
      ) : (
        <div className="space-y-4">
          {groupedByDate.map(([dateStr, items]) => (
            <section key={dateStr} className="space-y-1.5">
              <h2 className="px-1 text-xs font-semibold text-muted-foreground tabular-nums">
                {formatRelativeDateHeader(dateStr, todayWIB)}
              </h2>
              <div className="divide-y divide-border overflow-hidden rounded-2xl border border-border bg-surface">
                {items.map((trx) => {
                  const isFahrin = trx.propertySlug === "fahrin";
                  const isKarmel = trx.propertySlug === "karmel";
                  return (
                    <button
                      key={trx.id}
                      type="button"
                      onClick={() => setEditing(trx)}
                      className="flex min-h-[60px] w-full items-center gap-3 px-3.5 py-2.5 text-left transition-colors hover:bg-elevated/60 active:bg-elevated"
                    >
                      <div
                        className={cn(
                          "flex h-10 w-10 shrink-0 items-center justify-center rounded-xl",
                          trx.type === "income"
                            ? "bg-emerald-500/15 text-income"
                            : isFahrin
                              ? "bg-indigo-500/15 text-fahrin"
                              : isKarmel
                                ? "bg-teal-500/15 text-karmel"
                                : "bg-violet-500/15 text-personal"
                        )}
                      >
                        <CategoryIcon
                          name={trx.categoryIcon}
                          className="h-4 w-4"
                        />
                      </div>

                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5">
                          <span className="truncate text-sm font-medium text-foreground">
                            {trx.categoryName}
                          </span>
                          {isFahrin ? (
                            <span className="shrink-0 rounded bg-indigo-500/15 px-1.5 py-0.5 text-[10px] font-semibold text-fahrin">
                              Fahrin
                            </span>
                          ) : isKarmel ? (
                            <span className="shrink-0 rounded bg-teal-500/15 px-1.5 py-0.5 text-[10px] font-semibold text-karmel">
                              Karmel
                            </span>
                          ) : null}
                        </div>
                        {trx.note ? (
                          <p className="mt-0.5 truncate text-xs text-muted-foreground">
                            {trx.note}
                          </p>
                        ) : null}
                      </div>

                      <span
                        className={cn(
                          "shrink-0 text-sm font-semibold tabular-nums",
                          trx.type === "income"
                            ? "text-income"
                            : "text-foreground"
                        )}
                      >
                        {formatSignedIDR(trx.amount, trx.type)}
                      </span>
                    </button>
                  );
                })}
              </div>
            </section>
          ))}
        </div>
      )}

      {/* Edit / Delete Sheet */}
      <ResponsiveSheet
        open={editing !== null}
        onOpenChange={(open) => {
          if (!open) setEditing(null);
        }}
        title="Edit Transaction"
        description={
          editing?.rentPayment
            ? `Linked to room ${editing.rentPayment.roomCode} rent coverage.`
            : undefined
        }
      >
        {editing ? (
          <form onSubmit={handleSaveEdit} className="space-y-4">
            {editing.rentPayment ? (
              <div className="flex items-start gap-2 rounded-xl border border-amber-500/30 bg-amber-500/10 p-3 text-xs text-warning">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>
                  This entry is linked to{" "}
                  <strong>{editing.rentPayment.roomCode}</strong>. Deleting it
                  will automatically recalculate the room&apos;s{" "}
                  <code>paid_until</code> date.
                </span>
              </div>
            ) : null}

            <div className="space-y-1.5">
              <label className="text-xs font-medium text-muted-foreground">
                Amount (IDR)
              </label>
              <div className="flex h-12 items-center rounded-xl border border-border bg-elevated px-3">
                <span className="mr-2 text-sm text-muted-foreground">Rp</span>
                <input
                  type="text"
                  inputMode="numeric"
                  pattern="[0-9.]*"
                  value={editAmount}
                  onChange={(e) =>
                    setEditAmount(formatThousandInput(e.target.value))
                  }
                  className="w-full bg-transparent text-lg font-bold text-foreground tabular-nums outline-none"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-medium text-muted-foreground">
                Category
              </label>
              <select
                value={editCategoryId}
                onChange={(e) => setEditCategoryId(Number(e.target.value))}
                disabled={Boolean(editing.rentPayment)}
                className="h-11 w-full rounded-xl border border-border bg-elevated px-3 text-sm text-foreground outline-none disabled:opacity-60"
              >
                {categories.map((cat) => (
                  <option key={cat.id} value={cat.id}>
                    {cat.name} ({cat.scope} · {cat.type})
                  </option>
                ))}
              </select>
            </div>

            {editNeedsProperty && !editing.rentPayment ? (
              <div className="grid grid-cols-2 gap-2">
                {properties.map((prop) => (
                  <button
                    key={prop.id}
                    type="button"
                    onClick={() => setEditPropertyId(prop.id)}
                    className={cn(
                      "min-h-[44px] rounded-xl border text-xs font-semibold",
                      editPropertyId === prop.id
                        ? prop.slug === "fahrin"
                          ? "border-indigo-400 bg-indigo-500/15 text-fahrin"
                          : "border-teal-400 bg-teal-500/15 text-karmel"
                        : "border-border bg-elevated text-muted-foreground"
                    )}
                  >
                    {prop.name}
                  </button>
                ))}
              </div>
            ) : null}

            <div className="grid grid-cols-[136px_1fr] gap-2">
              <input
                type="date"
                value={editDate}
                onChange={(e) => setEditDate(e.target.value)}
                required
                className="h-11 rounded-xl border border-border bg-elevated px-3 text-xs text-foreground tabular-nums outline-none"
              />
              <input
                type="text"
                value={editNote}
                onChange={(e) => setEditNote(e.target.value)}
                placeholder="Note"
                maxLength={240}
                className="h-11 rounded-xl border border-border bg-elevated px-3 text-sm text-foreground outline-none"
              />
            </div>

            <button
              type="submit"
              disabled={isPending}
              className="flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-emerald-500 text-sm font-semibold text-zinc-950 transition-all hover:bg-emerald-400 active:scale-[0.98] disabled:opacity-50"
            >
              {isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
              Save Changes
            </button>

            {confirmDelete ? (
              <div className="space-y-2 rounded-xl border border-red-500/40 bg-red-500/10 p-3">
                <p className="text-xs font-medium text-expense">
                  {editing.rentPayment
                    ? `Delete this rent payment and recompute ${editing.rentPayment.roomCode} paid_until?`
                    : "Permanently delete this transaction?"}
                </p>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setConfirmDelete(false)}
                    className="min-h-[40px] rounded-lg bg-elevated text-xs font-semibold text-foreground"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    disabled={isPending}
                    onClick={handleDelete}
                    className="min-h-[40px] rounded-lg bg-red-500 text-xs font-semibold text-white hover:bg-red-400"
                  >
                    Confirm Delete
                  </button>
                </div>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmDelete(true)}
                className="flex h-11 w-full items-center justify-center gap-2 rounded-xl border border-red-500/30 bg-red-500/10 text-xs font-semibold text-expense hover:bg-red-500/15"
              >
                <Trash2 className="h-4 w-4" />
                Delete Transaction
              </button>
            )}
          </form>
        ) : null}
      </ResponsiveSheet>
      {/* Clear Transaction Listing Sheet */}
      <ResponsiveSheet
        open={clearSheetOpen}
        onOpenChange={setClearSheetOpen}
        title="Clear Transaction Listing"
        description="This permanently removes the selected transaction entries."
      >
        <div className="space-y-3">
          <div className="flex items-start gap-2 rounded-xl border border-amber-500/30 bg-amber-500/10 p-3 text-xs text-warning">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>
              Deleting rent-linked entries automatically recalculates affected
              rooms&apos; <code>paid_until</code> dates. Properties, rooms,
              categories, and recurring bill rules are kept intact.
            </span>
          </div>

          {filtered.length > 0 && filtered.length < transactions.length ? (
            <button
              type="button"
              disabled={isPending}
              onClick={handleClearShown}
              className="flex h-12 w-full items-center justify-center gap-2 rounded-xl border border-red-500/30 bg-red-500/10 text-sm font-semibold text-expense transition-colors hover:bg-red-500/15 disabled:opacity-50"
            >
              {isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
              Clear shown ({filtered.length})
            </button>
          ) : null}

          <button
            type="button"
            disabled={isPending}
            onClick={handleClearAll}
            className="flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-red-500 text-sm font-semibold text-white transition-colors hover:bg-red-400 disabled:opacity-50"
          >
            {isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
            Clear all transactions ({transactions.length})
          </button>

          <button
            type="button"
            disabled={isPending}
            onClick={() => setClearSheetOpen(false)}
            className="flex h-11 w-full items-center justify-center rounded-xl bg-elevated text-xs font-semibold text-foreground hover:bg-zinc-700"
          >
            Cancel
          </button>
        </div>
      </ResponsiveSheet>
    </div>
  );
}
