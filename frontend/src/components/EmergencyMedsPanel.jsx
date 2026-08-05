import React, { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Siren, Pill, ChevronRight } from "lucide-react";
import { api } from "@/api";

/** Big touch-friendly emergency-medicine panel for the dashboard.
 *  One tap → /medicines to manage. Renders nothing until data loads to
 *  avoid empty flash. */
export default function EmergencyMedsPanel() {
  const nav = useNavigate();
  const [meds, setMeds] = useState(null);

  useEffect(() => {
    let alive = true;
    api.get("/meds/emergency").then(({ data }) => { if (alive) setMeds(data || []); }).catch(() => { if (alive) setMeds([]); });
    return () => { alive = false; };
  }, []);

  if (meds == null) return null;

  return (
    <div className="rounded-2xl border border-red-200 bg-gradient-to-br from-red-50 via-white to-red-50 p-5" data-testid="emergency-meds-panel">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <div className="grid place-items-center h-10 w-10 rounded-xl bg-red-600 text-white shadow">
            <Siren className="h-5 w-5" />
          </div>
          <div>
            <div className="text-xs uppercase tracking-widest font-bold text-red-700">Emergency medicines</div>
            <div className="font-bold text-slate-900" style={{ fontFamily: "Manrope" }}>
              {meds.length === 0 ? "No rescue meds saved" : `${meds.length} to grab in a crisis`}
            </div>
          </div>
        </div>
        <button onClick={() => nav("/medicines")} className="text-sm font-semibold text-red-700 hover:text-red-900 inline-flex items-center gap-1" data-testid="emergency-meds-manage">
          Manage <ChevronRight className="h-4 w-4" />
        </button>
      </div>

      {meds.length === 0 ? (
        <button
          onClick={() => nav("/medicines")}
          className="mt-3 w-full rounded-xl border border-dashed border-red-300 bg-white/60 p-4 text-sm text-red-800 hover:bg-white transition"
          data-testid="emergency-meds-empty"
        >
          Tap to add nitroglycerin, salbutamol, insulin, epinephrine or any rescue meds so caregivers know what to reach for.
        </button>
      ) : (
        <div className="mt-4 grid grid-cols-2 sm:grid-cols-3 gap-2">
          {meds.slice(0, 6).map((m) => (
            <div key={m.id} className="rounded-xl border border-red-200 bg-white p-3" data-testid={`emergency-med-tile-${m.id}`}>
              <div className="flex items-start gap-2">
                <Pill className="h-4 w-4 text-red-600 mt-0.5 shrink-0" />
                <div className="min-w-0">
                  <div className="font-bold text-slate-900 truncate text-sm" style={{ fontFamily: "Manrope" }}>{m.name}</div>
                  {m.dosage && <div className="text-xs text-slate-600">{m.dosage}</div>}
                  {m.frequency && <div className="text-[11px] text-slate-500 truncate">{m.frequency}</div>}
                </div>
              </div>
            </div>
          ))}
          {meds.length > 6 && (
            <button
              onClick={() => nav("/medicines")}
              className="rounded-xl border border-red-300 bg-white p-3 text-sm font-semibold text-red-700 hover:bg-red-100"
              data-testid="emergency-meds-more"
            >
              +{meds.length - 6} more →
            </button>
          )}
        </div>
      )}
    </div>
  );
}
