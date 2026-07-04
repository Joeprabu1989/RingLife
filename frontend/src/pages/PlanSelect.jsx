import React, { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { toast } from "sonner";
import { ArrowRight, CheckCircle2, Loader2, Sparkles, ShieldCheck, Users, Bell, MapPin, FileText, Phone } from "lucide-react";
import Header from "@/components/Header";
import { Button } from "@/components/ui/button";
import { api } from "@/api";
import { useAuth } from "@/auth";
import { cn } from "@/lib/utils";

/* Scheme details are static content — the API also drives feature lists,
   but here we expand each plan with a richer breakdown so users clearly
   understand what they're paying for. */
const SCHEME = {
  live_well: {
    hook: "Free forever · Great for first-time users",
    monthly: "₹0",
    annual: "₹0",
    priceNote: "No card required. Upgrade anytime.",
    color: "from-slate-50 to-white",
    ringBorder: "border-slate-200",
    ringActive: "ring-slate-400/30",
    features: [
      { Icon: Bell, title: "Live + latest vitals", body: "HR, SpO₂, BP, temp, steps, sleep updated every reading." },
      { Icon: Users, title: "1 shadow contact", body: "One trusted family member sees the dashboard via share link." },
      { Icon: MapPin, title: "Basic location", body: "Latest GPS from the ring." },
      { Icon: Sparkles, title: "In-app threshold alerts", body: "Warnings on abnormal readings, shown inside the app." },
    ],
    notIncluded: [
      "SMS + IVR emergency dispatch",
      "108 emergency hook",
      "AI report summaries",
      "Advanced threshold customisation",
    ],
  },
  live_safe: {
    hook: "Complete emergency response · Recommended",
    monthly: "₹499",
    annual: "₹4,788",
    priceNote: "Cancel anytime · 7-day money-back",
    color: "from-blue-50 via-white to-emerald-50",
    ringBorder: "border-blue-300",
    ringActive: "ring-blue-500/30",
    features: [
      { Icon: Bell, title: "Everything in Live Well", body: "Plus real-time alerts on every threshold breach." },
      { Icon: Users, title: "Up to 5 shadow contacts", body: "Whole family + neighbour + doctor — all notified together." },
      { Icon: Phone, title: "SMS + IVR emergency dispatch", body: "Automated voice calls & SMS to all shadow contacts during panic or fall detection." },
      { Icon: ShieldCheck, title: "108 emergency hook", body: "One-tap dispatch to the ambulance & control room network (India)." },
      { Icon: FileText, title: "AI report summaries", body: "Claude Sonnet 4.5 summarises prescriptions, reports and scans in seconds." },
      { Icon: Sparkles, title: "Advanced thresholds", body: "Doctor-tuned normal/warning/critical bands per metric." },
    ],
    notIncluded: [],
  },
};

export default function PlanSelect() {
  const navigate = useNavigate();
  const { refresh, user } = useAuth();
  const [plans, setPlans] = useState([]);
  const [selected, setSelected] = useState(null);
  const [billing, setBilling] = useState("monthly"); // monthly | annual (visual only)
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    api.get("/plans").then(({ data }) => {
      setPlans(data);
      // Default selection
      if (!selected) setSelected(user?.plan || "live_safe");
    }).catch(() => toast.error("Failed to load plans"));
    // eslint-disable-next-line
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
      <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8 py-10 md:py-16">
        <div className="text-xs uppercase tracking-widest font-semibold text-emerald-700">Step 5 of 5</div>
        <div className="mt-2 flex items-end justify-between flex-wrap gap-4">
          <div>
            <h1 className="text-4xl md:text-5xl font-extrabold text-slate-900 tracking-tight" style={{ fontFamily: "Manrope" }}>
              Choose your plan
            </h1>
            <p className="mt-3 text-slate-600 text-lg max-w-2xl">
              Start free with Live Well or unlock full emergency response with Live Safe.
            </p>
          </div>
          <div className="inline-flex items-center rounded-full bg-slate-100 p-1" data-testid="plan-billing-toggle">
            {["monthly", "annual"].map((b) => (
              <button
                key={b}
                type="button"
                onClick={() => setBilling(b)}
                data-testid={`plan-billing-${b}`}
                className={cn(
                  "px-4 py-1.5 rounded-full text-xs font-semibold transition-colors",
                  billing === b ? "bg-slate-900 text-white" : "text-slate-600 hover:text-slate-900"
                )}
              >
                {b === "monthly" ? "Monthly" : "Annual · save 20%"}
              </button>
            ))}
          </div>
        </div>

        <div className="mt-10 grid md:grid-cols-2 gap-6">
          {plans.map((p) => {
            const scheme = SCHEME[p.code];
            const active = selected === p.code;
            return (
              <button
                key={p.code}
                type="button"
                onClick={() => setSelected(p.code)}
                data-testid={`plan-card-${p.code}`}
                className={cn(
                  "text-left rounded-3xl border overflow-hidden p-6 md:p-8 transition-all hover:-translate-y-1 hover:shadow-xl relative",
                  scheme.ringBorder,
                  "bg-gradient-to-br", scheme.color,
                  active ? `ring-4 ${scheme.ringActive} shadow-xl` : ""
                )}
              >
                {p.paid && (
                  <div className="absolute top-4 right-4 inline-flex items-center gap-1 rounded-full bg-emerald-100 text-emerald-800 px-2.5 py-1 text-xs font-semibold border border-emerald-200">
                    <Sparkles className="h-3 w-3" /> Recommended
                  </div>
                )}
                <div className="text-xs uppercase tracking-widest text-slate-500 font-semibold">{scheme.hook}</div>
                <div className="mt-2 flex items-baseline gap-2">
                  <div className="text-4xl font-extrabold text-slate-900" style={{ fontFamily: "Manrope" }}>{p.name}</div>
                </div>
                <div className="mt-3 flex items-baseline gap-2">
                  <span className="text-4xl font-bold text-slate-900">
                    {billing === "monthly" ? scheme.monthly : scheme.annual}
                  </span>
                  <span className="text-slate-500 text-sm">
                    {p.paid ? (billing === "monthly" ? "/month" : "/year") : "forever"}
                  </span>
                </div>
                <div className="text-xs text-slate-500">{scheme.priceNote}</div>

                <div className="mt-6 space-y-3">
                  {scheme.features.map(({ Icon, title, body }) => (
                    <div key={title} className="flex gap-3">
                      <div className={cn(
                        "grid place-items-center h-9 w-9 rounded-xl shrink-0",
                        p.paid ? "bg-blue-100 text-blue-700 border border-blue-200" : "bg-slate-100 text-slate-600 border border-slate-200"
                      )}>
                        <Icon className="h-4 w-4" />
                      </div>
                      <div className="min-w-0">
                        <div className="text-sm font-semibold text-slate-900">{title}</div>
                        <div className="text-xs text-slate-600 leading-relaxed">{body}</div>
                      </div>
                    </div>
                  ))}
                </div>

                {scheme.notIncluded.length > 0 && (
                  <div className="mt-6 rounded-xl bg-slate-100/60 border border-slate-200 p-3">
                    <div className="text-[10px] uppercase tracking-widest font-semibold text-slate-500">Not included</div>
                    <ul className="mt-1 text-xs text-slate-600 space-y-0.5">
                      {scheme.notIncluded.map((n) => (
                        <li key={n} className="flex gap-1.5">
                          <span className="text-slate-400">·</span>{n}
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                {active && (
                  <div className="mt-6 inline-flex items-center gap-1 rounded-full bg-slate-900 text-white px-3 py-1 text-xs font-semibold">
                    <CheckCircle2 className="h-3.5 w-3.5" /> Selected
                  </div>
                )}
              </button>
            );
          })}
        </div>

        {/* Comparison strip */}
        <div className="mt-10 overflow-hidden rounded-2xl border border-slate-200 bg-white">
          <div className="grid grid-cols-3 text-xs uppercase tracking-widest font-semibold text-slate-500 border-b border-slate-200">
            <div className="p-4">Feature</div>
            <div className="p-4 text-center">Live Well</div>
            <div className="p-4 text-center bg-blue-50 text-blue-800">Live Safe</div>
          </div>
          {[
            ["Live vitals", true, true],
            ["Shadow contacts", "1", "Up to 5"],
            ["In-app threshold alerts", true, true],
            ["SMS + IVR dispatch", false, true],
            ["108 emergency hook", false, true],
            ["AI report summaries", false, true],
            ["Advanced thresholds", false, true],
          ].map(([label, a, b], i) => (
            <div key={i} className="grid grid-cols-3 text-sm border-b border-slate-100 last:border-0">
              <div className="p-4 text-slate-800">{label}</div>
              <Cell v={a} />
              <Cell v={b} tint />
            </div>
          ))}
        </div>

        <div className="mt-8 flex flex-wrap items-center justify-between gap-4">
          <div className="text-xs text-slate-500 max-w-md">
            Payment for Live Safe is via Razorpay — <span className="rounded-full bg-amber-100 text-amber-900 px-2 py-0.5 text-[10px] font-semibold tracking-widest">MOCKED</span> in this build. Real gateway will activate once keys are provisioned.
          </div>
          <Button
            onClick={subscribe}
            disabled={!selected || busy}
            className="h-14 px-8 rounded-xl bg-blue-600 hover:bg-blue-700 text-base font-semibold"
            data-testid="plan-continue-btn"
          >
            {busy ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : null}
            {selected === "live_safe" ? "Pay & continue" : "Continue"} <ArrowRight className="ml-2 h-4 w-4" />
          </Button>
        </div>
      </div>
    </div>
  );
}

function Cell({ v, tint }) {
  const bg = tint ? "bg-blue-50" : "";
  if (v === true) return <div className={cn("p-4 text-center", bg)}><CheckCircle2 className="h-4 w-4 text-emerald-600 mx-auto" /></div>;
  if (v === false) return <div className={cn("p-4 text-center text-slate-400", bg)}>—</div>;
  return <div className={cn("p-4 text-center text-slate-700 text-sm", bg)}>{v}</div>;
}
