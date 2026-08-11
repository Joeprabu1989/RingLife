import React, { useEffect, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import axios from "axios";
import { toast } from "sonner";
import { Loader2, Shield, HeartPulse, Eye, Users } from "lucide-react";
import Logo from "@/components/Logo";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { API } from "@/api";

/** Public landing page from the shadow-invite SMS.
 *  Verifies the phone via OTP, saves a `shadow_token` and forwards
 *  the user to the read-only /shadow-view dashboard. */
export default function ShadowInvite() {
  const [params] = useSearchParams();
  const token = params.get("token") || "";
  const nav = useNavigate();

  const [info, setInfo] = useState(null);
  const [error, setError] = useState("");
  const [step, setStep] = useState("intro"); // intro → sent → done
  const [otp, setOtp] = useState("");
  const [busy, setBusy] = useState(false);
  const [mockCode, setMockCode] = useState("");

  useEffect(() => {
    if (!token) { setError("Missing invite token"); return; }
    axios.get(`${API}/shadow-view/lookup`, { params: { token } })
      .then((r) => setInfo(r.data))
      .catch((e) => setError(e?.response?.data?.detail || "Invite not found"));
  }, [token]);

  const sendOtp = async () => {
    setBusy(true);
    try {
      const { data } = await axios.post(`${API}/shadow-view/otp/send`, { token });
      setStep("sent");
      if (data.mock_code) { setMockCode(data.mock_code); toast.info(`Dev code: ${data.mock_code}`); }
      else toast.success(`Code sent to number ending ${data.mobile_last4}`);
    } catch (e) { toast.error(e?.response?.data?.detail || "Could not send OTP"); }
    finally { setBusy(false); }
  };

  const verify = async () => {
    if (!otp.trim()) return toast.error("Enter the code");
    setBusy(true);
    try {
      const { data } = await axios.post(`${API}/shadow-view/accept`, { token, code: otp.trim() });
      localStorage.setItem("ringlife_shadow_token", data.shadow_token);
      localStorage.setItem("ringlife_shadow_name", data.primary?.name || "");
      toast.success("Verified");
      nav("/shadow-view", { replace: true });
    } catch (e) { toast.error(e?.response?.data?.detail || "Invalid OTP"); }
    finally { setBusy(false); }
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-50 via-white to-blue-50">
      <header className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 pt-6">
        <Logo />
      </header>
      <div className="mx-auto max-w-lg px-4 sm:px-6 lg:px-8 py-8 md:py-14">
        <div className="text-xs uppercase tracking-widest font-semibold text-blue-700 inline-flex items-center gap-1.5">
          <Shield className="h-3.5 w-3.5" /> Shadow invite
        </div>
        <h1 className="mt-1 text-3xl md:text-4xl font-extrabold text-slate-900 tracking-tight" style={{ fontFamily: "Manrope" }}>
          {info?.primary?.name || "Someone"} wants you to watch their vitals
        </h1>
        <p className="mt-2 text-slate-600 max-w-md">
          You've been given <b>read-only</b> access to their RingLife dashboard — you can see vitals, medicines and alerts, but you cannot change any settings. Verify your phone once to accept.
        </p>

        {error && (
          <div className="mt-6 rounded-2xl border border-red-200 bg-red-50 p-4 text-sm text-red-800" data-testid="shadow-invite-error">{error}</div>
        )}

        {!info && !error && (
          <div className="mt-8 text-slate-500 flex items-center gap-2"><Loader2 className="h-4 w-4 animate-spin" /> Loading invite…</div>
        )}

        {info && (
          <div className="mt-6 rounded-2xl border border-slate-200 bg-white p-6 space-y-4" data-testid="shadow-invite-card">
            <div className="flex items-center gap-3 rounded-xl bg-slate-50 border border-slate-200 p-3">
              <div className="grid place-items-center h-10 w-10 rounded-xl bg-blue-600 text-white shadow"><Users className="h-5 w-5" /></div>
              <div className="text-sm">
                <div className="font-semibold text-slate-900">Invited to phone ending ****{info.shadow?.mobile_last4}</div>
                {info.shadow?.relation && <div className="text-slate-500 text-xs">as {info.shadow.relation}</div>}
              </div>
            </div>

            {step === "intro" && (
              <>
                <div className="grid grid-cols-2 gap-2">
                  <Perm icon={<HeartPulse className="h-4 w-4" />} label="See live vitals" ok />
                  <Perm icon={<Eye className="h-4 w-4" />} label="See medicines" ok />
                  <Perm icon={<Shield className="h-4 w-4" />} label="See alerts" ok />
                  <Perm icon={<Shield className="h-4 w-4" />} label="Change settings" ok={false} />
                </div>
                <Button onClick={sendOtp} disabled={busy} className="w-full h-12 rounded-xl bg-blue-600 hover:bg-blue-700 font-semibold" data-testid="shadow-invite-send-otp">
                  {busy ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : null}
                  Send code to my phone
                </Button>
              </>
            )}

            {step === "sent" && (
              <>
                <div>
                  <label className="text-xs font-semibold uppercase tracking-widest text-slate-500">Enter the 6-digit code</label>
                  <Input value={otp} onChange={(e) => setOtp(e.target.value)} placeholder="123456" className="h-14 mt-1 text-lg font-mono tracking-widest text-center" data-testid="shadow-invite-otp" autoFocus />
                  {mockCode && <div className="text-xs text-amber-700 mt-1">Dev: use <span className="font-mono">{mockCode}</span></div>}
                </div>
                <Button onClick={verify} disabled={busy} className="w-full h-12 rounded-xl bg-emerald-600 hover:bg-emerald-700 font-semibold" data-testid="shadow-invite-verify">
                  {busy ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : null}
                  Verify &amp; open dashboard
                </Button>
                <button className="text-sm text-slate-500 w-full text-center hover:text-slate-800" onClick={sendOtp} data-testid="shadow-invite-resend">
                  Resend code
                </button>
              </>
            )}
          </div>
        )}

        <p className="mt-6 text-xs text-slate-500">
          By continuing you agree to view this person's health data responsibly. RingLife will not share your number with anyone else.
        </p>
      </div>
    </div>
  );
}

function Perm({ icon, label, ok }) {
  return (
    <div className={`rounded-xl border p-2.5 flex items-center gap-2 text-sm font-semibold ${ok ? "border-emerald-200 bg-emerald-50 text-emerald-800" : "border-slate-200 bg-slate-50 text-slate-500 line-through"}`}>
      {icon}
      <span>{label}</span>
    </div>
  );
}
