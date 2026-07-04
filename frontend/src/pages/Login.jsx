import React, { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { toast } from "sonner";
import { Loader2 } from "lucide-react";
import Header from "@/components/Header";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useAuth } from "@/auth";

export default function Login() {
  const navigate = useNavigate();
  const { login } = useAuth();
  const [userId, setUserId] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      const u = await login(userId, password);
      toast.success(`Welcome back, ${u.name || u.user_id}`);
      if (!u.category) navigate("/category-select");
      else if (!u.plan) navigate("/plan-select");
      else navigate("/dashboard");
    } catch (e) {
      toast.error(e?.response?.data?.detail || "Login failed");
    } finally {
      setBusy(false);
    }
  };

  // REMINDER: DO NOT HARDCODE THE URL, OR ADD ANY FALLBACKS OR REDIRECT URLS, THIS BREAKS THE AUTH
  const googleLogin = () => {
    const redirectUrl = window.location.origin + "/dashboard";
    window.location.href = `https://auth.emergentagent.com/?redirect=${encodeURIComponent(redirectUrl)}`;
  };

  return (
    <div className="min-h-screen bg-slate-50">
      <Header />
      <div className="mx-auto max-w-md px-4 sm:px-6 lg:px-8 py-10 md:py-16">
        <h1 className="text-4xl md:text-5xl font-extrabold text-slate-900 tracking-tight" style={{ fontFamily: "Manrope" }}>
          Welcome back
        </h1>
        <p className="mt-3 text-slate-600 text-lg">Sign in to your RingLife account.</p>

        <form onSubmit={submit} className="mt-8 rounded-2xl border border-slate-200 bg-white p-6 md:p-8 space-y-5">
          <div>
            <label className="text-xs font-semibold uppercase tracking-widest text-slate-500">User ID</label>
            <Input data-testid="login-userid-input" value={userId} onChange={(e) => setUserId(e.target.value.toLowerCase())} className="h-12 mt-1" required />
          </div>
          <div>
            <label className="text-xs font-semibold uppercase tracking-widest text-slate-500">Password</label>
            <Input data-testid="login-password-input" type="password" value={password} onChange={(e) => setPassword(e.target.value)} className="h-12 mt-1" required />
          </div>
          <Button type="submit" disabled={busy} className="w-full h-14 rounded-xl bg-blue-600 hover:bg-blue-700 text-base font-semibold" data-testid="login-submit">
            {busy ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : null}
            Log in
          </Button>

          <div className="text-center text-xs uppercase tracking-widest text-slate-400 my-2">or</div>

          <Button
            type="button"
            variant="outline"
            className="w-full h-14 rounded-xl border-slate-300 hover:bg-slate-50 font-medium"
            onClick={googleLogin}
            data-testid="login-google-btn"
          >
            <span className="inline-flex items-center gap-2">
              <svg viewBox="0 0 24 24" width="18" height="18"><path fill="#EA4335" d="M12 10.2v3.9h5.5c-.2 1.4-1.6 4.1-5.5 4.1-3.3 0-6-2.7-6-6s2.7-6 6-6c1.9 0 3.1.8 3.8 1.4l2.6-2.5C16.9 3.5 14.7 2.5 12 2.5 6.8 2.5 2.5 6.8 2.5 12S6.8 21.5 12 21.5c6.9 0 9.5-4.8 9.5-8.3 0-.6-.1-1-.1-1H12z"/></svg>
              Continue with Google
            </span>
          </Button>

          <div className="flex justify-between text-sm text-slate-600 pt-2">
            <Link to="/forgot" className="hover:text-slate-900" data-testid="login-forgot-link">Forgot User ID / Password?</Link>
            <Link to="/activate" className="hover:text-slate-900" data-testid="login-signup-link">Create account</Link>
          </div>
        </form>
      </div>
    </div>
  );
}
