/**
 * Kirana Copilot — Telegram Bot
 *
 * Pipeline:
 *   message (text/voice) -> resolve user -> check org -> [transcribe] -> runAgent -> reply
 *
 * Organization flow (first-time users):
 *   /start → auto-creates org (user becomes admin, gets invite code)
 *   /join <code> → joins existing org as member
 *
 * Includes:
 *   - Message deduplication (idempotency guard against Telegram re-deliveries)
 *   - Voice transcription via OpenAI Whisper
 */

import { Bot, type Context } from "grammy";
import { generateText } from "ai";
import { google } from "@ai-sdk/google";
import {
  upsertUser,
  getUserOrg,
  createOrganization,
  joinOrganization,
  resolveStoreForTelegram,
} from "../../../lib/store";
import { db } from "../../../lib/db";
import { processedUpdates as processedUpdatesTable } from "../../../lib/db/schema";
import { eq } from "drizzle-orm";
import { runAgent } from "../../../lib/agent";
import { textToSpeech, detectStyle, sendVoiceReply } from "../../../lib/murf";
import { InputFile } from "grammy";

// ── Bot init ────────────────────────────────────────────────────────

const token = process.env.TELEGRAM_BOT_TOKEN;
if (!token) throw new Error("TELEGRAM_BOT_TOKEN is unset");

export const bot = new Bot(token);

// ── Idempotency guard ──────────────────────────────────────────────
// Prevents duplicate processing when Telegram re-delivers updates.

// Prevents duplicate processing when Telegram re-delivers updates (durable).
async function markProcessed(chatId: number, messageId: number): Promise<boolean> {
  const key = `${chatId}:${messageId}`;

  try {
    const [existing] = await db
      .select()
      .from(processedUpdatesTable)
      .where(eq(processedUpdatesTable.id, key))
      .limit(1);

    if (existing) return true;

    await db.insert(processedUpdatesTable).values({ id: key });
    return false;
  } catch (err) {
    console.error("Deduplication error:", err);
    return false; // Fallback to allowing in case of DB error
  }
}

// ── Conversation memory ─────────────────────────────────────────────
// Rolling history per Telegram chat for multi-turn context.
// e.g. "Maggi 10 bik gayi" → "aur 5 Dairy Milk bhi" works naturally.

type ChatMsg = { role: "user" | "assistant"; content: string };

const chatHistories = new Map<number, ChatMsg[]>();
const MAX_HISTORY = 60; // Increased context for long lists
const MAX_CHATS = 500;

function getChatHistory(chatId: number): ChatMsg[] {
  if (!chatHistories.has(chatId)) {
    chatHistories.set(chatId, []);
  }
  return chatHistories.get(chatId)!;
}

function appendMessage(chatId: number, role: "user" | "assistant", content: string) {
  const history = getChatHistory(chatId);
  history.push({ role, content });
  if (history.length > MAX_HISTORY) {
    history.splice(0, history.length - MAX_HISTORY);
  }
  // Evict oldest chat when map grows too large
  if (chatHistories.size > MAX_CHATS) {
    const oldest = chatHistories.keys().next().value;
    if (oldest !== undefined) chatHistories.delete(oldest);
  }
}

// ── /start command ──────────────────────────────────────────────────
// Returning user: shows help. New user: asks them to /create or /join.

