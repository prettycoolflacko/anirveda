"use client";

import { useState } from "react";
import { ChevronDown, ChevronUp } from "lucide-react";
import { CategoryIcon } from "@/components/category-icon";
import { ConfirmBillSheet } from "@/components/confirm-bill-sheet";
import { RoomPaymentModal } from "@/components/room-payment-modal";
import { diffDays, formatIDR } from "@/lib/format";
import { getRoomDueState } from "@/lib/finance";
import type { RecurringRuleWithMeta, RoomWithMeta } from "@/lib/queries";
import { cn } from "@/lib/utils";

interface DueActionsBannerProps {
  dueRooms: readonly RoomWithMeta[];
  dueBills: readonly RecurringRuleWithMeta[];
  todayWIB: string;
}

export function DueActionsBanner({
  dueRooms,
  dueBills,
  todayWIB,
}: DueActionsBannerProps) {
  const [expanded, setExpanded] = useState(false);
  const [activeRoom, setActiveRoom] = useState<RoomWithMeta | null>(null);
  const [activeBill, setActiveBill] = useState<RecurringRuleWithMeta | null>(
    null
  );

  const totalCount = dueRooms.length + dueBills.length;
  if (totalCount === 0) return null;

  type QueueItem =
    | { kind: "room"; key: string; sortDate: string; room: RoomWithMeta }
    | { kind: "bill"; key: string; sortDate: string; rule: RecurringRuleWithMeta };

  const queue: QueueItem[] = [
    ...dueRooms.map((room) => ({
      kind: "room" as const,
      key: `room-${room.id}`,
      sortDate: room.paidUntil ?? "0000-01-01",
      room,
    })),
    ...dueBills.map((rule) => ({
      kind: "bill" as const,
      key: `bill-${rule.id}`,
      sortDate: rule.nextDueDate,
      rule,
    })),
  ].sort((a, b) => a.sortDate.localeCompare(b.sortDate));

  const visibleItems = expanded ? queue : queue.slice(0, 4);
  const hasOverdue =
    dueRooms.some((r) => getRoomDueState(r, todayWIB).status === "overdue") ||
    dueBills.some((b) => diffDays(todayWIB, b.nextDueDate) < 0);

  return (
    <section className="space-y-2.5">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <h2 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
            Action Needed
          </h2>
          <span
            className={cn(
              "rounded-full px-2 py-0.5 text-[11px] font-bold tabular-nums",
              hasOverdue
                ? "bg-red-500/15 text-expense"
                : "bg-amber-500/15 text-warning"
            )}
          >
            {totalCount}
          </span>
        </div>
      </div>

      <div className="space-y-2">
        {visibleItems.map((item) => {
          if (item.kind === "room") {
            const room = item.room;
            const due = getRoomDueState(room, todayWIB);
            const isOverdue = due.status === "overdue";
            const isFahrin = room.propertySlug === "fahrin";
            return (
              <div
                key={item.key}
                className="flex items-center justify-between gap-3 rounded-xl border border-border bg-surface p-3"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <span
                      className={cn(
                        "h-2 w-2 shrink-0 rounded-full",
                        isFahrin ? "bg-indigo-400" : "bg-teal-400"
                      )}
                    />
                    <p className="truncate text-sm font-medium text-foreground">
                      <span className="font-mono text-xs font-bold">
                        {room.roomCode}
                      </span>
                      {room.tenantName ? ` · ${room.tenantName}` : ""}
                    </p>
                  </div>
                  <p
                    className={cn(
                      "mt-0.5 truncate pl-4 text-xs tabular-nums",
                      isOverdue ? "text-expense" : "text-warning"
                    )}
                  >
                    {due.label} · {formatIDR(room.monthlyRate)}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveRoom(room)}
                  className="flex min-h-[44px] shrink-0 items-center justify-center rounded-lg bg-emerald-500/15 px-4 text-xs font-semibold text-income transition-transform hover:bg-emerald-500/25 active:scale-95"
                >
                  Pay
                </button>
              </div>
            );
          }

          const rule = item.rule;
          const days = diffDays(todayWIB, rule.nextDueDate);
          const isOverdue = days < 0;
          const dueText =
            days < 0
              ? `Overdue ${Math.abs(days)}d`
              : days === 0
                ? "Due today"
                : days === 1
                  ? "Due tomorrow"
                  : `Due in ${days}d`;
          return (
            <div
              key={item.key}
              className="flex items-center justify-between gap-3 rounded-xl border border-border bg-surface p-3"
            >
              <div className="flex min-w-0 flex-1 items-center gap-2.5">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-amber-500/15 text-warning">
                  <CategoryIcon name={rule.categoryIcon} className="h-4 w-4" />
                </div>
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium text-foreground">
                    {rule.title}
                  </p>
                  <p
                    className={cn(
                      "truncate text-xs tabular-nums",
                      isOverdue ? "text-expense" : "text-warning"
                    )}
                  >
                    {dueText} · {formatIDR(rule.amount)}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setActiveBill(rule)}
                className="flex min-h-[44px] shrink-0 items-center justify-center rounded-lg bg-amber-500/15 px-4 text-xs font-semibold text-warning transition-transform hover:bg-amber-500/25 active:scale-95"
              >
                Log
              </button>
            </div>
          );
        })}
      </div>

      {queue.length > 4 ? (
        <button
          type="button"
          onClick={() => setExpanded((prev) => !prev)}
          className="flex min-h-[40px] w-full items-center justify-center gap-1 rounded-xl border border-border bg-surface text-xs font-medium text-muted-foreground hover:text-foreground"
        >
          {expanded ? (
            <>
              Show less <ChevronUp className="h-3.5 w-3.5" />
            </>
          ) : (
            <>
              Show all ({queue.length}) <ChevronDown className="h-3.5 w-3.5" />
            </>
          )}
        </button>
      ) : null}

      <RoomPaymentModal
        room={activeRoom}
        open={activeRoom !== null}
        onOpenChange={(next) => {
          if (!next) setActiveRoom(null);
        }}
      />

      <ConfirmBillSheet
        rule={activeBill}
        open={activeBill !== null}
        onOpenChange={(next) => {
          if (!next) setActiveBill(null);
        }}
      />
    </section>
  );
}
