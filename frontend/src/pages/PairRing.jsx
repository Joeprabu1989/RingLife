import React, { useCallback, useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { toast } from "sonner";
import { Battery, BluetoothConnected, BluetoothOff, HeartPulse, Loader2, Radio, RefreshCw, Thermometer, Unplug, Zap } from "lucide-react";
import Header from "@/components/Header";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { api } from "@/api";

/** RingLife BLE UUIDs (must match firmware). */
const RL_SERVICE = "19b10000-e8f2-537e-4f6c-d104768a1214";
const RL_CHAR    = "19b10001-e8f2-537e-4f6c-d104768a1214";

/** Parse `id=RL-XXXXXX,hr=88,spo2=97,...` into an object of numbers/strings. */
function parsePayload(str) {
  const out = {};
  for (const kv of str.split(",")) {
    const [k, v] = kv.split("=");
    if (!k) continue;
    const n = Number(v);
    out[k.trim()] = Number.isFinite(n) && v !== "" ? n : v;
  }
  return out;
}

/** Map firmware payload → RingLife /vitals/ingest schema. */
function toVitals(p, phoneGps) {
  return {
    hr: p.hr && p.hr > 0 ? p.hr : null,
    spo2: p.spo2 && p.spo2 > 0 ? p.spo2 : null,
    temp: p.temp && p.temp > 20 ? p.temp : null,
    steps: p.steps ?? null,
    fall_detected: p.fall === 1,
    gps: phoneGps || null,
    device_id: p.id || null,
  };
}

export default function PairRing() {
  const navigate = useNavigate();
  const [supported, setSupported] = useState(true);
  const [device, setDevice] = useState(null);
  const [connecting, setConnecting] = useState(false);
  const [connected, setConnected] = useState(false);
  const [last, setLast] = useState(null);          // latest parsed packet
  const [pkts, setPkts] = useState(0);
  const [lastAgoMs, setLastAgoMs] = useState(0);
  const [phoneGps, setPhoneGps] = useState(null);
  const charRef = useRef(null);
  const lastTsRef = useRef(0);

  useEffect(() => {
    if (typeof navigator === "undefined" || !navigator.bluetooth) setSupported(false);
  }, []);

  // Phone GPS every 30s while paired
  useEffect(() => {
    if (!connected) return;
    const grab = () => navigator.geolocation?.getCurrentPosition(
      (p) => setPhoneGps({ lat: p.coords.latitude, lng: p.coords.longitude, accuracy_m: p.coords.accuracy }),
      () => {}, { enableHighAccuracy: true, timeout: 5000 }
    );
    grab();
    const t = setInterval(grab, 30_000);
    return () => clearInterval(t);
  }, [connected]);

  // "last ping X ago" refresher
  useEffect(() => {
    const t = setInterval(() => {
      if (lastTsRef.current) setLastAgoMs(Date.now() - lastTsRef.current);
    }, 500);
    return () => clearInterval(t);
  }, []);

  const onDisconnected = useCallback(() => {
    setConnected(false);
    charRef.current = null;
    toast.info("Ring disconnected");
  }, []);

  const handleNotify = useCallback(async (event) => {
    const dec = new TextDecoder();
    const raw = dec.decode(event.target.value);
    if (!raw || raw.startsWith("starting")) return;
    const parsed = parsePayload(raw);
    setLast(parsed);
    lastTsRef.current = Date.now();
    setPkts((n) => n + 1);
    // Post to backend — silently drop 401s (user must be logged in)
    try {
      await api.post("/vitals/ingest", toVitals(parsed, phoneGps));
    } catch { /* ignore */ }
  }, [phoneGps]);

  const pair = async () => {
    if (!supported) return toast.error("This browser doesn't support Web Bluetooth. Use Chrome on Android or desktop.");
    setConnecting(true);
    try {
      const dev = await navigator.bluetooth.requestDevice({
        filters: [{ namePrefix: "RL-" }],
        optionalServices: [RL_SERVICE],
      });
      dev.addEventListener("gattserverdisconnected", onDisconnected);
      setDevice(dev);
      const server = await dev.gatt.connect();
      const svc = await server.getPrimaryService(RL_SERVICE);
      const ch = await svc.getCharacteristic(RL_CHAR);
      await ch.startNotifications();
      ch.addEventListener("characteristicvaluechanged", handleNotify);
      charRef.current = ch;
      setConnected(true);
      toast.success(`Paired with ${dev.name || "ring"}`);
    } catch (e) {
      toast.error(e?.message || "Pairing cancelled");
    } finally {
      setConnecting(false);
    }
  };

  const disconnect = async () => {
    try { device?.gatt?.disconnect(); } catch {}
    onDisconnected();
  };

  const secsAgo = Math.floor(lastAgoMs / 1000);

  return (
    <div className="min-h-screen bg-slate-50">
      <Header />
      <div className="mx-auto max-w-3xl px-4 sm:px-6 lg:px-8 py-8 md:py-12">
        <div className="flex items-center justify-between flex-wrap gap-3">
          <div>
            <div className="text-xs uppercase tracking-widest font-semibold text-blue-700">Hardware</div>
            <h1 className="mt-1 text-3xl md:text-4xl font-extrabold text-slate-900 tracking-tight" style={{ fontFamily: "Manrope" }}>
              Pair your ring
            </h1>
            <p className="mt-2 text-slate-600">
              Connect the RingLife prototype (name starts with <span className="font-mono font-semibold">RL-</span>) over Bluetooth. Vitals will start streaming into your dashboard every second.
            </p>
          </div>
          <Button variant="outline" onClick={() => navigate("/dashboard")} className="h-11 rounded-xl border-slate-300" data-testid="pair-back-btn">
            ← Back to dashboard
          </Button>
        </div>

        {/* Support notice */}
        {!supported && (
          <div className="mt-6 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900" data-testid="pair-unsupported">
            <b>Web Bluetooth not available here.</b> Use <b>Chrome on Android</b> (or desktop Chrome/Edge) — Safari and iOS don't expose Web Bluetooth. When you publish to Play Store via Capacitor, we'll use the native BLE plugin instead.
          </div>
        )}

        {/* Connection card */}
        <div className="mt-6 rounded-2xl border border-slate-200 bg-white p-6 md:p-8" data-testid="pair-card">
          <div className="flex items-center gap-4">
            <div className={
              "grid place-items-center h-14 w-14 rounded-2xl " +
              (connected ? "bg-emerald-100 text-emerald-700 border border-emerald-200" : "bg-slate-100 text-slate-600 border border-slate-200")
            }>
              {connected ? <BluetoothConnected className="h-6 w-6" /> : <BluetoothOff className="h-6 w-6" />}
            </div>
            <div className="flex-1 min-w-0">
              <div className="font-semibold text-slate-900">
                {connected ? (device?.name || "RingLife ring") : "No ring connected"}
              </div>
              {connected && (
                <div className="text-xs text-slate-500 mt-0.5">
                  {pkts} packets received · last {secsAgo}s ago
                </div>
              )}
            </div>
            {connected ? (
              <Button onClick={disconnect} variant="outline" className="h-11 rounded-xl border-slate-300" data-testid="pair-disconnect">
                <Unplug className="h-4 w-4 mr-2" /> Disconnect
              </Button>
            ) : (
              <Button onClick={pair} disabled={!supported || connecting} className="h-11 rounded-xl bg-blue-600 hover:bg-blue-700 font-semibold" data-testid="pair-connect">
                {connecting ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : <Radio className="h-4 w-4 mr-2" />}
                Scan &amp; pair
              </Button>
            )}
          </div>

          {/* Live values */}
          {last && (
            <div className="mt-6 grid grid-cols-2 md:grid-cols-4 gap-3" data-testid="pair-live">
              <Metric label="Heart rate" value={last.hr > 0 ? last.hr : "—"} unit="bpm" Icon={HeartPulse} />
              <Metric label="SpO₂" value={last.spo2 > 0 ? last.spo2 : "—"} unit="%" Icon={Zap} />
              <Metric label="Temp" value={last.temp ? last.temp.toFixed(1) : "—"} unit="°C" Icon={Thermometer} />
              <Metric label="Motion" value={last.motion?.toFixed(2) ?? "—"} unit="g" Icon={RefreshCw} />
              <Metric label="Steps" value={last.steps ?? 0} unit="today" Icon={Zap} />
              <Metric label="Fall" value={last.fall === 1 ? "YES" : "no"} tone={last.fall === 1 ? "danger" : "ok"} />
              <Metric label="Ring ID" value={last.id || "—"} tone="mono" />
              <Metric label="Battery" value="—" Icon={Battery} />
            </div>
          )}

          {phoneGps && (
            <div className="mt-4 text-xs text-slate-500">
              Phone GPS: <span className="font-mono">{phoneGps.lat.toFixed(5)}, {phoneGps.lng.toFixed(5)}</span> (accuracy ±{Math.round(phoneGps.accuracy_m || 0)}m)
            </div>
          )}
        </div>

        <div className="mt-6 rounded-2xl border border-blue-200 bg-blue-50 p-4 text-sm text-blue-900">
          <b>How it works:</b> the ring advertises as <span className="font-mono">RL-XXXXXX</span>. Chrome pops a device picker; pick your ring and vitals stream to your dashboard automatically. Keep this tab open during the demo — closing it stops the sync.
        </div>
      </div>
    </div>
  );
}

function Metric({ label, value, unit, Icon, tone = "default" }) {
  const cls = {
    default: "bg-slate-50 border-slate-200 text-slate-900",
    danger:  "bg-red-50 border-red-200 text-red-800",
    ok:      "bg-emerald-50 border-emerald-200 text-emerald-800",
    mono:    "bg-slate-50 border-slate-200 text-slate-900 font-mono",
  }[tone];
  return (
    <div className={`rounded-xl border p-3 ${cls}`} data-testid={`pair-metric-${label.toLowerCase().replace(/[^a-z]+/g, "-")}`}>
      <div className="flex items-center justify-between">
        <div className="text-[10px] uppercase tracking-widest font-semibold text-slate-500">{label}</div>
        {Icon && <Icon className="h-3.5 w-3.5 text-slate-400" />}
      </div>
      <div className="mt-1 text-xl font-extrabold" style={{ fontFamily: "Manrope" }}>
        {value} {unit && <span className="text-xs font-medium text-slate-500 ml-0.5">{unit}</span>}
      </div>
    </div>
  );
}
