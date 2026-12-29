import { AppShell } from "@/components/app-shell";
import { LedgerView } from "@/components/ledger-view";
import { RetroWindow } from "@/components/retro-window";
import { getTodayWIB } from "@/lib/format";
import { getAppBootstrapData, getLedgerTransactions } from "@/lib/queries";

export const dynamic = "force-dynamic";

export default function TransactionsPage() {
  const todayWIB = getTodayWIB();
  const initialMonth = todayWIB.slice(0, 7);
  const transactions = getLedgerTransactions();
  const bootstrap = getAppBootstrapData();

  return (
    <AppShell>
      <RetroWindow id="ledger" title="ledger.exe">
        <div className="space-y-5">
          <h1 className="px-heading text-[14px] md:text-base">
            daily ledger
          </h1>
          <LedgerView
            transactions={transactions}
            categories={bootstrap.categories}
            properties={bootstrap.properties}
            initialMonth={initialMonth}
            todayWIB={todayWIB}
          />
        </div>
      </RetroWindow>
    </AppShell>
  );
}
