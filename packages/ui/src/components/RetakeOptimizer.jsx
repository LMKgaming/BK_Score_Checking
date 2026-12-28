import React, { useMemo, useState } from "react";
import {
  optimizeRetakeCombination,
  rankRetakeCandidates,
} from "@bksc/core";
import { formatVnd } from "./ScenarioComparison.jsx";
import { IconAlertTriangle, IconCheck, IconSparkles } from "./Icons.jsx";

const TIER_OPTIONS = [
  { key: "excellent", label: "Xuất sắc 3.60" },
  { key: "very_good", label: "Giỏi 3.20" },
  { key: "good", label: "Khá 2.50" },
];

export function RetakeOptimizer({
  baseSummary = {},
  tuitionConfig = {},
  roadmapEvaluation = null,
  onApplyRetakes,
}) {
  const [targetTierKey, setTargetTierKey] = useState("very_good");
  const [targetLetter, setTargetLetter] = useState("A");
  const [maxCredits, setMaxCredits] = useState(18);
  const [excludedCodes, setExcludedCodes] = useState([]);
  const [result, setResult] = useState(null);
  const [selectedOptionIdx, setSelectedOptionIdx] = useState(0);

  const candidates = useMemo(
    () => rankRetakeCandidates(baseSummary?.dedupedCourses),
    [baseSummary?.dedupedCourses]
  );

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
            Tự động chọn tổ hợp ít tín chỉ nhất để đạt mốc GPA mục tiêu, ưu tiên môn tăng điểm cao.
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
                  · Xét TN: {activeOption.projectedGpa4Round2.toFixed(2)}
                </span>
              </strong>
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
              GPA hiện tại đã đạt mốc mục tiêu mà không cần học lại thêm môn nào.
            </p>
          ) : null}
        </div>
      )}
    </section>
  );
}
