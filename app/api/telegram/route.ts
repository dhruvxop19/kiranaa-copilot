/**
 * POST /api/telegram — Telegram webhook endpoint
 *
 * Telegram POSTs every update (message, callback_query, etc.) here.
 * grammY's webhookCallback converts the incoming Request into a bot update.
 */

import { webhookCallback } from "grammy";
import { bot } from "./bot";

// Allow up to 300s (5 minutes) for Claude tool-calling
export const maxDuration = 300;

const handler = webhookCallback(bot, "std/http", {
  timeoutMilliseconds: 290_000, // Slightly under Vercel's limit
});

export const POST = async (req: Request) => {
  return handler(req);
};
