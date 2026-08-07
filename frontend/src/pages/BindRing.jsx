import React, { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { toast } from "sonner";
import { Loader2, Radio, CheckCircle2 } from "lucide-react";
import Header from "@/components/Header";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { api } from "@/api";
import { useAuth } from "@/auth";

/** Google-signup users land here to bind their physical ring before continuing.
 *  Once bound the OnboardingGate will forward them to /category-select. */
export default function BindRing() {
  const nav = useNavigate();
  const { user, refresh } = useAuth();
  const [ringId, setRingId] = useState("");
  const [status, setStatus] = useState(null);   // {exists, already_bound, ...}
  const [checking, setChecking] = useState(false);
  const [binding, setBinding] = useState(false);

  // If they already have a ring, forward them past this step.
  useEffect(() => {
    if (user?.ring_id) nav("/category-select", { replace: true });
  }, [user, nav]);

  const normalise = (v) => v.trim().toUpperCase();

  const check = async (v) => {
    if (!/^RL-\d{6}$/.test(v)) { setStatus(null); return; }
    setChecking(true);
    try {
      const { data } = await api.get(`/rings/${v}/status`);
      setStatus(data);
    } catch { setStatus(null); }
    finally { setChecking(false); }
  };

  const submit = async () => {
    const rid = normalise(ringId);
    if (!/^RL-\d{6}$/.test(rid)) return toast.error("Ring ID must look like RL-100001");
    setBinding(true);
    try {
      await api.post("/auth/bind-ring", { ring_id: rid });
      toast.success("Ring linked!");
      await refresh();
      nav("/category-select", { replace: true });
    } catch (e) {
      toast.error(e?.response?.data?.detail || "Could not bind ring");
    } finally { setBinding(false); }
  };

  return (
    <div className="min-h-screen bg-slate-50">
      <Header />
      <div className="mx-auto max-w-lg px-4 sm:px-6 lg:px-8 py-12">
        <div className="text-xs uppercase tracking-widest font-semibold text-blue-700">One more step</div>
        <h1 className="mt-1 text-3xl md:text-4xl font-extrabold text-slate-900 tracking-tight" style={{ fontFamily: "Manrope" }}>
          Link your RingLife ring
        </h1>
        <p className="mt-2 text-slate-600">
          Every account must be tied to a physical ring. Enter the 6-digit code printed on your ring's case.
        </p>

        <div className="mt-6 rounded-2xl border border-slate-200 bg-white p-6 space-y-4">
          <div>
            <label className="text-xs font-semibold uppercase tracking-widest text-slate-500">Ring ID</label>
            <Input
              value={ringId}
              onChange={(e) => { const v = normalise(e.target.value); setRingId(v); check(v); }}
              placeholder="RL-100001"
              className="h-14 mt-1 text-lg font-mono tracking-widest"
              data-testid="bind-ring-input"
              autoFocus
            />
            {checking && (
              <div className="mt-2 text-xs text-slate-500 flex items-center gap-1.5">
                <Loader2 className="h-3 w-3 animate-spin" /> Looking up…
              </div>
            )}
            {status && !checking && (
              <div className="mt-2 text-xs">
                {!status.exists ? (
                  <span className="text-red-700">Ring not found. Check the case sticker.</span>
                ) : status.already_bound ? (
                  <span className="text-amber-700">This ring is already linked to another account.</span>
                ) : (
                  <span className="text-emerald-700 inline-flex items-center gap-1"><CheckCircle2 className="h-3.5 w-3.5" /> Ring available.</span>
                )}
              </div>
            )}
          </div>

          <Button
            onClick={submit}
            disabled={binding || !status?.exists || status?.already_bound}
            className="w-full h-14 rounded-xl bg-blue-600 hover:bg-blue-700 font-semibold text-base"
            data-testid="bind-ring-submit"
          >
            {binding ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : <Radio className="h-4 w-4 mr-2" />}
            Link ring &amp; continue
          </Button>

          <div className="text-xs text-slate-500 text-center">
            Don't have a ring yet? <button onClick={() => nav("/")} className="text-blue-700 font-semibold hover:underline">Order one</button>
          </div>
        </div>
      </div>
    </div>
  );
}
