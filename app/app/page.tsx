import { redirect } from "next/navigation";
import { getWebSession, resolveWebStore, getWebUserStore } from "../../lib/web-store";
import { getDailySummary, getInventory, getLedgerOverview, getRecentTransactions } from "../../lib/dashboard";
import { WebAppContent } from "./web-app-content";
import { db } from "../../lib/db";
import { webUsers } from "../../lib/db/schema";
import { eq } from "drizzle-orm";

export const dynamic = "force-dynamic";

export default async function AppPage() {
  const session = await getWebSession();
  if (!session) redirect("/app/sign-in");

  const [user] = await db.select().from(webUsers).where(eq(webUsers.id, session.webUserId)).limit(1);
  const name = user?.name || "User";

  const storeId = await resolveWebStore(session.webUserId, name);
  const storeInfo = await getWebUserStore(session.webUserId);

  const [summary, inventory, ledger, recentTxns] = await Promise.all([
    getDailySummary(storeId),
    getInventory(storeId),
    getLedgerOverview(storeId),
    getRecentTransactions(storeId),
  ]);

  const serializedLedger = ledger.map((p) => ({
    ...p,
    recentEntries: p.recentEntries.map((e) => ({ ...e, ts: e.ts.toISOString() })),
  }));
  const serializedTxns = recentTxns.map((t) => ({ ...t, ts: t.ts.toISOString() }));

  return (
    <WebAppContent
      user={{ name, email: user?.email || null }}
      store={{
        name: storeInfo?.orgName || `${name}'s Store`,
        inviteCode: storeInfo?.inviteCode || "",
      }}
      initialData={{ summary, inventory, ledger: serializedLedger, recentTxns: serializedTxns }}
    />
  );
}
