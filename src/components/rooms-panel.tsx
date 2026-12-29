"use client";

import { useEffect, useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { History, Pencil, UserMinus, Wallet } from "lucide-react";
import { toast } from "sonner";
import { markRoomVacant } from "@/app/actions/rooms";
import { EditTenantSheet } from "@/components/edit-tenant-sheet";
import { QuickPayUtilities } from "@/components/quick-pay-utilities";
import { ResponsiveSheet } from "@/components/responsive-sheet";
import {
  RoomHistorySheet,
  type RoomHistoryEntry,
} from "@/components/room-history-sheet";
import { RoomPaymentModal } from "@/components/room-payment-modal";
import { getRoomDueState } from "@/lib/finance";
import { formatCompactIDR, formatIDR, formatShortDateID } from "@/lib/format";
import type { RecurringRuleWithMeta, RoomWithMeta } from "@/lib/queries";
import type { PaymentKind, PropertySlug, RoomDueState } from "@/lib/types";
import { cn } from "@/lib/utils";

interface RoomsPanelProps {
  rooms: readonly RoomWithMeta[];
  history: readonly RoomHistoryEntry[];
  initialProperty: PropertySlug;
  todayWIB: string;
  /** When true the tab choice is mirrored into ?property= (used on /kos). */
  syncUrl?: boolean;
  /** Optional occupancy / collected / due strip. */
  collectedByProperty?: Record<PropertySlug, number>;
  /** Optional 1-tap Wi-Fi & Listrik buttons for the selected property. */
  utilityRules?: readonly RecurringRuleWithMeta[];
}

function statusTag(due: RoomDueState): { text: string; className: string } {
  switch (due.status) {
    case "paid":
      return { text: "PAID", className: "text-mint" };
    case "due_soon":
      return {
        text: due.daysDiff === 0 ? "DUE TODAY" : `DUE ${due.daysDiff}D`,
        className: "text-sun",
      };
    case "overdue":
      return {
        text:
          due.daysDiff === null
            ? "OVERDUE"
            : `OVERDUE ${Math.abs(due.daysDiff)}D`,
        className: "text-pink",
      };
    case "booked":
      return { text: "DP", className: "text-booked" };
    default:
      return { text: "VACANT", className: "text-muted-foreground" };
  }
}

export function RoomsPanel({
  rooms,
  history,
  initialProperty,
  todayWIB,
  syncUrl = false,
  collectedByProperty,
  utilityRules,
}: RoomsPanelProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [selectedProperty, setSelectedProperty] =
    useState<PropertySlug>(initialProperty);

  useEffect(() => {
    setSelectedProperty(initialProperty);
  }, [initialProperty]);

  const [paymentModal, setPaymentModal] = useState<{
    room: RoomWithMeta;
    kind: PaymentKind;
  } | null>(null);
  const [editRoom, setEditRoom] = useState<RoomWithMeta | null>(null);
  const [historyRoom, setHistoryRoom] = useState<RoomWithMeta | null>(null);
  const [menuRoom, setMenuRoom] = useState<RoomWithMeta | null>(null);

  const fahrinRooms = useMemo(
    () => rooms.filter((r) => r.propertySlug === "fahrin"),
    [rooms]
  );
  const karmelRooms = useMemo(
    () => rooms.filter((r) => r.propertySlug === "karmel"),
    [rooms]
  );
  const visibleRooms =
    selectedProperty === "fahrin" ? fahrinRooms : karmelRooms;

  const occupiedCount = visibleRooms.filter((r) => r.status === "occupied").length;
  const dueCount = visibleRooms.filter((r) => {
    const status = getRoomDueState(r, todayWIB).status;
    return status === "overdue" || status === "due_soon";
  }).length;

  const historyForRoom = useMemo(
    () =>
      historyRoom
        ? history.filter((entry) => entry.roomId === historyRoom.id)
        : [],
    [history, historyRoom]
  );

  function handleTabChange(slug: PropertySlug) {
    setSelectedProperty(slug);
    if (syncUrl) {
      router.replace(`/kos?property=${slug}`, { scroll: false });
    }
  }

  function handleMarkVacant(room: RoomWithMeta) {
    startTransition(async () => {
      const res = await markRoomVacant({ roomId: room.id });
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      toast.success(`${room.roomCode} marked as vacant`);
      setMenuRoom(null);
      router.refresh();
    });
  }

  return (
    <div className="space-y-4">
      {/* Property tabs */}
      <div role="tablist" aria-label="Kos property" className="grid grid-cols-2 gap-2">
        <button
          type="button"
          role="tab"
          aria-selected={selectedProperty === "fahrin"}
          onClick={() => handleTabChange("fahrin")}
          className={cn(
            "min-h-11 border-2 px-2 text-[13px] font-bold",
            selectedProperty === "fahrin"
              ? "border-cyan bg-cyan text-ink"
              : "border-cyan text-cyan hover:bg-plum"
          )}
        >
          Putra Fahrin [{fahrinRooms.length}]
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={selectedProperty === "karmel"}
          onClick={() => handleTabChange("karmel")}
          className={cn(
            "min-h-11 border-2 px-2 text-[13px] font-bold",
            selectedProperty === "karmel"
              ? "border-blush bg-blush text-ink"
              : "border-blush text-karmel hover:bg-plum"
          )}
        >
          Kos Karmel [{karmelRooms.length}]
        </button>
      </div>

      {collectedByProperty ? (
        <div className="grid grid-cols-3 gap-2 text-center">
          <div className="border-2 border-border bg-surface p-2">
            <p className="font-label text-[11px] text-muted-foreground">Occupied</p>
            <p className="mt-1 text-sm font-bold tabular-nums">
              {occupiedCount} / {visibleRooms.length}
            </p>
          </div>
          <div className="border-2 border-border bg-surface p-2">
            <p className="font-label text-[11px] text-muted-foreground">Collected</p>
            <p className="mt-1 text-sm font-bold text-income tabular-nums">
              {formatCompactIDR(collectedByProperty[selectedProperty])}
            </p>
          </div>
          <div className="border-2 border-border bg-surface p-2">
            <p className="font-label text-[11px] text-muted-foreground">Due / Late</p>
            <p
              className={cn(
                "mt-1 text-sm font-bold tabular-nums",
                dueCount > 0 ? "text-expense" : "text-income"
              )}
            >
              {dueCount > 0 ? dueCount : "All clear"}
            </p>
          </div>
        </div>
      ) : null}

      {utilityRules && utilityRules.length > 0 ? (
        <QuickPayUtilities
          rules={utilityRules}
          propertyFilter={selectedProperty}
          compact
          todayWIB={todayWIB}
          idPrefix={`kos-${selectedProperty}`}
        />
      ) : null}

      {/* Room cards */}
      <div className="grid gap-3 md:grid-cols-2">
        {visibleRooms.map((room) => {
          const due = getRoomDueState(room, todayWIB);
          const tag = statusTag(due);
          const showBundleButton =
            room.bundle3mRate !== null && room.status !== "vacant";
          const accent =
            room.propertySlug === "fahrin" ? "border-cyan" : "border-blush";

          return (
            <div
              key={room.id}
              className={cn(
                "space-y-2.5 border-2 bg-surface p-3",
                accent
              )}
            >
              <div className="flex items-start justify-between gap-2">
                <div className="flex min-w-0 items-center gap-2">
                  <span className="shrink-0 border-2 border-paper px-1.5 py-0.5 font-mono text-xs font-bold">
                    {room.roomCode}
                  </span>
                  <span
                    className={cn(
                      "truncate text-base",
                      room.tenantName
                        ? "font-semibold text-foreground"
                        : "text-muted-foreground"
                    )}
                  >
                    {room.tenantName ??
                      (room.status === "vacant" ? "Vacant" : "No name set")}
                  </span>
                </div>
                <span className={cn("px-tag shrink-0", tag.className)}>
                  {tag.text}
                </span>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1 text-xs text-muted-foreground tabular-nums">
                <span>
                  {formatCompactIDR(room.monthlyRate)}/mo
                  {room.bundle3mRate !== null
                    ? ` · 3mo ${formatCompactIDR(room.bundle3mRate)}`
                    : ""}
                </span>
                <span
                  className={cn(
                    due.status === "overdue" && "font-bold text-expense",
                    due.status === "due_soon" && "font-bold text-warning"
                  )}
                >
                  {room.status === "vacant"
                    ? "No active tenant"
                    : room.status === "booked"
                      ? `DP ${formatIDR(room.unsettledDpTotal)}`
                      : room.paidUntil
                        ? `Paid until ${formatShortDateID(room.paidUntil)}`
                        : "Paid until not set"}
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {room.status === "occupied" ? (
                  <button
                    type="button"
                    onClick={() => setPaymentModal({ room, kind: "monthly" })}
                    className="px-btn px-btn-mint flex-1"
                  >
                    PAY 1 MO
                  </button>
                ) : room.status === "booked" ? (
                  <button
                    type="button"
                    onClick={() => setPaymentModal({ room, kind: "settlement" })}
                    className="px-btn px-btn-cyan flex-1"
                  >
                    SETTLE
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => setPaymentModal({ room, kind: "dp" })}
                    className="px-btn px-btn-sun flex-1"
                  >
                    CHECK IN / DP
                  </button>
                )}

                {showBundleButton && room.bundle3mRate !== null ? (
                  <button
                    type="button"
                    onClick={() => setPaymentModal({ room, kind: "bundle_3m" })}
                    className="px-btn px-btn-cyan flex-1"
                  >
                    3 MO ({(room.bundle3mRate / 1_000_000).toLocaleString("id-ID", { maximumFractionDigits: 1 })}JT)
                  </button>
                ) : null}

                <button
                  type="button"
                  onClick={() => setMenuRoom(room)}
                  className="px-btn flex-1"
                >
                  DP / EDIT
                </button>
              </div>
            </div>
          );
        })}
      </div>

      <ResponsiveSheet
        open={menuRoom !== null}
        onOpenChange={(open) => {
          if (!open) setMenuRoom(null);
        }}
        title={menuRoom ? `${menuRoom.roomCode} actions` : "Room actions"}
        fileName="room_menu.exe"
        description={menuRoom?.tenantName ?? menuRoom?.propertyName}
      >
        {menuRoom ? (
          <div className="space-y-2">
            <button
              type="button"
              onClick={() => {
                const target = menuRoom;
                setMenuRoom(null);
                setPaymentModal({ room: target, kind: "dp" });
              }}
              className="flex min-h-12 w-full items-center gap-3 border-2 border-border bg-surface px-4 text-sm font-bold hover:bg-elevated"
            >
              <Wallet className="h-4 w-4 text-booked" />
              Log DP / Partial
            </button>
            <button
              type="button"
              onClick={() => {
                const target = menuRoom;
                setMenuRoom(null);
                setEditRoom(target);
              }}
              className="flex min-h-12 w-full items-center gap-3 border-2 border-border bg-surface px-4 text-sm font-bold hover:bg-elevated"
            >
              <Pencil className="h-4 w-4 text-income" />
              Edit Tenant &amp; Billing Date
            </button>
            <button
              type="button"
              onClick={() => {
                const target = menuRoom;
                setMenuRoom(null);
                setHistoryRoom(target);
              }}
              className="flex min-h-12 w-full items-center gap-3 border-2 border-border bg-surface px-4 text-sm font-bold hover:bg-elevated"
            >
              <History className="h-4 w-4 text-personal" />
              Payment History
            </button>
            {menuRoom.status !== "vacant" ? (
              <button
                type="button"
                disabled={isPending}
                onClick={() => handleMarkVacant(menuRoom)}
                className="flex min-h-12 w-full items-center gap-3 border-2 border-pink bg-pink/10 px-4 text-sm font-bold text-expense hover:bg-pink/20 disabled:opacity-50"
              >
                <UserMinus className="h-4 w-4" />
                Mark Vacant (keeps history)
              </button>
            ) : null}
          </div>
        ) : null}
      </ResponsiveSheet>

      <RoomPaymentModal
        room={paymentModal?.room ?? null}
        initialKind={paymentModal?.kind ?? "monthly"}
        open={paymentModal !== null}
        onOpenChange={(open) => {
          if (!open) setPaymentModal(null);
        }}
      />

      <EditTenantSheet
        room={editRoom}
        open={editRoom !== null}
        onOpenChange={(open) => {
          if (!open) setEditRoom(null);
        }}
      />

      <RoomHistorySheet
        room={historyRoom}
        entries={historyForRoom}
        open={historyRoom !== null}
        onOpenChange={(open) => {
          if (!open) setHistoryRoom(null);
        }}
      />
    </div>
  );
}
