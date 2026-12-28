# AGENTS.md — Engineering Guardrails for Kos & Personal Cash Flow Tracker

Read `PRD.md` (business rules & edge cases) and `README.md` (architecture, schema, & milestone checklist) before writing code. When specs conflict, priority order is: **`AGENTS.md` (technical safety) > `PRD.md` (product behavior) > `README.md` (structure)**.

---

## 1. Strict TypeScript & Code Discipline

- **`tsconfig.json` requirements:** Enable `"strict": true`, `"noUncheckedIndexedAccess": true`, and `"noImplicitOverride": true`.
- **Zero escape hatches:** Never use `any`, `@ts-ignore`, `@ts-expect-error`, or unsafe `as unknown as T` casts to silence errors. Fix the underlying type.
- **Boundary validation:** Every Server Action and Route Handler MUST parse inputs with `zod` before touching the database. Reject invalid amounts (`<= 0`, non-integer, `NaN`), invalid `YYYY-MM-DD` strings, and invalid scope/property combinations.
- **Explicit Action Results:** All Server Actions return a discriminated union—never throw raw DB errors to the UI:
  ```ts
  export type ActionResult<T void> =
    | { ok: true; data: T }
    | { ok: false; error: string };
  ```
- **Integer-only currency:** All IDR amounts are whole `number` integers (64-bit `INTEGER` in SQLite). Never store floats, decimals, or formatted strings (`"Rp 700.000"`). Always format for display via `src/lib/format.ts` (`Intl.NumberFormat("id-ID")`).

---

## 2. Drizzle ORM + `better-sqlite3` (WAL) Rules

### Connection & PRAGMAs (`src/db/index.ts`)
- **Lazy singleton:** Initialize `better-sqlite3` lazily (or cache on `globalThis` in development) so `next build` never crashes trying to open `/app/data/kos.db` during static analysis, and Next.js HMR never leaks file descriptors.
- **Mandatory PRAGMAs on connection open (in this exact order):**
  ```ts
  sqlite.pragma("journal_mode = WAL");
  sqlite.pragma("foreign_keys = ON");
  sqlite.pragma("busy_timeout = 5000");
  sqlite.pragma("synchronous = NORMAL");
  ```
- **Auto-create parent directory:** Call `fs.mkdirSync(path.dirname(dbPath), { recursive: true })` before instantiating `new Database(dbPath)`.

### CRITICAL: Synchronous Transactions Only
- `better-sqlite3` transactions are **strictly synchronous**.
- **NEVER** pass an `async` function to `db.transaction(...)`—Drizzle/`better-sqlite3` will throw at runtime if the callback returns a Promise.
- Use `.run()`, `.get()`, `.all()`, and `.returning().get()` synchronously inside transactions:
  ```ts
  // GOOD
  const result = db.transaction((tx) => {
    const trx = tx.insert(transactions).values({ ... }).returning().get();
    tx.insert(rentPayments).values({ transactionId: trx.id, ... }).run();
    tx.update(rooms).set({ paidUntil: nextPaidUntil }).where(eq(rooms.id, roomId)).run();
    return trx;
  });

  // BAD — WILL CRASH AT RUNTIME
  await db.transaction(async (tx) => { ... });
  ```

### Safe Backups & Schema Discipline
- **Online backup only:** `/api/backup` MUST use `await sqlite.backup(tmpFilePath)`, stream the temp file in the response, and unlink it in `finally`. Never `fs.copyFileSync` a live WAL-mode `.db` file.
- **Idempotent seeding:** `src/db/seed.ts` must safely run on every container boot using `onConflictDoNothing()` or existence checks. Running it 10 times must still produce exactly 2 properties, 12 rooms, 9 categories, and 6 recurring rules.
- **Boolean columns:** Represent booleans as `integer("is_active", { mode: "boolean" })` in Drizzle (`0`/`1` in SQLite).

---

