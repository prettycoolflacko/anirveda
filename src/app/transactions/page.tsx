import { AppShell } from "@/components/app-shell";
import { LedgerView } from "@/components/ledger-view";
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
      <LedgerView
        transactions={transactions}
        categories={bootstrap.categories}
        properties={bootstrap.properties}
        initialMonth={initialMonth}
        todayWIB={todayWIB}
      />
    </AppShell>
  );
}
