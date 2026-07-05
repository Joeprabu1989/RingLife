import React, { useCallback, useState } from "react";
import { Search, Navigation, Loader2, Pin, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { api } from "@/api";

/** HTML5 geolocation helper. */
export function useMyLocation() {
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

/** Reusable location picker — search + "use my location" + selected pin card. */
export default function LocationPicker({ value, onChange, placeholder = "Search address or landmark…", testIdPrefix }) {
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
      if ((data.results || []).length === 0) toast.info("No matches — try 'Use my location' instead.");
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
