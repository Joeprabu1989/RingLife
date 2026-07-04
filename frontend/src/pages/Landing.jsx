import React from "react";
import { Link, useNavigate } from "react-router-dom";
import { ShieldCheck, HeartPulse, MapPin, Baby, User2, Users2, ArrowRight, CheckCircle2 } from "lucide-react";
import Header from "@/components/Header";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { HeroIllustration, RingClipart } from "@/components/Illustrations";
import Logo from "@/components/Logo";

const PERSONAS = [
  { code: "child", title: "Child", tag: "For growing kids", Icon: Baby, img: "/personas/child.png", bullets: [
    "Geofencing with adjustable radius",
    "Water immersion alerts",
    "Live location for parents",
  ] },
  { code: "woman", title: "Woman", tag: "Emergency ready, always", Icon: User2, img: "/personas/woman.png", bullets: [
    "One-tap panic + live location",
    "Vehicle number verification",
    "Silent shadow-contact alerts",
  ] },
  { code: "aged", title: "Aged", tag: "Health guardian for seniors", Icon: Users2, img: "/personas/aged.png", bullets: [
    "Fall detection & auto-alert",
    "24/7 vitals monitoring",
    "Chronic condition overlays",
  ] },
];

export default function Landing() {
  const navigate = useNavigate();
  return (
    <div className="min-h-screen bg-slate-50">
      <Header />

      {/* Hero */}
      <section className="relative overflow-hidden">
        <div className="mx-auto max-w-7xl grid lg:grid-cols-12 gap-10 px-4 sm:px-6 lg:px-8 py-14 md:py-24 items-center">
          <div className="lg:col-span-7">
            <Badge className="rounded-full bg-blue-50 text-blue-700 hover:bg-blue-100 border-blue-100 py-1 px-3">
              <span className="mr-1">•</span> Now with AI report summaries
            </Badge>
            <h1 className="mt-5 text-5xl md:text-6xl font-extrabold tracking-tight text-slate-900" style={{ fontFamily: "Manrope" }}>
              A tiny ring.
              <br />
              A guardian for those you love.
            </h1>
            <p className="mt-6 text-lg md:text-xl text-slate-600 leading-relaxed max-w-2xl">
              RingLife pairs a smart ring with an always-on dashboard. Live vitals, geofencing, fall detection and panic alerts — one app for children, women, and elderly loved ones.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Button
                className="h-14 px-8 rounded-xl bg-blue-600 hover:bg-blue-700 font-semibold text-base"
                onClick={() => navigate("/activate")}
                data-testid="hero-activate-btn"
              >
                Activate my ring
                <ArrowRight className="ml-2 h-5 w-5" />
              </Button>
              <Button
                variant="outline"
                className="h-14 px-8 rounded-xl border-slate-300 text-slate-700 hover:bg-slate-50 font-medium"
                onClick={() => navigate("/login")}
                data-testid="hero-login-btn"
              >
                I already have an account
              </Button>
            </div>

            <div className="mt-8 flex flex-wrap gap-6 text-sm text-slate-600">
              {[
                ["Live vitals", HeartPulse],
                ["Geofencing", MapPin],
                ["Panic + SOS", ShieldCheck],
              ].map(([t, I]) => (
                <div key={t} className="flex items-center gap-2">
                  <I className="h-4 w-4 text-emerald-600" />
                  <span>{t}</span>
                </div>
              ))}
            </div>
          </div>

          <div className="lg:col-span-5">
            <div className="relative rounded-3xl overflow-hidden border border-slate-200 shadow-lg bg-white p-4">
              <HeroIllustration className="w-full h-[360px]" />
              <div className="mt-2 rounded-2xl bg-slate-50 border border-slate-200 p-4 flex items-center gap-3">
                <Logo size={44} showText={false} />
                <div className="min-w-0">
                  <div className="text-xs text-slate-500 uppercase tracking-widest">Live now</div>
                  <div className="text-base font-semibold text-slate-900 truncate">
                    HR 78 bpm · SpO₂ 97% · All normal
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Personas */}
      <section className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-16">
        <div className="max-w-3xl">
          <div className="text-sm font-semibold uppercase tracking-widest text-emerald-700">Who is it for</div>
          <h2 className="mt-2 text-3xl md:text-4xl font-bold text-slate-900" style={{ fontFamily: "Manrope" }}>
            One ring. Three lives it can safeguard.
          </h2>
        </div>

        <div className="mt-10 grid md:grid-cols-3 gap-6">
          {PERSONAS.map(({ code, title, tag, Icon, img, bullets }) => (
            <div
              key={code}
              data-testid={`persona-card-${code}`}
              className="group rounded-2xl border border-slate-200 bg-white overflow-hidden hover:-translate-y-1 hover:shadow-lg transition-all"
            >
              <div className="relative h-56 overflow-hidden bg-slate-100">
                <img src={img} alt={title} loading="lazy" className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500" />
                <div className="absolute top-3 left-3 rounded-full bg-white/90 backdrop-blur px-3 py-1 text-xs font-semibold text-slate-800 border border-slate-200 flex items-center gap-1.5">
                  <Icon className="h-3.5 w-3.5 text-blue-600" /> {title}
                </div>
              </div>
              <div className="p-6">
                <div className="text-xs uppercase tracking-widest text-slate-500 font-semibold">{tag}</div>
                <ul className="mt-4 space-y-2 text-sm text-slate-700">
                  {bullets.map((b) => (
                    <li key={b} className="flex gap-2">
                      <CheckCircle2 className="h-4 w-4 text-emerald-600 mt-0.5 shrink-0" />
                      {b}
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Ring block */}
      <section className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-16">
        <div className="grid lg:grid-cols-2 gap-10 items-center rounded-3xl border border-slate-200 bg-white p-6 md:p-12">
          <div className="rounded-2xl overflow-hidden border border-slate-200 bg-slate-50 p-4">
            <RingClipart className="w-full h-72" />
          </div>
          <div>
            <div className="text-sm font-semibold uppercase tracking-widest text-blue-700">The ring</div>
            <h3 className="mt-2 text-3xl font-bold text-slate-900" style={{ fontFamily: "Manrope" }}>
              Featherlight hardware.<br />Hospital-grade signals.
            </h3>
            <p className="mt-4 text-slate-600 leading-relaxed">
              Continuous HR, SpO₂, temperature, activity and sleep — all streamed to a private dashboard you (and your shadow contacts) can trust in emergencies.
            </p>
            <Button
              className="mt-6 h-14 px-8 rounded-xl bg-blue-600 hover:bg-blue-700"
              onClick={() => navigate("/activate")}
              data-testid="ring-activate-btn"
            >
              Activate my ring <ArrowRight className="ml-2 h-5 w-5" />
            </Button>
          </div>
        </div>
      </section>

      <footer className="border-t border-slate-200 mt-10">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-8 text-sm text-slate-500 flex flex-wrap justify-between gap-3">
          <div>© {new Date().getFullYear()} RingLife.</div>
          <div className="flex gap-4">
            <Link to="/login" className="hover:text-slate-800">Login</Link>
            <Link to="/activate" className="hover:text-slate-800">Activate</Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
