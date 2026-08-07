import React, { useEffect, useRef } from "react";
import { useNavigate } from "react-router-dom";
import { toast } from "sonner";
import { Loader2 } from "lucide-react";
import { api } from "@/api";
import { useAuth } from "@/auth";

export default function AuthCallback() {
  const navigate = useNavigate();
  const { setUser, refresh } = useAuth();
  const done = useRef(false);

  useEffect(() => {
    if (done.current) return;
    done.current = true;
    const hash = window.location.hash || "";
    const params = new URLSearchParams(hash.replace(/^#/, ""));
    const session_id = params.get("session_id");
    if (!session_id) {
      navigate("/login", { replace: true });
      return;
    }
    (async () => {
      try {
        const { data } = await api.post("/auth/google/session", { session_id });
        if (data.session_token) localStorage.setItem("ringlife_token", data.session_token);
        setUser(data.user);
        window.history.replaceState({}, "", "/dashboard");
        toast.success(`Signed in as ${data.user.name || data.user.email}`);
        // Onboarding priority: ring MUST be bound before category/plan/dashboard.
        if (!data.user.ring_id) navigate("/bind-ring", { replace: true });
        else if (!data.user.category) navigate("/category-select", { replace: true });
        else navigate("/dashboard", { replace: true });
      } catch (e) {
        toast.error("Could not complete Google sign-in");
        navigate("/login", { replace: true });
      } finally {
        await refresh();
      }
    })();
  }, [navigate, setUser, refresh]);

  return (
    <div className="min-h-screen grid place-items-center bg-slate-50">
      <div className="flex items-center gap-3 text-slate-600">
        <Loader2 className="h-5 w-5 animate-spin" />
        Signing you in…
      </div>
    </div>
  );
}