bot.command("start", async (ctx) => {
  const from = ctx.from;
  if (!from) return;

  const userId = await upsertUser({
    id: from.id,
    first_name: from.first_name,
    last_name: from.last_name,
    username: from.username,
  });

  const existingOrg = await getUserOrg(userId);

  if (existingOrg) {
    // Already in an org — just show help
    await ctx.reply(
      `Welcome back! You're in "${existingOrg.orgName}".\n\n` +
      "Aap mujhse naturally baat karo — main samajh jaunga:\n" +
      '• "Maggi 10 aaya" (stock add)\n' +
      '• "Maggi 3 bik gayi" (sale)\n' +
      '• "Ramesh ko 450 udhar likh do"\n' +
      '• "Ramesh se 200 mil gaye"\n' +
      '• "Kya khatam ho raha hai?"\n' +
      '• "Aaj ka hisaab"\n\n' +
      "Text ya voice note — dono chalega!" +
      (existingOrg.role === "admin"
        ? `\n\nYour invite code: ${existingOrg.inviteCode}\nShare it with your team so they can /join`
        : ""),
    );
    return;
  }

  // New user — ask them what they want to do
  await ctx.reply(
    `Namaste ${from.first_name}! Welcome to Kirana Copilot.\n\n` +
    "To get started, pick one:\n\n" +
    "1. /create — Create a new organization (you'll be the admin)\n" +
    "2. /join <code> — Join an existing org with an invite code\n\n" +
    "Example: /join KC-A1B2C3D4",
  );
});

// ── /create command ──────────────────────────────────────────────────
// Create a new organization. User becomes admin and gets an invite code.

bot.command("create", async (ctx) => {
  const from = ctx.from;
  if (!from) return;

  const userId = await upsertUser({
    id: from.id,
    first_name: from.first_name,
    last_name: from.last_name,
    username: from.username,
  });

  const existingOrg = await getUserOrg(userId);
  if (existingOrg) {
    await ctx.reply(
      `You're already in "${existingOrg.orgName}". You can't create another organization.`,
    );
    return;
  }

  // Use custom name if provided, otherwise default to "<Name>'s Store"
  const customName = ctx.match?.trim();
  const orgName = customName || `${from.first_name}'s Store`;
  const result = await createOrganization(userId, orgName);

  await ctx.reply(
    `Organization "${orgName}" created!\n\n` +
    `Your invite code: ${result.inviteCode}\n` +
    `Share this with your team — they can join by sending:\n/join ${result.inviteCode}\n\n` +
    "Ab baat karo — main samajh jaunga:\n" +
    '• "Maggi 10 aaya" (stock add)\n' +
    '• "Maggi 3 bik gayi" (sale)\n' +
    '• "Ramesh ko 450 udhar likh do"\n' +
    '• "Aaj ka hisaab"\n\n' +
    "Text ya voice note — dono chalega!",
  );
});

// ── /join <code> command ─────────────────────────────────────────────
// Join an existing organization using an invite code.

bot.command("join", async (ctx) => {
  const from = ctx.from;
  if (!from) return;

  const userId = await upsertUser({
    id: from.id,
    first_name: from.first_name,
    last_name: from.last_name,
    username: from.username,
  });

  // Already in an org?
  const existingOrg = await getUserOrg(userId);
  if (existingOrg) {
    await ctx.reply(
      `You're already in "${existingOrg.orgName}". You can't join another organization.`,
    );
    return;
  }

  const code = ctx.match?.trim();
  if (!code) {
    await ctx.reply(
      "Please provide the invite code.\nUsage: /join KC-XXXXXXXX",
    );
    return;
  }

  const codeMatch = code.match(/KC-[A-Z0-9]{8}/i);
  if (!codeMatch) {
    await ctx.reply(
      "Invalid invite code. Please check and try again.\nUsage: /join KC-XXXXXXXX",
    );
    return;
  }

  const result = await joinOrganization(userId, codeMatch[0]);
  if (!result) {
    await ctx.reply(
      "Invalid invite code. Please check and try again.\nUsage: /join KC-XXXXXXXX",
    );
    return;
  }

  await ctx.reply(
    "You've joined the organization! You can now use the bot.\n\n" +
    "Try:\n" +
    '• "Maggi 10 aaya" (stock add)\n' +
    '• "Maggi 3 bik gayi" (sale)\n' +
    '• "Aaj ka hisaab"\n\n' +
    "Text ya voice note — dono chalega!",
  );
});

