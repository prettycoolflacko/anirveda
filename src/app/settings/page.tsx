import { AppShell } from "@/components/app-shell";
import { RetroWindow } from "@/components/retro-window";
import { SettingsView } from "@/components/settings-view";
import { getSession } from "@/lib/auth";
import {
  getAppBootstrapData,
  getRecurringRulesWithMeta,
  getRoomsWithMeta,
} from "@/lib/queries";

export const dynamic = "force-dynamic";

export default async function SettingsPage() {
  const session = await getSession();
  const bootstrap = getAppBootstrapData();
  const recurringRules = getRecurringRulesWithMeta();
  const rooms = getRoomsWithMeta();

  const personalCategories = bootstrap.categories
    .filter((c) => c.scope === "personal" && c.type === "expense")
    .map((c) => ({
      id: c.id,
      name: c.name,
      monthlyBudget: c.monthlyBudget,
    }));

  return (
    <AppShell>
      <RetroWindow id="settings" title="settings.exe">
        <SettingsView
          personalCategories={personalCategories}
          recurringRules={recurringRules}
          rooms={rooms}
          ownerEmail={session?.email ?? ""}
        />
      </RetroWindow>
    </AppShell>
  );
}
