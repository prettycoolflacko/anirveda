import { desc, eq } from "drizzle-orm";
import { getDb } from "@/db";
import {
  categories,
  properties,
  recurringRules,
  rentPayments,
  rooms,
  transactions,
} from "@/db/schema";
import { getRoomDueState } from "@/lib/finance";
import { getTodayWIB } from "@/lib/format";
import type {
  PaymentKind,
  PropertySlug,
  RecurrenceFrequency,
  RoomStatus,
  TransactionScope,
  TransactionType,
} from "@/lib/types";

export interface AppBootstrapData {
  properties: Array<{
    id: number;
    slug: PropertySlug;
    name: string;
  }>;
  categories: Array<{
    id: number;
    name: string;
    type: TransactionType;
    scope: TransactionScope;
    monthlyBudget: number;
    icon: string | null;
  }>;
  overdueRoomCount: number;
}

export interface RoomWithMeta {
  id: number;
  propertyId: number;
  propertySlug: PropertySlug;
  propertyName: string;
  roomCode: string;
  monthlyRate: number;
  bundle3mRate: number | null;
  tenantName: string | null;
  tenantPhone: string | null;
  billingDay: number | null;
  paidUntil: string | null;
  status: RoomStatus;
  unsettledDpTotal: number;
}

export interface RecurringRuleWithMeta {
  id: number;
  categoryId: number;
  categoryName: string;
  categoryIcon: string | null;
  propertyId: number | null;
  propertySlug: PropertySlug | null;
  propertyName: string | null;
  title: string;
  amount: number;
  frequency: RecurrenceFrequency;
  intervalDays: number | null;
  dayOfMonth: number | null;
  nextDueDate: string;
  isActive: boolean;
}

export interface LedgerTransactionItem {
  id: number;
  categoryId: number;
  categoryName: string;
  categoryIcon: string | null;
  propertyId: number | null;
  propertySlug: PropertySlug | null;
  propertyName: string | null;
  type: TransactionType;
  scope: TransactionScope;
  amount: number;
  note: string | null;
  occurredAt: string;
  createdAt: string;
  rentPayment: {
    id: number;
    roomId: number;
    roomCode: string;
    paymentKind: PaymentKind;
    monthsCovered: number;
    periodStart: string;
    periodEnd: string;
    normalizedMonthly: number;
  } | null;
}

export function getAppBootstrapData(): AppBootstrapData {
  const db = getDb();
  const today = getTodayWIB();

  const propRows = db
    .select({
      id: properties.id,
      slug: properties.slug,
      name: properties.name,
    })
    .from(properties)
    .orderBy(properties.id)
    .all();

  const catRows = db
    .select({
      id: categories.id,
      name: categories.name,
      type: categories.type,
      scope: categories.scope,
      monthlyBudget: categories.monthlyBudget,
      icon: categories.icon,
    })
    .from(categories)
    .orderBy(categories.id)
    .all();

  const roomStatuses = db
    .select({
      status: rooms.status,
      paidUntil: rooms.paidUntil,
    })
    .from(rooms)
    .all();

  const overdueRoomCount = roomStatuses.filter(
    (r) => getRoomDueState(r, today).status === "overdue"
  ).length;

  return {
    properties: propRows,
    categories: catRows,
    overdueRoomCount,
  };
}

export function getRoomsWithMeta(): RoomWithMeta[] {
  const db = getDb();

  const rows = db
    .select({
      id: rooms.id,
      propertyId: rooms.propertyId,
      propertySlug: properties.slug,
      propertyName: properties.name,
      roomCode: rooms.roomCode,
      monthlyRate: rooms.monthlyRate,
      bundle3mRate: rooms.bundle3mRate,
      tenantName: rooms.tenantName,
      tenantPhone: rooms.tenantPhone,
      billingDay: rooms.billingDay,
      paidUntil: rooms.paidUntil,
      status: rooms.status,
    })
    .from(rooms)
    .innerJoin(properties, eq(rooms.propertyId, properties.id))
    .orderBy(properties.id, rooms.roomCode)
    .all();

  const rentRows = db
    .select({
      roomId: rentPayments.roomId,
      paymentKind: rentPayments.paymentKind,
      amount: transactions.amount,
      id: rentPayments.id,
    })
    .from(rentPayments)
    .innerJoin(transactions, eq(rentPayments.transactionId, transactions.id))
    .orderBy(desc(rentPayments.id))
    .all();

  const unsettledDpByRoom = new Map<number, number>();
  const closedRoom = new Set<number>();
  for (const r of rentRows) {
    if (closedRoom.has(r.roomId)) continue;
    if (r.paymentKind === "dp") {
      unsettledDpByRoom.set(
        r.roomId,
        (unsettledDpByRoom.get(r.roomId) ?? 0) + r.amount
      );
    } else {
      closedRoom.add(r.roomId);
    }
  }

  return rows.map((row) => ({
    ...row,
    unsettledDpTotal:
      row.status === "booked" ? (unsettledDpByRoom.get(row.id) ?? 0) : 0,
  }));
}

