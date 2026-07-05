import React, { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import {
  Baby, Building2, Droplets, ExternalLink, Home, Loader2, MapPin, Navigation, Pin,
  Plane, Play, School, Search, Square, Trash2, X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Slider } from "@/components/ui/slider";
import { Badge } from "@/components/ui/badge";
import { api } from "@/api";
import { cn } from "@/lib/utils";

/** Small hook: use HTML5 geolocation. */
function useMyLocation() {
  const [busy, setBusy] = useState(false);
  const grab = useCallback(() => new Promise((resolve, reject) => {
    if (!navigator.geolocation) return reject(new Error("Geolocation unavailable"));
    setBusy(true);
    navigator.geolocation.getCurrentPosition(
      (p) => { setBusy(false); resolve({ lat: p.coords.latitude, lng: p.coords.longitude }); },
      (err) => { setBusy(false); reject(err); },
      { enableHighAccuracy: true, timeout: 6000 }
    );
  }), []);
  return { grab, busy };
}

/** Reusable location picker — search + "use my location". */
function LocationPicker({ value, onChange, placeholder = "Search address or landmark…", testIdPrefix }) {
  const [q, setQ] = useState("");
  const [results, setResults] = useState([]);
  const [open, setOpen] = useState(false);
  const [searching, setSearching] = useState(false);
  const { grab, busy: gpsBusy } = useMyLocation();

  const search = async () => {
    if (q.trim().length < 3) return;
    setSearching(true);
    try {
      const { data } = await api.get("/geo/search", { params: { q, limit: 5 } });
      setResults(data.results || []);
      setOpen(true);
    } catch { toast.error("Search unavailable"); }
    finally { setSearching(false); }
  };

  const useCurrent = async () => {
    try {
      const p = await grab();
      onChange({ lat: p.lat, lng: p.lng, label: "Current location" });
      toast.success("Location captured");
    } catch { toast.error("Permission denied"); }
  };

  const pick = (r) => {
    onChange({ lat: r.lat, lng: r.lng, label: r.label });
    setOpen(false);
    setQ("");
  };

  return (
    <div className="relative">
      <div className="flex gap-2">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
          <Input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && (e.preventDefault(), search())}
            placeholder={placeholder}
            className="h-12 pl-9"
            data-testid={`${testIdPrefix}-search-input`}
          />
        </div>
        <Button type="button" variant="outline" onClick={search} disabled={searching || q.trim().length < 3} className="h-12 rounded-xl border-slate-300" data-testid={`${testIdPrefix}-search-btn`}>
          {searching ? <Loader2 className="h-4 w-4 animate-spin" /> : "Search"}
        </Button>
        <Button type="button" variant="outline" onClick={useCurrent} disabled={gpsBusy} className="h-12 rounded-xl border-slate-300 whitespace-nowrap" data-testid={`${testIdPrefix}-use-current`} title="Use my current location">
          {gpsBusy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Navigation className="h-4 w-4" />}
        </Button>
      </div>

      {open && results.length > 0 && (
        <div className="absolute z-20 mt-1 w-full rounded-xl border border-slate-200 bg-white shadow-lg max-h-60 overflow-auto">
          {results.map((r, i) => (
            <button
              type="button" key={i}
              onClick={() => pick(r)}
              className="w-full text-left px-3 py-2 text-sm hover:bg-slate-50 border-b border-slate-100 last:border-0"
              data-testid={`${testIdPrefix}-result-${i}`}
            >
              <div className="font-medium text-slate-900 line-clamp-1">{r.label}</div>
              <div className="text-xs text-slate-500 font-mono">{r.lat.toFixed(4)}, {r.lng.toFixed(4)}</div>
            </button>
          ))}
        </div>
      )}

      {value?.lat && (
        <div className="mt-3 rounded-xl bg-slate-50 border border-slate-200 p-3 flex items-start gap-2" data-testid={`${testIdPrefix}-selected`}>
          <Pin className="h-4 w-4 text-blue-600 mt-0.5 shrink-0" />
          <div className="min-w-0 flex-1">
            <div className="text-sm font-medium text-slate-900 line-clamp-2">{value.label || `${value.lat.toFixed(4)}, ${value.lng.toFixed(4)}`}</div>
            <div className="text-xs text-slate-500 font-mono">{value.lat.toFixed(5)}, {value.lng.toFixed(5)}</div>
          </div>
          <button type="button" onClick={() => onChange(null)} className="text-slate-400 hover:text-slate-700" title="Clear" data-testid={`${testIdPrefix}-clear`}>
            <X className="h-4 w-4" />
          </button>
        </div>
      )}
    </div>
  );
}

