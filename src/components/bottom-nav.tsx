"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Building2,
  LayoutDashboard,
  Plus,
  ReceiptText,
  SlidersHorizontal,
} from "lucide-react";
import { useQuickAdd } from "@/components/quick-add-context";
import { cn } from "@/lib/utils";

interface NavItem {
  href: string;
  label: string;
  icon: typeof LayoutDashboard;
  showOverdueDot?: boolean;
}

const NAV_ITEMS: readonly NavItem[] = [
  { href: "/", label: "Dashboard", icon: LayoutDashboard },
  { href: "/kos", label: "Kos", icon: Building2, showOverdueDot: true },
  { href: "/transactions", label: "Ledger", icon: ReceiptText },
  { href: "/settings", label: "Settings", icon: SlidersHorizontal },
];

export function AppNavigation({
  overdueRoomCount,
}: {
  overdueRoomCount: number;
}) {
  const pathname = usePathname();
  const { openQuickAdd } = useQuickAdd();
  const showFab = pathname !== "/settings" && pathname !== "/login";

  return (
    <>
      {/* Desktop Left Sidebar */}
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-60 flex-col border-r border-border bg-surface px-4 py-6 md:flex">
        <div className="mb-8 flex items-center gap-2.5 px-2">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-500/15 text-income">
            <Building2 className="h-5 w-5" />
          </div>
          <div>
            <p className="text-sm font-bold leading-tight text-foreground">
              Kos Tracker
            </p>
            <p className="text-[11px] text-muted-foreground">
              Fahrin · Karmel · Personal
            </p>
          </div>
        </div>

        <nav className="flex-1 space-y-1">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active =
              item.href === "/"
                ? pathname === "/"
                : pathname.startsWith(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                className={cn(
                  "flex min-h-[44px] items-center justify-between rounded-xl px-3 text-sm font-medium transition-colors",
                  active
                    ? "bg-elevated text-foreground"
                    : "text-muted-foreground hover:bg-elevated/60 hover:text-foreground"
                )}
              >
                <span className="flex items-center gap-3">
                  <Icon className="h-4 w-4" />
                  {item.label}
                </span>
                {item.showOverdueDot && overdueRoomCount > 0 ? (
                  <span className="flex h-5 min-w-[20px] items-center justify-center rounded-full bg-red-500/20 px-1.5 text-[11px] font-semibold text-expense tabular-nums">
                    {overdueRoomCount}
                  </span>
                ) : null}
              </Link>
            );
          })}
        </nav>

        <button
          type="button"
          onClick={() => openQuickAdd()}
          className="mt-4 flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-emerald-500 text-sm font-semibold text-zinc-950 transition-transform hover:bg-emerald-400 active:scale-[0.98]"
        >
          <Plus className="h-4 w-4 stroke-[2.5]" />
          Quick Add
          <kbd className="ml-1 rounded bg-zinc-950/15 px-1.5 py-0.5 text-[10px] font-semibold">
            N
          </kbd>
        </button>
      </aside>

      {/* Mobile Bottom Navigation */}
      <nav
        aria-label="Primary navigation"
        className="fixed inset-x-0 bottom-0 z-30 border-t border-border bg-background/90 pb-[env(safe-area-inset-bottom)] backdrop-blur-md md:hidden"
      >
        <div className="grid h-16 grid-cols-4">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active =
              item.href === "/"
                ? pathname === "/"
                : pathname.startsWith(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                className={cn(
                  "relative flex flex-col items-center justify-center gap-1 text-[11px] font-medium transition-colors active:scale-95",
                  active
                    ? "text-foreground"
                    : "text-muted-foreground hover:text-foreground"
                )}
              >
                <span className="relative">
                  <Icon
                    className={cn("h-5 w-5", active && "text-income")}
                    aria-hidden="true"
                  />
                  {item.showOverdueDot && overdueRoomCount > 0 ? (
                    <span
                      className="absolute -top-0.5 -right-1 h-2 w-2 rounded-full bg-red-500 ring-2 ring-background"
                      aria-label={`${overdueRoomCount} overdue rooms`}
                    />
                  ) : null}
                </span>
                <span>{item.label}</span>
              </Link>
            );
          })}
        </div>
      </nav>

      {/* Floating Action Button (+ Quick-Add) — Mobile only (desktop uses sidebar button + 'N' shortcut) */}
      {showFab ? (
        <button
          type="button"
          onClick={() => openQuickAdd()}
          aria-label="Quick Add transaction"
          className="fixed right-4 bottom-20 z-40 flex h-14 w-14 items-center justify-center rounded-full bg-emerald-500 text-zinc-950 shadow-lg shadow-emerald-950/30 transition-transform hover:bg-emerald-400 active:scale-95 md:hidden"
        >
          <Plus className="h-6 w-6 stroke-[2.5]" />
        </button>
      ) : null}
    </>
  );
}
