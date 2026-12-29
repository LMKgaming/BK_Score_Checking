import React, { useEffect, useMemo, useState } from "react";
import { motion } from "motion/react";
import {
  ENGLISH_CERTIFICATE_CONVERSION_2026,
  ENGLISH_CERTIFICATE_NOTE_2026,
  SOCIAL_WORK_DAYS_BY_YEAR,
  SOCIAL_WORK_POLICY_NOTE_2026,
  evaluateGraduationMilestones,
} from "@bksc/core";
import { EASE_OUT } from "./MotionPrimitives.jsx";
import { IconCheck, IconChevronDown } from "./Icons.jsx";

const EMPTY_MANUAL_STATE = {
  langCert: false,
  socialWork: false,
  mosExcel: false,
};

function getStorageKey(studentId) {
  return `bksc_milestones_manual_${studentId}`;
}

function readManualState(studentId) {
  try {
    const raw = localStorage.getItem(getStorageKey(studentId));
    if (!raw) return { ...EMPTY_MANUAL_STATE };
    const parsed = JSON.parse(raw);
    return {
      langCert: Boolean(parsed?.langCert),
      socialWork: Boolean(parsed?.socialWork),
      mosExcel: Boolean(parsed?.mosExcel),
    };
  } catch {
    return { ...EMPTY_MANUAL_STATE };
  }
}

function writeManualState(studentId, state) {
  try {
    localStorage.setItem(getStorageKey(studentId), JSON.stringify(state));
  } catch {
    // Ignore storage quota or private-mode errors
  }
}

function formatPct(ratio) {
  return `${Number((ratio * 100).toFixed(1))}%`;
}

function formatDecimalCell(value) {
  return typeof value === "number" ? value.toFixed(1) : value;
}

