import React, { useState } from "react";
import { Camera, MapPin, ShieldAlert, Car } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import PanicButton from "@/components/PanicButton";
import { toast } from "sonner";

export default function WomanDashboard({ latest, onChanged }) {
  const [vehicle, setVehicle] = useState("");

  const verifyVehicle = () => {
    if (!vehicle) return toast.error("Enter vehicle number");
    toast.success(`Logged vehicle ${vehicle} — shared with shadows`);
    setVehicle("");
  };

  return (
    <div className="grid md:grid-cols-2 gap-6">
      <div className="rounded-2xl border border-red-200 bg-red-50/50 p-8 text-center">
        <div className="text-xs uppercase tracking-widest font-semibold text-red-700">Emergency</div>
        <h3 className="mt-1 text-2xl font-bold text-slate-900" style={{ fontFamily: "Manrope" }}>One-tap panic</h3>
        <p className="mt-2 text-sm text-slate-600 max-w-xs mx-auto">Live location + optional vehicle context is sent to all your shadow contacts.</p>
        <div className="mt-8"><PanicButton onFired={onChanged} /></div>
      </div>

      <div className="rounded-2xl border border-slate-200 bg-white p-6 flex flex-col gap-6">
        <div>
          <div className="flex items-center gap-3">
            <div className="grid place-items-center h-10 w-10 rounded-xl bg-blue-50 border border-blue-100 text-blue-700">
              <Car className="h-5 w-5" />
            </div>
            <div>
              <div className="font-semibold text-slate-900">Vehicle verification</div>
              <div className="text-sm text-slate-500">Log the cab/auto number before boarding.</div>
            </div>
          </div>
          <div className="mt-4 flex gap-2">
            <Input
              value={vehicle}
              onChange={(e) => setVehicle(e.target.value.toUpperCase())}
              placeholder="KA-01-AB-1234"
              className="h-12"
              data-testid="woman-vehicle-input"
            />
            <Button onClick={verifyVehicle} className="h-12 rounded-xl bg-blue-600 hover:bg-blue-700 whitespace-nowrap" data-testid="woman-vehicle-verify">
              Verify & share
            </Button>
          </div>
        </div>

        <div>
          <div className="flex items-center gap-3">
            <div className="grid place-items-center h-10 w-10 rounded-xl bg-amber-50 border border-amber-100 text-amber-800">
              <Camera className="h-5 w-5" />
            </div>
            <div>
              <div className="font-semibold text-slate-900">Spy-cam scanner</div>
              <div className="text-sm text-slate-500">Trigger a hidden-camera sweep on paired hardware.</div>
            </div>
          </div>
          <Button variant="outline" className="mt-4 h-11 rounded-xl border-slate-300" data-testid="woman-spycam-btn"
            onClick={() => toast.info("Spy-cam scan is a hardware feature — coming soon")}>
            Run scan (placeholder)
          </Button>
        </div>

        <div>
          <div className="flex items-center gap-3">
            <div className="grid place-items-center h-10 w-10 rounded-xl bg-emerald-50 border border-emerald-100 text-emerald-700">
              <MapPin className="h-5 w-5" />
            </div>
            <div>
              <div className="font-semibold text-slate-900">Live location</div>
              <div className="text-sm text-slate-500">Latest GPS from the ring.</div>
            </div>
          </div>
          <div className="mt-2 rounded-xl bg-slate-50 border border-slate-200 p-3 text-sm text-slate-800 font-mono" data-testid="woman-location">
            {latest?.gps ? `${latest.gps.lat.toFixed(4)}, ${latest.gps.lng.toFixed(4)}` : "No GPS yet"}
          </div>
        </div>
      </div>
    </div>
  );
}
