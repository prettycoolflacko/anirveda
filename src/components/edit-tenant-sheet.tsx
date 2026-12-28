"use client";

import { useEffect, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import { updateRoomTenant } from "@/app/actions/rooms";
import { ResponsiveSheet } from "@/components/responsive-sheet";
import type { RoomWithMeta } from "@/lib/queries";
import type { RoomStatus } from "@/lib/types";
import { cn } from "@/lib/utils";

interface EditTenantSheetProps {
  room: RoomWithMeta | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function EditTenantSheet({
  room,
  open,
  onOpenChange,
}: EditTenantSheetProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();

  const [tenantName, setTenantName] = useState("");
  const [tenantPhone, setTenantPhone] = useState("");
  const [billingDay, setBillingDay] = useState("");
  const [paidUntil, setPaidUntil] = useState("");
  const [status, setStatus] = useState<RoomStatus>("occupied");

  useEffect(() => {
    if (!open || !room) return;
    setTenantName(room.tenantName ?? "");
    setTenantPhone(room.tenantPhone ?? "");
    setBillingDay(room.billingDay ? String(room.billingDay) : "");
    setPaidUntil(room.paidUntil ?? "");
    setStatus(room.status);
  }, [open, room]);

  if (!room) return null;

  function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    if (!room) return;

    const parsedBillingDay = billingDay.trim()
      ? Number.parseInt(billingDay.trim(), 10)
      : null;

    if (
      parsedBillingDay !== null &&
      (!Number.isInteger(parsedBillingDay) ||
        parsedBillingDay < 1 ||
        parsedBillingDay > 31)
    ) {
      toast.error("Billing day must be between 1 and 31");
      return;
    }

    startTransition(async () => {
      const res = await updateRoomTenant({
        roomId: room.id,
        tenantName: tenantName.trim() || null,
        tenantPhone: tenantPhone.trim() || null,
        billingDay: parsedBillingDay,
        paidUntil: paidUntil.trim() || null,
        status,
      });

      if (!res.ok) {
        toast.error(res.error);
        return;
      }

      toast.success(`Updated ${room.roomCode}`);
      onOpenChange(false);
      router.refresh();
    });
  }

  return (
    <ResponsiveSheet
      open={open}
      onOpenChange={onOpenChange}
      title={`Edit Tenant — ${room.roomCode}`}
      description="Changing tenant details never deletes past transactions."
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="space-y-1.5">
          <label className="text-xs font-medium text-muted-foreground">
            Tenant Name
          </label>
          <input
            type="text"
            value={tenantName}
            onChange={(e) => setTenantName(e.target.value)}
            placeholder="e.g. Budi Santoso"
            className="h-11 w-full rounded-xl border border-border bg-elevated px-3 text-sm text-foreground outline-none focus:border-emerald-400"
          />
        </div>

        <div className="space-y-1.5">
          <label className="text-xs font-medium text-muted-foreground">
            WhatsApp / Phone
          </label>
          <input
            type="tel"
            value={tenantPhone}
            onChange={(e) => setTenantPhone(e.target.value)}
            placeholder="0812..."
            className="h-11 w-full rounded-xl border border-border bg-elevated px-3 text-sm text-foreground tabular-nums outline-none focus:border-emerald-400"
          />
        </div>

        <div className="space-y-1.5">
          <label className="text-xs font-medium text-muted-foreground">
            Room Status
          </label>
          <div className="grid grid-cols-3 gap-1 rounded-xl bg-elevated p-1">
            {(["occupied", "booked", "vacant"] as const).map((s) => (
              <button
                key={s}
                type="button"
                onClick={() => setStatus(s)}
                className={cn(
                  "min-h-[40px] rounded-lg text-xs font-semibold capitalize transition-colors",
                  status === s
                    ? s === "occupied"
                      ? "bg-emerald-500/20 text-income"
                      : s === "booked"
                        ? "bg-blue-500/20 text-booked"
                        : "bg-zinc-600/30 text-foreground"
                    : "text-muted-foreground"
                )}
              >
                {s}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div className="space-y-1.5">
            <label className="text-xs font-medium text-muted-foreground">
              Billing Day (1–31)
            </label>
            <input
              type="text"
              inputMode="numeric"
              pattern="[0-9]*"
              value={billingDay}
              onChange={(e) => setBillingDay(e.target.value.replace(/\D/g, ""))}
              placeholder="e.g. 15"
              className="h-11 w-full rounded-xl border border-border bg-elevated px-3 text-sm text-foreground tabular-nums outline-none focus:border-emerald-400"
            />
          </div>
          <div className="space-y-1.5">
            <label className="text-xs font-medium text-muted-foreground">
              Paid Until
            </label>
            <input
              type="date"
              value={paidUntil}
              onChange={(e) => setPaidUntil(e.target.value)}
              className="h-11 w-full rounded-xl border border-border bg-elevated px-3 text-xs text-foreground tabular-nums outline-none focus:border-emerald-400"
            />
          </div>
        </div>

        <button
          type="submit"
          disabled={isPending}
          className="flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-emerald-500 text-sm font-semibold text-zinc-950 transition-all hover:bg-emerald-400 active:scale-[0.98] disabled:opacity-50"
        >
          {isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
          Save Tenant
        </button>
      </form>
    </ResponsiveSheet>
  );
}
