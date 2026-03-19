import { NextRequest, NextResponse } from "next/server";
import { requireSession } from "../../../lib/auth";
import { getUserOrg } from "../../../lib/store";
import { getAnalytics } from "../../../lib/dashboard";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const session = await requireSession();
    const org = await getUserOrg(session.userId);
    if (!org) return NextResponse.json(null, { status: 404 });

    const days = parseInt(req.nextUrl.searchParams.get("days") ?? "7");
    const data = await getAnalytics(org.storeId, days);
    return NextResponse.json(data);
  } catch (err: any) {
    if (err.message === "Unauthorized") return NextResponse.json(null, { status: 401 });
    console.error("Analytics error:", err);
    return NextResponse.json(null, { status: 500 });
  }
}
