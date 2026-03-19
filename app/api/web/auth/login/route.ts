import { NextRequest, NextResponse } from "next/server";
import { loginWebUser, createWebSession, resolveWebStore } from "../../../../../lib/web-store";

export async function POST(req: NextRequest) {
  try {
    const { email, password } = await req.json();
    if (!email || !password) {
      return NextResponse.json({ error: "Email and password required" }, { status: 400 });
    }

    const result = await loginWebUser(email, password);
    if (!result.success) {
      return NextResponse.json({ error: result.error }, { status: 401 });
    }

    // Ensure store exists
    await resolveWebStore(result.userId, result.name);
    await createWebSession(result.userId);

    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("Login error:", err);
    return NextResponse.json({ error: "Something went wrong" }, { status: 500 });
  }
}
