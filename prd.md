# Product Requirements Document (PRD): Kos & Personal Cash Flow Tracker

- **Document Version:** 1.0
- **Owner:** Single Owner / Landlord (2 Properties, 12 Rooms)
- **Target Platform:** Self-hosted Mobile-First Web App (PWA) on a Home Server via Docker + SQLite
- **Currency & Locale:** Indonesian Rupiah (`IDR`, whole integers) | Timezone: `Asia/Jakarta` (WIB, UTC+7)

---

## 1. Problem Statement & Goals

### Problem
Generic personal expense trackers fail to handle small-scale boarding house (Kos) management alongside personal spending:
1. **Mixed Cash Flow:** Kos rental income, property utilities, and personal daily expenses (fuel, food delivery, gym) get lumped together, hiding the true net profitability of each Kos.
2. **Irregular Billing Cycles:** Prepaid electricity (Token PLN) recurs every **20 days** (not monthly), and 3-month upfront rent bundles (**Rp 2.100.000**) distort monthly income charts if viewed strictly as single-month cash spikes.
3. **Partial & Staggered Tenant Payments:** Tenants pay on staggered dates, switch between 1-month and 3-month renewals, or book rooms with a down payment (DP) followed by a later settlement.

### Product Goals
- **5-Second Daily Logging:** Record daily personal expenses (Bensin, GoFood) or ad-hoc Kos maintenance from a phone in 3–4 taps.
- **Per-Property P&L Clarity:** Track **Kos Putra Fahrin** and **Kos Karmel** separately, plus combined Net Operating Profit and final Personal Surplus.
- **Zero Missed Renewals or Bills:** Surface upcoming/overdue room rents, 20-day Listrik top-ups, and monthly Wi-Fi bills proactively on the dashboard.
- **Full Data Ownership:** Run as a single self-hosted Docker container backed by a single SQLite database file with 1-click backup and CSV export.

### Non-Goals (Out of Scope for v1.0)
- Multi-user accounts, tenant login portals, or public self-registration.
- Automated payment gateway integration (Midtrans/QRIS) or automatic bank scraping.
- Double-entry accounting (journals, balance sheets, depreciation) or Indonesian tax filing reports.

---

## 2. Financial Baseline & Managed Entities

### 2.1 Properties & Room Inventory (12 Rooms Total)

#### Property A: Kos Putra Fahrin (`fahrin` — 5 Rooms)
| Rooms | Standard Monthly Rate | 3-Month Upfront Bundle | Effective Monthly (Bundle) |
| :--- | ---: | ---: | ---: |
| `F-01`, `F-02`, `F-03`, `F-04` | Rp 800.000 | Rp 2.100.000 | Rp 700.000 |
| `F-05` | Rp 700.000 | Not applicable | Rp 700.000 |

- **Monthly Revenue Range:** Rp 3.500.000 (all 4 eligible rooms on 3-month bundle) to Rp 3.900.000 (all monthly).
- **Recurring Operating Costs:**
  - Listrik PLN: Rp 200.000 every 20 days (~Rp 300.000/month normalized)
  - Wi-Fi: Rp 263.000/month

#### Property B: Kos Karmel (`karmel` — 7 Rooms)
| Rooms | Standard Monthly Rate | 3-Month Upfront Bundle |
| :--- | ---: | ---: |
| `K-01` – `K-06` | Rp 550.000 | Not applicable |
| `K-07` | Rp 700.000 | Not applicable |

- **Monthly Revenue:** Rp 4.000.000
- **Recurring Operating Costs:**
  - Listrik PLN: Rp 200.000 every 20 days (~Rp 300.000/month normalized)
  - Wi-Fi: Rp 274.000/month

### 2.2 Personal Budget Allocations (`personal`)
| Category | Type | Monthly Target / Cap (IDR) | Logging Pattern |
| :--- | :--- | ---: | :--- |
| Uang Saku | Fixed recurring | Rp 1.500.000 | Monthly 1-tap confirm |
| Bensin | Variable budget cap | Rp 1.000.000 | Daily Quick-Add |
| GoFood | Variable budget cap | Rp 500.000 | Daily Quick-Add |
| Gym | Fixed recurring | Rp 250.000 | Monthly 1-tap confirm |
| Lain-lain | Variable (uncapped) | Rp 0 | Ad-hoc Quick-Add |

