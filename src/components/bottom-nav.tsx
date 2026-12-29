"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Building2,
  LayoutDashboard,
  ReceiptText,
  SlidersHorizontal,
} from "lucide-react";
import { useQuickAdd } from "@/components/quick-add-context";
import { PixelCoin } from "@/components/retro-sidebar";
import { cn } from "@/lib/utils";

interface NavItem {
  href: string;
  label: string;
  icon: typeof LayoutDashboard;
  showOverdueDot?: boolean;
}

const NAV_ITEMS: readonly NavItem[] = [
  { href: "/", label: "Dash", icon: LayoutDashboard },
  { href: "/kos", label: "Kos", icon: Building2, showOverdueDot: true },
  { href: "/transactions", label: "Ledger", icon: ReceiptText },
  { href: "/settings", label: "Settings", icon: SlidersHorizontal },
];

export function MobileChrome({
  overdueRoomCount,
  monthLabel,
  surplusLabel,
}: {
  overdueRoomCount: number;
  monthLabel: string;
  surplusLabel: string;
}) {
  const pathname = usePathname();
  const { openQuickAdd } = useQuickAdd();

  return (
    <>
      {/* Compact retro top bar (mobile only) */}
      <div className="topbar-shell sticky top-0 z-30 flex h-12 items-center justify-between gap-2 border-b-4 border-pink bg-grape px-3 md:hidden">
        <Link
          href="/"
          className="logo-kosweb text-[15px] [-webkit-text-stroke:3px_var(--cyan)]"
        >
          KOSWEB
        </Link>
        <div className="flex min-w-0 items-center gap-1.5 text-paper">
          <PixelCoin className="h-4 w-4" />
          <p className="truncate font-label text-[11px] font-bold tabular-nums">
            {monthLabel} {surplusLabel}
          </p>
        </div>
      </div>

      {/* Bottom navigation (mobile only) */}
      <nav
        aria-label="Primary navigation"
        className="bottom-shell fixed inset-x-0 bottom-0 z-30 border-t-4 border-pink bg-grape pb-[env(safe-area-inset-bottom)] md:hidden"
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
                aria-current={active ? "page" : undefined}
                className={cn(
                  "relative flex flex-col items-center justify-center gap-1 font-label text-[11px] font-bold",
                  active ? "bg-plum text-sun" : "text-paper"
                )}
              >
                <span className="relative">
                  <Icon className="h-5 w-5" aria-hidden="true" />
                  {item.showOverdueDot && overdueRoomCount > 0 ? (
                    <span
                      className="absolute -top-1 -right-1.5 h-2.5 w-2.5 border-2 border-grape bg-pink"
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

      {/* Chunky pixel + FAB */}
      <button
        type="button"
        onClick={() => openQuickAdd()}
        aria-label="Quick Add transaction"
        className="px-btn px-btn-mint fixed right-4 bottom-20 z-40 h-14 w-14 !p-0 font-display text-2xl md:right-6 md:bottom-6"
      >
        +
      </button>
    </>
  );
}
