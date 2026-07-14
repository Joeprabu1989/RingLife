import React from "react";
import { ExternalLink, MapPin } from "lucide-react";

const KEY = process.env.REACT_APP_GOOGLE_MAPS_KEY;

/** Inline Google Maps embed (place / directions).
 *  Falls back to a simple OpenStreetMap iframe if the key is missing. */
export default function GoogleMap({ lat, lng, zoom = 16, height = 260, label, testId = "google-map" }) {
  if (lat == null || lng == null) return null;

  const src = KEY
    ? `https://www.google.com/maps/embed/v1/place?key=${KEY}&q=${lat},${lng}&zoom=${zoom}`
    : `https://www.openstreetmap.org/export/embed.html?bbox=${lng - 0.005}%2C${lat - 0.005}%2C${lng + 0.005}%2C${lat + 0.005}&layer=mapnik&marker=${lat}%2C${lng}`;

  return (
    <div className="rounded-xl overflow-hidden border border-slate-200 bg-slate-50" data-testid={testId}>
      <iframe
        title={label || "map"}
        src={src}
        width="100%"
        height={height}
        style={{ border: 0, display: "block" }}
        loading="lazy"
        referrerPolicy="no-referrer-when-downgrade"
        allowFullScreen
      />
      <div className="flex items-center justify-between px-3 py-2 text-xs text-slate-600 border-t border-slate-200 bg-white">
        <span className="inline-flex items-center gap-1.5 font-mono">
          <MapPin className="h-3.5 w-3.5 text-blue-600" /> {lat.toFixed(5)}, {lng.toFixed(5)}
        </span>
        <a
          href={`https://www.google.com/maps/search/?api=1&query=${lat},${lng}`}
          target="_blank" rel="noopener noreferrer"
          className="inline-flex items-center gap-1 font-semibold text-blue-700 hover:text-blue-900"
          data-testid={`${testId}-open`}
        >
          Open <ExternalLink className="h-3 w-3" />
        </a>
      </div>
    </div>
  );
}

/** Directions embed between two points. */
export function GoogleDirectionsMap({ from, to, height = 260, testId = "google-directions" }) {
  if (!from?.lat || !to?.lat) return null;
  const src = KEY
    ? `https://www.google.com/maps/embed/v1/directions?key=${KEY}&origin=${from.lat},${from.lng}&destination=${to.lat},${to.lng}&mode=driving`
    : `https://www.openstreetmap.org/export/embed.html?bbox=${Math.min(from.lng, to.lng) - 0.01}%2C${Math.min(from.lat, to.lat) - 0.01}%2C${Math.max(from.lng, to.lng) + 0.01}%2C${Math.max(from.lat, to.lat) + 0.01}&layer=mapnik`;
  return (
    <iframe
      title="directions"
      src={src}
      width="100%"
      height={height}
      style={{ border: 0, borderRadius: 12 }}
      loading="lazy"
      referrerPolicy="no-referrer-when-downgrade"
      allowFullScreen
      data-testid={testId}
    />
  );
}