## 3. WIB (`Asia/Jakarta`) Date & Clamping Rules

Indonesia Western Time (`Asia/Jakarta`, UTC+7) has no DST, but naive JS `Date` usage introduces off-by-one-day bugs between `00:00` and `06:59` WIB.

- **BANNED for "today":** Never use `new Date().toISOString().slice(0, 10)`—that returns UTC date, which is yesterday during WIB early mornings.
- **Required "today" helper (`src/lib/format.ts`):**
  ```ts
  export function getTodayWIB(): string {
    // en-CA formats deterministically as YYYY-MM-DD
    return new Intl.DateTimeFormat("en-CA", {
      timeZone: "Asia/Jakarta",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(new Date());
  }
  ```
- **Pure string/integer date arithmetic:** Parse `YYYY-MM-DD` into `{ year, month, day }` integers and operate in UTC (`Date.UTC(y, m - 1, d)`) to avoid host-OS timezone drift.
- **Month-end clamping (`addMonthsClamped`):**
  - Never rely on raw `date.setMonth(date.getMonth() + n)` (which overflows `2026-01-31 + 1 month` into `2026-03-03`).
  - Compute target year/month, find `daysInTargetMonth = new Date(Date.UTC(targetYear, targetMonth, 0)).getUTCDate()`, and clamp `day = Math.min(anchorDay ?? startDay, daysInTargetMonth)`.
  - Required examples:
    - `addMonthsClamped("2026-01-31", 1)` -> `"2026-02-28"`
    - `addMonthsClamped("2026-01-31", 3)` -> `"2026-04-30"`
    - `addMonthsClamped("2026-02-28", 1, 31)` -> `"2026-03-31"` (preserves `room.billing_day`)
- **20-day Listrik rollover:** Always compute `addDays(actualPaymentDate, 20)` from the **actual purchase date**, never from the previous scheduled `next_due_date`.
- **Month boundaries:** Filter monthly queries using half-open string ranges (`occurred_at >= "2026-12-01" AND occurred_at < "2027-01-01"`) or `LIKE '2026-12-%'`.

---

## 4. Domain Invariants (Enforce in Server Actions)

1. **Scope / Property Integrity:**
   - If `category.scope === "kos"`, `property_id` MUST be a valid property ID (`fahrin` or `karmel`). Reject `null`.
   - If `category.scope === "personal"`, `property_id` MUST be forced to `null`.
   - Always derive `scope` and `type` from the database `category` row on the server—never trust client-submitted `scope`.
2. **3-Month Bundle Gate:**
   - Only rooms with `bundle_3m_rate !== null` (`F-01` through `F-04`) may accept `payment_kind = "bundle_3m"`.
   - `normalized_monthly` = `months_covered > 0 ? Math.round(amount / months_covered) : 0`.
3. **DP vs. Settlement Handling:**
   - `dp` sets `months_covered = 0`, logs cash income today, sets room status to `booked`, and does NOT extend `paid_until`.
   - `settlement` logs the remaining balance today, sets room status to `occupied`, extends `paid_until`, and ensures Normalized View reflects the full rent value across the rental period without double-counting DP + settlement.
4. **History Preservation & Safe Deletion:**
   - Editing or vacating a tenant on `/kos` NEVER modifies or deletes historical `transactions`.
   - Deleting a `transaction` linked to `rent_payments` must run inside a synchronous `db.transaction`: delete the transaction (cascade deletes `rent_payments`), then recompute `rooms.paid_until` from the latest remaining `rent_payments.period_end` (or `null` if none remain).

---

## 5. Next.js App Router + Standalone Docker Conventions

### Next.js Configuration (`next.config.ts`)
```ts
import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  output: "standalone",
  serverExternalPackages: ["better-sqlite3"],
};

export default nextConfig;
```

