"use client";

import { useState, useEffect } from "react";

interface DailyRow {
  date: string;
  revenue: number;
  salesQty: number;
  newUdhar: number;
  paymentsReceived: number;
}

interface AnalyticsData {
  daily: DailyRow[];
  topItems: { name: string; qty: number; revenue: number }[];
  topDebtors: { name: string; balance: number }[];
}

export function Analytics() {
  const [data, setData] = useState<AnalyticsData | null>(null);
  const [days, setDays] = useState(7);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setLoading(true);
    fetch(`/api/analytics?days=${days}`)
      .then((r) => r.json())
      .then((d) => { setData(d); setLoading(false); })
      .catch(() => setLoading(false));
  }, [days]);

  if (loading) {
    return (
      <div className="flex items-center justify-center py-20 text-[13px] text-muted">
        Loading analytics...
      </div>
    );
  }

  if (!data) return null;

  const maxRevenue = Math.max(...data.daily.map((d) => d.revenue), 1);
  const maxQty = Math.max(...data.daily.map((d) => d.salesQty), 1);
  const maxDebt = Math.max(...data.topDebtors.map((d) => d.balance), 1);
  const maxItemQty = Math.max(...data.topItems.map((i) => i.qty), 1);

  const totalRevenue = data.daily.reduce((s, d) => s + d.revenue, 0);
  const totalSales = data.daily.reduce((s, d) => s + d.salesQty, 0);
  const totalUdhar = data.daily.reduce((s, d) => s + d.newUdhar, 0);
  const totalCollected = data.daily.reduce((s, d) => s + d.paymentsReceived, 0);

  return (
    <div className="space-y-8">
      {/* Range selector */}
      <div className="flex items-center gap-2">
        {[7, 14, 30].map((d) => (
          <button
            key={d}
            onClick={() => setDays(d)}
            className={`rounded-md px-3 py-1.5 text-[12px] font-medium transition-colors ${
              days === d
                ? "bg-accent text-background"
                : "bg-surface-raised text-muted hover:text-foreground"
            }`}
          >
            {d}d
          </button>
        ))}
        <span className="ml-2 text-[11px] text-subtle">Last {days} days</span>
      </div>

      {/* Summary totals */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <StatCard label="Revenue" value={formatINR(totalRevenue)} />
        <StatCard label="Items Sold" value={String(totalSales)} />
        <StatCard label="New Udhar" value={formatINR(totalUdhar)} warn={totalUdhar > 0} />
        <StatCard label="Collected" value={formatINR(totalCollected)} />
      </div>

      {/* Revenue chart */}
      <div>
        <p className="mb-3 text-[12px] font-medium uppercase tracking-[0.1em] text-muted">
          Daily Revenue
        </p>
        <div className="flex items-end gap-1.5 h-28">
          {data.daily.map((d) => (
            <div key={d.date} className="flex flex-1 flex-col items-center gap-1">
              <div className="w-full flex items-end justify-center" style={{ height: "88px" }}>
                <div
                  className="w-full rounded-t bg-accent transition-all"
                  style={{ height: `${Math.max(4, (d.revenue / maxRevenue) * 88)}px` }}
                  title={`₹${d.revenue}`}
                />
              </div>
              <span className="text-[9px] text-subtle">
                {new Date(d.date + "T00:00:00").toLocaleDateString("en-IN", { day: "numeric", month: "short" })}
              </span>
            </div>
          ))}
        </div>
      </div>

      {/* Sales qty chart */}
      <div>
        <p className="mb-3 text-[12px] font-medium uppercase tracking-[0.1em] text-muted">
          Items Sold per Day
        </p>
        <div className="flex items-end gap-1.5 h-20">
          {data.daily.map((d) => (
            <div key={d.date} className="flex flex-1 flex-col items-center gap-1">
              <div className="w-full flex items-end justify-center" style={{ height: "64px" }}>
                <div
                  className="w-full rounded-t bg-muted transition-all"
                  style={{ height: `${Math.max(4, (d.salesQty / maxQty) * 64)}px` }}
                  title={`${d.salesQty} items`}
                />
              </div>
              <span className="text-[9px] text-subtle">
                {new Date(d.date + "T00:00:00").toLocaleDateString("en-IN", { day: "numeric", month: "short" })}
              </span>
            </div>
          ))}
        </div>
      </div>

      <div className="grid gap-8 sm:grid-cols-2">
        {/* Top items */}
        <div>
          <p className="mb-3 text-[12px] font-medium uppercase tracking-[0.1em] text-muted">
            Top Selling Items
          </p>
          {data.topItems.length === 0 ? (
            <p className="text-[12px] text-subtle">No sales yet</p>
          ) : (
            <div className="space-y-2.5">
              {data.topItems.map((item) => (
                <div key={item.name}>
                  <div className="mb-1 flex justify-between text-[12px]">
                    <span className="font-medium">{item.name}</span>
                    <span className="text-muted">{item.qty} sold · {formatINR(item.revenue)}</span>
                  </div>
                  <div className="h-1.5 rounded-full bg-surface-raised overflow-hidden">
                    <div
                      className="h-full rounded-full bg-accent"
                      style={{ width: `${(item.qty / maxItemQty) * 100}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Top debtors */}
        <div>
          <p className="mb-3 text-[12px] font-medium uppercase tracking-[0.1em] text-muted">
            Highest Pending Udhar
          </p>
          {data.topDebtors.length === 0 ? (
            <p className="text-[12px] text-subtle">No outstanding credit</p>
          ) : (
            <div className="space-y-2.5">
              {data.topDebtors.map((d) => (
                <div key={d.name}>
                  <div className="mb-1 flex justify-between text-[12px]">
                    <span className="font-medium">{d.name}</span>
                    <span className="font-mono font-semibold text-danger">{formatINR(d.balance)}</span>
                  </div>
                  <div className="h-1.5 rounded-full bg-surface-raised overflow-hidden">
                    <div
                      className="h-full rounded-full bg-danger"
                      style={{ width: `${(d.balance / maxDebt) * 100}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function StatCard({ label, value, warn }: { label: string; value: string; warn?: boolean }) {
  return (
    <div className="rounded-lg border border-border bg-surface px-3.5 py-3">
      <p className="text-[10px] font-medium uppercase tracking-[0.1em] text-muted">{label}</p>
      <p className={`mt-1 font-mono text-[20px] font-bold tabular-nums ${warn ? "text-danger" : "text-foreground"}`}>
        {value}
      </p>
    </div>
  );
}

function formatINR(n: number) {
  if (n === 0) return "₹0";
  return `₹${n.toLocaleString("en-IN")}`;
}
