import { AppShell } from "@/components/app-shell";
import { KosView } from "@/components/kos-view";
import { getTodayWIB } from "@/lib/format";
import {
  getFinanceDataset,
  getRecurringRulesWithMeta,
  getRoomPaymentHistory,
  getRoomsWithMeta,
} from "@/lib/queries";
import type { PropertySlug } from "@/lib/types";

export const dynamic = "force-dynamic";

interface KosPageProps {
  searchParams: Promise<{ property?: string }>;
}

export default async function KosPage({ searchParams }: KosPageProps) {
  const params = await searchParams;
  const initialProperty: PropertySlug =
    params.property === "karmel" ? "karmel" : "fahrin";

  const todayWIB = getTodayWIB();
  const currentMonth = todayWIB.slice(0, 7);

  const rooms = getRoomsWithMeta();
  const history = getRoomPaymentHistory();
  const dataset = getFinanceDataset();
  const utilityRules = getRecurringRulesWithMeta().filter(
    (rule) =>
      rule.isActive &&
      rule.propertySlug !== null &&
      (rule.categoryName === "Wi-Fi" || rule.categoryName === "Listrik PLN")
  );

  const collectedByProperty: Record<PropertySlug, number> = {
    fahrin: 0,
    karmel: 0,
  };

  for (const trx of dataset.transactions) {
    if (
      trx.scope === "kos" &&
      trx.type === "income" &&
      trx.occurredAt.slice(0, 7) === currentMonth &&
      trx.propertySlug !== null
    ) {
      collectedByProperty[trx.propertySlug] += trx.amount;
    }
  }

  return (
    <AppShell>
      <KosView
        rooms={rooms}
        history={history}
        utilityRules={utilityRules}
        collectedByProperty={collectedByProperty}
        initialProperty={initialProperty}
        todayWIB={todayWIB}
      />
    </AppShell>
  );
}
