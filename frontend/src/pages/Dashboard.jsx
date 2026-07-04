import React, { useCallback, useEffect, useMemo, useState } from "react";
import { HeartPulse, Droplets, Gauge, Thermometer, Footprints, Moon, Zap, Bell, RefreshCcw, Loader2 } from "lucide-react";
import Header from "@/components/Header";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { toast } from "sonner";
import VitalCard from "@/components/VitalCard";
import VitalsHistory from "@/components/VitalsHistory";
import ChildDashboard from "@/components/dashboards/ChildDashboard";
import WomanDashboard from "@/components/dashboards/WomanDashboard";
import AgedDashboard from "@/components/dashboards/AgedDashboard";
import { api } from "@/api";
import { useAuth } from "@/auth";

export default function Dashboard() {
  const { user } = useAuth();
  const [latest, setLatest] = useState(null);
  const [thresholds, setThresholds] = useState({});
  const [alerts, setAlerts] = useState([]);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      const [{ data: v }, { data: a }] = await Promise.all([
        api.get("/vitals/latest"),
        api.get("/alerts"),
      ]);
      setLatest(v.latest || null);
      setThresholds(v.thresholds || {});
      setAlerts(a);
    } catch { /* ignore */ }
  }, []);

  useEffect(() => {
    load();
    const t = setInterval(load, 5000);
    return () => clearInterval(t);
  }, [load]);

  const simulate = async () => {
    setBusy(true);
    try {
      await api.post("/vitals/simulate");
      await load();
    } catch (e) {
      toast.error("Simulate failed");
    } finally {
      setBusy(false);
    }
  };

  const s = latest?.status || {};

  const range = (m) => {
    const t = thresholds[m];
    if (!t) return null;
    return `${t.low}–${t.high} ${t.unit}`;
  };

  const cat = user?.category;
  const CategoryDash = { child: ChildDashboard, woman: WomanDashboard, aged: AgedDashboard }[cat];

  return (
    <div className="min-h-screen bg-slate-50">
      <Header />
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-8 md:py-12">

        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 text-xs uppercase tracking-widest font-semibold text-blue-700">
              Live dashboard
              {cat && <Badge className="rounded-full bg-blue-100 text-blue-800 border-blue-200 hover:bg-blue-100">{cat}</Badge>}
            </div>
            <h1 className="mt-2 text-3xl md:text-4xl font-extrabold text-slate-900 tracking-tight" style={{ fontFamily: "Manrope" }}>
              Hi {user?.name || user?.user_id}, here's the pulse.
            </h1>
            {latest && (
              <div className="mt-1 text-sm text-slate-500">
                Last reading {new Date(latest.created_at).toLocaleTimeString()}
              </div>
            )}
          </div>
          <div className="flex gap-2">
            <Button variant="outline" onClick={load} className="h-12 rounded-xl border-slate-300" data-testid="dashboard-refresh-btn">
              <RefreshCcw className="h-4 w-4 mr-2" /> Refresh
            </Button>
            <Button onClick={simulate} disabled={busy} className="h-12 rounded-xl bg-blue-600 hover:bg-blue-700" data-testid="dashboard-simulate-btn">
              {busy ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : <Zap className="h-4 w-4 mr-2" />}
              Simulate reading
            </Button>
          </div>
        </div>

        <Tabs defaultValue="vitals" className="mt-8">
          <TabsList className="rounded-full p-1 bg-slate-100">
            <TabsTrigger value="vitals" className="rounded-full px-5 h-9" data-testid="dashboard-tab-vitals">Vitals</TabsTrigger>
            <TabsTrigger value="history" className="rounded-full px-5 h-9" data-testid="dashboard-tab-history">History</TabsTrigger>
            <TabsTrigger value="category" className="rounded-full px-5 h-9" data-testid="dashboard-tab-category">
              {cat ? cat[0].toUpperCase() + cat.slice(1) : "Category"} features
            </TabsTrigger>
            <TabsTrigger value="alerts" className="rounded-full px-5 h-9" data-testid="dashboard-tab-alerts">
              Alerts {alerts.filter((a) => !a.acknowledged).length > 0 && (
                <span className="ml-2 rounded-full bg-red-500 text-white text-[10px] font-bold px-1.5 py-0.5">
                  {alerts.filter((a) => !a.acknowledged).length}
                </span>
              )}
            </TabsTrigger>
          </TabsList>

          <TabsContent value="vitals" className="mt-6">
            <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4 md:gap-6">
              <VitalCard label="Heart rate" value={latest?.hr} unit="bpm" status={s.hr} Icon={HeartPulse} range={range("hr")} testId="vital-hr" />
              <VitalCard label="SpO₂" value={latest?.spo2} unit="%" status={s.spo2} Icon={Droplets} range={range("spo2")} testId="vital-spo2" />
              <VitalCard label="Blood pressure" value={latest?.bp_sys && latest?.bp_dia ? `${Math.round(latest.bp_sys)}/${Math.round(latest.bp_dia)}` : "—"} unit="mmHg" status={s.bp_sys === "critical" || s.bp_dia === "critical" ? "critical" : (s.bp_sys === "warning" || s.bp_dia === "warning" ? "warning" : s.bp_sys || s.bp_dia || "unknown")} Icon={Gauge} range={`${thresholds.bp_sys?.low || 90}/${thresholds.bp_dia?.low || 60}–${thresholds.bp_sys?.high || 130}/${thresholds.bp_dia?.high || 85}`} testId="vital-bp" />
              <VitalCard label="Temperature" value={latest?.temp} unit="°C" status={s.temp} Icon={Thermometer} range={range("temp")} testId="vital-temp" />
              <VitalCard label="Steps" value={latest?.steps} unit="today" status="normal" Icon={Footprints} testId="vital-steps" />
              <VitalCard label="Sleep" value={latest?.sleep_hours} unit="hrs" status="normal" Icon={Moon} testId="vital-sleep" />
              {cat === "aged" && (
                <VitalCard label="Blood sugar" value={latest?.sugar} unit="mg/dL" status={s.sugar} Icon={Droplets} range={range("sugar")} testId="vital-sugar" />
              )}
            </div>

            {!latest && (
              <div className="mt-8 rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center text-slate-500">
                No readings yet. Tap "Simulate reading" to populate demo data from the ring feed.
              </div>
            )}
          </TabsContent>

          <TabsContent value="history" className="mt-6">
            <VitalsHistory />
          </TabsContent>

          <TabsContent value="category" className="mt-6">
            {CategoryDash ? <CategoryDash latest={latest} onChanged={load} /> : (
              <div className="rounded-2xl border border-slate-200 bg-white p-8 text-slate-500">Select a category first.</div>
            )}
          </TabsContent>

          <TabsContent value="alerts" className="mt-6 space-y-3">
            {alerts.length === 0 && (
              <div className="rounded-2xl border border-slate-200 bg-white p-8 text-slate-500 text-center">
                No alerts. Everything looks calm.
              </div>
            )}
            {alerts.map((a) => (
              <div key={a.id} className={
                "rounded-2xl border p-4 flex items-start gap-3 " +
                (a.severity === "critical" ? "bg-red-50 border-red-200" : a.severity === "warning" ? "bg-amber-50 border-amber-200" : "bg-white border-slate-200")
              } data-testid={`alert-row-${a.id}`}>
                <div className={
                  "grid place-items-center h-10 w-10 rounded-xl " +
                  (a.severity === "critical" ? "bg-red-100 text-red-700" : a.severity === "warning" ? "bg-amber-100 text-amber-800" : "bg-slate-100 text-slate-700")
                }>
                  <Bell className="h-4 w-4" />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="font-semibold text-slate-900">{a.message}</div>
                  <div className="text-xs text-slate-500 mt-0.5">
                    {new Date(a.created_at).toLocaleString()} · <span className="uppercase tracking-widest">{a.severity}</span>
                    {a.acknowledged && <span className="ml-2 text-emerald-700">acknowledged</span>}
                  </div>
                </div>
                {!a.acknowledged && (
                  <Button variant="outline" size="sm" className="rounded-xl" onClick={async () => { await api.post(`/alerts/${a.id}/ack`); load(); }} data-testid={`alert-ack-${a.id}`}>
                    Acknowledge
                  </Button>
                )}
              </div>
            ))}
          </TabsContent>
        </Tabs>
      </div>
    </div>
  );
}
