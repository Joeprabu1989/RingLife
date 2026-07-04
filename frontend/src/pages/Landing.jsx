import React from "react";
import { useNavigate } from "react-router-dom";
import { ArrowRight, ShieldCheck, HeartPulse, MapPin } from "lucide-react";
import { Button } from "@/components/ui/button";
import { LOGO_URL } from "@/assets";

export default function Landing() {
  const navigate = useNavigate();
  return (
    <div className="min-h-screen bg-gradient-to-b from-blue-50 via-white to-emerald-50 grid place-items-center px-4 py-10">
      <div
        className="w-full max-w-md rounded-3xl border border-slate-200 bg-white/80 backdrop-blur shadow-xl p-8 md:p-10 text-center"
        data-testid="landing-card"
      >
        {/* Big brand logo */}
        <img
          src={LOGO_URL}
          alt="RingLife logo"
          className="mx-auto w-40 h-40 md:w-52 md:h-52 object-contain drop-shadow-xl"
          data-testid="landing-logo"
        />

        {/* Wordmark + tagline */}
        <div className="mt-2">
          <h1
            className="text-4xl md:text-5xl font-extrabold tracking-tight text-slate-900"
            style={{ fontFamily: "Manrope" }}
            data-testid="landing-brand"
          >
            RingLife
          </h1>
          <div
            className="mt-1 text-xs md:text-sm uppercase tracking-[0.28em] font-semibold text-blue-700"
            style={{ fontFamily: "Manrope" }}
            data-testid="landing-tagline"
          >
            With you, Always
          </div>
        </div>

        {/* CTAs */}
        <div className="mt-10 space-y-3">
          <Button
            className="w-full h-14 rounded-xl bg-blue-600 hover:bg-blue-700 text-base font-semibold shadow-md"
            onClick={() => navigate("/activate")}
            data-testid="landing-activate-btn"
          >
            Activate Ring <ArrowRight className="ml-2 h-5 w-5" />
          </Button>

          <Button
            variant="outline"
            className="w-full h-14 rounded-xl border-2 border-slate-300 hover:bg-slate-50 text-slate-800 font-medium text-base"
            onClick={() => navigate("/login")}
            data-testid="landing-login-btn"
          >
            I already have an account
          </Button>
        </div>

        {/* Feature strip */}
        <div className="mt-8 flex flex-wrap justify-center gap-4 text-xs text-slate-500">
          <span className="inline-flex items-center gap-1.5">
            <HeartPulse className="h-3.5 w-3.5 text-emerald-600" /> Live vitals
          </span>
          <span className="inline-flex items-center gap-1.5">
            <MapPin className="h-3.5 w-3.5 text-emerald-600" /> Geofencing
          </span>
          <span className="inline-flex items-center gap-1.5">
            <ShieldCheck className="h-3.5 w-3.5 text-emerald-600" /> Panic + SOS
          </span>
        </div>
      </div>
    </div>
  );
}
