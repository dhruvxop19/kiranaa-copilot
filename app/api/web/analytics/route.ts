import { NextRequest, NextResponse } from "next/server";
import { getWebSession, resolveWebStore } from "../../../../lib/web-store";
import { getAnalytics } from "../../../../lib/dashboard";
import { db } from "../../../../lib/db";
import { webUsers } from "../../../../lib/db/schema";
import { eq } from "drizzle-orm";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const session = await getWebSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  try {
    const [user] = await db.select().from(webUsers).where(eq(webUsers.id, session.webUserId)).limit(1);
    const storeId = await resolveWebStore(session.webUserId, user?.name || "User");
    const days = parseInt(req.nextUrl.searchParams.get("days") || "7", 10);
    const data = await getAnalytics(storeId, days);
    return NextResponse.json(data);
  } catch (err) {
    console.error("Web analytics error:", err);
    return NextResponse.json({ error: "Something went wrong" }, { status: 500 });
  }
}
