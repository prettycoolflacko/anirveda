"use client";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { ArtSlot } from "@/components/art-slot";
import { useQuickAdd } from "@/components/quick-add-context";
import { RestoreWindowsLink } from "@/components/retro-window";
import { getTodayWIB } from "@/lib/format";
import { cn } from "@/lib/utils";

export interface SidebarData {
  fahrinRooms: number;
  karmelRooms: number;
  monthLabel: string;
  surplusLabel: string;
  listrikLabel: string;
  wifiLabel: string;
  uangSakuLabel: string;
  gymLabel: string;
  availableArt: readonly string[];
}

const NAV_LINKS = [
  { href: "/", label: "Dashboard" },
  { href: "/kos", label: "Kos Rooms" },
  { href: "/transactions", label: "Daily Ledger" },
  { href: "/settings", label: "Settings" },
] as const;

function SectionHeader({ children }: { children: React.ReactNode }) {
  return (
    <h2 className="mt-3.5 mb-1 px-2 text-center font-display text-[10px] leading-relaxed text-paper underline decoration-2 underline-offset-4">
      {children}
    </h2>
  );
}

const linkClass =
  "flex min-h-[30px] items-center justify-center px-2 py-1 text-center font-label text-[12px] font-bold text-paper hover:text-sun hover:underline hover:decoration-2 hover:underline-offset-4";

export function PixelCoin({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 8 8"
      className={cn("h-5 w-5 shrink-0", className)}
      shapeRendering="crispEdges"
      aria-hidden="true"
    >
      <rect x="2" y="0" width="4" height="1" fill="var(--sun)" />
      <rect x="1" y="1" width="6" height="1" fill="var(--sun)" />
      <rect x="0" y="2" width="8" height="4" fill="var(--sun)" />
      <rect x="1" y="6" width="6" height="1" fill="var(--sun)" />
      <rect x="2" y="7" width="4" height="1" fill="var(--sun)" />
      <rect x="3" y="2" width="2" height="4" fill="var(--grape)" />
      <rect x="1" y="2" width="1" height="1" fill="var(--paper)" />
    </svg>
  );
}

export function RetroSidebar({ data }: { data: SidebarData }) {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const { openQuickAdd } = useQuickAdd();

  const month = searchParams.get("month") ?? getTodayWIB().slice(0, 7);
  const view = searchParams.get("view") === "normalized" ? "normalized" : "cash";
  const nextView = view === "cash" ? "normalized" : "cash";
  const toggleHref = `/?month=${month}&view=${nextView}`;

  const hasArt = (file: string) => data.availableArt.includes(file);

  return (
    <aside className="sidebar-shell fixed inset-y-0 left-0 z-30 hidden w-[225px] flex-col overflow-y-auto border-r-4 border-pink bg-grape px-3 py-3.5 md:flex">
      <div className="flex flex-col items-center gap-2">
        <ArtSlot
          file="avatar.png"
          width={64}
          height={64}
          label="Avatar 64x64"
          exists={hasArt("avatar.png")}
        />
        <Link
          href="/"
          className="font-display text-[14px] text-paper underline decoration-2 underline-offset-4"
        >
          KOSWEB
        </Link>
      </div>

      <nav aria-label="Primary" className="mt-3.5 flex flex-col">
        {NAV_LINKS.map((link) => {
          const active =
            link.href === "/" ? pathname === "/" : pathname.startsWith(link.href);
          return (
            <Link
              key={link.href}
              href={link.href}
              aria-current={active ? "page" : undefined}
              className={cn(
                linkClass,
                "mb-0.5 text-[13px]",
                active && "bg-plum text-sun"
              )}
            >
              {link.label}
            </Link>
          );
        })}
      </nav>

      <SectionHeader>MY KOS</SectionHeader>
      <div className="flex flex-col">
        <Link href="/kos?property=fahrin" className={linkClass}>
          Putra Fahrin ({data.fahrinRooms})
        </Link>
        <Link href="/kos?property=karmel" className={linkClass}>
          Kos Karmel ({data.karmelRooms})
        </Link>
      </div>

      <SectionHeader>QUICK ACTIONS</SectionHeader>
      <div className="flex flex-col">
        <button
          type="button"
          onClick={() => openQuickAdd()}
          className={cn(linkClass, "w-full")}
        >
          + Quick Add
        </button>
        <Link href={toggleHref} className={linkClass}>
          Cash / Norm Toggle
        </Link>
        <a href={`/api/export?month=${month}`} className={linkClass}>
          Export CSV
        </a>
        <a href="/api/backup" className={linkClass}>
          SQLite Backup
        </a>
      </div>

      <SectionHeader>FIXED BILLS</SectionHeader>
      <div className="flex flex-col">
        <Link href="/#bill-listrik" className={linkClass}>
          {data.listrikLabel}
        </Link>
        <Link href="/#bill-wifi" className={linkClass}>
          {data.wifiLabel}
        </Link>
        <Link href="/#bill-uangsaku" className={linkClass}>
          {data.uangSakuLabel}
        </Link>
        <Link href="/#bill-gym" className={linkClass}>
          {data.gymLabel}
        </Link>
      </div>

      <div className="mt-3.5 flex flex-wrap justify-center gap-1.5">
        <ArtSlot
          file="blinkie-sqlite.png"
          width={88}
          height={31}
          label="SQLITE 88x31"
          exists={hasArt("blinkie-sqlite.png")}
        />
        <ArtSlot
          file="blinkie-self.png"
          width={88}
          height={31}
          label="SELF-HOSTED 88x31"
          exists={hasArt("blinkie-self.png")}
        />
        <ArtSlot
          file="blinkie-wib.png"
          width={88}
          height={31}
          label="WIB+7 88x31"
          exists={hasArt("blinkie-wib.png")}
        />
      </div>

      <RestoreWindowsLink className="mt-3 text-center text-paper" />

      <div className="mt-auto pt-3.5">
        <div className="flex items-start gap-2 border-2 border-paper bg-plum p-2.5 shadow-[3px_3px_0_var(--ink)]">
          <PixelCoin className="mt-0.5" />
          <p className="text-center font-label text-[11px] leading-snug text-paper">
            Tracking: {data.monthLabel} · Net Surplus: {data.surplusLabel}
          </p>
        </div>
      </div>
    </aside>
  );
}
