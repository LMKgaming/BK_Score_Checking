import React, { useState } from "react";
import {
  LETTER_OPTIONS,
  PROGRAM_LABELS,
  STANDARD_TUITION_CAP_CREDITS,
  autoScheduleRoadmap,
  formatSemesterLabel,
  nextSemesterCode,
  parseSemesterNumeric,
  parseSemesterParts,
  parseStudentProgramInfo,
} from "@bksc/core";
import { formatVnd } from "./ScenarioComparison.jsx";
import { RoadmapReconcileCard } from "./RoadmapReconcileCard.jsx";
import {
  IconAlertTriangle,
  IconAward,
  IconCalendar,
  IconPlus,
  IconSparkles,
  IconTrash,
} from "./Icons.jsx";

const PROGRAM_OPTIONS = [
  "CQ",
  "PFIEV",
  "SONG_NGANH",
  "CTTA",
  "CTTT",
  "CTQT",
  "CTHNB",
  "TAI_NANG",
  "VLVH",
  "DTTXA",
];

const VARIANT_OPTIONS = [
  { value: "default", label: "Mặc định theo khóa" },
  { value: "ctta_k25_special", label: "CTTA K25 đặc thù" },
  { value: "ctta_k26_promo", label: "CTTA K26 ưu đãi năm đầu" },
];

const AUDIT_CAMPUS_OPTIONS = [
  { value: "cs2", label: "CS2 / Online / TN / ĐA" },
  { value: "cs1", label: "CS1 trực tiếp" },
];

function computeNextSummerCode(semesters, currentSemesterCode) {
  let latestYear = null;
  let hasSameYearSummer = false;
  for (const s of semesters) {
    const p = parseSemesterParts(s.semCode);
    if (!p) continue;
    if (latestYear === null || p.year > latestYear) {
      latestYear = p.year;
      hasSameYearSummer = p.term === 3;
    } else if (p.year === latestYear && p.term === 3) {
      hasSameYearSummer = true;
    }
  }
  if (latestYear === null) {
    const cur = parseSemesterParts(currentSemesterCode);
    return `${cur ? cur.year : 2026}3`;
  }
  return `${hasSameYearSummer ? latestYear + 1 : latestYear}3`;
}

function getAllItems(sem) {
  const courses = (Array.isArray(sem.courses) ? sem.courses : []).map((c) => ({
    ...c,
    _bucket: "courses",
  }));
  const retakes = (Array.isArray(sem.retakes) ? sem.retakes : []).map((c) => ({
    ...c,
    _bucket: "retakes",
  }));
  return [...courses, ...retakes];
}

