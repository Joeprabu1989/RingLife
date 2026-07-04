import React, { useEffect, useMemo, useState } from "react";
import { LineChart, Line, XAxis, YAxis, Tooltip, CartesianGrid, ResponsiveContainer, ReferenceArea, Legend } from "recharts";
import { Activity, Loader2 } from "lucide-react";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Button } from "@/components/ui/button";
import { api } from "@/api";

const METRICS = [
  { key: "hr", label: "Heart rate", unit: "bpm", color: "#EF4444" },
  { key: "spo2", label: "SpO₂", unit: "%", color: "#2563EB" },
  { key: "bp_sys", label: "BP Systolic", unit: "mmHg", color: "#F59E0B" },
  { key: "temp", label: "Temperature", unit: "°C", color: "#10B981" },
];

const RANGES = [
  { key: "24h", label: "24 h", hours: 24 },
  { key: "7d", label: "7 days", hours: 24 * 7 },
  { key: "30d", label: "30 days", hours: 24 * 30 },
];

function fmtTime(iso, hours) {
  const d = new Date(iso);
  if (hours <= 24) return d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
  return d.toLocaleDateString([], { month: "short", day: "numeric" });
}

export default function VitalsHistory() {
  const [range, setRange] = useState("24h");
  const [metric, setMetric] = useState("hr");
  const [rows, setRows] = useState([]);
  const [thresholds, setThresholds] = useState({});
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    (async () => {
      try {
        const [{ data: history }, { data: latest }] = await Promise.all([
          api.get("/vitals/history", { params: { limit: 500 } }),
          api.get("/vitals/latest"),
        ]);
        if (cancelled) return;
        setThresholds(latest?.thresholds || {});
        // Return history is newest-first; reverse to oldest-first for chart
        setRows([...history].reverse());
      } catch { /* ignore */ }
      finally { if (!cancelled) setLoading(false); }
    })();
    return () => { cancelled = true; };
  }, []);

  const hours = RANGES.find((r) => r.key === range).hours;
  const cutoff = useMemo(() => Date.now() - hours * 3600 * 1000, [hours]);

  const data = useMemo(() => {
    return rows
      .filter((r) => new Date(r.created_at).getTime() >= cutoff && r[metric] != null)
      .map((r) => ({
        t: r.created_at,
        tLabel: fmtTime(r.created_at, hours),
        value: Number(r[metric]),
      }));
  }, [rows, cutoff, metric, hours]);

  const t = thresholds[metric];
  const active = METRICS.find((m) => m.key === metric);
  const emit = async () => {
    setLoading(true);
    try {
      // Generate a burst of 12 demo readings to make the chart pop
      for (let i = 0; i < 12; i++) {
        await api.post("/vitals/simulate");
      }
      const { data } = await api.get("/vitals/history", { params: { limit: 500 } });
      setRows([...data].reverse());
    } finally { setLoading(false); }
  };

  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-6 md:p-8" data-testid="vitals-history">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 text-xs uppercase tracking-widest font-semibold text-blue-700">
            <Activity className="h-3.5 w-3.5" /> History
          </div>
          <h3 className="mt-1 text-2xl md:text-3xl font-bold text-slate-900 tracking-tight" style={{ fontFamily: "Manrope" }}>
            {active.label} trend
          </h3>
          {t && (
            <div className="mt-1 text-sm text-slate-500">
              Normal band: <span className="font-semibold text-slate-700">{t.low}–{t.high} {t.unit}</span>
              {" · "}critical below {t.critical_low} or above {t.critical_high}
            </div>
          )}
        </div>

        <div className="flex flex-wrap gap-2">
          <Tabs value={range} onValueChange={setRange}>
            <TabsList className="rounded-full p-1 bg-slate-100">
              {RANGES.map((r) => (
                <TabsTrigger key={r.key} value={r.key} className="rounded-full px-4 h-8 text-xs" data-testid={`history-range-${r.key}`}>
                  {r.label}
                </TabsTrigger>
              ))}
            </TabsList>
          </Tabs>
          <Button onClick={emit} disabled={loading} variant="outline" className="h-9 rounded-full border-slate-300 px-4 text-xs" data-testid="history-fill-demo">
            {loading ? <Loader2 className="h-3.5 w-3.5 animate-spin mr-1" /> : null} Fill demo data
          </Button>
        </div>
      </div>

      <div className="mt-5 flex flex-wrap gap-2">
        {METRICS.map((m) => (
          <button
            key={m.key}
            type="button"
            onClick={() => setMetric(m.key)}
            data-testid={`history-metric-${m.key}`}
            className={
              "rounded-full px-3.5 py-1.5 text-xs font-semibold border transition-colors " +
              (metric === m.key
                ? "bg-slate-900 text-white border-slate-900"
                : "bg-white text-slate-700 border-slate-300 hover:bg-slate-50")
            }
          >
            <span className="inline-block h-2 w-2 rounded-full mr-1.5 align-middle" style={{ background: m.color }} />
            {m.label}
          </button>
        ))}
      </div>

      <div className="mt-6 h-72">
        {data.length === 0 ? (
          <div className="h-full grid place-items-center rounded-xl border border-dashed border-slate-200 bg-slate-50 text-slate-500 text-sm">
            {loading ? "Loading…" : "No readings in this range yet — try Fill demo data."}
          </div>
        ) : (
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={data} margin={{ top: 10, right: 20, left: 0, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
              <XAxis dataKey="tLabel" tick={{ fontSize: 11, fill: "#64748B" }} interval="preserveStartEnd" />
              <YAxis tick={{ fontSize: 11, fill: "#64748B" }} domain={["auto", "auto"]} />
              <Tooltip
                contentStyle={{ borderRadius: 12, borderColor: "#E2E8F0", fontSize: 12 }}
                formatter={(v) => [`${v} ${active.unit}`, active.label]}
                labelStyle={{ color: "#0F172A", fontWeight: 600 }}
              />
              {t && (
                <ReferenceArea y1={t.low} y2={t.high} strokeOpacity={0} fill="#10B981" fillOpacity={0.08} />
              )}
              <Line
                type="monotone"
                dataKey="value"
                stroke={active.color}
                strokeWidth={2.5}
                dot={{ r: 2.5 }}
                activeDot={{ r: 5 }}
                isAnimationActive={false}
              />
            </LineChart>
          </ResponsiveContainer>
        )}
      </div>

      <div className="mt-4 flex flex-wrap gap-3 text-xs text-slate-500">
        <div className="inline-flex items-center gap-1.5">
          <span className="inline-block h-2 w-3 rounded-sm" style={{ background: "#10B98120" }} />
          Normal band
        </div>
        <div>{data.length} readings in {RANGES.find((r) => r.key === range).label}</div>
      </div>
    </div>
  );
}
