import React, { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { toast } from "sonner";
import { ArrowRight, CheckCircle2, Loader2, Sparkles } from "lucide-react";
import Header from "@/components/Header";
import { Button } from "@/components/ui/button";
import { api } from "@/api";
import { useAuth } from "@/auth";
import { cn } from "@/lib/utils";

export default function PlanSelect() {
  const navigate = useNavigate();
  const { refresh } = useAuth();
  const [plans, setPlans] = useState([]);
  const [selected, setSelected] = useState(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    api.get("/plans").then(({ data }) => setPlans(data)).catch(() => toast.error("Failed to load plans"));
  }, []);

  const subscribe = async () => {
    if (!selected) return;
    setBusy(true);
    try {
      const { data } = await api.post("/plan/subscribe", { plan_code: selected });
      await refresh();
      if (data.note) toast.info(data.note);
      toast.success(`${data.plan.name} activated`);
      navigate("/profile-personal");
    } catch (e) {
      toast.error(e?.response?.data?.detail || "Subscription failed");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50">
      <Header />
      <div className="mx-auto max-w-5xl px-4 sm:px-6 lg:px-8 py-10 md:py-16">
        <div className="text-xs uppercase tracking-widest font-semibold text-emerald-700">Step 5 of 5</div>
        <h1 className="mt-2 text-4xl md:text-5xl font-extrabold text-slate-900 tracking-tight" style={{ fontFamily: "Manrope" }}>
          Choose your plan
        </h1>
        <p className="mt-3 text-slate-600 text-lg max-w-2xl">
          Start free with Live Well or unlock full emergency response with Live Safe.
        </p>

        <div className="mt-10 grid md:grid-cols-2 gap-6">
          {plans.map((p) => {
            const active = selected === p.code;
            return (
              <button
                key={p.code}
                type="button"
                onClick={() => setSelected(p.code)}
                data-testid={`plan-card-${p.code}`}
                className={cn(
                  "text-left rounded-2xl border bg-white overflow-hidden p-6 md:p-8 transition-all hover:-translate-y-1 hover:shadow-lg",
                  active ? "border-blue-500 ring-2 ring-blue-500/20 shadow-lg" : "border-slate-200",
                  p.paid && "relative"
                )}
              >
                {p.paid && (
                  <div className="absolute top-4 right-4 inline-flex items-center gap-1 rounded-full bg-emerald-100 text-emerald-800 px-2.5 py-1 text-xs font-semibold border border-emerald-200">
                    <Sparkles className="h-3 w-3" /> Recommended
                  </div>
                )}
                <div className="text-xs uppercase tracking-widest text-slate-500 font-semibold">{p.paid ? "Peace of mind" : "Get started"}</div>
                <div className="mt-2 flex items-baseline gap-2">
                  <div className="text-4xl font-extrabold text-slate-900" style={{ fontFamily: "Manrope" }}>{p.name}</div>
                </div>
                <div className="mt-2">
                  <span className="text-3xl font-bold text-slate-900">₹{p.price_inr}</span>{" "}
                  <span className="text-slate-500">{p.billing}</span>
                </div>
                <ul className="mt-6 space-y-2 text-sm text-slate-700">
                  {p.features.map((f) => (
                    <li key={f} className="flex gap-2">
                      <CheckCircle2 className="h-4 w-4 text-emerald-600 mt-0.5 shrink-0" />
                      {f}
                    </li>
                  ))}
                </ul>
                {active && (
                  <div className="mt-6 inline-flex items-center gap-1 rounded-full bg-blue-600 text-white px-2.5 py-1 text-xs font-semibold">
                    <CheckCircle2 className="h-3.5 w-3.5" /> Selected
                  </div>
                )}
              </button>
            );
          })}
        </div>

        <Button
          onClick={subscribe}
          disabled={!selected || busy}
          className="mt-10 h-14 px-8 rounded-xl bg-blue-600 hover:bg-blue-700 text-base font-semibold"
          data-testid="plan-continue-btn"
        >
          {busy ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : null}
          Continue <ArrowRight className="ml-2 h-4 w-4" />
        </Button>
      </div>
    </div>
  );
}
