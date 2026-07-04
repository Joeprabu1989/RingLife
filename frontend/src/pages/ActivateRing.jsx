import React, { useState } from "react";
import { useNavigate } from "react-router-dom";
import { ArrowRight, Loader2, ShieldCheck } from "lucide-react";
import { toast } from "sonner";
import Header from "@/components/Header";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { api } from "@/api";

const RING_IMG = "https://images.unsplash.com/photo-1746280978271-1ef1a2d9447f?crop=entropy&cs=srgb&fm=jpg&ixid=M3w4NTYxODl8MHwxfHNlYXJjaHwzfHxzaWx2ZXIlMjBzbWFydCUyMHJpbmclMjBqZXdlbHJ5fGVufDB8fHx8MTc4MzE4NjAxNHww&ixlib=rb-4.1.0&q=85";

export default function ActivateRing() {
  const [ringId, setRingId] = useState("");
  const [busy, setBusy] = useState(false);
  const navigate = useNavigate();

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      const val = ringId.trim().toUpperCase();
      const { data } = await api.post("/rings/activate", { ring_id: val });
      toast.success(`Ring ${data.ring_id} ready — verify your contact next`);
      sessionStorage.setItem("ringlife_pending_ring", val);
      navigate("/verify");
    } catch (e) {
      toast.error(e?.response?.data?.detail || "Ring activation failed");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50">
      <Header />
      <div className="mx-auto max-w-5xl px-4 sm:px-6 lg:px-8 py-10 md:py-16 grid lg:grid-cols-2 gap-10 items-center">
        <div className="rounded-3xl overflow-hidden border border-slate-200 bg-white">
          <img src={RING_IMG} alt="Ring" className="w-full h-72 md:h-96 object-cover" />
        </div>

        <div>
          <div className="text-xs uppercase tracking-widest font-semibold text-emerald-700">Step 1 of 5</div>
          <h1 className="mt-2 text-4xl md:text-5xl font-extrabold text-slate-900 tracking-tight" style={{ fontFamily: "Manrope" }}>
            Activate your RingLife ring
          </h1>
          <p className="mt-4 text-slate-600 text-lg leading-relaxed">
            Find the Ring ID printed inside your ring's case. It looks like <span className="font-mono font-semibold">RL-XXXXX</span>.
          </p>

          <form onSubmit={submit} className="mt-8 space-y-4">
            <div>
              <label className="text-xs font-semibold uppercase tracking-widest text-slate-500">Ring ID</label>
              <Input
                data-testid="ring-id-input"
                value={ringId}
                onChange={(e) => setRingId(e.target.value.toUpperCase())}
                placeholder="RL-DEMO1"
                className="h-14 mt-1 text-lg tracking-wider font-mono"
                autoFocus
                required
              />
              <div className="mt-2 text-xs text-slate-500">
                Try <button type="button" className="underline font-medium" onClick={() => setRingId("RL-DEMO1")}>RL-DEMO1</button>,{" "}
                <button type="button" className="underline font-medium" onClick={() => setRingId("RL-CHILD")}>RL-CHILD</button>,{" "}
                <button type="button" className="underline font-medium" onClick={() => setRingId("RL-WOMAN")}>RL-WOMAN</button>,{" "}
                <button type="button" className="underline font-medium" onClick={() => setRingId("RL-AGED1")}>RL-AGED1</button>
              </div>
            </div>

            <Button
              type="submit"
              disabled={busy || !ringId}
              className="w-full h-14 rounded-xl bg-blue-600 hover:bg-blue-700 text-base font-semibold"
              data-testid="ring-activate-submit"
            >
              {busy ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : null}
              Continue <ArrowRight className="ml-2 h-4 w-4" />
            </Button>
          </form>

          <div className="mt-6 flex items-start gap-2 rounded-2xl border border-slate-200 bg-white p-4">
            <ShieldCheck className="h-5 w-5 text-emerald-600 mt-0.5" />
            <div className="text-sm text-slate-600">
              Your Ring ID is only used to bind this device to your account. It is never shared.
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
