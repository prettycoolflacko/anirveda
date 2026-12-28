"use server";

import { and, desc, eq, gt, inArray } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getDb } from "@/db";
import {
  categories,
  properties,
  rentPayments,
  rooms,
  transactions,
} from "@/db/schema";
import { requireSession } from "@/lib/auth";
import type { ActionResult } from "@/lib/types";
import {
  isoDateSchema,
  positiveIdSchema,
  positiveIntAmountSchema,
} from "@/lib/validation";

const createTransactionSchema = z.object({
  categoryId: positiveIdSchema,
  propertyId: positiveIdSchema.nullable().optional(),
  amount: positiveIntAmountSchema,
  note: z.string().trim().max(240).optional().nullable(),
  occurredAt: isoDateSchema,
});

const updateTransactionSchema = z.object({
  id: positiveIdSchema,
  categoryId: positiveIdSchema,
  propertyId: positiveIdSchema.nullable().optional(),
  amount: positiveIntAmountSchema,
  note: z.string().trim().max(240).optional().nullable(),
  occurredAt: isoDateSchema,
});

const deleteTransactionSchema = z.object({
  id: positiveIdSchema,
});

const clearTransactionsSchema = z.discriminatedUnion("mode", [
  z.object({
    mode: z.literal("ids"),
    ids: z.array(positiveIdSchema).min(1).max(5000),
  }),
  z.object({
    mode: z.literal("all"),
  }),
]);

function revalidateFinancialPages(): void {
  revalidatePath("/");
  revalidatePath("/kos");
  revalidatePath("/transactions");
}

type DbTx = Parameters<Parameters<ReturnType<typeof getDb>["transaction"]>[0]>[0];

function getUnsettledPriorDpSum(
  tx: DbTx,
  roomId: number,
  beforeTransactionId: number
): number {
  const history = tx
    .select({
      transactionId: rentPayments.transactionId,
      paymentKind: rentPayments.paymentKind,
      amount: transactions.amount,
    })
    .from(rentPayments)
    .innerJoin(transactions, eq(rentPayments.transactionId, transactions.id))
    .where(eq(rentPayments.roomId, roomId))
    .orderBy(desc(rentPayments.periodStart), desc(rentPayments.id))
    .all();

  let foundTarget = false;
  let dpSum = 0;
  for (const row of history) {
    if (!foundTarget) {
      if (row.transactionId === beforeTransactionId) {
        foundTarget = true;
      }
      continue;
    }
    if (row.paymentKind === "dp") {
      dpSum += row.amount;
    } else {
      break;
    }
  }
  return dpSum;
}

export async function createTransaction(
  input: unknown
): Promise<ActionResult<{ id: number }>> {
  try {
    await requireSession();
  } catch {
    return { ok: false, error: "Unauthorized" };
  }

  const parsed = createTransactionSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Invalid transaction data",
    };
  }

  try {
    const db = getDb();
    const { categoryId, amount, note, occurredAt } = parsed.data;
    const rawPropertyId = parsed.data.propertyId ?? null;

    const category = db
      .select()
      .from(categories)
      .where(eq(categories.id, categoryId))
      .get();

    if (!category) {
      return { ok: false, error: "Selected category not found" };
    }

    // Domain invariant: derive scope and type strictly from DB category row
    let resolvedPropertyId: number | null = null;
    if (category.scope === "kos") {
      if (rawPropertyId === null) {
        return {
          ok: false,
          error: "Select a property (Kos Putra Fahrin or Kos Karmel)",
        };
      }
      const prop = db
        .select({ id: properties.id })
        .from(properties)
        .where(eq(properties.id, rawPropertyId))
        .get();
      if (!prop) {
        return { ok: false, error: "Selected property not found" };
      }
      resolvedPropertyId = prop.id;
    }

    const inserted = db
      .insert(transactions)
      .values({
        categoryId: category.id,
        propertyId: resolvedPropertyId,
        type: category.type,
        scope: category.scope,
        amount,
        note: note && note.length > 0 ? note : null,
        occurredAt,
        createdAt: new Date().toISOString(),
      })
      .returning({ id: transactions.id })
      .get();

    revalidateFinancialPages();
    return { ok: true, data: { id: inserted.id } };
  } catch {
    return { ok: false, error: "Failed to save transaction" };
  }
}

