import React, { useEffect, useState } from "react";
import Header from "@/components/Header";
import { CheckCircle2, CreditCard } from "lucide-react";
import { Button } from "@/components/ui/button";
import { api } from "@/api";
import { useNavigate } from "react-router-dom";

export default function Subscription() {
  const [data, setData] = useState(null);
  const navigate = useNavigate();

  useEffect(() => {
    api.get("/subscription").then(({ data }) => setData(data)).catch(() => {});
  }, []);

  const p = data?.plan;
  const s = data?.subscription;

  return (
    <div className="min-h-screen bg-slate-50">
      <Header />
      <div className="mx-auto max-w-3xl px-4 sm:px-6 lg:px-8 py-10 md:py-16">
        <h1 className="text-4xl md:text-5xl font-extrabold text-slate-900 tracking-tight" style={{ fontFamily: "Manrope" }}>
          Subscription
        </h1>

        <div className="mt-8 rounded-2xl border border-slate-200 bg-white p-6 md:p-8">
          {p ? (
            <>
              <div className="text-xs uppercase tracking-widest text-emerald-700 font-semibold">Current plan</div>
              <div className="mt-2 flex items-baseline gap-3">
                <div className="text-3xl font-extrabold text-slate-900" style={{ fontFamily: "Manrope" }}>{p.name}</div>
                <div className="text-slate-600">₹{p.price_inr} {p.billing}</div>
              </div>
              <ul className="mt-6 space-y-2 text-sm text-slate-700">
                {p.features.map((f) => (
                  <li key={f} className="flex gap-2">
                    <CheckCircle2 className="h-4 w-4 text-emerald-600 mt-0.5" /> {f}
                  </li>
                ))}
              </ul>
              {s && (
                <div className="mt-6 text-xs text-slate-500">
                  Started {new Date(s.created_at).toLocaleString()} · Provider: {s.provider}
                  {s.provider_payment_id && <> · Payment: <span className="font-mono">{s.provider_payment_id}</span></>}
                </div>
              )}
            </>
          ) : (
            <div className="text-slate-600">No active subscription.</div>
          )}
        </div>

        <div className="mt-6 flex gap-2">
          <Button className="h-12 rounded-xl bg-blue-600 hover:bg-blue-700" onClick={() => navigate("/plan-select")} data-testid="sub-change-plan">
            <CreditCard className="h-4 w-4 mr-2" /> Change plan
          </Button>
        </div>
      </div>
    </div>
  );
}
