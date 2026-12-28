# Kos & Personal Cash Flow Tracker

A self-hosted, mobile-first Progressive Web App (PWA) for tracking daily personal expenses alongside rental income and operating costs across two boarding houses (**Kos Putra Fahrin** and **Kos Karmel**).

Designed for single-container Docker deployment on a home server behind a reverse proxy/tunnel on a custom HTTPS domain.

---

## 1. Tech Stack & Constraints

- **Framework:** Next.js 15 (App Router, `output: "standalone"`) with TypeScript
- **Styling & UI:** Tailwind CSS + `shadcn/ui` + `lucide-react` + `recharts`
- **Database:** SQLite (`better-sqlite3`) + Drizzle ORM (`drizzle-orm/better-sqlite3`, `drizzle-kit`)
  - Must initialize with `PRAGMA journal_mode = WAL;` and `PRAGMA foreign_keys = ON;`.
  - Database file path configurable via `DATABASE_PATH` (default: `./data/kos.db`).
- **Validation:** `zod` for all Server Action and API inputs.
- **Auth:** Single-owner session auth using `bcryptjs` (hash stored in `.env`) + signed `HttpOnly` cookie via `jose`. No public signup or multi-tenant logic.
- **PWA:** `src/app/manifest.ts` configured with `display: "standalone"` so it installs cleanly to Android/iOS home screens.
- **Locale & Math:**
  - Timezone: `Asia/Jakarta` (WIB, UTC+7) for all default dates and month boundaries.
  - Currency: Indonesian Rupiah (`IDR`). Store all amounts as positive `INTEGER` values (no floats). Format in UI via `Intl.NumberFormat('id-ID')` (e.g., `Rp 7.500.000`).
  - Dates: Store as ISO-8601 `TEXT` (`YYYY-MM-DD` for ledger/due dates, ISO string for timestamps).

---

## 2. Domain Model & Seed Data

Create an idempotent seed script (`src/db/seed.ts`) that populates the following data if tables are empty:

### Properties (2)
1. **Kos Putra Fahrin** (`slug: "fahrin"`, 5 rooms)
   - `F-01`, `F-02`, `F-03`, `F-04`: `monthly_rate = 800000`, `bundle_3m_rate = 2100000` (Rp 700.000/mo effective)
   - `F-05`: `monthly_rate = 700000`, `bundle_3m_rate = null`
2. **Kos Karmel** (`slug: "karmel"`, 7 rooms)
   - `K-01` through `K-06`: `monthly_rate = 550000`, `bundle_3m_rate = null`
   - `K-07`: `monthly_rate = 700000`, `bundle_3m_rate = null`

### Categories
| Name | Type | Scope | Monthly Budget (IDR) | Icon |
| :--- | :--- | :--- | ---: | :--- |
| Sewa Kamar | `income` | `kos` | 0 | `home` |
| Listrik PLN | `expense` | `kos` | 600000 | `zap` |
| Wi-Fi | `expense` | `kos` | 537000 | `wifi` |
| Maintenance Kos | `expense` | `kos` | 0 | `wrench` |
| Uang Saku | `expense` | `personal` | 1500000 | `wallet` |
| Bensin | `expense` | `personal` | 1000000 | `fuel` |
| GoFood | `expense` | `personal` | 500000 | `utensils` |
| Gym | `expense` | `personal` | 250000 | `dumbbell` |
| Lain-lain | `expense` | `personal` | 0 | `tag` |

### Recurring Rules
| Title | Category | Property | Amount (IDR) | Frequency | Interval / Day |
| :--- | :--- | :--- | ---: | :--- | :--- |
| Listrik Kos Putra Fahrin | Listrik PLN | `fahrin` | 200000 | `every_n_days` | `interval_days: 20` |
| Listrik Kos Karmel | Listrik PLN | `karmel` | 200000 | `every_n_days` | `interval_days: 20` |
| Wi-Fi Kos Putra Fahrin | Wi-Fi | `fahrin` | 263000 | `monthly` | `day_of_month: 5` |
| Wi-Fi Kos Karmel | Wi-Fi | `karmel` | 274000 | `monthly` | `day_of_month: 5` |
| Uang Saku | Uang Saku | `null` | 1500000 | `monthly` | `day_of_month: 1` |
| Gym Membership | Gym | `null` | 250000 | `monthly` | `day_of_month: 1` |

---

## 3. SQLite Database Schema (`src/db/schema.ts`)

Implement the following tables in Drizzle (`sqliteTable`):

1. **`properties`**
   - `id` INTEGER PK AUTOINCREMENT
   - `slug` TEXT UNIQUE NOT NULL (`'fahrin' | 'karmel'`)
   - `name` TEXT NOT NULL
   - `address` TEXT

