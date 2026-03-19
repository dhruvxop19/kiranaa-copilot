/**
 * Murf AI TTS helper
 * Converts text to speech using Murf's GEN2 model with native Hindi voices.
 * Supports context-aware voice styles for different situations.
 */

const MURF_API_KEY = process.env.MURF_API_KEY;
const MURF_ENDPOINT = "https://api.murf.ai/v1/speech/generate";

// hi-IN-shaan: native Hindi male, supports Conversational / Calm / Promo / Sad
const VOICE_ID = "hi-IN-shaan";

export type MurfStyle = "Conversational" | "Calm" | "Promo";

/**
 * Detect the appropriate voice style based on reply content.
 * - Low stock / urgent alerts → Promo (energetic, attention-grabbing)
 * - Daily hisaab / summaries → Calm (measured, clear)
 * - Everything else → Conversational
 */
export function detectStyle(reply: string): MurfStyle {
  const lower = reply.toLowerCase();

  const isUrgent =
    lower.includes("low stock") ||
    lower.includes("khatam") ||
    lower.includes("alert") ||
    lower.includes("warning") ||
    lower.includes("reorder") ||
    lower.includes("min:") ||
    lower.includes("bacha hai");

  const isSummary =
    lower.includes("hisaab") ||
    lower.includes("summary") ||
    lower.includes("aaj ka") ||
    lower.includes("total") ||
    lower.includes("revenue") ||
    lower.includes("sales count");

  if (isUrgent) return "Promo";
  if (isSummary) return "Calm";
  return "Conversational";
}

/**
 * Generate speech from text using Murf AI.
 * Returns a Buffer of the MP3 audio, or null on failure.
 */
export async function textToSpeech(
  text: string,
  style?: MurfStyle,
): Promise<Buffer | null> {
  if (!MURF_API_KEY) {
    console.warn("MURF_API_KEY not set — skipping TTS");
    return null;
  }

  const resolvedStyle = style ?? detectStyle(text);
  // Murf 3000 char limit
  const truncated = text.length > 2800 ? text.slice(0, 2800) + "..." : text;

  try {
    const res = await fetch(MURF_ENDPOINT, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "api-key": MURF_API_KEY,
      },
      body: JSON.stringify({
        text: truncated,
        voiceId: VOICE_ID,
        style: resolvedStyle,
        format: "MP3",
        modelVersion: "GEN2",
        rate: resolvedStyle === "Calm" ? 0 : 5,
        pitch: 0,
      }),
    });

    if (!res.ok) {
      const err = await res.text();
      console.error("Murf TTS error:", res.status, err);
      return null;
    }

    const json = (await res.json()) as { audioFile?: string };
    if (!json.audioFile) {
      console.error("Murf TTS: no audioFile in response", json);
      return null;
    }

    const audioRes = await fetch(json.audioFile);
    if (!audioRes.ok) {
      console.error("Murf TTS: failed to download audio", audioRes.status);
      return null;
    }

    return Buffer.from(await audioRes.arrayBuffer());
  } catch (err) {
    console.error("Murf TTS exception:", err);
    return null;
  }
}

/**
 * Send a Murf TTS audio message to a Telegram chat.
 * Convenience wrapper used by bot.ts.
 */
export async function sendVoiceReply(
  api: { sendAudio: Function },
  chatId: number,
  text: string,
  style?: MurfStyle,
): Promise<void> {
  const { InputFile } = await import("grammy");
  const audio = await textToSpeech(text, style);
  if (!audio) return;
  try {
    await api.sendAudio(chatId, new InputFile(audio, "reply.mp3"), {
      title: "Kirana Copilot",
      performer: "AI Assistant",
    });
  } catch (err) {
    console.error("Murf: failed to send audio:", err);
  }
}
