import React, { useEffect, useState } from "react";
import { toast } from "sonner";
import Header from "@/components/Header";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Copy, Eye, Link, Loader2, Send, Trash2, Users } from "lucide-react";
import { api } from "@/api";

export default function Shadows() {
  const [list, setList] = useState([]);
  const [form, setForm] = useState({ name: "", relation: "", mobile: "", email: "", is_primary: false });
  const [busy, setBusy] = useState(false);

  const load = async () => {
    try {
      const { data } = await api.get("/shadows");
      setList(data);
    } catch { /* ignore */ }
  };

  useEffect(() => { load(); }, []);

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      const { data } = await api.post("/shadows", form);
      setForm({ name: "", relation: "", mobile: "", email: "", is_primary: false });
      if (data?.invite?.ok) toast.success("Shadow added — invite SMS sent");
      else if (data?.invite?.mock) toast.success("Shadow added (SMS mocked — Twilio not configured)");
      else if (data?.invite?.error?.includes?.("verified recipient")) toast.warning("Shadow added, but Twilio trial blocked the SMS — verify this number in Twilio Console");
      else toast.success("Shadow contact added");
      load();
    } catch (e) {
      toast.error(e?.response?.data?.detail || "Failed");
    } finally {
      setBusy(false);
    }
  };

  const copyInviteLink = (s) => {
    const base = process.env.REACT_APP_BACKEND_URL || window.location.origin;
    const url = `${base}/shadow-invite?token=${s.invite_token}`;
    navigator.clipboard.writeText(url);
    toast.success("Invite link copied — send it any way you like");
  };

  const del = async (id) => {
    try {
      await api.delete(`/shadows/${id}`);
      load();
    } catch { toast.error("Delete failed"); }
  };

  return (
    <div className="min-h-screen bg-slate-50">
      <Header />
      <div className="mx-auto max-w-4xl px-4 sm:px-6 lg:px-8 py-10 md:py-16">
        <h1 className="text-4xl md:text-5xl font-extrabold text-slate-900 tracking-tight" style={{ fontFamily: "Manrope" }}>
          Shadow contacts
        </h1>
        <p className="mt-3 text-slate-600 text-lg">
          People who will receive alerts and can view the dashboard via a shared link.
        </p>

        <form onSubmit={submit} className="mt-8 rounded-2xl border border-slate-200 bg-white p-6 md:p-8 grid sm:grid-cols-2 gap-4">
          <div>
            <label className="text-xs font-semibold uppercase tracking-widest text-slate-500">Name</label>
            <Input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} className="h-12 mt-1" required data-testid="shadow-name" />
          </div>
          <div>
            <label className="text-xs font-semibold uppercase tracking-widest text-slate-500">Relation</label>
            <Input value={form.relation} onChange={(e) => setForm({ ...form, relation: e.target.value })} className="h-12 mt-1" placeholder="Spouse / Parent" data-testid="shadow-relation" />
          </div>
          <div>
            <label className="text-xs font-semibold uppercase tracking-widest text-slate-500">Mobile</label>
            <Input value={form.mobile} onChange={(e) => setForm({ ...form, mobile: e.target.value })} className="h-12 mt-1" required data-testid="shadow-mobile" />
          </div>
          <div>
            <label className="text-xs font-semibold uppercase tracking-widest text-slate-500">Email</label>
            <Input value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} type="email" className="h-12 mt-1" data-testid="shadow-email" />
          </div>
          <div className="sm:col-span-2 flex items-center justify-between rounded-xl border border-slate-200 p-3">
            <div>
              <div className="font-semibold text-slate-900 text-sm">Primary contact</div>
              <div className="text-xs text-slate-500">This contact will be tried first during emergencies.</div>
            </div>
            <Switch checked={form.is_primary} onCheckedChange={(v) => setForm({ ...form, is_primary: v })} data-testid="shadow-primary" />
          </div>
          <div className="sm:col-span-2">
            <Button disabled={busy} className="h-12 rounded-xl bg-blue-600 hover:bg-blue-700" data-testid="shadow-submit">
              {busy ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : <Users className="h-4 w-4 mr-2" />}
              Add shadow contact
            </Button>
          </div>
        </form>

        <div className="mt-8 space-y-3">
          {list.length === 0 && (
            <div className="text-slate-500 text-center py-8">No shadow contacts yet.</div>
          )}
          {list.map((s) => (
            <div key={s.id} className="rounded-2xl border border-slate-200 bg-white p-5 flex items-center gap-4" data-testid={`shadow-row-${s.id}`}>
              <div className="grid place-items-center h-10 w-10 rounded-xl bg-blue-50 border border-blue-100 text-blue-700">
                <Users className="h-5 w-5" />
              </div>
              <div className="flex-1 min-w-0">
                <div className="font-semibold text-slate-900">
                  {s.name}
                  {s.is_primary && <span className="ml-2 rounded-full bg-emerald-100 text-emerald-800 border border-emerald-200 px-2 py-0.5 text-xs font-semibold">Primary</span>}
                </div>
                <div className="text-sm text-slate-500">{s.relation} · {s.mobile} {s.email && <>· {s.email}</>}</div>
                <div className="text-xs text-slate-400 mt-1 flex items-center gap-1">
                  Share code: <span className="font-mono">{s.share_link}</span>
                  <button onClick={() => { navigator.clipboard.writeText(s.share_link); toast.success("Copied"); }} className="ml-1 text-blue-600 hover:text-blue-800" data-testid={`shadow-copy-${s.id}`}>
                    <Copy className="h-3 w-3" />
                  </button>
                </div>
              </div>
              <Button variant="ghost" size="icon" onClick={() => del(s.id)} className="text-slate-500 hover:text-red-600" data-testid={`shadow-delete-${s.id}`}>
                <Trash2 className="h-4 w-4" />
              </Button>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