function OpenInMapsBtn({ point, label = "Open in Maps" }) {
  if (!point?.lat) return null;
  const href = `https://www.google.com/maps/search/?api=1&query=${point.lat},${point.lng}`;
  return (
    <a href={href} target="_blank" rel="noopener noreferrer"
       className="inline-flex items-center gap-1 text-xs font-semibold text-blue-700 hover:text-blue-900" data-testid="open-in-maps">
      <ExternalLink className="h-3.5 w-3.5" /> {label}
    </a>
  );
}

/* -------------------- Child dashboard -------------------- */

export default function ChildDashboard({ latest, onChanged }) {
  const [gf, setGf] = useState({ enabled: false, center_lat: null, center_lng: null, radius_m: 500, label: "Home" });
  const [savingGf, setSavingGf] = useState(false);
  const [routes, setRoutes] = useState([]);
  const [newRoute, setNewRoute] = useState({ label: "", frm: null, to: null, corridor_m: 200 });
  const [savingRoute, setSavingRoute] = useState(false);

  useEffect(() => {
    api.get("/geofence").then(({ data }) => {
      if (data && data.center_lat != null) setGf((g) => ({ ...g, ...data }));
    }).catch(() => {});
    loadRoutes();
  }, []);

  const loadRoutes = async () => {
    try {
      const { data } = await api.get("/child/travel");
      setRoutes(data);
    } catch { /* ignore */ }
  };

  const saveGeofence = async () => {
    if (gf.center_lat == null || gf.center_lng == null) return toast.error("Pick a safe-zone location first");
    setSavingGf(true);
    try {
      await api.post("/geofence", gf);
      toast.success(gf.enabled ? "Safe zone active" : "Safe zone saved");
      onChanged?.();
    } catch { toast.error("Save failed"); }
    finally { setSavingGf(false); }
  };

  const setGfLocation = (p) => {
    if (!p) return setGf((g) => ({ ...g, center_lat: null, center_lng: null }));
    setGf((g) => ({ ...g, center_lat: p.lat, center_lng: p.lng, label: p.label || g.label }));
  };

  const saveRoute = async () => {
    if (!newRoute.label.trim()) return toast.error("Give this trip a label (e.g. School)");
    if (!newRoute.frm?.lat || !newRoute.to?.lat) return toast.error("Pick both From and To locations");
    setSavingRoute(true);
    try {
      await api.post("/child/travel", { ...newRoute, is_active: true });
      toast.success(`${newRoute.label} route activated`);
      setNewRoute({ label: "", frm: null, to: null, corridor_m: 200 });
      loadRoutes();
      onChanged?.();
    } catch (e) {
      toast.error(e?.response?.data?.detail || "Save failed");
    } finally { setSavingRoute(false); }
  };

  const toggleRoute = async (r) => {
    try {
      if (r.is_active) {
        await api.post(`/child/travel/${r.id}/deactivate`);
      } else {
        await api.post(`/child/travel/${r.id}/activate`);
      }
      loadRoutes();
    } catch { toast.error("Failed"); }
  };

  const deleteRoute = async (r) => {
    if (!confirm(`Delete "${r.label}" route?`)) return;
    try {
      await api.delete(`/child/travel/${r.id}`);
      loadRoutes();
    } catch { toast.error("Delete failed"); }
  };

  const lastGps = latest?.gps;

  return (
    <div className="grid md:grid-cols-2 gap-6">
      {/* SAFE ZONE (geofence) */}
      <div className="rounded-2xl border border-slate-200 bg-white p-6" data-testid="child-geofence-card">
        <div className="flex items-center gap-3">
          <div className="grid place-items-center h-10 w-10 rounded-xl bg-blue-50 border border-blue-100 text-blue-700">
            <Home className="h-5 w-5" />
          </div>
          <div className="flex-1">
            <div className="font-semibold text-slate-900">Safe zone</div>
            <div className="text-sm text-slate-500">Alert when your child leaves this area.</div>
          </div>
          <Switch checked={gf.enabled} onCheckedChange={(v) => setGf((g) => ({ ...g, enabled: v }))} data-testid="child-geofence-toggle" />
        </div>

        <div className="mt-5 space-y-4">
          <div>
            <label className="text-xs font-semibold uppercase tracking-widest text-slate-500">Label</label>
            <Input value={gf.label || ""} onChange={(e) => setGf((g) => ({ ...g, label: e.target.value }))} className="h-12 mt-1" placeholder="Home / Grandma's / …" data-testid="child-geofence-label" />
          </div>

          <div>
            <div className="text-xs font-semibold uppercase tracking-widest text-slate-500 mb-1">Safe zone location</div>
            <LocationPicker
              value={gf.center_lat != null ? { lat: gf.center_lat, lng: gf.center_lng, label: gf.label } : null}
              onChange={setGfLocation}
              placeholder="Search e.g. Indiranagar Bangalore"
              testIdPrefix="child-geofence-loc"
            />
          </div>

          <div>
            <div className="flex items-center justify-between">
              <label className="text-xs font-semibold uppercase tracking-widest text-slate-500">Radius</label>
              <span className="text-sm text-slate-700 font-semibold">{gf.radius_m} m</span>
            </div>
            <Slider value={[gf.radius_m]} min={50} max={5000} step={50} onValueChange={([v]) => setGf((g) => ({ ...g, radius_m: v }))} className="mt-3" data-testid="child-geofence-radius" />
          </div>

          <Button
            onClick={saveGeofence} disabled={savingGf}
            className="h-12 rounded-xl bg-blue-600 hover:bg-blue-700 w-full font-semibold"
            data-testid="child-geofence-save"
          >
            {savingGf ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : null}
            Save safe zone
          </Button>
        </div>
      </div>

      {/* TRAVEL MODE */}
      <div className="rounded-2xl border border-slate-200 bg-white p-6" data-testid="child-travel-card">
        <div className="flex items-center gap-3">
          <div className="grid place-items-center h-10 w-10 rounded-xl bg-emerald-50 border border-emerald-100 text-emerald-700">
            <Plane className="h-5 w-5" />
          </div>
          <div>
            <div className="font-semibold text-slate-900">Travel mode</div>
            <div className="text-sm text-slate-500">Label a trip (School / Class) with From → To. Alerts fire if the ring strays.</div>
          </div>
        </div>

        <div className="mt-5 space-y-3">
          <div className="flex gap-2 flex-wrap">
            {[
              ["School", School],
              ["Tuition", Building2],
              ["Grandma's", Home],
            ].map(([tag, Icon]) => (
              <button
                key={tag}
                type="button"
                onClick={() => setNewRoute((r) => ({ ...r, label: tag }))}
                className={cn(
                  "inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold transition-colors",
                  newRoute.label === tag ? "bg-slate-900 text-white border-slate-900" : "bg-white text-slate-700 border-slate-300 hover:bg-slate-50"
                )}
                data-testid={`child-travel-preset-${tag.toLowerCase().replace(/[^a-z]/g, "")}`}
              >
                <Icon className="h-3.5 w-3.5" /> {tag}
              </button>
            ))}
          </div>

          <Input
            value={newRoute.label}
            onChange={(e) => setNewRoute((r) => ({ ...r, label: e.target.value }))}
            placeholder="Or type a custom label (e.g. Music class)"
            className="h-12"
            data-testid="child-travel-label"
          />

          <div>
            <div className="text-xs font-semibold uppercase tracking-widest text-slate-500 mb-1">From</div>
            <LocationPicker value={newRoute.frm} onChange={(p) => setNewRoute((r) => ({ ...r, frm: p }))} testIdPrefix="child-travel-from" placeholder="Home / Current location" />
          </div>

          <div>
            <div className="text-xs font-semibold uppercase tracking-widest text-slate-500 mb-1">To</div>
            <LocationPicker value={newRoute.to} onChange={(p) => setNewRoute((r) => ({ ...r, to: p }))} testIdPrefix="child-travel-to" placeholder="School / Destination" />
          </div>

          <div>
            <div className="flex items-center justify-between">
              <label className="text-xs font-semibold uppercase tracking-widest text-slate-500">Corridor width</label>
              <span className="text-sm text-slate-700 font-semibold">{newRoute.corridor_m} m</span>
            </div>
            <Slider value={[newRoute.corridor_m]} min={50} max={2000} step={50} onValueChange={([v]) => setNewRoute((r) => ({ ...r, corridor_m: v }))} className="mt-3" data-testid="child-travel-corridor" />
            <div className="text-xs text-slate-500 mt-1">Alerts fire if the ring is more than this far from the path.</div>
          </div>

          <Button
            onClick={saveRoute} disabled={savingRoute}
            className="w-full h-12 rounded-xl bg-blue-600 hover:bg-blue-700 font-semibold"
            data-testid="child-travel-save"
          >
            {savingRoute ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : <Play className="h-4 w-4 mr-2" />}
            Save & activate route
          </Button>
        </div>

        {routes.length > 0 && (
          <div className="mt-6 space-y-2">
            <div className="text-xs font-semibold uppercase tracking-widest text-slate-500">Saved trips</div>
            {routes.map((r) => (
              <div key={r.id} className="rounded-xl border border-slate-200 bg-slate-50 p-3 flex items-center gap-3" data-testid={`child-route-row-${r.id}`}>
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
                  <a href={`https://www.google.com/maps/dir/?api=1&origin=${r.from_lat},${r.from_lng}&destination=${r.to_lat},${r.to_lng}`} target="_blank" rel="noopener noreferrer" className="mt-0.5 inline-flex items-center gap-1 text-xs font-semibold text-blue-700 hover:text-blue-900" data-testid={`child-route-open-${r.id}`}>
                    <ExternalLink className="h-3 w-3" /> Open route in Maps
                  </a>
                </div>
                <Button variant="ghost" size="sm" onClick={() => toggleRoute(r)} className="h-9 w-9 p-0 text-slate-500 hover:text-blue-700" data-testid={`child-route-toggle-${r.id}`} title={r.is_active ? "Deactivate" : "Activate"}>
                  {r.is_active ? <Square className="h-4 w-4" /> : <Play className="h-4 w-4" />}
                </Button>
                <Button variant="ghost" size="sm" onClick={() => deleteRoute(r)} className="h-9 w-9 p-0 text-slate-500 hover:text-red-600" data-testid={`child-route-delete-${r.id}`}>
                  <Trash2 className="h-4 w-4" />
                </Button>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* WATER IMMERSION */}
      <div className="rounded-2xl border border-slate-200 bg-white p-6" data-testid="child-water-card">
        <div className="flex items-center gap-3">
          <div className="grid place-items-center h-10 w-10 rounded-xl bg-red-50 border border-red-100 text-red-700">
            <Droplets className="h-5 w-5" />
          </div>
          <div>
            <div className="font-semibold text-slate-900">Water immersion</div>
            <div className="text-sm text-slate-500">Instant alert when the ring detects submersion.</div>
          </div>
        </div>
        <div className={cn(
          "mt-4 rounded-xl border px-4 py-3 text-sm font-semibold",
          latest?.water_immersion ? "bg-red-50 border-red-200 text-red-800 animate-pulse" : "bg-emerald-50 border-emerald-200 text-emerald-800"
        )} data-testid="child-water-status">
          {latest?.water_immersion ? "Water immersion detected — check now" : "Dry — no immersion detected"}
        </div>
      </div>

      {/* LAST LOCATION */}
      <div className="rounded-2xl border border-slate-200 bg-white p-6" data-testid="child-lastloc-card">
        <div className="flex items-center gap-3">
          <div className="grid place-items-center h-10 w-10 rounded-xl bg-blue-50 border border-blue-100 text-blue-700">
            <MapPin className="h-5 w-5" />
          </div>
          <div>
            <div className="font-semibold text-slate-900">Last location</div>
            <div className="text-sm text-slate-500">Where the ring reported from last.</div>
          </div>
        </div>
        {lastGps ? (
          <div className="mt-4 rounded-xl border border-slate-200 bg-slate-50 p-4">
            <div className="text-sm text-slate-800 font-mono">
              {lastGps.lat.toFixed(5)}, {lastGps.lng.toFixed(5)}
            </div>
            {latest?.created_at && (
              <div className="text-xs text-slate-500 mt-1">Reported {new Date(latest.created_at).toLocaleString()}</div>
            )}
            <div className="mt-3">
              <a
                href={`https://www.google.com/maps/search/?api=1&query=${lastGps.lat},${lastGps.lng}`}
                target="_blank" rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 text-white px-4 py-2 text-sm font-semibold hover:bg-blue-700"
                data-testid="child-lastloc-open"
              >
                <ExternalLink className="h-4 w-4" /> Open in Google Maps
              </a>
            </div>
          </div>
        ) : (
          <div className="mt-4 rounded-xl border border-dashed border-slate-300 bg-slate-50 p-4 text-sm text-slate-500 text-center">
            No GPS from the ring yet.
          </div>
        )}
      </div>
    </div>
  );
}
