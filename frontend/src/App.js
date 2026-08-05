import React from "react";
import { BrowserRouter, Routes, Route, Navigate, useLocation, useNavigate, Outlet } from "react-router-dom";
import "@/App.css";
import { AuthProvider, useAuth } from "@/auth";
import { BluetoothProvider } from "@/contexts/BluetoothContext";
import { Toaster } from "@/components/ui/sonner";

import Landing from "@/pages/Landing";
import ActivateRing from "@/pages/ActivateRing";
import OtpVerify from "@/pages/OtpVerify";
import CreateAccount from "@/pages/CreateAccount";
import Login from "@/pages/Login";
import Forgot from "@/pages/Forgot";
import CategorySelect from "@/pages/CategorySelect";
import PlanSelect from "@/pages/PlanSelect";
import ProfilePersonal from "@/pages/ProfilePersonal";
import ProfileMedical from "@/pages/ProfileMedical";
import Documents from "@/pages/Documents";
import Dashboard from "@/pages/Dashboard";
import Account from "@/pages/Account";
import Subscription from "@/pages/Subscription";
import Shadows from "@/pages/Shadows";
import AuthCallback from "@/pages/AuthCallback";
import AdminRings from "@/pages/AdminRings";
import PairRing from "@/pages/PairRing";
import Medicines from "@/pages/Medicines";
import InstallPrompt from "@/components/InstallPrompt";

const Protected = ({ children }) => {
  const { user, loading } = useAuth();
  const loc = useLocation();
  if (loading) return <div className="min-h-screen grid place-items-center text-slate-500">Loading…</div>;
  if (!user) return <Navigate to="/login" state={{ from: loc.pathname }} replace />;
  return children;
};

const OnboardingGate = ({ children }) => {
  // Route to next required step after login/register
  const { user } = useAuth();
  const navigate = useNavigate();
  const loc = useLocation();

  React.useEffect(() => {
    if (!user) return;
    // If on dashboard/documents/etc, don't redirect
    const path = loc.pathname;
    const nextStep = (() => {
      if (!user.category) return "/category-select";
      if (!user.plan) return "/plan-select";
      return null;
    })();
    if (nextStep && !path.startsWith(nextStep)) {
      // Only auto-redirect from onboarding routes; do not force from arbitrary pages
      if (["/category-select", "/plan-select"].includes(path) || path === "/dashboard") {
        if (path !== nextStep) navigate(nextStep, { replace: true });
      }
    }
  }, [user, loc.pathname, navigate]);

  return children;
};

function AppRouter() {
  const location = useLocation();
  if (location.hash?.includes("session_id=")) {
    return <AuthCallback />;
  }
  return (
    <Routes>
      <Route path="/" element={<Landing />} />
      <Route path="/admin" element={<AdminRings />} />
      <Route path="/activate" element={<ActivateRing />} />
      <Route path="/verify" element={<OtpVerify />} />
      <Route path="/create-account" element={<CreateAccount />} />
      <Route path="/login" element={<Login />} />
      <Route path="/forgot" element={<Forgot />} />

      <Route
        element={
          <Protected>
            <OnboardingGate>
              <Outlet />
            </OnboardingGate>
          </Protected>
        }
      >
        <Route path="/category-select" element={<CategorySelect />} />
        <Route path="/plan-select" element={<PlanSelect />} />
        <Route path="/profile-personal" element={<ProfilePersonal />} />
        <Route path="/profile-medical" element={<ProfileMedical />} />
        <Route path="/documents" element={<Documents />} />
        <Route path="/dashboard" element={<Dashboard />} />
        <Route path="/pair-ring" element={<PairRing />} />
        <Route path="/medicines" element={<Medicines />} />
        <Route path="/account" element={<Account />} />
        <Route path="/subscription" element={<Subscription />} />
        <Route path="/shadows" element={<Shadows />} />
      </Route>

      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}

export default function App() {
  return (
    <div className="App">
      <BrowserRouter>
        <AuthProvider>
          <BluetoothProvider>
            <AppRouter />
            <InstallPrompt />
            <Toaster position="top-right" richColors />
          </BluetoothProvider>
        </AuthProvider>
      </BrowserRouter>
    </div>
  );
}
