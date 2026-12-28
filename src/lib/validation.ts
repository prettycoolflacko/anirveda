import { z } from "zod";
import { isValidISODate, isValidYearMonth } from "@/lib/format";

export const isoDateSchema = z
  .string()
  .refine(isValidISODate, { message: "Invalid date format (YYYY-MM-DD)" });

export const yearMonthSchema = z
  .string()
  .refine(isValidYearMonth, { message: "Invalid month format (YYYY-MM)" });

export const positiveIntAmountSchema = z
  .number()
  .int("Amount must be a whole Rupiah integer")
  .positive("Amount must be greater than 0")
  .max(1_000_000_000_000, "Amount exceeds safe limit");

export const nonNegativeIntAmountSchema = z
  .number()
  .int("Amount must be a whole Rupiah integer")
  .min(0, "Amount cannot be negative")
  .max(1_000_000_000_000, "Amount exceeds safe limit");

export const positiveIdSchema = z.number().int().positive();
