import React from "react";
import { LOGO_URL } from "@/assets";
import { cn } from "@/lib/utils";

/*
 * Brand tagline is a permanent part of the identity — always render it
 * next to the logo unless the caller explicitly hides it.
 */
export const TAGLINE = "With you, Always";

export default function Logo({
  size = 44,
  className = "",
  showText = true,
  showTagline = true,
  textClassName = "",
  variant = "light", // 'light' | 'dark'
}) {
  const dark = variant === "dark";
  return (
    <div className={cn("flex items-center gap-2.5", className)}>
      <div
        className={cn(
          "relative grid place-items-center overflow-hidden rounded-2xl shadow-sm",
          dark ? "bg-slate-900 ring-1 ring-slate-800" : "bg-slate-900 ring-1 ring-slate-200"
        )}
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
            className={cn(
              "font-extrabold tracking-tight",
              dark ? "text-white" : "text-slate-900",
              textClassName
            )}
            style={{ fontFamily: "Manrope" }}
          >
            RingLife
          </div>
          {showTagline && (
            <div
              className={cn(
                "text-[10px] uppercase tracking-[0.18em] font-semibold",
                dark ? "text-blue-300" : "text-blue-700"
              )}
              style={{ fontFamily: "Manrope" }}
            >
              {TAGLINE}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
