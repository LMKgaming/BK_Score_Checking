import React, { useState } from "react";
import { motion } from "motion/react";
import { parseSemesterNumeric } from "@bksc/core";
import { EASE_OUT } from "./MotionPrimitives.jsx";

function buildSmoothPath(points) {
  if (points.length === 0) return "";
  if (points.length === 1) return `M ${points[0].x} ${points[0].y}`;
  let d = `M ${points[0].x} ${points[0].y}`;
  for (let i = 0; i < points.length - 1; i += 1) {
    const p0 = points[i];
    const p1 = points[i + 1];
    const midX = (p0.x + p1.x) / 2;
    d += ` C ${midX} ${p0.y}, ${midX} ${p1.y}, ${p1.x} ${p1.y}`;
  }
  return d;
}

export function GpaTrendChart({ semesters, projectedSemesters = [] }) {
  const [activeIdx, setActiveIdx] = useState(null);

  const valid = (Array.isArray(semesters) ? semesters : [])
    .filter((s) => s?.maNamHocHocKy && s.maNamHocHocKy !== "BL")
    .map((s) => ({
      code: s.maNamHocHocKy,
      hk4: Number.parseFloat(s.diemTBTLHKHe4 ?? s.diemTBTLHocKy),
      cum4: Number.parseFloat(s.diemTBTLChungHe4 ?? s.diemTBTLChung),
      hk10: Number.parseFloat(s.diemTBTLHKHe10 ?? s.diemTBTLHocKyHe10),
      isProjected: false,
    }))
    .filter((s) => Number.isFinite(s.hk4) || Number.isFinite(s.cum4))
    .reverse();

  const projected = (Array.isArray(projectedSemesters) ? projectedSemesters : [])
    .filter((s) => s?.code)
    .map((s) => ({
      code: String(s.code),
      hk4: Number.parseFloat(s.hk4),
      cum4: Number.parseFloat(s.cum4),
      hk10: Number.parseFloat(s.hk10),
      isProjected: true,
    }))
    .filter((s) => Number.isFinite(s.hk4) || Number.isFinite(s.cum4))
    .sort((a, b) => parseSemesterNumeric(a.code) - parseSemesterNumeric(b.code));

  const allPoints = [...valid, ...projected];
  const hasProjected = projected.length > 0;

  if (allPoints.length === 0) {
    return <p className="muted" style={{ margin: 0 }}>Chưa có đủ dữ liệu học kỳ để vẽ biểu đồ.</p>;
  }

  if (allPoints.length === 1 && !hasProjected) {
    const only = allPoints[0];
    const cumPct = Number.isFinite(only.cum4) ? Math.min(100, Math.round((only.cum4 / 4) * 100)) : 0;
    const hkPct = Number.isFinite(only.hk4) ? Math.min(100, Math.round((only.hk4 / 4) * 100)) : 0;
    return (
      <div className="single-sem-box">
        <div className="row-between">
          <strong className="mono">Học kỳ {only.code}</strong>
          <span className="muted">Thang 4.00</span>
        </div>
        {Number.isFinite(only.cum4) && (
          <div className="single-sem-row">
            <div className="row-between">
              <span className="muted">GPA tích lũy</span>
              <strong className="mono">{only.cum4.toFixed(2)}</strong>
            </div>
            <div className="single-sem-track" aria-hidden="true">
              <motion.span
                className="single-sem-fill bg-accent"
                style={{ inlineSize: `${cumPct}%`, transformOrigin: "left center" }}
                initial={{ scaleX: 0 }}
                animate={{ scaleX: 1 }}
                transition={{ duration: 0.6, ease: EASE_OUT }}
              />
            </div>
          </div>
        )}
        {Number.isFinite(only.hk4) && (
          <div className="single-sem-row">
            <div className="row-between">
              <span className="muted">GPA học kỳ</span>
              <strong className="mono">{only.hk4.toFixed(2)}</strong>
            </div>
            <div className="single-sem-track" aria-hidden="true">
              <motion.span
                className="single-sem-fill bg-success"
                style={{ inlineSize: `${hkPct}%`, transformOrigin: "left center" }}
                initial={{ scaleX: 0 }}
                animate={{ scaleX: 1 }}
                transition={{ duration: 0.6, delay: 0.08, ease: EASE_OUT }}
              />
            </div>
          </div>
        )}
        <p className="muted" style={{ margin: 0 }}>
          Biểu đồ xu hướng sẽ hiển thị khi có từ 2 học kỳ trở lên.
        </p>
      </div>
    );
  }

  const width = 460;
  const height = 200;
  const padL = 42;
  const padR = 24;
  const padT = 26;
  const padB = 30;
  const plotW = width - padL - padR;
  const plotH = height - padT - padB;
  const yMin = 1.6;
  const yMax = 4.0;

  const denom = Math.max(1, allPoints.length - 1);
  const xFor = (i) =>
    allPoints.length === 1 ? padL + plotW / 2 : padL + (i / denom) * plotW;
  const yFor = (val) => {
    const clamped = Math.max(yMin, Math.min(yMax, val));
    return padT + plotH - ((clamped - yMin) / (yMax - yMin)) * plotH;
  };

  const hkCoords = valid
    .map((d, i) => (Number.isFinite(d.hk4) ? { x: xFor(i), y: yFor(d.hk4), val: d.hk4 } : null))
    .filter(Boolean);
  const cumCoords = valid
    .map((d, i) => (Number.isFinite(d.cum4) ? { x: xFor(i), y: yFor(d.cum4), val: d.cum4 } : null))
    .filter(Boolean);

  const projStartIdx = valid.length > 0 ? valid.length - 1 : 0;
  const projCumCoords = hasProjected
    ? allPoints
        .slice(projStartIdx)
        .map((d, offset) =>
          Number.isFinite(d.cum4)
            ? { x: xFor(projStartIdx + offset), y: yFor(d.cum4), val: d.cum4 }
            : null
        )
        .filter(Boolean)
    : [];
  const projHkCoords = hasProjected
    ? allPoints
        .slice(projStartIdx)
        .map((d, offset) =>
          Number.isFinite(d.hk4)
            ? { x: xFor(projStartIdx + offset), y: yFor(d.hk4), val: d.hk4 }
            : null
        )
        .filter(Boolean)
    : [];

  const hkPath = buildSmoothPath(hkCoords);
  const cumPath = buildSmoothPath(cumCoords);
  const projCumPath = projCumCoords.length > 1 ? buildSmoothPath(projCumCoords) : "";
  const projHkPath = projHkCoords.length > 1 ? buildSmoothPath(projHkCoords) : "";
  const areaPath =
    cumCoords.length > 1
      ? `${cumPath} L ${cumCoords[cumCoords.length - 1].x} ${padT + plotH} L ${cumCoords[0].x} ${padT + plotH} Z`
      : "";

  const ticks = [2.0, 2.5, 3.2, 3.6, 4.0];
  const activeItem = activeIdx !== null ? allPoints[activeIdx] : null;

  return (
    <div className="chart-box" onMouseLeave={() => setActiveIdx(null)}>
      {activeItem ? (
        <div className="chart-readout is-active" role="status" aria-live="polite">
          <strong className="mono chart-readout-hk">HK {activeItem.code}</strong>
          {activeItem.isProjected && <span className="pill pill-info">Dự kiến</span>}
          {Number.isFinite(activeItem.cum4) && (
            <span className="chart-readout-item">
              <span className="legend-dot" style={{ background: "var(--accent)" }} aria-hidden="true" />
              <span>Tích lũy</span>
              <strong className="mono">{activeItem.cum4.toFixed(2)}</strong>
            </span>
          )}
          {Number.isFinite(activeItem.hk4) && (
            <span className="chart-readout-item">
              <span className="legend-dot" style={{ background: "var(--emerald)" }} aria-hidden="true" />
              <span>Học kỳ</span>
              <strong className="mono">{activeItem.hk4.toFixed(2)}</strong>
            </span>
          )}
          {Number.isFinite(activeItem.hk10) && (
            <span className="chart-readout-item muted">
              <span>Hệ 10:</span>
              <span className="mono">{activeItem.hk10.toFixed(2)}</span>
            </span>
          )}
        </div>
      ) : (
        <div className="chart-readout">
          <span className="muted">Di chuột lên từng học kỳ để xem chi tiết.</span>
        </div>
      )}

      <svg viewBox={`0 0 ${width} ${height}`} role="img" aria-label="Biểu đồ xu hướng GPA theo học kỳ">
        <title>Xu hướng GPA học kỳ và tích lũy thang 4.0</title>
        <defs>
          <linearGradient id="bkGpaArea" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="var(--accent)" stopOpacity="0.26" />
            <stop offset="100%" stopColor="var(--accent)" stopOpacity="0" />
          </linearGradient>
          <filter id="bkLineGlow" x="-20%" y="-20%" width="140%" height="140%">
            <feGaussianBlur stdDeviation="2.6" result="blur" />
            <feMerge>
              <feMergeNode in="blur" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
        </defs>

        {ticks.map((t) => (
          <g key={t}>
            <line
              x1={padL}
              y1={yFor(t)}
              x2={width - padR}
              y2={yFor(t)}
              stroke="var(--border-strong)"
              strokeOpacity="0.5"
              strokeDasharray="3 4"
            />
            <text
              x={padL - 8}
              y={yFor(t) + 4}
              textAnchor="end"
              fontSize="10.5"
              fill="var(--text-muted)"
              className="mono"
            >
              {t.toFixed(1)}
            </text>
          </g>
        ))}

        {areaPath && (
          <motion.path
            d={areaPath}
            fill="url(#bkGpaArea)"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ duration: 0.7, ease: EASE_OUT }}
          />
        )}

        {activeIdx !== null && (
          <line
            x1={xFor(activeIdx)}
            y1={padT}
            x2={xFor(activeIdx)}
            y2={padT + plotH}
            stroke="var(--accent)"
            strokeOpacity="0.48"
            strokeWidth="1.2"
            strokeDasharray="3 3"
          />
        )}

        {cumPath && (
          <motion.path
            d={cumPath}
            fill="none"
            stroke="var(--accent)"
            strokeWidth="2.6"
            strokeLinecap="round"
            filter="url(#bkLineGlow)"
            initial={{ pathLength: 0, opacity: 0.35 }}
            animate={{ pathLength: 1, opacity: 1 }}
            transition={{ duration: 0.85, ease: EASE_OUT }}
          />
        )}
        {hkPath && (
          <motion.path
            d={hkPath}
            fill="none"
            stroke="var(--emerald)"
            strokeWidth="2"
            strokeDasharray="4 4"
            strokeLinecap="round"
            initial={{ pathLength: 0, opacity: 0.25 }}
            animate={{ pathLength: 1, opacity: 1 }}
            transition={{ duration: 0.85, delay: 0.08, ease: EASE_OUT }}
          />
        )}

        {projCumPath && (
          <path
            d={projCumPath}
            fill="none"
            stroke="var(--accent)"
            strokeWidth="2.4"
            strokeDasharray="5 4"
            strokeLinecap="round"
          />
        )}
        {projHkPath && (
          <path
            d={projHkPath}
            fill="none"
            stroke="var(--emerald)"
            strokeWidth="1.8"
            strokeDasharray="5 4"
            strokeOpacity="0.72"
            strokeLinecap="round"
          />
        )}

        {allPoints.map((d, i) => {
          const isActive = activeIdx === i;
          const xLeft = i === 0 ? padL - 10 : (xFor(i - 1) + xFor(i)) / 2;
          const xRight = i === allPoints.length - 1 ? width - padR + 10 : (xFor(i) + xFor(i + 1)) / 2;
          const labelSuffix = d.isProjected ? " (Dự kiến)" : "";
          return (
            <g key={`${d.code}-${d.isProjected ? "p" : "h"}-${i}`}>
              {Number.isFinite(d.hk4) && (
                <>
                  {isActive && (
                    <circle
                      cx={xFor(i)}
                      cy={yFor(d.hk4)}
                      r="8"
                      fill="var(--emerald)"
                      fillOpacity="0.2"
                    />
                  )}
                  <circle
                    cx={xFor(i)}
                    cy={yFor(d.hk4)}
                    r={isActive ? "4.8" : "3.8"}
                    fill="var(--surface)"
                    stroke="var(--emerald)"
                    strokeWidth="2"
                  />
                </>
              )}
              {Number.isFinite(d.cum4) && (
                <>
                  {isActive && (
                    <circle
                      cx={xFor(i)}
                      cy={yFor(d.cum4)}
                      r="9.5"
                      fill="var(--accent)"
                      fillOpacity="0.22"
                    />
                  )}
                  <circle
                    cx={xFor(i)}
                    cy={yFor(d.cum4)}
                    r={isActive ? "5.6" : "4.5"}
                    fill={d.isProjected ? "var(--surface)" : "var(--accent)"}
                    stroke={d.isProjected ? "var(--accent)" : "var(--surface)"}
                    strokeWidth={d.isProjected ? "2.2" : "2"}
                  />
                  {(i === 0 || i === allPoints.length - 1) && (
                    <text
                      x={xFor(i)}
                      y={
                        Number.isFinite(d.hk4) && d.hk4 > d.cum4 + 0.02
                          ? yFor(d.cum4) + 17
                          : yFor(d.cum4) - 10
                      }
                      textAnchor={i === 0 ? "start" : "end"}
                      fontSize="10"
                      fontWeight="600"
                      fill="var(--accent)"
                      className="mono"
                    >
                      {d.cum4.toFixed(2)}
                    </text>
                  )}
                </>
              )}
              <text
                x={xFor(i)}
                y={height - 8}
                textAnchor="middle"
                fontSize="10.5"
                fill={isActive ? "var(--text)" : "var(--text-muted)"}
                fontWeight={isActive ? "700" : "400"}
                className="mono"
              >
                {d.code}
              </text>
              <rect
                x={xLeft}
                y={padT - 8}
                width={Math.max(1, xRight - xLeft)}
                height={plotH + 16}
                fill="transparent"
                className="chart-hitbox"
                tabIndex={0}
                role="button"
                aria-label={`HK ${d.code}${labelSuffix}: tích lũy ${Number.isFinite(d.cum4) ? d.cum4.toFixed(2) : "—"}, học kỳ ${Number.isFinite(d.hk4) ? d.hk4.toFixed(2) : "—"}`}
                onMouseEnter={() => setActiveIdx(i)}
                onFocus={() => setActiveIdx(i)}
                onBlur={() => setActiveIdx(null)}
              />
            </g>
          );
        })}
      </svg>

      <div className="chart-legend">
        <span className="legend-item">
          <span className="legend-line legend-line-solid" aria-hidden="true" />
          Tích lũy
        </span>
        <span className="legend-item">
          <span className="legend-line legend-line-dash" aria-hidden="true" />
          Từng học kỳ
        </span>
        {hasProjected && (
          <span className="legend-item">
            <span className="legend-line legend-line-proj" aria-hidden="true" />
            Dự kiến
          </span>
        )}
      </div>
    </div>
  );
}
