import { NextRequest, NextResponse } from "next/server";
import { getWebSession } from "../../../../lib/web-store";
import { generateText } from "ai";
import { google } from "@ai-sdk/google";

export const dynamic = "force-dynamic";
export const maxDuration = 30;

export async function POST(req: NextRequest) {
  const session = await getWebSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  try {
    const formData = await req.formData();
    const audioFile = formData.get("audio") as File | null;
    if (!audioFile) return NextResponse.json({ error: "No audio" }, { status: 400 });

    const arrayBuffer = await audioFile.arrayBuffer();

    const { text } = await generateText({
      model: google("gemini-flash-latest"),
      messages: [
        {
          role: "user",
          content: [
            {
              type: "text",
              text: "Transcribe exactly what is said in this audio. This is for a kirana (grocery) store assistant. " +
                "If the speaker uses Hindi or Hinglish, transcribe it literally in Hinglish. " +
                "Output ONLY the transcribed text, nothing else.",
            },
            {
              type: "file",
              data: Buffer.from(arrayBuffer),
              mediaType: audioFile.type as "audio/webm" | "audio/ogg" | "audio/mp4" | "audio/wav",
            },
          ],
        },
      ],
    });

    return NextResponse.json({ text: text.trim() });
  } catch (err) {
    console.error("STT error:", err);
    return NextResponse.json({ error: "Transcription failed" }, { status: 500 });
  }
}