### 2.3 Baseline Net Cash Flow Benchmark
- **Combined Kos Revenue:** Rp 7.500.000 – Rp 7.900.000 / month
- **Combined Kos Ops (Normalized):** Rp 1.137.000 / month
- **Combined Kos Net Operating Profit:** Rp 6.363.000 – Rp 6.763.000 / month
- **Total Personal Allocations:** Rp 3.250.000 / month
- **Projected Net Monthly Surplus:** **Rp 3.113.000 – Rp 3.513.000 / month**

---

## 3. Functional Requirements

### FR-1: Single-Owner Authentication
- **FR-1.1:** All pages and API endpoints (except `/login` and `/manifest.webmanifest`) must require an authenticated `HttpOnly`, `SameSite=Lax`, `Secure` (in production) session cookie.
- **FR-1.2:** Owner credentials are configured via environment variables (`OWNER_EMAIL`, `OWNER_PASSWORD_HASH`); no signup UI or endpoint may exist.
- **FR-1.3:** Sessions remain valid for 30 days so the owner is not forced to re-login daily on mobile PWA launches.

### FR-2: Daily Expense & Income Logging (Quick-Add)
- **FR-2.1:** A floating `+` button must be accessible from every authenticated screen, opening a bottom-sheet drawer on mobile (modal on desktop).
- **FR-2.2:** Required fields: `Type` (Expense default / Income), `Amount` (positive integer IDR), `Category`, `Date` (defaults to today WIB). Optional: `Note`.
- **FR-2.3:** Selecting a category automatically sets `scope` (`kos` vs `personal`). If `scope = kos`, a 2-option property selector (`Kos Putra Fahrin` / `Kos Karmel`) must appear and be required.
- **FR-2.4:** Provide 1-tap additive amount chips (`+25rb`, `+50rb`, `+100rb`, `+200rb`) to speed up daily Bensin and GoFood entry.

### FR-3: Multi-Kos Room & Tenant Management (`/kos`)
- **FR-3.1:** Display rooms grouped by property tabs: `Kos Putra Fahrin (5)` and `Kos Karmel (7)`.
- **FR-3.2:** Each room tracks: `room_code`, `monthly_rate`, `bundle_3m_rate` (nullable), `tenant_name`, `tenant_phone`, `billing_day`, `paid_until`, and `status` (`occupied`, `vacant`, `booked`).
- **FR-3.3:** Visual status indicator per room:
  - **Green (Paid):** `paid_until` is more than 5 days in the future.
  - **Amber (Due Soon):** `paid_until` is within 0–5 days from today.
  - **Red (Overdue):** `paid_until` is in the past and `status = occupied`.
  - **Gray (Vacant) / Blue (Booked - DP Paid):** based on `status`.
- **FR-3.4:** Supported rent payment actions per room:
  1. **Pay 1 Month:** Pre-fills `monthly_rate`, sets `months_covered = 1`, extends `paid_until` by 1 calendar month.
  2. **Pay 3 Months (Bundle):** Visible ONLY on rooms where `bundle_3m_rate` is defined (Fahrin `F-01`–`F-04`). Pre-fills Rp 2.100.000, sets `months_covered = 3`, extends `paid_until` by 3 calendar months.
  3. **Log DP (Down Payment):** Records cash income into the ledger, sets room status to `booked` (or records partial credit), and does NOT advance `paid_until` until settled.
  4. **Log Settlement (Pelunasan):** Records the remaining balance (e.g., Rp 350.000 after a Rp 200.000 DP on a Rp 550.000 room), marks the room `occupied`, and sets/extends `paid_until` by the covered period.
- **FR-3.5:** Rent payments must execute atomically—creating the ledger `transaction`, creating the `rent_payment` coverage record, and updating `rooms.paid_until` in a single database transaction.
- **FR-3.6:** Updating or clearing a tenant when someone moves out must never alter or delete historical transactions.

