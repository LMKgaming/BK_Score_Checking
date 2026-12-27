import React from "react";
import { motion } from "motion/react";
import { EASE_OUT } from "./MotionPrimitives.jsx";

function polarToCartesian(cx, cy, r, angleDeg) {
  const rad = ((angleDeg - 90) * Math.PI) / 180;
  return { x: cx + r * Math.cos(rad), y: cy + r * Math.sin(rad) };
}

function describeArc(cx, cy, r, startAngle, endAngle) {
  const start = polarToCartesian(cx, cy, r, endAngle);
  const end = polarToCartesian(cx, cy, r, startAngle);
  const largeArc = endAngle - startAngle <= 180 ? "0" : "1";
  return `M ${start.x} ${start.y} A ${r} ${r} 0 ${largeArc} 0 ${end.x} ${end.y}`;
}

export function GpaArcGauge({ value = 0, max = 4 }) {
  const clamped = Math.max(0, Math.min(max, Number(value) || 0));
  const ratio = max > 0 ? clamped / max : 0;
  const start = -125;
  const sweep = 250;
  const end = start + sweep;
  const activeEnd = start + sweep * ratio;
  const cx = 64;
  const cy = 62;
  const r = 46;

  const ticks = [
    { v: 2.5, label: "2.5" },
    { v: 3.2, label: "3.2" },
    { v: 3.6, label: "3.6" },
  ];

  return (
    <div className="arc-gauge" aria-hidden="true">
      <svg viewBox="0 0 128 106" width="128" height="106">
        <defs>
          <linearGradient id="bkArcGrad" x1="0%" y1="100%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="#93c5fd" />
            <stop offset="55%" stopColor="#ffffff" />
            <stop offset="100%" stopColor="#fde68a" />
          </linearGradient>
          <filter id="bkArcGlow" x="-25%" y="-25%" width="150%" height="150%">
            <feGaussianBlur stdDeviation="2.4" result="blur" />
            <feMerge>
              <feMergeNode in="blur" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
        </defs>
        <path
          d={describeArc(cx, cy, r, start, end)}
          fill="none"
          stroke="rgba(255,255,255,0.18)"
          strokeWidth="9"
          strokeLinecap="round"
        />
        {ratio > 0.005 && (
          <motion.path
            d={describeArc(cx, cy, r, start, activeEnd)}
            fill="none"
            stroke="url(#bkArcGrad)"
            strokeWidth="9"
            strokeLinecap="round"
            filter="url(#bkArcGlow)"
            initial={{ pathLength: 0 }}
            animate={{ pathLength: 1 }}
            transition={{ duration: 0.8, ease: EASE_OUT }}
          />
        )}
        {ticks.map((t) => {
          const ang = start + sweep * (t.v / max);
          const inner = polarToCartesian(cx, cy, r - 6, ang);
          const outer = polarToCartesian(cx, cy, r + 6, ang);
          return (
            <line
              key={t.v}
              x1={inner.x}
              y1={inner.y}
              x2={outer.x}
              y2={outer.y}
              stroke="rgba(255,255,255,0.55)"
              strokeWidth="1.4"
            />
          );
        })}
        <text
          x={cx}
          y={cy + 3}
          textAnchor="middle"
          fill="#ffffff"
          fontSize="16"
          fontWeight="700"
          className="mono"
        >
          {Math.round(ratio * 100)}%
        </text>
        <text
          x={cx}
          y={cy + 20}
          textAnchor="middle"
          fill="rgba(255,255,255,0.74)"
          fontSize="9.5"
          fontWeight="500"
        >
          trên 4.00
        </text>
      </svg>
    </div>
  );
}