2. **`rooms`**
   - `id` INTEGER PK AUTOINCREMENT
   - `property_id` INTEGER NOT NULL FK -> `properties.id` (ON DELETE CASCADE)
   - `room_code` TEXT NOT NULL (UNIQUE with `property_id`)
   - `monthly_rate` INTEGER NOT NULL
   - `bundle_3m_rate` INTEGER (nullable)
   - `tenant_name` TEXT (nullable)
   - `tenant_phone` TEXT (nullable)
   - `billing_day` INTEGER (1–31, nullable)
   - `paid_until` TEXT (ISO `YYYY-MM-DD`, nullable)
   - `status` TEXT NOT NULL DEFAULT `'occupied'` (`'occupied' | 'vacant' | 'booked'`)

3. **`categories`**
   - `id` INTEGER PK AUTOINCREMENT
   - `name` TEXT NOT NULL
   - `type` TEXT NOT NULL (`'income' | 'expense'`)
   - `scope` TEXT NOT NULL (`'kos' | 'personal'`)
   - `monthly_budget` INTEGER NOT NULL DEFAULT 0
   - `icon` TEXT

4. **`transactions`**
   - `id` INTEGER PK AUTOINCREMENT
   - `category_id` INTEGER NOT NULL FK -> `categories.id`
   - `property_id` INTEGER (nullable) FK -> `properties.id` (NULL for personal, required for kos)
   - `type` TEXT NOT NULL (`'income' | 'expense'`)
   - `scope` TEXT NOT NULL (`'kos' | 'personal'`)
   - `amount` INTEGER NOT NULL (must be > 0)
   - `note` TEXT
   - `occurred_at` TEXT NOT NULL (ISO `YYYY-MM-DD` in WIB)
   - `created_at` TEXT NOT NULL

5. **`rent_payments`**
   - `id` INTEGER PK AUTOINCREMENT
   - `room_id` INTEGER NOT NULL FK -> `rooms.id` (ON DELETE CASCADE)
   - `transaction_id` INTEGER UNIQUE NOT NULL FK -> `transactions.id` (ON DELETE CASCADE)
   - `payment_kind` TEXT NOT NULL (`'monthly' | 'bundle_3m' | 'dp' | 'settlement'`)
   - `months_covered` INTEGER NOT NULL DEFAULT 1 (`1`, `3`, or `0` for DP)
   - `period_start` TEXT NOT NULL (`YYYY-MM-DD`)
   - `period_end` TEXT NOT NULL (`YYYY-MM-DD`)
   - `normalized_monthly` INTEGER NOT NULL (computed on write: `months_covered > 0 ? Math.round(amount / months_covered) : 0`)

6. **`recurring_rules`**
   - `id` INTEGER PK AUTOINCREMENT
   - `category_id` INTEGER NOT NULL FK -> `categories.id`
   - `property_id` INTEGER (nullable) FK -> `properties.id`
   - `title` TEXT NOT NULL
   - `amount` INTEGER NOT NULL
   - `frequency` TEXT NOT NULL (`'monthly' | 'every_n_days'`)
   - `interval_days` INTEGER (20 for Listrik, NULL for monthly)
   - `day_of_month` INTEGER (1–28 for monthly, NULL for `every_n_days`)
   - `next_due_date` TEXT NOT NULL (`YYYY-MM-DD`)
   - `is_active` INTEGER NOT NULL DEFAULT 1 (boolean 0/1)

---

## 4. Core Business Logic

### A. Atomic Rent Payment Logging
Logging rent MUST execute inside a single synchronous `db.transaction()` block:
1. Insert income row into `transactions` (`category = Sewa Kamar`, `scope = 'kos'`, `property_id = room.property_id`).
2. Insert row into `rent_payments` with `months_covered` (`1` for monthly, `3` for 3-month bundle, `0` for DP) and `normalized_monthly`.
3. Update `rooms.paid_until`:
   - For `monthly` or `bundle_3m`: extend from existing `paid_until` (if still in the future or recent) or `period_start` by `+1 month` or `+3 months`.
   - For `dp`: set `status = 'booked'` (do not advance full paid cycle until `settlement`).

### B. Dual Financial Views (Dashboard Toggle)
- **Cash View (Default):** Sums actual `transactions.amount` whose `occurred_at` falls in the selected `YYYY-MM`. Reflects exact real-world bank cash flow.
- **Normalized View:**
  - Replaces raw `Sewa Kamar` lump sums with `rent_payments.normalized_monthly` for every rent payment whose `[period_start, period_end)` overlaps the selected month (so a Rp 2.100.000 3-month Fahrin payment counts as Rp 700.000/month across all 3 months).
  - Normalizes 20-day Listrik expenses to Rp 300.000/month per property for fair month-over-month P&L comparison.

