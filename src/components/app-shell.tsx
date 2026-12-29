import { Suspense } from "react";
import { MobileChrome } from "@/components/bottom-nav";
import { QuickAddProvider } from "@/components/quick-add-context";
import { QuickAddDrawer } from "@/components/quick-add-drawer";
import { RetroHeader } from "@/components/retro-header";
import { RetroSidebar, type SidebarData } from "@/components/retro-sidebar";
import { RestoreWindowsLink, WindowsProvider } from "@/components/retro-window";
import { getAvailableArtFiles } from "@/lib/art";
import { computeMonthlySummary } from "@/lib/finance";
import {
  formatIDR,
  formatMonthLabel,
  formatShortK,
  getTodayWIB,
} from "@/lib/format";
import {
  getAppBootstrapData,
  getFinanceDataset,
  getRecurringRulesWithMeta,
  getRoomsWithMeta,
} from "@/lib/queries";

function buildSidebarData(): {
  sidebar: SidebarData;
  overdueRoomCount: number;
  categories: ReturnType<typeof getAppBootstrapData>["categories"];
  properties: ReturnType<typeof getAppBootstrapData>["properties"];
} {
  const bootstrap = getAppBootstrapData();
  const rooms = getRoomsWithMeta();
  const rules = getRecurringRulesWithMeta();
  const dataset = getFinanceDataset();

  const yearMonth = getTodayWIB().slice(0, 7);
  const summary = computeMonthlySummary({
    yearMonth,
    viewMode: "cash",
    transactions: dataset.transactions,
    rentPayments: dataset.rentPayments,
    recurringRules: dataset.recurringRules,
  });

  const listrik = rules.find(
    (r) => r.categoryName === "Listrik PLN" && r.frequency === "every_n_days"
  );
  const wifiAmounts = rules
    .filter((r) => r.categoryName === "Wi-Fi")
    .map((r) => formatShortK(r.amount));
  const uangSaku = rules.find((r) => r.categoryName === "Uang Saku");
  const gym = rules.find((r) => r.categoryName === "Gym");

  return {
    sidebar: {
      fahrinRooms: rooms.filter((r) => r.propertySlug === "fahrin").length,
      karmelRooms: rooms.filter((r) => r.propertySlug === "karmel").length,
      monthLabel: formatMonthLabel(yearMonth),
      surplusLabel: formatIDR(summary.finalSurplus),
      listrikLabel: `Listrik (${listrik?.intervalDays ?? 20}d)`,
      wifiLabel: `Wi-Fi (${wifiAmounts.join("/") || "-"})`,
      uangSakuLabel: `Uang Saku (${uangSaku ? formatShortK(uangSaku.amount) : "-"})`,
      gymLabel: `Gym (${gym ? formatShortK(gym.amount) : "-"})`,
      availableArt: getAvailableArtFiles(),
    },
    overdueRoomCount: bootstrap.overdueRoomCount,
    categories: bootstrap.categories,
    properties: bootstrap.properties,
  };
}

export function AppShell({ children }: { children: React.ReactNode }) {
  const { sidebar, overdueRoomCount, categories, properties } =
    buildSidebarData();

  return (
    <WindowsProvider>
      <QuickAddProvider>
        <Suspense fallback={null}>
          <RetroSidebar data={sidebar} />
        </Suspense>
        <MobileChrome
          overdueRoomCount={overdueRoomCount}
          monthLabel={sidebar.monthLabel}
          surplusLabel={sidebar.surplusLabel}
        />
        <div className="min-h-dvh md:pl-[225px]">
          <main className="mx-auto w-full max-w-[940px] px-3 pt-4 pb-32 md:px-8 md:pt-6 md:pb-16">
            <Suspense fallback={null}>
              <RetroHeader />
            </Suspense>
            {children}
            <div className="mt-6 flex justify-center">
              <RestoreWindowsLink className="wash-text" />
            </div>
          </main>
        </div>
        <QuickAddDrawer categories={categories} properties={properties} />
      </QuickAddProvider>
    </WindowsProvider>
  );
}
