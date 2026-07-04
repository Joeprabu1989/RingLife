import React, { useEffect, useState } from "react";
import { toast } from "sonner";
import { Loader2, ShieldAlert } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogDescription } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { api } from "@/api";

export default function PanicButton({ onFired }) {
  const [open, setOpen] = useState(false);
  const [vehicle, setVehicle] = useState("");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [coords, setCoords] = useState(null);

  useEffect(() => {
    if (open && navigator.geolocation) {
      navigator.geolocation.getCurrentPosition(
        (p) => setCoords({ lat: p.coords.latitude, lng: p.coords.longitude }),
        () => setCoords(null),
        { timeout: 3000 }
      );
    }
  }, [open]);

  const fire = async () => {
    setBusy(true);
    try {
      const { data } = await api.post("/panic", {
        vehicle_number: vehicle || undefined,
        note: note || undefined,
        lat: coords?.lat,
        lng: coords?.lng,
      });
      toast.success(`Panic sent — ${data.shadows_notified} contact(s) notified`);
      setOpen(false);
      setVehicle(""); setNote("");
      onFired?.(data);
    } catch (e) {
      toast.error(e?.response?.data?.detail || "Panic failed");
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <button
        type="button"
        data-testid="panic-button"
        onClick={() => setOpen(true)}
        className="mx-auto flex h-28 w-28 items-center justify-center rounded-full bg-red-500 text-white font-bold text-xl shadow-[0_0_28px_rgba(239,68,68,0.45)] transition-all hover:bg-red-600 active:scale-95 animate-pulse-slow"
      >
        SOS
      </button>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="rounded-2xl">
          <DialogHeader>
            <div className="flex items-center gap-2">
              <ShieldAlert className="h-6 w-6 text-red-500" />
              <DialogTitle>Send panic alert</DialogTitle>
            </div>
            <DialogDescription>
              This will notify all your shadow contacts with your live location.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-3 py-2">
            <div>
              <label className="text-xs font-semibold uppercase tracking-widest text-slate-500">
                Vehicle number (optional)
              </label>
              <Input
                data-testid="panic-vehicle-input"
                value={vehicle}
                onChange={(e) => setVehicle(e.target.value.toUpperCase())}
                placeholder="e.g. KA-01-AB-1234"
                className="h-12 mt-1"
              />
            </div>
            <div>
              <label className="text-xs font-semibold uppercase tracking-widest text-slate-500">
                Note (optional)
              </label>
              <Input
                data-testid="panic-note-input"
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="Anything responders should know?"
                className="h-12 mt-1"
              />
            </div>
            {coords && (
              <div className="text-xs text-slate-500">
                Location: {coords.lat.toFixed(4)}, {coords.lng.toFixed(4)}
              </div>
            )}
          </div>

          <DialogFooter>
            <Button variant="ghost" onClick={() => setOpen(false)} data-testid="panic-cancel-btn">
              Cancel
            </Button>
            <Button
              onClick={fire}
              disabled={busy}
              className="bg-red-600 hover:bg-red-700 h-12 px-6 font-semibold"
              data-testid="panic-confirm-btn"
            >
              {busy ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : null}
              Send SOS
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
