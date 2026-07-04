import React, { useState } from "react";
import { useNavigate } from "react-router-dom";
import { toast } from "sonner";
import { Loader2, Mail, Phone, ShieldCheck } from "lucide-react";
import Header from "@/components/Header";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { InputOTP, InputOTPGroup, InputOTPSlot } from "@/components/ui/input-otp";
import { api } from "@/api";

export default function OtpVerify() {
  const navigate = useNavigate();
  const [mobile, setMobile] = useState("");
  const [email, setEmail] = useState("");
  const [mobileSent, setMobileSent] = useState(false);
  const [emailSent, setEmailSent] = useState(false);
  const [mobileOtp, setMobileOtp] = useState("");
  const [emailOtp, setEmailOtp] = useState("");
  const [mobileVerified, setMobileVerified] = useState(false);
  const [emailVerified, setEmailVerified] = useState(false);
  const [busy, setBusy] = useState(false);

  const sendOtp = async (channel, dest) => {
    if (!dest) return toast.error(`Enter your ${channel}`);
    setBusy(true);
    try {
      const { data } = await api.post("/otp/send", { channel, destination: dest });
      toast.info(`Mock OTP for ${channel}: ${data.mock_code}`);
      if (channel === "mobile") setMobileSent(true);
      else setEmailSent(true);
    } catch (e) {
      toast.error(e?.response?.data?.detail || `Failed to send ${channel} OTP`);
    } finally {
      setBusy(false);
    }
  };

  const verify = async (channel, dest, code) => {
    if (code.length !== 6) return;
    setBusy(true);
    try {
      await api.post("/otp/verify", { channel, destination: dest, code });
      if (channel === "mobile") setMobileVerified(true);
      else setEmailVerified(true);
      toast.success(`${channel[0].toUpperCase()}${channel.slice(1)} verified`);
    } catch (e) {
      toast.error(e?.response?.data?.detail || "Invalid code");
    } finally {
      setBusy(false);
    }
  };

  const proceed = () => {
    if (!mobileVerified || !emailVerified) return toast.error("Verify both mobile and email");
    sessionStorage.setItem("ringlife_pending_mobile", mobile);
    sessionStorage.setItem("ringlife_pending_email", email);
    navigate("/create-account");
  };

  return (
    <div className="min-h-screen bg-slate-50">
      <Header />
      <div className="mx-auto max-w-2xl px-4 sm:px-6 lg:px-8 py-10 md:py-16">
        <div className="text-xs uppercase tracking-widest font-semibold text-emerald-700">Step 2 of 5</div>
        <h1 className="mt-2 text-4xl md:text-5xl font-extrabold text-slate-900 tracking-tight" style={{ fontFamily: "Manrope" }}>
          Verify your identity
        </h1>
        <p className="mt-3 text-slate-600 text-lg">
          We'll send a 6-digit code to both your mobile and email.{" "}
          <span className="rounded-full bg-amber-100 text-amber-900 px-2 py-0.5 text-xs font-semibold tracking-widest ml-1 uppercase">Mock OTP</span>
        </p>

        {/* Mobile */}
        <div className="mt-8 rounded-2xl border border-slate-200 bg-white p-6">
          <div className="flex items-center gap-2 text-slate-900 font-semibold">
            <Phone className="h-4 w-4 text-blue-600" /> Mobile number
            {mobileVerified && <ShieldCheck className="h-4 w-4 text-emerald-600 ml-auto" />}
          </div>
          <div className="mt-3 flex gap-2">
            <Input
              data-testid="otp-mobile-input"
              value={mobile}
              onChange={(e) => setMobile(e.target.value)}
              placeholder="+91 98765 43210"
              disabled={mobileVerified}
              className="h-12"
            />
            <Button
              type="button"
              onClick={() => sendOtp("mobile", mobile)}
              disabled={busy || mobileVerified || !mobile}
              className="h-12 rounded-xl bg-blue-600 hover:bg-blue-700 whitespace-nowrap"
              data-testid="otp-mobile-send"
            >
              {mobileSent ? "Resend" : "Send OTP"}
            </Button>
          </div>
          {mobileSent && !mobileVerified && (
            <div className="mt-4">
              <div className="text-xs uppercase tracking-widest text-slate-500 mb-2">Enter mobile OTP</div>
              <InputOTP maxLength={6} value={mobileOtp} onChange={(v) => { setMobileOtp(v); if (v.length === 6) verify("mobile", mobile, v); }} data-testid="otp-mobile-code">
                <InputOTPGroup>
                  {[0,1,2,3,4,5].map(i => <InputOTPSlot key={i} index={i} />)}
                </InputOTPGroup>
              </InputOTP>
            </div>
          )}
        </div>

        {/* Email */}
        <div className="mt-4 rounded-2xl border border-slate-200 bg-white p-6">
          <div className="flex items-center gap-2 text-slate-900 font-semibold">
            <Mail className="h-4 w-4 text-blue-600" /> Email address
            {emailVerified && <ShieldCheck className="h-4 w-4 text-emerald-600 ml-auto" />}
          </div>
          <div className="mt-3 flex gap-2">
            <Input
              data-testid="otp-email-input"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              type="email"
              placeholder="you@example.com"
              disabled={emailVerified}
              className="h-12"
            />
            <Button
              type="button"
              onClick={() => sendOtp("email", email)}
              disabled={busy || emailVerified || !email}
              className="h-12 rounded-xl bg-blue-600 hover:bg-blue-700 whitespace-nowrap"
              data-testid="otp-email-send"
            >
              {emailSent ? "Resend" : "Send OTP"}
            </Button>
          </div>
          {emailSent && !emailVerified && (
            <div className="mt-4">
              <div className="text-xs uppercase tracking-widest text-slate-500 mb-2">Enter email OTP</div>
              <InputOTP maxLength={6} value={emailOtp} onChange={(v) => { setEmailOtp(v); if (v.length === 6) verify("email", email, v); }} data-testid="otp-email-code">
                <InputOTPGroup>
                  {[0,1,2,3,4,5].map(i => <InputOTPSlot key={i} index={i} />)}
                </InputOTPGroup>
              </InputOTP>
            </div>
          )}
        </div>

        <Button
          onClick={proceed}
          disabled={!mobileVerified || !emailVerified || busy}
          className="mt-8 w-full h-14 rounded-xl bg-blue-600 hover:bg-blue-700 text-base font-semibold"
          data-testid="otp-continue"
        >
          {busy ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : null}
          Continue
        </Button>
      </div>
    </div>
  );
}