export function MilestonesCard({
  profile = {},
  gpaSummary = {},
  ctdtBlocks = [],
  transcriptCourses = [],
  socialWork = null,
}) {
  const studentId = String(profile?.mssv || "anon").trim() || "anon";
  const [manual, setManual] = useState(() => readManualState(studentId));

  useEffect(() => {
    setManual(readManualState(studentId));
  }, [studentId]);

  const toggleManual = (field) => {
    setManual((prev) => {
      const next = { ...prev, [field]: !prev[field] };
      writeManualState(studentId, next);
      return next;
    });
  };

  const result = useMemo(
    () =>
      evaluateGraduationMilestones({
        profile,
        gpaSummary,
        ctdtBlocks,
        transcriptCourses,
        socialWork,
      }),
    [profile, gpaSummary, ctdtBlocks, transcriptCourses, socialWork]
  );

  const {
    programInfo,
    earnedCredits,
    requiredCredits,
    creditProgressPct,
    gpaGatePassed,
    unlockGates,
    englishCourses,
    gdtcCompleted,
    gdqpCompleted,
    generalBlockCompleted,
    requiresMosExcel,
    languageStandardShort,
    socialWorkStatus,
  } = result;

  const progressFillPct = Math.round(creditProgressPct * 1000) / 10;
  const allGatesUnlocked = unlockGates.length > 0 && unlockGates.every((g) => g.unlocked);
  const ctxhFillPct = socialWorkStatus.available
    ? Math.min(
        100,
        Math.round((socialWorkStatus.totalDays / socialWorkStatus.graduationTarget) * 1000) / 10
      )
    : 0;

  const autoPills = [
    {
      key: "gpa",
      label: "GPA ≥ 2.00",
      ok: gpaGatePassed,
      okClass: "pill-success",
      pendingClass: "pill-danger",
    },
    {
      key: "english",
      label: `Anh văn ${englishCourses.completedCount}/${englishCourses.total}`,
      ok: englishCourses.allPassed,
      okClass: "pill-success",
      pendingClass: "pill-info",
    },
    {
      key: "gdtc",
      label: "GDTC",
      ok: gdtcCompleted,
      okClass: "pill-success",
      pendingClass: "pill-neutral",
    },
    {
      key: "gdqp",
      label: "GDQP",
      ok: gdqpCompleted,
      okClass: "pill-success",
      pendingClass: "pill-neutral",
    },
  ];

  if (generalBlockCompleted !== null) {
    autoPills.push({
      key: "general",
      label: "Đại cương",
      ok: generalBlockCompleted,
      okClass: "pill-success",
      pendingClass: "pill-neutral",
    });
  }

  return (
    <section className="bento-card milestones-card" aria-labelledby="milestones-heading">
      <div className="section-head">
        <div>
          <h2 id="milestones-heading">Tiến độ &amp; Điều kiện tốt nghiệp</h2>
          <p className="section-sub">
            {programInfo.programLabel}
            {programInfo.cohortCode ? ` · K${programInfo.cohortCode}` : ""}
            {requiredCredits > 0 ? ` · ${earnedCredits}/${requiredCredits} TC (${formatPct(creditProgressPct)})` : ""}
          </p>
        </div>
      </div>

      {/* Credit unlock progress bar with program gate markers */}
      <div className="milestone-progress-wrap">
        <div
          className="milestone-track"
          role="progressbar"
          aria-valuenow={earnedCredits}
          aria-valuemin={0}
          aria-valuemax={requiredCredits || 1}
          aria-label="Tiến độ tín chỉ mở học phần tốt nghiệp"
        >
          <motion.span
            className={`milestone-fill ${allGatesUnlocked ? "bg-success" : "bg-accent"}`}
            style={{ inlineSize: `${progressFillPct}%`, transformOrigin: "left center" }}
            initial={{ scaleX: 0 }}
            animate={{ scaleX: 1 }}
            transition={{ duration: 0.65, ease: EASE_OUT }}
          />
          {unlockGates.map((gate) => (
            <span
              key={gate.key}
              className={`milestone-marker ${gate.unlocked ? "is-unlocked" : ""}`}
              style={{ insetInlineStart: `${gate.thresholdPct * 100}%` }}
              title={`${gate.label} (${formatPct(gate.thresholdPct)} · ${gate.requiredCreditsAtGate} TC)`}
              aria-hidden="true"
            />
          ))}
        </div>

        <div className="milestone-gates">
          {unlockGates.map((gate) => (
            <div key={gate.key} className="milestone-gate-item">
              <div className="row-between" style={{ gap: "0.35rem" }}>
                <strong className="milestone-gate-name">{gate.label}</strong>
                <span className={`pill ${gate.unlocked ? "pill-success" : "pill-neutral"}`}>
                  {requiredCredits <= 0
                    ? "Chưa đủ dữ liệu"
                    : gate.unlocked
                      ? "Đã mở"
                      : `Thiếu ${gate.creditsShort} TC`}
                </span>
              </div>
              <div className="muted mono">
                {formatPct(gate.thresholdPct)} · {gate.requiredCreditsAtGate} TC
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Auto-detected graduation condition pills */}
      <div className="milestone-pills" aria-label="Điều kiện tự động kiểm tra từ bảng điểm">
        {autoPills.map((item) => (
          <span
            key={item.key}
            className={`pill milestone-status-pill ${item.ok ? item.okClass : item.pendingClass}`}
          >
            {item.ok && <IconCheck size={12} />}
            <span>{item.label}</span>
          </span>
        ))}
      </div>

      {/* Cohesive Bento tiles for CTXH, language certificate & MOS Excel */}
      <div className="milestone-extra-grid">
        {socialWorkStatus.available ? (
          <div className="milestone-tile">
            <div className="row-between" style={{ gap: "0.4rem" }}>
              <strong className="milestone-tile-title">Ngày CTXH</strong>
              <span
                className={`pill ${
                  socialWorkStatus.meetsGraduation
                    ? "pill-success"
                    : socialWorkStatus.meetsThesisHk261
                      ? "pill-info"
                      : "pill-warn"
                }`}
              >
                {socialWorkStatus.meetsGraduation
                  ? "Đủ tốt nghiệp"
                  : socialWorkStatus.meetsThesisHk261
                    ? `Đủ ĐATN · thiếu ${socialWorkStatus.daysShortGraduation} ngày`
                    : `Thiếu ${socialWorkStatus.daysShortThesisHk261} ngày ĐATN`}
              </span>
            </div>
            <div className="milestone-tile-value mono">
              {socialWorkStatus.totalDays}/{socialWorkStatus.graduationTarget} ngày
            </div>
            <div className="milestone-ctxh-bar" aria-hidden="true">
              <span
                className={`milestone-ctxh-fill ${
                  socialWorkStatus.meetsGraduation
                    ? "bg-success"
                    : socialWorkStatus.meetsThesisHk261
                      ? "bg-accent"
                      : "bg-warn"
                }`}
                style={{ inlineSize: `${ctxhFillPct}%` }}
              />
            </div>
            <div className="muted milestone-tile-sub">
              ĐATN ≥ 10 ngày (HK261) · Theo năm từ HK262
            </div>
          </div>
        ) : (
          <label className={`milestone-tile milestone-tile-toggle ${manual.socialWork ? "is-checked" : ""}`}>
            <input
              type="checkbox"
              className="sr-only"
              checked={manual.socialWork}
              onChange={() => toggleManual("socialWork")}
            />
            <div className="row-between" style={{ gap: "0.4rem" }}>
              <span className="row" style={{ gap: "0.45rem" }}>
                <span className="milestone-toggle-box" aria-hidden="true">
                  {manual.socialWork && <IconCheck size={12} />}
                </span>
                <strong className="milestone-tile-title">Đủ 15 ngày CTXH</strong>
              </span>
              <span className={`pill ${manual.socialWork ? "pill-success" : "pill-neutral"}`}>
                {manual.socialWork ? "Đã đạt" : "Tự đánh dấu"}
              </span>
            </div>
            <div className="muted milestone-tile-sub">
              ĐATN ≥ 10 ngày (HK261) · Tự đánh dấu
            </div>
          </label>
        )}

        <label className={`milestone-tile milestone-tile-toggle ${manual.langCert ? "is-checked" : ""}`}>
          <input
            type="checkbox"
            className="sr-only"
            checked={manual.langCert}
            onChange={() => toggleManual("langCert")}
          />
          <div className="row-between" style={{ gap: "0.4rem" }}>
            <span className="row" style={{ gap: "0.45rem" }}>
              <span className="milestone-toggle-box" aria-hidden="true">
                {manual.langCert && <IconCheck size={12} />}
              </span>
              <strong className="milestone-tile-title">Chứng chỉ ngoại ngữ quốc tế</strong>
            </span>
            <span className={`pill ${manual.langCert ? "pill-success" : "pill-neutral"}`}>
              {manual.langCert ? "Đã có" : "Tự đánh dấu"}
            </span>
          </div>
          <div className="muted milestone-tile-sub">{languageStandardShort}</div>
        </label>

        {requiresMosExcel && (
          <label className={`milestone-tile milestone-tile-toggle ${manual.mosExcel ? "is-checked" : ""}`}>
            <input
              type="checkbox"
              className="sr-only"
              checked={manual.mosExcel}
              onChange={() => toggleManual("mosExcel")}
            />
            <div className="row-between" style={{ gap: "0.4rem" }}>
              <span className="row" style={{ gap: "0.45rem" }}>
                <span className="milestone-toggle-box" aria-hidden="true">
                  {manual.mosExcel && <IconCheck size={12} />}
                </span>
                <strong className="milestone-tile-title">MOS Excel</strong>
              </span>
              <span className={`pill ${manual.mosExcel ? "pill-success" : "pill-neutral"}`}>
                {manual.mosExcel ? "Đã có" : "Tự đánh dấu"}
              </span>
            </div>
            <div className="muted milestone-tile-sub">Bắt buộc khi đăng ký ĐATN/KLTN</div>
          </label>
        )}
      </div>

      {/* Collapsible quick reference: 27/05/2026 certificate conversion & CTXH days */}
      <details className="bk-disclosure">
        <summary>
          <span>Quy đổi chứng chỉ ngoại ngữ (27/05/2026) &amp; định mức CTXH</span>
          <IconChevronDown size={14} />
        </summary>
        <div className="milestone-ref-section">
          <p className="milestone-ref-note">{ENGLISH_CERTIFICATE_NOTE_2026}</p>

          <div className="milestone-ref-table-wrap">
            <table className="milestone-ref-table">
              <thead>
                <tr>
                  <th>TOEIC L&amp;R</th>
                  <th>TOEFL iBT</th>
                  <th>TOEFL 2026</th>
                  <th>IELTS</th>
                  <th>PET</th>
                  <th>FCE</th>
                  <th>CAE</th>
                  <th>PTE</th>
                  <th>Linguaskill</th>
                  <th>Aptis</th>
                  <th>VSTEP</th>
                  <th>VEPT</th>
                  <th>Môn miễn</th>
                </tr>
              </thead>
              <tbody>
                {ENGLISH_CERTIFICATE_CONVERSION_2026.map((row) => (
                  <tr key={row.toeicLr}>
                    <td className="mono">{row.toeicLr}</td>
                    <td className="mono">{row.toeflIbt}</td>
                    <td className="mono">{row.toefl2026}</td>
                    <td className="mono">{formatDecimalCell(row.ielts)}</td>
                    <td>{row.pet}</td>
                    <td>{row.fce}</td>
                    <td>{row.cae}</td>
                    <td className="mono">{row.pte}</td>
                    <td className="mono">{row.linguaskill}</td>
                    <td>{row.aptis}</td>
                    <td className="mono">{formatDecimalCell(row.vstep)}</td>
                    <td className="mono">{row.vept}</td>
                    <td>{row.exemptedCourses.join(", ")}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="milestone-ctxh-wrap">
            <span className="bento-label">Định mức ngày công tác xã hội (CTXH) theo năm</span>
            <p className="milestone-ref-note">{SOCIAL_WORK_POLICY_NOTE_2026}</p>
            <div className="milestone-ctxh-list">
              {SOCIAL_WORK_DAYS_BY_YEAR.map((entry) => (
                <span key={entry.year} className="milestone-ctxh-item">
                  <strong>{entry.label}</strong>:
                  <span className="mono">
                    {entry.minDays} ngày
                    {entry.hk261MinDays ? ` (HK261: ${entry.hk261MinDays} ngày)` : ""}
                  </span>
                </span>
              ))}
            </div>
          </div>
        </div>
      </details>
    </section>
  );
}
