"use client";

import { useEffect, useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Loader2, X } from "lucide-react";
import { toast } from "sonner";
import { createTransaction } from "@/app/actions/transactions";
import { CategoryIcon } from "@/components/category-icon";
import { useQuickAdd } from "@/components/quick-add-context";
import { ResponsiveSheet } from "@/components/responsive-sheet";
import {
  formatIDR,
  formatThousandInput,
  getTodayWIB,
  parseThousandInput,
} from "@/lib/format";
import type { PropertySlug, TransactionScope, TransactionType } from "@/lib/types";
import { cn } from "@/lib/utils";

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

const EXPENSE_SORT_ORDER = new Map<string, number>([
  ["Bensin", 0],
  ["GoFood", 1],
  ["Lain-lain", 2],
  ["Listrik PLN", 3],
  ["Wi-Fi", 4],
  ["Maintenance Kos", 5],
  ["Uang Saku", 6],
  ["Gym", 7],
]);

const QUICK_CHIPS = [
  { label: "+25k", value: 25_000 },
  { label: "+50k", value: 50_000 },
  { label: "+100k", value: 100_000 },
  { label: "+200k", value: 200_000 },
] as const;

export function QuickAddDrawer({
  categories,
  properties,
}: {
  categories: readonly CategoryOption[];
  properties: readonly PropertyOption[];
}) {
  const router = useRouter();
  const { open, preset, setOpen } = useQuickAdd();
  const [isPending, startTransition] = useTransition();

  const [type, setType] = useState<TransactionType>("expense");
  const [amountInput, setAmountInput] = useState("");
  const [categoryId, setCategoryId] = useState<number | null>(null);
  const [propertyId, setPropertyId] = useState<number | null>(null);
  const [occurredAt, setOccurredAt] = useState(() => getTodayWIB());
  const [note, setNote] = useState("");

  useEffect(() => {
    if (!open) return;
    const nextType = preset?.type ?? "expense";
    setType(nextType);
    setAmountInput("");
    setOccurredAt(getTodayWIB());
    setNote("");
    if (preset?.categoryId !== undefined) {
      setCategoryId(preset.categoryId);
    } else {
      setCategoryId(null);
    }
    if (preset?.propertyId !== undefined) {
      setPropertyId(preset.propertyId);
    } else {
      setPropertyId(null);
    }
  }, [open, preset]);

  // Desktop keyboard shortcut: press 'n' outside inputs to open Quick-Add
  const { openQuickAdd } = useQuickAdd();
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key.toLowerCase() !== "n" || event.metaKey || event.ctrlKey || event.altKey) {
        return;
      }
      const target = event.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.tagName === "SELECT" ||
          target.isContentEditable)
      ) {
        return;
      }
      if (!open) {
        event.preventDefault();
        openQuickAdd();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, openQuickAdd]);

  const filteredCategories = useMemo(() => {
    const list = categories.filter((c) => c.type === type);
    if (type === "expense") {
      return [...list].sort(
        (a, b) =>
          (EXPENSE_SORT_ORDER.get(a.name) ?? 99) -
          (EXPENSE_SORT_ORDER.get(b.name) ?? 99)
      );
    }
    return list;
  }, [categories, type]);

  const selectedCategory = useMemo(
    () => categories.find((c) => c.id === categoryId) ?? null,
    [categories, categoryId]
  );

  const amount = parseThousandInput(amountInput);
  const needsProperty = selectedCategory?.scope === "kos";
  const canSubmit =
    amount > 0 &&
    selectedCategory !== null &&
    (!needsProperty || propertyId !== null) &&
    !isPending;

  function handleTypeSwitch(nextType: TransactionType) {
    setType(nextType);
    const matches = categories.filter((c) => c.type === nextType);
    if (matches.length === 1 && matches[0]) {
      setCategoryId(matches[0].id);
      if (matches[0].scope !== "kos") setPropertyId(null);
    } else {
      setCategoryId(null);
      setPropertyId(null);
    }
  }

  function handleAddChip(delta: number) {
    const next = amount + delta;
    setAmountInput(formatThousandInput(next));
  }

  function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    if (!canSubmit || !selectedCategory) return;

    startTransition(async () => {
      const res = await createTransaction({
        categoryId: selectedCategory.id,
        propertyId: needsProperty ? propertyId : null,
        amount,
        occurredAt,
        note: note.trim() || null,
      });

      if (!res.ok) {
        toast.error(res.error);
        return;
      }

      toast.success(`Saved ${formatIDR(amount)} · ${selectedCategory.name}`);
      setOpen(false);
      router.refresh();
    });
  }

  return (
    <ResponsiveSheet
      open={open}
      onOpenChange={setOpen}
      title="Quick Log"
      fileName="quick_add.exe"
      description="Record an expense or income in seconds."
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {/* Type Toggle */}
        <div className="grid h-11 grid-cols-2 rounded-xl bg-elevated p-1">
          <button
            type="button"
            onClick={() => handleTypeSwitch("expense")}
            className={cn(
              "rounded-lg text-sm font-semibold transition-all active:scale-[0.98]",
              type === "expense"
                ? "bg-red-500/15 text-expense shadow-sm"
                : "text-muted-foreground hover:text-foreground"
            )}
          >
            Expense
          </button>
          <button
            type="button"
            onClick={() => handleTypeSwitch("income")}
            className={cn(
              "rounded-lg text-sm font-semibold transition-all active:scale-[0.98]",
              type === "income"
                ? "bg-emerald-500/15 text-income shadow-sm"
                : "text-muted-foreground hover:text-foreground"
            )}
          >
            Income
          </button>
        </div>

        {/* Hero Amount Input */}
        <div className="relative flex items-center justify-center rounded-2xl border border-border bg-elevated/50 px-4 py-4">
          <span className="mr-2 text-lg font-medium text-muted-foreground">
            Rp
          </span>
          <input
            type="text"
            inputMode="numeric"
            pattern="[0-9.]*"
            placeholder="0"
            value={amountInput}
            onChange={(e) => setAmountInput(formatThousandInput(e.target.value))}
            className="w-44 bg-transparent text-center text-4xl font-bold tracking-tight text-foreground tabular-nums outline-none placeholder:text-zinc-600"
            aria-label="Amount in Rupiah"
          />
          {amount > 0 ? (
            <button
              type="button"
              onClick={() => setAmountInput("")}
              className="absolute right-3 flex h-8 w-8 items-center justify-center rounded-full bg-elevated text-muted-foreground hover:text-foreground"
              aria-label="Clear amount"
            >
              <X className="h-4 w-4" />
            </button>
          ) : null}
        </div>

        {/* Quick-Add Additive Chips */}
        <div className="grid grid-cols-4 gap-2">
          {QUICK_CHIPS.map((chip) => (
            <button
              key={chip.value}
              type="button"
              onClick={() => handleAddChip(chip.value)}
              className="min-h-[44px] rounded-xl border border-border bg-elevated text-xs font-semibold text-foreground tabular-nums transition-transform hover:border-zinc-600 active:scale-95"
            >
              {chip.label}
            </button>
          ))}
        </div>

        {/* Category Grid */}
        <div className="space-y-2">
          <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
            Category
          </p>
          <div className="grid grid-cols-3 gap-2">
            {filteredCategories.map((cat) => {
              const isSelected = categoryId === cat.id;
              const isKos = cat.scope === "kos";
              return (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => {
                    setCategoryId(cat.id);
                    if (!isKos) setPropertyId(null);
                  }}
                  className={cn(
                    "flex min-h-[64px] flex-col items-center justify-center gap-1.5 rounded-xl border p-2 text-center transition-all active:scale-[0.98]",
                    isSelected
                      ? isKos
                        ? "border-indigo-400 bg-indigo-500/15 text-fahrin"
                        : "border-emerald-400 bg-emerald-500/15 text-income"
                      : "border-border bg-elevated/40 text-foreground hover:border-zinc-600"
                  )}
                >
                  <CategoryIcon name={cat.icon} className="h-4 w-4" />
                  <span className="line-clamp-1 text-[11px] font-medium">
                    {cat.name === "Maintenance Kos" ? "Maintenance" : cat.name}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Conditional Property Selector (Kos scope only) */}
        {needsProperty ? (
          <div className="space-y-2">
            <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              Property (Required)
            </p>
            <div className="grid grid-cols-2 gap-2">
              {properties.map((prop) => {
                const isSelected = propertyId === prop.id;
                const isFahrin = prop.slug === "fahrin";
                return (
                  <button
                    key={prop.id}
                    type="button"
                    onClick={() => setPropertyId(prop.id)}
                    className={cn(
                      "min-h-[44px] rounded-xl border px-3 text-xs font-semibold transition-all active:scale-[0.98]",
                      isSelected
                        ? isFahrin
                          ? "border-indigo-400 bg-indigo-500/15 text-fahrin"
                          : "border-teal-400 bg-teal-500/15 text-karmel"
                        : "border-border bg-elevated/40 text-muted-foreground hover:text-foreground"
                    )}
                  >
                    {prop.name}
                  </button>
                );
              })}
            </div>
          </div>
        ) : null}

        {/* Compact Date + Note Row */}
        <div className="grid grid-cols-[136px_1fr] gap-2">
          <input
            type="date"
            value={occurredAt}
            onChange={(e) => setOccurredAt(e.target.value)}
            required
            aria-label="Date"
            className="h-11 rounded-xl border border-border bg-elevated px-3 text-xs font-medium text-foreground tabular-nums outline-none focus:border-emerald-400"
          />
          <input
            type="text"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="Note (optional)"
            maxLength={240}
            className="h-11 rounded-xl border border-border bg-elevated px-3 text-sm text-foreground outline-none placeholder:text-muted-foreground focus:border-emerald-400"
          />
        </div>

        {/* Sticky Submit CTA */}
        <button
          type="submit"
          disabled={!canSubmit}
          className={cn(
            "flex h-12 w-full items-center justify-center gap-2 rounded-xl text-sm font-semibold transition-all active:scale-[0.98]",
            canSubmit
              ? type === "expense"
                ? "bg-emerald-500 text-zinc-950 hover:bg-emerald-400"
                : "bg-emerald-500 text-zinc-950 hover:bg-emerald-400"
              : "cursor-not-allowed bg-elevated text-muted-foreground opacity-50"
          )}
        >
          {isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
          {amount > 0
            ? `Save ${type === "expense" ? "Expense" : "Income"} · ${formatIDR(amount)}`
            : `Save ${type === "expense" ? "Expense" : "Income"}`}
        </button>
      </form>
    </ResponsiveSheet>
  );
}
