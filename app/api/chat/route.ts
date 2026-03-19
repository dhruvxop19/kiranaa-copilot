import { NextRequest, NextResponse } from "next/server";
import { requireSession } from "../../../lib/auth";
import { getUserOrg } from "../../../lib/store";
import { runAgent } from "../../../lib/agent";

export const dynamic = "force-dynamic";
export const maxDuration = 120;

// In-memory chat history per user session (keyed by userId)
// Resets on server restart — acceptable for web chat
const webChatHistories = new Map<number, { role: "user" | "assistant"; content: string }[]>();

export async function POST(req: NextRequest) {
  try {
    const session = await requireSession();
    const { message } = await req.json();

    if (!message?.trim()) {
      return NextResponse.json({ error: "Message required" }, { status: 400 });
    }

    const org = await getUserOrg(session.userId);
    if (!org) {
      return NextResponse.json({ error: "No organization found" }, { status: 404 });
    }

    // Get or init history for this user
    if (!webChatHistories.has(session.userId)) {
      webChatHistories.set(session.userId, []);
    }
    const history = webChatHistories.get(session.userId)!;

    history.push({ role: "user", content: message.trim() });
    if (history.length > 40) history.splice(0, history.length - 40);

    const reply = await runAgent(history, org.storeId);
    history.push({ role: "assistant", content: reply });

    return NextResponse.json({ reply });
  } catch (err: any) {
    if (err.message === "Unauthorized") {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    console.error("Chat API error:", err);
    return NextResponse.json({ error: "Something went wrong" }, { status: 500 });
  }
}
