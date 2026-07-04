import React, { useEffect, useState } from "react";
import { PersonStanding, Pill, HeartPulse, ShieldAlert } from "lucide-react";
import { Switch } from "@/components/ui/switch";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { toast } from "sonner";
import { api } from "@/api";

export default function AgedDashboard({ latest, onChanged }) {
  const [medical, setMedical] = useState(null);
  const [autoDispatch, setAutoDispatch] = useState(true);
  const [newMed, setNewMed] = useState("");

  useEffect(() => {
    api.get("/profile/medical").then(({ data }) => setMedical(data)).catch(() => {});
  }, []);

  const addMed = async () => {
    if (!newMed.trim()) return;
    const list = [...(medical?.medications || []), newMed.trim()];
    try {
      await api.post("/profile/medical", {
        blood_group: medical?.blood_group || null,
        use_default_thresholds: medical?.use_default_thresholds ?? true,
        thresholds: medical?.thresholds || null,
        chronic_conditions: medical?.chronic_conditions || [],
        medications: list,
        notes: medical?.notes || null,
      });
      setMedical((m) => ({ ...(m || {}), medications: list }));
      setNewMed("");
      toast.success("Medication added");
    } catch { toast.error("Could not save"); }
  };

  const fallDetected = latest?.fall_detected;

  return (
    <div className="grid md:grid-cols-2 gap-6">
      <div className={
        "rounded-2xl border p-6 " +
        (fallDetected ? "bg-red-50 border-red-200" : "bg-white border-slate-200")
      }>
        <div className="flex items-center gap-3">
          <div className={
            "grid place-items-center h-10 w-10 rounded-xl " +
            (fallDetected ? "bg-red-100 text-red-700" : "bg-emerald-50 border border-emerald-100 text-emerald-700")
          }>
            <PersonStanding className="h-5 w-5" />
          </div>
          <div>
            <div className="font-semibold text-slate-900">Fall detection</div>
            <div className="text-sm text-slate-500">Auto-dispatch a critical alert on impact.</div>
          </div>
        </div>
        <div className={
          "mt-5 rounded-xl border px-4 py-3 text-sm font-semibold " +
          (fallDetected ? "bg-red-100 border-red-200 text-red-800 animate-pulse" : "bg-emerald-50 border-emerald-200 text-emerald-800")
        } data-testid="aged-fall-status">
          {fallDetected ? "FALL DETECTED — dispatch in progress" : "All good — no falls detected"}
        </div>
        <div className="mt-5 flex items-center justify-between rounded-xl border border-slate-200 p-3">
          <div>
            <div className="font-semibold text-slate-900 text-sm">Auto-dispatch to shadows</div>
            <div className="text-xs text-slate-500">Notify all shadow contacts + 108 hook</div>
          </div>
          <Switch checked={autoDispatch} onCheckedChange={setAutoDispatch} data-testid="aged-auto-dispatch" />
        </div>
      </div>

      <div className="rounded-2xl border border-slate-200 bg-white p-6">
        <div className="flex items-center gap-3">
          <div className="grid place-items-center h-10 w-10 rounded-xl bg-blue-50 border border-blue-100 text-blue-700">
            <Pill className="h-5 w-5" />
          </div>
          <div>
            <div className="font-semibold text-slate-900">Medication reminders</div>
            <div className="text-sm text-slate-500">Simple, quick list.</div>
          </div>
        </div>
        <div className="mt-4 flex gap-2">
          <Input value={newMed} onChange={(e) => setNewMed(e.target.value)} placeholder="e.g. Amlodipine 5mg after breakfast" className="h-12" data-testid="aged-med-input" />
          <Button onClick={addMed} className="h-12 rounded-xl bg-blue-600 hover:bg-blue-700" data-testid="aged-med-add">Add</Button>
        </div>
        <ul className="mt-4 space-y-2">
          {(medical?.medications || []).map((m, i) => (
            <li key={i} className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-2 text-sm text-slate-800 flex items-center gap-2" data-testid={`aged-med-item-${i}`}>
              <Pill className="h-4 w-4 text-blue-600" /> {m}
            </li>
          ))}
          {(medical?.medications || []).length === 0 && (
            <li className="text-sm text-slate-500">No medications added yet.</li>
          )}
        </ul>
      </div>

      <div className="md:col-span-2 rounded-2xl border border-slate-200 bg-white p-6">
        <div className="flex items-center gap-3">
          <div className="grid place-items-center h-10 w-10 rounded-xl bg-amber-50 border border-amber-100 text-amber-800">
            <HeartPulse className="h-5 w-5" />
          </div>
          <div>
            <div className="font-semibold text-slate-900">Chronic conditions</div>
            <div className="text-sm text-slate-500">Overlays help interpret vitals in context.</div>
          </div>
        </div>
        <div className="mt-4 flex flex-wrap gap-2">
          {(medical?.chronic_conditions || []).length === 0 && (
            <span className="text-sm text-slate-500">None listed. Add these in Profile → Medical.</span>
          )}
          {(medical?.chronic_conditions || []).map((c, i) => (
            <span key={i} className="rounded-full bg-amber-100 text-amber-900 px-3 py-1 text-sm font-semibold border border-amber-200">{c}</span>
          ))}
        </div>
      </div>
    </div>
  );
}
