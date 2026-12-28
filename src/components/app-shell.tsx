import { AppNavigation } from "@/components/bottom-nav";
import { QuickAddProvider } from "@/components/quick-add-context";
import { QuickAddDrawer } from "@/components/quick-add-drawer";
import { getAppBootstrapData } from "@/lib/queries";

export function AppShell({ children }: { children: React.ReactNode }) {
  const bootstrap = getAppBootstrapData();

  return (
    <QuickAddProvider>
      <AppNavigation overdueRoomCount={bootstrap.overdueRoomCount} />
      <div className="min-h-dvh md:pl-60">
        <main className="mx-auto w-full max-w-3xl px-4 pb-28 md:px-6 md:py-6 md:pb-12">
          {children}
        </main>
      </div>
      <QuickAddDrawer
        categories={bootstrap.categories}
        properties={bootstrap.properties}
      />
    </QuickAddProvider>
  );
}
