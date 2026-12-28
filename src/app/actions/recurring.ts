"use server";

import { eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getDb } from "@/db";
import {
  categories,
  recurringRules,
  rooms,
  transactions,
} from "@/db/schema";
import { requireSession } from "@/lib/auth";
import { addDays, addMonthsClamped } from "@/lib/format";
import type { ActionResult } from "@/lib/types";
import {
  isoDateSchema,
  nonNegativeIntAmountSchema,
  positiveIdSchema,
  positiveIntAmountSchema,
} from "@/lib/validation";

const confirmRecurringBillSchema = z.object({
  ruleId: positiveIdSchema,
  amount: positiveIntAmountSchema,
  occurredAt: isoDateSchema,
  note: z.string().trim().max(240).optional().nullable(),
});

const updateRecurringRuleSchema = z.object({
  ruleId: positiveIdSchema,
  amount: positiveIntAmountSchema,
  nextDueDate: isoDateSchema,
  isActive: z.boolean(),
});

const updateCategoryBudgetSchema = z.object({
  categoryId: positiveIdSchema,
  monthlyBudget: nonNegativeIntAmountSchema,
});

const updateRoomRatesSchema = z.object({
  roomId: positiveIdSchema,
  monthlyRate: positiveIntAmountSchema,
  bundle3mRate: positiveIntAmountSchema.nullable(),
});

function revalidateAll(): void {
  revalidatePath("/");
  revalidatePath("/kos");
  revalidatePath("/transactions");
  revalidatePath("/settings");
}

export async function confirmRecurringBill(
  input: unknown
): Promise<ActionResult<{ transactionId: number; nextDueDate: string }>> {
  try {
    await requireSession();
  } catch {
    return { ok: false, error: "Unauthorized" };
  }

  const parsed = confirmRecurringBillSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Invalid bill data",
    };
  }

  try {
    const db = getDb();
    const { ruleId, amount, occurredAt, note } = parsed.data;

    const result = db.transaction((tx) => {
      const rule = tx
        .select()
        .from(recurringRules)
        .where(eq(recurringRules.id, ruleId))
        .get();
      if (!rule) {
        return { ok: false as const, error: "Recurring bill not found" };
      }

      const category = tx
        .select()
        .from(categories)
        .where(eq(categories.id, rule.categoryId))
        .get();
      if (!category) {
        return { ok: false as const, error: "Rule category not found" };
      }

      const finalNote =
        note && note.length > 0 ? `${rule.title} — ${note}` : rule.title;

      const trx = tx
        .insert(transactions)
        .values({
          categoryId: category.id,
          propertyId: category.scope === "kos" ? rule.propertyId : null,
          type: category.type,
          scope: category.scope,
          amount,
          note: finalNote,
          occurredAt,
          createdAt: new Date().toISOString(),
        })
        .returning({ id: transactions.id })
        .get();

      // Critical: 20-day Listrik rollover computes from ACTUAL payment date,
      // never from the previous scheduled nextDueDate.
      const nextDueDate =
        rule.frequency === "every_n_days"
          ? addDays(occurredAt, rule.intervalDays ?? 20)
          : addMonthsClamped(rule.nextDueDate, 1, rule.dayOfMonth ?? 1);

      tx.update(recurringRules)
        .set({ nextDueDate })
        .where(eq(recurringRules.id, rule.id))
        .run();

      return { ok: true as const, data: { transactionId: trx.id, nextDueDate } };
    });

    if (!result.ok) {
      return result;
    }

    revalidateAll();
    return result;
  } catch {
    return { ok: false, error: "Failed to log recurring bill" };
  }
}

export async function updateRecurringRule(
  input: unknown
): Promise<ActionResult<{ ruleId: number }>> {
  try {
    await requireSession();
  } catch {
    return { ok: false, error: "Unauthorized" };
  }

  const parsed = updateRecurringRuleSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Invalid recurring rule",
    };
  }

  try {
    const db = getDb();
    const { ruleId, amount, nextDueDate, isActive } = parsed.data;
    db.update(recurringRules)
      .set({ amount, nextDueDate, isActive })
      .where(eq(recurringRules.id, ruleId))
      .run();

    revalidateAll();
    return { ok: true, data: { ruleId } };
  } catch {
    return { ok: false, error: "Failed to update recurring rule" };
  }
}

export async function updateCategoryBudget(
  input: unknown
): Promise<ActionResult<{ categoryId: number }>> {
  try {
    await requireSession();
  } catch {
    return { ok: false, error: "Unauthorized" };
  }

  const parsed = updateCategoryBudgetSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Invalid budget value",
    };
  }

  try {
    const db = getDb();
    const { categoryId, monthlyBudget } = parsed.data;
    db.update(categories)
      .set({ monthlyBudget })
      .where(eq(categories.id, categoryId))
      .run();

    revalidateAll();
    return { ok: true, data: { categoryId } };
  } catch {
    return { ok: false, error: "Failed to update budget cap" };
  }
}

export async function updateRoomRates(
  input: unknown
): Promise<ActionResult<{ roomId: number }>> {
  try {
    await requireSession();
  } catch {
    return { ok: false, error: "Unauthorized" };
  }

  const parsed = updateRoomRatesSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Invalid room rates",
    };
  }

  try {
    const db = getDb();
    const { roomId, monthlyRate, bundle3mRate } = parsed.data;
    db.update(rooms)
      .set({ monthlyRate, bundle3mRate })
      .where(eq(rooms.id, roomId))
      .run();

    revalidateAll();
    return { ok: true, data: { roomId } };
  } catch {
    return { ok: false, error: "Failed to update room rates" };
  }
}
