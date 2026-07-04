import React from "react";
import { cn } from "@/lib/utils";

const STATUS = {
  normal:   { bg: "bg-emerald-50",  text: "text-emerald-800", ring: "border-emerald-200", pill: "bg-emerald-100 text-emerald-800" },
  warning:  { bg: "bg-amber-50",    text: "text-amber-900",   ring: "border-amber-200",   pill: "bg-amber-100 text-amber-900" },
  critical: { bg: "bg-red-50",      text: "text-red-800",     ring: "border-red-200",     pill: "bg-red-100 text-red-800" },
  unknown:  { bg: "bg-slate-50",    text: "text-slate-700",   ring: "border-slate-200",   pill: "bg-slate-100 text-slate-700" },
};

export default function VitalCard({
  label,
  value,
  unit,
  status = "unknown",
  Icon,
  range,
  testId,
}) {
  const s = STATUS[status] || STATUS.unknown;
  return (
    <div
      data-testid={testId}
      className={cn(
        "relative rounded-2xl border p-6 md:p-7 transition-all overflow-hidden",
        s.bg,
        s.ring,
        "hover:-translate-y-0.5 hover:shadow-md"
      )}
    >
      <div className="flex items-start justify-between">
        <div>
          <div className="text-xs uppercase tracking-widest font-semibold text-slate-500">{label}</div>
          <div className={cn("mt-2 flex items-baseline gap-1", s.text)} style={{ fontFamily: "Manrope" }}>
            <span className="text-4xl md:text-5xl font-bold tracking-tighter">
              {value ?? "—"}
            </span>
            {unit && <span className="text-base font-medium opacity-80">{unit}</span>}
          </div>
          {range && (
            <div className="mt-2 text-xs text-slate-500">
              Normal: <span className="font-medium text-slate-700">{range}</span>
            </div>
          )}
        </div>
        {Icon && (
          <div className={cn("p-2 rounded-xl", s.pill)}>
            <Icon className="h-5 w-5" />
          </div>
        )}
      </div>

      <div
        className={cn(
          "mt-4 inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold uppercase tracking-widest",
          s.pill,
          s.ring
        )}
      >
        <span className={cn(
          "h-1.5 w-1.5 rounded-full",
          status === "normal" && "bg-emerald-500",
          status === "warning" && "bg-amber-500",
          status === "critical" && "bg-red-500 animate-pulse",
          status === "unknown" && "bg-slate-400"
        )} />
        {status}
      </div>
    </div>
  );
}
