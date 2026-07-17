import React, { useEffect, useRef, useState } from "react";
import { AlertTriangle, Phone, X, Volume2, VolumeX } from "lucide-react";
import { Button } from "@/components/ui/button";
import { api } from "@/api";
import { toast } from "sonner";

/** Full-screen FALL alarm.
 *  - Plays a loud siren (Web Audio, works without asset file)
 *  - Vibrates the phone (Android Chrome / Bluefy)
 *  - Auto-fires /api/panic to the backend after 10 s if user doesn't cancel
 *  - Blocks the app until user dismisses ("I'm OK") or timer elapses */
export default function FallAlarm({ open, onDismiss }) {
  const [muted, setMuted] = useState(false);
  const [secondsLeft, setSecondsLeft] = useState(10);
  const [dispatched, setDispatched] = useState(false);

  const audioCtxRef = useRef(null);
  const oscRefs    = useRef([]);
  const vibrateTimerRef = useRef(null);

  /* ---- Siren via Web Audio (two-tone woop-woop, alternating) ---- */
  useEffect(() => {
    if (!open || muted) {
      stopSiren();
      return;
    }
    startSiren();
    // Phone vibration (ignored where unsupported)
    if (navigator.vibrate) {
      navigator.vibrate([400, 200, 400, 200, 400, 200, 400]);
      vibrateTimerRef.current = setInterval(() => navigator.vibrate([400, 200, 400]), 1500);
    }
    return stopSiren;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, muted]);

  const startSiren = () => {
    try {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (!Ctx) return;
      const ctx = audioCtxRef.current || new Ctx();
      audioCtxRef.current = ctx;
      if (ctx.state === "suspended") ctx.resume();

      const now = ctx.currentTime;
      const gain = ctx.createGain();
      gain.gain.value = 0.35;
      gain.connect(ctx.destination);

      const osc = ctx.createOscillator();
      osc.type = "sawtooth";
      osc.connect(gain);
      // Sweep 700 Hz ↔ 1200 Hz every 0.4 s for 60 seconds
      for (let t = 0; t < 60; t += 0.4) {
        osc.frequency.setValueAtTime(t % 0.8 < 0.4 ? 700 : 1200, now + t);
      }
      osc.start(now);
      osc.stop(now + 60);
      oscRefs.current.push(osc, gain);
    } catch { /* ignore audio failures */ }
  };
  const stopSiren = () => {
    oscRefs.current.forEach((n) => { try { n.stop && n.stop(); n.disconnect && n.disconnect(); } catch {} });
    oscRefs.current = [];
    if (vibrateTimerRef.current) { clearInterval(vibrateTimerRef.current); vibrateTimerRef.current = null; }
    if (navigator.vibrate) navigator.vibrate(0);
  };

  /* ---- Countdown → auto-dispatch panic ---- */
  useEffect(() => {
    if (!open) { setSecondsLeft(10); setDispatched(false); return; }
    setSecondsLeft(10);
    setDispatched(false);
    const t = setInterval(() => {
      setSecondsLeft((s) => {
        if (s <= 1) { clearInterval(t); firePanic(); return 0; }
        return s - 1;
      });
    }, 1000);
    return () => clearInterval(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const firePanic = async () => {
    if (dispatched) return;
    setDispatched(true);
    try {
      let lat, lng;
      if (navigator.geolocation) {
        await new Promise((res) => navigator.geolocation.getCurrentPosition(
          (p) => { lat = p.coords.latitude; lng = p.coords.longitude; res(); },
          () => res(),
          { enableHighAccuracy: true, timeout: 3000 }
        ));
      }
      await api.post("/panic", { lat, lng, note: "Auto: fall detected by ring" });
      toast.error("Emergency contacts notified — help is on the way");
    } catch {
      toast.error("Failed to dispatch — please call for help manually");
    }
  };

  const dismiss = () => {
    stopSiren();
    onDismiss?.();
  };
  const iAmOk = () => {
    stopSiren();
    onDismiss?.("cancelled");
  };
  const callNow = () => {
    firePanic();
    dismiss();
  };

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-[100] grid place-items-center bg-red-900/85 backdrop-blur-sm animate-pulse" data-testid="fall-alarm">
      <div className="relative w-full max-w-md mx-4 rounded-3xl bg-white shadow-2xl overflow-hidden ring-4 ring-red-500 animate-in fade-in zoom-in duration-300">
        {/* Red header */}
        <div className="bg-gradient-to-br from-red-600 to-red-700 text-white p-6 text-center">
          <div className="mx-auto grid place-items-center h-16 w-16 rounded-full bg-white/20 mb-3">
            <AlertTriangle className="h-9 w-9 animate-bounce" />
          </div>
          <div className="text-xs uppercase tracking-widest font-bold opacity-90">RingLife Emergency</div>
          <h2 className="mt-1 text-3xl font-extrabold" style={{ fontFamily: "Manrope" }}>FALL DETECTED</h2>
          <p className="mt-2 text-sm text-red-50">
            {dispatched
              ? "Emergency contacts notified. Stay calm."
              : `Dispatching help in ${secondsLeft}s unless you cancel.`}
          </p>
        </div>

        {/* Body */}
        <div className="p-6 space-y-3">
          {!dispatched ? (
            <>
              <Button onClick={iAmOk} className="w-full h-14 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-base font-bold" data-testid="fall-cancel-btn">
                I'm OK — Cancel
              </Button>
              <Button onClick={callNow} variant="outline" className="w-full h-12 rounded-xl border-red-300 text-red-700 font-semibold" data-testid="fall-call-btn">
                <Phone className="h-4 w-4 mr-2" /> Call for help now
              </Button>
            </>
          ) : (
            <Button onClick={dismiss} className="w-full h-12 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-semibold" data-testid="fall-close-btn">
              Close
            </Button>
          )}
          <button
            onClick={() => setMuted((m) => !m)}
            className="w-full flex items-center justify-center gap-2 text-sm text-slate-500 hover:text-slate-700 py-2"
            data-testid="fall-mute-btn"
          >
            {muted ? <><VolumeX className="h-4 w-4" /> Muted — tap to sound siren</>
                   : <><Volume2 className="h-4 w-4" /> Mute siren</>}
          </button>
        </div>

        {/* Close (X) — top right, small */}
        <button onClick={dismiss} className="absolute top-3 right-3 text-white/80 hover:text-white" aria-label="Close" data-testid="fall-close-x">
          <X className="h-5 w-5" />
        </button>
      </div>
    </div>
  );
}
