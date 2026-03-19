import { NextRequest, NextResponse } from "next/server";
import { getWebSession, resolveWebStore } from "../../../../lib/web-store";
import { runAgent } from "../../../../lib/agent";
import { textToSpeech, detectStyle } from "../../../../lib/murf";
import { db } from "../../../../lib/db";
import { webUsers } from "../../../../lib/db/schema";
import { eq } from "drizzle-orm";

export const dynamic = "force-dynamic";
export const maxDuration = 120;

const chatHistories = new Map<number, { role: "user" | "assistant"; content: string }[]>();

export async function POST(req: NextRequest) {
  const session = await getWebSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  try {
    const { message } = await req.json();
    if (!message?.trim()) return NextResponse.json({ error: "Message required" }, { status: 400 });

    const [user] = await db.select().from(webUsers).where(eq(webUsers.id, session.webUserId)).limit(1);
    const storeId = await resolveWebStore(session.webUserId, user?.name || "User");

    if (!chatHistories.has(session.webUserId)) chatHistories.set(session.webUserId, []);
    const history = chatHistories.get(session.webUserId)!;
    history.push({ role: "user", content: message.trim() });
    if (history.length > 40) history.splice(0, history.length - 40);

    const reply = await runAgent(history, storeId);
    history.push({ role: "assistant", content: reply });

    // Generate Murf TTS audio
    const style = detectStyle(reply);
    const audioBuffer = await textToSpeech(reply, style);
    const audioBase64 = audioBuffer ? audioBuffer.toString("base64") : null;

    return NextResponse.json({ reply, audioBase64 });
  } catch (err) {
    console.error("Web chat error:", err);
    return NextResponse.json({ error: "Something went wrong" }, { status: 500 });
  }
}
