import { NextResponse } from "next/server";
import { getWebSession, resolveWebStore } from "../../../../lib/web-store";
import { getDailySummary, getInventory, getLedgerOverview, getRecentTransactions } from "../../../../lib/dashboard";
import { db } from "../../../../lib/db";
import { webUsers } from "../../../../lib/db/schema";
import { eq } from "drizzle-orm";

export const dynamic = "force-dynamic";

export async function GET() {
  const session = await getWebSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  try {
    const [user] = await db.select().from(webUsers).where(eq(webUsers.id, session.webUserId)).limit(1);
    const storeId = await resolveWebStore(session.webUserId, user?.name || "User");

    const [summary, inventory, ledger, recentTxns] = await Promise.all([
      getDailySummary(storeId),
      getInventory(storeId),
      getLedgerOverview(storeId),
      getRecentTransactions(storeId),
    ]);

    return NextResponse.json({ summary, inventory, ledger, recentTxns });
  } catch (err) {
    console.error("Web dashboard error:", err);
    return NextResponse.json({ error: "Something went wrong" }, { status: 500 });
  }
}