// ── /org command ─────────────────────────────────────────────────────
// Show current org info. Admins see the invite code.

bot.command("org", async (ctx) => {
  const from = ctx.from;
  if (!from) return;

  const userId = await upsertUser({
    id: from.id,
    first_name: from.first_name,
    last_name: from.last_name,
    username: from.username,
  });

  const org = await getUserOrg(userId);
  if (!org) {
    await ctx.reply(
      "You're not in any organization yet.\nSend /start to create one, or /join <code> to join an existing one.",
    );
    return;
  }

  let msg = `Organization: ${org.orgName}\nYour role: ${org.role}`;
  if (org.role === "admin") {
    msg += `\n\nInvite code: ${org.inviteCode}\nShare this with your team — they can send:\n/join ${org.inviteCode}`;
  }

  await ctx.reply(msg);
});

// ── /hisaab command ──────────────────────────────────────────────────
// Daily summary as a spoken voice report via Murf TTS.

bot.command("hisaab", async (ctx) => {
  const from = ctx.from;
  if (!from) return;
  const chatId = ctx.chat?.id;
  if (!chatId) return;

  const thinking = await ctx.reply("Aaj ka hisaab taiyaar kar raha hoon...");

  try {
    const { storeId } = await resolveStoreForTelegram({
      id: from.id,
      first_name: from.first_name,
      last_name: from.last_name,
      username: from.username,
    });

    if (!storeId) {
      await ctx.api.editMessageText(chatId, thinking.message_id, "Pehle /start karke store setup karo.");
      return;
    }

    appendMessage(chatId, "user", "Aaj ka hisaab dikhao — sales, revenue, udhar sab batao.");
    const history = getChatHistory(chatId);
    const reply = await runAgent(history, storeId);
    appendMessage(chatId, "assistant", reply);

    await ctx.api.editMessageText(chatId, thinking.message_id, reply);

    // Always use Calm style for hisaab — measured, clear summary voice
    await sendVoiceReply(ctx.api, chatId, reply, "Calm");
  } catch (err) {
    console.error("Hisaab error:", err);
    await ctx.api.editMessageText(chatId, thinking.message_id, "Hisaab nahi nikla. Dobara try karo.");
  }
});

// ── Text messages ───────────────────────────────────────────────────

bot.on("message:text", async (ctx) => {
  const chatId = ctx.chat?.id;
  const messageId = ctx.message?.message_id;
  if (!chatId || !messageId) return;

  if (await markProcessed(chatId, messageId)) return;

  const text = ctx.message.text.trim();
  if (!text) return;

  await processMessage(ctx, text);
});

// ── Voice notes ─────────────────────────────────────────────────────

bot.on("message:voice", async (ctx) => {
  const chatId = ctx.chat?.id;
  const messageId = ctx.message?.message_id;
  if (!chatId || !messageId) return;

  if (await markProcessed(chatId, messageId)) return;

  await ctx.reply("Voice note mili — transcribe kar raha hoon...");

  try {
    const file = await ctx.api.getFile(ctx.message.voice.file_id);
    const fileUrl = `https://api.telegram.org/file/bot${token}/${file.file_path}`;
    const response = await fetch(fileUrl);
    const arrayBuffer = await response.arrayBuffer();

    const { text: sttResult } = await generateText({
      model: google("gemini-flash-latest"),
      messages: [
        {
          role: "user",
          content: [
            {
              type: "text",
              text: "Tell me exactly what is said in this audio file. This is for a kirana (grocery) store assistant. " +
                "If the speaker uses Hindi or Hinglish (Hindi words written in English/Latin letters), transcribe it literally in Hinglish. " +
                "Keywords you might hear: Maggi, Dairy Milk, Parle-G, Amul milk, atta, dal, chawal, rice, sugar, cheeni, oil, tel, sabun, biscuit. " +
                "Actions: udhar, hisaab, bik gaye, aaya, khatam ho raha hai, reorder, stock, sale. " +
                "Names: Ramesh, Suresh, Mohan. " +
                "Output ONLY the transcribed text. Do not add any notes, punctuation besides commas/periods, or explanations.",
            },
            {
              type: "file",
              data: Buffer.from(arrayBuffer),
              mediaType: "audio/ogg",
            },
          ],
        },
      ],
    });

    const text = sttResult.trim();
    if (!text) {
      await ctx.reply("Voice note samajh nahi aayi. Dobara try karo.");
      return;
    }

    await ctx.reply(`"${text}"`);
    await processMessage(ctx, text);
  } catch (err) {
    console.error("Voice transcription error:", err);
    await ctx.reply("Voice note process nahi ho payi. Text mein try karo.");
  }
});

