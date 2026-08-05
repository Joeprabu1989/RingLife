import React, { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import {
  Copy, Layers, Loader2, LogOut, Lock, Pencil, Plus, RefreshCw, Search, Shield, Store, Trash2,
  Users, Zap, Ambulance,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogDescription,
} from "@/components/ui/dialog";
import { api } from "@/api";
import Logo from "@/components/Logo";
import AdminAmbulance from "@/components/AdminAmbulance";
import { useNavigate } from "react-router-dom";

const TOKEN_KEY = "ringlife_admin_token";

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
  const authApi = useMemo(() => ({
    get: (url, opts = {}) => api.get(url, { ...opts, headers: { ...(opts.headers || {}), Authorization: `Bearer ${token}` } }),
    post: (url, body, opts = {}) => api.post(url, body, { ...opts, headers: { ...(opts.headers || {}), Authorization: `Bearer ${token}` } }),
    patch: (url, body, opts = {}) => api.patch(url, body, { ...opts, headers: { ...(opts.headers || {}), Authorization: `Bearer ${token}` } }),
    delete: (url, opts = {}) => api.delete(url, { ...opts, headers: { ...(opts.headers || {}), Authorization: `Bearer ${token}` } }),
  }), [token]);

  const [stats, setStats] = useState(null);
  const [rings, setRings] = useState([]);
  const [total, setTotal] = useState(0);
  const [bound, setBound] = useState(0);
  const [q, setQ] = useState("");
  const [loading, setLoading] = useState(false);
  const [editing, setEditing] = useState(null); // ring being edited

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
          Track every ring — who sold it, who's using it, and what plan it's on.
        </p>

        {/* Stats */}
        <div className="mt-6 grid grid-cols-2 md:grid-cols-5 gap-4">
          <StatCard label="Rings total" value={stats?.rings_total} Icon={Layers} tone="blue" />
          <StatCard label="Bound" value={stats?.rings_bound} Icon={Users} tone="emerald" />
          <StatCard label="Dealers" value={stats?.dealers} Icon={Store} tone="amber" />
          <StatCard label="Users" value={stats?.users} Icon={Users} tone="slate" />
          <StatCard label="Vitals" value={stats?.vitals_readings} Icon={Zap} tone="blue" />
        </div>

        <Tabs defaultValue="registry" className="mt-8">
          <TabsList className="rounded-full p-1 bg-slate-100">
            <TabsTrigger value="registry" className="rounded-full px-5 h-9" data-testid="admin-tab-registry">Registry</TabsTrigger>
            <TabsTrigger value="add" className="rounded-full px-5 h-9" data-testid="admin-tab-add">Add rings</TabsTrigger>
            <TabsTrigger value="ambulance" className="rounded-full px-5 h-9" data-testid="admin-tab-ambulance">Ambulance</TabsTrigger>
          </TabsList>

          <TabsContent value="registry" className="mt-6">
            <div className="rounded-2xl border border-slate-200 bg-white overflow-hidden">
              <div className="p-4 flex items-center gap-2 border-b border-slate-200">
                <div className="relative flex-1 max-w-md">
                  <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                  <Input
                    value={q}
                    onChange={(e) => setQ(e.target.value)}
                    placeholder="Search by Ring ID, dealer name or email…"
                    className="h-11 pl-9"
                    data-testid="admin-search"
                  />
                </div>
                <div className="text-sm text-slate-500">
                  Showing {rings.length} of {total} · bound {bound}
                </div>
              </div>

              <div className="max-h-[600px] overflow-auto">
                <table className="w-full text-sm">
                  <thead className="bg-slate-50 text-xs uppercase tracking-widest text-slate-500 sticky top-0">
                    <tr>
                      <th className="text-left px-4 py-3">Ring ID</th>
                      <th className="text-left px-4 py-3">Status</th>
                      <th className="text-left px-4 py-3">Dealer</th>
                      <th className="text-left px-4 py-3">Location</th>
                      <th className="text-left px-4 py-3">User email</th>
                      <th className="text-left px-4 py-3">Category</th>
                      <th className="text-right px-4 py-3">Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {loading && rings.length === 0 && (
                      <tr><td colSpan={7} className="text-center py-10 text-slate-500">Loading…</td></tr>
                    )}
                    {!loading && rings.length === 0 && (
                      <tr><td colSpan={7} className="text-center py-10 text-slate-500">No rings match.</td></tr>
                    )}
                    {rings.map((r) => (
                      <tr key={r.ring_id} className="border-t border-slate-100 hover:bg-slate-50/60" data-testid={`admin-ring-row-${r.ring_id}`}>
                        <td className="px-4 py-3 font-mono font-semibold text-slate-900">
                          <div className="flex items-center gap-1.5">
                            {r.ring_id}
                            <button onClick={() => { navigator.clipboard.writeText(r.ring_id); toast.success("Copied"); }} className="text-slate-400 hover:text-slate-700" title="Copy">
                              <Copy className="h-3 w-3" />
                            </button>
                          </div>
                        </td>
                        <td className="px-4 py-3"><StatusPill s={r.status || "NEW"} /></td>
                        <td className="px-4 py-3 text-slate-800">
                          {r.dealer_name || <span className="text-slate-400">—</span>}
                          {r.dealer_phone && (
                            <div className="text-xs text-slate-500">{r.dealer_phone}</div>
                          )}
                        </td>
                        <td className="px-4 py-3 text-slate-700 text-xs max-w-[200px]">
                          {r.dealer_address ? (
                            <span className="line-clamp-2" title={r.dealer_address}>{r.dealer_address}</span>
                          ) : <span className="text-slate-400">—</span>}
                          {r.dealer_email && (
                            <div className="text-slate-500 truncate" title={r.dealer_email}>{r.dealer_email}</div>
                          )}
                        </td>
                        <td className="px-4 py-3 text-slate-700 text-xs">
                          {r.user_email ? (
                            <>
                              <div className="text-slate-900 font-medium truncate max-w-[180px]" title={r.user_email}>{r.user_email}</div>
                              <div className="text-slate-400 font-mono">{r.bound_user_id}</div>
                            </>
                          ) : <span className="text-slate-400">—</span>}
                        </td>
                        <td className="px-4 py-3">
                          {r.user_category ? <CategoryPill c={r.user_category} plan={r.user_plan} /> : <span className="text-slate-400">—</span>}
                        </td>
                        <td className="px-4 py-3 text-right whitespace-nowrap">
                          <Button
                            variant="ghost" size="sm"
                            className="h-8 w-8 p-0 text-slate-500 hover:text-blue-700"
                            onClick={() => setEditing(r)}
                            data-testid={`admin-edit-${r.ring_id}`}
                            title="Edit dealer info"
                          >
                            <Pencil className="h-4 w-4" />
                          </Button>
                          {r.bound_user_id && (
                            <Button
                              variant="ghost" size="sm"
                              className="h-8 w-8 p-0 text-slate-500 hover:text-amber-700"
                              onClick={async () => {
                                if (!confirm(`Reset ${r.ring_id}?\n\nThis will DELETE the bound user (${r.user_email || r.bound_user_id}) and ALL their data (vitals, documents, alerts). The ring itself stays and returns to NEW so it can be re-activated.`)) return;
                                try {
                                  const { data } = await authApi.post(`/admin/rings/${r.ring_id}/reset`);
                                  toast.success(`Reset — removed ${data.removed_user || "user"}`);
                                  load();
                                } catch (e) {
                                  toast.error(e?.response?.data?.detail || "Reset failed");
                                }
                              }}
                              data-testid={`admin-reset-${r.ring_id}`}
                              title="Unbind ring & delete user"
                            >
                              <RefreshCw className="h-4 w-4" />
                            </Button>
                          )}
                          <Button
                            variant="ghost" size="sm"
                            className="h-8 w-8 p-0 text-slate-500 hover:text-red-600"
                            onClick={async () => {
                              const isBound = !!r.bound_user_id;
                              const msg = isBound
                                ? `Force-delete ${r.ring_id}?\n\nThis will remove the ring AND delete the bound user (${r.user_email || r.bound_user_id}) and ALL their data. This cannot be undone.`
                                : `Delete ${r.ring_id}?`;
                              if (!confirm(msg)) return;
                              try {
                                await authApi.delete(`/admin/rings/${r.ring_id}`, { params: isBound ? { cascade: true } : {} });
                                toast.success(isBound ? "Deleted ring + user" : "Deleted");
                                load();
                              } catch (e) {
                                toast.error(e?.response?.data?.detail || "Delete failed");
                              }
                            }}
                            data-testid={`admin-delete-${r.ring_id}`}
                            title={r.bound_user_id ? "Force delete ring + user" : "Delete ring"}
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

          <TabsContent value="ambulance" className="mt-6">
            <AdminAmbulance authApi={authApi} />
          </TabsContent>
        </Tabs>
      </div>

      <EditDialog ring={editing} authApi={authApi} onClose={() => setEditing(null)} onSaved={load} />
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

function CategoryPill({ c, plan }) {
  const cls = {
    child: "bg-blue-100 text-blue-800 border-blue-200",
    woman: "bg-pink-100 text-pink-800 border-pink-200",
    aged: "bg-emerald-100 text-emerald-800 border-emerald-200",
  }[c] || "bg-slate-100 text-slate-700 border-slate-200";
  return (
    <div className="flex flex-col items-start gap-1">
      <span className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold capitalize ${cls}`}>{c}</span>
      {plan && (
        <span className="text-[10px] uppercase tracking-widest text-slate-500 font-semibold">
          {plan === "live_safe" ? "Live Safe" : "Live Well"}
        </span>
      )}
    </div>
  );
}

/* ---------- Add rings tab ---------- */

function DealerFields({ dealer, setDealer, prefix = "add" }) {
  const set = (k, v) => setDealer({ ...dealer, [k]: v });
  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mt-3 pt-3 border-t border-slate-100">
      <div className="col-span-2 text-xs font-semibold uppercase tracking-widest text-slate-500">
        Dealer details (optional)
      </div>
      <Input value={dealer.dealer_name || ""} onChange={(e) => set("dealer_name", e.target.value)} placeholder="Dealer name" className="h-11" data-testid={`${prefix}-dealer-name`} />
      <Input value={dealer.dealer_phone || ""} onChange={(e) => set("dealer_phone", e.target.value)} placeholder="Phone" className="h-11" data-testid={`${prefix}-dealer-phone`} />
      <Input value={dealer.dealer_email || ""} onChange={(e) => set("dealer_email", e.target.value)} placeholder="Dealer email" className="h-11 sm:col-span-2" data-testid={`${prefix}-dealer-email`} />
      <Textarea value={dealer.dealer_address || ""} onChange={(e) => set("dealer_address", e.target.value)} placeholder="Address" rows={2} className="sm:col-span-2" data-testid={`${prefix}-dealer-address`} />
    </div>
  );
}

function AddRings({ authApi, onDone }) {
  const [single, setSingle] = useState("");
  const [singleDealer, setSingleDealer] = useState({});
  const [bulk, setBulk] = useState("");
  const [bulkDealer, setBulkDealer] = useState({});
  const [rangeStart, setRangeStart] = useState("");
  const [rangeCount, setRangeCount] = useState("25");
  const [rangeDealer, setRangeDealer] = useState({});
  const [busy, setBusy] = useState(false);

  const addSingle = async () => {
    const rid = single.trim().toUpperCase();
    setBusy(true);
    try {
      const { data } = await authApi.post("/admin/rings", { ring_id: rid, ...singleDealer });
      toast.success(data.created ? `Added ${rid}` : `Updated ${rid}`);
      setSingle(""); setSingleDealer({});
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
      const { data } = await authApi.post("/admin/rings/bulk", { ring_ids: ids, ...bulkDealer });
      toast.success(`Added ${data.added_count} · skipped ${data.skipped_count} · invalid ${data.invalid_count}`);
      setBulk(""); setBulkDealer({});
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
      const { data } = await authApi.post("/admin/rings/range", { start, count, ...rangeDealer });
      toast.success(`Added ${data.added_count} rings`);
      setRangeStart(""); setRangeDealer({});
      onDone();
    } catch (e) {
      toast.error(e?.response?.data?.detail || "Failed");
    } finally { setBusy(false); }
  };

  return (
    <div className="grid md:grid-cols-3 gap-6">
      <Card title="Add one" body="Add a single Ring ID with dealer info.">
        <Input
          value={single}
          onChange={(e) => setSingle(e.target.value.toUpperCase().replace(/\s/g, ""))}
          placeholder="RL-123456"
          className="h-12 font-mono tracking-wider"
          data-testid="admin-add-single-input"
        />
        <DealerFields dealer={singleDealer} setDealer={setSingleDealer} prefix="single" />
        <Button onClick={addSingle} disabled={busy || !single} className="mt-4 w-full h-12 rounded-xl bg-blue-600 hover:bg-blue-700" data-testid="admin-add-single-btn">
          {busy ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : <Plus className="h-4 w-4 mr-2" />} Add
        </Button>
      </Card>

      <Card title="Bulk paste" body="Paste multiple RL-XXXXXX codes. Dealer info applies to all in this batch.">
        <Textarea
          value={bulk}
          onChange={(e) => setBulk(e.target.value.toUpperCase())}
          rows={5}
          className="font-mono text-sm"
          placeholder={"RL-100010\nRL-100011\nRL-100012"}
          data-testid="admin-add-bulk-input"
        />
        <DealerFields dealer={bulkDealer} setDealer={setBulkDealer} prefix="bulk" />
        <Button onClick={addBulk} disabled={busy || !bulk.trim()} className="mt-4 w-full h-12 rounded-xl bg-blue-600 hover:bg-blue-700" data-testid="admin-add-bulk-btn">
          {busy ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : <Layers className="h-4 w-4 mr-2" />} Add all
        </Button>
      </Card>

      <Card title="Generate sequential batch" body="Auto-create N consecutive Ring IDs; dealer info applies to the whole batch.">
        <div className="grid grid-cols-2 gap-2">
          <Input value={rangeStart} onChange={(e) => setRangeStart(e.target.value.replace(/\D/g, "").slice(0, 6))} placeholder="Start e.g. 200000" className="h-12 font-mono" data-testid="admin-range-start" />
          <Input value={rangeCount} onChange={(e) => setRangeCount(e.target.value.replace(/\D/g, "").slice(0, 3))} placeholder="Count e.g. 50" className="h-12 font-mono" data-testid="admin-range-count" />
        </div>
        <DealerFields dealer={rangeDealer} setDealer={setRangeDealer} prefix="range" />
        <Button onClick={addRange} disabled={busy} className="mt-4 w-full h-12 rounded-xl bg-blue-600 hover:bg-blue-700" data-testid="admin-range-btn">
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

/* ---------- Edit dialog ---------- */

function EditDialog({ ring, authApi, onClose, onSaved }) {
  const [dealer, setDealer] = useState({});
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!ring) return;
    setDealer({
      dealer_name: ring.dealer_name || "",
      dealer_phone: ring.dealer_phone || "",
      dealer_email: ring.dealer_email || "",
      dealer_address: ring.dealer_address || "",
      notes: ring.notes || "",
    });
  }, [ring]);

  const save = async () => {
    if (!ring) return;
    setSaving(true);
    try {
      await authApi.patch(`/admin/rings/${ring.ring_id}`, dealer);
      toast.success("Saved");
      onSaved();
      onClose();
    } catch (e) {
      toast.error(e?.response?.data?.detail || "Save failed");
    } finally { setSaving(false); }
  };

  return (
    <Dialog open={!!ring} onOpenChange={(v) => { if (!v) onClose(); }}>
      <DialogContent className="max-w-lg rounded-2xl" data-testid="admin-edit-dialog">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Store className="h-5 w-5 text-blue-600" /> Edit dealer info
          </DialogTitle>
          <DialogDescription>
            <span className="font-mono font-semibold text-slate-900">{ring?.ring_id}</span>
            {" · "}Status <span className="font-semibold uppercase tracking-widest">{ring?.status || "NEW"}</span>
            {ring?.user_email && (
              <span> · Bound to <span className="text-slate-800 font-semibold">{ring.user_email}</span></span>
            )}
          </DialogDescription>
        </DialogHeader>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <Input value={dealer.dealer_name || ""} onChange={(e) => setDealer({ ...dealer, dealer_name: e.target.value })} placeholder="Dealer name" className="h-11" data-testid="edit-dealer-name" />
          <Input value={dealer.dealer_phone || ""} onChange={(e) => setDealer({ ...dealer, dealer_phone: e.target.value })} placeholder="Phone" className="h-11" data-testid="edit-dealer-phone" />
          <Input value={dealer.dealer_email || ""} onChange={(e) => setDealer({ ...dealer, dealer_email: e.target.value })} placeholder="Dealer email" className="h-11 sm:col-span-2" data-testid="edit-dealer-email" />
          <Textarea value={dealer.dealer_address || ""} onChange={(e) => setDealer({ ...dealer, dealer_address: e.target.value })} placeholder="Address" rows={2} className="sm:col-span-2" data-testid="edit-dealer-address" />
          <Textarea value={dealer.notes || ""} onChange={(e) => setDealer({ ...dealer, notes: e.target.value })} placeholder="Internal notes" rows={2} className="sm:col-span-2" data-testid="edit-dealer-notes" />
        </div>

        <DialogFooter>
          <Button variant="ghost" onClick={onClose}>Cancel</Button>
          <Button onClick={save} disabled={saving} className="rounded-xl bg-blue-600 hover:bg-blue-700 h-11 px-6 font-semibold" data-testid="edit-save-btn">
            {saving ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : null} Save changes
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
