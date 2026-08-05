import React, { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { Ambulance, Loader2, Plus, Search, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";

/** Admin sub-panel: district → ambulance number directory.
 *  Used by the panic/fall dispatcher to include a real ambulance phone
 *  in the SMS + IVR to shadow contacts. */
export default function AdminAmbulance({ authApi }) {
  const [items, setItems] = useState([]);
  const [total, setTotal] = useState(0);
  const [q, setQ] = useState("");
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({ district: "", state: "", phone: "", provider: "", notes: "" });

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const { data } = await authApi.get("/admin/ambulance", { params: { q } });
      setItems(data.items || []);
      setTotal(data.total || 0);
    } catch { toast.error("Failed to load"); }
    finally { setLoading(false); }
  }, [authApi, q]);

  useEffect(() => { load(); }, [load]);

  const save = async () => {
    if (!form.district.trim() || !form.phone.trim()) return toast.error("District and phone required");
    setSaving(true);
    try {
      await authApi.post("/admin/ambulance", form);
      toast.success("Saved");
      setForm({ district: "", state: "", phone: "", provider: "", notes: "" });
      load();
    } catch (e) {
      toast.error(e?.response?.data?.detail || "Save failed");
    } finally { setSaving(false); }
  };

  const del = async (item) => {
    if (!window.confirm(`Remove ambulance for ${item.district}?`)) return;
    try {
      await authApi.delete(`/admin/ambulance/${item.id}`);
      setItems((xs) => xs.filter((x) => x.id !== item.id));
    } catch { toast.error("Delete failed"); }
  };

  return (
    <div className="space-y-6">
      {/* Add / update form */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5" data-testid="admin-amb-form">
        <div className="flex items-center gap-2 mb-3">
          <Ambulance className="h-4 w-4 text-red-600" />
          <div className="text-xs uppercase tracking-widest font-bold text-red-700">Add / update ambulance</div>
        </div>
        <div className="grid sm:grid-cols-2 lg:grid-cols-5 gap-3">
          <div>
            <label className="text-xs font-semibold uppercase tracking-widest text-slate-500">District *</label>
            <Input value={form.district} onChange={(e) => setForm({ ...form, district: e.target.value })} placeholder="Bengaluru" className="h-11 mt-1" data-testid="admin-amb-district" />
          </div>
          <div>
            <label className="text-xs font-semibold uppercase tracking-widest text-slate-500">State</label>
            <Input value={form.state} onChange={(e) => setForm({ ...form, state: e.target.value })} placeholder="Karnataka" className="h-11 mt-1" data-testid="admin-amb-state" />
          </div>
          <div>
            <label className="text-xs font-semibold uppercase tracking-widest text-slate-500">Phone *</label>
            <Input value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} placeholder="108 / +91..." className="h-11 mt-1" data-testid="admin-amb-phone" />
          </div>
          <div>
            <label className="text-xs font-semibold uppercase tracking-widest text-slate-500">Provider</label>
            <Input value={form.provider} onChange={(e) => setForm({ ...form, provider: e.target.value })} placeholder="108 Karnataka" className="h-11 mt-1" data-testid="admin-amb-provider" />
          </div>
          <div className="lg:col-span-1">
            <label className="text-xs font-semibold uppercase tracking-widest text-slate-500">&nbsp;</label>
            <Button onClick={save} disabled={saving} className="mt-1 w-full h-11 rounded-xl bg-red-600 hover:bg-red-700 font-semibold" data-testid="admin-amb-save">
              {saving ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : <Plus className="h-4 w-4 mr-2" />}
              Save
            </Button>
          </div>
          <div className="sm:col-span-2 lg:col-span-5">
            <label className="text-xs font-semibold uppercase tracking-widest text-slate-500">Notes</label>
            <Textarea value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} placeholder="Any private routing notes for ops staff" className="mt-1 min-h-[70px]" data-testid="admin-amb-notes" />
          </div>
        </div>
        <div className="mt-2 text-xs text-slate-500">
          Districts are matched case-insensitively. Saving a duplicate district <b>overwrites</b> the existing row.
        </div>
      </div>

      {/* List */}
      <div className="rounded-2xl border border-slate-200 bg-white overflow-hidden">
        <div className="p-4 flex items-center gap-2 border-b border-slate-200">
          <div className="relative flex-1 max-w-md">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
            <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search district, state or provider…" className="h-11 pl-9" data-testid="admin-amb-search" />
          </div>
          <div className="text-sm text-slate-500">{items.length} of {total}</div>
        </div>
        <div className="max-h-[520px] overflow-auto">
          <table className="w-full text-sm">
            <thead className="bg-slate-50 text-xs uppercase tracking-widest text-slate-500 sticky top-0">
              <tr>
                <th className="text-left px-4 py-3">District</th>
                <th className="text-left px-4 py-3">State</th>
                <th className="text-left px-4 py-3">Phone</th>
                <th className="text-left px-4 py-3">Provider</th>
                <th className="text-right px-4 py-3">Actions</th>
              </tr>
            </thead>
            <tbody>
              {loading && (
                <tr><td colSpan={5} className="px-4 py-8 text-center text-slate-500"><Loader2 className="h-4 w-4 animate-spin inline mr-2" />Loading…</td></tr>
              )}
              {!loading && items.length === 0 && (
                <tr><td colSpan={5} className="px-4 py-8 text-center text-slate-500">No ambulance rows yet. Add one above.</td></tr>
              )}
              {items.map((it) => (
                <tr key={it.id} className="border-t border-slate-100 hover:bg-slate-50" data-testid={`admin-amb-row-${it.id}`}>
                  <td className="px-4 py-3 font-semibold text-slate-900">{it.district}</td>
                  <td className="px-4 py-3 text-slate-600">{it.state || "—"}</td>
                  <td className="px-4 py-3">
                    <Badge className="rounded-full bg-red-50 text-red-800 border-red-200 hover:bg-red-50 font-mono">{it.phone}</Badge>
                  </td>
                  <td className="px-4 py-3 text-slate-600">{it.provider || "—"}</td>
                  <td className="px-4 py-3 text-right">
                    <Button variant="ghost" size="icon" onClick={() => del(it)} className="h-8 w-8 text-slate-400 hover:text-red-600" data-testid={`admin-amb-del-${it.id}`}>
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
