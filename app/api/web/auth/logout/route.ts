import { NextResponse } from "next/server";
import { clearWebSession } from "../../../../../lib/web-store";

export async function POST() {
  await clearWebSession();
  return NextResponse.json({ ok: true });
}
