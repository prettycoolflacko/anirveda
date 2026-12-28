"use client";

import { useEffect, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import {
  Database,
  Download,
  Loader2,
  LogOut,
  Moon,
  Save,
  Sun,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";
import {
  updateCategoryBudget,
  updateRecurringRule,
  updateRoomRates,
} from "@/app/actions/recurring";
import { clearTransactions } from "@/app/actions/transactions";
import { logoutAction } from "@/app/login/actions";
import {
  formatThousandInput,
  parseThousandInput,
} from "@/lib/format";
import type { RecurringRuleWithMeta, RoomWithMeta } from "@/lib/queries";
import { cn } from "@/lib/utils";

interface BudgetCategory {
  id: number;
  name: string;
  monthlyBudget: number;
}

export function SettingsView({
  personalCategories,
  recurringRules,
  rooms,
  ownerEmail,
}: {
  personalCategories: readonly BudgetCategory[];
  recurringRules: readonly RecurringRuleWithMeta[];
  rooms: readonly RoomWithMeta[];
  ownerEmail: string;
}) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [theme, setTheme] = useState<"dark" | "light">("dark");
  const [confirmClearAll, setConfirmClearAll] = useState(false);

  function handleClearAll() {
    startTransition(async () => {
      const res = await clearTransactions({ mode: "all" });
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      toast.success(`Cleared ${res.data.deletedCount} transactions`);
      setConfirmClearAll(false);
      router.refresh();
    });
  }

  useEffect(() => {
    const isDark = document.documentElement.classList.contains("dark");
    setTheme(isDark ? "dark" : "light");
  }, []);

  function toggleTheme(next: "dark" | "light") {
    setTheme(next);
    if (next === "dark") {
      document.documentElement.classList.add("dark");
    } else {
      document.documentElement.classList.remove("dark");
    }
    try {
      localStorage.setItem("kos-theme", next);
    } catch {
      // Ignore storage errors
    }
  }

  return (
    <div className="space-y-6 pt-4 md:pt-0">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-lg font-bold tracking-tight text-foreground">
            Settings
          </h1>
          <p className="text-xs text-muted-foreground">{ownerEmail}</p>
        </div>

        {/* Theme Switcher */}
        <div className="flex h-10 items-center rounded-xl bg-elevated p-1">
          <button
            type="button"
            onClick={() => toggleTheme("dark")}
            aria-label="Dark mode"
            className={cn(
              "flex h-8 w-9 items-center justify-center rounded-lg transition-colors",
              theme === "dark"
                ? "bg-surface text-foreground shadow-sm"
                : "text-muted-foreground"
            )}
          >
            <Moon className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => toggleTheme("light")}
            aria-label="Light mode"
            className={cn(
              "flex h-8 w-9 items-center justify-center rounded-lg transition-colors",
              theme === "light"
                ? "bg-surface text-foreground shadow-sm"
                : "text-muted-foreground"
            )}
          >
            <Sun className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Data & Backup */}
      <section className="space-y-3 rounded-2xl border border-border bg-surface p-4">
        <h2 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
          Data &amp; Backup
        </h2>
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          <a
            href="/api/backup"
            className="flex h-12 items-center justify-center gap-2 rounded-xl bg-emerald-500 text-sm font-semibold text-zinc-950 transition-transform hover:bg-emerald-400 active:scale-[0.98]"
          >
            <Database className="h-4 w-4" />
            Download SQLite (.db)
          </a>
          <a
            href="/api/export"
            className="flex h-12 items-center justify-center gap-2 rounded-xl border border-border bg-elevated text-sm font-semibold text-foreground transition-transform hover:bg-zinc-700 active:scale-[0.98]"
          >
            <Download className="h-4 w-4 text-income" />
            Export All CSV
          </a>
        </div>
        <p className="text-[11px] text-muted-foreground">
          SQLite backup uses WAL-safe online snapshots (never copies a live
          database file directly).
        </p>

        {confirmClearAll ? (
          <div className="space-y-2 rounded-xl border border-red-500/40 bg-red-500/10 p-3">
            <p className="text-xs font-medium text-expense">
              Permanently delete all transactions and recalculate room payment
              dates? Properties, rooms, budgets, and recurring bills stay intact.
            </p>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                disabled={isPending}
                onClick={() => setConfirmClearAll(false)}
                className="min-h-[40px] rounded-lg bg-elevated text-xs font-semibold text-foreground"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={isPending}
                onClick={handleClearAll}
                className="flex min-h-[40px] items-center justify-center gap-1.5 rounded-lg bg-red-500 text-xs font-semibold text-white hover:bg-red-400 disabled:opacity-50"
              >
                {isPending ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : null}
                Confirm Clear
              </button>
            </div>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => setConfirmClearAll(true)}
            className="flex h-11 w-full items-center justify-center gap-2 rounded-xl border border-red-500/30 bg-red-500/10 text-xs font-semibold text-expense transition-colors hover:bg-red-500/15"
          >
            <Trash2 className="h-4 w-4" />
            Clear All Transactions
          </button>
        )}
      </section>

      {/* Personal Monthly Budgets */}
      <section className="space-y-3 rounded-2xl border border-border bg-surface p-4">
        <h2 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
          Personal Monthly Budgets
        </h2>
        <div className="space-y-2.5">
          {personalCategories.map((cat) => (
            <BudgetEditorRow
              key={cat.id}
              category={cat}
              onSaved={() => router.refresh()}
            />
          ))}
        </div>
      </section>

      {/* Recurring Bills */}
      <section className="space-y-3 rounded-2xl border border-border bg-surface p-4">
        <h2 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
          Recurring Bills (Listrik / Wi-Fi / Fixed)
        </h2>
        <div className="space-y-3">
          {recurringRules.map((rule) => (
            <RecurringRuleRow
              key={rule.id}
              rule={rule}
              onSaved={() => router.refresh()}
            />
          ))}
        </div>
      </section>

      {/* Room Rates */}
      <section className="space-y-3 rounded-2xl border border-border bg-surface p-4">
        <h2 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
          Room Rates
        </h2>
        <div className="space-y-2.5">
          {rooms.map((room) => (
            <RoomRateRow
              key={room.id}
              room={room}
              onSaved={() => router.refresh()}
            />
          ))}
        </div>
      </section>

      {/* Sign Out */}
      <section>
        <button
          type="button"
          disabled={isPending}
          onClick={() => startTransition(() => logoutAction())}
          className="flex h-12 w-full items-center justify-center gap-2 rounded-xl border border-red-500/30 bg-red-500/10 text-sm font-semibold text-expense transition-colors hover:bg-red-500/15 disabled:opacity-50"
        >
          {isPending ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : (
            <LogOut className="h-4 w-4" />
          )}
          Sign Out
        </button>
      </section>
    </div>
  );
}

