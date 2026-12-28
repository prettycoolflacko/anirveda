import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { and, desc, eq, gt } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import { createDbForPath } from "@/db";
import { runMigrations } from "@/db/migrate";
import {
  categories,
  properties,
  recurringRules,
  rentPayments,
  rooms,
  transactions,
} from "@/db/schema";
import { seedDatabase } from "@/db/seed";
import { addDays, addMonthsClamped } from "@/lib/format";

function createTempDb() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "kos-test-"));
  const dbPath = path.join(dir, "test.db");
  const conn = createDbForPath(dbPath);
  runMigrations(conn.db);
  return {
    ...conn,
    cleanup: () => {
      conn.sqlite.close();
      fs.rmSync(dir, { recursive: true, force: true });
    },
  };
}

describe("SQLite database, migrations & idempotent seed", () => {
  it("enforces required PRAGMAs and produces exact counts when seeded twice", () => {
    const ctx = createTempDb();
    try {
      const journalMode = ctx.sqlite.pragma("journal_mode", { simple: true });
      const foreignKeys = ctx.sqlite.pragma("foreign_keys", { simple: true });
      expect(journalMode).toBe("wal");
      expect(foreignKeys).toBe(1);

      seedDatabase(ctx.db, "2026-12-28");
      seedDatabase(ctx.db, "2026-12-28");

      expect(ctx.db.select().from(properties).all()).toHaveLength(2);
      expect(ctx.db.select().from(rooms).all()).toHaveLength(12);
      expect(ctx.db.select().from(categories).all()).toHaveLength(9);
      expect(ctx.db.select().from(recurringRules).all()).toHaveLength(6);

      const fahrin = ctx.db
        .select()
        .from(properties)
        .where(eq(properties.slug, "fahrin"))
        .get();
      const f01 = ctx.db
        .select()
        .from(rooms)
        .where(and(eq(rooms.propertyId, fahrin!.id), eq(rooms.roomCode, "F-01")))
        .get();
      const f05 = ctx.db
        .select()
        .from(rooms)
        .where(and(eq(rooms.propertyId, fahrin!.id), eq(rooms.roomCode, "F-05")))
        .get();

      expect(f01?.monthlyRate).toBe(800_000);
      expect(f01?.bundle3mRate).toBe(2_100_000);
      expect(f05?.monthlyRate).toBe(700_000);
      expect(f05?.bundle3mRate).toBeNull();
    } finally {
      ctx.cleanup();
    }
  });

  it("executes atomic rent payment & delete rollback cleanly", () => {
    const ctx = createTempDb();
    try {
      seedDatabase(ctx.db, "2026-12-28");

      const f01 = ctx.db
        .select()
        .from(rooms)
        .where(eq(rooms.roomCode, "F-01"))
        .get()!;
      const sewa = ctx.db
        .select()
        .from(categories)
        .where(eq(categories.name, "Sewa Kamar"))
        .get()!;

      // Insert initial 1-month rent payment
      const firstEnd = addMonthsClamped("2026-11-15", 1, 15);
      const firstTrxId = ctx.db.transaction((tx) => {
        const trx = tx
          .insert(transactions)
          .values({
            categoryId: sewa.id,
            propertyId: f01.propertyId,
            type: "income",
            scope: "kos",
            amount: 800_000,
            occurredAt: "2026-11-15",
            createdAt: "2026-11-15T00:00:00.000Z",
          })
          .returning({ id: transactions.id })
          .get();
        tx.insert(rentPayments)
          .values({
            roomId: f01.id,
            transactionId: trx.id,
            paymentKind: "monthly",
            monthsCovered: 1,
            periodStart: "2026-11-15",
            periodEnd: firstEnd,
            normalizedMonthly: 800_000,
          })
          .run();
        tx.update(rooms)
          .set({ paidUntil: firstEnd, billingDay: 15 })
          .where(eq(rooms.id, f01.id))
          .run();
        return trx.id;
      });

      // Insert 3-month bundle extending to 2027-03-15
      const secondEnd = addMonthsClamped(firstEnd, 3, 15);
      const secondTrxId = ctx.db.transaction((tx) => {
        const trx = tx
          .insert(transactions)
          .values({
            categoryId: sewa.id,
            propertyId: f01.propertyId,
            type: "income",
            scope: "kos",
            amount: 2_100_000,
            occurredAt: "2026-12-15",
            createdAt: "2026-12-15T00:00:00.000Z",
          })
          .returning({ id: transactions.id })
          .get();
        tx.insert(rentPayments)
          .values({
            roomId: f01.id,
            transactionId: trx.id,
            paymentKind: "bundle_3m",
            monthsCovered: 3,
            periodStart: firstEnd,
            periodEnd: secondEnd,
            normalizedMonthly: 700_000,
          })
          .run();
        tx.update(rooms)
          .set({ paidUntil: secondEnd })
          .where(eq(rooms.id, f01.id))
          .run();
        return trx.id;
      });

      expect(secondEnd).toBe("2027-03-15");

      // Delete second transaction -> cascade deletes rent_payment, recomputes paidUntil to firstEnd
      ctx.db.transaction((tx) => {
        tx.delete(transactions).where(eq(transactions.id, secondTrxId)).run();
        const latest = tx
          .select({ periodEnd: rentPayments.periodEnd })
          .from(rentPayments)
          .where(
            and(
              eq(rentPayments.roomId, f01.id),
              gt(rentPayments.monthsCovered, 0)
            )
          )
          .orderBy(desc(rentPayments.periodEnd))
          .get();
        tx.update(rooms)
          .set({ paidUntil: latest?.periodEnd ?? null })
          .where(eq(rooms.id, f01.id))
          .run();
      });

      const afterRollback = ctx.db
        .select()
        .from(rooms)
        .where(eq(rooms.id, f01.id))
        .get();
      expect(afterRollback?.paidUntil).toBe("2026-12-15");
      expect(
        ctx.db
          .select()
          .from(rentPayments)
          .where(eq(rentPayments.transactionId, secondTrxId))
          .get()
      ).toBeUndefined();
      expect(
        ctx.db
          .select()
          .from(rentPayments)
          .where(eq(rentPayments.transactionId, firstTrxId))
          .get()
      ).toBeDefined();
    } finally {
      ctx.cleanup();
    }
  });

  it("advances 20-day Listrik timer from actual purchase date", () => {
    const actualPurchase = "2026-12-23";
    const nextDue = addDays(actualPurchase, 20);
    expect(nextDue).toBe("2027-01-12");
  });
});
