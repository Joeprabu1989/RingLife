import React, { useEffect, useState } from "react";
import { Download, X, Smartphone } from "lucide-react";
import { Button } from "@/components/ui/button";

/*
 * A11y-friendly PWA install prompt.
 * - On Android / Desktop Chrome: captures `beforeinstallprompt`, shows a
 *   floating banner + a manual "Install" button.
 * - On iOS Safari: shows a note explaining "Share → Add to Home Screen".
 */
export default function InstallPrompt() {
  const [deferred, setDeferred] = useState(null);
  const [visible, setVisible] = useState(false);
  const [isIos, setIsIos] = useState(false);
  const [installed, setInstalled] = useState(false);

  useEffect(() => {
    const dismissed = localStorage.getItem("ringlife_install_dismissed") === "1";
    const isStandalone =
      window.matchMedia?.("(display-mode: standalone)").matches ||
      window.navigator.standalone === true;
    if (isStandalone) return;

    const ua = window.navigator.userAgent || "";
    const iOS = /iphone|ipad|ipod/i.test(ua) && !window.MSStream;
    setIsIos(iOS);

    const handler = (e) => {
      e.preventDefault();
      setDeferred(e);
      if (!dismissed) setVisible(true);
    };
    window.addEventListener("beforeinstallprompt", handler);

    const onInstalled = () => {
      setInstalled(true);
      setVisible(false);
    };
    window.addEventListener("appinstalled", onInstalled);

    // iOS never fires beforeinstallprompt — surface a manual hint instead
    if (iOS && !dismissed) {
      const t = setTimeout(() => setVisible(true), 4000);
      return () => {
        window.removeEventListener("beforeinstallprompt", handler);
        window.removeEventListener("appinstalled", onInstalled);
        clearTimeout(t);
      };
    }

    return () => {
      window.removeEventListener("beforeinstallprompt", handler);
      window.removeEventListener("appinstalled", onInstalled);
    };
  }, []);

  const install = async () => {
    if (!deferred) return;
    deferred.prompt();
    const { outcome } = await deferred.userChoice;
    if (outcome === "accepted") {
      setInstalled(true);
      setVisible(false);
    }
    setDeferred(null);
  };

  const dismiss = () => {
    localStorage.setItem("ringlife_install_dismissed", "1");
    setVisible(false);
  };

  if (installed || !visible) return null;

  return (
    <div
      className="fixed left-1/2 -translate-x-1/2 bottom-4 z-40 w-[92%] max-w-md rounded-2xl border border-slate-200 bg-white shadow-xl p-4 flex items-start gap-3"
      role="dialog"
      aria-live="polite"
      data-testid="pwa-install-banner"
    >
      <div className="grid place-items-center h-11 w-11 rounded-xl bg-blue-50 border border-blue-100 text-blue-700 shrink-0">
        <Smartphone className="h-5 w-5" />
      </div>
      <div className="flex-1 min-w-0">
        <div className="font-semibold text-slate-900 text-sm">Install RingLife on this device</div>
        {isIos ? (
          <div className="mt-0.5 text-xs text-slate-600 leading-relaxed">
            Tap the <span className="font-semibold">Share</span> icon in Safari, then choose{" "}
            <span className="font-semibold">Add to Home Screen</span>.
          </div>
        ) : (
          <div className="mt-0.5 text-xs text-slate-600 leading-relaxed">
            Get a full-screen, always-on RingLife app — with emergency alerts and offline support.
          </div>
        )}
        {!isIos && (
          <div className="mt-3 flex gap-2">
            <Button
              size="sm"
              className="h-9 rounded-xl bg-blue-600 hover:bg-blue-700 text-xs font-semibold"
              onClick={install}
              data-testid="pwa-install-btn"
            >
              <Download className="h-3.5 w-3.5 mr-1.5" /> Install app
            </Button>
            <Button size="sm" variant="ghost" className="h-9 rounded-xl text-xs" onClick={dismiss} data-testid="pwa-install-later">
              Not now
            </Button>
          </div>
        )}
      </div>
      <button
        onClick={dismiss}
        className="p-1 text-slate-400 hover:text-slate-700"
        aria-label="Dismiss"
        data-testid="pwa-install-close"
      >
        <X className="h-4 w-4" />
      </button>
    </div>
  );
}
