import React from "react";
import { motion } from "motion/react";
import { ceilTo2, score10ToLetter } from "@bksc/core";
import { EASE_OUT, NumberTicker } from "../components/MotionPrimitives.jsx";
import {
  CreditRing,
  GpaArcGauge,
  GradeChip,
  GradeDistribution,
} from "../components/VisualWidgets.jsx";
import { GpaTrendChart } from "../components/GpaTrendChart.jsx";
import { MilestonesCard } from "../components/MilestonesCard.jsx";
import { IconChevronDown } from "../components/Icons.jsx";

function getCurrentStanding(gpa4Round2, gradedCredits = 0) {
  if ((Number(gradedCredits) || 0) <= 0) {
    return { label: "Chưa có điểm", cls: "standing-mid" };
  }
  if (gpa4Round2 >= 3.6) return { label: "Xuất sắc", cls: "standing-exc" };
  if (gpa4Round2 >= 3.2) return { label: "Giỏi", cls: "standing-good" };
  if (gpa4Round2 >= 2.5) return { label: "Khá", cls: "standing-fair" };
  if (gpa4Round2 >= 2.0) return { label: "Trung bình", cls: "standing-mid" };
  return { label: "Cần cố gắng", cls: "standing-low" };
}

function getSmartAdvice(tier, currentGpa4) {
  if (tier.status === "impossible_without_retake") {
    return tier.retakeHint || "Cần học cải thiện hoặc thêm tín chỉ.";
  }
  if (tier.status === "achievable") {
    if (tier.requiredAvgGpa4 > currentGpa4 + 0.005) {
      return "Cần đạt cao hơn mức điểm hiện tại.";
    }
    if (tier.requiredAvgGpa4 <= 2.5) {
      return "Rất an toàn nếu giữ phong độ.";
    }
    return "Duy trì mức điểm hiện tại.";
  }
  return "Đã đảm bảo chắc chắn.";
}

