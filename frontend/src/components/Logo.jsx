import React from "react";
import { LOGO_URL } from "@/assets";
import { cn } from "@/lib/utils";

export default function Logo({ size = 44, className = "", showText = true, textClassName = "" }) {
  return (
    <div className={cn("flex items-center gap-2", className)}>
      <div
        className="relative grid place-items-center overflow-hidden rounded-2xl bg-slate-900 shadow-sm ring-1 ring-slate-200"
        style={{ height: size, width: size }}
      >
        <img
          src={LOGO_URL}
          alt="RingLife logo"
          className="h-full w-full object-cover scale-125"
          draggable={false}
        />
      </div>
      {showText && (
        <div className="leading-tight">
          <div
            className={cn("font-extrabold tracking-tight text-slate-900", textClassName)}
            style={{ fontFamily: "Manrope" }}
          >
            RingLife
          </div>
          <div className="text-[10px] uppercase tracking-widest text-slate-500">
            Smart Ring Health
          </div>
        </div>
      )}
    </div>
  );
}
