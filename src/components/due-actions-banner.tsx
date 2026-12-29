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

type QueueItem =
  | { kind: "room"; key: string; sortDate: string; room: RoomWithMeta }
  | { kind: "bill"; key: string; sortDate: string; rule: RecurringRuleWithMeta };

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

  return (
    <section className="space-y-2.5" aria-label="Action needed">
      <h3 className="font-display text-[11px] leading-relaxed text-paper">
        action needed ({totalCount})
      </h3>

      <ul className="space-y-2">
        {visibleItems.map((item) => {
          if (item.kind === "room") {
            const room = item.room;
            const due = getRoomDueState(room, todayWIB);
            const isOverdue = due.status === "overdue";
            return (
              <li
                key={item.key}
                className="flex items-center justify-between gap-3 border-2 border-border bg-surface p-3"
              >
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={cn(
                        "px-tag",
                        isOverdue ? "text-pink" : "text-sun"
                      )}
                    >
                      {isOverdue ? "OVERDUE" : "DUE SOON"}
                    </span>
                    <span className="truncate text-sm font-semibold">
                      <span className="font-mono text-xs font-bold">
                        {room.roomCode}
                      </span>
                      {room.tenantName ? ` ${room.tenantName}` : ""}
                    </span>
                  </div>
                  <p className="text-xs text-muted-foreground tabular-nums">
                    {due.label} · {formatIDR(room.monthlyRate)}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveRoom(room)}
                  className="px-btn px-btn-mint shrink-0"
                >
                  PAY
                </button>
              </li>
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
            <li
              key={item.key}
              className="flex items-center justify-between gap-3 border-2 border-border bg-surface p-3"
            >
              <div className="min-w-0 flex-1 space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span
                    className={cn("px-tag", isOverdue ? "text-pink" : "text-sun")}
                  >
                    {isOverdue ? "OVERDUE" : "DUE SOON"}
                  </span>
                  <span className="flex min-w-0 items-center gap-1.5 text-sm font-semibold">
                    <CategoryIcon
                      name={rule.categoryIcon}
                      className="h-3.5 w-3.5 shrink-0 text-sun"
                    />
                    <span className="truncate">{rule.title}</span>
                  </span>
                </div>
                <p className="text-xs text-muted-foreground tabular-nums">
                  {dueText} · {formatIDR(rule.amount)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setActiveBill(rule)}
                className="px-btn px-btn-sun shrink-0"
              >
                LOG
              </button>
            </li>
          );
        })}
      </ul>

      {queue.length > 4 ? (
        <button
          type="button"
          onClick={() => setExpanded((prev) => !prev)}
          className="flex min-h-11 w-full items-center justify-center gap-1 border-2 border-dashed border-border text-sm font-bold text-muted-foreground hover:text-paper"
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
