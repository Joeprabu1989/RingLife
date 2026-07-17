import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { api } from "@/api";
import FallAlarm from "@/components/FallAlarm";

/** RingLife BLE UUIDs (must match firmware). */
const RL_SERVICE = "19b10000-e8f2-537e-4f6c-d104768a1214";
const RL_CHAR    = "19b10001-e8f2-537e-4f6c-d104768a1214";

/** Client-side alert thresholds (business rules; server also enforces).
 *  Cooldown prevents spam — one toast per metric per 30s. */
const RULES = {
  hr:      { warn_low: 50, warn_high: 120, crit_low: 40,  crit_high: 140, label: "Heart rate",     unit: "bpm" },
  spo2:    { warn_low: 92, warn_high: 100, crit_low: 88,  crit_high: 101, label: "SpO₂",           unit: "%"   },
  temp:    { warn_low: 35, warn_high: 38,  crit_low: 34,  crit_high: 39.5, label: "Body temp",      unit: "°C"  },
};
const COOLDOWN_MS = 30_000;
/** Motion magnitude (g) considered a fall impact when combined with firmware fall bit. */
const FALL_IMPACT_G = 2.5;

/** localStorage key for the daily step baseline (raw stepCount at local midnight). */
const STEP_BASELINE_KEY = "rl_step_baseline_v1";
const todayKey = () => new Date().toISOString().slice(0, 10); // YYYY-MM-DD in local tz

function parsePayload(str) {
  const out = {};
  for (const kv of String(str).split(",")) {
    const [k, v] = kv.split("=");
    if (!k) continue;
    const n = Number(v);
    out[k.trim()] = Number.isFinite(n) && v !== "" ? n : v;
  }
  return out;
}

