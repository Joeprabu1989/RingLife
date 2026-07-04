import React from "react";

/* Simple flat / clipart SVG illustrations. No photos. */

export const HeroIllustration = ({ className = "" }) => (
  <svg viewBox="0 0 400 300" className={className} xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
    <defs>
      <linearGradient id="bg" x1="0" x2="1" y1="0" y2="1">
        <stop offset="0" stopColor="#DBEAFE" />
        <stop offset="1" stopColor="#D1FAE5" />
      </linearGradient>
    </defs>
    <rect width="400" height="300" rx="24" fill="url(#bg)" />
    {/* ECG line */}
    <path
      d="M20 170 L90 170 L110 130 L125 210 L145 100 L170 170 L400 170"
      fill="none"
      stroke="#EF4444"
      strokeWidth="3.5"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
    {/* Ring */}
    <g transform="translate(240 90)">
      <ellipse cx="60" cy="60" rx="52" ry="52" fill="none" stroke="#1E3A8A" strokeWidth="12" />
      <ellipse cx="60" cy="60" rx="52" ry="52" fill="none" stroke="#10B981" strokeWidth="3" strokeDasharray="4 6" />
      <circle cx="60" cy="10" r="6" fill="#10B981" />
    </g>
    {/* Heart pulse */}
    <g transform="translate(60 60)">
      <path
        d="M18 6 C14 -2 2 0 2 12 C2 22 18 34 22 36 C26 34 42 22 42 12 C42 0 30 -2 26 6 Z"
        fill="#EF4444"
      />
    </g>
    {/* Small dots */}
    <circle cx="80" cy="240" r="4" fill="#2563EB" />
    <circle cx="120" cy="260" r="3" fill="#10B981" />
    <circle cx="180" cy="230" r="5" fill="#F59E0B" />
  </svg>
);

const wrap = (children, tint = "#DBEAFE") => (
  <svg viewBox="0 0 200 160" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
    <defs>
      <linearGradient id="g1" x1="0" x2="1" y1="0" y2="1">
        <stop offset="0" stopColor={tint} />
        <stop offset="1" stopColor="#F8FAFC" />
      </linearGradient>
    </defs>
    <rect width="200" height="160" rx="20" fill="url(#g1)" />
    {children}
  </svg>
);

export const ChildClipart = ({ className = "" }) => (
  <div className={className}>
    {wrap(
      <>
        {/* Head */}
        <circle cx="100" cy="55" r="20" fill="#F5DEB3" stroke="#8B5A2B" strokeWidth="2" />
        {/* Hair */}
        <path d="M80 46 Q100 20 120 46 Q120 34 100 30 Q80 34 80 46 Z" fill="#6B3F1D" />
        {/* Eyes */}
        <circle cx="93" cy="55" r="1.7" fill="#0F172A" />
        <circle cx="107" cy="55" r="1.7" fill="#0F172A" />
        {/* Smile */}
        <path d="M93 63 Q100 68 107 63" stroke="#0F172A" strokeWidth="1.5" fill="none" strokeLinecap="round" />
        {/* Body */}
        <path d="M78 84 Q100 76 122 84 L118 130 L82 130 Z" fill="#2563EB" />
        {/* Arms */}
        <path d="M78 88 L60 110" stroke="#F5DEB3" strokeWidth="8" strokeLinecap="round" />
        <path d="M122 88 L140 110" stroke="#F5DEB3" strokeWidth="8" strokeLinecap="round" />
        {/* Balloon */}
        <line x1="60" y1="110" x2="55" y2="60" stroke="#0F172A" strokeWidth="1" />
        <circle cx="55" cy="52" r="10" fill="#EF4444" />
        {/* Ground */}
        <path d="M40 140 Q100 130 160 140" stroke="#10B981" strokeWidth="4" fill="none" strokeLinecap="round" />
      </>,
      "#DBEAFE"
    )}
  </div>
);