export function OverviewTab({
  profile = null,
  summary,
  predictions,
  mergeEarlyEnabled,
  scholarshipSemesters = [],
  projectedSemesters = [],
  ctdtBlocks = [],
  transcriptCourses = [],
  socialWork = null,
}) {
  const hasGraded = (Number(summary.gradedCredits) || 0) > 0;
  const standing = getCurrentStanding(summary.gpa4Round2, summary.gradedCredits);
  const avgLetter = hasGraded ? score10ToLetter(summary.gpa10Exact) : "—";
  const maxRetakeCredits = Math.max(0.1, summary.requiredCredits * 0.05);
  const retakeFillPct = Math.min(100, Math.round((summary.retakeCredits / maxRetakeCredits) * 100));
  const passedCredits = summary.passedGradedCredits ?? summary.gradedCredits;
  const failedCredits = summary.failedCredits || 0;

  const metaParts = [
    profile?.currentSemesterTitle || "",
    profile?.lastUpdated ? `Cập nhật ${profile.lastUpdated}` : "",
  ].filter(Boolean);

  const retakeTooltip =
    "Học cải thiện môn đã đạt không tính vào mức 5%. Chỉ học lại môn không đạt mới bị tính, trừ môn tự chọn rớt bỏ.";

  return (
    <div className="bento-stack">
      {metaParts.length > 0 && (
        <div className="overview-meta muted">{metaParts.join(" · ")}</div>
      )}

      {mergeEarlyEnabled && summary.mergedEarlyCount > 0 && (
        <div className="notice notice-info">
          Đang tính kèm <strong>{summary.mergedEarlyCount}</strong> môn điểm mới · {summary.mergedEarlyCredits} TC.
        </div>
      )}

      {summary.exceedsRetakeLimit && (
        <div className="notice notice-warn" role="alert">
          Bạn đang có <strong>{summary.retakeCredits} TC</strong> học lại môn không đạt, chiếm {(summary.retakeRatio * 100).toFixed(1)}% tổng {summary.requiredCredits} TC — vượt mức 5%, có thể bị hạ bậc bằng Xuất sắc hoặc Giỏi.
        </div>
      )}

      {/* Row 1: Asymmetric Bento KPI Grid */}
      <div className="bento-row-top">
        <div className="bento-hero">
          <div className="bento-hero-copy">
            <div className="row" style={{ gap: "0.5rem" }}>
              <span className="hero-eyebrow">GPA tích lũy · Hệ 4</span>
              <span className={`hero-standing ${standing.cls}`}>{standing.label}</span>
            </div>
            <div className="hero-gpa mono">
              <NumberTicker value={summary.gpa4Exact} decimals={4} />
            </div>
            <div className="hero-sub mono">
              Xét tốt nghiệp: <strong>{summary.gpa4Round2.toFixed(2)}</strong> · MyBK:{" "}
              {summary.gpa4Round1.toFixed(1)}
            </div>
          </div>
          <GpaArcGauge value={summary.gpa4Exact} max={4} />
        </div>

        <div className="bento-card bento-credit">
          <div className="bento-credit-inner">
            <div>
              <span className="bento-label">Tín chỉ tích lũy</span>
              <div className="bento-num mono">
                {summary.earnedCredits}
                <span className="bento-denom">/{summary.requiredCredits}</span>
              </div>
              <div className="bento-sub">
                {passedCredits} đạt · {summary.exemptCredits} miễn
                {failedCredits > 0 && (
                  <>
                    {" · "}
                    <span className="nowrap">{failedCredits} chưa đạt</span>
                  </>
                )}
                {" · "}
                <span className="nowrap">còn {summary.remainingCredits} TC</span>
              </div>
            </div>
            <CreditRing earned={summary.earnedCredits} required={summary.requiredCredits} />
          </div>
        </div>

        <div className="bento-card bento-compact">
          <div className="row-between" style={{ alignItems: "flex-start" }}>
            <span className="bento-label">Hệ 10</span>
            <GradeChip letter={avgLetter} />
          </div>
          <div className="bento-num mono">
            <NumberTicker value={summary.gpa10Exact} decimals={4} />
          </div>
          <div className="bento-sub mono">Làm tròn: {summary.gpa10Round2.toFixed(2)}</div>
        </div>

        <div className="bento-card bento-compact" title={retakeTooltip}>
          <span className="bento-label">Tỉ lệ học lại</span>
          <div className="bento-num mono">{(summary.retakeRatio * 100).toFixed(1)}%</div>
          <div className="mini-cap-bar" aria-hidden="true">
            <motion.span
              className={`mini-cap-fill ${summary.exceedsRetakeLimit ? "fill-danger" : "fill-ok"}`}
              style={{ inlineSize: `${retakeFillPct}%`, transformOrigin: "left center" }}
              initial={{ scaleX: 0 }}
              animate={{ scaleX: 1 }}
              transition={{ duration: 0.65, ease: EASE_OUT }}
            />
          </div>
          <div className="bento-sub">
            <span className="nowrap mono">
              {summary.retakeCredits} / {maxRetakeCredits.toFixed(1)} TC · trần 5%
            </span>
            {(summary.improvementCredits || 0) > 0 && (
              <span style={{ display: "block" }}>
                Cải thiện: {summary.improvementCredits} TC · không tính trần
              </span>
            )}
            {(summary.failedElectiveCredits || 0) > 0 && (
              <span style={{ display: "block" }}>
                Tự chọn bỏ: {summary.failedElectiveCredits} TC
              </span>
            )}
          </div>
        </div>
      </div>

      {/* Row 2: Visual Honors Bullet Bars + Trend & Distribution */}
      <div className="bento-row-main">
        <section className="bento-card">
          <div className="section-head">
            <div>
              <h2>Xếp loại tốt nghiệp</h2>
              <p className="section-sub">
                Theo quy định làm tròn 0.01 (TB 280/TB-ĐHBK-ĐT), tính cho {summary.remainingCredits} tín chỉ còn lại.
              </p>
            </div>
          </div>

          <div className="tier-list">
            {predictions.map((t) => {
              const barPct = Math.min(100, Math.max(0, (summary.gpa4Exact / 4.0) * 100));
              const maxPct = Math.min(100, Math.max(0, (t.maxAchievableGpa4 / 4.0) * 100));
              const markerPct = Math.min(100, Math.max(0, (t.rawThreshold / 4.0) * 100));

              return (
                <div key={t.key} className="tier-row">
                  <div className="tier-row-head">
                    <div className="row" style={{ gap: "0.5rem" }}>
                      <strong className="tier-name">{t.name}</strong>
                      <span
                        className="mono muted nowrap"
                        title={`Điểm hệ 4 làm tròn 0.01 theo TB 280/TB-ĐHBK-ĐT: cần tối thiểu ${t.rawThreshold.toFixed(3)} để làm tròn thành ${t.displayThreshold.toFixed(2)}`}
                      >
                        ≥ {t.displayThreshold.toFixed(2)}{" "}
                        <span className="tier-raw-threshold">(gốc ≥ {t.rawThreshold.toFixed(3)})</span>
                      </span>
                      {t.demotionWarning && (
                        <span className="pill pill-warn">Nguy cơ hạ bậc</span>
                      )}
                    </div>

                    <div className="row" style={{ gap: "0.65rem" }}>
                      {t.status === "guaranteed" ? (
                        <span className="status-inline status-success">
                          <span className="status-dot" aria-hidden="true" />
                          Đã đạt
                        </span>
                      ) : t.status === "achievable" ? (
                        <span className="status-inline status-info">
                          <span className="status-dot" aria-hidden="true" />
                          Đạt được
                        </span>
                      ) : (
                        <span className="status-inline status-danger">
                          <span className="status-dot" aria-hidden="true" />
                          Cần cải thiện
                        </span>
                      )}

                      <span className="tier-target mono nowrap">
                        {t.status === "guaranteed"
                          ? "Đã vượt mốc"
                          : t.status === "achievable"
                            ? `TB ≥ ${ceilTo2(t.requiredAvgGpa4).toFixed(2)}`
                            : `Tối đa ${t.maxAchievableGpa4.toFixed(4)}`}
                      </span>
                    </div>
                  </div>

                  <div className="tier-track" aria-hidden="true">
                    <span className="tier-track-max" style={{ inlineSize: `${maxPct.toFixed(2)}%` }} />
                    <motion.span
                      className={`tier-track-cur ${
                        t.status === "guaranteed"
                          ? "bg-success"
                          : t.status === "achievable"
                            ? "bg-accent"
                            : "bg-danger"
                      }`}
                      style={{ inlineSize: `${barPct.toFixed(2)}%`, transformOrigin: "left center" }}
                      initial={{ scaleX: 0 }}
                      animate={{ scaleX: 1 }}
                      transition={{ duration: 0.65, ease: EASE_OUT }}
                    />
                    <span className="tier-marker" style={{ insetInlineStart: `${markerPct.toFixed(2)}%` }} />
                  </div>

                  <p className="tier-hint">{getSmartAdvice(t, summary.gpa4Exact)}</p>
                </div>
              );
            })}
          </div>

          <details className="bk-disclosure">
            <summary>
              <span>Cách tính &amp; quy định áp dụng</span>
              <IconChevronDown size={14} />
            </summary>
            <ul>
              <li>
                <strong>Làm tròn 0.01</strong> theo TB 280/TB-ĐHBK-ĐT, áp dụng từ HK1 2026–2027 và đợt
                tốt nghiệp 04/2027: cần tối thiểu 3.595 lên 3.60 cho Xuất sắc, 3.195 lên 3.20 cho Giỏi,
                2.495 lên 2.50 cho Khá, 1.995 lên 2.00 cho Trung bình.
              </li>
              <li>
                <strong>Học cải thiện ≠ Học lại</strong> theo{" "}
                <a
                  href="https://mybk.hcmut.edu.vn/bksi/vi/blog/cac-cau-hoi-lien-quan-den-tot-nghiep"
                  target="_blank"
                  rel="noreferrer"
                >
                  hướng dẫn tốt nghiệp ĐHBK
                </a>
                : cải thiện môn đã đạt không tính vào ngưỡng 5% hạ bậc; chỉ học lại môn không đạt mới
                bị tính, trừ môn tự chọn rớt rồi học môn khác thay thế.
              </li>
              <li>
                <strong>Điểm lần học cuối</strong> theo TB 436/TB-ĐHBK ngày 13/11/2026: từ HK3
                2026–2027 mã <code>20263</code>, môn học nhiều lần lấy điểm lần cuối cùng. Huy chương
                và cúp toàn năng xét đợt tháng 11 từ 11/2027, chỉ tính hoàn thành sau HK2 và không
                tính HK hè.
              </li>
            </ul>
          </details>
        </section>

        <div className="bento-side-stack">
          <section className="bento-card">
            <div className="section-head">
              <h2>Xu hướng GPA</h2>
              <p className="section-sub">Học kỳ &amp; tích lũy</p>
            </div>
            <GpaTrendChart
              semesters={scholarshipSemesters}
              projectedSemesters={projectedSemesters}
            />
          </section>

          <section className="bento-card">
            <div className="section-head">
              <h2>Phân bố điểm chữ</h2>
              <p className="section-sub">{summary.dedupedCourses?.length || 0} môn tính điểm</p>
            </div>
            <GradeDistribution courses={summary.dedupedCourses} />
          </section>
        </div>
      </div>

      {/* Row 3: Graduation Milestones & Unlock Gates */}
      <MilestonesCard
        key={profile?.mssv || "anon"}
        profile={profile}
        gpaSummary={summary}
        ctdtBlocks={ctdtBlocks}
        transcriptCourses={transcriptCourses}
        socialWork={socialWork}
      />
    </div>
  );
}
