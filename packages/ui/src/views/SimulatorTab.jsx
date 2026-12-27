import React, { useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import {
  HCMUT_CURRICULUM_CATALOG_URL,
  LETTER_OPTIONS,
  LETTER_TO_GPA4,
  buildAutoPlannedCourses,
  rankRetakeCandidates,
  simulateScenario,
} from "@bksc/core";
import { EASE_OUT, NumberTicker } from "../components/MotionPrimitives.jsx";
import { DataTable } from "../components/DataTable.jsx";
import { GradeChip } from "../components/VisualWidgets.jsx";
import {
  IconChevronDown,
  IconDownload,
  IconPlus,
  IconRotateCcw,
  IconSave,
  IconTrash,
  IconUpload,
} from "../components/Icons.jsx";

function getStorageKey(studentId) {
  return `bksc_simulator_scenario_v2_${studentId || "anon"}`;
}

function loadSavedScenario(storageKey) {
  try {
    const raw = localStorage.getItem(storageKey);
    if (!raw) return { plannedCourses: [], retakeOverrides: [] };
    const parsed = JSON.parse(raw);
    return {
      plannedCourses: Array.isArray(parsed?.plannedCourses) ? parsed.plannedCourses : [],
      retakeOverrides: Array.isArray(parsed?.retakeOverrides) ? parsed.retakeOverrides : [],
    };
  } catch {
    return { plannedCourses: [], retakeOverrides: [] };
  }
}

function pickStickyMilestone(predictions) {
  if (!Array.isArray(predictions) || predictions.length === 0) return null;
  const highestAchieved = predictions.find((t) => t.status === "guaranteed");
  const exc = predictions.find((t) => t.key === "excellent");
  if (exc?.status === "guaranteed") {
    return { primary: exc, secondary: null, mode: "achieved" };
  }
  if (exc?.status === "achievable") {
    return { primary: exc, secondary: null, mode: "achievable" };
  }
  const nextAchievable = predictions.find((t) => t.status === "achievable");
  if (highestAchieved) {
    return { primary: highestAchieved, secondary: exc, mode: "achieved" };
  }
  if (nextAchievable) {
    return { primary: nextAchievable, secondary: exc, mode: "achievable" };
  }
  return { primary: exc, secondary: null, mode: "impossible" };
}

export function SimulatorTab({ studentId = "anon", profile, baseSummary, ctdtBlocks }) {
  const storageKey = getStorageKey(studentId);
  const initial = useMemo(() => loadSavedScenario(storageKey), [storageKey]);
  const [plannedCourses, setPlannedCourses] = useState(initial.plannedCourses);
  const [retakeOverrides, setRetakeOverrides] = useState(initial.retakeOverrides);
  const [statusMsg, setStatusMsg] = useState("");
  const [defaultLetter, setDefaultLetter] = useState("A");
  const [selectedBlockId, setSelectedBlockId] = useState("ALL");
  const [searchQuery, setSearchQuery] = useState("");
  const fileInputRef = useRef(null);

  const failedCourseCodes = useMemo(() => {
    const set = new Set();
    for (const c of baseSummary.dedupedCourses || []) {
      if (c.diemChu === "F" || c.gpa4 === 0 || c.hasFailedAttempt) {
        if (c.diemChu === "F" || c.gpa4 === 0) {
          set.add(String(c.maMonHoc || "").toUpperCase());
        }
      }
    }
    return set;
  }, [baseSummary.dedupedCourses]);

  const plannedCodeSet = useMemo(() => {
    const set = new Set();
    for (const p of plannedCourses) {
      if (p.code) set.add(String(p.code).toUpperCase());
    }
    return set;
  }, [plannedCourses]);

  const candidates = useMemo(
    () => rankRetakeCandidates(baseSummary.dedupedCourses),
    [baseSummary.dedupedCourses]
  );

  const unfinishedBlocks = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return (Array.isArray(ctdtBlocks) ? ctdtBlocks : [])
      .filter((b) => !b.completed && (selectedBlockId === "ALL" || String(b.id) === String(selectedBlockId)))
      .map((b) => {
        const missing = Math.max(0, (Number(b.requiredCredits) || 0) - (Number(b.earnedCredits) || 0));
        const eligibleCourses = (Array.isArray(b.courses) ? b.courses : []).filter((c) => {
          const code = String(c.maMonHoc || "").toUpperCase();
          if (c.passed || c.temporaryPass || (Number(c.soTinChi) || 0) <= 0) return false;
          if (failedCourseCodes.has(code) || String(c.diemChu || "").toUpperCase() === "F") return false;
          if (!q) return true;
          return (
            code.toLowerCase().includes(q) ||
            String(c.tenMonHoc || "").toLowerCase().includes(q)
          );
        });
        return { ...b, missing, eligibleCourses };
      })
      .filter((b) => !q || b.eligibleCourses.length > 0);
  }, [ctdtBlocks, selectedBlockId, searchQuery, failedCourseCodes]);

  const allUnfinishedBlocks = useMemo(
    () => (Array.isArray(ctdtBlocks) ? ctdtBlocks : []).filter((b) => !b.completed),
    [ctdtBlocks]
  );

  const sim = useMemo(
    () =>
      simulateScenario(
        baseSummary.dedupedCourses,
        { plannedCourses, retakeOverrides },
        baseSummary.requiredCredits,
        baseSummary.exemptCredits,
        baseSummary.retakeCredits,
        baseSummary.improvementCredits || 0
      ),
    [baseSummary, plannedCourses, retakeOverrides]
  );

  const overrideMap = useMemo(() => {
    const m = new Map();
    for (const r of retakeOverrides) m.set(r.maMonHoc, r.targetLetter);
    return m;
  }, [retakeOverrides]);

  const addPlanned = ({ code = "", blockId = "", name = "", credits = 4, letter = defaultLetter } = {}) => {
    const normCode = String(code || "").toUpperCase();
    if (normCode && plannedCodeSet.has(normCode)) return;
    setPlannedCourses((prev) => [
      ...prev,
      {
        id: `plan_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        code: normCode,
        blockId: String(blockId || ""),
        name,
        credits,
        letter,
      },
    ]);
  };

  const handleAutoFill = (blockId = null) => {
    const additions = buildAutoPlannedCourses(ctdtBlocks, {
      existingPlanned: plannedCourses,
      failedCourseCodes,
      defaultLetter,
      blockId,
    });
    if (additions.length === 0) {
      setStatusMsg(
        blockId
          ? "Khối kiến thức này đã đủ tín chỉ dự kiến."
          : "Các môn còn thiếu trong chương trình học đã được điền đủ."
      );
      return;
    }
    setPlannedCourses((prev) => [...prev, ...additions]);
    const addedCredits = additions.reduce((sum, x) => sum + (Number(x.credits) || 0), 0);
    setStatusMsg(`Đã tự động thêm ${additions.length} mục · ${addedCredits} TC mức điểm ${defaultLetter}.`);
  };

  const updatePlanned = (id, patch) => {
    setPlannedCourses((prev) => prev.map((p) => (p.id === id ? { ...p, ...patch } : p)));
  };

  const removePlanned = (id) => {
    setPlannedCourses((prev) => prev.filter((p) => p.id !== id));
  };

  const toggleRetake = (course, enabled) => {
    setRetakeOverrides((prev) => {
      const rest = prev.filter((r) => r.maMonHoc !== course.maMonHoc);
      return enabled ? [...rest, { maMonHoc: course.maMonHoc, targetLetter: defaultLetter === "F" ? "A" : defaultLetter }] : rest;
    });
  };

  const updateRetakeTarget = (maMonHoc, targetLetter) => {
    setRetakeOverrides((prev) =>
      prev.map((r) => (r.maMonHoc === maMonHoc ? { ...r, targetLetter } : r))
    );
  };

  const handleSave = () => {
    try {
      localStorage.setItem(storageKey, JSON.stringify({ plannedCourses, retakeOverrides }));
      setStatusMsg("Đã lưu kịch bản riêng cho tài khoản này.");
    } catch {
      setStatusMsg("Không thể lưu trên trình duyệt này.");
    }
  };

  const handleReset = () => {
    setPlannedCourses([]);
    setRetakeOverrides([]);
    try {
      localStorage.removeItem(storageKey);
    } catch {}
    setStatusMsg("Đã đặt lại kịch bản.");
  };

  const handleExport = () => {
    const blob = new Blob(
      [JSON.stringify({ studentId, plannedCourses, retakeOverrides }, null, 2)],
      { type: "application/json" }
    );
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `bk-gpa-${studentId}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleImport = async (event) => {
    const file = event.target.files?.[0];
    if (!file) return;
    try {
      const parsed = JSON.parse(await file.text());
      setPlannedCourses(Array.isArray(parsed?.plannedCourses) ? parsed.plannedCourses : []);
      setRetakeOverrides(Array.isArray(parsed?.retakeOverrides) ? parsed.retakeOverrides : []);
      setStatusMsg("Đã mở kịch bản từ tệp.");
    } catch {
      setStatusMsg("Tệp không hợp lệ.");
    }
    event.target.value = "";
  };

  const milestone = pickStickyMilestone(sim.predictions);
  const deltaSign = sim.deltaGpa4 >= 0 ? "+" : "";

  const retakeColumns = [
    {
      key: "pick",
      label: "Môn học",
      render: ({ course }) => (
        <label className="row" style={{ gap: "0.5rem", cursor: "pointer", flexWrap: "nowrap", alignItems: "flex-start" }}>
          <input
            type="checkbox"
            checked={overrideMap.has(course.maMonHoc)}
            onChange={(e) => toggleRetake(course, e.target.checked)}
            style={{ marginBlockStart: "0.12rem" }}
          />
          <span style={{ minInlineSize: 0 }}>
            <strong>{course.maMonHoc}</strong>
            <span className="muted" style={{ display: "block" }}>
              {course.tenMonHoc || course.maMonHoc}
            </span>
          </span>
        </label>
      ),
    },
    { key: "tc", label: "TC", render: ({ course }) => <span className="tabular">{course.soTinChi}</span> },
    {
      key: "cur",
      label: "Hiện tại",
      render: ({ course }) => (
        <span className="row nowrap" style={{ gap: "0.35rem", flexWrap: "nowrap" }}>
          <GradeChip letter={course.diemChu} />
          <span className="muted mono">{course.diemSo}</span>
        </span>
      ),
    },
    {
      key: "type",
      label: "Phân loại",
      render: ({ course }) =>
        course.diemChu === "F" || course.gpa4 === 0 ? (
          <span className="pill pill-danger">Học lại</span>
        ) : (
          <span className="pill pill-success">Cải thiện</span>
        ),
    },
    {
      key: "gain",
      label: "Tăng tối đa",
      render: ({ maxGainPoints4 }) => {
        const deltaGpa = maxGainPoints4 / Math.max(1, Number(baseSummary?.gradedCredits) || 1);
        return (
          <span
            className="mono nowrap"
            title={`Tối đa +${maxGainPoints4.toFixed(1)} điểm hệ 4 × tín chỉ`}
          >
            +{deltaGpa.toFixed(3)} GPA
          </span>
        );
      },
    },
    {
      key: "target",
      label: "Điểm mới",
      render: ({ course }) => {
        if (!overrideMap.has(course.maMonHoc)) return <span className="muted">—</span>;
        const target = overrideMap.get(course.maMonHoc);
        const isLower = (LETTER_TO_GPA4[target] ?? 0) < (course.gpa4 ?? 0);
        return (
          <div className="stack" style={{ gap: "0.2rem" }}>
            <select
              className="bk-select bk-select-sm"
              aria-label={`Điểm mục tiêu ${course.maMonHoc}`}
              value={target}
              onChange={(e) => updateRetakeTarget(course.maMonHoc, e.target.value)}
            >
              {LETTER_OPTIONS.map((l) => (
                <option key={l} value={l}>
                  {l}
                </option>
              ))}
            </select>
            {isLower && <span className="pill pill-warn">Thấp hơn điểm cũ</span>}
          </div>
        );
      },
    },
  ];

  return (
    <div className="stack">
      <div className="sim-bar stack" style={{ gap: "0.5rem" }}>
        <div className="row-between">
          <div>
            <div className="ledger-label">GPA dự kiến</div>
            <div className="row" style={{ alignItems: "baseline", gap: "0.5rem" }}>
              <strong className="ledger-num tabular" style={{ fontSize: "1.65rem" }}>
                <NumberTicker value={sim.summary.gpa4Exact} decimals={4} />
              </strong>
              <span className={`pill ${sim.deltaGpa4 >= 0 ? "pill-success" : "pill-danger"} tabular`}>
                {deltaSign}
                {sim.deltaGpa4.toFixed(4)}
              </span>
              <span className="muted tabular">Xét TN: {sim.summary.gpa4Round2.toFixed(2)}</span>
            </div>
          </div>

          <div className="sim-meta-stack">
            <span className="muted tabular">
              {sim.summary.earnedCredits}/{sim.summary.requiredCredits} TC · Học lại{" "}
              {(sim.summary.retakeRatio * 100).toFixed(1)}%
              {(sim.summary.improvementCredits || 0) > 0 &&
                ` · Cải thiện ${sim.summary.improvementCredits} TC`}
            </span>
            {milestone?.primary && (
              <span
                className={`status-inline ${
                  milestone.mode === "achieved"
                    ? sim.summary.exceedsRetakeLimit
                      ? "status-warn"
                      : "status-success"
                    : milestone.mode === "achievable"
                      ? "status-info"
                      : "status-danger"
                }`}
              >
                <span className="status-dot" aria-hidden="true" />
                {milestone.primary.name}:{" "}
                {milestone.mode === "achieved"
                  ? sim.summary.exceedsRetakeLimit
                    ? "Đạt GPA nhưng vượt 5% học lại, có nguy cơ hạ bậc"
                    : `Đạt mốc ${milestone.primary.displayThreshold.toFixed(2)}`
                  : milestone.mode === "achievable"
                    ? `Cần TB ≥ ${milestone.primary.requiredAvgGpa4.toFixed(2)}`
                    : `Tối đa ${milestone.primary.maxAchievableGpa4.toFixed(4)}`}
              </span>
            )}
            {milestone?.secondary && (
              <span className="muted tabular" style={{ fontSize: "0.75rem" }}>
                {milestone.secondary.name}: tối đa {milestone.secondary.maxAchievableGpa4.toFixed(4)}
              </span>
            )}
          </div>
        </div>

        {sim.summary.exceedsRetakeLimit && (
          <div className="sim-bar-warn" role="alert">
            Kịch bản này có <strong>{sim.summary.retakeCredits} TC</strong> học lại môn không đạt,
            chiếm {(sim.summary.retakeRatio * 100).toFixed(1)}% vượt trần 5% — có nguy cơ bị hạ bậc
            tốt nghiệp.
          </div>
        )}
      </div>

      {statusMsg && <div className="notice notice-info">{statusMsg}</div>}

      <div className="grid-simulator">
        <section className="panel stack">
        <div className="row-between">
          <div>
            <h2 className="row" style={{ margin: 0, fontSize: "0.96rem", gap: "0.45rem" }}>
              <span>Môn sắp học</span>
              <span className="count-pill mono">{plannedCourses.length}</span>
            </h2>
            {(profile?.programName || profile?.applyYear) && (
              <p className="section-sub" style={{ marginTop: "0.15rem" }}>
                {profile.programName || "Chương trình đào tạo"}
                {profile.applyYear ? ` · Khóa ${profile.applyYear}` : ""} ·{" "}
                <a href={HCMUT_CURRICULUM_CATALOG_URL} target="_blank" rel="noreferrer">
                  Danh mục CTĐT ĐHBK
                </a>
              </p>
            )}
          </div>
          <div className="row" style={{ gap: "0.3rem" }}>
            <button type="button" className="btn btn-primary btn-sm" onClick={() => addPlanned()}>
              <IconPlus size={14} />
              Thêm môn
            </button>
            <button
              type="button"
              className="btn btn-sm"
              title="Lưu kịch bản trên trình duyệt này"
              onClick={handleSave}
            >
              <IconSave size={14} />
              Lưu tạm
            </button>
            <button type="button" className="btn btn-sm btn-quiet" onClick={handleExport}>
              <IconDownload size={14} />
              Xuất JSON
            </button>
            <button
              type="button"
              className="btn btn-sm btn-quiet"
              onClick={() => fileInputRef.current?.click()}
            >
              <IconUpload size={14} />
              Nhập JSON
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept="application/json"
              hidden
              onChange={handleImport}
            />
            <button
              type="button"
              className="btn btn-sm btn-quiet btn-danger-text"
              onClick={handleReset}
            >
              <IconRotateCcw size={14} />
              Đặt lại
            </button>
          </div>
        </div>

        {allUnfinishedBlocks.length > 0 && (
          <div className="ctdt-picker">
            <div className="row-between">
              <div className="row" style={{ gap: "0.4rem" }}>
                <label htmlFor="sim-default-letter" className="muted">
                  Điểm mặc định
                </label>
                <select
                  id="sim-default-letter"
                  className="bk-select bk-select-sm"
                  style={{ inlineSize: "76px" }}
                  value={defaultLetter}
                  onChange={(e) => setDefaultLetter(e.target.value)}
                >
                  {LETTER_OPTIONS.filter((l) => l !== "F").map((l) => (
                    <option key={l} value={l}>
                      {l}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  className="btn btn-sm"
                  onClick={() => handleAutoFill(null)}
                >
                  Điền tự động môn còn thiếu
                </button>
              </div>

              <div className="row" style={{ gap: "0.4rem", flex: "1 1 220px", justifyContent: "flex-end" }}>
                <select
                  className="bk-select bk-select-sm"
                  style={{ inlineSize: "auto", maxInlineSize: "230px" }}
                  aria-label="Lọc khối kiến thức"
                  value={selectedBlockId}
                  onChange={(e) => setSelectedBlockId(e.target.value)}
                >
                  <option value="ALL">Tất cả khối chưa hoàn thành</option>
                  {allUnfinishedBlocks.map((b) => (
                    <option key={b.id} value={String(b.id)}>
                      {b.name}
                    </option>
                  ))}
                </select>
                <input
                  className="input input-sm"
                  style={{ inlineSize: "145px" }}
                  type="search"
                  aria-label="Tìm môn chưa học"
                  placeholder="Tìm mã/tên môn"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                />
              </div>
            </div>

            <div className="stack" style={{ gap: "0.5rem" }}>
              {unfinishedBlocks.map((b) => (
                <details key={b.id} className="block-disclosure" open={unfinishedBlocks.length <= 2}>
                  <summary>
                    <span>
                      {b.name}{" "}
                      <span className="muted tabular">
                        · {b.earnedCredits}/{b.requiredCredits} TC · thiếu {b.missing} TC
                      </span>
                    </span>
                    <IconChevronDown size={15} className="disclosure-chevron" />
                  </summary>
                  <div className="block-disclosure-body stack" style={{ gap: "0.5rem" }}>
                    <div className="row" style={{ gap: "0.35rem" }}>
                      {b.missing > 0 && (
                        <button
                          type="button"
                          className="chip-btn"
                          onClick={() => handleAutoFill(b.id)}
                        >
                          + Điền đủ {b.missing} TC
                        </button>
                      )}
                      {b.eligibleCourses.map((c) => {
                        const code = String(c.maMonHoc || "").toUpperCase();
                        const added = plannedCodeSet.has(code);
                        return (
                          <button
                            key={code}
                            type="button"
                            className="chip-btn"
                            disabled={added}
                            onClick={() =>
                              addPlanned({
                                code,
                                blockId: b.id,
                                name: `${code} ${c.tenMonHoc}`,
                                credits: c.soTinChi,
                                letter: defaultLetter,
                              })
                            }
                          >
                            {added ? "✓" : "+"} {code} · {c.soTinChi} TC
                          </button>
                        );
                      })}
                      {b.eligibleCourses.length === 0 && (
                        <span className="muted">Không có môn lẻ phù hợp bộ lọc.</span>
                      )}
                    </div>
                  </div>
                </details>
              ))}
            </div>
          </div>
        )}

        {plannedCourses.length === 0 ? (
          <p className="muted" style={{ margin: 0 }}>
            Chưa có môn dự kiến. Bấm “Điền tự động môn còn thiếu” hoặc chọn từng môn theo ngành của bạn.
          </p>
        ) : (
          <div>
            <div className="sim-course-head" aria-hidden="true">
              <span>Tên môn học</span>
              <span>TC</span>
              <span>Điểm</span>
              <span />
            </div>
            <div className="sim-course-list">
              <AnimatePresence initial={false}>
                {plannedCourses.map((p) => (
                  <motion.div
                    key={p.id}
                    layout
                    initial={{ opacity: 0, y: -6 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -6 }}
                    transition={{ duration: 0.2, ease: EASE_OUT }}
                    className="sim-course-row"
                  >
                    <input
                      className="input input-sm"
                      style={{ flex: "1 1 180px" }}
                      aria-label="Tên môn dự kiến"
                      placeholder="VD: Đồ án tốt nghiệp"
                      value={p.name}
                      onChange={(e) => updatePlanned(p.id, { name: e.target.value })}
                    />
                    <input
                      className="input input-sm tabular"
                      style={{ inlineSize: "70px" }}
                      type="number"
                      min="1"
                      max="60"
                      aria-label="Số tín chỉ"
                      value={p.credits}
                      onChange={(e) =>
                        updatePlanned(p.id, { credits: Math.max(1, Number(e.target.value) || 1) })
                      }
                    />
                    <select
                      className="bk-select bk-select-sm"
                      style={{ inlineSize: "76px" }}
                      aria-label="Điểm chữ dự kiến"
                      value={p.letter}
                      onChange={(e) => updatePlanned(p.id, { letter: e.target.value })}
                    >
                      {LETTER_OPTIONS.map((l) => (
                        <option key={l} value={l}>
                          {l}
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      className="icon-btn icon-btn-danger"
                      aria-label="Xóa môn"
                      onClick={() => removePlanned(p.id)}
                    >
                      <IconTrash size={15} />
                    </button>
                  </motion.div>
                ))}
              </AnimatePresence>
            </div>
          </div>
        )}
      </section>

      <section className="panel stack">
        <div className="section-head" style={{ marginBlockEnd: 0 }}>
          <h2>Cải thiện &amp; học lại môn cũ</h2>
          <p className="section-sub">
            Học cải thiện môn đã đạt không tính vào ngưỡng 5%. Từ HK 263, điểm lần cuối sẽ thay điểm cũ kể cả khi thấp hơn.
          </p>
        </div>
        <DataTable
          caption="Danh sách môn có thể cải thiện hoặc học lại"
          columns={retakeColumns}
          rows={candidates}
          getRowKey={(item) => item.course.maMonHoc}
          emptyText="Tất cả môn đều đã đạt A/A+."
        />
      </section>
      </div>
    </div>
  );
}
