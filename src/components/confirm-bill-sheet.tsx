"use client";

import { useEffect, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import { confirmRecurringBill } from "@/app/actions/recurring";
import { ResponsiveSheet } from "@/components/responsive-sheet";
import {
  addDays,
  addMonthsClamped,
  formatIDR,
  formatShortDateID,
  formatThousandInput,
  getTodayWIB,
  isValidISODate,
  parseThousandInput,
} from "@/lib/format";
import type { RecurringRuleWithMeta } from "@/lib/queries";
import { cn } from "@/lib/utils";

interface ConfirmBillSheetProps {
  rule: RecurringRuleWithMeta | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function ConfirmBillSheet({
  rule,
  open,
  onOpenChange,
}: ConfirmBillSheetProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();

  const [amountInput, setAmountInput] = useState("");
  const [occurredAt, setOccurredAt] = useState(() => getTodayWIB());
  const [note, setNote] = useState("");

  useEffect(() => {
    if (!open || !rule) return;
    setAmountInput(formatThousandInput(rule.amount));
    setOccurredAt(getTodayWIB());
    setNote("");
  }, [open, rule]);

  if (!rule) return null;

  const amount = parseThousandInput(amountInput);
  const canSubmit = amount > 0 && isValidISODate(occurredAt) && !isPending;
  const nextDuePreview = isValidISODate(occurredAt)
    ? rule.frequency === "every_n_days"
      ? addDays(occurredAt, rule.intervalDays ?? 20)
      : addMonthsClamped(rule.nextDueDate, 1, rule.dayOfMonth ?? 1)
    : null;

  function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    if (!rule || !canSubmit) return;

    startTransition(async () => {
      const res = await confirmRecurringBill({
        ruleId: rule.id,
        amount,
        occurredAt,
        note: note.trim() || null,
      });

      if (!res.ok) {
        toast.error(res.error);
        return;
      }

      toast.success(
        `Logged ${rule.title} · next due ${formatShortDateID(res.data.nextDueDate)}`
      );
      onOpenChange(false);
      router.refresh();
    });
  }

  return (
    <ResponsiveSheet
      open={open}
      onOpenChange={onOpenChange}
      title={`Confirm Bill — ${rule.title}`}
      description={
        rule.frequency === "every_n_days"
          ? `Resets ${rule.intervalDays ?? 20}-day timer from actual purchase date.`
          : `Monthly bill anchored on day ${rule.dayOfMonth ?? 1}.`
      }
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="space-y-1.5">
          <label className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
            Amount (IDR)
          </label>
          <div className="flex h-12 items-center rounded-xl border border-border bg-elevated px-3 focus-within:border-amber-400">
            <span className="mr-2 text-sm font-medium text-muted-foreground">
              Rp
            </span>
            <input
              type="text"
              inputMode="numeric"
              pattern="[0-9.]*"
              value={amountInput}
              onChange={(e) => setAmountInput(formatThousandInput(e.target.value))}
              className="w-full bg-transparent text-lg font-bold text-foreground tabular-nums outline-none"
            />
          </div>
        </div>

        <div className="space-y-1.5">
          <label className="text-xs font-medium text-muted-foreground">
            Actual Payment Date
          </label>
          <input
            type="date"
            value={occurredAt}
            onChange={(e) => setOccurredAt(e.target.value)}
            required
            className="h-11 w-full rounded-xl border border-border bg-elevated px-3 text-sm text-foreground tabular-nums outline-none focus:border-amber-400"
          />
        </div>

        {nextDuePreview ? (
          <div className="rounded-xl border border-border bg-elevated/70 p-3 text-xs text-muted-foreground tabular-nums">
            Next due date will advance to{" "}
            <strong className="text-foreground">
              {formatShortDateID(nextDuePreview)}
            </strong>
            .
          </div>
        ) : null}

        <input
          type="text"
          value={note}
          onChange={(e) => setNote(e.target.value)}
          placeholder="Note (optional)"
          maxLength={240}
          className="h-11 w-full rounded-xl border border-border bg-elevated px-3 text-sm text-foreground outline-none placeholder:text-muted-foreground focus:border-amber-400"
        />

        <button
          type="submit"
          disabled={!canSubmit}
          className={cn(
            "flex h-12 w-full items-center justify-center gap-2 rounded-xl text-sm font-semibold transition-all active:scale-[0.98]",
            canSubmit
              ? "bg-amber-400 text-zinc-950 hover:bg-amber-300"
              : "cursor-not-allowed bg-elevated text-muted-foreground opacity-50"
          )}
        >
          {isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
          Confirm Paid · {formatIDR(amount)}
        </button>
      </form>
    </ResponsiveSheet>
  );
}
