import React, { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import {
  Copy, Layers, Loader2, LogOut, Lock, Plus, Search, Shield, Trash2, Users, Zap,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { api } from "@/api";
import Logo from "@/components/Logo";
import { useNavigate } from "react-router-dom";

const TOKEN_KEY = "ringlife_admin_token";

/*
 * Simple internal ops panel. Auth is a shared password (env ADMIN_PASSWORD).
 * Token stored in localStorage separate from user JWTs.
 */
export default function AdminRings() {
  const [token, setToken] = useState(() => localStorage.getItem(TOKEN_KEY));
  const [password, setPassword] = useState("");
  const [loggingIn, setLoggingIn] = useState(false);
  const navigate = useNavigate();

  const login = async (e) => {
    e.preventDefault();
    setLoggingIn(true);
    try {
      const { data } = await api.post("/admin/login", { password });
      localStorage.setItem(TOKEN_KEY, data.token);
      setToken(data.token);
      toast.success("Admin unlocked");
    } catch (e) {
      toast.error(e?.response?.data?.detail || "Login failed");
    } finally {
      setLoggingIn(false);
    }
  };

  const logout = () => {
    localStorage.removeItem(TOKEN_KEY);
    setToken(null);
  };

  if (!token) {
    return (
      <div className="min-h-screen bg-slate-50 grid place-items-center px-4">
        <div className="w-full max-w-sm rounded-3xl border border-slate-200 bg-white p-8 shadow-xl">
          <div className="flex items-center gap-3">
            <div className="grid place-items-center h-11 w-11 rounded-2xl bg-blue-100 text-blue-700 border border-blue-200">
              <Shield className="h-5 w-5" />
            </div>
            <div>
              <div className="text-xs uppercase tracking-widest text-slate-500 font-semibold">RingLife</div>
              <div className="text-lg font-bold text-slate-900" style={{ fontFamily: "Manrope" }}>
                Admin console
              </div>
            </div>
          </div>
          <form onSubmit={login} className="mt-6 space-y-4">
            <div>
              <label className="text-xs font-semibold uppercase tracking-widest text-slate-500">
                Admin password
              </label>
              <div className="relative mt-1">
                <Input
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="h-12 pl-9"
                  autoFocus
                  data-testid="admin-password"
                />
                <Lock className="absolute left-2.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
              </div>
            </div>
            <Button
              type="submit"
              disabled={loggingIn}
              className="w-full h-12 rounded-xl bg-blue-600 hover:bg-blue-700 font-semibold"
              data-testid="admin-login-submit"
            >
              {loggingIn ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : null}
              Enter admin
            </Button>
            <Button type="button" variant="ghost" className="w-full h-10 text-slate-500" onClick={() => navigate("/")}>
              ← Back to app
            </Button>
          </form>
        </div>
      </div>
    );
  }

  return <AdminBody token={token} onLogout={logout} />;
}

function AdminBody({ token, onLogout }) {
  const authApi = useMemo(() => {
    // Small wrapper that always sends admin token, bypassing the normal user token.
    return {
      get: (url, opts = {}) => api.get(url, { ...opts, headers: { ...(opts.headers || {}), Authorization: `Bearer ${token}` } }),
      post: (url, body, opts = {}) => api.post(url, body, { ...opts, headers: { ...(opts.headers || {}), Authorization: `Bearer ${token}` } }),
      delete: (url, opts = {}) => api.delete(url, { ...opts, headers: { ...(opts.headers || {}), Authorization: `Bearer ${token}` } }),
    };
  }, [token]);

  const [stats, setStats] = useState(null);
  const [rings, setRings] = useState([]);
  const [total, setTotal] = useState(0);
  const [bound, setBound] = useState(0);
  const [q, setQ] = useState("");
  const [loading, setLoading] = useState(false);

  const load = async () => {
    setLoading(true);
    try {
      const [{ data: s }, { data: r }] = await Promise.all([
        authApi.get("/admin/stats"),
        authApi.get("/admin/rings", { params: { limit: 500, q } }),
      ]);
      setStats(s);
      setRings(r.rings);
      setTotal(r.total);
      setBound(r.bound);
    } catch (e) {
      if (e?.response?.status === 401) {
        toast.error("Admin session expired");
        onLogout();
      } else {
        toast.error("Failed to load");
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { load(); /* eslint-disable-next-line */ }, [q]);

  return (
    <div className="min-h-screen bg-slate-50">
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/85 backdrop-blur">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-4 sm:px-6 lg:px-8 h-16">
          <Logo size={38} showTagline={false} textClassName="text-lg" />
          <div className="flex items-center gap-2">
            <Badge className="rounded-full bg-blue-100 text-blue-800 border-blue-200 hover:bg-blue-100">
              <Shield className="h-3.5 w-3.5 mr-1" /> Admin
            </Badge>
            <Button variant="outline" size="sm" onClick={onLogout} data-testid="admin-logout" className="rounded-xl border-slate-300">
              <LogOut className="h-4 w-4 mr-1.5" /> Sign out
            </Button>
          </div>
        </div>
      </header>

      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-8 md:py-12">
        <h1 className="text-3xl md:text-4xl font-extrabold text-slate-900 tracking-tight" style={{ fontFamily: "Manrope" }}>
          Ring registry
        </h1>
        <p className="mt-2 text-slate-600">
          Add, view and delete Ring IDs. Only rings in this registry can be activated by users.
        </p>

        {/* Stats */}
        <div className="mt-6 grid grid-cols-2 md:grid-cols-4 gap-4">
          <StatCard label="Rings total" value={stats?.rings_total} Icon={Layers} tone="blue" />
          <StatCard label="Bound" value={stats?.rings_bound} Icon={Users} tone="emerald" />
          <StatCard label="Users" value={stats?.users} Icon={Users} tone="slate" />
          <StatCard label="Vitals readings" value={stats?.vitals_readings} Icon={Zap} tone="amber" />
        </div>

        <Tabs defaultValue="registry" className="mt-8">
          <TabsList className="rounded-full p-1 bg-slate-100">
            <TabsTrigger value="registry" className="rounded-full px-5 h-9" data-testid="admin-tab-registry">Registry</TabsTrigger>
            <TabsTrigger value="add" className="rounded-full px-5 h-9" data-testid="admin-tab-add">Add rings</TabsTrigger>
          </TabsList>

          <TabsContent value="registry" className="mt-6">
            <div className="rounded-2xl border border-slate-200 bg-white overflow-hidden">
              <div className="p-4 flex items-center gap-2 border-b border-slate-200">
                <div className="relative flex-1 max-w-md">
                  <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                  <Input
                    value={q}
                    onChange={(e) => setQ(e.target.value.toUpperCase())}
                    placeholder="Search RL-…"
                    className="h-11 pl-9"
                    data-testid="admin-search"
                  />
                </div>
                <div className="text-sm text-slate-500">
                  Showing {rings.length} of {total} · bound {bound}
                </div>
              </div>

              <div className="max-h-[520px] overflow-auto">
                <table className="w-full text-sm">
                  <thead className="bg-slate-50 text-xs uppercase tracking-widest text-slate-500 sticky top-0">
                    <tr>
                      <th className="text-left px-4 py-3">Ring ID</th>
                      <th className="text-left px-4 py-3">Status</th>
                      <th className="text-left px-4 py-3">Bound user</th>
                      <th className="text-left px-4 py-3">Released</th>
                      <th className="text-right px-4 py-3">Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {loading && rings.length === 0 && (
                      <tr><td colSpan={5} className="text-center py-10 text-slate-500">Loading…</td></tr>
                    )}
                    {!loading && rings.length === 0 && (
                      <tr><td colSpan={5} className="text-center py-10 text-slate-500">No rings match.</td></tr>
                    )}
                    {rings.map((r) => (
                      <tr key={r.ring_id} className="border-t border-slate-100" data-testid={`admin-ring-row-${r.ring_id}`}>
                        <td className="px-4 py-3 font-mono font-semibold text-slate-900">
                          <div className="flex items-center gap-1.5">
                            {r.ring_id}
                            <button onClick={() => { navigator.clipboard.writeText(r.ring_id); toast.success("Copied"); }} className="text-slate-400 hover:text-slate-700" title="Copy">
                              <Copy className="h-3 w-3" />
                            </button>
                          </div>
                        </td>
                        <td className="px-4 py-3">
                          <StatusPill s={r.status || "NEW"} />
                        </td>
                        <td className="px-4 py-3 text-slate-700">{r.bound_user_id || <span className="text-slate-400">—</span>}</td>
                        <td className="px-4 py-3 text-slate-500 text-xs">
                          {r.released_at ? new Date(r.released_at).toLocaleDateString() : "—"}
                        </td>
                        <td className="px-4 py-3 text-right">
                          <Button
                            variant="ghost" size="sm"
                            onClick={async () => {
                              if (!confirm(`Delete ${r.ring_id}?`)) return;
                              try {
                                await authApi.delete(`/admin/rings/${r.ring_id}`);
                                toast.success("Deleted");
                                load();
                              } catch (e) {
                                toast.error(e?.response?.data?.detail || "Delete failed");
                              }
                            }}
                            disabled={!!r.bound_user_id}
                            className="text-slate-500 hover:text-red-600 disabled:opacity-30"
                            data-testid={`admin-delete-${r.ring_id}`}
                          >
                            <Trash2 className="h-4 w-4" />
                          </Button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </TabsContent>

          <TabsContent value="add" className="mt-6">
            <AddRings authApi={authApi} onDone={load} />
          </TabsContent>
        </Tabs>
      </div>
    </div>
  );
}

function StatCard({ label, value, Icon, tone = "blue" }) {
  const t = {
    blue: "bg-blue-50 text-blue-800 border-blue-200",
    emerald: "bg-emerald-50 text-emerald-800 border-emerald-200",
    amber: "bg-amber-50 text-amber-900 border-amber-200",
    slate: "bg-slate-50 text-slate-800 border-slate-200",
  }[tone];
  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-5">
      <div className="flex items-center justify-between">
        <div className="text-xs uppercase tracking-widest font-semibold text-slate-500">{label}</div>
        <div className={`grid place-items-center h-8 w-8 rounded-lg border ${t}`}>
          <Icon className="h-4 w-4" />
        </div>
      </div>
      <div className="mt-2 text-3xl font-extrabold text-slate-900" style={{ fontFamily: "Manrope" }}>
        {value ?? "—"}
      </div>
    </div>
  );
}

function StatusPill({ s }) {
  const cls =
    s === "ACTIVE" ? "bg-emerald-100 text-emerald-800 border-emerald-200" :
    s === "PENDING" ? "bg-amber-100 text-amber-900 border-amber-200" :
    "bg-slate-100 text-slate-700 border-slate-200";
  return <span className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold ${cls}`}>{s}</span>;
}

function AddRings({ authApi, onDone }) {
  const [single, setSingle] = useState("");
  const [bulk, setBulk] = useState("");
  const [rangeStart, setRangeStart] = useState("");
  const [rangeCount, setRangeCount] = useState("25");
  const [busy, setBusy] = useState(false);

  const addSingle = async () => {
    const rid = single.trim().toUpperCase();
    setBusy(true);
    try {
      const { data } = await authApi.post("/admin/rings", { ring_id: rid });
      toast.success(data.created ? `Added ${rid}` : `${rid} already existed`);
      setSingle("");
      onDone();
    } catch (e) {
      toast.error(e?.response?.data?.detail || "Failed");
    } finally { setBusy(false); }
  };

  const addBulk = async () => {
    const ids = bulk.split(/[\s,;]+/).map((s) => s.trim()).filter(Boolean);
    if (ids.length === 0) return toast.error("Paste some Ring IDs");
    setBusy(true);
    try {
      const { data } = await authApi.post("/admin/rings/bulk", { ring_ids: ids });
      toast.success(`Added ${data.added_count} · skipped ${data.skipped_count} · invalid ${data.invalid_count}`);
      setBulk("");
      onDone();
    } catch (e) {
      toast.error(e?.response?.data?.detail || "Failed");
    } finally { setBusy(false); }
  };

  const addRange = async () => {
    const start = parseInt(rangeStart, 10);
    const count = parseInt(rangeCount, 10);
    if (Number.isNaN(start) || Number.isNaN(count)) return toast.error("Enter numeric start and count");
    setBusy(true);
    try {
      const { data } = await authApi.post("/admin/rings/range", { start, count });
      toast.success(`Added ${data.added_count} rings`);
      setRangeStart("");
      onDone();
    } catch (e) {
      toast.error(e?.response?.data?.detail || "Failed");
    } finally { setBusy(false); }
  };

  return (
    <div className="grid md:grid-cols-3 gap-6">
      <Card title="Add one" body="Add a single Ring ID.">
        <Input
          value={single}
          onChange={(e) => setSingle(e.target.value.toUpperCase().replace(/\s/g, ""))}
          placeholder="RL-123456"
          className="h-12 font-mono tracking-wider"
          data-testid="admin-add-single-input"
        />
        <Button onClick={addSingle} disabled={busy || !single} className="mt-3 w-full h-12 rounded-xl bg-blue-600 hover:bg-blue-700" data-testid="admin-add-single-btn">
          {busy ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : <Plus className="h-4 w-4 mr-2" />} Add
        </Button>
      </Card>

      <Card title="Bulk paste" body="Paste multiple RL-XXXXXX codes (comma / newline separated).">
        <Textarea
          value={bulk}
          onChange={(e) => setBulk(e.target.value.toUpperCase())}
          rows={5}
          className="font-mono text-sm"
          placeholder={"RL-100010\nRL-100011\nRL-100012"}
          data-testid="admin-add-bulk-input"
        />
        <Button onClick={addBulk} disabled={busy || !bulk.trim()} className="mt-3 w-full h-12 rounded-xl bg-blue-600 hover:bg-blue-700" data-testid="admin-add-bulk-btn">
          {busy ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : <Layers className="h-4 w-4 mr-2" />} Add all
        </Button>
      </Card>

      <Card title="Generate sequential batch" body="Auto-create N consecutive Ring IDs starting from a number.">
        <div className="grid grid-cols-2 gap-2">
          <Input value={rangeStart} onChange={(e) => setRangeStart(e.target.value.replace(/\D/g, "").slice(0, 6))} placeholder="Start e.g. 200000" className="h-12 font-mono" data-testid="admin-range-start" />
          <Input value={rangeCount} onChange={(e) => setRangeCount(e.target.value.replace(/\D/g, "").slice(0, 3))} placeholder="Count e.g. 50" className="h-12 font-mono" data-testid="admin-range-count" />
        </div>
        <Button onClick={addRange} disabled={busy} className="mt-3 w-full h-12 rounded-xl bg-blue-600 hover:bg-blue-700" data-testid="admin-range-btn">
          {busy ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : <Zap className="h-4 w-4 mr-2" />} Generate batch
        </Button>
      </Card>
    </div>
  );
}

function Card({ title, body, children }) {
  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-6 flex flex-col">
      <div className="font-semibold text-slate-900">{title}</div>
      <div className="text-xs text-slate-500 mt-1 mb-4 leading-relaxed">{body}</div>
      {children}
    </div>
  );
}