### C. Key Formulas (Per Selected Month)
- `Fahrin Net` = Fahrin Income − Fahrin Ops Expenses
- `Karmel Net` = Karmel Income − Karmel Ops Expenses
- `Total Kos Net Profit` = `Fahrin Net + Karmel Net`
- `Personal Spend` = SUM(transactions where `scope = 'personal'` AND `type = 'expense'`)
- `Final Net Surplus` = `Total Kos Net Profit − Personal Spend`

### D. 20-Day Listrik & Recurring Rollover
- Recurring rules do NOT auto-insert silently. When `next_due_date <= today + 2 days`, display an actionable card on the Dashboard.
- Clicking **Confirm Paid** (with optional amount/date edit) runs a transaction that:
  1. Inserts the expense into `transactions`.
  2. Advances `recurring_rules.next_due_date`:
     - If `every_n_days`: `actual_payment_date + interval_days` (so buying a PLN token late or early resets the 20-day timer accurately).
     - If `monthly`: same `day_of_month` in the following month.

---

## 5. Pages & Mobile-First UX

Use a fixed bottom navigation bar on mobile (`Dashboard`, `Kos`, `Ledger`, `Settings`) plus a floating **`+` Quick-Add FAB** accessible from any screen.

1. **`/login`**: Clean single-owner login form (email/username + password). Protect all other routes via Next.js `middleware.ts`.
2. **`/` (Dashboard)**:
   - Month selector (`< Dec 2026 >`) + `Cash` / `Normalized` pill toggle.
   - **KPI Cards:** Total Kos Net Profit, Kos Putra Fahrin Net, Kos Karmel Net, Personal Spend, Final Surplus.
   - **Action Needed Section:** Overdue/due-soon rooms (`paid_until` within 5 days) + due recurring bills (Listrik/Wi-Fi/Gym/Uang Saku) with 1-tap `Log` buttons.
   - **Personal Budget Progress Bars:** Live progress bars for **Bensin (Rp 1.000.000)** and **GoFood (Rp 500.000)** showing spent, remaining total, and remaining daily allowance for the rest of the month (amber >= 80%, red >= 100%).
   - **Per-Property Chart:** Recharts stacked/grouped bar chart comparing Fahrin vs. Karmel income and expenses over the last 6 months.
3. **`/kos` (Rooms & Tenants)**:
   - Property tabs: `Kos Putra Fahrin (5)` | `Kos Karmel (7)`.
   - Room cards showing: `room_code`, `tenant_name` (or Vacant badge), rate, `paid_until` status pill (Green = active, Amber = due in <=5 days, Red = overdue).
   - Actions per card: `Pay 1 Month`, `Pay 3 Months` (rendered ONLY when `bundle_3m_rate` is not null), `Log DP / Partial`, and `Edit Tenant`.
4. **`/transactions` (Daily Ledger)**:
   - Filters: Month, Scope (`All`, `Fahrin`, `Karmel`, `Personal`), Type (`All`, `Income`, `Expense`), Category, search note.
   - Edit/Delete transaction (deleting a rent transaction warns and rolls back/recalculates the linked `rent_payments` record).
   - `Export CSV` button (`GET /api/export?month=YYYY-MM`).
5. **`/settings`**:
   - Manage room rates, recurring bill due dates/amounts, and personal monthly budget caps.
   - `Download SQLite Backup` button (`GET /api/backup` using SQLite online backup API to download a safe `.db` snapshot).
6. **Global Quick-Add Drawer (5-Second Flow)**:
   - Bottom sheet modal triggered by `+` FAB.
   - Toggle `Expense` (default) / `Income`.
   - Large numeric input + quick-add chips (`+25k`, `+50k`, `+100k`, `+200k`).
   - 1-tap Category grid (auto-selects `scope`).
   - If a `kos` category is selected, show 2-pill property picker: `[Kos Putra Fahrin]` `[Kos Karmel]`.
   - Date (defaults to today WIB) + optional note.

---

## 6. Project Structure

