"use server";

import { and, desc, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getDb } from "@/db";
import {
  categories,
  rentPayments,
  rooms,
  transactions,
} from "@/db/schema";
import { requireSession } from "@/lib/auth";
import { addMonthsClamped, parseISODate } from "@/lib/format";
import { SEWA_KAMAR_CATEGORY_NAME } from "@/lib/finance";
import type { ActionResult, RoomStatus } from "@/lib/types";
import {
  isoDateSchema,
  positiveIdSchema,
  positiveIntAmountSchema,
} from "@/lib/validation";

const logRentPaymentSchema = z.object({
  roomId: positiveIdSchema,
  paymentKind: z.enum(["monthly", "bundle_3m", "dp", "settlement"]),
  monthsCovered: z.number().int().min(0).max(12).optional(),
  amount: positiveIntAmountSchema,
  occurredAt: isoDateSchema,
  periodStart: isoDateSchema,
  note: z.string().trim().max(240).optional().nullable(),
});

const updateRoomTenantSchema = z.object({
  roomId: positiveIdSchema,
  tenantName: z.string().trim().max(120).optional().nullable(),
  tenantPhone: z.string().trim().max(40).optional().nullable(),
  billingDay: z.number().int().min(1).max(31).nullable().optional(),
  paidUntil: isoDateSchema.nullable().optional(),
  status: z.enum(["occupied", "vacant", "booked"]),
});

const markRoomVacantSchema = z.object({
  roomId: positiveIdSchema,
});

function revalidateKosPages(): void {
  revalidatePath("/");
  revalidatePath("/kos");
  revalidatePath("/transactions");
}

export async function logRentPayment(
  input: unknown
): Promise<
  ActionResult<{
    transactionId: number;
    paidUntil: string | null;
    status: RoomStatus;
    normalizedMonthly: number;
  }>
> {
  try {
    await requireSession();
  } catch {
    return { ok: false, error: "Unauthorized" };
  }

  const parsed = logRentPaymentSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Invalid rent payment data",
    };
  }

  try {
    const db = getDb();
    const { roomId, paymentKind, amount, occurredAt, periodStart, note } =
      parsed.data;

    const result = db.transaction((tx) => {
      const room = tx.select().from(rooms).where(eq(rooms.id, roomId)).get();
      if (!room) {
        return { ok: false as const, error: "Room not found" };
      }

      const sewaCategory = tx
        .select()
        .from(categories)
        .where(
          and(
            eq(categories.name, SEWA_KAMAR_CATEGORY_NAME),
            eq(categories.scope, "kos")
          )
        )
        .get();
      if (!sewaCategory) {
        return {
          ok: false as const,
          error: "Sewa Kamar category is missing. Run seed first.",
        };
      }

      let monthsCovered = 1;
      if (paymentKind === "dp") {
        monthsCovered = 0;
      } else if (paymentKind === "bundle_3m") {
        if (room.bundle3mRate === null) {
          return {
            ok: false as const,
            error: "3-month bundle is not available for this room",
          };
        }
        monthsCovered = 3;
      } else if (paymentKind === "settlement") {
        const requestedMonths = parsed.data.monthsCovered ?? 1;
        if (requestedMonths === 3 && room.bundle3mRate === null) {
          return {
            ok: false as const,
            error: "3-month bundle settlement is not available for this room",
          };
        }
        monthsCovered = Math.max(1, requestedMonths);
      } else {
        monthsCovered = 1;
      }

      const anchorDay =
        room.billingDay ?? parseISODate(periodStart)?.day ?? null;
      const periodEnd =
        paymentKind === "dp"
          ? periodStart
          : addMonthsClamped(periodStart, monthsCovered, anchorDay);

      let normalizedMonthly = 0;
      if (monthsCovered > 0) {
        let totalRentForPeriod = amount;
        if (paymentKind === "settlement") {
          const priorPayments = tx
            .select({
              paymentKind: rentPayments.paymentKind,
              amount: transactions.amount,
            })
            .from(rentPayments)
            .innerJoin(
              transactions,
              eq(rentPayments.transactionId, transactions.id)
            )
            .where(eq(rentPayments.roomId, room.id))
            .orderBy(desc(rentPayments.id))
            .all();

          for (const prev of priorPayments) {
            if (prev.paymentKind === "dp") {
              totalRentForPeriod += prev.amount;
            } else {
              break;
            }
          }
        }
        normalizedMonthly = Math.round(totalRentForPeriod / monthsCovered);
      }

      const kindLabel =
        paymentKind === "bundle_3m"
          ? "3 bln"
          : paymentKind === "dp"
            ? "DP"
            : paymentKind === "settlement"
              ? "Pelunasan"
              : "1 bln";
      const tenantPart = room.tenantName ? ` · ${room.tenantName}` : "";
      const defaultNote = `${room.roomCode}${tenantPart} (${kindLabel})`;
      const finalNote =
        note && note.length > 0 ? `${defaultNote} — ${note}` : defaultNote;

      const trx = tx
        .insert(transactions)
        .values({
          categoryId: sewaCategory.id,
          propertyId: room.propertyId,
          type: "income",
          scope: "kos",
          amount,
          note: finalNote,
          occurredAt,
          createdAt: new Date().toISOString(),
        })
        .returning({ id: transactions.id })
        .get();

      tx.insert(rentPayments)
        .values({
          roomId: room.id,
          transactionId: trx.id,
          paymentKind,
          monthsCovered,
          periodStart,
          periodEnd,
          normalizedMonthly,
        })
        .run();

      let nextStatus: RoomStatus = room.status;
      let nextPaidUntil: string | null = room.paidUntil;

      if (paymentKind === "dp") {
        nextStatus = "booked";
        // Do NOT extend paid_until on DP.
      } else {
        nextStatus = "occupied";
        nextPaidUntil = periodEnd;
      }

      tx.update(rooms)
        .set({
          status: nextStatus,
          paidUntil: nextPaidUntil,
          billingDay:
            room.billingDay ??
            (paymentKind === "dp" ? null : (parseISODate(periodStart)?.day ?? null)),
        })
        .where(eq(rooms.id, room.id))
        .run();

      return {
        ok: true as const,
        data: {
          transactionId: trx.id,
          paidUntil: nextPaidUntil,
          status: nextStatus,
          normalizedMonthly,
        },
      };
    });

    if (!result.ok) {
      return result;
    }

    revalidateKosPages();
    return result;
  } catch {
    return { ok: false, error: "Failed to log rent payment" };
  }
}

