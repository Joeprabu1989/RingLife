import React, { useCallback, useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { toast } from "sonner";
import { Camera, Loader2, Pill, Plus, Siren, Trash2, Sparkles, AlertTriangle, Check } from "lucide-react";
import Header from "@/components/Header";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Badge } from "@/components/ui/badge";
import { api } from "@/api";

export default function Medicines() {
  const navigate = useNavigate();
  const [meds, setMeds] = useState([]);
  const [scanning, setScanning] = useState(false);
  const [showAdd, setShowAdd] = useState(false);
  const [form, setForm] = useState({ name: "", dosage: "", frequency: "", is_emergency: false, notes: "" });
  const [saving, setSaving] = useState(false);
  const cameraRef = useRef(null);

  const load = useCallback(async () => {
    try {
      const { data } = await api.get("/meds");
      setMeds(data);
    } catch { /* ignore */ }
  }, []);

  useEffect(() => { load(); }, [load]);

  const onScan = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setScanning(true);
    try {
      const fd = new FormData();
      fd.append("file", file);
      const { data } = await api.post("/meds/scan", fd, { headers: { "Content-Type": "multipart/form-data" } });
      toast.success(`Added ${data.name}${data.dosage ? " " + data.dosage : ""}`);
      load();
    } catch (e) {
      toast.error(e?.response?.data?.detail || "Scan failed — try a clearer photo");
    } finally {
      setScanning(false);
    }
  };

  const addManual = async () => {
    if (!form.name.trim()) return toast.error("Name required");
    setSaving(true);
    try {
      await api.post("/meds", form);
      toast.success("Added");
      setShowAdd(false);
      setForm({ name: "", dosage: "", frequency: "", is_emergency: false, notes: "" });
      load();
    } catch { toast.error("Add failed"); }
    finally { setSaving(false); }
  };

  const toggleEmergency = async (m) => {
    try {
      await api.patch(`/meds/${m.id}`, { is_emergency: !m.is_emergency });
      load();
    } catch { toast.error("Update failed"); }
  };

  const del = async (m) => {
    if (!window.confirm(`Remove ${m.name}?`)) return;
    try {
      await api.delete(`/meds/${m.id}`);
      setMeds((xs) => xs.filter((x) => x.id !== m.id));
    } catch { toast.error("Delete failed"); }
  };

  const emergencyMeds = meds.filter((m) => m.is_emergency);
  const regular = meds.filter((m) => !m.is_emergency);

  return (
    <div className="min-h-screen bg-slate-50">
      <Header />
      <div className="mx-auto max-w-4xl px-4 sm:px-6 lg:px-8 py-8 md:py-12">
        <div className="flex items-start justify-between flex-wrap gap-4">
          <div>
            <div className="text-xs uppercase tracking-widest font-semibold text-emerald-700">Patient care</div>
            <h1 className="mt-1 text-3xl md:text-4xl font-extrabold text-slate-900 tracking-tight" style={{ fontFamily: "Manrope" }}>
              Medicines
            </h1>
            <p className="mt-2 text-slate-600 max-w-xl">
              Scan a strip and AI extracts the drug automatically. Star anything critical — those show at the top of the dashboard for one-tap access during emergencies.
            </p>
          </div>
          <Button variant="outline" onClick={() => navigate("/dashboard")} className="h-11 rounded-xl border-slate-300" data-testid="meds-back-btn">
            ← Dashboard
          </Button>
        </div>

        {/* Action row */}
        <div className="mt-6 grid sm:grid-cols-2 gap-3">
          <button
            onClick={() => cameraRef.current?.click()}
            disabled={scanning}
            className="group relative h-24 rounded-2xl border-2 border-dashed border-blue-300 bg-gradient-to-br from-blue-50 to-white hover:from-blue-100 hover:border-blue-500 transition-all flex items-center gap-4 px-6 text-left disabled:opacity-60"
            data-testid="meds-scan-btn"
          >
            <div className="grid place-items-center h-14 w-14 rounded-2xl bg-blue-600 text-white shadow-lg group-hover:scale-105 transition-transform">
              {scanning ? <Loader2 className="h-6 w-6 animate-spin" /> : <Camera className="h-6 w-6" />}
            </div>
            <div className="min-w-0">
              <div className="font-bold text-slate-900 flex items-center gap-1.5">
                Scan medicine strip <Sparkles className="h-4 w-4 text-blue-600" />
              </div>
              <div className="text-sm text-slate-600 mt-0.5">
                {scanning ? "AI reading the label…" : "Take a photo — AI adds it in seconds"}
              </div>
            </div>
          </button>

          <button
            onClick={() => setShowAdd(true)}
            className="h-24 rounded-2xl border border-slate-300 bg-white hover:border-slate-400 hover:bg-slate-50 transition-all flex items-center gap-4 px-6 text-left"
            data-testid="meds-add-manual-btn"
          >
            <div className="grid place-items-center h-14 w-14 rounded-2xl bg-slate-100 text-slate-700 border border-slate-200">
              <Plus className="h-6 w-6" />
            </div>
            <div>
              <div className="font-bold text-slate-900">Add manually</div>
              <div className="text-sm text-slate-600 mt-0.5">Type the name and dosage yourself</div>
            </div>
          </button>
        </div>

        <input
          ref={cameraRef}
          type="file"
          accept="image/*"
          capture="environment"
          className="hidden"
          onChange={onScan}
          data-testid="meds-camera-input"
        />

        {/* Manual add form */}
        {showAdd && (
          <div className="mt-4 rounded-2xl border border-slate-200 bg-white p-5 space-y-3" data-testid="meds-add-form">
            <div className="grid sm:grid-cols-2 gap-3">
              <div>
                <label className="text-xs font-semibold uppercase tracking-widest text-slate-500">Medicine name</label>
                <Input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="e.g. Amlodipine" className="h-11 mt-1" data-testid="meds-add-name" />
              </div>
              <div>
                <label className="text-xs font-semibold uppercase tracking-widest text-slate-500">Dosage</label>
                <Input value={form.dosage} onChange={(e) => setForm({ ...form, dosage: e.target.value })} placeholder="e.g. 5 mg" className="h-11 mt-1" data-testid="meds-add-dosage" />
              </div>
              <div>
                <label className="text-xs font-semibold uppercase tracking-widest text-slate-500">Frequency</label>
                <Input value={form.frequency} onChange={(e) => setForm({ ...form, frequency: e.target.value })} placeholder="e.g. Once daily after dinner" className="h-11 mt-1" data-testid="meds-add-freq" />
              </div>
              <div className="flex items-center justify-between rounded-xl border border-slate-200 bg-slate-50 px-3 mt-6 sm:mt-0">
                <div className="flex items-center gap-2 py-3">
                  <Siren className="h-4 w-4 text-red-600" />
                  <span className="text-sm font-semibold text-slate-800">Emergency / rescue med</span>
                </div>
                <Switch checked={form.is_emergency} onCheckedChange={(v) => setForm({ ...form, is_emergency: v })} data-testid="meds-add-emerg-toggle" />
              </div>
            </div>
            <div className="flex gap-2 pt-1">
              <Button onClick={addManual} disabled={saving} className="rounded-xl bg-blue-600 hover:bg-blue-700 h-11 px-5 font-semibold" data-testid="meds-add-save">
                {saving ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : <Check className="h-4 w-4 mr-2" />}
                Save
              </Button>
              <Button variant="outline" onClick={() => setShowAdd(false)} className="rounded-xl h-11 border-slate-300" data-testid="meds-add-cancel">Cancel</Button>
            </div>
          </div>
        )}

        {/* Emergency section */}
        {emergencyMeds.length > 0 && (
          <div className="mt-8">
            <div className="flex items-center gap-2 mb-3">
              <Siren className="h-4 w-4 text-red-600" />
              <div className="text-xs uppercase tracking-widest font-bold text-red-700">Emergency medicines</div>
              <Badge className="rounded-full bg-red-100 text-red-800 border-red-200 hover:bg-red-100">{emergencyMeds.length}</Badge>
            </div>
            <div className="grid sm:grid-cols-2 gap-3">
              {emergencyMeds.map((m) => (
                <MedCard key={m.id} m={m} onToggle={toggleEmergency} onDelete={del} accent="red" />
              ))}
            </div>
          </div>
        )}

        {/* Regular section */}
        <div className="mt-8">
          <div className="flex items-center gap-2 mb-3">
            <Pill className="h-4 w-4 text-slate-500" />
            <div className="text-xs uppercase tracking-widest font-bold text-slate-600">Daily medications</div>
            <Badge className="rounded-full bg-slate-100 text-slate-700 border-slate-200 hover:bg-slate-100">{regular.length}</Badge>
          </div>
          {regular.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center text-slate-500">
              {emergencyMeds.length === 0 ? "No medicines yet. Scan a strip or add manually to get started." : "No non-emergency medicines yet."}
            </div>
          ) : (
            <div className="grid sm:grid-cols-2 gap-3">
              {regular.map((m) => (
                <MedCard key={m.id} m={m} onToggle={toggleEmergency} onDelete={del} accent="slate" />
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function MedCard({ m, onToggle, onDelete, accent = "slate" }) {
  const tone = accent === "red"
    ? "border-red-200 bg-gradient-to-br from-red-50 to-white"
    : "border-slate-200 bg-white";
  return (
    <div className={`rounded-2xl border ${tone} p-4 flex flex-col gap-3`} data-testid={`med-card-${m.id}`}>
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="font-bold text-slate-900 truncate" style={{ fontFamily: "Manrope" }}>
            {m.name}
          </div>
          {m.generic_name && m.generic_name.toLowerCase() !== m.name.toLowerCase() && (
            <div className="text-xs text-slate-500 truncate">{m.generic_name}</div>
          )}
          <div className="mt-1 flex flex-wrap items-center gap-1.5">
            {m.dosage && <Badge className="rounded-full bg-slate-100 text-slate-700 border-slate-200 hover:bg-slate-100 text-[10px]">{m.dosage}</Badge>}
            {m.frequency && <Badge className="rounded-full bg-blue-50 text-blue-700 border-blue-200 hover:bg-blue-50 text-[10px]">{m.frequency}</Badge>}
            {m.source === "scan" && <Badge className="rounded-full bg-emerald-50 text-emerald-700 border-emerald-200 hover:bg-emerald-50 text-[10px]"><Sparkles className="h-2.5 w-2.5 mr-0.5" />AI</Badge>}
          </div>
        </div>
        <Button variant="ghost" size="icon" onClick={() => onDelete(m)} className="h-8 w-8 text-slate-400 hover:text-red-600" data-testid={`med-del-${m.id}`}>
          <Trash2 className="h-4 w-4" />
        </Button>
      </div>
      <div className="flex items-center justify-between rounded-xl border border-slate-200 bg-slate-50 px-3 py-2">
        <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-700">
          <Siren className={"h-3.5 w-3.5 " + (m.is_emergency ? "text-red-600" : "text-slate-400")} />
          Emergency
        </div>
        <Switch checked={!!m.is_emergency} onCheckedChange={() => onToggle(m)} data-testid={`med-emerg-toggle-${m.id}`} />
      </div>
    </div>
  );
}
