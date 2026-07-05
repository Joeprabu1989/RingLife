import React, { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import {
  Camera, Car, ExternalLink, Loader2, Mic, MicOff, Phone, Plane, Play, Radio,
  Shield, ShieldAlert, Square, Trash2,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Slider } from "@/components/ui/slider";
import { Badge } from "@/components/ui/badge";
import { api } from "@/api";
import { cn } from "@/lib/utils";
import LocationPicker from "@/components/LocationPicker";

const PING_INTERVAL_MS = 30_000;
const AUDIO_CHUNK_MS = 15_000;

export default function WomanDashboard({ latest, onChanged }) {
  const [activeSos, setActiveSos] = useState(null);
  const [vehicle, setVehicle] = useState("");
  const [audioOn, setAudioOn] = useState(false);
  const [pingCount, setPingCount] = useState(0);
  const [travelToggle, setTravelToggle] = useState(false);
  const [routes, setRoutes] = useState([]);
  const [newRoute, setNewRoute] = useState({ label: "", frm: null, to: null, corridor_m: 200 });
  const [savingRoute, setSavingRoute] = useState(false);

  const recorderRef = useRef(null);
  const streamRef = useRef(null);
  const pingTimerRef = useRef(null);

  /* ---------- session bootstrap ---------- */
  const loadActive = useCallback(async () => {
    try {
      const { data } = await api.get("/panic/active");
      setActiveSos(data.active || null);
    } catch { /* ignore */ }
  }, []);

  const loadRoutes = useCallback(async () => {
    try {
      const { data } = await api.get("/child/travel");
      setRoutes(data);
      setTravelToggle(data.some((r) => r.is_active));
    } catch { /* ignore */ }
  }, []);

  useEffect(() => { loadActive(); loadRoutes(); }, [loadActive, loadRoutes]);

  /* ---------- live pings + audio while SOS active ---------- */
  const stopEverything = useCallback(() => {
    if (pingTimerRef.current) { clearInterval(pingTimerRef.current); pingTimerRef.current = null; }
    if (recorderRef.current && recorderRef.current.state !== "inactive") {
      try { recorderRef.current.stop(); } catch {}
    }
    recorderRef.current = null;
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    setAudioOn(false);
  }, []);

  const startPings = useCallback((sosId) => {
    if (pingTimerRef.current) clearInterval(pingTimerRef.current);
    const tick = () => {
      if (!navigator.geolocation) return;
      navigator.geolocation.getCurrentPosition(
        async (p) => {
          try {
            await api.post("/panic/tick", { sos_id: sosId, lat: p.coords.latitude, lng: p.coords.longitude, accuracy_m: p.coords.accuracy });
            setPingCount((c) => c + 1);
          } catch { /* ignore */ }
        },
        () => {},
        { enableHighAccuracy: true, timeout: 8000 }
      );
    };
    tick();
    pingTimerRef.current = setInterval(tick, PING_INTERVAL_MS);
  }, []);

  const startAudio = useCallback(async (sosId) => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;
      const rec = new MediaRecorder(stream, { mimeType: "audio/webm" });
      recorderRef.current = rec;
      rec.ondataavailable = async (ev) => {
        if (!ev.data || ev.data.size < 500) return;
        try {
          const fd = new FormData();
          fd.append("sos_id", sosId);
          fd.append("file", ev.data, `sos-${Date.now()}.webm`);
          await api.post("/panic/media", fd, { headers: { "Content-Type": "multipart/form-data" } });
        } catch { /* silently */ }
      };
      rec.start(AUDIO_CHUNK_MS);
      setAudioOn(true);
    } catch (e) {
      toast.error("Mic permission denied — evidence recording is off");
      setAudioOn(false);
    }
  }, []);

  useEffect(() => {
    if (activeSos) {
      startPings(activeSos.id);
      startAudio(activeSos.id);
    } else {
      stopEverything();
      setPingCount(0);
    }
    return () => stopEverything();
    // eslint-disable-next-line
  }, [activeSos?.id]);

  /* ---------- SOS actions ---------- */
  const fireSos = async () => {
    let lat, lng;
    try {
      const p = await new Promise((res, rej) => navigator.geolocation.getCurrentPosition(
        (pp) => res(pp), (e) => rej(e), { timeout: 3000 }));
      lat = p.coords.latitude; lng = p.coords.longitude;
    } catch { /* no location — still fire */ }
    try {
      const { data } = await api.post("/panic/start", {
        reason: "manual", lat, lng,
        vehicle_number: vehicle || undefined,
      });
      setActiveSos(data.sos);
      toast.success(`SOS sent — ${data.sos.shadows_notified} contact(s) notified`);
      onChanged?.();
    } catch (e) {
      toast.error(e?.response?.data?.detail || "SOS failed");
    }
  };

  const stopSos = async () => {
    try {
      await api.post("/panic/stop");
      setActiveSos(null);
      toast.info("SOS ended — you're safe. Evidence saved.");
      onChanged?.();
    } catch { toast.error("Stop failed"); }
  };

  /* ---------- travel ---------- */
  const saveRoute = async () => {
    if (!newRoute.label.trim()) return toast.error("Label the trip");
    if (!newRoute.frm?.lat || !newRoute.to?.lat) return toast.error("Pick both From and To");
    setSavingRoute(true);
    try {
      await api.post("/child/travel", { ...newRoute, is_active: true });
      toast.success(`${newRoute.label} route active`);
      setNewRoute({ label: "", frm: null, to: null, corridor_m: 200 });
      loadRoutes();
    } catch (e) {
      toast.error(e?.response?.data?.detail || "Save failed");
    } finally { setSavingRoute(false); }
  };

  const toggleRoute = async (r) => {
    try {
      await api.post(`/child/travel/${r.id}/${r.is_active ? "deactivate" : "activate"}`);
      loadRoutes();
    } catch { toast.error("Failed"); }
  };

  const deleteRoute = async (r) => {
    if (!confirm(`Delete "${r.label}" route?`)) return;
    try { await api.delete(`/child/travel/${r.id}`); loadRoutes(); } catch { toast.error("Delete failed"); }
  };

  return (
    <div className="space-y-6">
      {/* Active SOS banner */}
      {activeSos && (
        <div className="rounded-2xl border-2 border-red-300 bg-gradient-to-br from-red-50 to-white p-6 shadow-md" data-testid="woman-sos-active">
          <div className="flex items-start gap-4">
            <div className="grid place-items-center h-14 w-14 rounded-2xl bg-red-500 text-white shadow-lg animate-pulse-slow">
              <Radio className="h-6 w-6" />
            </div>
            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <div className="text-lg font-extrabold text-red-800" style={{ fontFamily: "Manrope" }}>SOS ACTIVE</div>
                <Badge className="rounded-full bg-red-100 text-red-800 border-red-200 hover:bg-red-100 uppercase tracking-widest text-[10px]">
                  {activeSos.reason.replace("_", " ")}
                </Badge>
              </div>
              <div className="mt-1 text-sm text-red-900">
                Started {new Date(activeSos.started_at).toLocaleTimeString()} · {activeSos.shadows_notified} shadow(s) notified · live location every {PING_INTERVAL_MS / 1000}s
              </div>
              <div className="mt-3 flex flex-wrap gap-3 text-xs">
                <span className={cn("inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 font-semibold",
                  audioOn ? "bg-red-100 border-red-200 text-red-800" : "bg-slate-100 border-slate-200 text-slate-600")}>
                  {audioOn ? <Mic className="h-3.5 w-3.5" /> : <MicOff className="h-3.5 w-3.5" />}
                  Audio {audioOn ? "recording" : "off"}
                </span>
                <span className="inline-flex items-center gap-1.5 rounded-full border bg-red-100 border-red-200 text-red-800 px-2.5 py-1 font-semibold">
                  <Radio className="h-3.5 w-3.5" /> {pingCount} location pings sent
                </span>
              </div>
            </div>
            <Button
              onClick={stopSos}
              className="h-12 px-5 rounded-xl bg-slate-900 hover:bg-slate-800 font-semibold"
              data-testid="woman-sos-stop"
            >
              <Square className="h-4 w-4 mr-2" /> I'm safe — end SOS
            </Button>
          </div>
        </div>
      )}

      <div className="grid md:grid-cols-2 gap-6">
        {/* MANUAL SOS + Vehicle */}
        {!activeSos && (
          <div className="rounded-2xl border-2 border-red-200 bg-gradient-to-br from-red-50 to-white p-8 text-center" data-testid="woman-sos-card">
            <div className="text-xs uppercase tracking-widest font-semibold text-red-700">Emergency</div>
            <h3 className="mt-1 text-2xl font-bold text-slate-900" style={{ fontFamily: "Manrope" }}>One-tap panic</h3>
            <p className="mt-2 text-sm text-slate-600 max-w-xs mx-auto">
              Live location + audio evidence + shadow-contact alerts fire immediately. Auto-panic also triggers on biometric distress, route deviation, or long dwell.
            </p>
            <div className="mt-6">
              <button
                type="button"
                data-testid="woman-sos-button"
                onClick={fireSos}
                className="mx-auto flex h-32 w-32 items-center justify-center rounded-full bg-red-500 text-white font-bold text-2xl shadow-[0_0_32px_rgba(239,68,68,0.5)] transition-all hover:bg-red-600 active:scale-95 animate-pulse-slow"
              >
                SOS
              </button>
            </div>
            <div className="mt-6">
              <label className="text-xs font-semibold uppercase tracking-widest text-slate-500">Vehicle number (optional)</label>
              <Input
                value={vehicle}
                onChange={(e) => setVehicle(e.target.value.toUpperCase())}
                placeholder="KA-01-AB-1234"
                className="h-12 mt-1 text-center font-mono"
                data-testid="woman-vehicle-input"
              />
            </div>
          </div>
        )}

        {/* AUTO-PANIC MODEL */}
        <div className="rounded-2xl border border-slate-200 bg-white p-6" data-testid="woman-auto-card">
          <div className="flex items-center gap-3">
            <div className="grid place-items-center h-10 w-10 rounded-xl bg-blue-50 border border-blue-100 text-blue-700">
              <Shield className="h-5 w-5" />
            </div>
            <div>
              <div className="font-semibold text-slate-900">Auto-panic model</div>
              <div className="text-sm text-slate-500">Fires SOS without you tapping when the ring detects danger.</div>
            </div>
          </div>
          <ul className="mt-5 space-y-3 text-sm">
            {[
              ["Biometric distress", "HR + SpO₂ critical or fall detected", "auto_bio"],
              ["Route deviation", "Off active travel path (> corridor width)", "auto_deviation"],
              ["Idle dwell", "No motion for 5+ min during active trip", "auto_dwell"],
            ].map(([t, s, k]) => (
              <li key={k} className="flex items-start gap-3">
                <div className="grid place-items-center h-8 w-8 rounded-lg bg-emerald-50 border border-emerald-100 text-emerald-700">
                  <ShieldAlert className="h-4 w-4" />
                </div>
                <div className="flex-1">
                  <div className="font-semibold text-slate-800">{t}</div>
                  <div className="text-xs text-slate-500">{s}</div>
                </div>
                <Badge className="rounded-full bg-emerald-100 text-emerald-800 border-emerald-200 hover:bg-emerald-100 text-[10px] uppercase tracking-widest">Armed</Badge>
              </li>
            ))}
          </ul>
        </div>
      </div>

      {/* TRAVEL MODE */}
      <div className="rounded-2xl border border-slate-200 bg-white p-6" data-testid="woman-travel-card">
        <div className="flex items-center gap-3">
          <div className="grid place-items-center h-10 w-10 rounded-xl bg-emerald-50 border border-emerald-100 text-emerald-700">
            <Plane className="h-5 w-5" />
          </div>
          <div className="flex-1">
            <div className="font-semibold text-slate-900">Travel mode</div>
            <div className="text-sm text-slate-500">Log a trip so deviation & long stops auto-fire SOS.</div>
          </div>
          <Switch checked={travelToggle} onCheckedChange={setTravelToggle} data-testid="woman-travel-toggle" />
        </div>

        {travelToggle && (
          <div className="mt-5 grid md:grid-cols-2 gap-4">
            <div className="space-y-3">
              <Input
                value={newRoute.label}
                onChange={(e) => setNewRoute((r) => ({ ...r, label: e.target.value }))}
                placeholder="Trip label (e.g. Office, Meeting, Home)"
                className="h-12"
                data-testid="woman-travel-label"
              />
              <div>
                <div className="text-xs font-semibold uppercase tracking-widest text-slate-500 mb-1">From</div>
                <LocationPicker value={newRoute.frm} onChange={(p) => setNewRoute((r) => ({ ...r, frm: p }))} testIdPrefix="woman-travel-from" placeholder="Home / Current location" />
              </div>
              <div>
                <div className="text-xs font-semibold uppercase tracking-widest text-slate-500 mb-1">To</div>
                <LocationPicker value={newRoute.to} onChange={(p) => setNewRoute((r) => ({ ...r, to: p }))} testIdPrefix="woman-travel-to" placeholder="Destination" />
              </div>
              <div>
                <div className="flex items-center justify-between">
                  <label className="text-xs font-semibold uppercase tracking-widest text-slate-500">Corridor width</label>
                  <span className="text-sm text-slate-700 font-semibold">{newRoute.corridor_m} m</span>
                </div>
                <Slider value={[newRoute.corridor_m]} min={50} max={2000} step={50} onValueChange={([v]) => setNewRoute((r) => ({ ...r, corridor_m: v }))} className="mt-3" data-testid="woman-travel-corridor" />
              </div>
              <Button onClick={saveRoute} disabled={savingRoute} className="w-full h-12 rounded-xl bg-blue-600 hover:bg-blue-700 font-semibold" data-testid="woman-travel-save">
                {savingRoute ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : <Play className="h-4 w-4 mr-2" />}
                Save & activate route
              </Button>
            </div>

            <div>
              <div className="text-xs font-semibold uppercase tracking-widest text-slate-500 mb-2">Saved trips</div>
              {routes.length === 0 && (
                <div className="rounded-xl border border-dashed border-slate-300 p-6 text-sm text-slate-500 text-center">No trips yet.</div>
              )}
              <div className="space-y-2">
                {routes.map((r) => (
                  <div key={r.id} className="rounded-xl border border-slate-200 bg-slate-50 p-3 flex items-center gap-3" data-testid={`woman-route-row-${r.id}`}>
                    <div className={cn(
                      "grid place-items-center h-9 w-9 rounded-lg border",
                      r.is_active ? "bg-emerald-100 border-emerald-200 text-emerald-700" : "bg-slate-100 border-slate-200 text-slate-500"
                    )}>
                      <Plane className="h-4 w-4" />
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="text-sm font-semibold text-slate-900 flex items-center gap-2">
                        {r.label}
                        {r.is_active && <Badge className="rounded-full bg-emerald-100 text-emerald-800 border-emerald-200 hover:bg-emerald-100 text-[10px] tracking-widest uppercase">Active</Badge>}
                      </div>
                      <div className="text-xs text-slate-500 line-clamp-1">
                        {r.from_label || `${r.from_lat.toFixed(3)},${r.from_lng.toFixed(3)}`} → {r.to_label || `${r.to_lat.toFixed(3)},${r.to_lng.toFixed(3)}`}
                      </div>
                      <a href={`https://www.google.com/maps/dir/?api=1&origin=${r.from_lat},${r.from_lng}&destination=${r.to_lat},${r.to_lng}`} target="_blank" rel="noopener noreferrer" className="mt-0.5 inline-flex items-center gap-1 text-xs font-semibold text-blue-700">
                        <ExternalLink className="h-3 w-3" /> Open in Maps
                      </a>
                    </div>
                    <Button variant="ghost" size="sm" onClick={() => toggleRoute(r)} className="h-9 w-9 p-0" data-testid={`woman-route-toggle-${r.id}`}>
                      {r.is_active ? <Square className="h-4 w-4" /> : <Play className="h-4 w-4" />}
                    </Button>
                    <Button variant="ghost" size="sm" onClick={() => deleteRoute(r)} className="h-9 w-9 p-0 text-slate-500 hover:text-red-600" data-testid={`woman-route-delete-${r.id}`}>
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Small notes */}
      <div className="rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900" data-testid="woman-privacy-note">
        <b>How auto-actions work in a web app:</b> when SOS fires, the browser will ask once for microphone permission
        (and camera if you enable video). Recording stops as soon as you tap "I'm safe — end SOS". All evidence is stored
        privately in your account. Full silent background recording is only possible in a native mobile wrapper — I can
        prep a Capacitor build when you're ready to publish to Play Store.
      </div>
    </div>
  );
}
