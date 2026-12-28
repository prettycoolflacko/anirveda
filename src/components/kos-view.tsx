"use client";

import { useEffect, useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import {
  History,
  MoreVertical,
  Pencil,
  UserMinus,
  Wallet,
} from "lucide-react";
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
import type { PaymentKind, PropertySlug } from "@/lib/types";
import { cn } from "@/lib/utils";

interface KosViewProps {
  rooms: readonly RoomWithMeta[];
  history: readonly RoomHistoryEntry[];
  utilityRules: readonly RecurringRuleWithMeta[];
  collectedByProperty: Record<PropertySlug, number>;
  initialProperty: PropertySlug;
  todayWIB: string;
}

export function KosView({
  rooms,
  history,
  utilityRules,
  collectedByProperty,
  initialProperty,
  todayWIB,
}: KosViewProps) {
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
    router.replace(`/kos?property=${slug}`, { scroll: false });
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
    <div className="space-y-4 pt-4 md:pt-0">
      <div className="flex items-center justify-between">
        <h1 className="text-lg font-bold tracking-tight text-foreground">
          Kos &amp; Rooms
        </h1>
      </div>

      {/* Sticky Property Tabs */}
      <div className="sticky top-0 z-20 -mx-4 bg-background/90 px-4 py-2 backdrop-blur-md md:mx-0 md:px-0">
        <div className="grid h-11 grid-cols-2 gap-1 rounded-xl bg-elevated p-1">
          <button
            type="button"
            onClick={() => handleTabChange("fahrin")}
            className={cn(
              "rounded-lg text-xs font-semibold transition-all",
              selectedProperty === "fahrin"
                ? "border border-indigo-400/50 bg-surface text-fahrin shadow-sm"
                : "text-muted-foreground hover:text-foreground"
            )}
          >
            Kos Putra Fahrin ({fahrinRooms.length})
          </button>
          <button
            type="button"
            onClick={() => handleTabChange("karmel")}
            className={cn(
              "rounded-lg text-xs font-semibold transition-all",
              selectedProperty === "karmel"
                ? "border border-teal-400/50 bg-surface text-karmel shadow-sm"
                : "text-muted-foreground hover:text-foreground"
            )}
          >
            Kos Karmel ({karmelRooms.length})
          </button>
        </div>
      </div>

      {/* Summary Strip */}
      <div className="grid grid-cols-3 gap-2">
        <div className="rounded-xl border border-border bg-surface p-3 text-center">
          <p className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
            Occupied
          </p>
          <p className="mt-1 text-sm font-bold text-foreground tabular-nums">
            {occupiedCount} / {visibleRooms.length}
          </p>
        </div>
        <div className="rounded-xl border border-border bg-surface p-3 text-center">
          <p className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
            Collected
          </p>
          <p className="mt-1 text-sm font-bold text-income tabular-nums">
            {formatCompactIDR(collectedByProperty[selectedProperty])}
          </p>
        </div>
        <div className="rounded-xl border border-border bg-surface p-3 text-center">
          <p className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
            Due / Late
          </p>
          <p
            className={cn(
              "mt-1 text-sm font-bold tabular-nums",
              dueCount > 0 ? "text-expense" : "text-income"
            )}
          >
            {dueCount > 0 ? dueCount : "All Clear"}
          </p>
        </div>
      </div>

      {/* 1-Tap Wi-Fi & Listrik Payment Buttons for selected property */}
      <QuickPayUtilities
        rules={utilityRules}
        propertyFilter={selectedProperty}
        compact
        todayWIB={todayWIB}
      />

      {/* Room Cards */}
      <div className="space-y-3">
        {visibleRooms.map((room) => {
          const due = getRoomDueState(room, todayWIB);
          const stripeClass =
            due.status === "paid"
              ? "border-l-emerald-400"
              : due.status === "due_soon"
                ? "border-l-amber-400"
                : due.status === "overdue"
                  ? "border-l-red-400"
                  : due.status === "booked"
                    ? "border-l-blue-400"
                    : "border-l-zinc-600";

          const pillClass =
            due.status === "paid"
              ? "bg-emerald-500/15 text-income"
              : due.status === "due_soon"
                ? "bg-amber-500/15 text-warning"
                : due.status === "overdue"
                  ? "bg-red-500/15 text-expense"
                  : due.status === "booked"
                    ? "bg-blue-500/15 text-booked"
                    : "bg-zinc-500/15 text-muted-foreground";

          const showBundleButton =
            room.bundle3mRate !== null && room.status !== "vacant";

          return (
            <div
              key={room.id}
              className={cn(
                "space-y-3 rounded-2xl border border-l-[3px] border-border bg-surface p-4",
                stripeClass
              )}
            >
              {/* Header */}
              <div className="flex items-start justify-between gap-2">
                <div className="flex min-w-0 items-center gap-2">
                  <span className="shrink-0 rounded bg-elevated px-2 py-0.5 font-mono text-xs font-bold text-foreground">
                    {room.roomCode}
                  </span>
                  {room.tenantName ? (
                    <span className="truncate text-base font-semibold text-foreground">
                      {room.tenantName}
                    </span>
                  ) : (
                    <span className="truncate text-sm italic text-muted-foreground">
                      {room.status === "vacant" ? "Vacant" : "No name set"}
                    </span>
                  )}
                </div>
                <span
                  className={cn(
                    "shrink-0 rounded-full px-2.5 py-1 text-[11px] font-semibold tabular-nums",
                    pillClass
                  )}
                >
                  {due.label}
                </span>
              </div>

              {/* Metadata */}
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground tabular-nums">
                <span>
                  {formatIDR(room.monthlyRate)}/bln
                  {room.bundle3mRate !== null
                    ? ` · 3 bln: ${formatCompactIDR(room.bundle3mRate)}`
                    : ""}
                </span>
                <span
                  className={cn(
                    due.status === "overdue" && "font-medium text-expense",
                    due.status === "due_soon" && "font-medium text-warning"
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

              {/* Actions */}
              <div className="flex items-center gap-2 pt-0.5">
                {room.status === "occupied" ? (
                  <button
                    type="button"
                    onClick={() => setPaymentModal({ room, kind: "monthly" })}
                    className="min-h-[44px] flex-1 rounded-xl bg-emerald-500/15 px-3 text-xs font-semibold text-income transition-transform hover:bg-emerald-500/25 active:scale-[0.98]"
                  >
                    Pay 1 Mo
                  </button>
                ) : room.status === "booked" ? (
                  <button
                    type="button"
                    onClick={() =>
                      setPaymentModal({ room, kind: "settlement" })
                    }
                    className="min-h-[44px] flex-1 rounded-xl bg-blue-500/15 px-3 text-xs font-semibold text-booked transition-transform hover:bg-blue-500/25 active:scale-[0.98]"
                  >
                    Log Settlement
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => setPaymentModal({ room, kind: "dp" })}
                    className="min-h-[44px] flex-1 rounded-xl bg-elevated px-3 text-xs font-semibold text-foreground transition-transform hover:bg-zinc-700 active:scale-[0.98]"
                  >
                    Check In / DP
                  </button>
                )}

                {showBundleButton && room.bundle3mRate !== null ? (
                  <button
                    type="button"
                    onClick={() => setPaymentModal({ room, kind: "bundle_3m" })}
                    className="min-h-[44px] flex-1 rounded-xl bg-indigo-500/15 px-3 text-xs font-semibold text-fahrin transition-transform hover:bg-indigo-500/25 active:scale-[0.98] tabular-nums"
                  >
                    3 Mo · {formatCompactIDR(room.bundle3mRate)}
                  </button>
                ) : null}

                <button
                  type="button"
                  onClick={() => setMenuRoom(room)}
                  aria-label={`More actions for ${room.roomCode}`}
                  className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-elevated text-muted-foreground transition-colors hover:text-foreground"
                >
                  <MoreVertical className="h-4 w-4" />
                </button>
              </div>
            </div>
          );
        })}
      </div>

      {/* Room Overflow Action Sheet */}
      <ResponsiveSheet
        open={menuRoom !== null}
        onOpenChange={(open) => {
          if (!open) setMenuRoom(null);
        }}
        title={menuRoom ? `${menuRoom.roomCode} Actions` : "Room Actions"}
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
              className="flex min-h-[48px] w-full items-center gap-3 rounded-xl bg-elevated px-4 text-sm font-medium text-foreground hover:bg-zinc-700"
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
              className="flex min-h-[48px] w-full items-center gap-3 rounded-xl bg-elevated px-4 text-sm font-medium text-foreground hover:bg-zinc-700"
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
              className="flex min-h-[48px] w-full items-center gap-3 rounded-xl bg-elevated px-4 text-sm font-medium text-foreground hover:bg-zinc-700"
            >
              <History className="h-4 w-4 text-personal" />
              Payment History
            </button>
            {menuRoom.status !== "vacant" ? (
              <button
                type="button"
                disabled={isPending}
                onClick={() => handleMarkVacant(menuRoom)}
                className="flex min-h-[48px] w-full items-center gap-3 rounded-xl border border-red-500/30 bg-red-500/10 px-4 text-sm font-medium text-expense hover:bg-red-500/15 disabled:opacity-50"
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
