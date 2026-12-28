"use client";

import { ResponsiveSheet } from "@/components/responsive-sheet";
import { formatIDR, formatShortDateID } from "@/lib/format";
import type { RoomWithMeta } from "@/lib/queries";
import type { PaymentKind } from "@/lib/types";

export interface RoomHistoryEntry {
  id: number;
  roomId: number;
  transactionId: number;
  paymentKind: PaymentKind;
  monthsCovered: number;
  periodStart: string;
  periodEnd: string;
  normalizedMonthly: number;
  amount: number;
  occurredAt: string;
  note: string | null;
}

const KIND_LABELS: Record<PaymentKind, string> = {
  monthly: "1 Month",
  bundle_3m: "3-Mo Bundle",
  dp: "DP",
  settlement: "Settlement",
};

export function RoomHistorySheet({
  room,
  entries,
  open,
  onOpenChange,
}: {
  room: RoomWithMeta | null;
  entries: readonly RoomHistoryEntry[];
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  if (!room) return null;

  return (
    <ResponsiveSheet
      open={open}
      onOpenChange={onOpenChange}
      title={`Payment History — ${room.roomCode}`}
      description={room.tenantName ?? room.propertyName}
    >
      {entries.length === 0 ? (
        <div className="rounded-xl border border-dashed border-border py-8 text-center text-sm text-muted-foreground">
          No rent payments logged for {room.roomCode} yet.
        </div>
      ) : (
        <div className="space-y-2.5">
          {entries.map((entry) => (
            <div
              key={entry.id}
              className="rounded-xl border border-border bg-elevated/40 p-3"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="rounded-full bg-emerald-500/15 px-2 py-0.5 text-[11px] font-semibold text-income">
                  {KIND_LABELS[entry.paymentKind]}
                </span>
                <span className="text-sm font-bold text-income tabular-nums">
                  +{formatIDR(entry.amount)}
                </span>
              </div>
              <div className="mt-2 flex items-center justify-between text-xs text-muted-foreground tabular-nums">
                <span>Paid {formatShortDateID(entry.occurredAt)}</span>
                {entry.monthsCovered > 0 ? (
                  <span>
                    {formatShortDateID(entry.periodStart)} →{" "}
                    {formatShortDateID(entry.periodEnd)}
                  </span>
                ) : (
                  <span>Awaiting settlement</span>
                )}
              </div>
              {entry.note ? (
                <p className="mt-1 text-xs text-muted-foreground">
                  {entry.note}
                </p>
              ) : null}
            </div>
          ))}
        </div>
      )}
    </ResponsiveSheet>
  );
}