export async function updateTransaction(
  input: unknown
): Promise<ActionResult<{ id: number }>> {
  try {
    await requireSession();
  } catch {
    return { ok: false, error: "Unauthorized" };
  }

  const parsed = updateTransactionSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Invalid transaction data",
    };
  }

  try {
    const db = getDb();
    const { id, categoryId, amount, note, occurredAt } = parsed.data;
    const rawPropertyId = parsed.data.propertyId ?? null;

    const category = db
      .select()
      .from(categories)
      .where(eq(categories.id, categoryId))
      .get();
    if (!category) {
      return { ok: false, error: "Selected category not found" };
    }

    let resolvedPropertyId: number | null = null;
    if (category.scope === "kos") {
      if (rawPropertyId === null) {
        return {
          ok: false,
          error: "Select a property (Kos Putra Fahrin or Kos Karmel)",
        };
      }
      const prop = db
        .select({ id: properties.id })
        .from(properties)
        .where(eq(properties.id, rawPropertyId))
        .get();
      if (!prop) {
        return { ok: false, error: "Selected property not found" };
      }
      resolvedPropertyId = prop.id;
    }

    const result = db.transaction((tx) => {
      const existing = tx
        .select()
        .from(transactions)
        .where(eq(transactions.id, id))
        .get();
      if (!existing) {
        return { ok: false as const, error: "Transaction not found" };
      }

      const linkedRent = tx
        .select()
        .from(rentPayments)
        .where(eq(rentPayments.transactionId, id))
        .get();

      if (linkedRent && category.scope !== "kos") {
        return {
          ok: false as const,
          error: "Rent-linked transactions must stay in a Kos category",
        };
      }

      tx.update(transactions)
        .set({
          categoryId: category.id,
          propertyId: linkedRent ? existing.propertyId : resolvedPropertyId,
          type: linkedRent ? existing.type : category.type,
          scope: linkedRent ? existing.scope : category.scope,
          amount,
          note: note && note.length > 0 ? note : null,
          occurredAt,
        })
        .where(eq(transactions.id, id))
        .run();

      if (linkedRent && linkedRent.monthsCovered > 0) {
        let totalRentForPeriod = amount;
        if (linkedRent.paymentKind === "settlement") {
          totalRentForPeriod += getUnsettledPriorDpSum(
            tx,
            linkedRent.roomId,
            id
          );
        }
        const normalizedMonthly = Math.round(
          totalRentForPeriod / linkedRent.monthsCovered
        );
        tx.update(rentPayments)
          .set({ normalizedMonthly })
          .where(eq(rentPayments.id, linkedRent.id))
          .run();
      }

      return { ok: true as const, data: { id } };
    });

    if (!result.ok) {
      return result;
    }

    revalidateFinancialPages();
    return result;
  } catch {
    return { ok: false, error: "Failed to update transaction" };
  }
}

