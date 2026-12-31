import React from "react";
import { formatSemesterLabel } from "@bksc/core";
import { formatVnd } from "./ScenarioComparison.jsx";
import { GradeChip } from "./VisualWidgets.jsx";
import { IconAlertTriangle, IconCalendar, IconCheck } from "./Icons.jsx";

const OVERALL_STATUS_META = {
  failed: { label: "Có môn chưa đạt", pillClass: "pill-danger" },
  below: { label: "Thấp hơn kỳ vọng", pillClass: "pill-warn" },
  exceeded: { label: "Vượt kỳ vọng", pillClass: "pill-success" },
  met: { label: "Đạt kỳ vọng", pillClass: "pill-info" },
};

const ITEM_STATUS_META = {
  exceeded: { label: "Vượt kỳ vọng", pillClass: "pill-success" },
  met: { label: "Đạt", pillClass: "pill-info" },
  below: { label: "Thấp hơn", pillClass: "pill-warn" },
  failed: { label: "Chưa đạt", pillClass: "pill-danger" },
  pending: { label: "Chờ điểm", pillClass: "pill-neutral" },
  unmatched_placeholder: { label: "Đã qua kỳ", pillClass: "pill-neutral" },
};

function isSuggestionActionable(sug) {
  if (!sug || sug.feasible === false) return false;
  if (sug.type === "optimize_retakes") return true;
  return Array.isArray(sug.nextSemesters);
}

function pickPrimarySuggestionId(reconciliation) {
  const suggestions = Array.isArray(reconciliation?.suggestions)
    ? reconciliation.suggestions
    : [];
  const actionable = suggestions.filter(isSuggestionActionable);
  if (actionable.length === 0) return null;

  const findByType = (type) => actionable.find((s) => s.type === type);
  const status = reconciliation?.overallStatus;

  if (status === "failed") {
    return (
      findByType("schedule_retakes")?.id ||
      findByType("boost_future_grades")?.id ||
      findByType("optimize_retakes")?.id ||
      findByType("settle_clean")?.id ||
      actionable[0].id
    );
  }
  if (status === "below") {
    if (reconciliation?.stillMeetsTargetTier) {
      return findByType("settle_clean")?.id || actionable[0].id;
    }
    return (
      findByType("boost_future_grades")?.id ||
      findByType("optimize_retakes")?.id ||
      findByType("settle_clean")?.id ||
      actionable[0].id
    );
  }
  return findByType("settle_clean")?.id || actionable[0].id;
}

