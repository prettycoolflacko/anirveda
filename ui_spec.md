# UI_SPEC.md — Mobile-First Design & Interaction Specification

Companion to `PRD.md`, `README.md`, and `AGENTS.md`. Designed mobile-first for `375px–430px` phone viewports (PWA standalone mode), scaling cleanly to desktop via a centered app shell or side rail.

---

## 1. Visual Design System & Color Tokens

Use **Tailwind CSS + shadcn/ui** CSS variables in `src/app/globals.css`. Default to **Dark Mode** (optional Light Mode toggle in `/settings`)—high-contrast dark surfaces feel crisp for finance tracking and reduce eye strain during night logging.

### 1.1 Semantic Color Palette

| Token / Role | Light Mode | Dark Mode (Default) | Usage |
| :--- | :--- | :--- | :--- |
| `--bg-canvas` | `#F8FAFC` (`slate-50`) | `#09090B` (`zinc-950`) | Page background |
| `--bg-surface` | `#FFFFFF` (`white`) | `#18181B` (`zinc-900`) | Cards, sheets, bottom nav |
| `--bg-elevated` | `#F1F5F9` (`slate-100`) | `#27272A` (`zinc-800`) | Input fields, inactive pills, chip tracks |
| `--border-subtle` | `#E2E8F0` (`slate-200`) | `#27272A` (`zinc-800`) | 1px card borders & dividers |
| `--text-primary` | `#0F172A` (`slate-900`) | `#FAFAFA` (`zinc-50`) | Headings, KPI figures |
| `--text-muted` | `#64748B` (`slate-500`) | `#A1A1AA` (`zinc-400`) | Labels, secondary dates, captions |
| **Income / Paid / Surplus** | `#059669` (`emerald-600`) | `#34D399` (`emerald-400`) | Rent income, positive surplus, Paid room badge |
| **Expense / Overdue / >=100%** | `#DC2626` (`red-600`) | `#F87171` (`red-400`) | Outflows, overdue rent, over-budget bar |
| **Warning / Due Soon / 80–99%** | `#D97706` (`amber-600`) | `#FBBF24` (`amber-400`) | Due <=5 days, Listrik due <=2 days, budget warning |
| **Booked / DP** | `#2563EB` (`blue-600`) | `#60A5FA` (`blue-400`) | Room booked with DP awaiting settlement |
| **Kos Putra Fahrin Accent** | `#4F46E5` (`indigo-600`) | `#818CF8` (`indigo-400`) | Property badge, pill border, chart series 1 |
| **Kos Karmel Accent** | `#0D9488` (`teal-600`) | `#2DD4BF` (`teal-400`) | Property badge, pill border, chart series 2 |
| **Personal Scope Accent** | `#7C3AED` (`violet-600`) | `#A78BFA` (`violet-400`) | Personal budget indicators, ledger tag |

### 1.2 Typography & Numeric Alignment
- **UI Font:** `Inter` (`next/font/google`)
- **Numeric Rule (Mandatory):** Apply `tabular-nums` (`font-variant-numeric: tabular-nums`) to **every** Rupiah figure, date, percentage, and room code so vertical columns never jitter.
- **Scale:**
  - Hero KPI (`Net Surplus` / `Quick-Add Amount`): `text-3xl font-bold tracking-tight tabular-nums` (30px)
  - Card KPI (`Fahrin Net`, `Karmel Net`): `text-lg font-semibold tabular-nums` (18px)
  - Section Header: `text-xs font-semibold uppercase tracking-wider text-muted-foreground` (12px)
  - Body / Row Title: `text-sm font-medium` (14px)
  - Metadata / Date / Sub-label: `text-xs text-muted-foreground tabular-nums` (12px)
- **Compact IDR Formatting:** Use full IDR (`Rp 3.113.000`) on cards and forms; use compact Indonesian notation (`3,1 jt`, `550 rb`) ONLY inside cramped Recharts Y-axis ticks.

---

## 2. Global App Shell & Navigation

### 2.1 Viewport & Safe Area Geometry
- **Mobile (`< 768px`):** Full-width `px-4` container, top sticky header (`h-14`), scrollable `<main>` with `pb-28` (clears bottom nav + FAB + iOS home bar), fixed bottom navigation bar with `pb-[env(safe-area-inset-bottom)]`.
- **Desktop (`>= 768px`):** Left fixed sidebar (`w-60`) replacing the bottom nav, content area centered at `max-w-3xl mx-auto px-6 py-6`. FAB remains pinned at `bottom-6 right-6` (plus keyboard shortcut `n` to open Quick-Add).