function toVitalsPayload(p, phoneGps) {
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

/** Given raw cumulative-since-boot step count, return steps for today.
 *  Uses a per-day baseline in localStorage so at 00:00 local time it resets. */
function computeTodaySteps(rawSteps) {
  if (typeof rawSteps !== "number" || rawSteps < 0) return 0;
  let baseline;
  try { baseline = JSON.parse(localStorage.getItem(STEP_BASELINE_KEY) || "null"); } catch { baseline = null; }
  const today = todayKey();
  // New day, or firmware reboot (rawSteps < old baseline), or first-ever run
  if (!baseline || baseline.day !== today || rawSteps < baseline.raw) {
    baseline = { day: today, raw: rawSteps };
    try { localStorage.setItem(STEP_BASELINE_KEY, JSON.stringify(baseline)); } catch {}
  }
  return Math.max(0, rawSteps - baseline.raw);
}

const BluetoothCtx = createContext(null);
export const useBluetooth = () => useContext(BluetoothCtx);

export function BluetoothProvider({ children }) {
  const [supported, setSupported] = useState(true);
  const [device, setDevice] = useState(null);
  const [connecting, setConnecting] = useState(false);
  const [connected, setConnected] = useState(false);
  const [last, setLast] = useState(null);      // latest parsed packet from ring (steps already rewritten to today's)
  const [pkts, setPkts] = useState(0);
  const [lastTsMs, setLastTsMs] = useState(0);
  const [phoneGps, setPhoneGps] = useState(null);
  const [fallOpen, setFallOpen] = useState(false);

  const charRef = useRef(null);
  const deviceRef = useRef(null);
  const cooldownRef = useRef({});           // { metric: lastToastTs }
  const fallRef = useRef({ lastTs: 0 });    // fall re-arm cooldown

  useEffect(() => {
    if (typeof navigator === "undefined" || !navigator.bluetooth) setSupported(false);
  }, []);

  /* ---- Phone GPS while paired (every 30s) ---- */
  useEffect(() => {
    if (!connected) return;
    const grab = () => navigator.geolocation?.getCurrentPosition(
      (p) => setPhoneGps({ lat: p.coords.latitude, lng: p.coords.longitude, accuracy_m: p.coords.accuracy }),
      () => {},
      { enableHighAccuracy: true, timeout: 5000 }
    );
    grab();
    const t = setInterval(grab, 30_000);
    return () => clearInterval(t);
  }, [connected]);

  /* ---- Client-side threshold + fall detection ---- */
  const runAlertChecks = useCallback((p) => {
    const now = Date.now();

    // Threshold breach checks
    for (const [metric, rule] of Object.entries(RULES)) {
      const v = p[metric];
      if (v == null || v <= 0) continue;
      let level = null;
      if (v <= rule.crit_low || v >= rule.crit_high) level = "critical";
      else if (v < rule.warn_low || v > rule.warn_high) level = "warning";
      if (!level) continue;

      const last = cooldownRef.current[metric] || 0;
      if (now - last < COOLDOWN_MS) continue;
      cooldownRef.current[metric] = now;

      const msg = `${rule.label} ${level === "critical" ? "CRITICAL" : "out of range"}: ${v}${rule.unit}`;
      if (level === "critical") toast.error(msg, { duration: 6000 });
      else toast.warning(msg, { duration: 5000 });
    }

    // Fall detection — trust firmware `fall=1`; also flag if impact magnitude very high.
    // Trigger the full-screen alarm modal (siren + vibration + 10s auto-panic).
    const mag = Number.isFinite(p.motion) ? Math.abs(p.motion) : null;
    const fallByFirmware = p.fall === 1;
    const fallByMotion = mag != null && mag >= FALL_IMPACT_G;
    if (fallByFirmware || fallByMotion) {
      if (now - fallRef.current.lastTs > COOLDOWN_MS) {
        fallRef.current.lastTs = now;
        setFallOpen(true);
      }
    }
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
    // Rewrite `steps` to "today's steps" using local-midnight baseline
    if (typeof parsed.steps === "number") {
      parsed.steps_raw = parsed.steps;
      parsed.steps = computeTodaySteps(parsed.steps);
    }
    setLast(parsed);
    setLastTsMs(Date.now());
    setPkts((n) => n + 1);
    runAlertChecks(parsed);
    try {
      await api.post("/vitals/ingest", toVitalsPayload(parsed, phoneGps));
    } catch { /* ignore */ }
  }, [phoneGps, runAlertChecks]);

  const connect = useCallback(async () => {
    if (!supported) {
      toast.error("Web Bluetooth not supported. Use Chrome on Android/desktop, or Bluefy on iOS.");
      return;
    }
    setConnecting(true);
    try {
      const dev = await navigator.bluetooth.requestDevice({
        filters: [{ namePrefix: "RL-" }],
        optionalServices: [RL_SERVICE],
      });
      dev.addEventListener("gattserverdisconnected", onDisconnected);
      deviceRef.current = dev;
      setDevice(dev);
      const server = await dev.gatt.connect();
      const svc = await server.getPrimaryService(RL_SERVICE);
      const ch = await svc.getCharacteristic(RL_CHAR);
      await ch.startNotifications();
      ch.addEventListener("characteristicvaluechanged", handleNotify);
      charRef.current = ch;
      setConnected(true);
      toast.success(`Paired with ${dev.name || "ring"} — streaming live vitals`);
    } catch (e) {
      toast.error(e?.message || "Pairing cancelled");
    } finally {
      setConnecting(false);
    }
  }, [supported, handleNotify, onDisconnected]);

  const disconnect = useCallback(async () => {
    try { deviceRef.current?.gatt?.disconnect(); } catch {}
    onDisconnected();
    deviceRef.current = null;
    setDevice(null);
  }, [onDisconnected]);

  const value = useMemo(() => ({
    supported, connecting, connected, device, last, pkts, lastTsMs, phoneGps,
    connect, disconnect,
    fallOpen, dismissFall: () => setFallOpen(false),
    triggerFallAlarm: () => setFallOpen(true),  // for manual testing / demo
  }), [supported, connecting, connected, device, last, pkts, lastTsMs, phoneGps, connect, disconnect, fallOpen]);

  return (
    <BluetoothCtx.Provider value={value}>
      {children}
      <FallAlarm open={fallOpen} onDismiss={() => setFallOpen(false)} />
    </BluetoothCtx.Provider>
  );
}