export function RoadmapReconcileCard({
  reconciliation,
  onApplySemesters,
  onApplyRetakeOptimization,
  onOpenOptimizer,
}) {
  if (!reconciliation?.hasReconcilableSemesters) {
    return null;
  }

  const overallMeta =
    OVERALL_STATUS_META[reconciliation.overallStatus] || OVERALL_STATUS_META.met;
  const semesters = Array.isArray(reconciliation.reconciledSemesters)
    ? reconciliation.reconciledSemesters
    : [];
  const suggestions = Array.isArray(reconciliation.suggestions)
    ? reconciliation.suggestions
    : [];
  const primarySuggestionId = pickPrimarySuggestionId(reconciliation);

  return (
    <section
      className="panel stack reconcile-card"
      aria-label="Đối soát lộ trình thực tế"
    >
      <div className="row-between reconcile-head">
        <div className="row" style={{ gap: "0.45rem" }}>
          <IconCalendar size={15} />
          <h2 className="scenario-title">Đối soát lộ trình thực tế</h2>
          <span className={`pill ${overallMeta.pillClass}`}>{overallMeta.label}</span>
        </div>
        <span className="muted mono tabular" style={{ fontSize: "0.78rem" }}>
          {semesters.length} học kỳ có điểm
        </span>
      </div>

      {reconciliation.targetTier && (
        <div className="row reconcile-target-summary" style={{ gap: "0.45rem" }}>
          <span className="muted" style={{ fontSize: "0.82rem" }}>
            Mục tiêu theo lộ trình:{" "}
            <strong style={{ color: "var(--text)" }}>
              {reconciliation.targetTier.name}
            </strong>{" "}
            (
            <span className="mono tabular">
              ≥ {reconciliation.targetTier.displayThreshold.toFixed(2)} · gốc ≥{" "}
              {reconciliation.targetTier.rawThreshold.toFixed(3)}
            </span>
            )
          </span>
          <span
            className={`pill ${
              reconciliation.stillMeetsTargetTier ? "pill-success" : "pill-warn"
            }`}
          >
            {reconciliation.stillMeetsTargetTier
              ? "Vẫn đạt mục tiêu"
              : "Chưa giữ vững mục tiêu"}
          </span>
        </div>
      )}

      {reconciliation.overallStatus === "failed" &&
        reconciliation.failedItems?.length > 0 && (
          <div className="sem-alert is-error" role="alert">
            <IconAlertTriangle size={14} />
            <span>
              Có <strong>{reconciliation.failedItems.length}</strong> môn chưa đạt: làm
              tăng tỷ lệ học lại theo trần <strong>5%</strong> và có thể mất điều kiện{" "}
              <strong>Huy chương vàng</strong>.
            </span>
          </div>
        )}

      <div className="stack reconcile-sem-list" style={{ gap: "0.65rem" }}>
        {semesters.map((sem) => {
          const hasGpaComparison =
            typeof sem.plannedSemGpa4 === "number" &&
            typeof sem.actualSemGpa4 === "number";
          const deltaText =
            typeof sem.deltaSemGpa4 === "number"
              ? ` (${sem.deltaSemGpa4 >= 0 ? "+" : ""}${sem.deltaSemGpa4.toFixed(2)})`
              : "";
          const unmatchedCodes = (sem.unmatchedActualCourses || [])
            .map((c) => c.maMonHoc || c.code)
            .filter(Boolean);

          return (
            <div key={sem.semCode} className="reconcile-sem">
              <div className="reconcile-sem-head">
                <div className="row" style={{ gap: "0.4rem" }}>
                  <strong className="mono" style={{ fontSize: "0.88rem" }}>
                    {formatSemesterLabel(sem.semCode)}
                  </strong>
                  {sem.isPartiallyGraded && (
                    <span className="pill pill-warn">Ra điểm một phần</span>
                  )}
                </div>

                {hasGpaComparison && (
                  <span className="mono tabular reconcile-sem-gpa">
                    Dự kiến {sem.plannedSemGpa4.toFixed(2)} → Thực tế{" "}
                    {sem.actualSemGpa4.toFixed(2)}
                    {deltaText}
                  </span>
                )}
              </div>

              <div className="reconcile-course-list">
                {(sem.items || []).map((item, idx) => {
                  const statusMeta =
                    ITEM_STATUS_META[item.status] || ITEM_STATUS_META.pending;
                  const isQd1259Fail =
                    item.status === "failed" &&
                    item.isGraduation &&
                    (item.actualLetter === "D" || item.actualLetter === "D+");

                  return (
                    <div
                      key={`${sem.semCode}_${item.code || idx}_${idx}`}
                      className="reconcile-course-row"
                    >
                      <div className="reconcile-course-info">
                        {item.code && <strong className="mono">{item.code}</strong>}
                        <span className="muted">
                          {item.name || item.code || "Môn dự kiến"}
                        </span>
                        {item.credits > 0 && (
                          <span className="muted mono tabular">{item.credits} TC</span>
                        )}
                        {isQd1259Fail && (
                          <span className="muted" style={{ fontSize: "0.74rem" }}>
                            (QĐ 1259 Khoản 14.2: môn tốt nghiệp yêu cầu tối thiểu C)
                          </span>
                        )}
                      </div>

                      <div className="reconcile-course-grades">
                        <GradeChip letter={item.plannedLetter} />
                        <span className="muted" aria-hidden="true">
                          →
                        </span>
                        {item.actualLetter ? (
                          <GradeChip letter={item.actualLetter} />
                        ) : (
                          <span className="muted" style={{ fontSize: "0.78rem" }}>
                            Chờ điểm
                          </span>
                        )}
                        <span
                          className={`pill ${statusMeta.pillClass}`}
                          title={
                            isQd1259Fail
                              ? "Không đạt theo QĐ 1259 Khoản 14.2 (môn tốt nghiệp yêu cầu tối thiểu điểm C)"
                              : undefined
                          }
                        >
                          {statusMeta.label}
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>

              {unmatchedCodes.length > 0 && (
                <div className="muted" style={{ fontSize: "0.77rem" }}>
                  Môn thật ngoài kế hoạch kỳ này:{" "}
                  <span className="mono">{unmatchedCodes.join(", ")}</span>
                </div>
              )}
            </div>
          );
        })}
      </div>

      {suggestions.length > 0 && (
        <div className="reconcile-suggestions stack" style={{ gap: "0.55rem" }}>
          <strong style={{ fontSize: "0.86rem" }}>Phương án gợi ý hỗ trợ</strong>

          <div className="stack" style={{ gap: "0.5rem" }}>
            {suggestions.map((sug) => {
              const isPrimary = sug.id === primarySuggestionId;
              const isOptimize = sug.type === "optimize_retakes";
              const canApply = isOptimize
                ? Boolean(sug.feasible) &&
                  Array.isArray(sug.selectedCourses) &&
                  sug.selectedCourses.length > 0
                : Boolean(sug.feasible) && Array.isArray(sug.nextSemesters);
              const showGoldMedalReasons =
                (sug.willBeOverdue || sug.willExceedRetakeLimit) &&
                Array.isArray(sug.goldMedalReasons) &&
                sug.goldMedalReasons.length > 0;

              return (
                <div
                  key={sug.id}
                  className={`reconcile-suggestion-card ${isPrimary ? "is-primary" : ""}`}
                >
                  <div className="row-between" style={{ gap: "0.45rem" }}>
                    <strong style={{ fontSize: "0.85rem" }}>{sug.title}</strong>
                    <div className="row" style={{ gap: "0.3rem" }}>
                      {sug.feasible === false && (
                        <span className="pill pill-warn">Cần kết hợp cải thiện</span>
                      )}
                      {sug.willBeOverdue && (
                        <span className="pill pill-warn">Quá hạn</span>
                      )}
                      {(sug.willExceedRetakeLimit || sug.exceedsRetakeLimit) && (
                        <span className="pill pill-danger">Vượt trần 5%</span>
                      )}
                    </div>
                  </div>

                  {sug.description && (
                    <p className="reconcile-sug-desc">{sug.description}</p>
                  )}

                  {sug.impactSummary && (
                    <div className="muted" style={{ fontSize: "0.78rem" }}>
                      {sug.impactSummary}
                    </div>
                  )}

                  <div className="reconcile-sug-metrics">
                    {typeof sug.projectedGpa4Round2 === "number" && (
                      <span>
                        GPA cuối:{" "}
                        <strong className="mono tabular">
                          {sug.projectedGpa4Round2.toFixed(2)}
                        </strong>
                      </span>
                    )}
                    {typeof sug.totalTuition === "number" ? (
                      <span>
                        Học phí:{" "}
                        <strong className="mono tabular">
                          {formatVnd(sug.totalTuition)}
                        </strong>
                      </span>
                    ) : (
                      typeof sug.estimatedExtraTuition === "number" && (
                        <span>
                          Học phí cải thiện ước tính:{" "}
                          <strong className="mono tabular">
                            {formatVnd(sug.estimatedExtraTuition)}
                          </strong>
                        </span>
                      )
                    )}
                    {typeof sug.extraTuition === "number" && (
                      <span>
                        Phát sinh:{" "}
                        <strong className="mono tabular">
                          {formatVnd(sug.extraTuition)}
                        </strong>
                      </span>
                    )}
                    {typeof sug.requiredFutureGpa4 === "number" && (
                      <span>
                        GPA tương lai cần đạt:{" "}
                        <strong className="mono tabular">
                          {Math.max(0, sug.requiredFutureGpa4).toFixed(2)}
                        </strong>
                      </span>
                    )}
                  </div>

                  {showGoldMedalReasons && (
                    <div className="muted" style={{ fontSize: "0.76rem" }}>
                      Huy chương vàng: {sug.goldMedalReasons.join("; ")}
                    </div>
                  )}

                  <div className="reconcile-suggestion-actions">
                    {isOptimize ? (
                      <>
                        <button
                          type="button"
                          className={`btn btn-sm ${isPrimary ? "btn-primary" : ""}`}
                          aria-label={`Áp dụng: ${sug.title}`}
                          disabled={!canApply}
                          onClick={() => onApplyRetakeOptimization?.(sug)}
                        >
                          <IconCheck size={14} />
                          Áp dụng phương án
                        </button>
                        {onOpenOptimizer && (
                          <button
                            type="button"
                            className="btn btn-sm btn-quiet"
                            onClick={() => onOpenOptimizer()}
                          >
                            Mở tối ưu cải thiện
                          </button>
                        )}
                      </>
                    ) : (
                      <button
                        type="button"
                        className={`btn btn-sm ${isPrimary ? "btn-primary" : ""}`}
                        aria-label={
                          canApply
                            ? `Áp dụng: ${sug.title}`
                            : `Không thể áp dụng: ${sug.title}`
                        }
                        disabled={!canApply}
                        onClick={() => onApplySemesters?.(sug.nextSemesters, sug)}
                      >
                        <IconCheck size={14} />
                        {canApply ? "Áp dụng phương án" : "Không khả thi"}
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </section>
  );
}
