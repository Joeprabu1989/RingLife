import React, { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { toast } from "sonner";
import { CheckCircle2, Loader2, XCircle } from "lucide-react";
import Header from "@/components/Header";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { api } from "@/api";
import { useAuth } from "@/auth";

export default function CreateAccount() {
  const navigate = useNavigate();
  const { register } = useAuth();
  const [userId, setUserId] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [name, setName] = useState("");
  const [availability, setAvailability] = useState(null);
  const [busy, setBusy] = useState(false);
  const submitted = useRef(false);

  // Read once — do NOT re-read on re-render (avoids race after sessionStorage.removeItem)
  const [ringId] = useState(() => sessionStorage.getItem("ringlife_pending_ring"));
  const [mobile] = useState(() => sessionStorage.getItem("ringlife_pending_mobile"));
  const [email] = useState(() => sessionStorage.getItem("ringlife_pending_email"));

  useEffect(() => {
    if (submitted.current) return;
    if (!ringId || !mobile || !email) {
      toast.error("Complete ring activation and verification first");
      navigate("/activate");
    }
  }, [ringId, mobile, email, navigate]);

  useEffect(() => {
    if (userId.length < 4) { setAvailability(null); return; }
    const t = setTimeout(async () => {
      try {
        const { data } = await api.post("/auth/check-username", { user_id: userId });
        setAvailability(data);
      } catch { setAvailability(null); }
    }, 400);
    return () => clearTimeout(t);
  }, [userId]);

  const submit = async (e) => {
    e.preventDefault();
    if (password !== confirm) return toast.error("Passwords do not match");
    if (password.length < 6) return toast.error("Password must be at least 6 characters");
    if (!availability?.available) return toast.error("Choose an available User ID");
    submitted.current = true;
    setBusy(true);
    try {
      await register({ ring_id: ringId, user_id: userId, password, mobile, email, name: name || userId });
      sessionStorage.removeItem("ringlife_pending_ring");
      sessionStorage.removeItem("ringlife_pending_mobile");
      sessionStorage.removeItem("ringlife_pending_email");
      toast.success("Account created!");
      navigate("/category-select");
    } catch (e) {
      toast.error(e?.response?.data?.detail || "Registration failed");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50">
      <Header />
      <div className="mx-auto max-w-2xl px-4 sm:px-6 lg:px-8 py-10 md:py-16">
        <div className="text-xs uppercase tracking-widest font-semibold text-emerald-700">Step 3 of 5</div>
        <h1 className="mt-2 text-4xl md:text-5xl font-extrabold text-slate-900 tracking-tight" style={{ fontFamily: "Manrope" }}>
          Create your account
        </h1>
        <p className="mt-3 text-slate-600 text-lg">
          Binding ring <span className="font-mono font-semibold text-slate-800">{ringId}</span>
        </p>

        <form onSubmit={submit} className="mt-8 rounded-2xl border border-slate-200 bg-white p-6 md:p-8 space-y-5">
          <div>
            <label className="text-xs font-semibold uppercase tracking-widest text-slate-500">Full name</label>
            <Input data-testid="signup-name-input" value={name} onChange={(e) => setName(e.target.value)} className="h-12 mt-1" placeholder="e.g. Priya Sharma" />
          </div>

          <div>
            <label className="text-xs font-semibold uppercase tracking-widest text-slate-500">User ID</label>
            <div className="relative mt-1">
              <Input
                data-testid="signup-userid-input"
                value={userId}
                onChange={(e) => setUserId(e.target.value.toLowerCase())}
                className="h-12 pr-10"
                placeholder="priya.s"
                required
              />
              {userId.length >= 4 && availability && (
                <div className="absolute right-3 top-1/2 -translate-y-1/2">
                  {availability.available ? (
                    <CheckCircle2 className="h-5 w-5 text-emerald-600" data-testid="signup-userid-ok" />
                  ) : (
                    <XCircle className="h-5 w-5 text-red-500" data-testid="signup-userid-bad" />
                  )}
                </div>
              )}
            </div>
            {availability && !availability.available && (
              <div className="mt-1 text-xs text-red-600">{availability.reason || "Already taken"}</div>
            )}
          </div>

          <div className="grid sm:grid-cols-2 gap-4">
            <div>
              <label className="text-xs font-semibold uppercase tracking-widest text-slate-500">Password</label>
              <Input data-testid="signup-password-input" type="password" value={password} onChange={(e) => setPassword(e.target.value)} className="h-12 mt-1" required />
            </div>
            <div>
              <label className="text-xs font-semibold uppercase tracking-widest text-slate-500">Confirm</label>
              <Input data-testid="signup-confirm-input" type="password" value={confirm} onChange={(e) => setConfirm(e.target.value)} className="h-12 mt-1" required />
            </div>
          </div>

          <Button
            type="submit"
            disabled={busy}
            className="w-full h-14 rounded-xl bg-blue-600 hover:bg-blue-700 text-base font-semibold"
            data-testid="signup-submit"
          >
            {busy ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : null}
            Create account
          </Button>
        </form>
      </div>
    </div>
  );
}
