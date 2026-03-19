"use client";

import { useState, useEffect, useRef } from "react";

// ── Types ────────────────────────────────────────────────────────────────────

interface Summary {
  date: string;
  salesCount: number;
  salesQty: number;
  salesRevenue: number;
  stockInsCount: number;
  newUdhar: number;
  paymentsReceived: number;
}

interface InventoryItem {
  id: number;
  name: string;
  unit: string | null;
  currentStock: number;
  minStock: number;
  lastCostPrice: string | null;
  isLow: boolean;
}

interface LedgerParty {
  id: number;
  name: string;
  phone: string | null;
  balance: number;
  recentEntries: { amount: number; note: string | null; ts: string }[];
}

interface Transaction {
  id: number;
  type: string;
  itemName: string;
  qty: number;
  price: string | null;
  ts: string;
}

interface DashboardData {
  summary: Summary;
  inventory: InventoryItem[];
  ledger: LedgerParty[];
  recentTxns: Transaction[];
}

interface AnalyticsData {
  daily: { date: string; revenue: number; salesQty: number; salesCount: number; newUdhar: number; paymentsReceived: number }[];
  topItems: { name: string; qty: number; revenue: number }[];
  topDebtors: { name: string; balance: number }[];
}

interface ChatMessage {
  role: "user" | "assistant";
  content: string;
}

interface Props {
  user: { name: string; email: string | null };
  store: { name: string; inviteCode: string };
  initialData: DashboardData;
}

// ── Main Component ───────────────────────────────────────────────────────────

export function WebAppContent({ user, store, initialData }: Props) {
  const [data, setData] = useState<DashboardData>(initialData);
  const [tab, setTab] = useState<"overview" | "chat" | "analytics">("overview");

  async function logout() {
    await fetch("/api/web/auth/logout", { method: "POST" });
    window.location.href = "/app/sign-in";
  }

  // Poll dashboard data every 10s
  useEffect(() => {
    const poll = setInterval(async () => {
      try {
        const res = await fetch("/api/web/dashboard");
        if (res.ok) setData(await res.json());
      } catch { /* ignore */ }
    }, 10_000);
    return () => clearInterval(poll);
  }, []);

  const { summary, inventory, ledger, recentTxns } = data;
  const lowStockCount = inventory.filter((i) => i.isLow).length;
  const totalUdhar = ledger.reduce((s, p) => s + Math.max(0, p.balance), 0);

  return (
    <div className="min-h-screen bg-background text-foreground">
      {/* Nav */}
      <nav className="flex items-center justify-between border-b border-border px-5 py-3 sm:px-6">
        <div className="flex items-center gap-2.5">
          <span className="text-[13px] font-semibold tracking-tight">Kirana Copilot</span>
          <span className="text-subtle">/</span>
          <span className="text-[13px] text-muted">Web App</span>
          <span className="hidden rounded border border-border px-1.5 py-0.5 text-[10px] font-medium text-subtle sm:inline">
            voice by Murf AI
          </span>
        </div>
        <div className="flex items-center gap-3">
          <span className="hidden text-[12px] text-muted sm:inline">{user.name}</span>
          <button
            onClick={logout}
            className="text-[12px] text-muted hover:text-foreground transition-colors"
          >
            Sign out
          </button>
        </div>
      </nav>

      <div className="mx-auto max-w-[1200px] px-5 pb-20 sm:px-6">
      {/* Header */}
      <div className="pb-4 pt-6 sm:pt-8">
        <p className="text-[11px] font-medium uppercase tracking-[0.15em] text-subtle">
          {new Date(summary.date + "T00:00:00").toLocaleDateString("en-IN", {
            weekday: "long",
            day: "numeric",
            month: "long",
          })}
        </p>
        <div className="mt-1.5 flex items-baseline justify-between flex-wrap gap-2">
          <h1 className="text-[26px] font-bold tracking-tight sm:text-[32px]">
            {store.name}
          </h1>
          {store.inviteCode && (
            <span className="text-[11px] text-muted">
              Invite:{" "}
              <code className="rounded bg-surface-raised px-1 py-0.5 font-mono text-[11px] text-accent">
                {store.inviteCode}
              </code>
            </span>
          )}
        </div>

        {/* Tabs */}
        <div className="mt-5 flex gap-1 border-b border-border">
          {(["overview", "chat", "analytics"] as const).map((t) => (
            <button
              key={t}
              onClick={() => setTab(t)}
              className={`px-4 py-2 text-[13px] font-medium capitalize transition-colors border-b-2 -mb-px ${
                tab === t
                  ? "border-accent text-foreground"
                  : "border-transparent text-muted hover:text-foreground"
              }`}
            >
              {t === "chat" ? "AI Chat" : t === "analytics" ? "Analytics" : "Overview"}
            </button>
          ))}
        </div>
      </div>

      {/* Metric cards — always visible */}
      <div className="grid grid-cols-2 gap-4 pb-8 sm:grid-cols-4 sm:gap-6">
        <MetricCard label="Revenue" value={formatINR(summary.salesRevenue)} />
        <MetricCard label="Sales" value={String(summary.salesQty)} sub={`${summary.salesCount} orders`} />
        <MetricCard label="Credit" value={formatINR(summary.newUdhar)} warn={summary.newUdhar > 0} />
        <MetricCard label="Collected" value={formatINR(summary.paymentsReceived)} />
      </div>

      {tab === "overview" && (
        <OverviewTab
          inventory={inventory}
          ledger={ledger}
          recentTxns={recentTxns}
          lowStockCount={lowStockCount}
          totalUdhar={totalUdhar}
        />
      )}

      {tab === "chat" && <ChatTab />}

      {tab === "analytics" && <AnalyticsTab />}
    </div>
    </div>
  );
}

