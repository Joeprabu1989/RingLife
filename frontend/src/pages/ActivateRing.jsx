import React, { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { AlertCircle, ArrowRight, CheckCircle2, Loader2, ShieldCheck, XCircle } from "lucide-react";
import { toast } from "sonner";
import Header from "@/components/Header";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import Logo from "@/components/Logo";
import { LOGO_URL } from "@/assets";
import { api } from "@/api";

const RING_RE = /^RL-\d{6}$/;

export default function ActivateRing() {
  const [ringId, setRingId] = useState("");
  const [status, setStatus] = useState(null); // null | {exists, valid_format, ...}
  const [checking, setChecking] = useState(false);
  const [busy, setBusy] = useState(false);
  const navigate = useNavigate();

  // Live status check as the user types
  useEffect(() => {
    if (!ringId) { setStatus(null); return; }
    if (!RING_RE.test(ringId)) {
      setStatus({ valid_format: false, exists: false });
      return;
    }
    let cancelled = false;
    setChecking(true);
    const t = setTimeout(async () => {
      try {
        const { data } = await api.get(`/rings/${encodeURIComponent(ringId)}/status`);
        if (!cancelled) setStatus(data);
      } catch {
        if (!cancelled) setStatus(null);
      } finally {
        if (!cancelled) setChecking(false);
      }
    }, 300);
    return () => { cancelled = true; clearTimeout(t); };
  }, [ringId]);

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

  const canSubmit = status?.exists && status?.valid_format && !status?.already_bound && !busy;

  return (
    <div className="min-h-screen bg-slate-50">
      <Header />
      <div className="mx-auto max-w-5xl px-4 sm:px-6 lg:px-8 py-10 md:py-16 grid lg:grid-cols-2 gap-10 items-center">
        <div className="rounded-3xl overflow-hidden border border-slate-200 bg-gradient-to-br from-blue-50 via-white to-emerald-50 p-6 flex flex-col items-center justify-center min-h-[360px]">
          <img
            src={LOGO_URL}
            alt="RingLife logo"
            className="w-56 h-56 md:w-72 md:h-72 object-contain drop-shadow-xl"
            data-testid="activate-hero-logo"
          />
          <div className="mt-4 text-center">
            <div className="text-2xl font-extrabold tracking-tight text-slate-900" style={{ fontFamily: "Manrope" }}>
              RingLife
            </div>
            <div className="text-xs uppercase tracking-[0.2em] font-semibold text-blue-700 mt-1" style={{ fontFamily: "Manrope" }}>
              With you, Always
            </div>
          </div>
        </div>

        <div>
          <div className="text-xs uppercase tracking-widest font-semibold text-emerald-700">Step 1 of 5</div>
          <h1 className="mt-2 text-4xl md:text-5xl font-extrabold text-slate-900 tracking-tight" style={{ fontFamily: "Manrope" }}>
            Activate your RingLife ring
          </h1>
          <p className="mt-4 text-slate-600 text-lg leading-relaxed">
            Find the unique code printed inside your ring's case. It looks like{" "}
            <span className="font-mono font-semibold">RL-123456</span> (6 digits).
          </p>

          <form onSubmit={submit} className="mt-8 space-y-4">
            <div>
              <label className="text-xs font-semibold uppercase tracking-widest text-slate-500">Ring ID</label>
              <div className="relative mt-1">
                <Input
                  data-testid="ring-id-input"
                  value={ringId}
                  onChange={(e) => setRingId(e.target.value.toUpperCase().replace(/\s+/g, ""))}
                  placeholder="RL-123456"
                  maxLength={9}
                  className="h-14 text-lg tracking-wider font-mono pr-10"
                  autoFocus
                  required
                />
                {checking && (
                  <Loader2 className="absolute right-3 top-1/2 -translate-y-1/2 h-4 w-4 animate-spin text-slate-400" />
                )}
              </div>

              {/* Live status card */}
              {status && (
                <StatusRow status={status} ringId={ringId} />
              )}
            </div>

            <Button
              type="submit"
              disabled={!canSubmit}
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
              Every ring ships with a unique 6-digit code. We check it against our registry before you continue —
              only genuine, unbound rings can be activated.
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

function StatusRow({ status, ringId }) {
  if (!status.valid_format) {
    return (
      <Row tone="warn" testId="ring-status-format" icon={AlertCircle}>
        Expected format <span className="font-mono font-semibold">RL-NNNNNN</span> (6 digits).
      </Row>
    );
  }
  if (!status.exists) {
    return (
      <Row tone="danger" testId="ring-status-notfound" icon={XCircle}>
        <span className="font-mono">{ringId}</span> was not found in our registry. Double-check the code printed inside your ring's case.
      </Row>
    );
  }
  if (status.already_bound) {
    return (
      <Row tone="warn" testId="ring-status-bound" icon={AlertCircle}>
        This ring is already activated on another account. Log in with that account, or contact support.
      </Row>
    );
  }
  return (
    <Row tone="ok" testId="ring-status-ok" icon={CheckCircle2}>
      Ring found · status <span className="font-semibold uppercase tracking-widest">{status.status}</span>. Ready to bind.
    </Row>
  );
}

function Row({ tone = "ok", icon: Icon, children, testId }) {
  const cls =
    tone === "ok" ? "bg-emerald-50 border-emerald-200 text-emerald-800" :
    tone === "warn" ? "bg-amber-50 border-amber-200 text-amber-900" :
    "bg-red-50 border-red-200 text-red-800";
  return (
    <div className={`mt-3 flex items-start gap-2 rounded-xl border px-3 py-2 text-sm ${cls}`} data-testid={testId}>
      <Icon className="h-4 w-4 mt-0.5 shrink-0" />
      <div>{children}</div>
    </div>
  );
}
