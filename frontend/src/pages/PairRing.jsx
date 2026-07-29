import React, { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { AlertTriangle, Battery, BluetoothConnected, BluetoothOff, HeartPulse, Loader2, Radio, RefreshCw, Smartphone, Thermometer, Unplug, Zap } from "lucide-react";
import Header from "@/components/Header";
import { Button } from "@/components/ui/button";
import { useBluetooth } from "@/contexts/BluetoothContext";

export default function PairRing() {
  const navigate = useNavigate();
  const {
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
    triggerFallAlarm,
  } = useBluetooth();
  const [secsAgo, setSecsAgo] = useState(0);

  useEffect(() => {
    const t = setInterval(() => {
      setSecsAgo(lastTsMs ? Math.floor((Date.now() - lastTsMs) / 1000) : 0);
    }, 500);
    return () => clearInterval(t);
  }, [lastTsMs]);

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
              Connect the RingLife prototype (name starts with <span className="font-mono font-semibold">RL-</span>) over Bluetooth. Keep the browser in the foreground for the most stable mobile connection.
            </p>
          </div>
          <Button variant="outline" onClick={() => navigate("/dashboard")} className="h-11 rounded-xl border-slate-300" data-testid="pair-back-btn">
            Go to dashboard →
          </Button>
        </div>

        {!supported && (
          <div className="mt-6 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900" data-testid="pair-unsupported">
            <div className="flex items-start gap-2">
              <Smartphone className="h-5 w-5 mt-0.5" />
              <div>
                <b>Web Bluetooth is not available in this browser.</b>
                <ul className="mt-2 list-disc pl-5 space-y-1">
                  <li><b>Android:</b> Open this site in <b>Chrome</b>.</li>
                  <li><b>iPhone / iPad:</b> Safari does not support Bluetooth. Use <b>Bluefy</b>.</li>
                  <li><b>Desktop:</b> Use <b>Chrome</b> or <b>Edge</b> with Bluetooth enabled.</li>
                </ul>
              </div>
            </div>
          </div>
        )}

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
                <div className="text-xs text-slate-500 mt-0.5" data-testid="pair-stats">
                  {pkts} packets received · last {secsAgo}s ago
                </div>
              )}
            </div>
            {connected ? (
              <Button onClick={disconnect} variant="outline" className="h-11 rounded-xl border-slate-300" data-testid="pair-disconnect">
                <Unplug className="h-4 w-4 mr-2" /> Disconnect
              </Button>
            ) : (
              <Button onClick={connect} disabled={!supported || connecting} className="h-11 rounded-xl bg-blue-600 hover:bg-blue-700 font-semibold" data-testid="pair-connect">
                {connecting ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : <Radio className="h-4 w-4 mr-2" />}
                Scan &amp; pair
              </Button>
            )}
          </div>

          {connected && streamStale && (
            <div className="mt-4 rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900" data-testid="pair-stream-stale">
              <div className="flex items-start gap-2">
                <AlertTriangle className="h-4 w-4 mt-0.5" />
                <div>
                  <b>No fresh ring packets.</b> Keep the page open in the foreground, stay close to the ring, and reconnect if this warning stays visible.
                </div>
              </div>
            </div>
          )}

          {last && (
            <div className="mt-6 grid grid-cols-2 md:grid-cols-4 gap-3" data-testid="pair-live">
              <Metric label="Heart rate" value={last.hr > 0 ? last.hr : "—"} unit="bpm" Icon={HeartPulse} />
              <Metric label="SpO₂" value={last.spo2 > 0 ? last.spo2 : "—"} unit="%" Icon={Zap} />
              <Metric label="Temp" value={last.temp ? Number(last.temp).toFixed(1) : "—"} unit="°C" Icon={Thermometer} />
              <Metric label="Motion" value={Number.isFinite(last.motion) ? Number(last.motion).toFixed(2) : "—"} unit="g" Icon={RefreshCw} />
              <Metric label="Steps" value={last.steps ?? 0} unit="today" Icon={Zap} />
              <Metric label="Fall" value={last.fall === 1 ? "YES" : "no"} tone={last.fall === 1 ? "danger" : "ok"} />
              <Metric label="Ring ID" value={last.id || "—"} tone="mono" />
              <Metric label="Battery" value="—" Icon={Battery} />
            </div>
          )}

          {phoneGps ? (
            <div className="mt-4 text-xs text-slate-500">
              Phone GPS: <span className="font-mono">{phoneGps.lat.toFixed(5)}, {phoneGps.lng.toFixed(5)}</span> (accuracy ±{Math.round(phoneGps.accuracy_m || 0)}m)
            </div>
          ) : connected ? (
            <div className="mt-4 text-xs text-slate-500">
              Waiting for phone GPS permission. Location cards use the <b>phone's location</b>, not GPS from the ring itself.
            </div>
          ) : null}
        </div>

        <div className="mt-6 rounded-2xl border border-blue-200 bg-blue-50 p-4 text-sm text-blue-900">
          <b>Connection tips:</b> use Chrome on Android, keep Bluetooth + Location permission enabled, disable battery optimization for the browser, and avoid locking the screen during testing.
        </div>

        <div className="mt-4 flex items-center justify-between rounded-2xl border border-red-200 bg-red-50 p-4">
          <div className="text-sm text-red-900">
            <b>Test the fall alarm.</b> Use this only for manual rehearsal — the live firmware alarm now waits for repeated confirmed fall packets before opening.
          </div>
          <Button variant="outline" onClick={triggerFallAlarm} className="h-10 rounded-xl border-red-300 text-red-700 hover:bg-red-100 font-semibold" data-testid="pair-test-fall-btn">
            Test fall alarm
          </Button>
        </div>
      </div>
    </div>
  );
}

function Metric({ label, value, unit, Icon, tone = "default" }) {
  const cls = {
    default: "bg-slate-50 border-slate-200 text-slate-900",
    danger: "bg-red-50 border-red-200 text-red-800",
    ok: "bg-emerald-50 border-emerald-200 text-emerald-800",
    mono: "bg-slate-50 border-slate-200 text-slate-900 font-mono",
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
