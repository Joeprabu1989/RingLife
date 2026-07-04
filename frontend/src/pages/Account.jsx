import React from "react";
import Header from "@/components/Header";
import { useAuth } from "@/auth";
import { Button } from "@/components/ui/button";
import { useNavigate } from "react-router-dom";
import { CreditCard, FileText, UserRound, Users } from "lucide-react";

export default function Account() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  return (
    <div className="min-h-screen bg-slate-50">
      <Header />
      <div className="mx-auto max-w-3xl px-4 sm:px-6 lg:px-8 py-10 md:py-16">
        <h1 className="text-4xl md:text-5xl font-extrabold text-slate-900 tracking-tight" style={{ fontFamily: "Manrope" }}>
          Account
        </h1>

        <div className="mt-8 rounded-2xl border border-slate-200 bg-white p-6 md:p-8 space-y-3">
          <Row k="Name" v={user?.name} />
          <Row k="User ID" v={user?.user_id} />
          <Row k="Email" v={user?.email} />
          <Row k="Mobile" v={user?.mobile || "—"} />
          <Row k="Provider" v={user?.provider} />
          <Row k="Ring ID" v={user?.ring_id || "—"} />
          <Row k="Category" v={user?.category || "—"} />
          <Row k="Plan" v={user?.plan || "—"} />
        </div>

        <div className="mt-6 grid sm:grid-cols-2 gap-3">
          <Button variant="outline" className="h-14 rounded-xl justify-start px-4" onClick={() => navigate("/subscription")} data-testid="account-goto-subscription">
            <CreditCard className="h-5 w-5 mr-2 text-blue-600" /> Manage subscription
          </Button>
          <Button variant="outline" className="h-14 rounded-xl justify-start px-4" onClick={() => navigate("/documents")} data-testid="account-goto-documents">
            <FileText className="h-5 w-5 mr-2 text-blue-600" /> My documents
          </Button>
          <Button variant="outline" className="h-14 rounded-xl justify-start px-4" onClick={() => navigate("/shadows")} data-testid="account-goto-shadows">
            <Users className="h-5 w-5 mr-2 text-blue-600" /> Shadow contacts
          </Button>
          <Button variant="outline" className="h-14 rounded-xl justify-start px-4" onClick={() => navigate("/profile-personal")} data-testid="account-goto-profile">
            <UserRound className="h-5 w-5 mr-2 text-blue-600" /> Edit profile
          </Button>
        </div>

        <Button variant="destructive" className="mt-8 h-12 rounded-xl bg-red-600 hover:bg-red-700" onClick={async () => { await logout(); navigate("/"); }} data-testid="account-logout">
          Log out
        </Button>
      </div>
    </div>
  );
}

const Row = ({ k, v }) => (
  <div className="flex items-center justify-between border-b border-slate-100 py-2 last:border-0">
    <div className="text-xs uppercase tracking-widest text-slate-500 font-semibold">{k}</div>
    <div className="text-sm font-medium text-slate-900">{v}</div>
  </div>
);