export function CreditRing({ earned = 0, required = 0 }) {
  const pct = required > 0 ? Math.min(100, Math.round((earned / required) * 100)) : 0;
  const r = 27;
  const c = 2 * Math.PI * r;
  const offset = c * (1 - pct / 100);

  return (
    <div
      className="credit-ring"
      role="progressbar"
      aria-label="Tiến độ tín chỉ"
      aria-valuenow={pct}
      aria-valuemin={0}
      aria-valuemax={100}
    >
      <svg viewBox="0 0 68 68" width="68" height="68" aria-hidden="true">
        <circle
          cx="34"
          cy="34"
          r={r}
          fill="none"
          stroke="var(--surface-alt)"
          strokeWidth="6.5"
        />
        <motion.circle
          cx="34"
          cy="34"
          r={r}
          fill="none"
          stroke="var(--accent)"
          strokeWidth="6.5"
          strokeLinecap="round"
          strokeDasharray={c}
          initial={{ strokeDashoffset: c }}
          animate={{ strokeDashoffset: offset }}
          transition={{ duration: 0.75, ease: EASE_OUT }}
          transform="rotate(-90 34 34)"
        />
        <text
          x="34"
          y="38.5"
          textAnchor="middle"
          fill="var(--text)"
          fontSize="13.5"
          fontWeight="700"
          className="mono"
        >
          {pct}%
        </text>
      </svg>
    </div>
  );
}

function getGradeClass(letter) {
  const raw = String(letter || "").trim().toUpperCase();
  if (raw === "A+" || raw === "A") return "grade-a";
  if (raw === "B+" || raw === "B") return "grade-b";
  if (raw === "C+" || raw === "C") return "grade-c";
  if (raw === "D+" || raw === "D") return "grade-d";
  if (raw === "F") return "grade-f";
  return "grade-neutral";
}

export function GradeChip({ letter, label }) {
  const text = label ?? (String(letter || "").trim() || "—");
  return <span className={`grade-chip mono ${getGradeClass(letter)}`}>{text}</span>;
}

const DIST_GROUPS = [
  { key: "a", label: "A+/A", letters: ["A+", "A"], color: "var(--emerald)" },
  { key: "bp", label: "B+", letters: ["B+"], color: "var(--accent-strong)" },
  { key: "b", label: "B", letters: ["B"], color: "var(--sky)" },
  { key: "c", label: "C+/C", letters: ["C+", "C"], color: "var(--amber)" },
  { key: "d", label: "D+/D", letters: ["D+", "D"], color: "var(--orange)" },
  { key: "f", label: "F", letters: ["F"], color: "var(--rose)" },
];

export function GradeDistribution({ courses = [] }) {
  const counts = DIST_GROUPS.map((g) => {
    const matched = (Array.isArray(courses) ? courses : []).filter((c) =>
      g.letters.includes(String(c?.diemChu || "").trim().toUpperCase())
    );
    const credits = matched.reduce((sum, c) => sum + (Number(c?.soTinChi) || 0), 0);
    return { ...g, count: matched.length, credits };
  });

  const totalCredits = counts.reduce((sum, g) => sum + g.credits, 0);
  if (totalCredits === 0) {
    return <p className="muted" style={{ margin: 0 }}>Chưa có dữ liệu điểm chữ.</p>;
  }

  // Largest-remainder (Hamilton) rounding so credit-weighted percentages always sum to 100%
  const active = counts
    .filter((g) => g.credits > 0)
    .map((g, idx) => {
      const exact = (g.credits / totalCredits) * 100;
      const floor = Math.floor(exact);
      return { ...g, idx, pct: floor, rem: exact - floor };
    });
  let leftover = 100 - active.reduce((sum, g) => sum + g.pct, 0);
  const byRem = [...active].sort((a, b) => b.rem - a.rem || b.credits - a.credits);
  for (let i = 0; i < leftover && i < byRem.length; i += 1) {
    byRem[i].pct += 1;
  }

  return (
    <div className="dist-wrap">
      <div className="dist-bar" role="img" aria-label="Biểu đồ phân bố điểm chữ theo tín chỉ">
        {active.map((g, idx) => (
          <motion.span
            key={g.key}
            className="dist-seg"
            title={`${g.label}: ${g.count} môn · ${g.credits} TC (${g.pct}%)`}
            style={{
              inlineSize: `${(g.credits / totalCredits) * 100}%`,
              background: g.color,
              transformOrigin: "left center",
            }}
            initial={{ scaleX: 0 }}
            animate={{ scaleX: 1 }}
            transition={{ duration: 0.5, delay: idx * 0.05, ease: EASE_OUT }}
          />
        ))}
      </div>

      <div className="dist-grid">
        {active.map((g) => (
          <div key={g.key} className="dist-item">
            <span className="dist-dot" style={{ background: g.color }} aria-hidden="true" />
            <span className="dist-label">{g.label}</span>
            <span className="dist-val mono">
              {g.count} môn · {g.credits} TC · {g.pct}%
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}