// ── Core pipeline ───────────────────────────────────────────────────

async function processMessage(ctx: Context, text: string) {
  const from = ctx.from;
  if (!from) return;
  const chatId = ctx.chat?.id;
  if (!chatId) return;

  // Send a visible "thinking" message, then edit it with the reply
  const thinking = await ctx.reply("...");

  try {
    // 1. Resolve user + store from Telegram identity
    const { storeId } = await resolveStoreForTelegram({
      id: from.id,
      first_name: from.first_name,
      last_name: from.last_name,
      username: from.username,
    });

    // 2. If no org/store yet, prompt them to set up
    if (!storeId) {
      await ctx.api.editMessageText(
        chatId,
        thinking.message_id,
        "You're not in any organization yet.\n" +
        "Send /start to create one, or /join <code> to join an existing one.",
      );
      return;
    }

    // 3. Build conversation history and run agent
    appendMessage(chatId, "user", text);
    const history = getChatHistory(chatId);
    const reply = await runAgent(history, storeId);
    appendMessage(chatId, "assistant", reply);

    // Send text reply (edit the "thinking" placeholder)
    await ctx.api.editMessageText(chatId, thinking.message_id, reply);

    // Context-aware Murf TTS — style is auto-detected from reply content
    const style = detectStyle(reply);
    const audioBuffer = await textToSpeech(reply, style);
    if (audioBuffer) {
      try {
        await ctx.api.sendAudio(
          chatId,
          new InputFile(audioBuffer, "reply.mp3"),
          { title: "Kirana Copilot", performer: "AI Assistant" },
        );
      } catch (voiceErr) {
        console.error("Failed to send audio message:", voiceErr);
      }
    }

    // Proactive low stock voice alert — if a sale caused low stock, warn loudly
    const hasLowStockWarning =
      reply.toLowerCase().includes("low stock") ||
      reply.toLowerCase().includes("khatam") ||
      (reply.toLowerCase().includes("min:") && reply.toLowerCase().includes("stock"));

    if (hasLowStockWarning && style !== "Promo") {
      // Extract just the warning part for a focused alert
      const alertLines = reply
        .split("\n")
        .filter(
          (l) =>
            l.toLowerCase().includes("low stock") ||
            l.toLowerCase().includes("khatam") ||
            l.toLowerCase().includes("alert"),
        )
        .join("\n");

      const alertText = alertLines || reply;
      const alertAudio = await textToSpeech(
        `Dhyan do! ${alertText}`,
        "Promo",
      );
      if (alertAudio) {
        try {
          await ctx.api.sendAudio(
            chatId,
            new InputFile(alertAudio, "alert.mp3"),
            { title: "⚠️ Low Stock Alert", performer: "Kirana Copilot" },
          );
        } catch (alertErr) {
          console.error("Failed to send alert audio:", alertErr);
        }
      }
    }
  } catch (err) {
    console.error("Agent error:", err);
    await ctx.api.editMessageText(
      chatId,
      thinking.message_id,
      "Kuch gadbad ho gayi. Dobara try karo.",
    );
  }
}
