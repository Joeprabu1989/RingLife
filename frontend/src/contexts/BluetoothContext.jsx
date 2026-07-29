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
  hr:   { warn_low: 50, warn_high: 120, crit_low: 40, crit_high: 140, label: "Heart rate", unit: "bpm" },
  spo2: { warn_low: 92, warn_high: 100, crit_low: 88, crit_high: 101, label: "SpO₂", unit: "%" },
  temp: { warn_low: 35, warn_high: 38, crit_low: 34, crit_high: 39.5, label: "Body temp", unit: "°C" },
};
const COOLDOWN_MS = 30_000;
const STALE_PACKET_MS = 15_000;
const FALL_CONFIRM_PACKETS = 2;
const FALL_PACKET_WINDOW_MS = 4_000;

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
  const [last, setLast] = useState(null);
  const [pkts, setPkts] = useState(0);
  const [lastTsMs, setLastTsMs] = useState(0);
  const [phoneGps, setPhoneGps] = useState(null);
  const [fallOpen, setFallOpen] = useState(false);
  const [streamStale, setStreamStale] = useState(false);

  const charRef = useRef(null);
  const deviceRef = useRef(null);
  const gpsWatchRef = useRef(null);
  const cooldownRef = useRef({});
  const fallRef = useRef({ lastOpenTs: 0, lastSeenFallTs: 0, consecutive: 0 });
  const staleToastRef = useRef(false);

  useEffect(() => {
    if (typeof navigator === "undefined" || !navigator.bluetooth) setSupported(false);
  }, []);

  const stopGpsWatch = useCallback(() => {
    if (gpsWatchRef.current != null && navigator.geolocation?.clearWatch) {
      navigator.geolocation.clearWatch(gpsWatchRef.current);
    }
    gpsWatchRef.current = null;
  }, []);

  const resetFallState = useCallback(() => {
    fallRef.current.consecutive = 0;
    fallRef.current.lastSeenFallTs = 0;
  }, []);

  const cleanupCharacteristic = useCallback(() => {
    if (charRef.current) {
      try { charRef.current.removeEventListener("characteristicvaluechanged", handleNotifyRef.current); } catch {}
    }
    charRef.current = null;
  }, []);

  const runAlertChecks = useCallback((p) => {
    const now = Date.now();

    for (const [metric, rule] of Object.entries(RULES)) {
      const v = p[metric];
      if (v == null || v <= 0) continue;
      if ((metric === "hr" || metric === "spo2") && p.finger === 0) continue;

      let level = null;
      if (v <= rule.crit_low || v >= rule.crit_high) level = "critical";
      else if (v < rule.warn_low || v > rule.warn_high) level = "warning";
      if (!level) continue;

      const lastToastAt = cooldownRef.current[metric] || 0;
      if (now - lastToastAt < COOLDOWN_MS) continue;
      cooldownRef.current[metric] = now;

      const msg = `${rule.label} ${level === "critical" ? "CRITICAL" : "out of range"}: ${v}${rule.unit}`;
      if (level === "critical") toast.error(msg, { duration: 6000 });
      else toast.warning(msg, { duration: 5000 });
    }

    // Trust only firmware-confirmed falls. Frontend impact-only fall triggering was
    // causing false sirens on normal hand movement / taps.
    if (p.fall === 1) {
      const withinWindow = now - (fallRef.current.lastSeenFallTs || 0) <= FALL_PACKET_WINDOW_MS;
      fallRef.current.consecutive = withinWindow ? fallRef.current.consecutive + 1 : 1;
      fallRef.current.lastSeenFallTs = now;

      if (
        fallRef.current.consecutive >= FALL_CONFIRM_PACKETS &&
        now - fallRef.current.lastOpenTs > COOLDOWN_MS
      ) {
        fallRef.current.lastOpenTs = now;
        fallRef.current.consecutive = 0;
        setFallOpen(true);
      }
    } else if (now - (fallRef.current.lastSeenFallTs || 0) > FALL_PACKET_WINDOW_MS) {
      fallRef.current.consecutive = 0;
    }
  }, []);

  const handleNotifyRef = useRef(null);
  const handleNotify = useCallback(async (event) => {
    const dec = new TextDecoder();
    const raw = dec.decode(event.target.value);
    if (!raw || raw.startsWith("starting")) return;

    const parsed = parsePayload(raw);
    if (typeof parsed.steps === "number") {
      parsed.steps_raw = parsed.steps;
      parsed.steps = computeTodaySteps(parsed.steps);
    }

    setLast(parsed);
    setLastTsMs(Date.now());
    setPkts((n) => n + 1);
    setStreamStale(false);
    staleToastRef.current = false;

    runAlertChecks(parsed);

    try {
      await api.post("/vitals/ingest", toVitalsPayload(parsed, phoneGps));
    } catch {
      /* ignore */
    }
  }, [phoneGps, runAlertChecks]);

  useEffect(() => {
    handleNotifyRef.current = handleNotify;
  }, [handleNotify]);

  const onDisconnected = useCallback(() => {
    setConnected(false);
    setStreamStale(false);
    setLastTsMs(0);
    setPhoneGps(null);
    cleanupCharacteristic();
    stopGpsWatch();
    toast.info("Ring disconnected");
  }, [cleanupCharacteristic, stopGpsWatch]);

  useEffect(() => () => stopGpsWatch(), [stopGpsWatch]);

  /* ---- Phone GPS while paired: use watchPosition for better continuity ---- */
  useEffect(() => {
    if (!connected) {
      stopGpsWatch();
      return;
    }
    if (!navigator.geolocation?.watchPosition) return;

    gpsWatchRef.current = navigator.geolocation.watchPosition(
      (p) => {
        setPhoneGps({ lat: p.coords.latitude, lng: p.coords.longitude, accuracy_m: p.coords.accuracy });
      },
      () => {
        /* keep last known location; user may have denied background refresh */
      },
      { enableHighAccuracy: true, maximumAge: 10_000, timeout: 10_000 }
    );

    return () => stopGpsWatch();
  }, [connected, stopGpsWatch]);

  /* ---- Detect stale BLE stream so user knows the ring stopped sending ---- */
  useEffect(() => {
    if (!connected || !lastTsMs) return;
    const t = setInterval(() => {
      const stale = Date.now() - lastTsMs > STALE_PACKET_MS;
      setStreamStale(stale);
      if (stale && !staleToastRef.current) {
        staleToastRef.current = true;
        toast.warning("Ring connected but stream is stale. Keep the browser in foreground and move closer to the ring.");
      }
    }, 2000);
    return () => clearInterval(t);
  }, [connected, lastTsMs]);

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

      try { dev.removeEventListener("gattserverdisconnected", onDisconnected); } catch {}
      dev.addEventListener("gattserverdisconnected", onDisconnected);

      deviceRef.current = dev;
      setDevice(dev);
      cleanupCharacteristic();

      const server = await dev.gatt.connect();
      const svc = await server.getPrimaryService(RL_SERVICE);
      const ch = await svc.getCharacteristic(RL_CHAR);
      await ch.startNotifications();
      ch.addEventListener("characteristicvaluechanged", handleNotify);
      charRef.current = ch;

      resetFallState();
      staleToastRef.current = false;
      setConnected(true);
      setStreamStale(false);
      toast.success(`Paired with ${dev.name || "ring"} — streaming live vitals`);
    } catch (e) {
      toast.error(e?.message || "Pairing cancelled");
    } finally {
      setConnecting(false);
    }
  }, [supported, onDisconnected, cleanupCharacteristic, handleNotify, resetFallState]);

  const disconnect = useCallback(async () => {
    cleanupCharacteristic();
    stopGpsWatch();
    try { deviceRef.current?.removeEventListener("gattserverdisconnected", onDisconnected); } catch {}
    try { deviceRef.current?.gatt?.disconnect(); } catch {}
    setConnected(false);
    setStreamStale(false);
    setLastTsMs(0);
    setPhoneGps(null);
    deviceRef.current = null;
    setDevice(null);
  }, [cleanupCharacteristic, onDisconnected, stopGpsWatch]);

  const value = useMemo(() => ({
    supported,
    connecting,
    connected,
    device,
    last,
    pkts,
    lastTsMs,
    phoneGps,
    streamStale,
    connect,
    disconnect,
    fallOpen,
    dismissFall: () => {
      resetFallState();
      setFallOpen(false);
    },
    triggerFallAlarm: () => setFallOpen(true),
  }), [supported, connecting, connected, device, last, pkts, lastTsMs, phoneGps, streamStale, connect, disconnect, fallOpen, resetFallState]);

  return (
    <BluetoothCtx.Provider value={value}>
      {children}
      <FallAlarm open={fallOpen} onDismiss={() => {
        resetFallState();
        setFallOpen(false);
      }} />
    </BluetoothCtx.Provider>
  );
}