### FR-4: Recurring Bills & 20-Day Electricity Tracker
- **FR-4.1:** Support two recurrence models:
  - `monthly` anchored to a `day_of_month` (Wi-Fi Fahrin, Wi-Fi Karmel, Uang Saku, Gym).
  - `every_n_days` anchored to `interval_days = 20` (Listrik Fahrin, Listrik Karmel).
- **FR-4.2:** Recurring bills must NOT auto-log silently. When `next_due_date <= today + 2 days`, display an actionable card on the Dashboard with a 1-tap **Confirm Paid** button (allowing the user to tweak the date or amount before saving).
- **FR-4.3:** Confirming an `every_n_days` bill advances `next_due_date` to `actual_payment_date + interval_days` (resetting the 20-day countdown from the actual token purchase date). Confirming a `monthly` bill advances to the same `day_of_month` next month.

### FR-5: Dashboard & Dual Financial Views (`/`)
- **FR-5.1:** Month switcher (`< MMM YYYY >`) controlling all KPIs, budget bars, and summaries.
- **FR-5.2:** **Cash View vs. Normalized View toggle:**
  - **Cash View (Default):** Sums raw `transactions.amount` with `occurred_at` inside the selected month. Shows exact cash flow hitting the owner's bank/wallet.
  - **Normalized View:** Replaces lump-sum rent entries with `normalized_monthly` (`amount / months_covered`) for every rent payment whose coverage period overlaps the selected month, and normalizes 20-day Listrik costs to Rp 300.000/month per property. Enables apples-to-apples monthly P&L comparison.
- **FR-5.3:** KPI summary metrics for the selected month:
  - Kos Putra Fahrin Net (`Fahrin Income - Fahrin Ops`)
  - Kos Karmel Net (`Karmel Income - Karmel Ops`)
  - Total Kos Net Operating Profit
  - Total Personal Spend
  - Final Net Surplus (`Total Kos Net Operating Profit - Total Personal Spend`)
- **FR-5.4:** **Budget Burn Cards** for every personal category with `monthly_budget > 0` (highlighting Bensin Rp 1.000.000 and GoFood Rp 500.000):
  - Show spent amount, cap, remaining amount, percentage bar (green < 80%, amber 80–99%, red >= 100%), and **remaining daily allowance** (`remaining / days_left_in_month`).
- **FR-5.5:** **Action Needed Queue** showing overdue/due-soon rooms (within 5 days) and due recurring bills (within 2 days) with inline 1-tap logging.
- **FR-5.6:** **6-Month Comparison Chart** comparing Kos Putra Fahrin vs. Kos Karmel net profit and personal spending over the trailing 6 months.

### FR-6: Ledger, Export & Backup (`/transactions`, `/settings`)
- **FR-6.1:** Searchable, filterable transaction history by Month, Scope (`All`, `Kos Putra Fahrin`, `Kos Karmel`, `Personal`), Type (`Income`, `Expense`), and Category.
- **FR-6.2:** Edit or delete any transaction. Deleting a transaction linked to a `rent_payment` must show a confirmation warning and roll back the associated `rent_payment` record cleanly.
- **FR-6.3:** One-click **CSV Export** for the selected month (or all time) with UTF-8 encoding compatible with Excel/Google Sheets.
- **FR-6.4:** One-click **Download SQLite Backup** in `/settings` using SQLite's safe online backup API (never copying a live WAL file directly).
- **FR-6.5:** Settings UI to update room rates, monthly budget caps, and recurring rule amounts/dates without editing code.

---

## 4. Critical Business Rules & Edge Cases

