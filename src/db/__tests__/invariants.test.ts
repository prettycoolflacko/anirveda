import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import Database from "better-sqlite3";
import { and, desc, eq, gt, inArray } from "drizzle-orm";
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
import { computeMonthlySummary } from "@/lib/finance";
import { addDays, addMonthsClamped } from "@/lib/format";

function createTempDb() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "kos-inv-"));
  const dbPath = path.join(dir, "test.db");
  const conn = createDbForPath(dbPath);
  runMigrations(conn.db);
  seedDatabase(conn.db, "2026-12-28");
  return {
    ...conn,
    dir,
    dbPath,
    cleanup: () => {
      conn.sqlite.close();
      fs.rmSync(dir, { recursive: true, force: true });
    },
  };
}

describe("domain invariants & PRD acceptance criteria", () => {
  it("enforces scope/property integrity for kos vs personal categories", () => {
    const ctx = createTempDb();
    try {
      const fahrin = ctx.db
        .select()
        .from(properties)
        .where(eq(properties.slug, "fahrin"))
        .get()!;
      const gofood = ctx.db
        .select()
        .from(categories)
        .where(eq(categories.name, "GoFood"))
        .get()!;
      const maintenance = ctx.db
        .select()
        .from(categories)
        .where(eq(categories.name, "Maintenance Kos"))
        .get()!;

      expect(gofood.scope).toBe("personal");
      expect(maintenance.scope).toBe("kos");

      // Personal transaction stores propertyId = null; Kos transaction stores valid propertyId
      const pTrx = ctx.db
        .insert(transactions)
        .values({
          categoryId: gofood.id,
          propertyId: null,
          type: gofood.type,
          scope: gofood.scope,
          amount: 25_000,
          occurredAt: "2026-12-28",
          createdAt: "2026-12-28T00:00:00.000Z",
        })
        .returning()
        .get();
      const kTrx = ctx.db
        .insert(transactions)
        .values({
          categoryId: maintenance.id,
          propertyId: fahrin.id,
          type: maintenance.type,
          scope: maintenance.scope,
          amount: 50_000,
          occurredAt: "2026-12-28",
          createdAt: "2026-12-28T00:00:00.000Z",
        })
        .returning()
        .get();

      expect(pTrx.propertyId).toBeNull();
      expect(kTrx.propertyId).toBe(fahrin.id);

      // Foreign key constraint rejects invalid property_id
      expect(() =>
        ctx.db
          .insert(transactions)
          .values({
            categoryId: maintenance.id,
            propertyId: 99999,
            type: "expense",
            scope: "kos",
            amount: 50_000,
            occurredAt: "2026-12-28",
            createdAt: "2026-12-28T00:00:00.000Z",
          })
          .run()
      ).toThrow();
    } finally {
      ctx.cleanup();
    }
  });

  it("gates 3-month bundle eligibility to F-01 through F-04 only", () => {
    const ctx = createTempDb();
    try {
      const allRooms = ctx.db.select().from(rooms).all();
      const eligible = allRooms
        .filter((r) => r.bundle3mRate !== null)
        .map((r) => r.roomCode)
        .sort();
      const ineligible = allRooms
        .filter((r) => r.bundle3mRate === null)
        .map((r) => r.roomCode)
        .sort();

      expect(eligible).toEqual(["F-01", "F-02", "F-03", "F-04"]);
      expect(ineligible).toEqual([
        "F-05",
        "K-01",
        "K-02",
        "K-03",
        "K-04",
        "K-05",
        "K-06",
        "K-07",
      ]);
    } finally {
      ctx.cleanup();
    }
  });

  it("handles full DP + Settlement cycle across cash & normalized views without double-counting", () => {
    const ctx = createTempDb();
    try {
      const k01 = ctx.db
        .select()
        .from(rooms)
        .where(eq(rooms.roomCode, "K-01"))
        .get()!;
      const sewa = ctx.db
        .select()
        .from(categories)
        .where(eq(categories.name, "Sewa Kamar"))
        .get()!;

      // Step 1: Rp 200k DP on 2026-12-25 -> booked, paidUntil unchanged (null)
      ctx.db.transaction((tx) => {
        const dpTrx = tx
          .insert(transactions)
          .values({
            categoryId: sewa.id,
            propertyId: k01.propertyId,
            type: "income",
            scope: "kos",
            amount: 200_000,
            occurredAt: "2026-12-25",
            createdAt: "2026-12-25T00:00:00.000Z",
          })
          .returning({ id: transactions.id })
          .get();

        tx.insert(rentPayments)
          .values({
            roomId: k01.id,
            transactionId: dpTrx.id,
            paymentKind: "dp",
            monthsCovered: 0,
            periodStart: "2026-12-25",
            periodEnd: "2026-12-25",
            normalizedMonthly: 0,
          })
          .run();

        tx.update(rooms)
          .set({ status: "booked" })
          .where(eq(rooms.id, k01.id))
          .run();
      });

      const afterDp = ctx.db
        .select()
        .from(rooms)
        .where(eq(rooms.id, k01.id))
        .get()!;
      expect(afterDp.status).toBe("booked");
      expect(afterDp.paidUntil).toBeNull();

      // Step 2: Rp 350k settlement on 2027-01-01 -> occupied, paidUntil 2027-02-01, normalized 550k
      const periodEnd = addMonthsClamped("2027-01-01", 1, 1);
      ctx.db.transaction((tx) => {
        const prior = tx
          .select({
            paymentKind: rentPayments.paymentKind,
            amount: transactions.amount,
          })
          .from(rentPayments)
          .innerJoin(transactions, eq(rentPayments.transactionId, transactions.id))
          .where(eq(rentPayments.roomId, k01.id))
          .orderBy(desc(rentPayments.id))
          .all();

        let dpSum = 0;
        for (const p of prior) {
          if (p.paymentKind === "dp") dpSum += p.amount;
          else break;
        }
        const normalizedMonthly = Math.round((350_000 + dpSum) / 1);

        const setTrx = tx
          .insert(transactions)
          .values({
            categoryId: sewa.id,
            propertyId: k01.propertyId,
            type: "income",
            scope: "kos",
            amount: 350_000,
            occurredAt: "2027-01-01",
            createdAt: "2027-01-01T00:00:00.000Z",
          })
          .returning({ id: transactions.id })
          .get();

        tx.insert(rentPayments)
          .values({
            roomId: k01.id,
            transactionId: setTrx.id,
            paymentKind: "settlement",
            monthsCovered: 1,
            periodStart: "2027-01-01",
            periodEnd,
            normalizedMonthly,
          })
          .run();

        tx.update(rooms)
          .set({ status: "occupied", paidUntil: periodEnd, billingDay: 1 })
          .where(eq(rooms.id, k01.id))
          .run();
      });

      const afterSettle = ctx.db
        .select()
        .from(rooms)
        .where(eq(rooms.id, k01.id))
        .get()!;
      expect(afterSettle.status).toBe("occupied");
      expect(afterSettle.paidUntil).toBe("2027-02-01");

      const trxRows = ctx.db
        .select({
          id: transactions.id,
          categoryId: transactions.categoryId,
          categoryName: categories.name,
          propertySlug: properties.slug,
          type: transactions.type,
          scope: transactions.scope,
          amount: transactions.amount,
          occurredAt: transactions.occurredAt,
        })
        .from(transactions)
        .innerJoin(categories, eq(transactions.categoryId, categories.id))
        .leftJoin(properties, eq(transactions.propertyId, properties.id))
        .all();

      const rpRows = ctx.db
        .select({
          id: rentPayments.id,
          roomId: rentPayments.roomId,
          propertySlug: properties.slug,
          transactionId: rentPayments.transactionId,
          monthsCovered: rentPayments.monthsCovered,
          periodStart: rentPayments.periodStart,
          periodEnd: rentPayments.periodEnd,
          normalizedMonthly: rentPayments.normalizedMonthly,
        })
        .from(rentPayments)
        .innerJoin(rooms, eq(rentPayments.roomId, rooms.id))
        .innerJoin(properties, eq(rooms.propertyId, properties.id))
        .all();

      const ruleRows = ctx.db
        .select({
          id: recurringRules.id,
          categoryName: categories.name,
          propertySlug: properties.slug,
          amount: recurringRules.amount,
          frequency: recurringRules.frequency,
          intervalDays: recurringRules.intervalDays,
          isActive: recurringRules.isActive,
        })
        .from(recurringRules)
        .innerJoin(categories, eq(recurringRules.categoryId, categories.id))
        .leftJoin(properties, eq(recurringRules.propertyId, properties.id))
        .all();

      expect(
        computeMonthlySummary({
          yearMonth: "2026-12",
          viewMode: "cash",
          transactions: trxRows,
          rentPayments: rpRows,
          recurringRules: ruleRows,
        }).karmelIncome
      ).toBe(200_000);
      expect(
        computeMonthlySummary({
          yearMonth: "2027-01",
          viewMode: "cash",
          transactions: trxRows,
          rentPayments: rpRows,
          recurringRules: ruleRows,
        }).karmelIncome
      ).toBe(350_000);
      expect(
        computeMonthlySummary({
          yearMonth: "2026-12",
          viewMode: "normalized",
          transactions: trxRows,
          rentPayments: rpRows,
          recurringRules: ruleRows,
        }).karmelIncome
      ).toBe(0);
      expect(
        computeMonthlySummary({
          yearMonth: "2027-01",
          viewMode: "normalized",
          transactions: trxRows,
          rentPayments: rpRows,
          recurringRules: ruleRows,
        }).karmelIncome
      ).toBe(550_000);
    } finally {
      ctx.cleanup();
    }
  });

  it("resets only Karmel 20-day Listrik due date from actual purchase date", () => {
    const ctx = createTempDb();
    try {
      const karmelRuleBefore = ctx.db
        .select()
        .from(recurringRules)
        .where(eq(recurringRules.title, "Listrik Kos Karmel"))
        .get()!;
      const fahrinRuleBefore = ctx.db
        .select()
        .from(recurringRules)
        .where(eq(recurringRules.title, "Listrik Kos Putra Fahrin"))
        .get()!;

      const actualDate = "2026-12-23";
      const nextDue = addDays(actualDate, karmelRuleBefore.intervalDays ?? 20);
      ctx.db
        .update(recurringRules)
        .set({ nextDueDate: nextDue })
        .where(eq(recurringRules.id, karmelRuleBefore.id))
        .run();

      const karmelRuleAfter = ctx.db
        .select()
        .from(recurringRules)
        .where(eq(recurringRules.id, karmelRuleBefore.id))
        .get()!;
      const fahrinRuleAfter = ctx.db
        .select()
        .from(recurringRules)
        .where(eq(recurringRules.id, fahrinRuleBefore.id))
        .get()!;

      expect(karmelRuleAfter.nextDueDate).toBe("2027-01-12");
      expect(fahrinRuleAfter.nextDueDate).toBe(fahrinRuleBefore.nextDueDate);
    } finally {
      ctx.cleanup();
    }
  });

  it("preserves historical transactions when editing or vacating a tenant", () => {
    const ctx = createTempDb();
    try {
      const f02 = ctx.db
        .select()
        .from(rooms)
        .where(eq(rooms.roomCode, "F-02"))
        .get()!;
      const sewa = ctx.db
        .select()
        .from(categories)
        .where(and(eq(categories.name, "Sewa Kamar"), eq(categories.scope, "kos")))
        .get()!;

      const trx = ctx.db
        .insert(transactions)
        .values({
          categoryId: sewa.id,
          propertyId: f02.propertyId,
          type: "income",
          scope: "kos",
          amount: 800_000,
          occurredAt: "2026-12-01",
          createdAt: "2026-12-01T00:00:00.000Z",
        })
        .returning({ id: transactions.id })
        .get();

      ctx.db
        .insert(rentPayments)
        .values({
          roomId: f02.id,
          transactionId: trx.id,
          paymentKind: "monthly",
          monthsCovered: 1,
          periodStart: "2026-12-01",
          periodEnd: "2027-01-01",
          normalizedMonthly: 800_000,
        })
        .run();

      // Mark vacant
      ctx.db
        .update(rooms)
        .set({
          tenantName: null,
          tenantPhone: null,
          billingDay: null,
          paidUntil: null,
          status: "vacant",
        })
        .where(eq(rooms.id, f02.id))
        .run();

      expect(ctx.db.select().from(transactions).all()).toHaveLength(1);
      expect(ctx.db.select().from(rentPayments).all()).toHaveLength(1);
    } finally {
      ctx.cleanup();
    }
  });

  it("creates a valid standalone SQLite snapshot via online backup API", async () => {
    const ctx = createTempDb();
    try {
      const backupPath = path.join(ctx.dir, "backup.db");
      await ctx.sqlite.backup(backupPath);
      expect(fs.existsSync(backupPath)).toBe(true);

      const restored = new Database(backupPath, { readonly: true });
      try {
        const propCount = restored
          .prepare("SELECT COUNT(*) as c FROM properties")
          .get() as { c: number };
        const roomCount = restored
          .prepare("SELECT COUNT(*) as c FROM rooms")
          .get() as { c: number };
        expect(propCount.c).toBe(2);
        expect(roomCount.c).toBe(12);
      } finally {
        restored.close();
      }
    } finally {
      ctx.cleanup();
    }
  });

  it("logs exact seeded Wi-Fi and Listrik prices and advances due dates correctly", () => {
    const ctx = createTempDb();
    try {
      const wifiFahrin = ctx.db
        .select()
        .from(recurringRules)
        .where(eq(recurringRules.title, "Wi-Fi Kos Putra Fahrin"))
        .get()!;
      const wifiKarmel = ctx.db
        .select()
        .from(recurringRules)
        .where(eq(recurringRules.title, "Wi-Fi Kos Karmel"))
        .get()!;
      const listrikFahrin = ctx.db
        .select()
        .from(recurringRules)
        .where(eq(recurringRules.title, "Listrik Kos Putra Fahrin"))
        .get()!;
      const listrikKarmel = ctx.db
        .select()
        .from(recurringRules)
        .where(eq(recurringRules.title, "Listrik Kos Karmel"))
        .get()!;

      expect(wifiFahrin.amount).toBe(263_000);
      expect(wifiKarmel.amount).toBe(274_000);
      expect(listrikFahrin.amount).toBe(200_000);
      expect(listrikKarmel.amount).toBe(200_000);

      // Simulate 1-click pay on 2026-12-28 for all 4 rules
      for (const rule of [wifiFahrin, wifiKarmel, listrikFahrin, listrikKarmel]) {
        ctx.db.transaction((tx) => {
          tx.insert(transactions)
            .values({
              categoryId: rule.categoryId,
              propertyId: rule.propertyId,
              type: "expense",
              scope: "kos",
              amount: rule.amount,
              note: rule.title,
              occurredAt: "2026-12-28",
              createdAt: "2026-12-28T00:00:00.000Z",
            })
            .run();

          const nextDueDate =
            rule.frequency === "every_n_days"
              ? addDays("2026-12-28", rule.intervalDays ?? 20)
              : addMonthsClamped(rule.nextDueDate, 1, rule.dayOfMonth ?? 1);

          tx.update(recurringRules)
            .set({ nextDueDate })
            .where(eq(recurringRules.id, rule.id))
            .run();
        });
      }

      const allTrx = ctx.db.select().from(transactions).all();
      expect(allTrx).toHaveLength(4);
      expect(allTrx.reduce((sum, t) => sum + t.amount, 0)).toBe(937_000);

      expect(
        ctx.db
          .select()
          .from(recurringRules)
          .where(eq(recurringRules.id, listrikFahrin.id))
          .get()?.nextDueDate
      ).toBe("2027-01-17");
      expect(
        ctx.db
          .select()
          .from(recurringRules)
          .where(eq(recurringRules.id, wifiFahrin.id))
          .get()?.nextDueDate
      ).toBe(addMonthsClamped(wifiFahrin.nextDueDate, 1, wifiFahrin.dayOfMonth ?? 5));
    } finally {
      ctx.cleanup();
    }
  });

  it("bulk clears selected IDs and all transactions while recalculating paid_until and preserving seed data", () => {
    const ctx = createTempDb();
    try {
      const f01 = ctx.db
        .select()
        .from(rooms)
        .where(eq(rooms.roomCode, "F-01"))
        .get()!;
      const k01 = ctx.db
        .select()
        .from(rooms)
        .where(eq(rooms.roomCode, "K-01"))
        .get()!;
      const sewa = ctx.db
        .select()
        .from(categories)
        .where(and(eq(categories.name, "Sewa Kamar"), eq(categories.scope, "kos")))
        .get()!;
      const gofood = ctx.db
        .select()
        .from(categories)
        .where(eq(categories.name, "GoFood"))
        .get()!;

      const f01First = ctx.db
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
      ctx.db
        .insert(rentPayments)
        .values({
          roomId: f01.id,
          transactionId: f01First.id,
          paymentKind: "monthly",
          monthsCovered: 1,
          periodStart: "2026-11-15",
          periodEnd: "2026-12-15",
          normalizedMonthly: 800_000,
        })
        .run();

      const f01Second = ctx.db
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
      ctx.db
        .insert(rentPayments)
        .values({
          roomId: f01.id,
          transactionId: f01Second.id,
          paymentKind: "bundle_3m",
          monthsCovered: 3,
          periodStart: "2026-12-15",
          periodEnd: "2027-03-15",
          normalizedMonthly: 700_000,
        })
        .run();
      ctx.db
        .update(rooms)
        .set({ paidUntil: "2027-03-15", status: "occupied" })
        .where(eq(rooms.id, f01.id))
        .run();

      const personalTrx = ctx.db
        .insert(transactions)
        .values({
          categoryId: gofood.id,
          propertyId: null,
          type: "expense",
          scope: "personal",
          amount: 25_000,
          occurredAt: "2026-12-28",
          createdAt: "2026-12-28T00:00:00.000Z",
        })
        .returning({ id: transactions.id })
        .get();

      const k01Dp = ctx.db
        .insert(transactions)
        .values({
          categoryId: sewa.id,
          propertyId: k01.propertyId,
          type: "income",
          scope: "kos",
          amount: 200_000,
          occurredAt: "2026-12-28",
          createdAt: "2026-12-28T00:00:00.000Z",
        })
        .returning({ id: transactions.id })
        .get();
      ctx.db
        .insert(rentPayments)
        .values({
          roomId: k01.id,
          transactionId: k01Dp.id,
          paymentKind: "dp",
          monthsCovered: 0,
          periodStart: "2026-12-28",
          periodEnd: "2026-12-28",
          normalizedMonthly: 0,
        })
        .run();
      ctx.db
        .update(rooms)
        .set({ status: "booked" })
        .where(eq(rooms.id, k01.id))
        .run();

      // Clear selected IDs: f01Second + personalTrx
      const selectedIds = [f01Second.id, personalTrx.id];
      ctx.db.transaction((tx) => {
        const affected = tx
          .select({ roomId: rentPayments.roomId })
          .from(rentPayments)
          .where(inArray(rentPayments.transactionId, selectedIds))
          .all();
        tx.delete(transactions).where(inArray(transactions.id, selectedIds)).run();
        for (const roomId of new Set(affected.map((r) => r.roomId))) {
          const latest = tx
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
          tx.update(rooms)
            .set({ paidUntil: latest?.periodEnd ?? null })
            .where(eq(rooms.id, roomId))
            .run();
        }
      });

      expect(
        ctx.db.select().from(rooms).where(eq(rooms.id, f01.id)).get()?.paidUntil
      ).toBe("2026-12-15");
      expect(ctx.db.select().from(transactions).all()).toHaveLength(2);

      // Clear all remaining transactions
      ctx.db.transaction((tx) => {
        const affected = tx
          .select({ roomId: rentPayments.roomId })
          .from(rentPayments)
          .all();
        tx.delete(transactions).run();
        for (const roomId of new Set(affected.map((r) => r.roomId))) {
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
        }
      });

      expect(ctx.db.select().from(transactions).all()).toHaveLength(0);
      expect(ctx.db.select().from(rentPayments).all()).toHaveLength(0);
      expect(
        ctx.db.select().from(rooms).where(eq(rooms.id, f01.id)).get()?.paidUntil
      ).toBeNull();
      expect(
        ctx.db.select().from(rooms).where(eq(rooms.id, k01.id)).get()?.status
      ).toBe("vacant");
      // Seed entities remain intact
      expect(ctx.db.select().from(properties).all()).toHaveLength(2);
      expect(ctx.db.select().from(rooms).all()).toHaveLength(12);
      expect(ctx.db.select().from(categories).all()).toHaveLength(9);
      expect(ctx.db.select().from(recurringRules).all()).toHaveLength(6);
    } finally {
      ctx.cleanup();
    }
  });
});
