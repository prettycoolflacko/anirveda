import { and, desc, eq, gte, lt } from "drizzle-orm";
import { NextResponse, type NextRequest } from "next/server";
import { getDb } from "@/db";
import { categories, properties, transactions } from "@/db/schema";
import { getSession } from "@/lib/auth";
import { getMonthRange, isValidYearMonth } from "@/lib/format";

export const dynamic = "force-dynamic";

function escapeCsvCell(value: string | number | null): string {
  if (value === null) return "";
  const str = String(value);
  if (/[",\r\n]/.test(str)) {
    return `"${str.replaceAll('"', '""')}"`;
  }
  return str;
}

export async function GET(request: NextRequest) {
  const session = await getSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const monthParam = request.nextUrl.searchParams.get("month");
  if (monthParam !== null && !isValidYearMonth(monthParam)) {
    return NextResponse.json(
      { error: "Invalid month parameter (expected YYYY-MM)" },
      { status: 400 }
    );
  }

  const db = getDb();
  const baseQuery = db
    .select({
      id: transactions.id,
      occurredAt: transactions.occurredAt,
      type: transactions.type,
      scope: transactions.scope,
      propertyName: properties.name,
      categoryName: categories.name,
      amount: transactions.amount,
      note: transactions.note,
    })
    .from(transactions)
    .innerJoin(categories, eq(transactions.categoryId, categories.id))
    .leftJoin(properties, eq(transactions.propertyId, properties.id));

  const rows = monthParam
    ? (() => {
        const { start, endExclusive } = getMonthRange(monthParam);
        return baseQuery
          .where(
            and(
              gte(transactions.occurredAt, start),
              lt(transactions.occurredAt, endExclusive)
            )
          )
          .orderBy(desc(transactions.occurredAt), desc(transactions.id))
          .all();
      })()
    : baseQuery
        .orderBy(desc(transactions.occurredAt), desc(transactions.id))
        .all();

  const header = [
    "ID",
    "Date",
    "Type",
    "Scope",
    "Property",
    "Category",
    "Amount (IDR)",
    "Note",
  ].join(",");

  const lines = rows.map((row) =>
    [
      row.id,
      row.occurredAt,
      row.type,
      row.scope,
      row.propertyName ?? "Personal",
      row.categoryName,
      row.amount,
      row.note,
    ]
      .map(escapeCsvCell)
      .join(",")
  );

  // UTF-8 BOM for Excel / Google Sheets compatibility
  const csv = `\uFEFF${[header, ...lines].join("\r\n")}`;
  const filename = monthParam
    ? `kos-transactions-${monthParam}.csv`
    : "kos-transactions-all.csv";

  return new NextResponse(csv, {
    status: 200,
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${filename}"`,
      "Cache-Control": "no-store",
    },
  });
}
