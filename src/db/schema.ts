import {
  index,
  integer,
  sqliteTable,
  text,
  uniqueIndex,
} from "drizzle-orm/sqlite-core";
import type {
  PaymentKind,
  PropertySlug,
  RecurrenceFrequency,
  RoomStatus,
  TransactionScope,
  TransactionType,
} from "@/lib/types";

export const properties = sqliteTable("properties", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  slug: text("slug").$type<PropertySlug>().notNull().unique(),
  name: text("name").notNull(),
  address: text("address"),
});

export const rooms = sqliteTable(
  "rooms",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    propertyId: integer("property_id")
      .notNull()
      .references(() => properties.id, { onDelete: "cascade" }),
    roomCode: text("room_code").notNull(),
    monthlyRate: integer("monthly_rate").notNull(),
    bundle3mRate: integer("bundle_3m_rate"),
    tenantName: text("tenant_name"),
    tenantPhone: text("tenant_phone"),
    billingDay: integer("billing_day"),
    paidUntil: text("paid_until"),
    status: text("status")
      .$type<RoomStatus>()
      .notNull()
      .default("occupied"),
  },
  (table) => [
    uniqueIndex("rooms_property_code_unique").on(
      table.propertyId,
      table.roomCode
    ),
    index("rooms_paid_until_idx").on(table.paidUntil),
  ]
);

export const categories = sqliteTable(
  "categories",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    name: text("name").notNull(),
    type: text("type").$type<TransactionType>().notNull(),
    scope: text("scope").$type<TransactionScope>().notNull(),
    monthlyBudget: integer("monthly_budget").notNull().default(0),
    icon: text("icon"),
  },
  (table) => [
    uniqueIndex("categories_name_scope_unique").on(table.name, table.scope),
  ]
);

export const transactions = sqliteTable(
  "transactions",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    categoryId: integer("category_id")
      .notNull()
      .references(() => categories.id),
    propertyId: integer("property_id").references(() => properties.id),
    type: text("type").$type<TransactionType>().notNull(),
    scope: text("scope").$type<TransactionScope>().notNull(),
    amount: integer("amount").notNull(),
    note: text("note"),
    occurredAt: text("occurred_at").notNull(),
    createdAt: text("created_at").notNull(),
  },
  (table) => [
    index("transactions_occurred_at_idx").on(table.occurredAt),
    index("transactions_property_id_idx").on(table.propertyId),
    index("transactions_category_id_idx").on(table.categoryId),
  ]
);

export const rentPayments = sqliteTable(
  "rent_payments",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    roomId: integer("room_id")
      .notNull()
      .references(() => rooms.id, { onDelete: "cascade" }),
    transactionId: integer("transaction_id")
      .notNull()
      .unique()
      .references(() => transactions.id, { onDelete: "cascade" }),
    paymentKind: text("payment_kind").$type<PaymentKind>().notNull(),
    monthsCovered: integer("months_covered").notNull().default(1),
    periodStart: text("period_start").notNull(),
    periodEnd: text("period_end").notNull(),
    normalizedMonthly: integer("normalized_monthly").notNull(),
  },
  (table) => [index("rent_payments_room_id_idx").on(table.roomId)]
);

export const recurringRules = sqliteTable("recurring_rules", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  categoryId: integer("category_id")
    .notNull()
    .references(() => categories.id),
  propertyId: integer("property_id").references(() => properties.id),
  title: text("title").notNull().unique(),
  amount: integer("amount").notNull(),
  frequency: text("frequency").$type<RecurrenceFrequency>().notNull(),
  intervalDays: integer("interval_days"),
  dayOfMonth: integer("day_of_month"),
  nextDueDate: text("next_due_date").notNull(),
  isActive: integer("is_active", { mode: "boolean" }).notNull().default(true),
});

export type PropertyRow = typeof properties.$inferSelect;
export type RoomRow = typeof rooms.$inferSelect;
export type CategoryRow = typeof categories.$inferSelect;
export type TransactionRow = typeof transactions.$inferSelect;
export type RentPaymentRow = typeof rentPayments.$inferSelect;
export type RecurringRuleRow = typeof recurringRules.$inferSelect;