### 2.2 Fixed Bottom Navigation Bar (Mobile)
Height `h-16` (`64px`) + safe area inset, `backdrop-blur-md bg-background/90 border-t`. Four equal columns (`grid-cols-4`):
1. **Dashboard** (`/`) — `LayoutDashboard` icon
2. **Kos** (`/kos`) — `Building2` icon (show small red dot indicator if any room is overdue)
3. **Ledger** (`/transactions`) — `ReceiptText` icon
4. **Settings** (`/settings`) — `SlidersHorizontal` icon

### 2.3 Floating Action Button (`+` Quick-Add FAB)
- **Position:** `fixed right-4 bottom-20 z-40` (sits `16px` above the bottom nav bar, reachable by right thumb without blocking nav tabs).
- **Size & Style:** `h-14 w-14 rounded-full shadow-lg` (`56px × 56px`), high-contrast primary fill (`bg-emerald-500 text-zinc-950 hover:bg-emerald-400 active:scale-95 transition-transform`), `Plus` icon (`h-6 w-6 stroke-[2.5]`).
- **Visibility:** Rendered on `/`, `/kos`, and `/transactions`; hidden on `/login` and `/settings`.

---

## 3. Screen 1: Dashboard (`/`)

Designed so the owner reads **Net Surplus**, **urgent actions**, and **Bensin/GoFood remaining caps** within 2 seconds without scrolling past boilerplate.

### 3.1 Top Sticky Bar (`h-14`)
- **Left:** Month Switcher — `<` button (`h-11 w-11`), current month label (`Des 2026`, `text-sm font-semibold`), `>` button (`h-11 w-11`).
- **Right:** Segmented Pill Toggle (`h-9 p-0.5 rounded-full bg-elevated`):
  - `Cash` (default) | `Norm` (Normalized View)
  - Tapping switches URL search param `?view=cash|normalized` so state survives refreshes and updates all KPIs + chart simultaneously.
  - When `Norm` is active, show a subtle `11px` info line beneath the Hero Card: *"3-month bundles & 20-day Listrik prorated monthly."*

### 3.2 Section Stack (Top to Bottom, `space-y-5`)

1. **Hero KPI Card — Final Net Surplus**
   - Full-width card (`rounded-2xl p-4 bg-surface border`).
   - Top row: label `"Net Surplus"` (left) + pill showing `Kos Net - Personal` (right).
   - Main figure: `Rp 3.113.000` (`text-3xl font-bold tabular-nums`; emerald if `>= 0`, red if `< 0`).
   - Bottom 2-column hairline divider (`grid-cols-2 pt-3 mt-3 border-t`):
     - Left: `"Kos Net Profit"` -> `+Rp 6.363.000` (emerald)
     - Right: `"Personal Spend"` -> `-Rp 3.250.000` (red/muted)

2. **Per-Property Mini Cards (`grid-cols-2 gap-3`)**
   - **Card A — Kos Putra Fahrin:** Top `3px` indigo accent bar (`border-t-2 border-indigo-400`).
     - Header: `"Putra Fahrin"` + occupancy badge `"5/5"`.
     - Net figure: `Rp 2.937.000` (`text-lg font-bold tabular-nums`).
     - Micro-breakdown (`text-[11px] text-muted-foreground`): `In 3,5jt · Ops 563rb`.
     - Whole card is tappable -> links to `/kos?property=fahrin`.
   - **Card B — Kos Karmel:** Top `3px` teal accent bar (`border-t-2 border-teal-400`).
     - Header: `"Kos Karmel"` + occupancy badge `"7/7"`.
     - Net figure: `Rp 3.426.000` (`text-lg font-bold tabular-nums`).
     - Micro-breakdown: `In 4,0jt · Ops 574rb`.
     - Whole card is tappable -> links to `/kos?property=karmel`.

