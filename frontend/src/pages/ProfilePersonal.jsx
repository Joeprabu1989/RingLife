import React, { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { toast } from "sonner";
import { ArrowRight, Loader2, MapPin } from "lucide-react";
import Header from "@/components/Header";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { api } from "@/api";

export default function ProfilePersonal() {
  const navigate = useNavigate();
  const [form, setForm] = useState({
    full_name: "", age: "", gender: "", dob: "", address: "",
    pincode: "", city: "", state: "", country: "India", lat: null, lng: null
  });
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    api.get("/profile/personal").then(({ data }) => {
      if (data && Object.keys(data).length) setForm((f) => ({ ...f, ...data, age: data.age ?? "" }));
    }).catch(() => {});
  }, []);

  const set = (k, v) => setForm((f) => ({ ...f, [k]: v }));

  const detectLocation = () => {
    if (!navigator.geolocation) return toast.error("Geolocation unavailable");
    navigator.geolocation.getCurrentPosition(
      (p) => {
        set("lat", p.coords.latitude);
        set("lng", p.coords.longitude);
        toast.success(`Location captured (${p.coords.latitude.toFixed(3)}, ${p.coords.longitude.toFixed(3)})`);
      },
      () => toast.error("Location permission denied")
    );
  };

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      const payload = { ...form, age: Number(form.age) };
      await api.post("/profile/personal", payload);
      toast.success("Personal details saved");
      navigate("/profile-medical");
    } catch (e) {
      toast.error(e?.response?.data?.detail || "Save failed");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50">
      <Header />
      <div className="mx-auto max-w-3xl px-4 sm:px-6 lg:px-8 py-10 md:py-16">
        <div className="text-xs uppercase tracking-widest font-semibold text-emerald-700">Profile setup</div>
        <h1 className="mt-2 text-4xl md:text-5xl font-extrabold text-slate-900 tracking-tight" style={{ fontFamily: "Manrope" }}>
          Personal details
        </h1>

        <form onSubmit={submit} className="mt-8 rounded-2xl border border-slate-200 bg-white p-6 md:p-8 space-y-5">
          <div>
            <label className="text-xs font-semibold uppercase tracking-widest text-slate-500">Full name</label>
            <Input data-testid="profile-fullname" value={form.full_name} onChange={(e) => set("full_name", e.target.value)} className="h-12 mt-1" required />
          </div>

          <div className="grid sm:grid-cols-3 gap-4">
            <div>
              <label className="text-xs font-semibold uppercase tracking-widest text-slate-500">Age</label>
              <Input data-testid="profile-age" type="number" value={form.age} onChange={(e) => set("age", e.target.value)} className="h-12 mt-1" required />
            </div>
            <div>
              <label className="text-xs font-semibold uppercase tracking-widest text-slate-500">Gender</label>
              <Select value={form.gender} onValueChange={(v) => set("gender", v)}>
                <SelectTrigger className="h-12 mt-1" data-testid="profile-gender-trigger"><SelectValue placeholder="Select" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="female">Female</SelectItem>
                  <SelectItem value="male">Male</SelectItem>
                  <SelectItem value="other">Other</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div>
              <label className="text-xs font-semibold uppercase tracking-widest text-slate-500">Date of birth</label>
              <Input data-testid="profile-dob" type="date" value={form.dob || ""} onChange={(e) => set("dob", e.target.value)} className="h-12 mt-1" />
            </div>
          </div>

          <div>
            <label className="text-xs font-semibold uppercase tracking-widest text-slate-500">Address</label>
            <Textarea data-testid="profile-address" value={form.address || ""} onChange={(e) => set("address", e.target.value)} className="mt-1" rows={3} />
          </div>

          <div className="grid sm:grid-cols-3 gap-4">
            <div>
              <label className="text-xs font-semibold uppercase tracking-widest text-slate-500">Pincode</label>
              <Input data-testid="profile-pincode" value={form.pincode || ""} onChange={(e) => set("pincode", e.target.value)} className="h-12 mt-1" />
            </div>
            <div>
              <label className="text-xs font-semibold uppercase tracking-widest text-slate-500">City</label>
              <Input data-testid="profile-city" value={form.city || ""} onChange={(e) => set("city", e.target.value)} className="h-12 mt-1" />
            </div>
            <div>
              <label className="text-xs font-semibold uppercase tracking-widest text-slate-500">State</label>
              <Input data-testid="profile-state" value={form.state || ""} onChange={(e) => set("state", e.target.value)} className="h-12 mt-1" />
            </div>
          </div>

          <div>
            <Button
              type="button"
              variant="outline"
              onClick={detectLocation}
              className="h-12 rounded-xl border-slate-300 hover:bg-slate-50"
              data-testid="profile-detect-location"
            >
              <MapPin className="h-4 w-4 mr-2 text-blue-600" /> Auto-detect location
            </Button>
            {form.lat && form.lng && (
              <span className="ml-3 text-sm text-slate-600">
                {form.lat.toFixed(3)}, {form.lng.toFixed(3)}
              </span>
            )}
          </div>

          <Button type="submit" disabled={busy} className="w-full h-14 rounded-xl bg-blue-600 hover:bg-blue-700 text-base font-semibold" data-testid="profile-personal-submit">
            {busy ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : null}
            Continue to medical <ArrowRight className="ml-2 h-4 w-4" />
          </Button>
        </form>
      </div>
    </div>
  );
}
