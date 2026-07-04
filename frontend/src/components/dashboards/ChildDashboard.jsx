import React, { useEffect, useState } from "react";
import { toast } from "sonner";
import { MapPin, ShieldCheck, Droplets, Plane, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Slider } from "@/components/ui/slider";
import { api } from "@/api";

export default function ChildDashboard({ latest, onChanged }) {
  const [gf, setGf] = useState({ enabled: false, center_lat: 12.9716, center_lng: 77.5946, radius_m: 500, label: "Home" });
  const [travelMode, setTravelMode] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    api.get("/geofence").then(({ data }) => {
      if (data && data.center_lat) setGf({ ...gf, ...data });
    }).catch(() => {});
    // eslint-disable-next-line
  }, []);

  const useCurrentLoc = () => {
    if (!navigator.geolocation) return toast.error("Geolocation unavailable");
    navigator.geolocation.getCurrentPosition(
      (p) => setGf((g) => ({ ...g, center_lat: p.coords.latitude, center_lng: p.coords.longitude })),
      () => toast.error("Permission denied")
    );
  };

  const save = async () => {
    setSaving(true);
    try {
      await api.post("/geofence", gf);
      toast.success(gf.enabled ? "Geofence active" : "Geofence saved");
      onChanged?.();
    } catch (e) { toast.error("Save failed"); }
    finally { setSaving(false); }
  };

  return (
    <div className="grid md:grid-cols-2 gap-6">
      <div className="rounded-2xl border border-slate-200 bg-white p-6">
        <div className="flex items-center gap-3">
          <div className="grid place-items-center h-10 w-10 rounded-xl bg-blue-50 border border-blue-100 text-blue-700">
            <MapPin className="h-5 w-5" />
          </div>
          <div>
            <div className="font-semibold text-slate-900">Geofencing</div>
            <div className="text-sm text-slate-500">Alert when the child leaves the safe zone.</div>
          </div>
          <Switch checked={gf.enabled} onCheckedChange={(v) => setGf((g) => ({ ...g, enabled: v }))} className="ml-auto" data-testid="child-geofence-toggle" />
        </div>
        <div className="mt-5 space-y-4">
          <div>
            <label className="text-xs font-semibold uppercase tracking-widest text-slate-500">Label</label>
            <Input value={gf.label || ""} onChange={(e) => setGf((g) => ({ ...g, label: e.target.value }))} className="h-12 mt-1" placeholder="Home / School" data-testid="child-geofence-label" />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="text-xs font-semibold uppercase tracking-widest text-slate-500">Center lat</label>
              <Input type="number" value={gf.center_lat} onChange={(e) => setGf((g) => ({ ...g, center_lat: Number(e.target.value) }))} className="h-12 mt-1" step="0.0001" />
            </div>
            <div>
              <label className="text-xs font-semibold uppercase tracking-widest text-slate-500">Center lng</label>
              <Input type="number" value={gf.center_lng} onChange={(e) => setGf((g) => ({ ...g, center_lng: Number(e.target.value) }))} className="h-12 mt-1" step="0.0001" />
            </div>
          </div>
          <div>
            <div className="flex items-center justify-between">
              <label className="text-xs font-semibold uppercase tracking-widest text-slate-500">Radius</label>
              <span className="text-sm text-slate-600 font-semibold">{gf.radius_m} m</span>
            </div>
            <Slider value={[gf.radius_m]} min={50} max={5000} step={50} onValueChange={([v]) => setGf((g) => ({ ...g, radius_m: v }))} className="mt-3" data-testid="child-geofence-radius" />
          </div>

          <div className="flex flex-wrap gap-2">
            <Button variant="outline" className="h-11 rounded-xl border-slate-300" onClick={useCurrentLoc} data-testid="child-geofence-use-current">Use current location</Button>
            <Button className="h-11 rounded-xl bg-blue-600 hover:bg-blue-700" onClick={save} disabled={saving} data-testid="child-geofence-save">
              {saving ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : null} Save geofence
            </Button>
          </div>
        </div>
      </div>

      <div className="rounded-2xl border border-slate-200 bg-white p-6 flex flex-col gap-6">
        <div>
          <div className="flex items-center gap-3">
            <div className="grid place-items-center h-10 w-10 rounded-xl bg-emerald-50 border border-emerald-100 text-emerald-700">
              <Plane className="h-5 w-5" />
            </div>
            <div>
              <div className="font-semibold text-slate-900">Travel mode</div>
              <div className="text-sm text-slate-500">Pause geofence during a planned trip.</div>
            </div>
            <Switch checked={travelMode} onCheckedChange={setTravelMode} className="ml-auto" data-testid="child-travel-toggle" />
          </div>
        </div>

        <div>
          <div className="flex items-center gap-3">
            <div className="grid place-items-center h-10 w-10 rounded-xl bg-red-50 border border-red-100 text-red-700">
              <Droplets className="h-5 w-5" />
            </div>
            <div>
              <div className="font-semibold text-slate-900">Water immersion</div>
              <div className="text-sm text-slate-500">Instant alert when the ring detects submersion.</div>
            </div>
          </div>
          <div className={
            "mt-4 rounded-xl border px-4 py-3 text-sm font-semibold " +
            (latest?.water_immersion ? "bg-red-50 border-red-200 text-red-800" : "bg-emerald-50 border-emerald-200 text-emerald-800")
          } data-testid="child-water-status">
            {latest?.water_immersion ? "Water immersion detected — check now" : "Dry — no immersion detected"}
          </div>
        </div>

        <div>
          <div className="text-xs uppercase tracking-widest text-slate-500 font-semibold">Last location</div>
          <div className="mt-1 text-slate-800 font-semibold">
            {latest?.gps ? `${latest.gps.lat.toFixed(4)}, ${latest.gps.lng.toFixed(4)}` : "No GPS yet"}
          </div>
        </div>
      </div>
    </div>
  );
}
