"use client";

import { useEffect, useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import { logRentPayment } from "@/app/actions/rooms";
import { ResponsiveSheet } from "@/components/responsive-sheet";
import {
  addMonthsClamped,
  formatIDR,
  formatShortDateID,
  formatThousandInput,
  getTodayWIB,
  isValidISODate,
  parseISODate,
  parseThousandInput,
} from "@/lib/format";
import type { RoomWithMeta } from "@/lib/queries";
import type { PaymentKind } from "@/lib/types";
import { cn } from "@/lib/utils";

interface RoomPaymentModalProps {
  room: RoomWithMeta | null;
  initialKind?: PaymentKind;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function RoomPaymentModal({
  room,
  initialKind = "monthly",
  open,
  onOpenChange,
}: RoomPaymentModalProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();

  const [paymentKind, setPaymentKind] = useState<PaymentKind>(initialKind);
  const [monthsCovered, setMonthsCovered] = useState<number>(1);
  const [amountInput, setAmountInput] = useState("");
  const [occurredAt, setOccurredAt] = useState(() => getTodayWIB());
  const [periodStart, setPeriodStart] = useState(() => getTodayWIB());
  const [note, setNote] = useState("");

  useEffect(() => {
    if (!open || !room) return;
    const today = getTodayWIB();
    const validKind: PaymentKind =
      initialKind === "bundle_3m" && room.bundle3mRate === null
        ? "monthly"
        : initialKind;

    setPaymentKind(validKind);
    setOccurredAt(today);
    setNote("");

    // Default periodStart to existing paid_until for occupied renewals so billing dates don't drift
    const defaultStart =
      room.status === "occupied" && room.paidUntil ? room.paidUntil : today;
    setPeriodStart(defaultStart);

    if (validKind === "bundle_3m" && room.bundle3mRate !== null) {
      setMonthsCovered(3);
      setAmountInput(formatThousandInput(room.bundle3mRate));
    } else if (validKind === "dp") {
      setMonthsCovered(0);
      setAmountInput(formatThousandInput(200_000));
    } else if (validKind === "settlement") {
      setMonthsCovered(1);
      const remaining = Math.max(0, room.monthlyRate - room.unsettledDpTotal);
      setAmountInput(formatThousandInput(remaining || room.monthlyRate));
    } else {
      setMonthsCovered(1);
      setAmountInput(formatThousandInput(room.monthlyRate));
    }
  }, [open, room, initialKind]);

  function handleSelectKind(nextKind: PaymentKind) {
    if (!room) return;
    setPaymentKind(nextKind);
    if (nextKind === "bundle_3m" && room.bundle3mRate !== null) {
      setMonthsCovered(3);
      setAmountInput(formatThousandInput(room.bundle3mRate));
    } else if (nextKind === "dp") {
      setMonthsCovered(0);
      setAmountInput(formatThousandInput(200_000));
    } else if (nextKind === "settlement") {
      setMonthsCovered(1);
      const remaining = Math.max(0, room.monthlyRate - room.unsettledDpTotal);
      setAmountInput(formatThousandInput(remaining || room.monthlyRate));
    } else {
      setMonthsCovered(1);
      setAmountInput(formatThousandInput(room.monthlyRate));
    }
  }

  function handleSettlementMonths(nextMonths: 1 | 3) {
    if (!room) return;
    setMonthsCovered(nextMonths);
    const baseRate =
      nextMonths === 3 && room.bundle3mRate !== null
        ? room.bundle3mRate
        : room.monthlyRate * nextMonths;
    const remaining = Math.max(0, baseRate - room.unsettledDpTotal);
    setAmountInput(formatThousandInput(remaining || baseRate));
  }

  const amount = parseThousandInput(amountInput);

  const preview = useMemo(() => {
    if (!room || !isValidISODate(periodStart)) return null;
    if (paymentKind === "dp") {
      return {
        isDp: true as const,
      };
    }
    const covered =
      paymentKind === "bundle_3m"
        ? 3
        : paymentKind === "settlement"
          ? monthsCovered
          : 1;
    const anchorDay =
      room.billingDay ?? parseISODate(periodStart)?.day ?? null;
    const nextPaidUntil = addMonthsClamped(periodStart, covered, anchorDay);
    const priorDp = paymentKind === "settlement" ? room.unsettledDpTotal : 0;
    const normalizedMonthly = Math.round((amount + priorDp) / covered);
    return {
      isDp: false as const,
      covered,
      nextPaidUntil,
      priorDp,
      normalizedMonthly,
    };
  }, [room, periodStart, paymentKind, monthsCovered, amount]);

  if (!room) return null;

  const canSubmit = amount > 0 && isValidISODate(occurredAt) && isValidISODate(periodStart) && !isPending;
  const kindOptions: Array<{ kind: PaymentKind; label: string }> = [
    { kind: "monthly", label: "1 Month" },
    ...(room.bundle3mRate !== null
      ? [{ kind: "bundle_3m" as const, label: "3 Months" }]
      : []),
    { kind: "dp", label: "DP" },
    { kind: "settlement", label: "Settlement" },
  ];

  function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    if (!room || !canSubmit) return;

    startTransition(async () => {
      const res = await logRentPayment({
        roomId: room.id,
        paymentKind,
        monthsCovered:
          paymentKind === "dp"
            ? 0
            : paymentKind === "bundle_3m"
              ? 3
              : paymentKind === "settlement"
                ? monthsCovered
                : 1,
        amount,
        occurredAt,
        periodStart,
        note: note.trim() || null,
      });

      if (!res.ok) {
        toast.error(res.error);
        return;
      }

      if (paymentKind === "dp") {
        toast.success(`${room.roomCode} booked with DP ${formatIDR(amount)}`);
      } else if (res.data.paidUntil) {
        toast.success(
          `${room.roomCode} paid until ${formatShortDateID(res.data.paidUntil)}`
        );
      } else {
        toast.success(`Saved rent for ${room.roomCode}`);
      }
      onOpenChange(false);
      router.refresh();
    });
  }

  return (
    <ResponsiveSheet
      open={open}
      onOpenChange={onOpenChange}
      title={`Log Rent — ${room.roomCode}${room.tenantName ? ` (${room.tenantName})` : ""}`}
      description={room.propertyName}
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {/* Payment Kind Selector */}
        <div
          className={cn(
            "grid gap-1 rounded-xl bg-elevated p-1",
            kindOptions.length === 4 ? "grid-cols-4" : "grid-cols-3"
          )}
        >
          {kindOptions.map((opt) => (
            <button
              key={opt.kind}
              type="button"
              onClick={() => handleSelectKind(opt.kind)}
              className={cn(
                "min-h-[40px] rounded-lg px-2 text-xs font-semibold transition-all",
                paymentKind === opt.kind
                  ? opt.kind === "bundle_3m"
                    ? "bg-indigo-500/20 text-fahrin"
                    : opt.kind === "dp"
                      ? "bg-blue-500/20 text-booked"
                      : "bg-emerald-500/20 text-income"
                  : "text-muted-foreground hover:text-foreground"
              )}
            >
              {opt.label}
            </button>
          ))}
        </div>

        {/* Settlement period toggle when bundle_3m is available */}
        {paymentKind === "settlement" && room.bundle3mRate !== null ? (
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => handleSettlementMonths(1)}
              className={cn(
                "min-h-[40px] rounded-xl border text-xs font-semibold",
                monthsCovered === 1
                  ? "border-emerald-400 bg-emerald-500/15 text-income"
                  : "border-border bg-elevated text-muted-foreground"
              )}
            >
              Settle 1 Month
            </button>
            <button
              type="button"
              onClick={() => handleSettlementMonths(3)}
              className={cn(
                "min-h-[40px] rounded-xl border text-xs font-semibold",
                monthsCovered === 3
                  ? "border-indigo-400 bg-indigo-500/15 text-fahrin"
                  : "border-border bg-elevated text-muted-foreground"
              )}
            >
              Settle 3 Months
            </button>
          </div>
        ) : null}

        {/* Amount Input */}
        <div className="space-y-1.5">
          <label className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
            Amount (IDR)
          </label>
          <div className="flex h-12 items-center rounded-xl border border-border bg-elevated px-3 focus-within:border-emerald-400">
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
              aria-label="Payment amount"
            />
          </div>
          {paymentKind === "settlement" && room.unsettledDpTotal > 0 ? (
            <p className="text-[11px] text-booked tabular-nums">
              Detected prior DP: {formatIDR(room.unsettledDpTotal)} (auto-included
              in normalized view)
            </p>
          ) : null}
        </div>

        {/* Dates */}
        <div className="grid grid-cols-2 gap-3">
          <div className="space-y-1.5">
            <label className="text-xs font-medium text-muted-foreground">
              Payment Date
            </label>
            <input
              type="date"
              value={occurredAt}
              onChange={(e) => setOccurredAt(e.target.value)}
              required
              className="h-11 w-full rounded-xl border border-border bg-elevated px-3 text-xs font-medium text-foreground tabular-nums outline-none focus:border-emerald-400"
            />
          </div>
          <div className="space-y-1.5">
            <label className="text-xs font-medium text-muted-foreground">
              Period Start
            </label>
            <input
              type="date"
              value={periodStart}
              onChange={(e) => setPeriodStart(e.target.value)}
              required
              className="h-11 w-full rounded-xl border border-border bg-elevated px-3 text-xs font-medium text-foreground tabular-nums outline-none focus:border-emerald-400"
            />
          </div>
        </div>

        {/* Preview Box */}
        {preview ? (
          <div className="rounded-xl border border-border bg-elevated/70 p-3 text-xs">
            {preview.isDp ? (
              <p className="text-booked">
                Marks room as <strong>Booked (DP)</strong> — Paid Until will
                update upon settlement.
              </p>
            ) : (
              <div className="space-y-1">
                <p className="font-semibold text-foreground tabular-nums">
                  New Paid Until: {formatShortDateID(preview.nextPaidUntil)}
                </p>
                <p className="text-muted-foreground tabular-nums">
                  {preview.covered} {preview.covered === 1 ? "month" : "months"}{" "}
                  · {formatIDR(preview.normalizedMonthly)}/mo normalized
                </p>
              </div>
            )}
          </div>
        ) : null}

        {/* Note */}
        <input
          type="text"
          value={note}
          onChange={(e) => setNote(e.target.value)}
          placeholder="Note (e.g. Transfer BCA)"
          maxLength={240}
          className="h-11 w-full rounded-xl border border-border bg-elevated px-3 text-sm text-foreground outline-none placeholder:text-muted-foreground focus:border-emerald-400"
        />

        <button
          type="submit"
          disabled={!canSubmit}
          className={cn(
            "flex h-12 w-full items-center justify-center gap-2 rounded-xl text-sm font-semibold transition-all active:scale-[0.98]",
            canSubmit
              ? "bg-emerald-500 text-zinc-950 hover:bg-emerald-400"
              : "cursor-not-allowed bg-elevated text-muted-foreground opacity-50"
          )}
        >
          {isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
          {amount > 0 ? `Save ${formatIDR(amount)}` : "Save Payment"}
        </button>
      </form>
    </ResponsiveSheet>
  );
}