export function RoadmapPanel({
  profile = {},
  baseSummary = {},
  ctdtBlocks = [],
  currentSemesterCode = "20261",
  semesters = [],
  tuitionConfig = {},
  evaluation,
  reconciliation = null,
  defaultLetter = "A",
  onChangeDefaultLetter,
  onChangeTuitionConfig,
  onChangeSemesters,
  onApplyReconciledSemesters,
  onApplyReconciledOptimization,
  onOpenOptimizer,
  onNotify,
}) {
  const [includeSummer, setIncludeSummer] = useState(false);
  const [quickAddSem, setQuickAddSem] = useState(null);
  const [draftName, setDraftName] = useState("");
  const [draftCredits, setDraftCredits] = useState(3);
  const [draftLetter, setDraftLetter] = useState(defaultLetter);

  const detectedInfo = parseStudentProgramInfo(profile);
  const programInfo = evaluation?.programInfo || detectedInfo;
  const limits = programInfo.creditLimits;
  const limitSummary =
    programInfo.trainingMode === "part_time"
      ? `${limits.minCreditsMain}–${limits.designCreditsMain}–${limits.maxCreditsMain} TC`
      : `${limits.minCreditsMain}–${STANDARD_TUITION_CAP_CREDITS}–${limits.maxCreditsMain} TC`;

  const effectiveConfig = {
    programType: tuitionConfig.programType || detectedInfo.programType,
    admissionYear: tuitionConfig.admissionYear ?? detectedInfo.admissionYear,
    tuitionVariant: tuitionConfig.tuitionVariant || "default",
    auditCampus: tuitionConfig.auditCampus || "cs2",
  };

  const handleAutoSchedule = () => {
    const targetMaxCredits = programInfo.trainingMode === "part_time" ? 14 : 18;
    const { semesters: scheduled } = autoScheduleRoadmap({
      ctdtBlocks,
      baseSummary,
      profile,
      currentSemesterCode,
      defaultLetter,
      targetMaxCredits,
      includeSummer,
    });
    if (!scheduled.length) {
      onNotify?.("Không còn môn thiếu hoặc môn trượt để chia lộ trình.");
      return;
    }
    onChangeSemesters?.(scheduled, { mode: "roadmap" });
    onNotify?.(`Đã tự chia lộ trình thành ${scheduled.length} học kỳ theo quy chế.`);
  };

  const sortedSemesters = [...semesters].sort(
    (a, b) => parseSemesterNumeric(a.semCode) - parseSemesterNumeric(b.semCode)
  );

  const handleAddSemester = (isSummer) => {
    const usedCodes = new Set(semesters.map((s) => s.semCode));
    const last = sortedSemesters[sortedSemesters.length - 1];
    let semCode;
    if (isSummer) {
      semCode = computeNextSummerCode(sortedSemesters, currentSemesterCode);
      while (usedCodes.has(semCode)) {
        semCode = `${(parseSemesterParts(semCode)?.year || 2026) + 1}3`;
      }
    } else {
      semCode = last?.semCode
        ? nextSemesterCode(last.semCode, { includeSummer: false })
        : nextSemesterCode(currentSemesterCode, { includeSummer: false });
      while (usedCodes.has(semCode)) {
        semCode = nextSemesterCode(semCode, { includeSummer: false });
      }
    }
    const nextSemesters = [
      ...semesters,
      { semCode, isSummer, courses: [], retakes: [] },
    ].sort((a, b) => parseSemesterNumeric(a.semCode) - parseSemesterNumeric(b.semCode));
    onChangeSemesters?.(nextSemesters, { mode: "roadmap" });
  };

  const handleDeleteSemester = (semCode) => {
    onChangeSemesters?.(semesters.filter((s) => s.semCode !== semCode));
  };

  const updateItem = (semCode, bucket, itemId, patch) => {
    onChangeSemesters?.(
      semesters.map((s) => {
        if (s.semCode !== semCode) return s;
        return {
          ...s,
          [bucket]: (s[bucket] || []).map((it) =>
            it.id === itemId ? { ...it, ...patch } : it
          ),
        };
      })
    );
  };

  const removeItem = (semCode, bucket, itemId) => {
    onChangeSemesters?.(
      semesters.map((s) => {
        if (s.semCode !== semCode) return s;
        return {
          ...s,
          [bucket]: (s[bucket] || []).filter((it) => it.id !== itemId),
        };
      })
    );
  };

  const moveItem = (fromSemCode, bucket, itemId, toSemCode) => {
    if (!toSemCode || fromSemCode === toSemCode) return;
    let movedItem = null;
    const removed = semesters.map((s) => {
      if (s.semCode !== fromSemCode) return s;
      const list = s[bucket] || [];
      movedItem = list.find((it) => it.id === itemId) || null;
      return { ...s, [bucket]: list.filter((it) => it.id !== itemId) };
    });
    if (!movedItem) return;
    onChangeSemesters?.(
      removed.map((s) => {
        if (s.semCode !== toSemCode) return s;
        return { ...s, [bucket]: [...(s[bucket] || []), movedItem] };
      })
    );
  };

  const handleQuickAdd = (semCode) => {
    const trimmed = draftName.trim();
    if (!trimmed) return;
    const newItem = {
      id: `custom_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      code: "",
      maMonHoc: "",
      name: trimmed,
      credits: Math.max(1, Number(draftCredits) || 1),
      letter: draftLetter,
      isRetake: false,
      isAudit: false,
      isInternship: false,
      isGraduation: false,
    };
    onChangeSemesters?.(
      semesters.map((s) =>
        s.semCode === semCode ? { ...s, courses: [...(s.courses || []), newItem] } : s
      ),
      { mode: "roadmap" }
    );
    setDraftName("");
    setDraftCredits(3);
    setQuickAddSem(null);
  };

  const evalBySem = new Map(
    (evaluation?.semesters || []).map((se) => [se.semCode, se])
  );

  const milestoneBadge = evaluation?.earlyGraduationAward
    ? { label: "Giấy khen học vượt", cls: "pill-success" }
    : evaluation?.exceedsMaxDuration || evaluation?.isOverdue
      ? { label: "Quá thời gian kế hoạch", cls: "pill-warn" }
      : { label: "Đúng tiến độ", cls: "pill-info" };

  return (
    <div className="stack roadmap-root">
      <section className="panel stack roadmap-config-bar" aria-label="Cấu hình học phí lộ trình">
        <div className="row-between">
          <div className="stack" style={{ gap: "0.2rem" }}>
            <div className="row" style={{ gap: "0.45rem" }}>
              <IconCalendar size={15} />
              <strong style={{ fontSize: "0.9rem" }}>Lộ trình học kỳ &amp; Học phí</strong>
              <span className="pill pill-info">Học phí ước tính theo TB 2026–2027</span>
            </div>
            <div className="muted" style={{ fontSize: "0.78rem" }}>
              {detectedInfo.programLabel} · Khóa {detectedInfo.admissionYear || "—"} ·{" "}
              {detectedInfo.duration.plannedSemesters} HK chính · Giới hạn {limitSummary}
            </div>
          </div>

          <div className="row roadmap-actions">
            {onChangeDefaultLetter && (
              <select
                className="bk-select bk-select-sm"
                style={{ inlineSize: "74px" }}
                aria-label="Điểm mặc định lộ trình"
                value={defaultLetter}
                onChange={(e) => onChangeDefaultLetter(e.target.value)}
              >
                {LETTER_OPTIONS.filter((l) => l !== "F").map((l) => (
                  <option key={l} value={l}>
                    {l}
                  </option>
                ))}
              </select>
            )}
            <label className="roadmap-check">
              <input
                type="checkbox"
                checked={includeSummer}
                onChange={(e) => setIncludeSummer(e.target.checked)}
              />
              <span>Thêm HK hè</span>
            </label>
            <button
              type="button"
              className="btn btn-primary btn-sm"
              onClick={handleAutoSchedule}
            >
              <IconSparkles size={14} />
              Tự chia lộ trình theo quy chế
            </button>
          </div>
        </div>

        <div className="roadmap-config-grid">
          <label className="field">
            <span>Hệ đào tạo</span>
            <select
              className="bk-select bk-select-sm"
              aria-label="Hệ đào tạo"
              value={effectiveConfig.programType}
              onChange={(e) =>
                onChangeTuitionConfig?.({ ...effectiveConfig, programType: e.target.value })
              }
            >
              {PROGRAM_OPTIONS.map((key) => (
                <option key={key} value={key}>
                  {PROGRAM_LABELS[key] || key}
                </option>
              ))}
            </select>
          </label>

          <label className="field">
            <span>Diện học phí đặc thù</span>
            <select
              className="bk-select bk-select-sm"
              aria-label="Diện học phí đặc thù"
              value={effectiveConfig.tuitionVariant}
              onChange={(e) =>
                onChangeTuitionConfig?.({ ...effectiveConfig, tuitionVariant: e.target.value })
              }
            >
              {VARIANT_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </label>

          <label className="field">
            <span>Cơ sở học dự thính / hè</span>
            <select
              className="bk-select bk-select-sm"
              aria-label="Cơ sở dự thính"
              value={effectiveConfig.auditCampus}
              onChange={(e) =>
                onChangeTuitionConfig?.({ ...effectiveConfig, auditCampus: e.target.value })
              }
            >
              {AUDIT_CAMPUS_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </label>
        </div>

        <div className="row" style={{ gap: "0.4rem" }}>
          <button
            type="button"
            className="btn btn-sm"
            aria-label="+ Thêm HK chính"
            onClick={() => handleAddSemester(false)}
          >
            <IconPlus size={14} />
            Thêm HK chính
          </button>
          <button
            type="button"
            className="btn btn-sm"
            aria-label="+ Thêm HK hè"
            onClick={() => handleAddSemester(true)}
          >
            <IconPlus size={14} />
            Thêm HK hè
          </button>
        </div>
      </section>

      {reconciliation?.hasReconcilableSemesters && (
        <RoadmapReconcileCard
          reconciliation={reconciliation}
          onApplySemesters={onApplyReconciledSemesters}
          onApplyRetakeOptimization={onApplyReconciledOptimization}
          onOpenOptimizer={onOpenOptimizer}
        />
      )}

      {sortedSemesters.length === 0 ? (
        <section className="panel">
          <p className="muted" style={{ margin: 0 }}>
            Chưa có học kỳ nào trong lộ trình. Bấm “Tự chia lộ trình theo quy chế” hoặc thêm học kỳ thủ công để tính tín chỉ, cảnh báo quy chế và học phí ước tính.
          </p>
        </section>
      ) : (
        <div className="roadmap-sem-list">
          {sortedSemesters.map((sem) => {
            const semEval = evalBySem.get(sem.semCode);
            const items = getAllItems(sem);
            const regularCr = semEval?.regularAcademicCredits ?? 0;
            const auditCr = semEval?.auditAcademicCredits ?? 0;
            const tuitionCr = semEval?.tuition?.tuitionCredits ?? regularCr + auditCr;
            const meterPct = Math.min(
              100,
              Math.round((regularCr / Math.max(1, limits.maxCreditsMain)) * 100)
            );
            const overCap = !sem.isSummer && regularCr > limits.maxCreditsMain;

            return (
              <article key={sem.semCode} className="panel sem-card stack">
                <div className="row-between sem-card-head">
                  <div className="row" style={{ gap: "0.45rem" }}>
                    <strong className="mono" style={{ fontSize: "0.94rem" }}>
                      {formatSemesterLabel(sem.semCode)}
                    </strong>
                    <span className={`pill ${sem.isSummer ? "pill-warn" : "pill-info"}`}>
                      {sem.isSummer ? "HK hè" : "HK chính"}
                    </span>
                    {semEval?.isOverdue && (
                      <span className="pill pill-danger">Quá hạn</span>
                    )}
                  </div>
                  <div className="row" style={{ gap: "0.35rem" }}>
                    <button
                      type="button"
                      className="btn btn-sm btn-quiet"
                      onClick={() => {
                        setQuickAddSem(quickAddSem === sem.semCode ? null : sem.semCode);
                        setDraftLetter(defaultLetter);
                      }}
                    >
                      <IconPlus size={13} />
                      Thêm môn
                    </button>
                    <button
                      type="button"
                      className="icon-btn icon-btn-sm icon-btn-danger"
                      aria-label={`Xóa ${formatSemesterLabel(sem.semCode)}`}
                      onClick={() => handleDeleteSemester(sem.semCode)}
                    >
                      <IconTrash size={15} />
                    </button>
                  </div>
                </div>

                {!sem.isSummer && (
                  <div className="sem-meter">
                    <div className="row-between" style={{ fontSize: "0.78rem" }}>
                      <span className="muted">
                        Học vụ: <strong className="mono">{regularCr}</strong> TC
                        {auditCr > 0 ? ` + ${auditCr} dự thính` : ""} · Tính HP:{" "}
                        <strong className="mono">{tuitionCr}</strong> TC
                      </span>
                      <span className="mono muted">{limitSummary}</span>
                    </div>
                    <div className="sem-meter-track" aria-hidden="true">
                      <span
                        className={`sem-meter-fill ${overCap ? "bg-danger" : "bg-accent"}`}
                        style={{ inlineSize: `${meterPct}%` }}
                      />
                    </div>
                  </div>
                )}

                {items.length === 0 ? (
                  <p className="muted" style={{ margin: 0, fontSize: "0.82rem" }}>
                    Chưa có môn trong học kỳ này.
                  </p>
                ) : (
                  <div className="sem-course-list">
                    {items.map((item) => (
                      <div key={item.id} className="sem-course-row">
                        <div className="sem-course-main">
                          <div className="row" style={{ gap: "0.35rem" }}>
                            <strong>{item.name || item.code || "Môn học"}</strong>
                            <span className="muted mono">{item.credits} TC</span>
                            {item.isRetake && <span className="pill pill-danger">Học lại</span>}
                          </div>

                          <div className="row sem-course-flags">
                            <label className="sem-flag-check">
                              <input
                                type="checkbox"
                                checked={Boolean(item.isAudit)}
                                onChange={(e) =>
                                  updateItem(sem.semCode, item._bucket, item.id, {
                                    isAudit: e.target.checked,
                                  })
                                }
                              />
                              Dự thính
                            </label>
                            <label className="sem-flag-check">
                              <input
                                type="checkbox"
                                checked={Boolean(item.isInternship)}
                                onChange={(e) =>
                                  updateItem(sem.semCode, item._bucket, item.id, {
                                    isInternship: e.target.checked,
                                  })
                                }
                              />
                              Thực tập
                            </label>
                            <label className="sem-flag-check">
                              <input
                                type="checkbox"
                                checked={Boolean(item.isGraduation)}
                                onChange={(e) =>
                                  updateItem(sem.semCode, item._bucket, item.id, {
                                    isGraduation: e.target.checked,
                                  })
                                }
                              />
                              Tốt nghiệp
                            </label>
                          </div>
                        </div>

                        <div className="row sem-course-controls">
                          <select
                            className="bk-select bk-select-sm"
                            aria-label={`Điểm dự kiến ${item.code || item.name}`}
                            value={item.letter || "A"}
                            onChange={(e) =>
                              updateItem(sem.semCode, item._bucket, item.id, {
                                letter: e.target.value,
                              })
                            }
                          >
                            {LETTER_OPTIONS.map((l) => (
                              <option key={l} value={l}>
                                {l}
                              </option>
                            ))}
                          </select>
                          <select
                            className="bk-select bk-select-sm"
                            aria-label={`Chuyển học kỳ ${item.code || item.name}`}
                            value={sem.semCode}
                            onChange={(e) =>
                              moveItem(sem.semCode, item._bucket, item.id, e.target.value)
                            }
                          >
                            {sortedSemesters.map((opt) => (
                              <option key={opt.semCode} value={opt.semCode}>
                                {formatSemesterLabel(opt.semCode)}
                              </option>
                            ))}
                          </select>
                          <button
                            type="button"
                            className="icon-btn icon-btn-sm icon-btn-danger"
                            aria-label={`Xóa môn ${item.code || item.name}`}
                            onClick={() => removeItem(sem.semCode, item._bucket, item.id)}
                          >
                            <IconTrash size={14} />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                {quickAddSem === sem.semCode && (
                  <div className="sem-quick-add">
                    <input
                      type="text"
                      className="input input-sm"
                      placeholder="Tên môn học mới"
                      aria-label="Tên môn thêm nhanh"
                      value={draftName}
                      onChange={(e) => setDraftName(e.target.value)}
                    />
                    <input
                      type="number"
                      min="1"
                      max="20"
                      className="input input-sm tabular"
                      style={{ inlineSize: "68px" }}
                      aria-label="Số tín chỉ thêm nhanh"
                      value={draftCredits}
                      onChange={(e) => setDraftCredits(Number(e.target.value) || 1)}
                    />
                    <select
                      className="bk-select bk-select-sm"
                      style={{ inlineSize: "74px" }}
                      aria-label="Điểm thêm nhanh"
                      value={draftLetter}
                      onChange={(e) => setDraftLetter(e.target.value)}
                    >
                      {LETTER_OPTIONS.map((l) => (
                        <option key={l} value={l}>
                          {l}
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      className="btn btn-primary btn-sm"
                      onClick={() => handleQuickAdd(sem.semCode)}
                    >
                      Thêm
                    </button>
                  </div>
                )}

                {semEval && (
                  <div className="sem-summary">
                    <div className="row-between">
                      <div className="row" style={{ gap: "0.75rem" }}>
                        <span className="muted" style={{ fontSize: "0.8rem" }}>
                          GPA HK:{" "}
                          <strong className="mono" style={{ color: "var(--text)" }}>
                            {semEval.semesterGpa4.toFixed(2)}
                          </strong>
                        </span>
                        <span className="muted" style={{ fontSize: "0.8rem" }}>
                          Tích lũy:{" "}
                          <strong className="mono" style={{ color: "var(--text)" }}>
                            {semEval.cumGpa4Exact.toFixed(4)}
                          </strong>
                        </span>
                      </div>
                      <strong className="mono sem-tuition-total">
                        {formatVnd(semEval.tuition.totalTuition)}
                      </strong>
                    </div>

                    <div className="row sem-breakdown">
                      {semEval.tuition.discountRate > 0 && (
                        <span className="pill pill-success">
                          Giảm {Math.round(semEval.tuition.discountRate * 100)}% mức TC thấp
                        </span>
                      )}
                      {semEval.tuition.overflowCredits > 0 && (
                        <span className="pill pill-warn">
                          Vượt trần {semEval.tuition.overflowCredits} TC: +
                          {formatVnd(semEval.tuition.overflowTuition)}
                        </span>
                      )}
                      {semEval.tuition.auditCredits > 0 && (
                        <span className="pill pill-info">
                          Dự thính {semEval.tuition.auditCredits} TC:{" "}
                          {formatVnd(semEval.tuition.auditTuition)}
                        </span>
                      )}
                      {semEval.rolledInInternshipCredits > 0 && (
                        <span className="pill pill-info">
                          Gộp thực tập hè: {semEval.rolledInInternshipCredits} TC
                        </span>
                      )}
                    </div>
                  </div>
                )}

                {semEval?.warnings?.length > 0 && (
                  <div className="stack" style={{ gap: "0.35rem" }}>
                    {semEval.warnings.map((w, idx) => (
                      <div
                        key={`${w.code}_${idx}`}
                        className={`sem-alert ${w.severity === "error" ? "is-error" : "is-warn"}`}
                      >
                        <IconAlertTriangle size={14} />
                        <span>{w.message}</span>
                      </div>
                    ))}
                  </div>
                )}

                {semEval?.tuition?.tips?.length > 0 && (
                  <div className="stack" style={{ gap: "0.35rem" }}>
                    {semEval.tuition.tips.map((tip, idx) => (
                      <div key={`${tip.kind}_${idx}`} className="sem-tip">
                        <IconSparkles size={14} />
                        <span>{tip.message}</span>
                      </div>
                    ))}
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}

      {evaluation && (
        <section className="panel stack roadmap-milestone" aria-label="Tổng kết mốc tốt nghiệp">
          <div className="row-between">
            <div className="row" style={{ gap: "0.45rem" }}>
              <IconAward size={16} />
              <strong style={{ fontSize: "0.94rem" }}>Mốc tốt nghiệp &amp; Tổng học phí</strong>
              <span className={`pill ${milestoneBadge.cls}`}>{milestoneBadge.label}</span>
            </div>
            <strong className="mono" style={{ fontSize: "1.02rem" }}>
              {formatVnd(evaluation.totalTuition)}
            </strong>
          </div>

          <div className="muted mono" style={{ fontSize: "0.8rem" }}>
            Dự kiến kết thúc:{" "}
            {evaluation.endSemesterCode
              ? formatSemesterLabel(evaluation.endSemesterCode)
              : "Chưa xác định"}{" "}
            · {evaluation.totalMainSemestersProjected}/{evaluation.plannedSemesters} HK chính (tối
            đa {evaluation.maxSemesters} HK)
          </div>

          <div className="roadmap-gold-note">
            <div className="row" style={{ gap: "0.4rem" }}>
              <strong>Huy chương vàng:</strong>
              <span
                className={`pill ${
                  evaluation.goldMedalEligible.eligible ? "pill-success" : "pill-warn"
                }`}
              >
                {evaluation.goldMedalEligible.eligible
                  ? "Đủ điều kiện tự động"
                  : "Chưa đủ điều kiện"}
              </span>
            </div>
            {evaluation.goldMedalEligible.reasons.length > 0 && (
              <ul className="roadmap-gold-reasons">
                {evaluation.goldMedalEligible.reasons.map((r) => (
                  <li key={r}>{r}</li>
                ))}
              </ul>
            )}
            <p className="muted" style={{ margin: 0, fontSize: "0.78rem" }}>
              {evaluation.goldMedalEligible.manualCriteriaNote}
              {evaluation.hasPriorSummerTerm
                ? " Lưu ý: bảng điểm lịch sử có ghi nhận học kỳ hè."
                : ""}
            </p>
          </div>
        </section>
      )}
    </div>
  );
}
