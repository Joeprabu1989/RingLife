import React, { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { toast } from "sonner";
import { ArrowRight, Loader2 } from "lucide-react";
import Header from "@/components/Header";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";
import { api } from "@/api";

const BLOOD = ["A+","A-","B+","B-","AB+","AB-","O+","O-"];

export default function ProfileMedical() {
  const navigate = useNavigate();
  const [defaults, setDefaults] = useState({});
  const [useDefault, setUseDefault] = useState(true);
  const [thresholds, setThresholds] = useState({});
  const [blood, setBlood] = useState("");
  const [conditions, setConditions] = useState("");
  const [meds, setMeds] = useState("");
  const [notes, setNotes] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    api.get("/thresholds/default").then(({ data }) => {
      setDefaults(data);
      setThresholds(data);
    });
    api.get("/profile/medical").then(({ data }) => {
      if (!data) return;
      if (data.blood_group) setBlood(data.blood_group);
      if (data.use_default_thresholds !== undefined) setUseDefault(data.use_default_thresholds);
      if (data.thresholds) setThresholds(data.thresholds);
      if (Array.isArray(data.chronic_conditions)) setConditions(data.chronic_conditions.join(", "));
      if (Array.isArray(data.medications)) setMeds(data.medications.join(", "));
      if (data.notes) setNotes(data.notes);
    }).catch(() => {});
  }, []);

  const updateThreshold = (metric, key, value) => {
    setThresholds((t) => ({ ...t, [metric]: { ...t[metric], [key]: Number(value) } }));
  };

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      await api.post("/profile/medical", {
        blood_group: blood || null,
        use_default_thresholds: useDefault,
        thresholds: useDefault ? defaults : thresholds,
        chronic_conditions: conditions.split(",").map((s) => s.trim()).filter(Boolean),
        medications: meds.split(",").map((s) => s.trim()).filter(Boolean),
        notes: notes || null,
      });
      toast.success("Medical details saved");
      navigate("/documents");
    } catch (e) {
      toast.error(e?.response?.data?.detail || "Save failed");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50">
      <Header />
      <div className="mx-auto max-w-3xl px-4 sm:px-6 lg:px-8 py-10 md:py-16">
        <div className="text-xs uppercase tracking-widest font-semibold text-emerald-700">Profile setup</div>
        <h1 className="mt-2 text-4xl md:text-5xl font-extrabold text-slate-900 tracking-tight" style={{ fontFamily: "Manrope" }}>
          Medical details
        </h1>
        <p className="mt-3 text-slate-600 text-lg">
          We use these to detect abnormal readings and to tailor alerts.
        </p>

        <form onSubmit={submit} className="mt-8 rounded-2xl border border-slate-200 bg-white p-6 md:p-8 space-y-6">
          <div>
            <label className="text-xs font-semibold uppercase tracking-widest text-slate-500">Blood group</label>
            <Select value={blood} onValueChange={setBlood}>
              <SelectTrigger className="h-12 mt-1" data-testid="med-blood-trigger"><SelectValue placeholder="Select blood group" /></SelectTrigger>
              <SelectContent>
                {BLOOD.map((b) => <SelectItem key={b} value={b}>{b}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>

          <div className="rounded-xl border border-slate-200 p-4 flex items-start justify-between gap-4">
            <div>
              <div className="font-semibold text-slate-900">Use default clinical thresholds</div>
              <div className="text-sm text-slate-600">Recommended — turn off only if your doctor gave you custom ranges.</div>
            </div>
            <Switch checked={useDefault} onCheckedChange={setUseDefault} data-testid="med-use-defaults-switch" />
          </div>

          {!useDefault && (
            <Accordion type="single" collapsible className="rounded-xl border border-slate-200">
              {Object.entries(thresholds).map(([metric, t]) => (
                <AccordionItem value={metric} key={metric} className="px-4">
                  <AccordionTrigger data-testid={`med-threshold-${metric}`}>
                    <span className="font-semibold">{t.label}</span>
                    <span className="text-sm text-slate-500 font-normal ml-3">
                      {t.low}–{t.high} {t.unit}
                    </span>
                  </AccordionTrigger>
                  <AccordionContent>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pb-4">
                      {["critical_low","low","high","critical_high"].map((k) => (
                        <div key={k}>
                          <label className="text-xs uppercase tracking-widest text-slate-500">{k.replace("_"," ")}</label>
                          <Input type="number" value={t[k]} onChange={(e) => updateThreshold(metric, k, e.target.value)} className="h-11 mt-1" />
                        </div>
                      ))}
                    </div>
                  </AccordionContent>
                </AccordionItem>
              ))}
            </Accordion>
          )}

          <div>
            <label className="text-xs font-semibold uppercase tracking-widest text-slate-500">Chronic conditions (comma-separated)</label>
            <Input data-testid="med-conditions" value={conditions} onChange={(e) => setConditions(e.target.value)} className="h-12 mt-1" placeholder="e.g. Hypertension, Diabetes" />
          </div>

          <div>
            <label className="text-xs font-semibold uppercase tracking-widest text-slate-500">Current medications</label>
            <Input data-testid="med-medications" value={meds} onChange={(e) => setMeds(e.target.value)} className="h-12 mt-1" placeholder="e.g. Metformin 500mg, Amlodipine 5mg" />
          </div>

          <div>
            <label className="text-xs font-semibold uppercase tracking-widest text-slate-500">Notes</label>
            <Textarea data-testid="med-notes" value={notes} onChange={(e) => setNotes(e.target.value)} rows={3} className="mt-1" />
          </div>

          <Button type="submit" disabled={busy} className="w-full h-14 rounded-xl bg-blue-600 hover:bg-blue-700 text-base font-semibold" data-testid="med-submit">
            {busy ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : null}
            Continue to documents <ArrowRight className="ml-2 h-4 w-4" />
          </Button>
        </form>
      </div>
    </div>
  );
}
