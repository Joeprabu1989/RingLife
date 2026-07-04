import React, { useState } from "react";
import { useNavigate } from "react-router-dom";
import { toast } from "sonner";
import { Loader2 } from "lucide-react";
import Header from "@/components/Header";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { api } from "@/api";

export default function Forgot() {
  const navigate = useNavigate();
  const [identifier, setIdentifier] = useState("");
  const [step, setStep] = useState(1);
  const [otp, setOtp] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [reveal, setReveal] = useState(null);

  const startReset = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      const { data } = await api.post("/auth/forgot", { identifier });
      setReveal(data);
      toast.info(`OTP sent to ${data.email || identifier} (mock 123456)`);
      setStep(2);
    } catch (e) {
      toast.error(e?.response?.data?.detail || "Account not found");
    } finally {
      setBusy(false);
    }
  };

  const confirmReset = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      await api.post("/auth/forgot", { identifier, new_password: newPassword, otp });
      toast.success("Password updated — sign in now");
      navigate("/login");
    } catch (e) {
      toast.error(e?.response?.data?.detail || "Reset failed");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50">
      <Header />
      <div className="mx-auto max-w-md px-4 sm:px-6 lg:px-8 py-10 md:py-16">
        <h1 className="text-4xl md:text-5xl font-extrabold text-slate-900 tracking-tight" style={{ fontFamily: "Manrope" }}>
          Reset access
        </h1>

        {step === 1 && (
          <form onSubmit={startReset} className="mt-8 rounded-2xl border border-slate-200 bg-white p-6 md:p-8 space-y-4">
            <div>
              <label className="text-xs font-semibold uppercase tracking-widest text-slate-500">User ID or email</label>
              <Input data-testid="forgot-identifier-input" value={identifier} onChange={(e) => setIdentifier(e.target.value)} className="h-12 mt-1" required />
            </div>
            <Button disabled={busy} className="w-full h-14 rounded-xl bg-blue-600 hover:bg-blue-700 font-semibold" data-testid="forgot-submit">
              {busy ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : null}
              Send OTP
            </Button>
          </form>
        )}

        {step === 2 && (
          <form onSubmit={confirmReset} className="mt-8 rounded-2xl border border-slate-200 bg-white p-6 md:p-8 space-y-4">
            {reveal?.user_id && (
              <div className="rounded-xl bg-blue-50 border border-blue-200 p-3 text-sm text-blue-900">
                Your User ID is <span className="font-mono font-semibold">{reveal.user_id}</span>
              </div>
            )}
            <div>
              <label className="text-xs font-semibold uppercase tracking-widest text-slate-500">OTP (mock 123456)</label>
              <Input data-testid="forgot-otp-input" value={otp} onChange={(e) => setOtp(e.target.value)} maxLength={6} className="h-12 mt-1 font-mono tracking-widest" required />
            </div>
            <div>
              <label className="text-xs font-semibold uppercase tracking-widest text-slate-500">New password</label>
              <Input data-testid="forgot-new-password-input" type="password" value={newPassword} onChange={(e) => setNewPassword(e.target.value)} className="h-12 mt-1" required />
            </div>
            <Button disabled={busy} className="w-full h-14 rounded-xl bg-blue-600 hover:bg-blue-700 font-semibold" data-testid="forgot-confirm">
              {busy ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : null}
              Update password
            </Button>
          </form>
        )}
      </div>
    </div>
  );
}