function BudgetEditorRow({
  category,
  onSaved,
}: {
  category: BudgetCategory;
  onSaved: () => void;
}) {
  const [value, setValue] = useState(
    category.monthlyBudget > 0 ? formatThousandInput(category.monthlyBudget) : ""
  );
  const [isPending, startTransition] = useTransition();

  function save() {
    const amount = parseThousandInput(value);
    startTransition(async () => {
      const res = await updateCategoryBudget({
        categoryId: category.id,
        monthlyBudget: amount,
      });
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      toast.success(`Updated ${category.name} budget`);
      onSaved();
    });
  }

  return (
    <div className="flex items-center gap-2">
      <span className="min-w-[96px] text-sm font-medium text-foreground">
        {category.name}
      </span>
      <div className="flex h-11 flex-1 items-center rounded-xl border border-border bg-elevated px-3">
        <span className="mr-1.5 text-xs text-muted-foreground">Rp</span>
        <input
          type="text"
          inputMode="numeric"
          pattern="[0-9.]*"
          value={value}
          onChange={(e) => setValue(formatThousandInput(e.target.value))}
          placeholder="0"
          className="w-full bg-transparent text-sm font-semibold text-foreground tabular-nums outline-none"
        />
      </div>
      <button
        type="button"
        onClick={save}
        disabled={isPending}
        aria-label={`Save ${category.name} budget`}
        className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-elevated text-income hover:bg-zinc-700 disabled:opacity-50"
      >
        {isPending ? (
          <Loader2 className="h-4 w-4 animate-spin" />
        ) : (
          <Save className="h-4 w-4" />
        )}
      </button>
    </div>
  );
}

