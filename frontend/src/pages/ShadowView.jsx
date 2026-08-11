import React, { useCallback, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import axios from "axios";
import { AlertTriangle, Bell, Droplets, Eye, HeartPulse, Loader2, LogOut, Pill, Radio, RefreshCcw, Shield, Siren, Thermometer, Footprints } from "lucide-react";
import Logo from "@/components/Logo";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import GoogleMap from "@/components/GoogleMap";
import { API } from "@/api";

/** Read-only shadow-viewer dashboard.
 *  - Reads shadow_token from localStorage (set by /shadow-invite).
 *  - Zero write buttons anywhere. Big "VIEW ONLY" ribbon on top. */
export default function ShadowView() {
  const nav = useNavigate();
  const [data, setData] = useState(null);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    const token = localStorage.getItem("ringlife_shadow_token");
    if (!token) { nav("/", { replace: true }); return; }
    try {
      const { data } = await axios.get(`${API}/shadow-view/dashboard`, { headers: { Authorization: `Bearer ${token}` } });
      setData(data);
      setError("");
    } catch (e) {
      const s = e?.response?.status;
      if (s === 401) {
        localStorage.removeItem("ringlife_shadow_token");
        nav("/", { replace: true });
        return;
      }
      setError(e?.response?.data?.detail || "Could not load dashboard");
    }
  }, [nav]);

  useEffect(() => { load(); const t = setInterval(load, 8000); return () => clearInterval(t); }, [load]);

  const signOut = () => {
    localStorage.removeItem("ringlife_shadow_token");
    localStorage.removeItem("ringlife_shadow_name");
    nav("/", { replace: true });
  };

  if (!data) {
    return (
      <div className="min-h-screen grid place-items-center bg-slate-50 text-slate-500">
        {error ? <div className="text-red-700">{error}</div> : <div className="flex items-center gap-2"><Loader2 className="h-4 w-4 animate-spin" /> Loading…</div>}
      </div>
    );
  }

  const v = data.vitals || {};
  const emerg = data.emergency_meds || [];
  const daily = (data.meds || []).filter((m) => !m.is_emergency);
  const s = v.status || {};

  return (
    <div className="min-h-screen bg-slate-50">
      {/* Top read-only ribbon */}
      <div className="bg-amber-100 border-b border-amber-300 text-amber-900 text-sm text-center py-2 font-semibold flex items-center justify-center gap-1.5" data-testid="shadow-view-ribbon">
        <Eye className="h-4 w-4" /> Read-only shadow view — you cannot change anything
      </div>

      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between">
          <Logo />
          <Button variant="outline" onClick={signOut} className="h-10 rounded-xl border-slate-300" data-testid="shadow-view-signout">
            <LogOut className="h-4 w-4 mr-2" /> Leave
          </Button>
        </div>
      </header>

      <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8 py-8 md:py-10">
        <div className="flex items-start justify-between flex-wrap gap-3">
          <div>
            <div className="text-xs uppercase tracking-widest font-semibold text-blue-700">Watching over</div>
            <h1 className="mt-1 text-3xl md:text-4xl font-extrabold text-slate-900 tracking-tight" style={{ fontFamily: "Manrope" }}>
              {data.primary?.name}
            </h1>
            <div className="mt-1 text-sm text-slate-500 flex items-center gap-1.5 flex-wrap">
              {data.primary?.age && <Badge className="rounded-full bg-slate-100 text-slate-700 border-slate-200 hover:bg-slate-100">{data.primary.age}y</Badge>}
              {data.primary?.gender && <Badge className="rounded-full bg-slate-100 text-slate-700 border-slate-200 hover:bg-slate-100">{data.primary.gender}</Badge>}
              {data.primary?.blood_group && <Badge className="rounded-full bg-red-50 text-red-800 border-red-200 hover:bg-red-50">Blood {data.primary.blood_group}</Badge>}
              {data.primary?.district && <Badge className="rounded-full bg-blue-50 text-blue-800 border-blue-200 hover:bg-blue-50">{data.primary.district}</Badge>}
              {data.primary?.category && <Badge className="rounded-full bg-emerald-50 text-emerald-800 border-emerald-200 hover:bg-emerald-50">{data.primary.category}</Badge>}
            </div>
          </div>
          <Button variant="outline" onClick={load} className="h-10 rounded-xl border-slate-300" data-testid="shadow-view-refresh">
            <RefreshCcw className="h-4 w-4 mr-2" /> Refresh
          </Button>
        </div>

        {/* Active SOS banner */}
        {data.active_sos && (
          <div className="mt-4 rounded-2xl border-2 border-red-300 bg-red-50 p-4 flex items-center gap-3" data-testid="shadow-view-sos">
            <div className="grid place-items-center h-10 w-10 rounded-xl bg-red-600 text-white animate-pulse">
              <AlertTriangle className="h-5 w-5" />
            </div>
            <div>
              <div className="font-bold text-red-900">Emergency in progress</div>
              <div className="text-sm text-red-800">Emergency contacts and ambulance have been notified.</div>
            </div>
          </div>
        )}

        {/* Emergency meds — big touch tiles */}
        {emerg.length > 0 && (
          <div className="mt-6 rounded-2xl border border-red-200 bg-gradient-to-br from-red-50 to-white p-5" data-testid="shadow-view-emerg">
            <div className="flex items-center gap-2 mb-3">
              <Siren className="h-4 w-4 text-red-600" />
              <div className="text-xs uppercase tracking-widest font-bold text-red-700">Emergency medicines</div>
              <Badge className="rounded-full bg-red-100 text-red-800 border-red-200 hover:bg-red-100">{emerg.length}</Badge>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2">
              {emerg.map((m) => (
                <div key={m.id} className="rounded-xl border border-red-200 bg-white p-3" data-testid={`shadow-view-emerg-${m.id}`}>
                  <div className="font-bold text-slate-900 text-sm" style={{ fontFamily: "Manrope" }}>{m.name}</div>
                  {m.dosage && <div className="text-xs text-slate-600 mt-0.5">{m.dosage}</div>}
                  {m.frequency && <div className="text-[11px] text-slate-500 truncate">{m.frequency}</div>}
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Vitals grid */}
        <div className="mt-6 grid sm:grid-cols-2 lg:grid-cols-3 gap-3 md:gap-4">
          <VitalTile label="Heart rate" value={v.hr} unit="bpm" Icon={HeartPulse} status={s.hr} />
          <VitalTile label="SpO₂" value={v.spo2} unit="%" Icon={Droplets} status={s.spo2} />
          <VitalTile label="Blood pressure" value={v.bp_sys && v.bp_dia ? `${Math.round(v.bp_sys)}/${Math.round(v.bp_dia)}` : null} unit="mmHg" Icon={HeartPulse} status={s.bp_sys || s.bp_dia} />
          <VitalTile label="Temperature" value={v.temp} unit="°C" Icon={Thermometer} status={s.temp} />
          <VitalTile label="Steps" value={v.steps} unit="today" Icon={Footprints} />
          <VitalTile label="Blood sugar" value={v.sugar} unit="mg/dL" Icon={Droplets} status={s.sugar} />
        </div>

        {/* Location */}
        {data.gps?.lat && (
          <div className="mt-6">
            <div className="text-xs uppercase tracking-widest font-bold text-slate-600 mb-2 flex items-center gap-1.5">
              <Radio className="h-3.5 w-3.5" /> {data.active_sos ? "Emergency location" : "Last known location"}
            </div>
            <GoogleMap lat={data.gps.lat} lng={data.gps.lng} height={280} testId="shadow-view-map" />
          </div>
        )}

        {/* Daily meds */}
        {daily.length > 0 && (
          <div className="mt-6">
            <div className="text-xs uppercase tracking-widest font-bold text-slate-600 mb-2 flex items-center gap-1.5">
              <Pill className="h-3.5 w-3.5" /> Daily medications
            </div>
            <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-2">
              {daily.map((m) => (
                <div key={m.id} className="rounded-xl border border-slate-200 bg-white p-3" data-testid={`shadow-view-med-${m.id}`}>
                  <div className="font-bold text-slate-900 text-sm">{m.name}</div>
                  <div className="text-xs text-slate-500">{[m.dosage, m.frequency].filter(Boolean).join(" · ") || "—"}</div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Alerts feed */}
        {data.alerts?.length > 0 && (
          <div className="mt-6">
            <div className="text-xs uppercase tracking-widest font-bold text-slate-600 mb-2 flex items-center gap-1.5">
              <Bell className="h-3.5 w-3.5" /> Recent alerts
            </div>
            <div className="rounded-2xl border border-slate-200 bg-white divide-y divide-slate-100">
              {data.alerts.map((a) => (
                <div key={a.id || a.created_at} className="p-3 flex items-start gap-3" data-testid={`shadow-view-alert-${a.id || a.created_at}`}>
                  <div className={"h-2 w-2 rounded-full mt-2 " + (a.severity === "critical" ? "bg-red-500" : "bg-amber-400")} />
                  <div className="flex-1">
                    <div className="text-sm text-slate-900 font-semibold">{a.title || a.type || "Alert"}</div>
                    <div className="text-xs text-slate-500">{a.message || ""}</div>
                  </div>
                  <div className="text-xs text-slate-400 shrink-0">{a.created_at ? new Date(a.created_at).toLocaleTimeString() : ""}</div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

function VitalTile({ label, value, unit, Icon, status }) {
  const tone = status === "critical" ? "border-red-300 bg-red-50 text-red-800"
             : status === "warning"  ? "border-amber-300 bg-amber-50 text-amber-800"
             : "border-slate-200 bg-white text-slate-900";
  const display = value == null || value === "" ? "—" : (typeof value === "number" ? Math.round(value * 10) / 10 : value);
  return (
    <div className={`rounded-2xl border p-4 ${tone}`} data-testid={`shadow-vital-${label.toLowerCase().replace(/[^a-z]+/g, "-")}`}>
      <div className="flex items-center justify-between">
        <div className="text-[10px] uppercase tracking-widest font-bold text-slate-500">{label}</div>
        {Icon && <Icon className="h-4 w-4 text-slate-400" />}
      </div>
      <div className="mt-2 text-3xl font-extrabold" style={{ fontFamily: "Manrope" }}>
        {display} {unit && display !== "—" && <span className="text-sm font-medium text-slate-500 ml-0.5">{unit}</span>}
      </div>
    </div>
  );
}