export function getRecurringRulesWithMeta(): RecurringRuleWithMeta[] {
  const db = getDb();
  return db
    .select({
      id: recurringRules.id,
      categoryId: recurringRules.categoryId,
      categoryName: categories.name,
      categoryIcon: categories.icon,
      propertyId: recurringRules.propertyId,
      propertySlug: properties.slug,
      propertyName: properties.name,
      title: recurringRules.title,
      amount: recurringRules.amount,
      frequency: recurringRules.frequency,
      intervalDays: recurringRules.intervalDays,
      dayOfMonth: recurringRules.dayOfMonth,
      nextDueDate: recurringRules.nextDueDate,
      isActive: recurringRules.isActive,
    })
    .from(recurringRules)
    .innerJoin(categories, eq(recurringRules.categoryId, categories.id))
    .leftJoin(properties, eq(recurringRules.propertyId, properties.id))
    .orderBy(recurringRules.nextDueDate, recurringRules.id)
    .all();
}

export function getFinanceDataset() {
  const db = getDb();

  const trxRows = db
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

  const rpRows = db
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

  const ruleRows = db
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

  const catRows = db
    .select({
      id: categories.id,
      name: categories.name,
      type: categories.type,
      scope: categories.scope,
      monthlyBudget: categories.monthlyBudget,
      icon: categories.icon,
    })
    .from(categories)
    .orderBy(categories.id)
    .all();

  return {
    transactions: trxRows,
    rentPayments: rpRows,
    recurringRules: ruleRows,
    categories: catRows,
  };
}

export function getLedgerTransactions(): LedgerTransactionItem[] {
  const db = getDb();

  const rows = db
    .select({
      id: transactions.id,
      categoryId: transactions.categoryId,
      categoryName: categories.name,
      categoryIcon: categories.icon,
      propertyId: transactions.propertyId,
      propertySlug: properties.slug,
      propertyName: properties.name,
      type: transactions.type,
      scope: transactions.scope,
      amount: transactions.amount,
      note: transactions.note,
      occurredAt: transactions.occurredAt,
      createdAt: transactions.createdAt,
      rpId: rentPayments.id,
      rpRoomId: rentPayments.roomId,
      rpRoomCode: rooms.roomCode,
      rpPaymentKind: rentPayments.paymentKind,
      rpMonthsCovered: rentPayments.monthsCovered,
      rpPeriodStart: rentPayments.periodStart,
      rpPeriodEnd: rentPayments.periodEnd,
      rpNormalizedMonthly: rentPayments.normalizedMonthly,
    })
    .from(transactions)
    .innerJoin(categories, eq(transactions.categoryId, categories.id))
    .leftJoin(properties, eq(transactions.propertyId, properties.id))
    .leftJoin(rentPayments, eq(rentPayments.transactionId, transactions.id))
    .leftJoin(rooms, eq(rentPayments.roomId, rooms.id))
    .orderBy(desc(transactions.occurredAt), desc(transactions.id))
    .all();

  return rows.map((row) => ({
    id: row.id,
    categoryId: row.categoryId,
    categoryName: row.categoryName,
    categoryIcon: row.categoryIcon,
    propertyId: row.propertyId,
    propertySlug: row.propertySlug,
    propertyName: row.propertyName,
    type: row.type,
    scope: row.scope,
    amount: row.amount,
    note: row.note,
    occurredAt: row.occurredAt,
    createdAt: row.createdAt,
    rentPayment:
      row.rpId !== null &&
      row.rpRoomId !== null &&
      row.rpRoomCode !== null &&
      row.rpPaymentKind !== null &&
      row.rpMonthsCovered !== null &&
      row.rpPeriodStart !== null &&
      row.rpPeriodEnd !== null &&
      row.rpNormalizedMonthly !== null
        ? {
            id: row.rpId,
            roomId: row.rpRoomId,
            roomCode: row.rpRoomCode,
            paymentKind: row.rpPaymentKind,
            monthsCovered: row.rpMonthsCovered,
            periodStart: row.rpPeriodStart,
            periodEnd: row.rpPeriodEnd,
            normalizedMonthly: row.rpNormalizedMonthly,
          }
        : null,
  }));
}

export function getRoomPaymentHistory() {
  const db = getDb();
  return db
    .select({
      id: rentPayments.id,
      roomId: rentPayments.roomId,
      transactionId: rentPayments.transactionId,
      paymentKind: rentPayments.paymentKind,
      monthsCovered: rentPayments.monthsCovered,
      periodStart: rentPayments.periodStart,
      periodEnd: rentPayments.periodEnd,
      normalizedMonthly: rentPayments.normalizedMonthly,
      amount: transactions.amount,
      occurredAt: transactions.occurredAt,
      note: transactions.note,
    })
    .from(rentPayments)
    .innerJoin(transactions, eq(rentPayments.transactionId, transactions.id))
    .orderBy(desc(transactions.occurredAt), desc(rentPayments.id))
    .all();
}