function RecurringRuleRow({
  rule,
  onSaved,
}: {
  rule: RecurringRuleWithMeta;
  onSaved: () => void;
}) {
  const [amountInput, setAmountInput] = useState(formatThousandInput(rule.amount));
  const [nextDueDate, setNextDueDate] = useState(rule.nextDueDate);
  const [isActive, setIsActive] = useState(rule.isActive);
  const [isPending, startTransition] = useTransition();

  function save() {
    const amount = parseThousandInput(amountInput);
    if (amount <= 0) {
      toast.error("Amount must be greater than 0");
      return;
    }
    startTransition(async () => {
      const res = await updateRecurringRule({
        ruleId: rule.id,
        amount,
        nextDueDate,
        isActive,
      });
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      toast.success(`Updated ${rule.title}`);
      onSaved();
    });
  }

  return (
    <div className="space-y-2 rounded-xl border border-border bg-elevated/35 p-3">
      <div className="flex items-center justify-between gap-2">
        <div>
          <p className="text-sm font-semibold text-foreground">{rule.title}</p>
          <p className="text-[11px] text-muted-foreground">
            {rule.frequency === "every_n_days"
              ? `Every ${rule.intervalDays ?? 20} days`
              : `Monthly · day ${rule.dayOfMonth ?? 1}`}
          </p>
        </div>
        <button
          type="button"
          onClick={() => setIsActive((prev) => !prev)}
          className={cn(
            "min-h-[32px] rounded-full px-2.5 text-[11px] font-semibold",
            isActive
              ? "bg-emerald-500/15 text-income"
              : "bg-zinc-600/20 text-muted-foreground"
          )}
        >
          {isActive ? "Active" : "Paused"}
        </button>
      </div>

      <div className="grid grid-cols-[1fr_132px_44px] gap-2">
        <div className="flex h-11 items-center rounded-xl border border-border bg-elevated px-2.5">
          <span className="mr-1 text-xs text-muted-foreground">Rp</span>
          <input
            type="text"
            inputMode="numeric"
            pattern="[0-9.]*"
            value={amountInput}
            onChange={(e) => setAmountInput(formatThousandInput(e.target.value))}
            className="w-full bg-transparent text-xs font-semibold text-foreground tabular-nums outline-none"
          />
        </div>
        <input
          type="date"
          value={nextDueDate}
          onChange={(e) => setNextDueDate(e.target.value)}
          className="h-11 rounded-xl border border-border bg-elevated px-2 text-xs text-foreground tabular-nums outline-none"
        />
        <button
          type="button"
          onClick={save}
          disabled={isPending}
          aria-label={`Save ${rule.title}`}
          className="flex h-11 w-11 items-center justify-center rounded-xl bg-elevated text-income hover:bg-zinc-700 disabled:opacity-50"
        >
          {isPending ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : (
            <Save className="h-4 w-4" />
          )}
        </button>
      </div>
    </div>
  );
}

function RoomRateRow({
  room,
  onSaved,
}: {
  room: RoomWithMeta;
  onSaved: () => void;
}) {
  const [monthly, setMonthly] = useState(formatThousandInput(room.monthlyRate));
  const [bundle, setBundle] = useState(
    room.bundle3mRate !== null ? formatThousandInput(room.bundle3mRate) : ""
  );
  const [isPending, startTransition] = useTransition();

  function save() {
    const monthlyRate = parseThousandInput(monthly);
    const bundle3mRate = bundle.trim() ? parseThousandInput(bundle) : null;
    if (monthlyRate <= 0) {
      toast.error("Monthly rate must be greater than 0");
      return;
    }
    startTransition(async () => {
      const res = await updateRoomRates({
        roomId: room.id,
        monthlyRate,
        bundle3mRate: bundle3mRate && bundle3mRate > 0 ? bundle3mRate : null,
      });
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      toast.success(`Updated rates for ${room.roomCode}`);
      onSaved();
    });
  }

  return (
    <div className="grid grid-cols-[54px_1fr_1fr_44px] items-center gap-2">
      <span
        className={cn(
          "rounded-lg px-2 py-2 text-center font-mono text-xs font-bold",
          room.propertySlug === "fahrin"
            ? "bg-indigo-500/15 text-fahrin"
            : "bg-teal-500/15 text-karmel"
        )}
      >
        {room.roomCode}
      </span>
      <input
        type="text"
        inputMode="numeric"
        pattern="[0-9.]*"
        value={monthly}
        onChange={(e) => setMonthly(formatThousandInput(e.target.value))}
        aria-label={`${room.roomCode} monthly rate`}
        placeholder="Monthly"
        className="h-11 rounded-xl border border-border bg-elevated px-2.5 text-xs font-semibold text-foreground tabular-nums outline-none"
      />
      <input
        type="text"
        inputMode="numeric"
        pattern="[0-9.]*"
        value={bundle}
        onChange={(e) => setBundle(formatThousandInput(e.target.value))}
        aria-label={`${room.roomCode} 3-month bundle rate`}
        placeholder="No 3m"
        className="h-11 rounded-xl border border-border bg-elevated px-2.5 text-xs text-foreground tabular-nums outline-none placeholder:text-muted-foreground"
      />
      <button
        type="button"
        onClick={save}
        disabled={isPending}
        aria-label={`Save ${room.roomCode} rates`}
        className="flex h-11 w-11 items-center justify-center rounded-xl bg-elevated text-income hover:bg-zinc-700 disabled:opacity-50"
      >
        {isPending ? (
          <Loader2 className="h-4 w-4 animate-spin" />
        ) : (
          <Save className="h-4 w-4" />
        )}
      </button>
    </div>
  );
}