| Edge Case | Required Behavior |
| :--- | :--- |
| **Month-end rollover** (e.g., Jan 31 + 1 month) | Clamp to the last valid day of the target month (`2026-02-28`, never `2026-03-03`). Preserve the room's `billing_day` for subsequent months when possible. |
| **Early or late rent renewal** | If an occupied tenant pays 3 days early or 5 days late, default `period_start` to their previous `paid_until` date so billing dates do not silently drift (editable in the modal if the landlord chooses to reset the cycle). |
| **DP followed by Settlement** | Example: Room `K-01` (Rp 550k) receives Rp 200k DP on the 25th, then Rp 350k settlement on the 1st. Both appear on their real cash dates in Cash View. Normalized View attributes the full Rp 550k to the active rental month without double-counting. |
| **Two Listrik tokens in one calendar month** | Because 20-day cycles hit twice in roughly every second month, Cash View records both Rp 200k outflows (Rp 400k total for that property), while Normalized View smooths it to Rp 300k/month. |
| **Zero-float currency math** | All amounts are stored as 64-bit `INTEGER`s in SQLite. Never use `REAL`/`FLOAT`. Rounding for `normalized_monthly` uses `Math.round(amount / months_covered)`. |
| **Empty/Fresh Database** | First container boot automatically runs schema migrations and idempotently seeds both properties, all 12 rooms, 9 categories, and 6 recurring rules. |

---

## 5. Non-Functional Requirements

- **Performance:** Dashboard server render under 150 ms on low-power home server hardware (SQLite WAL mode, indexed queries on `occurred_at`, `property_id`, and `paid_until`).
- **Mobile Usability:** Designed primarily for `375px–430px` phone viewports (thumb-friendly bottom navigation bar, large tap targets >= 44px, `inputMode="numeric"` on amount inputs). Must still scale cleanly on desktop browsers.
- **PWA Compliance:** Valid Web App Manifest (`standalone` display, app icons, theme color) served over HTTPS via the owner's domain so Android Chrome and iOS Safari support "Add to Home Screen".
- **Reliability & Persistence:** SQLite database stored on a mounted Docker volume (`/app/data/kos.db`) with `PRAGMA journal_mode = WAL;` and `PRAGMA foreign_keys = ON;`. Container restarts or image rebuilds must preserve 100% of data.
- **Security:** Container binds strictly to `127.0.0.1` (reverse proxy/tunnel handles TLS). All inputs validated server-side with `zod`; all queries parameterized via Drizzle ORM.

---

## 6. Release Roadmap

### Phase 1 — MVP (Build First)
- Single-owner auth + Docker/SQLite persistent setup + idempotent seed for Fahrin & Karmel.
- Global 5-second Quick-Add drawer (Expense/Income, scope auto-fill, property picker).
- `/kos` room dashboard with 1-Month, 3-Month Bundle (Rp 2.1M), DP, and Settlement flows.
- `/` Dashboard with Cash vs. Normalized toggle, per-property Net Profit, Due Bills/Rooms action queue, and Bensin/GoFood budget burn bars.
- `/transactions` filterable ledger + CSV export + `/settings` with safe SQLite `.db` backup download.

### Phase 2 — Fast Follow (Post-MVP)
- **Automated Telegram/WhatsApp Notifications:** Daily 09:00 WIB cron inside the container alerting on rooms due within 3 days and 20-day Listrik renewals.
- **WhatsApp Rent Receipt & Reminder Generator:** 1-tap button on each room card that opens `wa.me/<tenant_phone>` with a pre-filled Indonesian payment receipt or polite due-date reminder.
- **Deposit / Security Deposit Ledger:** Track refundable tenant deposits separately from operating income.

---

## 7. Acceptance Criteria (Sign-Off Checklist)

The implementation is ready for production use when all criteria pass:
1. Logging a Rp 25.000 GoFood expense via the `+` button takes <= 4 taps, updates the GoFood budget bar immediately, and appears in Cash & Normalized views under Personal Spend.
2. Logging a 3-Month Bundle (Rp 2.100.000) on Fahrin `F-01` adds Rp 2.100.000 to Cash View for the current month, adds Rp 700.000/month across 3 months in Normalized View, and advances `F-01.paid_until` by 3 months.
3. Logging a Rp 200.000 Listrik payment for Kos Karmel inserts a Karmel expense and updates Karmel's next Listrik due date to exactly `payment_date + 20 days` without affecting Kos Putra Fahrin's timer.
4. Logging a Rp 200.000 DP followed by a Rp 350.000 settlement on a Rp 550.000 Karmel room reflects both cash dates accurately and sets the room to `occupied` with a valid `paid_until`.
5. Running `docker compose down && docker compose up -d` retains all entered transactions and room statuses.
6. Exporting CSV and downloading a SQLite backup both succeed cleanly from a mobile browser.