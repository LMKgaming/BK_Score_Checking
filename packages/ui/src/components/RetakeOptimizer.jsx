import React, { useMemo, useState } from "react";
import {
  HONOR_TIERS,
  LETTER_TO_GPA4,
  ceilTo2,
  optimizeRetakeCombination,
  rankRetakeCandidates,
} from "@bksc/core";
import { formatVnd } from "./ScenarioComparison.jsx";
import { IconAlertTriangle, IconCheck, IconSparkles } from "./Icons.jsx";

const TIER_OPTIONS = [
  { key: "excellent", label: "Xuất sắc · ≥ 3.60 (gốc ≥ 3.595)" },
  { key: "very_good", label: "Giỏi · ≥ 3.20 (gốc ≥ 3.195)" },
  { key: "good", label: "Khá · ≥ 2.50 (gốc ≥ 2.495)" },
];

export function RetakeOptimizer({
  baseSummary = {},
  tuitionConfig = {},
  roadmapEvaluation = null,
  plannedCourses = [],
  onApplyRetakes,
}) {
  const [targetTierKey, setTargetTierKey] = useState("very_good");
  const [targetLetter, setTargetLetter] = useState("A");
  const [maxCredits, setMaxCredits] = useState(18);
  const [userSelectedScope, setUserSelectedScope] = useState(null);
  const [excludedCodes, setExcludedCodes] = useState([]);
  const [result, setResult] = useState(null);
  const [selectedOptionIdx, setSelectedOptionIdx] = useState(0);

  const candidates = useMemo(
    () => rankRetakeCandidates(baseSummary?.dedupedCourses),
    [baseSummary?.dedupedCourses]
  );

  const futureInfo = useMemo(() => {
    const existingCodes = new Set(
      (Array.isArray(baseSummary?.dedupedCourses) ? baseSummary.dedupedCourses : [])
        .map((c) => String(c?.maMonHoc ?? c?.code ?? "").trim().toUpperCase())
        .filter(Boolean)
    );

    const roadmapPlanned = Array.isArray(roadmapEvaluation?.finalSummary?.dedupedCourses)
      ? roadmapEvaluation.finalSummary.dedupedCourses.filter((c) => c?.isPlanned)
      : [];
    if (roadmapPlanned.length > 0) {
      let credits = 0;
      let points4 = 0;
      for (const c of roadmapPlanned) {
        const cr = Math.max(0, Number(c?.soTinChi) || 0);
        const g4 =
          typeof c?.gpa4 === "number"
            ? c.gpa4
            : LETTER_TO_GPA4[String(c?.diemChu || "").toUpperCase()] ?? 0;
        credits += cr;
        points4 += cr * g4;
      }
      if (credits > 0) {
        return { credits, points4, source: "roadmap" };
      }
    }

    if (Array.isArray(plannedCourses) && plannedCourses.length > 0) {
      let credits = 0;
      let points4 = 0;
      for (const p of plannedCourses) {
        const code = String(p?.code || "").trim().toUpperCase();
        if (code && existingCodes.has(code)) continue;
        const cr = Math.max(0, Number(p?.credits) || 0);
        const letter = String(p?.letter || "").trim().toUpperCase();
        if (cr <= 0 || !(letter in LETTER_TO_GPA4)) continue;
        credits += cr;
        points4 += cr * LETTER_TO_GPA4[letter];
      }
      if (credits > 0) {
        return { credits, points4, source: "planned" };
      }
    }

    const remainingCredits = Math.max(0, Number(baseSummary?.remainingCredits) || 0);
    if (remainingCredits > 0) {
      return {
        credits: remainingCredits,
        points4: remainingCredits * 4.0,
        source: "remaining",
      };
    }

    return { credits: 0, points4: 0, source: "none" };
  }, [baseSummary, roadmapEvaluation, plannedCourses]);

  const baseGradedCr = Number(baseSummary?.gradedCredits) || 0;
  const basePts4 = Number.isFinite(Number(baseSummary?.totalGradePoints4))
    ? Number(baseSummary.totalGradePoints4)
    : (Number(baseSummary?.gpa4Exact) || 0) * baseGradedCr;
  const finalTotalCr = baseGradedCr + futureInfo.credits;
  const selectedTier =
    HONOR_TIERS.find((t) => t.key === targetTierKey) || HONOR_TIERS[1];

  const projectedNoRetakeGpa =
    finalTotalCr > 0 ? (basePts4 + futureInfo.points4) / finalTotalCr : 0;
  const maxRemainingGpa =
    finalTotalCr > 0 ? (basePts4 + futureInfo.credits * 4.0) / finalTotalCr : 0;
  const autoScope =
    futureInfo.credits > 0 && projectedNoRetakeGpa + 1e-12 < selectedTier.rawThreshold
      ? "graduation"
      : "current";
  const scope = futureInfo.credits > 0 ? userSelectedScope ?? autoScope : "current";

  const remainingCanCoverTier =
    scope === "current" &&
    futureInfo.credits > 0 &&
    maxRemainingGpa + 1e-12 >= selectedTier.rawThreshold;
  const neededAvgForRemaining = remainingCanCoverTier
    ? Math.max(0, (selectedTier.rawThreshold * finalTotalCr - basePts4) / futureInfo.credits)
    : null;

  const freeSlotCredits = useMemo(() => {
    const sems = roadmapEvaluation?.semesters;
    if (!Array.isArray(sems) || sems.length === 0) return 0;
    return sems.reduce(
      (sum, s) => sum + (!s.isSummer ? Number(s.tuition?.freeSlotCredits) || 0 : 0),
      0
    );
  }, [roadmapEvaluation]);

  const targetSemCode = useMemo(() => {
    return roadmapEvaluation?.semesters?.[0]?.semCode || "";
  }, [roadmapEvaluation]);

  const toggleExclude = (code) => {
    setExcludedCodes((prev) =>
      prev.includes(code) ? prev.filter((c) => c !== code) : [...prev, code]
    );
    setResult(null);
    setSelectedOptionIdx(0);
  };

  const handleRun = () => {
    const res = optimizeRetakeCombination({
      baseSummary,
      targetTierKey,
      excludedCodes,
      targetLetter,
      maxCredits: Math.max(0, Number(maxCredits) || 0),
      freeSlotCredits,
      futureCredits: scope === "graduation" ? futureInfo.credits : 0,
      futurePoints4: scope === "graduation" ? futureInfo.points4 : 0,
      tuitionConfig,
      semCode: targetSemCode,
    });
    setSelectedOptionIdx(0);
    setResult(res);
  };

  const options = Array.isArray(result?.options) ? result.options : [];
  const activeOption = options[selectedOptionIdx] || options[0] || result;

  return (
    <section className="panel stack optimizer-root" aria-label="Tối ưu học cải thiện và học lại">
      <div className="row-between">
        <div className="stack" style={{ gap: "0.2rem" }}>
          <div className="row" style={{ gap: "0.45rem" }}>
            <IconSparkles size={15} />
            <h2 className="scenario-title">Gợi ý tổ hợp cải thiện tối ưu</h2>
          </div>
          <p className="section-sub" style={{ margin: 0 }}>
            Tự động chọn tổ hợp ít tín chỉ nhất để đạt mốc GPA mục tiêu (theo làm tròn 0.01), ưu tiên môn tăng điểm cao.
          </p>
        </div>

        <span className="pill pill-info tabular">
          Suất trống 18 TC: {freeSlotCredits} TC
        </span>
      </div>

      <div className="optimizer-controls">
        <label className="field">
          <span>Mục tiêu xếp loại</span>
          <select
            className="bk-select bk-select-sm"
            aria-label="Mục tiêu xếp loại"
            value={targetTierKey}
            onChange={(e) => {
              setTargetTierKey(e.target.value);
              setResult(null);
              setSelectedOptionIdx(0);
            }}
          >
            {TIER_OPTIONS.map((t) => (
              <option key={t.key} value={t.key}>
                {t.label}
              </option>
            ))}
          </select>
        </label>

        <label className="field">
          <span>Điểm mục tiêu học lại</span>
          <select
            className="bk-select bk-select-sm"
            aria-label="Điểm mục tiêu học lại"
            value={targetLetter}
            onChange={(e) => {
              setTargetLetter(e.target.value);
              setResult(null);
              setSelectedOptionIdx(0);
            }}
          >
            <option value="A">A (4.0)</option>
            <option value="B+">B+ (3.5)</option>
          </select>
        </label>

        <label className="field">
          <span>Phạm vi tính</span>
          <select
            className="bk-select bk-select-sm"
            aria-label="Phạm vi tín chỉ tính tối ưu"
            value={scope}
            onChange={(e) => {
              setUserSelectedScope(e.target.value);
              setResult(null);
              setSelectedOptionIdx(0);
            }}
          >
            {futureInfo.credits > 0 && (
              <option value="graduation">
                Tốt nghiệp dự kiến ({finalTotalCr} TC)
              </option>
            )}
            <option value="current">Bảng điểm hiện tại ({baseGradedCr} TC)</option>
          </select>
        </label>

        <label className="field">
          <span>Số tín chỉ tối đa</span>
          <input
            type="number"
            min="1"
            max="60"
            className="input input-sm tabular"
            aria-label="Số tín chỉ học lại tối đa"
            value={maxCredits}
            onChange={(e) => {
              setMaxCredits(Math.max(1, Number(e.target.value) || 1));
              setResult(null);
              setSelectedOptionIdx(0);
            }}
          />
        </label>
      </div>

      {remainingCanCoverTier && neededAvgForRemaining !== null && (
        <div className="notice notice-info" role="status">
          Lưu ý: Bạn còn <strong>{futureInfo.credits} TC</strong> chưa học — đạt TB ≥{" "}
          <strong>{ceilTo2(neededAvgForRemaining).toFixed(2)}</strong> ở các môn còn lại là đủ mốc{" "}
          {selectedTier.name} (gốc ≥ {selectedTier.rawThreshold.toFixed(3)}) mà không cần cải thiện
          môn cũ.
        </div>
      )}

      {scope === "graduation" && futureInfo.credits > 0 && (
        <div className="muted" style={{ fontSize: "0.78rem" }}>
          Đang tính trên tổng <strong>{finalTotalCr} TC</strong> ({baseGradedCr} TC đã có điểm +{" "}
          {futureInfo.credits} TC{" "}
          {futureInfo.source === "roadmap"
            ? "theo lộ trình học kỳ"
            : futureInfo.source === "planned"
              ? "theo danh sách môn dự kiến"
              : "còn lại giả định đạt A"}
          ).
        </div>
      )}

      {candidates.length > 0 && (
        <div className="stack" style={{ gap: "0.4rem" }}>
          <span className="muted" style={{ fontSize: "0.78rem", fontWeight: 600 }}>
            Loại trừ môn không muốn học lại
          </span>
          <div className="row optimizer-chips">
            {candidates.map(({ course }) => {
              const code = String(course.maMonHoc || "").toUpperCase();
              const excluded = excludedCodes.includes(code);
              return (
                <button
                  key={code}
                  type="button"
                  className={`chip-btn ${excluded ? "is-excluded" : ""}`}
                  aria-pressed={excluded}
                  onClick={() => toggleExclude(code)}
                >
                  {excluded ? "Bỏ qua: " : ""}
                  {code} · {course.diemChu} ({course.soTinChi} TC)
                </button>
              );
            })}
          </div>
        </div>
      )}

      <div className="row">
        <button type="button" className="btn btn-primary btn-sm" onClick={handleRun}>
          <IconSparkles size={14} />
          Gợi ý tổ hợp tối ưu
        </button>
      </div>

      {result && activeOption && (
        <div
          className="optimizer-result stack"
          role="region"
          aria-label="Kết quả gợi ý cải thiện"
        >
          {options.length > 1 && (
            <div className="optimizer-options-grid" role="group" aria-label="Các phương án gợi ý">
              {options.map((opt, idx) => {
                const isSelected =
                  idx === selectedOptionIdx || (!options[selectedOptionIdx] && idx === 0);
                return (
                  <button
                    key={opt.id || idx}
                    type="button"
                    className={`btn optimizer-option-card ${isSelected ? "is-selected" : ""}`}
                    aria-pressed={isSelected}
                    onClick={() => setSelectedOptionIdx(idx)}
                  >
                    <div className="optimizer-option-head">
                      <strong>{opt.label}</strong>
                      <div className="optimizer-option-badges">
                        {opt.exceedsRetakeLimit && (
                          <span className="pill pill-warn">Vượt 5%</span>
                        )}
                        {isSelected && <span className="pill pill-success">Đang chọn</span>}
                      </div>
                    </div>
                    <span className="optimizer-option-meta mono">
                      {opt.courseCount} môn · {opt.totalCredits} TC
                    </span>
                    <span className="optimizer-option-gpa mono">
                      GPA {opt.projectedGpa4Exact.toFixed(4)} ({opt.projectedGpa4Round2.toFixed(2)}) · +
                      {formatVnd(opt.estimatedExtraTuition)}
                    </span>
                    <span className="muted optimizer-option-desc">{opt.description}</span>
                  </button>
                );
              })}
            </div>
          )}

          <div className="row-between">
            <div className="row" style={{ gap: "0.45rem" }}>
              <span
                className={`pill ${result.achievable ? "pill-success" : "pill-danger"}`}
              >
                {result.achievable
                  ? "Có thể đạt mục tiêu"
                  : "Không đạt được với giới hạn hiện tại"}
              </span>
              {activeOption.exceedsRetakeLimit && (
                <span className="pill pill-warn">Vượt 5% học lại</span>
              )}
            </div>

            {activeOption.selectedCourses.length > 0 && (
              <button
                type="button"
                className="btn btn-primary btn-sm"
                onClick={() => onApplyRetakes?.(activeOption.selectedCourses)}
              >
                <IconCheck size={14} />
                Áp dụng vào kịch bản
              </button>
            )}
          </div>

          <div className="optimizer-metrics">
            <div className="optimizer-metric">
              <span className="muted">Tổng TC chọn</span>
              <strong className="mono">{activeOption.totalCredits} TC</strong>
            </div>
            <div className="optimizer-metric">
              <span className="muted">GPA dự kiến</span>
              <strong className="mono">
                {activeOption.projectedGpa4Exact.toFixed(4)}
                <span className="muted" style={{ fontWeight: 400 }}>
                  {" "}
                  · Làm tròn 0.01: {activeOption.projectedGpa4Round2.toFixed(2)}
                </span>
              </strong>
              <span className="muted" style={{ fontSize: "0.72rem" }}>
                Mốc đạt: ≥ {result.targetTier.rawThreshold.toFixed(3)} →{" "}
                {result.targetTier.displayThreshold.toFixed(2)}
              </span>
            </div>
            <div className="optimizer-metric">
              <span className="muted">Học phí phát sinh ước tính</span>
              <strong className="mono">{formatVnd(activeOption.estimatedExtraTuition)}</strong>
              <span className="muted" style={{ fontSize: "0.72rem" }}>
                Dùng {activeOption.freeSlotCreditsUsed} TC trống · trả phí {activeOption.paidCredits} TC
              </span>
            </div>
          </div>

          {result.tb436Warning && (
            <div className="sem-alert is-warn">
              <IconAlertTriangle size={14} />
              <span>
                Lưu ý TB 436: từ HK3 2026–2027 (mã 20263), điểm lần học cuối cùng sẽ ghi đè điểm cũ
                kể cả khi thấp hơn.
              </span>
            </div>
          )}

          {activeOption.selectedCourses.length > 0 ? (
            <div className="optimizer-list">
              {activeOption.selectedCourses.map((c) => (
                <div key={c.maMonHoc} className="optimizer-item">
                  <div>
                    <strong>{c.maMonHoc}</strong>{" "}
                    <span className="muted">{c.tenMonHoc}</span>
                  </div>
                  <div className="row mono" style={{ gap: "0.45rem", fontSize: "0.8rem" }}>
                    <span>{c.soTinChi} TC</span>
                    <span>
                      {c.currentLetter} -&gt; <strong>{c.targetLetter}</strong>
                    </span>
                    <span className="pill pill-success">+{c.gainPoints4.toFixed(1)}</span>
                  </div>
                </div>
              ))}
            </div>
          ) : result.achievable ? (
            <p className="muted" style={{ margin: 0, fontSize: "0.82rem" }}>
              GPA{" "}
              {scope === "graduation" ? "dự kiến tốt nghiệp" : "hiện tại"} đã đạt mốc mục tiêu mà
              không cần học lại thêm môn nào.
            </p>
          ) : null}
        </div>
      )}
    </section>
  );
}
