import { useState } from "react";
import { useTheme } from "../ThemeContext";

const MONTHS = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];

function getIndiaSeason(monthIdx) {
  if (monthIdx === 11 || monthIdx <= 1) {
    return {
      key: "winter",
      label: "Winter trail",
      dayHills: ["#9AB8D3", "#6E93B5", "#436B8E"],
      nightHills: ["#223548", "#1A2938", "#121E2A"],
      celestial: "#E3EEF8",
    };
  }
  if (monthIdx >= 2 && monthIdx <= 4) {
    return {
      key: "summer",
      label: "Summer trail",
      dayHills: ["#E8C67A", "#D39E47", "#AE7429"],
      nightHills: ["#3D301E", "#2D2315", "#20180F"],
      celestial: "#E58B3A",
    };
  }
  if (monthIdx >= 5 && monthIdx <= 8) {
    return {
      key: "monsoon",
      label: "Monsoon trail",
      dayHills: ["#6E9B7D", "#457659", "#28513B"],
      nightHills: ["#1D3125", "#15251C", "#0F1B14"],
      celestial: "#CBD8D0",
    };
  }
  return {
    key: "autumn",
    label: "Autumn trail",
    dayHills: ["#DFAA6B", "#C07C3E", "#8F5426"],
    nightHills: ["#38271B", "#291D14", "#1D140E"],
    celestial: "#EFC183",
  };
}

export function SeasonalHeader({ title, subtitle, children }) {
  const { theme } = useTheme();
  const [monthIdx, setMonthIdx] = useState(() => new Date().getMonth());
  const season = getIndiaSeason(monthIdx);
  const isDark = theme === "dark";
  const hills = isDark ? season.nightHills : season.dayHills;

  function stepMonth(delta) {
    setMonthIdx((m) => (m + delta + 12) % 12);
  }

  return (
    <section
      aria-label="Seasonal trail header"
      className="trail-card relative overflow-hidden p-6 sm:p-8 mb-6"
    >
      {/* Large faint month watermark */}
      <div
        aria-hidden="true"
        className="pointer-events-none select-none absolute -top-2 right-6 font-serif-display font-bold tracking-tight"
        style={{
          fontSize: "clamp(3.2rem, 8vw, 6.2rem)",
          color: "var(--text)",
          opacity: isDark ? 0.05 : 0.06,
          lineHeight: 1,
        }}
      >
        {MONTHS[monthIdx]}
      </div>

      {/* Layered SVG seasonal hills + sun/moon + weather accents (no gradients) */}
      <svg
        aria-hidden="true"
        viewBox="0 0 900 180"
        preserveAspectRatio="none"
        className="pointer-events-none absolute inset-x-0 bottom-0 h-32 w-full opacity-85"
      >
        {/* Night stars or Day sun */}
        {isDark ? (
          <g>
            <circle cx="775" cy="36" r="15" fill="#EDE8D5" />
            <circle cx="781" cy="32" r="13" fill="var(--card)" />
            <circle cx="130" cy="28" r="2" fill="#E6E1CF" />
            <circle cx="245" cy="42" r="1.6" fill="#E6E1CF" />
            <circle cx="410" cy="22" r="2.1" fill="#E6E1CF" />
            <circle cx="560" cy="38" r="1.5" fill="#E6E1CF" />
            <circle cx="670" cy="24" r="2" fill="#E6E1CF" />
          </g>
        ) : (
          <circle cx="775" cy="42" r="22" fill={season.celestial} />
        )}

        {/* Back, mid, front layered hills */}
        <path
          d="M0,120 Q160,65 340,105 T690,88 T900,110 L900,180 L0,180 Z"
          fill={hills[0]}
          opacity="0.55"
        />
        <path
          d="M0,136 Q210,88 430,126 T800,108 L900,122 L900,180 L0,180 Z"
          fill={hills[1]}
          opacity="0.7"
        />
        <path
          d="M0,152 Q260,118 520,148 T900,136 L900,180 L0,180 Z"
          fill={hills[2]}
          opacity="0.88"
        />

        {/* Weather details per India season */}
        {season.key === "winter" && (
          <g fill="#FFFFFF" opacity={isDark ? 0.55 : 0.85}>
            <circle cx="95" cy="60" r="2.2" />
            <circle cx="195" cy="44" r="1.8" />
            <circle cx="310" cy="72" r="2.4" />
            <circle cx="465" cy="52" r="2" />
            <circle cx="610" cy="68" r="2.3" />
            <circle cx="725" cy="48" r="1.8" />
          </g>
        )}
        {season.key === "monsoon" && (
          <g stroke={isDark ? "#9FC7B2" : "#DCEBE2"} strokeWidth="1.8" strokeLinecap="round" opacity="0.7">
            <line x1="120" y1="30" x2="112" y2="54" />
            <line x1="230" y1="45" x2="222" y2="69" />
            <line x1="360" y1="25" x2="352" y2="49" />
            <line x1="490" y1="42" x2="482" y2="66" />
            <line x1="635" y1="28" x2="627" y2="52" />
            <line x1="740" y1="50" x2="732" y2="74" />
          </g>
        )}
        {season.key === "autumn" && (
          <g fill={isDark ? "#D98A4E" : "#B85C24"} opacity="0.8">
            <ellipse cx="145" cy="64" rx="5" ry="2.5" transform="rotate(-25 145 64)" />
            <ellipse cx="290" cy="48" rx="4.5" ry="2.2" transform="rotate(30 290 48)" />
            <ellipse cx="470" cy="72" rx="5" ry="2.5" transform="rotate(-18 470 72)" />
            <ellipse cx="640" cy="54" rx="4.5" ry="2.2" transform="rotate(42 640 54)" />
          </g>
        )}
      </svg>

      {/* Foreground Content */}
      <div className="relative z-10 flex flex-col gap-4 pb-10">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div
            className="inline-flex items-center gap-2 px-3.5 py-1.5 text-xs font-semibold trail-pill border"
            style={{
              backgroundColor: "var(--card)",
              borderColor: "var(--border)",
              color: "var(--text)",
            }}
          >
            <button
              type="button"
              onClick={() => stepMonth(-1)}
              aria-label="Preview previous month"
              className="px-1.5 hover:opacity-70 cursor-pointer"
            >
              ‹
            </button>
            <span>
              {MONTHS[monthIdx]} · {season.label}
            </span>
            <button
              type="button"
              onClick={() => stepMonth(1)}
              aria-label="Preview next month"
              className="px-1.5 hover:opacity-70 cursor-pointer"
            >
              ›
            </button>
          </div>
          {children}
        </div>

        <div>
          <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight">{title}</h1>
          {subtitle && (
            <p className="mt-1.5 text-sm max-w-2xl" style={{ color: "var(--muted)" }}>
              {subtitle}
            </p>
          )}
        </div>
      </div>
    </section>
  );
}