export async function deleteTransaction(
  input: unknown
): Promise<ActionResult<{ id: number; updatedPaidUntil: string | null }>> {
  try {
    await requireSession();
  } catch {
    return { ok: false, error: "Unauthorized" };
  }

  const parsed = deleteTransactionSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: "Invalid transaction ID" };
  }

  try {
    const db = getDb();
    const { id } = parsed.data;

    const result = db.transaction((tx) => {
      const existing = tx
        .select({ id: transactions.id })
        .from(transactions)
        .where(eq(transactions.id, id))
        .get();
      if (!existing) {
        return { ok: false as const, error: "Transaction not found" };
      }

      const linkedRent = tx
        .select()
        .from(rentPayments)
        .where(eq(rentPayments.transactionId, id))
        .get();

      // Cascade deletes linked rent_payments row automatically.
      tx.delete(transactions).where(eq(transactions.id, id)).run();

      let updatedPaidUntil: string | null = null;
      if (linkedRent) {
        const latestRemaining = tx
          .select({ periodEnd: rentPayments.periodEnd })
          .from(rentPayments)
          .where(
            and(
              eq(rentPayments.roomId, linkedRent.roomId),
              gt(rentPayments.monthsCovered, 0)
            )
          )
          .orderBy(desc(rentPayments.periodEnd))
          .get();

        updatedPaidUntil = latestRemaining?.periodEnd ?? null;

        // If deleting a settlement left an unsettled prior DP at the head, revert status to booked.
        const latestAny = tx
          .select({ paymentKind: rentPayments.paymentKind })
          .from(rentPayments)
          .where(eq(rentPayments.roomId, linkedRent.roomId))
          .orderBy(desc(rentPayments.id))
          .get();

        if (latestAny?.paymentKind === "dp") {
          tx.update(rooms)
            .set({ paidUntil: updatedPaidUntil, status: "booked" })
            .where(eq(rooms.id, linkedRent.roomId))
            .run();
        } else {
          tx.update(rooms)
            .set({ paidUntil: updatedPaidUntil })
            .where(eq(rooms.id, linkedRent.roomId))
            .run();
        }
      }

      return { ok: true as const, data: { id, updatedPaidUntil } };
    });

    if (!result.ok) {
      return result;
    }

    revalidateFinancialPages();
    return result;
  } catch {
    return { ok: false, error: "Failed to delete transaction" };
  }
}

export async function clearTransactions(
  input: unknown
): Promise<ActionResult<{ deletedCount: number }>> {
  try {
    await requireSession();
  } catch {
    return { ok: false, error: "Unauthorized" };
  }

  const parsed = clearTransactionsSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Invalid clear request",
    };
  }

  try {
    const db = getDb();
    const request = parsed.data;

    const deletedCount = db.transaction((tx) => {
      const affectedRows =
        request.mode === "all"
          ? tx
              .select({ roomId: rentPayments.roomId })
              .from(rentPayments)
              .all()
          : tx
              .select({ roomId: rentPayments.roomId })
              .from(rentPayments)
              .where(inArray(rentPayments.transactionId, request.ids))
              .all();

      const affectedRoomIds = Array.from(
        new Set(affectedRows.map((row) => row.roomId))
      );

      // SQLite ON DELETE CASCADE cleans up linked rent_payments rows.
      const deleteResult =
        request.mode === "all"
          ? tx.delete(transactions).run()
          : tx
              .delete(transactions)
              .where(inArray(transactions.id, request.ids))
              .run();

      for (const roomId of affectedRoomIds) {
        const latestRemaining = tx
          .select({ periodEnd: rentPayments.periodEnd })
          .from(rentPayments)
          .where(
            and(
              eq(rentPayments.roomId, roomId),
              gt(rentPayments.monthsCovered, 0)
            )
          )
          .orderBy(desc(rentPayments.periodEnd))
          .get();

        const updatedPaidUntil = latestRemaining?.periodEnd ?? null;

        const latestAny = tx
          .select({ paymentKind: rentPayments.paymentKind })
          .from(rentPayments)
          .where(eq(rentPayments.roomId, roomId))
          .orderBy(desc(rentPayments.id))
          .get();

        if (latestAny?.paymentKind === "dp") {
          tx.update(rooms)
            .set({ paidUntil: updatedPaidUntil, status: "booked" })
            .where(eq(rooms.id, roomId))
            .run();
        } else if (!latestAny) {
          const room = tx
            .select({ status: rooms.status })
            .from(rooms)
            .where(eq(rooms.id, roomId))
            .get();
          tx.update(rooms)
            .set({
              paidUntil: null,
              status: room?.status === "booked" ? "vacant" : (room?.status ?? "vacant"),
            })
            .where(eq(rooms.id, roomId))
            .run();
        } else {
          tx.update(rooms)
            .set({ paidUntil: updatedPaidUntil })
            .where(eq(rooms.id, roomId))
            .run();
        }
      }

      return deleteResult.changes;
    });

    revalidateFinancialPages();
    return { ok: true, data: { deletedCount } };
  } catch {
    return { ok: false, error: "Failed to clear transactions" };
  }
}