// ── Overview Tab ─────────────────────────────────────────────────────────────

function OverviewTab({
  inventory,
  ledger,
  recentTxns,
  lowStockCount,
  totalUdhar,
}: {
  inventory: InventoryItem[];
  ledger: LedgerParty[];
  recentTxns: Transaction[];
  lowStockCount: number;
  totalUdhar: number;
}) {
  return (
    <>
      <div className="h-px bg-border" />
      <div className="grid gap-0 lg:grid-cols-12">
        {/* Inventory */}
        <section className="border-b border-border py-6 sm:py-8 lg:col-span-5 lg:border-b-0 lg:border-r lg:pr-8">
          <div className="mb-4 flex items-baseline justify-between">
            <h2 className="text-[14px] font-semibold">Inventory</h2>
            <div className="flex items-center gap-3">
              {lowStockCount > 0 && (
                <span className="text-[11px] font-medium text-danger">{lowStockCount} low</span>
              )}
              <span className="text-[11px] text-subtle">{inventory.length} items</span>
            </div>
          </div>
          {inventory.length === 0 ? (
            <EmptyState message="No items yet — use the AI Chat to add your first item." />
          ) : (
            <div className="space-y-0.5">
              {inventory.map((item) => {
                const maxRef = Math.max(item.minStock * 3, item.currentStock, 1);
                const pct = Math.min(100, (item.currentStock / maxRef) * 100);
                return (
                  <div key={item.id} className="row-hover -mx-2 flex items-center justify-between rounded-md px-2 py-2">
                    <div className="flex items-center gap-2.5">
                      <span className={`h-1.5 w-1.5 rounded-full ${item.isLow ? "bg-danger" : "bg-border"}`} />
                      <span className={`text-[13px] ${item.isLow ? "font-medium" : ""}`}>{item.name}</span>
                    </div>
                    <div className="flex items-center gap-3">
                      <div className="hidden w-16 sm:block">
                        <div className="stock-bar">
                          <div
                            className={`stock-bar-fill ${item.isLow ? "bg-danger" : "bg-muted"}`}
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                      </div>
                      <span className={`w-10 text-right font-mono text-[13px] tabular-nums ${item.isLow ? "font-semibold text-danger" : "text-muted"}`}>
                        {item.currentStock}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* Credit */}
        <section className="border-b border-border py-6 sm:py-8 lg:col-span-3 lg:border-b-0 lg:border-r lg:px-8">
          <div className="mb-4 flex items-baseline justify-between">
            <h2 className="text-[14px] font-semibold">Credit</h2>
            {totalUdhar > 0 && (
              <span className="font-mono text-[12px] font-medium text-danger">{formatINR(totalUdhar)}</span>
            )}
          </div>
          {ledger.length === 0 ? (
            <EmptyState message="No credit entries yet." />
          ) : (
            <div className="space-y-4">
              {ledger.map((party) => (
                <div key={party.id}>
                  <div className="flex items-center justify-between">
                    <span className="text-[13px] font-medium">{party.name}</span>
                    <span className={`font-mono text-[13px] tabular-nums font-semibold ${party.balance > 0 ? "text-danger" : "text-success"}`}>
                      {formatINR(Math.abs(party.balance))}
                    </span>
                  </div>
                  {party.recentEntries.slice(0, 2).map((e, i) => (
                    <p key={i} className="text-[11px] text-muted mt-0.5">
                      {e.amount > 0 ? "+" : "−"}{formatINR(Math.abs(e.amount))}
                      {e.note ? ` — ${e.note}` : ""}
                      <span className="ml-1.5 text-subtle">{formatDateShort(e.ts)}</span>
                    </p>
                  ))}
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Activity */}
        <section className="py-6 sm:py-8 lg:col-span-4 lg:pl-8">
          <div className="mb-4 flex items-baseline justify-between">
            <h2 className="text-[14px] font-semibold">Activity</h2>
            <span className="text-[11px] text-subtle">{recentTxns.length} transactions</span>
          </div>
          {recentTxns.length === 0 ? (
            <EmptyState message="No activity yet — record a sale via AI Chat." />
          ) : (
            <div className="space-y-0.5">
              {recentTxns.map((txn) => (
                <div key={txn.id} className="row-hover -mx-2 flex items-center justify-between rounded-md px-2 py-2">
                  <div className="flex items-center gap-2.5">
                    <span className={`h-1.5 w-1.5 rounded-full ${txn.type === "SALE" ? "bg-foreground" : "bg-success"}`} />
                    <div>
                      <span className="text-[13px]">{txn.itemName}</span>
                      <span className="ml-2 text-[11px] text-subtle">{formatDateShort(txn.ts)}</span>
                    </div>
                  </div>
                  <span className={`font-mono text-[13px] tabular-nums ${txn.type === "SALE" ? "text-muted" : "font-medium text-success"}`}>
                    {txn.type === "SALE" ? `−${txn.qty}` : `+${txn.qty}`}
                  </span>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </>
  );
}

// ── Chat Tab ─────────────────────────────────────────────────────────────────

function ChatTab() {
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      role: "assistant",
      content: "Namaste! Main aapka Kirana Copilot hoon. Sales, inventory, udhar — sab manage kar sakte hain. Kya chahiye?",
    },
  ]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [recording, setRecording] = useState(false);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const bottomRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  async function send() {
    const text = input.trim();
    if (!text || loading) return;
    setInput("");
    setMessages((m) => [...m, { role: "user", content: text }]);
    setLoading(true);

    try {
      const res = await fetch("/api/web/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message: text }),
      });
      const data = await res.json();
      const replyText = data.reply || data.error || "Error";
      setMessages((m) => [...m, { role: "assistant", content: replyText }]);

      // Play Murf TTS audio if available
      if (data.audioBase64) {
        try {
          const binary = atob(data.audioBase64);
          const bytes = new Uint8Array(binary.length);
          for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
          const blob = new Blob([bytes], { type: "audio/mpeg" });
          const url = URL.createObjectURL(blob);
          const audio = new Audio(url);
          audio.play().catch(() => {});
          audio.onended = () => URL.revokeObjectURL(url);
        } catch { /* ignore audio errors */ }
      }
    } catch {
      setMessages((m) => [...m, { role: "assistant", content: "Network error. Please try again." }]);
    } finally {
      setLoading(false);
    }
  }

  async function toggleRecording() {
    if (recording) {
      // Stop recording
      mediaRecorderRef.current?.stop();
      setRecording(false);
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mimeType = MediaRecorder.isTypeSupported("audio/webm") ? "audio/webm" : "audio/mp4";
      const recorder = new MediaRecorder(stream, { mimeType });
      chunksRef.current = [];

      recorder.ondataavailable = (e) => {
        if (e.data.size > 0) chunksRef.current.push(e.data);
      };

      recorder.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        const blob = new Blob(chunksRef.current, { type: mimeType });
        const formData = new FormData();
        formData.append("audio", blob, `recording.${mimeType.split("/")[1]}`);

        setLoading(true);
        try {
          const res = await fetch("/api/web/stt", { method: "POST", body: formData });
          const data = await res.json();
          if (data.text) {
            // Auto-send immediately without review
            const text = data.text.trim();
            setMessages((m) => [...m, { role: "user", content: text }]);

            const chatRes = await fetch("/api/web/chat", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ message: text }),
            });
            const chatData = await chatRes.json();
            const replyText = chatData.reply || chatData.error || "Error";
            setMessages((m) => [...m, { role: "assistant", content: replyText }]);

            if (chatData.audioBase64) {
              try {
                const binary = atob(chatData.audioBase64);
                const bytes = new Uint8Array(binary.length);
                for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
                const audioBlob = new Blob([bytes], { type: "audio/mpeg" });
                const url = URL.createObjectURL(audioBlob);
                const audio = new Audio(url);
                audio.play().catch(() => {});
                audio.onended = () => URL.revokeObjectURL(url);
              } catch { /* ignore */ }
            }
          }
        } catch { /* ignore */ }
        setLoading(false);
      };

      recorder.start();
      mediaRecorderRef.current = recorder;
      setRecording(true);
    } catch {
      alert("Microphone access denied. Please allow mic access and try again.");
    }
  }

  return (
    <div className="flex flex-col" style={{ height: "calc(100vh - 280px)", minHeight: "400px" }}>
      <p className="mb-3 text-[12px] text-muted">
        Same AI as the Telegram bot — type or speak in Hindi, English, or Hinglish. Voice replies powered by Murf AI.
      </p>

      {/* Messages */}
      <div className="flex-1 overflow-y-auto rounded-lg border border-border bg-surface p-4 space-y-3">
        {messages.map((msg, i) => (
          <div key={i} className={`flex ${msg.role === "user" ? "justify-end" : "justify-start"}`}>
            <div
              className={`max-w-[80%] rounded-lg px-3.5 py-2.5 text-[13px] leading-relaxed whitespace-pre-wrap ${
                msg.role === "user"
                  ? "bg-accent text-background"
                  : "bg-surface-raised text-foreground"
              }`}
            >
              {msg.content}
            </div>
          </div>
        ))}
        {loading && (
          <div className="flex justify-start">
            <div className="rounded-lg bg-surface-raised px-3.5 py-2.5 text-[13px] text-muted">
              <span className="animate-pulse">Thinking...</span>
            </div>
          </div>
        )}
        <div ref={bottomRef} />
      </div>

      {/* Input row */}
      <div className="mt-3 flex gap-2">
        {/* Mic button */}
        <button
          onClick={toggleRecording}
          disabled={loading}
          title={recording ? "Stop recording" : "Record voice"}
          className={`flex-shrink-0 rounded-lg border px-3 py-2.5 text-[13px] transition-colors disabled:opacity-40 ${
            recording
              ? "border-danger bg-danger text-background animate-pulse"
              : "border-border text-muted hover:text-foreground"
          }`}
        >
          {recording ? "⏹" : "🎤"}
        </button>

        <input
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && !e.shiftKey && send()}
          placeholder={recording ? "Recording... click ⏹ to stop & send" : "Maggi 10 biki 300 mein..."}
          disabled={loading || recording}
          className="flex-1 rounded-lg border border-border bg-surface px-4 py-2.5 text-[13px] placeholder:text-subtle focus:border-accent focus:outline-none disabled:opacity-50"
        />
        <button
          onClick={send}
          disabled={loading || !input.trim() || recording}
          className="rounded-lg bg-accent px-4 py-2.5 text-[13px] font-semibold text-background transition-opacity hover:opacity-90 disabled:opacity-40"
        >
          Send
        </button>
      </div>
    </div>
  );
}

// ── Analytics Tab ─────────────────────────────────────────────────────────────

function AnalyticsTab() {
  const [days, setDays] = useState(7);
  const [data, setData] = useState<AnalyticsData | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setLoading(true);
    fetch(`/api/web/analytics?days=${days}`)
      .then((r) => r.json())
      .then((d) => { setData(d); setLoading(false); })
      .catch(() => setLoading(false));
  }, [days]);

  if (loading) {
    return <div className="py-16 text-center text-[13px] text-muted animate-pulse">Loading analytics...</div>;
  }
  if (!data) {
    return <div className="py-16 text-center text-[13px] text-muted">Failed to load analytics.</div>;
  }

  const maxRevenue = Math.max(...data.daily.map((d) => d.revenue), 1);

  return (
    <div className="space-y-10">
      {/* Period selector */}
      <div className="flex items-center gap-2">
        {[7, 14, 30].map((d) => (
          <button
            key={d}
            onClick={() => setDays(d)}
            className={`rounded-md px-3 py-1.5 text-[12px] font-medium transition-colors ${
              days === d
                ? "bg-accent text-background"
                : "border border-border text-muted hover:text-foreground"
            }`}
          >
            {d}d
          </button>
        ))}
      </div>

      {/* Revenue chart */}
      <div>
        <h3 className="mb-4 text-[13px] font-semibold">Daily Revenue</h3>
        <div className="flex items-end gap-1.5 h-32">
          {data.daily.map((d) => (
            <div key={d.date} className="flex flex-1 flex-col items-center gap-1">
              <div
                className="w-full rounded-t bg-accent opacity-80 transition-all"
                style={{ height: `${(d.revenue / maxRevenue) * 100}%`, minHeight: d.revenue > 0 ? "4px" : "0" }}
                title={`${d.date}: ${formatINR(d.revenue)}`}
              />
              <span className="text-[9px] text-subtle rotate-45 origin-left hidden sm:block">
                {d.date.slice(5)}
              </span>
            </div>
          ))}
        </div>
        <div className="mt-2 flex justify-between text-[10px] text-subtle">
          <span>{data.daily[0]?.date}</span>
          <span>{data.daily[data.daily.length - 1]?.date}</span>
        </div>
      </div>

      <div className="grid gap-8 sm:grid-cols-2">
        {/* Top items */}
        <div>
          <h3 className="mb-4 text-[13px] font-semibold">Top Selling Items</h3>
          {data.topItems.length === 0 ? (
            <p className="text-[12px] text-muted">No sales data yet.</p>
          ) : (
            <div className="space-y-2.5">
              {data.topItems.map((item) => (
                <div key={item.name} className="flex items-center justify-between">
                  <span className="text-[13px]">{item.name}</span>
                  <div className="flex items-center gap-3">
                    <span className="text-[12px] text-muted">{item.qty} units</span>
                    <span className="font-mono text-[12px] font-medium">{formatINR(item.revenue)}</span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Top debtors */}
        <div>
          <h3 className="mb-4 text-[13px] font-semibold">Top Debtors</h3>
          {data.topDebtors.length === 0 ? (
            <p className="text-[12px] text-muted">No outstanding credit.</p>
          ) : (
            <div className="space-y-2.5">
              {data.topDebtors.map((d) => (
                <div key={d.name} className="flex items-center justify-between">
                  <span className="text-[13px]">{d.name}</span>
                  <span className="font-mono text-[13px] font-semibold text-danger">{formatINR(d.balance)}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Summary stats */}
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
        <StatCard
          label={`${days}d Revenue`}
          value={formatINR(data.daily.reduce((s, d) => s + d.revenue, 0))}
        />
        <StatCard
          label={`${days}d Sales`}
          value={String(data.daily.reduce((s, d) => s + d.salesQty, 0))}
        />
        <StatCard
          label={`${days}d Udhar`}
          value={formatINR(data.daily.reduce((s, d) => s + d.newUdhar, 0))}
        />
        <StatCard
          label={`${days}d Collected`}
          value={formatINR(data.daily.reduce((s, d) => s + d.paymentsReceived, 0))}
        />
      </div>
    </div>
  );
}

// ── Helpers ───────────────────────────────────────────────────────────────────

function MetricCard({ label, value, sub, warn }: { label: string; value: string; sub?: string; warn?: boolean }) {
  return (
    <div className="rounded-lg border border-border bg-surface px-4 py-3.5">
      <p className="text-[11px] font-medium uppercase tracking-[0.1em] text-muted">{label}</p>
      <p className={`mt-1 font-mono text-[24px] font-bold tabular-nums tracking-tight ${warn ? "text-danger" : "text-foreground"}`}>
        {value}
      </p>
      {sub && <p className="mt-0.5 text-[11px] text-subtle">{sub}</p>}
    </div>
  );
}

function StatCard({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-lg border border-border bg-surface px-4 py-3">
      <p className="text-[11px] text-muted">{label}</p>
      <p className="mt-1 font-mono text-[18px] font-bold tabular-nums">{value}</p>
    </div>
  );
}

function EmptyState({ message }: { message: string }) {
  return (
    <div className="flex items-center justify-center py-12">
      <p className="max-w-[200px] text-center text-[12px] leading-relaxed text-muted">{message}</p>
    </div>
  );
}

function formatINR(n: number) {
  if (n === 0) return "₹0";
  return `₹${n.toLocaleString("en-IN")}`;
}

function formatDateShort(ts: string) {
  return new Date(ts).toLocaleDateString("en-IN", { day: "numeric", month: "short" });
}
