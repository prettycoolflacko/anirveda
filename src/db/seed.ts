import { eq } from "drizzle-orm";
import { addDays, addMonthsClamped, getTodayWIB } from "../lib/format";
import { closeDb, getDb, type AppDb } from "./index";
import { categories, properties, recurringRules, rooms } from "./schema";
import type {
  PropertySlug,
  RecurrenceFrequency,
  TransactionScope,
  TransactionType,
} from "../lib/types";

interface SeedProperty {
  slug: PropertySlug;
  name: string;
  address: string | null;
}

interface SeedRoom {
  propertySlug: PropertySlug;
  roomCode: string;
  monthlyRate: number;
  bundle3mRate: number | null;
}

interface SeedCategory {
  name: string;
  type: TransactionType;
  scope: TransactionScope;
  monthlyBudget: number;
  icon: string;
}

interface SeedRecurringRule {
  title: string;
  categoryName: string;
  categoryScope: TransactionScope;
  propertySlug: PropertySlug | null;
  amount: number;
  frequency: RecurrenceFrequency;
  intervalDays: number | null;
  dayOfMonth: number | null;
}

const SEED_PROPERTIES: readonly SeedProperty[] = [
  { slug: "fahrin", name: "Kos Putra Fahrin", address: null },
  { slug: "karmel", name: "Kos Karmel", address: null },
];

const SEED_ROOMS: readonly SeedRoom[] = [
  { propertySlug: "fahrin", roomCode: "F-01", monthlyRate: 800_000, bundle3mRate: 2_100_000 },
  { propertySlug: "fahrin", roomCode: "F-02", monthlyRate: 800_000, bundle3mRate: 2_100_000 },
  { propertySlug: "fahrin", roomCode: "F-03", monthlyRate: 800_000, bundle3mRate: 2_100_000 },
  { propertySlug: "fahrin", roomCode: "F-04", monthlyRate: 800_000, bundle3mRate: 2_100_000 },
  { propertySlug: "fahrin", roomCode: "F-05", monthlyRate: 700_000, bundle3mRate: null },
  { propertySlug: "karmel", roomCode: "K-01", monthlyRate: 550_000, bundle3mRate: null },
  { propertySlug: "karmel", roomCode: "K-02", monthlyRate: 550_000, bundle3mRate: null },
  { propertySlug: "karmel", roomCode: "K-03", monthlyRate: 550_000, bundle3mRate: null },
  { propertySlug: "karmel", roomCode: "K-04", monthlyRate: 550_000, bundle3mRate: null },
  { propertySlug: "karmel", roomCode: "K-05", monthlyRate: 550_000, bundle3mRate: null },
  { propertySlug: "karmel", roomCode: "K-06", monthlyRate: 550_000, bundle3mRate: null },
  { propertySlug: "karmel", roomCode: "K-07", monthlyRate: 700_000, bundle3mRate: null },
];

const SEED_CATEGORIES: readonly SeedCategory[] = [
  { name: "Sewa Kamar", type: "income", scope: "kos", monthlyBudget: 0, icon: "home" },
  { name: "Listrik PLN", type: "expense", scope: "kos", monthlyBudget: 600_000, icon: "zap" },
  { name: "Wi-Fi", type: "expense", scope: "kos", monthlyBudget: 537_000, icon: "wifi" },
  { name: "Maintenance Kos", type: "expense", scope: "kos", monthlyBudget: 0, icon: "wrench" },
  { name: "Uang Saku", type: "expense", scope: "personal", monthlyBudget: 1_500_000, icon: "wallet" },
  { name: "Bensin", type: "expense", scope: "personal", monthlyBudget: 1_000_000, icon: "fuel" },
  { name: "GoFood", type: "expense", scope: "personal", monthlyBudget: 500_000, icon: "utensils" },
  { name: "Gym", type: "expense", scope: "personal", monthlyBudget: 250_000, icon: "dumbbell" },
  { name: "Lain-lain", type: "expense", scope: "personal", monthlyBudget: 0, icon: "tag" },
];