export async function updateRoomTenant(
  input: unknown
): Promise<ActionResult<{ roomId: number }>> {
  try {
    await requireSession();
  } catch {
    return { ok: false, error: "Unauthorized" };
  }

  const parsed = updateRoomTenantSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Invalid tenant details",
    };
  }

  try {
    const db = getDb();
    const { roomId, tenantName, tenantPhone, billingDay, paidUntil, status } =
      parsed.data;

    const existing = db
      .select({ id: rooms.id })
      .from(rooms)
      .where(eq(rooms.id, roomId))
      .get();
    if (!existing) {
      return { ok: false, error: "Room not found" };
    }

    // Never modifies or deletes historical transactions or rent_payments.
    db.update(rooms)
      .set({
        tenantName: tenantName && tenantName.length > 0 ? tenantName : null,
        tenantPhone: tenantPhone && tenantPhone.length > 0 ? tenantPhone : null,
        billingDay: billingDay ?? null,
        paidUntil: paidUntil ?? null,
        status,
      })
      .where(eq(rooms.id, roomId))
      .run();

    revalidateKosPages();
    return { ok: true, data: { roomId } };
  } catch {
    return { ok: false, error: "Failed to update tenant details" };
  }
}

export async function markRoomVacant(
  input: unknown
): Promise<ActionResult<{ roomId: number }>> {
  try {
    await requireSession();
  } catch {
    return { ok: false, error: "Unauthorized" };
  }

  const parsed = markRoomVacantSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: "Invalid room ID" };
  }

  try {
    const db = getDb();
    const { roomId } = parsed.data;

    const existing = db
      .select({ id: rooms.id })
      .from(rooms)
      .where(eq(rooms.id, roomId))
      .get();
    if (!existing) {
      return { ok: false, error: "Room not found" };
    }

    // Preserves all historical transactions & rent_payments.
    db.update(rooms)
      .set({
        tenantName: null,
        tenantPhone: null,
        billingDay: null,
        paidUntil: null,
        status: "vacant",
      })
      .where(eq(rooms.id, roomId))
      .run();

    revalidateKosPages();
    return { ok: true, data: { roomId } };
  } catch {
    return { ok: false, error: "Failed to mark room vacant" };
  }
}