### Runtime Boundaries (Avoid Build & Edge Crashes)
- **Force dynamic rendering:** Every Server Component page (`/`, `/kos`, `/transactions`, `/settings`) and Route Handler (`/api/export`, `/api/backup`) that reads SQLite MUST export:
  ```ts
  export const dynamic = "force-dynamic";
  ```
- **Edge-safe Middleware (`src/middleware.ts`):**
  - Middleware may ONLY import `jose` for JWT cookie verification.
  - **NEVER** import `better-sqlite3`, `bcryptjs`, `fs`, or `src/db/*` inside `middleware.ts`.
  - Allow unauthenticated access ONLY to `/login`, `/manifest.webmanifest`, `/icons/*`, `/favicon.ico`, and `/_next/*`.
- **Cache invalidation:** After every mutation Server Action, call `revalidatePath("/")`, `revalidatePath("/kos")`, and `revalidatePath("/transactions")` as appropriate so mobile UI updates immediately without manual reload.

### Multi-Stage Dockerfile & Startup Contract
- **Base image:** `node:22-bookworm-slim` (preferred over Alpine to avoid `musl`/prebuilt native binary friction with `better-sqlite3`).
- **Stage 1 (`deps`):** Install `python3 make g++` if compiling `better-sqlite3`, run `npm ci`.
- **Stage 2 (`builder`):** Copy source, run `npm run build` (must succeed with NO `DATABASE_PATH` file present). Also compile `src/db/migrate.ts` and `src/db/seed.ts` (or bundle them with `esbuild`/`tsx`) so the runner stage does not need full `devDependencies`.
- **Stage 3 (`runner`):**
  - Copy `.next/standalone`, `.next/static`, `public/`, `drizzle/` SQL migrations, compiled migrate/seed scripts, and `entrypoint.sh`.
  - Ensure `node_modules/better-sqlite3` native `.node` binding is present in the standalone output.
  - Create `/app/data` owned by `nextjs:nodejs` (UID/GID 1001) and run as non-root `USER nextjs`.
  - **`entrypoint.sh` sequence:**
    1. Run Drizzle migrations against `$DATABASE_PATH`.
    2. Run idempotent seed script.
    3. `exec node server.js` (use `exec` so Docker `SIGTERM` cleanly checkpoints SQLite WAL before exit).
- **Port binding:** Expose `3000` inside the container; bind `127.0.0.1:3080:3000` in `docker-compose.yml` (TLS terminated by host reverse proxy/tunnel).

---

## 6. UI & Mobile-First Guardrails

- Design mobile-first at **`375px` viewport width** first, then expand cleanly for desktop (`max-w-md` centered shell or responsive sidebar on `md:`).
- Every interactive tap target (category tiles, amount chips, nav buttons, Pay buttons) must be at least **`44px` tall**.
- All Rupiah inputs must use `inputMode="numeric"` (never `type="number"` with browser spinners) and display live thousand-separator formatting (`2.100.000`).
- Never block Quick-Add behind unnecessary confirmations; save immediately and show a crisp toast notification.

---

## 7. Mandatory Verification Before Marking Done

Run and verify every command below before completing implementation:

1. **Type check:** `npx tsc --noEmit` -> 0 errors.
2. **Unit tests (Vitest or `node --test`):** Write and pass tests covering:
   - `getTodayWIB()`, `addDays()`, and `addMonthsClamped()` (including Jan 31 -> Feb 28, leap years, and `billing_day` preservation).
   - `Cash View` vs `Normalized View` math (including 3-month Rp 2.1M Fahrin bundle proration, DP + Settlement, and 20-day Listrik normalization).
   - Idempotent seed check (running seed twice produces exact counts).
3. **Production build (without live DB):** `npm run build` -> exits 0 with zero static-prerender DB errors.
4. **Docker verification:**
   - `docker compose build` succeeds cleanly.
   - Starting container auto-migrates, seeds, and survives `docker compose restart` with data intact in `./data/kos.db`.