export const WomanClipart = ({ className = "" }) => (
  <div className={className}>
    {wrap(
      <>
        {/* Hair back */}
        <path d="M75 55 Q75 30 100 30 Q125 30 125 55 L128 90 Q100 82 72 90 Z" fill="#3D2B1F" />
        {/* Face */}
        <circle cx="100" cy="58" r="18" fill="#F5DEB3" />
        {/* Hair front */}
        <path d="M82 50 Q100 30 118 50 Q118 42 100 40 Q82 42 82 50 Z" fill="#3D2B1F" />
        {/* Eyes */}
        <circle cx="94" cy="58" r="1.7" fill="#0F172A" />
        <circle cx="106" cy="58" r="1.7" fill="#0F172A" />
        <path d="M94 65 Q100 69 106 65" stroke="#0F172A" strokeWidth="1.5" fill="none" strokeLinecap="round" />
        {/* Body / dress */}
        <path d="M78 82 Q100 76 122 82 L130 130 L70 130 Z" fill="#EC4899" />
        {/* Arm holding phone up */}
        <path d="M120 88 L145 70" stroke="#F5DEB3" strokeWidth="7" strokeLinecap="round" />
        {/* Phone */}
        <rect x="140" y="52" width="14" height="22" rx="3" fill="#0F172A" />
        <rect x="142" y="55" width="10" height="14" fill="#93C5FD" />
        {/* SOS aura */}
        <circle cx="147" cy="63" r="18" fill="none" stroke="#EF4444" strokeWidth="1.5" strokeDasharray="3 3" />
      </>,
      "#FCE7F3"
    )}
  </div>
);

export const AgedClipart = ({ className = "" }) => (
  <div className={className}>
    {wrap(
      <>
        {/* Head */}
        <circle cx="100" cy="58" r="18" fill="#F5DEB3" />
        {/* Hair (grey) */}
        <path d="M82 50 Q100 30 118 50 Q118 42 100 40 Q82 42 82 50 Z" fill="#94A3B8" />
        {/* Glasses */}
        <circle cx="93" cy="58" r="4" fill="none" stroke="#0F172A" strokeWidth="1.5" />
        <circle cx="107" cy="58" r="4" fill="none" stroke="#0F172A" strokeWidth="1.5" />
        <line x1="97" y1="58" x2="103" y2="58" stroke="#0F172A" strokeWidth="1.5" />
        {/* Smile */}
        <path d="M94 68 Q100 72 106 68" stroke="#0F172A" strokeWidth="1.5" fill="none" strokeLinecap="round" />
        {/* Body */}
        <path d="M76 84 Q100 76 124 84 L128 130 L72 130 Z" fill="#10B981" />
        {/* Cane */}
        <line x1="132" y1="90" x2="140" y2="140" stroke="#8B5A2B" strokeWidth="3" strokeLinecap="round" />
        <path d="M132 90 Q140 86 144 92" stroke="#8B5A2B" strokeWidth="3" strokeLinecap="round" fill="none" />
        {/* Heart */}
        <path
          d="M100 96 c-3-4-10-3-10 3 c0 5 8 11 10 12 c2-1 10-7 10-12 c0-6-7-7-10-3 z"
          fill="#EF4444"
        />
      </>,
      "#D1FAE5"
    )}
  </div>
);

export const RingClipart = ({ className = "" }) => (
  <svg viewBox="0 0 400 300" className={className} xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
    <defs>
      <linearGradient id="ringbg" x1="0" x2="1" y1="0" y2="1">
        <stop offset="0" stopColor="#E0E7FF" />
        <stop offset="1" stopColor="#F0FDF4" />
      </linearGradient>
      <linearGradient id="ringmetal" x1="0" x2="0" y1="0" y2="1">
        <stop offset="0" stopColor="#1E3A8A" />
        <stop offset="1" stopColor="#0EA5A5" />
      </linearGradient>
    </defs>
    <rect width="400" height="300" rx="24" fill="url(#ringbg)" />
    {/* Ring: two concentric */}
    <g transform="translate(200 150)">
      <ellipse cx="0" cy="30" rx="120" ry="30" fill="#94A3B8" opacity="0.35" />
      <ellipse cx="0" cy="0" rx="100" ry="70" fill="none" stroke="url(#ringmetal)" strokeWidth="34" />
      <ellipse cx="0" cy="0" rx="100" ry="70" fill="none" stroke="#0EA5A5" strokeWidth="4" opacity="0.6" />
      <circle cx="0" cy="-70" r="7" fill="#10B981" />
    </g>
    {/* ECG accent */}
    <path
      d="M40 250 L120 250 L140 210 L155 290 L175 180 L200 250 L360 250"
      fill="none"
      stroke="#EF4444"
      strokeWidth="3"
      strokeLinecap="round"
    />
  </svg>
);
