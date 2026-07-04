import React, { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { toast } from "sonner";
import { Baby, User2, Users2, ArrowRight, CheckCircle2, Loader2 } from "lucide-react";
import Header from "@/components/Header";
import { Button } from "@/components/ui/button";
import { api } from "@/api";
import { useAuth } from "@/auth";
import { cn } from "@/lib/utils";

const ICONS = { child: Baby, woman: User2, aged: Users2 };
const IMGS = {
  child: "https://images.unsplash.com/photo-1440288736878-766bd5839edb?crop=entropy&cs=srgb&fm=jpg&ixid=M3w3NTY2Nzd8MHwxfHNlYXJjaHwyfHxjaGlsZCUyMHBsYXlpbmclMjBvdXRzaWRlJTIwc2FmZXxlbnwwfHx8fDE3ODMxODYwMTR8MA&ixlib=rb-4.1.0&q=85",
  woman: "https://images.unsplash.com/photo-1581065178047-8ee15951ede6?crop=entropy&cs=srgb&fm=jpg&ixid=M3w3NDk1Nzh8MHwxfHNlYXJjaHwxfHxwcm9mZXNzaW9uYWwlMjB3b21hbiUyMG91dGRvb3JzJTIwY29uZmlkZW50fGVufDB8fHx8MTc4MzE4NjAxNHww&ixlib=rb-4.1.0&q=85",
  aged: "https://images.unsplash.com/photo-1514415008039-efa173293080?crop=entropy&cs=srgb&fm=jpg&ixid=M3w4NjY2NzN8MHwxfHNlYXJjaHwxfHxoYXBweSUyMGhlYWx0aHklMjBlbGRlcmx5JTIwY291cGxlfGVufDB8fHx8MTc4MzE4NjAxNHww&ixlib=rb-4.1.0&q=85",
};

export default function CategorySelect() {
  const navigate = useNavigate();
  const { refresh } = useAuth();
  const [cats, setCats] = useState([]);
  const [selected, setSelected] = useState(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    api.get("/categories").then(({ data }) => setCats(data)).catch(() => toast.error("Failed to load categories"));
  }, []);

  const submit = async () => {
    if (!selected) return;
    setBusy(true);
    try {
      await api.post("/category/select", { category: selected });
      await refresh();
      toast.success(`${selected} plan selected`);
      navigate("/plan-select");
    } catch (e) {
      toast.error(e?.response?.data?.detail || "Failed");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50">
      <Header />
      <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8 py-10 md:py-16">
        <div className="text-xs uppercase tracking-widest font-semibold text-emerald-700">Step 4 of 5</div>
        <h1 className="mt-2 text-4xl md:text-5xl font-extrabold text-slate-900 tracking-tight" style={{ fontFamily: "Manrope" }}>
          Who is the ring for?
        </h1>
        <p className="mt-3 text-slate-600 text-lg max-w-2xl">
          Pick a persona — we'll tailor the dashboard to what matters most for them.
        </p>

        <div className="mt-10 grid md:grid-cols-3 gap-6">
          {cats.map((c) => {
            const Icon = ICONS[c.code] || Users2;
            const active = selected === c.code;
            return (
              <button
                key={c.code}
                type="button"
                onClick={() => setSelected(c.code)}
                data-testid={`category-card-${c.code}`}
                className={cn(
                  "text-left rounded-2xl border bg-white overflow-hidden transition-all hover:-translate-y-1 hover:shadow-lg",
                  active ? "border-blue-500 ring-2 ring-blue-500/20 shadow-lg" : "border-slate-200"
                )}
              >
                <div className="relative h-40 overflow-hidden">
                  <img src={IMGS[c.code]} alt={c.name} className="w-full h-full object-cover" />
                  <div className="absolute top-3 left-3 rounded-full bg-white/90 backdrop-blur px-3 py-1 text-xs font-semibold text-slate-800 border border-slate-200 flex items-center gap-1.5">
                    <Icon className="h-3.5 w-3.5 text-blue-600" /> {c.name}
                  </div>
                  {active && (
                    <div className="absolute top-3 right-3 rounded-full bg-blue-600 text-white px-2 py-1 text-xs font-semibold flex items-center gap-1">
                      <CheckCircle2 className="h-3.5 w-3.5" /> Selected
                    </div>
                  )}
                </div>
                <div className="p-6">
                  <div className="text-xs uppercase tracking-widest text-slate-500 font-semibold">{c.tagline}</div>
                  <ul className="mt-4 space-y-2 text-sm text-slate-700">
                    {c.features.map((f) => (
                      <li key={f} className="flex gap-2">
                        <CheckCircle2 className="h-4 w-4 text-emerald-600 mt-0.5 shrink-0" />
                        {f}
                      </li>
                    ))}
                  </ul>
                </div>
              </button>
            );
          })}
        </div>

        <Button
          onClick={submit}
          disabled={!selected || busy}
          className="mt-10 h-14 px-8 rounded-xl bg-blue-600 hover:bg-blue-700 text-base font-semibold"
          data-testid="category-continue-btn"
        >
          {busy ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : null}
          Continue <ArrowRight className="ml-2 h-4 w-4" />
        </Button>
      </div>
    </div>
  );
}