```text
kos-tracker/
├── README.md
├── Dockerfile
├── docker-compose.yml
├── drizzle.config.ts
├── next.config.ts               # output: "standalone", serverExternalPackages: ["better-sqlite3"]
├── .env.example
├── data/                        # Gitignored persistent SQLite volume
├── src/
│   ├── middleware.ts            # Session cookie guard
│   ├── db/
│   │   ├── index.ts             # better-sqlite3 init (WAL + FK) + Drizzle export
│   │   ├── schema.ts            # Drizzle SQLite tables
│   │   ├── migrate.ts           # Runs Drizzle migrations on container startup
│   │   └── seed.ts              # Idempotent seed for Fahrin, Karmel, categories, rules
│   ├── lib/
│   │   ├── auth.ts              # bcryptjs + jose JWT helpers
│   │   ├── format.ts            # IDR currency & Asia/Jakarta date helpers
│   │   └── finance.ts           # Cash vs Normalized P&L & budget burn calculations
│   ├── app/
│   │   ├── manifest.ts
│   │   ├── layout.tsx
│   │   ├── login/page.tsx
│   │   ├── page.tsx
│   │   ├── kos/page.tsx
│   │   ├── transactions/page.tsx
│   │   ├── settings/page.tsx
│   │   └── api/
│   │       ├── export/route.ts  # CSV export
│   │       └── backup/route.ts  # Safe SQLite snapshot download
│   └── components/
│       ├── bottom-nav.tsx
│       ├── quick-add-drawer.tsx
│       ├── room-payment-modal.tsx
│       ├── due-actions-banner.tsx
│       └── budget-progress-card.tsx
└── scripts/
    └── hash-password.mjs        # CLI helper to generate OWNER_PASSWORD_HASH
```

---

## 7. Environment Variables (`.env.example`)

```env
DATABASE_PATH=/app/data/kos.db
OWNER_EMAIL=admin@yourdomain.com
OWNER_PASSWORD_HASH=$2b$12$... # Generate via: node scripts/hash-password.mjs "your-password"
SESSION_SECRET=replace-with-64-char-random-hex
TZ=Asia/Jakarta
```

---

## 8. Docker Deployment

### `docker-compose.yml`
```yaml
services:
  app:
    build: .
    container_name: kos-tracker
    restart: unless-stopped
    ports:
      - "127.0.0.1:3080:3000"
    env_file:
      - .env
    volumes:
      - ./data:/app/data
```

### Dockerfile Requirements
- Multi-stage Node 22 build (`deps` -> `builder` -> `runner`).
- Install build tools (`python3 make g++`) in `deps` stage so `better-sqlite3` compiles cleanly for the target architecture.
- Set `serverExternalPackages: ['better-sqlite3']` in `next.config.ts`.
- Run database migrations and idempotent seeding automatically via an entrypoint script before starting `node server.js`.

### Host Automated Backup (Cron)
```bash
# Daily 02:00 WIB safe online SQLite backup (keeps last 30 days)
0 2 * * * docker exec kos-tracker node -e "const DB=require('better-sqlite3'); new DB('/app/data/kos.db').backup('/app/data/backup-' + new Date().toISOString().slice(0,10) + '.db')"
```

---

## 9. Agent Implementation Checklist (Definition of Done)

Work through these milestones in order and verify each before moving on:

1. **Bootstrap & Config:** Scaffold Next.js 15 + Tailwind + shadcn/ui + Drizzle + `better-sqlite3`. Configure `next.config.ts` with `output: "standalone"` and `serverExternalPackages: ["better-sqlite3"]`.
2. **Database Layer:** Implement `src/db/schema.ts`, `src/db/index.ts` (with WAL mode & foreign keys enabled), Drizzle migrations, and idempotent `src/db/seed.ts`. Verify running `seed.ts` twice creates exactly 2 properties, 12 rooms, 9 categories, and 6 recurring rules.
3. **Auth:** Implement `scripts/hash-password.mjs`, `/login`, `src/lib/auth.ts`, and `src/middleware.ts` protecting all routes except `/login` and `/manifest.webmanifest`.
4. **Quick-Add & Ledger:** Build `quick-add-drawer.tsx`, Server Actions with `zod` validation, `/transactions` with filters, and `/api/export` CSV download.
5. **Kos Rooms Module:** Build `/kos` with Fahrin (5 rooms) & Karmel (7 rooms) tabs, atomic `logRentPayment` Server Action supporting 1-month, 3-month Rp 2.1M bundle, and DP payments, plus tenant editing.
6. **Dashboard & Analytics:** Implement `src/lib/finance.ts` (both Cash View and Normalized View), due bills / due rooms banner with 1-tap confirmation, Bensin/GoFood budget burn bars, and 6-month Recharts property comparison.
7. **Settings, Backup & PWA:** Build `/settings`, `/api/backup`, `src/app/manifest.ts`, and verify mobile viewport layout at `375px` width.
8. **Docker Verification:** Write multi-stage `Dockerfile`, `entrypoint.sh` (migrate + seed + start), and `docker-compose.yml`. Verify `npm run build` and `docker compose up --build` succeed with zero TypeScript or runtime errors.