3. **Action Needed Queue (Conditional — Renders ONLY when items exist)**
   - Section header: `"ACTION NEEDED (N)"` with amber/red badge.
   - Stacked compact rows (`rounded-xl border p-3 flex items-center justify-between gap-3`). Max 4 visible inline, with `"Show all (N)"` accordion if more exist.
   - **Row Variant A (Due/Overdue Room):**
     - Left: Property color dot + `"F-02 · Budi"` + sub-label `"Overdue 2 days · Rp 800.000"` (red) or `"Due in 3 days"` (amber).
     - Right: Tappable `"Pay"` button (`h-9 px-3 rounded-lg bg-emerald-500/15 text-emerald-400 font-medium`) -> opens the **Room Payment Modal** pre-targeted to `F-02`.
   - **Row Variant B (Due Recurring Bill — Listrik 20-day / Wi-Fi / Gym / Uang Saku):**
     - Left: Category icon (`Zap` / `Wifi` / `Dumbbell` / `Wallet`) + `"Listrik Kos Karmel"` + sub-label `"Due tomorrow · Rp 200.000"`.
     - Right: Tappable `"Log"` button (`h-9 px-3 rounded-lg bg-amber-500/15 text-amber-400 font-medium`) -> opens a compact **Confirm Bill Sheet** (pre-filled amount + today's WIB date, 1 tap to confirm and advance `next_due_date` by `+20 days` or `+1 month`).

4. **Personal Budget Burn Cards (`space-y-3`)**
   - Section header: `"PERSONAL BUDGETS"`.
   - Render a card for each personal category with `monthly_budget > 0`, sorted with daily variable caps first (**Bensin Rp 1.000.000**, **GoFood Rp 500.000**), followed by fixed items (**Uang Saku**, **Gym**) in a compact 2-column status row underneath.
   - **Variable Budget Card Anatomy (Bensin & GoFood):**
     - Row 1: Icon + Category Name (left) | `Rp 320.000 / Rp 500.000` (`text-xs tabular-nums`, right).
     - Row 2: Full-width progress bar (`h-2.5 rounded-full bg-elevated overflow-hidden`). Fill color: `< 80%` violet/emerald, `80–99%` amber, `>= 100%` red.
     - Row 3: Left `"Sisa Rp 180.000"` (or `"Over Rp 40.000"` in red) | Right `"~Rp 12.000/hari"` (`remaining / days_left_in_month`, shown only for current month).
     - Tapping the card opens Quick-Add pre-selected to that category (1 tap faster for logging Bensin/GoFood).

5. **6-Month Trend Chart Card**
   - Header: `"6-MONTH CASH FLOW"` (or `"6-MONTH NORMALIZED P&L"` when in Norm mode).
   - **Recharts `ResponsiveContainer` (`height={200}`):** Grouped/stacked bar chart comparing `Fahrin Net` (indigo), `Karmel Net` (teal), and a line/dot overlay for `Personal Spend` (violet).
   - Custom dark tooltip showing formatted IDR values on tap/hover. No cluttered legend above—use 3 compact inline legend dots under the title.

---

## 4. Screen 2: Kos Rooms & Tenants (`/kos`)

### 4.1 Property Tabs & Occupancy Summary Strip
- **Sticky Segmented Tabs (`grid-cols-2 h-11 p-1 rounded-xl bg-elevated`):**
  - `Kos Putra Fahrin (5)` — active pill highlighted with subtle indigo border/text
  - `Kos Karmel (7)` — active pill highlighted with subtle teal border/text
- **Summary Strip (directly below tabs, `grid-cols-3 gap-2 text-center`):**
  - `Occupied`: e.g. `4 / 5`
  - `Collected`: e.g. `Rp 3.100.000` (cash collected this month for selected property)
  - `Due / Overdue`: count badge (red if `> 0`, emerald `"All Clear"` if `0`)

### 4.2 Room Card Anatomy (`space-y-3`)
Each room renders as a crisp card (`rounded-2xl border bg-surface p-4 space-y-3`) with a `3px` left status stripe:

- **Header Row:**
  - Left: Room Code badge (`F-01`, `font-mono text-xs font-bold px-2 py-0.5 rounded bg-elevated`) + Tenant Name (`text-base font-semibold`, or italic muted `"Vacant"`).
  - Right: **Status Pill** (`text-[11px] font-semibold px-2.5 py-1 rounded-full`):
    - `Paid` — `bg-emerald-500/15 text-emerald-400`
    - `Due 3d` — `bg-amber-500/15 text-amber-400`
    - `Overdue 4d` — `bg-red-500/15 text-red-400`
    - `Booked (DP)` — `bg-blue-500/15 text-blue-400`
    - `Vacant` — `bg-zinc-500/15 text-zinc-400`
- **Metadata Row (`flex items-center justify-between text-xs text-muted-foreground`):**
  - Left: Rate summary — e.g. `Rp 800rb/bln · 3 bln: 2,1jt` (for `F-01`–`F-04`) or `Rp 550rb/bln` (for `K-01`–`K-06`).
  - Right: Coverage date — `Paid until 15 Jan 2027` (`tabular-nums`, tinted amber/red when due/overdue) or `No active tenant`.
- **Action Row (`flex items-center gap-2 pt-1`):**
  - Every button has `min-h-[44px]` touch height.
  - **Primary Action (flex-1):**
    - If `occupied`: `"Pay 1 Mo"` (`bg-emerald-500/15 text-emerald-400 hover:bg-emerald-500/25 font-medium rounded-xl`)
    - If `booked`: `"Log Settlement"` (`bg-blue-500/15 text-blue-400 font-medium rounded-xl`)
    - If `vacant`: `"Check In / DP"` (`bg-elevated text-primary font-medium rounded-xl`)
  - **Secondary Bundle Action (ONLY rendered when `room.bundle_3m_rate !== null` AND status is not `vacant`):**
    - `"3 Mo · 2,1jt"` (`flex-1 bg-indigo-500/15 text-indigo-300 font-medium rounded-xl`) -> opens Rent Payment Modal pre-set to `bundle_3m`.
  - **Overflow Menu Button (`h-11 w-11 shrink-0 rounded-xl bg-elevated` with `MoreVertical` icon):**
    - Opens popover/action sheet with: `Log DP / Partial`, `Edit Tenant & Rate`, `Payment History`, `Mark Vacant`.

### 4.3 Room Payment Modal (Bottom Sheet on Mobile)
Triggered by `Pay 1 Mo`, `3 Mo · 2,1jt`, `Log Settlement`, `Log DP`, or Dashboard Action Queue `Pay`.

- **Header:** `"Log Rent — F-01 (Budi)"` + close `X` button.
- **Payment Kind Selector (Segmented Pills):**
  - `1 Month` | `3 Months` (hidden if `bundle_3m_rate === null`) | `DP` | `Settlement`
  - Switching pills automatically recalculates Amount, `period_start`, and `period_end`.
- **Amount Input:** Pre-filled with `monthly_rate` or `bundle_3m_rate` (editable numeric input with live `Rp` thousand formatting).
- **Period Preview Box (`rounded-xl bg-elevated p-3 text-xs space-y-1`):**
  - Displays editable `Payment Date` (defaults to today WIB) and `Period Start` (defaults to existing `paid_until` for renewals, or today for new tenants).
  - Live computed line: **`New Paid Until: 15 Apr 2027 (3 months · Rp 700.000/mo norm)`** (uses `addMonthsClamped`).
  - For `DP`: displays `"Marks room as Booked — Paid Until will update upon settlement."`
- **Optional Note Input:** Single line (`placeholder="e.g. Transfer BCA"`).
- **Submit CTA (`w-full h-12 rounded-xl font-semibold bg-emerald-500 text-zinc-950`):**
  - Label echoes exact amount: `"Save Rp 2.100.000"`.
  - Disabled with spinner during submission; on success closes sheet, updates card & Dashboard immediately, and triggers toast (`"F-01 paid until 15 Apr 2027"`).

### 4.4 Edit Tenant Sheet
- Fields: `Tenant Name`, `WhatsApp / Phone`, `Billing Day (1–31)`, `Status` (`Occupied` / `Booked` / `Vacant`), `Paid Until` (manual override for initial onboarding of existing tenants).
- Includes helper copy: *"Changing tenant details never deletes past transactions."*

---

## 5. Screen 3: 5-Second Quick-Add Drawer (Global `+` FAB)

Optimized for **<= 4 taps** when buying gas (Bensin) or ordering GoFood.

### 5.1 Target Tap Flow (Example: Rp 50.000 Bensin)
1. Tap **`+` FAB** -> Drawer opens with `Expense` pre-selected and today's WIB date ready.
2. Tap **`+50rb`** chip (or type via numeric keypad).
3. Tap **`Bensin`** tile in the category grid.
4. Tap **`Save Rp 50.000`** -> Sheet closes, toast appears (`"Saved Rp 50.000 · Bensin"`), Dashboard budget bar updates immediately.

### 5.2 Drawer Geometry & Layout
- Implemented with `shadcn/ui` **Drawer (`vaul`)** on mobile (slides up to ~85% viewport max-height with top drag handle `w-10 h-1.5 rounded-full bg-zinc-700 mx-auto`) and **Dialog** (`max-w-md`) on desktop.
- **Top Row — Type Toggle (`grid-cols-2 h-11 p-1 rounded-xl bg-elevated`):**
  - `Expense` (default, active state tinted subtle red/surface) | `Income` (active state tinted subtle emerald/surface).
  - Switching type dynamically filters the category grid below (`expense` categories vs `income` categories).
- **Hero Amount Input:**
  - Centered large input (`text-4xl font-bold text-center tabular-nums bg-transparent border-none outline-none`) with muted `"Rp"` prefix.
  - `inputMode="numeric"`, `pattern="[0-9]*"`, auto-formats digits with dots (`50.000`) as the user types.
  - Clear (`×`) mini button appears on the right when `amount > 0`.
- **Quick-Add Chips Row (`grid-cols-4 gap-2`):**
  - `+25rb`, `+50rb`, `+100rb`, `+200rb` (`h-10 rounded-xl bg-elevated text-xs font-semibold tabular-nums active:scale-95`).
  - Tapping **adds** to the current amount (e.g., tapping `+25rb` twice = `Rp 50.000`).
- **Category Grid (`grid-cols-3 gap-2`):**
  - Expense mode shows the 8 expense categories as compact tiles (`min-h-[64px] rounded-xl border p-2 flex flex-col items-center justify-center gap-1`):
    - **Top row (most frequent daily):** `Bensin`, `GoFood`, `Lain-lain`
    - **Second row (Kos ops):** `Listrik PLN`, `Wi-Fi`, `Maintenance`
    - **Third row (personal fixed):** `Uang Saku`, `Gym`
  - Selected tile gets `border-emerald-400 bg-emerald-500/10 text-emerald-300` (or violet/indigo/teal accent).
- **Conditional Property Selector (Animated Reveal):**
  - Appears **ONLY** when the selected category has `scope === "kos"`.
  - Two large pills (`grid-cols-2 gap-2`, `h-11`):
    - `Kos Putra Fahrin` (indigo active state)
    - `Kos Karmel` (teal active state)
  - Required before Save button unlocks when `scope === "kos"`.
- **Compact Metadata Row (`grid-cols-[120px_1fr] gap-2`):**
  - Left: Date picker (`h-11 rounded-xl bg-elevated text-xs`, defaults to `getTodayWIB()`).
  - Right: Note input (`h-11 rounded-xl bg-elevated text-sm`, `placeholder="Note (optional)"`).
- **Sticky Bottom CTA (`pt-2 pb-[env(safe-area-inset-bottom)]`):**
  - Full-width `h-12 rounded-xl font-semibold`:
    - Disabled (`opacity-40`) until `amount > 0`, `category` selected, and (if Kos) `property` selected.
    - Active Expense label: `"Save Expense · Rp 50.000"`
    - Active Income label: `"Save Income · Rp 800.000"`

---

## 6. Supporting Screens Alignment

- **`/transactions` (Ledger):**
  - Horizontal scrollable filter chips at top: `All` | `Putra Fahrin` | `Karmel` | `Personal` + Month switcher + `Export CSV` icon button.
  - Transactions grouped by date header (`"Hari ini · 27 Des"`, `"Kemarin · 26 Des"`).
  - Each row (`min-h-[60px]`): Category icon circle -> Title + property badge (`Fahrin` indigo / `Karmel` teal / none for personal) + note snippet -> right-aligned signed amount (`+Rp 2.100.000` emerald / `-Rp 50.000` primary).
  - Tapping a row opens an Edit/Delete sheet; deleting a rent-linked transaction shows an explicit red warning banner explaining that `rooms.paid_until` will be recalculated.
- **`/settings`:**
  - Clean stacked settings cards: `Personal Monthly Budgets`, `Recurring Bills (Listrik / Wi-Fi / Fixed)`, `Room Rates`, `Data & Backup` (prominent `Download SQLite (.db)` button + `Export All CSV`), and `Sign Out`.
- **`/login`:**
  - Centered single card (`max-w-sm`), minimal app title + lock icon, `Email` + `Password` inputs (`h-12`), full-width `Sign In` button. Zero sign-up or forgot-password links.

---

## 7. Micro-Interactions, States & Feedback

- **Toasts (`sonner`):** Pinned `top-center` on mobile (so they never collide with the bottom nav or FAB), auto-dismiss after `3000ms`.
- **Empty States:**
  - Fresh month with no transactions: show subtle muted card `"No transactions in Dec 2026 yet — tap + to log."`
  - Action Needed queue empty: hide the entire section cleanly (do not waste above-the-fold space on a giant "Nothing due!" box).
- **Loading & Skeletons:** Provide lightweight `loading.tsx` skeleton cards matching the KPI grid and room card heights to prevent layout shift (`CLS = 0`).
- **Haptic / Press Feedback:** Apply `active:scale-[0.98] transition-transform` to primary buttons, chips, and room action buttons for native PWA feel.