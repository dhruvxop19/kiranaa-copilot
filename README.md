# Kirana Copilot

AI-powered assistant for India's kirana (grocery) store owners. Manage sales, inventory, credit ledger, and daily accounts through natural conversation — text or voice, Hindi or English.

Built for the **Murf AI Hackathon**.

---

## Live Demo

- **Web App:** https://kiranaaaaa.vercel.app/app
- **Telegram Bot:** https://t.me/KiraanaaaBot
- **Landing Page:** https://kiranaaaaa.vercel.app

---

## What It Does

Talk to it like you'd talk to a helper. It understands and acts.

| You say | What happens |
|---|---|
| "Maggi 20 bik gayi 600 mein" | Records sale of 20 Maggi @ ₹600 |
| "Ramesh ko 500 udhar likh do" | Adds ₹500 credit for Ramesh |
| "Ramesh se 200 mil gaye" | Records ₹200 payment received |
| "Kya khatam ho raha hai?" | Shows low stock items |
| "Aaj ka hisaab" | Daily summary — revenue, sales, credit |
| /hisaab | Spoken daily summary via Murf AI (Calm style) |

Every reply comes as **text + Murf AI voice** — no browser TTS, real Indian Hindi voice.

---

## Stack

| Layer | Technology |
|---|---|
| AI / LLM | Claude Sonnet 4.5 (Anthropic) |
| Voice Output | Murf AI — `hi-IN-shaan`, GEN2 model |
| Speech-to-Text | Gemini Flash (Google) |
| Framework | Next.js 16 (App Router) |
| Database | Neon PostgreSQL + Drizzle ORM |
| Telegram | grammY |
| Auth (Telegram) | JWT session + Telegram Login Widget |
| Auth (Web) | Email/password + JWT session cookie |
| Deployment | Vercel |

---

## Murf AI Integration

Murf powers all voice output — both on Telegram and the web app.

**Voice:** `hi-IN-shaan` — native Hindi male, GEN2 model

**Context-aware styles:**
- `Conversational` — normal replies
- `Calm` — daily summaries and hisaab
- `Promo` — low stock alerts (urgent, attention-grabbing)

**Telegram flow:**
1. Bot sends text reply
2. Bot sends MP3 audio via `sendAudio` — Murf-generated voice

**Web app flow:**
1. API returns text reply + base64 MP3
2. Browser decodes and plays via Web Audio API automatically

---

## Features

**Telegram Bot**
- Text and voice note input (Gemini STT)
- Sales recording, stock management, credit ledger
- Low stock alerts with Promo-style Murf voice
- `/hisaab` — spoken daily summary in Calm style
- Multi-user orgs with invite codes
- Message deduplication (idempotency guard)

**Web App** (`/app`)
- Email/password sign-up and sign-in
- AI chat — same Claude agent as Telegram
- Voice input via mic button (Gemini STT) — auto-sends on stop
- Murf AI voice replies play automatically in browser
- Overview dashboard — inventory, credit ledger, recent activity
- Analytics — daily revenue chart, top items, top debtors (7/14/30d)
- Separate store per web user (no Telegram account needed)

---

## Project Structure

```
app/
  page.tsx                  # Landing page
  layout.tsx                # Root layout
  app/
    page.tsx                # Web app (server, auth check)
    web-app-content.tsx     # Web app UI (client)
    sign-in/page.tsx        # Email/password sign-in
    layout.tsx              # /app layout
  dashboard/                # Telegram dashboard
  api/
    telegram/               # Telegram webhook
    web/
      chat/                 # Web chat API (Claude + Murf)
      stt/                  # Speech-to-text API (Gemini)
      analytics/            # Analytics API
      dashboard/            # Dashboard data API
      auth/                 # Login / register / logout
    dashboard/              # Telegram dashboard API
    analytics/              # Telegram dashboard analytics
lib/
  agent.ts                  # Claude Sonnet 4.5 agent
  murf.ts                   # Murf AI TTS helper
  web-store.ts              # Web user auth + store resolution
  store.ts                  # Telegram user + org resolution
  dashboard.ts              # Dashboard data functions
  tools.ts                  # Agent tools (inventory, sales, ledger)
  db/
    schema.ts               # Drizzle schema
    index.ts                # Neon DB client
```

---

## Environment Variables

```env
# Database
DATABASE_URL=

# AI
ANTHROPIC_API_KEY=
GOOGLE_GENERATIVE_AI_API_KEY=

# Murf AI
MURF_API_KEY=

# Telegram
TELEGRAM_BOT_TOKEN=
NEXT_PUBLIC_BOT_USERNAME=KiraanaaaBot

# App
APP_BASE_URL=https://your-domain.vercel.app
JWT_SECRET=
```

---

## Local Setup

```bash
git clone https://github.com/dhruvxop19/kiranaaaaa
cd kirana-copilot
npm install
cp .env.example .env   # fill in your keys
npm run db:push        # run migrations
npm run dev
```

Set the Telegram webhook:
```bash
npm run webhook:set
```

---

## Bot Commands

| Command | Description |
|---|---|
| `/start` | Setup or show help |
| `/create [name]` | Create a new organization |
| `/join <code>` | Join an org with invite code |
| `/org` | Show current org info |
| `/hisaab` | Spoken daily summary (Murf Calm voice) |

---

*Built for the Murf AI Hackathon — powered by Claude AI + Murf AI + Gemini.*