const SEED_RECURRING_RULES: readonly SeedRecurringRule[] = [
  {
    title: "Listrik Kos Putra Fahrin",
    categoryName: "Listrik PLN",
    categoryScope: "kos",
    propertySlug: "fahrin",
    amount: 200_000,
    frequency: "every_n_days",
    intervalDays: 20,
    dayOfMonth: null,
  },
  {
    title: "Listrik Kos Karmel",
    categoryName: "Listrik PLN",
    categoryScope: "kos",
    propertySlug: "karmel",
    amount: 200_000,
    frequency: "every_n_days",
    intervalDays: 20,
    dayOfMonth: null,
  },
  {
    title: "Wi-Fi Kos Putra Fahrin",
    categoryName: "Wi-Fi",
    categoryScope: "kos",
    propertySlug: "fahrin",
    amount: 263_000,
    frequency: "monthly",
    intervalDays: null,
    dayOfMonth: 5,
  },
  {
    title: "Wi-Fi Kos Karmel",
    categoryName: "Wi-Fi",
    categoryScope: "kos",
    propertySlug: "karmel",
    amount: 274_000,
    frequency: "monthly",
    intervalDays: null,
    dayOfMonth: 5,
  },
  {
    title: "Uang Saku",
    categoryName: "Uang Saku",
    categoryScope: "personal",
    propertySlug: null,
    amount: 1_500_000,
    frequency: "monthly",
    intervalDays: null,
    dayOfMonth: 1,
  },
  {
    title: "Gym Membership",
    categoryName: "Gym",
    categoryScope: "personal",
    propertySlug: null,
    amount: 250_000,
    frequency: "monthly",
    intervalDays: null,
    dayOfMonth: 1,
  },
];

function computeInitialNextDueDate(
  rule: SeedRecurringRule,
  todayWIB: string
): string {
  if (rule.frequency === "every_n_days") {
    return addDays(todayWIB, rule.intervalDays ?? 20);
  }
  const day = rule.dayOfMonth ?? 1;
  const currentMonthDue = `${todayWIB.slice(0, 7)}-${String(day).padStart(2, "0")}`;
  if (currentMonthDue >= todayWIB) {
    return currentMonthDue;
  }
  return addMonthsClamped(currentMonthDue, 1, day);
}

export function seedDatabase(
  dbInstance?: AppDb,
  todayWIB: string = getTodayWIB()
): void {
  const db = dbInstance ?? getDb();

  db.transaction((tx) => {
    for (const prop of SEED_PROPERTIES) {
      tx.insert(properties)
        .values({
          slug: prop.slug,
          name: prop.name,
          address: prop.address,
        })
        .onConflictDoNothing()
        .run();
    }

    const propertyRows = tx.select().from(properties).all();
    const propertyIdBySlug = new Map<PropertySlug, number>();
    for (const row of propertyRows) {
      propertyIdBySlug.set(row.slug, row.id);
    }

    for (const room of SEED_ROOMS) {
      const propertyId = propertyIdBySlug.get(room.propertySlug);
      if (propertyId === undefined) continue;
      tx.insert(rooms)
        .values({
          propertyId,
          roomCode: room.roomCode,
          monthlyRate: room.monthlyRate,
          bundle3mRate: room.bundle3mRate,
          status: "occupied",
        })
        .onConflictDoNothing()
        .run();
    }

    for (const cat of SEED_CATEGORIES) {
      tx.insert(categories)
        .values({
          name: cat.name,
          type: cat.type,
          scope: cat.scope,
          monthlyBudget: cat.monthlyBudget,
          icon: cat.icon,
        })
        .onConflictDoNothing()
        .run();
    }

    const categoryRows = tx.select().from(categories).all();
    const categoryIdByKey = new Map<string, number>();
    for (const row of categoryRows) {
      categoryIdByKey.set(`${row.scope}:${row.name}`, row.id);
    }

    for (const rule of SEED_RECURRING_RULES) {
      const categoryId = categoryIdByKey.get(
        `${rule.categoryScope}:${rule.categoryName}`
      );
      if (categoryId === undefined) continue;
      const propertyId = rule.propertySlug
        ? (propertyIdBySlug.get(rule.propertySlug) ?? null)
        : null;

      const existing = tx
        .select({ id: recurringRules.id })
        .from(recurringRules)
        .where(eq(recurringRules.title, rule.title))
        .get();

      if (!existing) {
        tx.insert(recurringRules)
          .values({
            categoryId,
            propertyId,
            title: rule.title,
            amount: rule.amount,
            frequency: rule.frequency,
            intervalDays: rule.intervalDays,
            dayOfMonth: rule.dayOfMonth,
            nextDueDate: computeInitialNextDueDate(rule, todayWIB),
            isActive: true,
          })
          .onConflictDoNothing()
          .run();
      }
    }
  });
}

const isDirectExecution =
  typeof require !== "undefined" && require.main === module;

const isTsxCliExecution =
  typeof process !== "undefined" &&
  typeof process.argv[1] === "string" &&
  /seed\.(ts|js|cjs)$/.test(process.argv[1]);

if (isDirectExecution || isTsxCliExecution) {
  try {
    seedDatabase();
    console.log("[seed] Idempotent seed completed successfully.");
  } finally {
    closeDb();
  }
}
