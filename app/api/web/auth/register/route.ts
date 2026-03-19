import { NextRequest, NextResponse } from "next/server";
import { registerWebUser, createWebSession, resolveWebStore } from "../../../../../lib/web-store";

export async function POST(req: NextRequest) {
  try {
    const { email, password, name } = await req.json();
    if (!email || !password || !name) {
      return NextResponse.json({ error: "Name, email and password required" }, { status: 400 });
    }
    if (password.length < 6) {
      return NextResponse.json({ error: "Password must be at least 6 characters" }, { status: 400 });
    }

    const result = await registerWebUser(email, password, name);
    if (!result.success) {
      return NextResponse.json({ error: result.error }, { status: 409 });
    }

    await resolveWebStore(result.userId, name);
    await createWebSession(result.userId);

    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("Register error:", err);
    return NextResponse.json({ error: "Something went wrong" }, { status: 500 });
  }
}
