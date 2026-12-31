import React, { useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import {
  HCMUT_CURRICULUM_CATALOG_URL,
  LETTER_OPTIONS,
  LETTER_TO_GPA4,
  buildAutoPlannedCourses,
  ceilTo2,
  evaluateRoadmapScenario,
  formatSemesterLabel,
  rankRetakeCandidates,
  reconcileRoadmapWithTranscript,
  scheduleImprovementsIntoRoadmap,
  simulateScenario,
} from "@bksc/core";
import { EASE_OUT, NumberTicker, SPRING_PILL } from "../components/MotionPrimitives.jsx";
import { DataTable } from "../components/DataTable.jsx";
import { GradeChip } from "../components/VisualWidgets.jsx";
import {
  MAX_SCENARIOS,
  ScenarioComparison,
  createDefaultTuitionConfig,
  createEmptyScenario,
  getLegacyStorageKey,
  getScenariosStorageKey,
  loadScenariosState,
  saveScenariosState,
} from "../components/ScenarioComparison.jsx";
import { RoadmapPanel } from "../components/RoadmapPanel.jsx";
import { RetakeOptimizer } from "../components/RetakeOptimizer.jsx";
import {
  IconChevronDown,
  IconDownload,
  IconPlus,
  IconRotateCcw,
  IconSave,
  IconTrash,
  IconUpload,
} from "../components/Icons.jsx";

const SUB_VIEWS = [
  { id: "flat", label: "Danh sách môn" },
  { id: "roadmap", label: "Lộ trình học kỳ" },
  { id: "optimizer", label: "Tối ưu cải thiện" },
];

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

function makeScenarioId() {
  return `sc_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
}

export function SimulatorTab({
  studentId = "anon",
  profile,
  baseSummary,
  ctdtBlocks,
  currentSemesterCode = "20261",
  transcriptCourses = [],
  earlyGrades = [],
  mergeEarlyEnabled = false,
  onProjectedTrendChange,
}) {
  const [scenariosState, setScenariosState] = useState(() =>
    loadScenariosState(studentId, profile)
  );
  const [subView, setSubView] = useState("flat");
  const [statusMsg, setStatusMsg] = useState("");
  const [defaultLetter, setDefaultLetter] = useState("A");
  const [selectedBlockId, setSelectedBlockId] = useState("ALL");
  const [searchQuery, setSearchQuery] = useState("");
  const fileInputRef = useRef(null);
  const lastTrendKeyRef = useRef("");

  const { activeId, baselineId, scenarios } = scenariosState;
  const activeScenario = useMemo(
    () => scenarios.find((s) => s.id === activeId) || scenarios[0],
    [scenarios, activeId]
  );

  const plannedCourses = activeScenario.plannedCourses;
  const retakeOverrides = activeScenario.retakeOverrides;
  const activeIsRoadmap =
    activeScenario.mode === "roadmap" || activeScenario.semesters.length > 0;

  const updateActiveScenario = (updater) => {
    setScenariosState((prev) => ({
      ...prev,
      scenarios: prev.scenarios.map((s) =>
        s.id === prev.activeId ? updater(s) : s
      ),
    }));
  };

  const evaluatedEntries = useMemo(() => {
    return scenarios.map((sc) => {
      const isRoadmap = sc.mode === "roadmap" || sc.semesters.length > 0;
      if (isRoadmap) {
        const roadmapEval = evaluateRoadmapScenario({
          baseSummary,
          profile,
          ctdtBlocks,
          transcriptCourses,
          currentSemesterCode,
          semesters: sc.semesters,
          tuitionConfig: sc.tuitionConfig,
        });
        return { id: sc.id, name: sc.name, isRoadmap: true, evaluated: roadmapEval, flatSim: null };
      }
      const flatSim = simulateScenario(
        baseSummary.dedupedCourses,
        { plannedCourses: sc.plannedCourses, retakeOverrides: sc.retakeOverrides },
        baseSummary.requiredCredits,
        baseSummary.exemptCredits,
        baseSummary.retakeCredits,
        baseSummary.improvementCredits || 0
      );
      return {
        id: sc.id,
        name: sc.name,
        isRoadmap: false,
        flatSim,
        evaluated: {
          finalSummary: flatSim.summary,
          totalTuition: 0,
          endSemesterCode: null,
          totalMainSemestersProjected: 0,
          semestersDelta: 0,
          hasRuleViolations: Boolean(flatSim.summary.exceedsRetakeLimit),
          predictions: flatSim.predictions,
          projectedTrendPoints: [],
        },
      };
    });
  }, [scenarios, baseSummary, profile, ctdtBlocks, transcriptCourses, currentSemesterCode]);

  const activeEntry = useMemo(
    () => evaluatedEntries.find((e) => e.id === activeScenario.id) || evaluatedEntries[0],
    [evaluatedEntries, activeScenario.id]
  );

  const roadmapReconciliation = useMemo(
    () =>
      activeIsRoadmap
        ? reconcileRoadmapWithTranscript({
            semesters: activeScenario.semesters,
            transcriptCourses,
            earlyGrades,
            mergeEarlyEnabled,
            baseSummary,
            profile,
            ctdtBlocks,
            tuitionConfig: activeScenario.tuitionConfig,
          })
        : null,
    [
      activeIsRoadmap,
      activeScenario.semesters,
      activeScenario.tuitionConfig,
      transcriptCourses,
      earlyGrades,
      mergeEarlyEnabled,
      baseSummary,
      profile,
      ctdtBlocks,
    ]
  );

  const projectedTrendPoints = useMemo(
    () =>
      activeEntry?.isRoadmap ? activeEntry.evaluated.projectedTrendPoints || [] : [],
    [activeEntry]
  );

  useEffect(() => {
    if (typeof onProjectedTrendChange !== "function") return;
    const key = JSON.stringify(projectedTrendPoints);
    if (key === lastTrendKeyRef.current) return;
    lastTrendKeyRef.current = key;
    onProjectedTrendChange(projectedTrendPoints);
  }, [projectedTrendPoints, onProjectedTrendChange]);

  const failedCourseCodes = useMemo(() => {
    const set = new Set();
    for (const c of baseSummary.dedupedCourses || []) {
      if (c.diemChu === "F" || c.gpa4 === 0) {
        set.add(String(c.maMonHoc || "").toUpperCase());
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

  const overrideMap = useMemo(() => {
    const m = new Map();
    for (const r of retakeOverrides) m.set(r.maMonHoc, r.targetLetter);
    return m;
  }, [retakeOverrides]);

  const displaySummary = activeEntry?.evaluated?.finalSummary || baseSummary;
  const displayPredictions = activeEntry?.evaluated?.predictions || [];
  const deltaGpa4 =
    (Number(displaySummary.gpa4Exact) || 0) - (Number(baseSummary?.gpa4Exact) || 0);

  const addPlanned = ({ code = "", blockId = "", name = "", credits = 4, letter = defaultLetter } = {}) => {
    const normCode = String(code || "").toUpperCase();
    if (normCode && plannedCodeSet.has(normCode)) return;
    updateActiveScenario((sc) => ({
      ...sc,
      plannedCourses: [
        ...sc.plannedCourses,
        {
          id: `plan_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          code: normCode,
          blockId: String(blockId || ""),
          name,
          credits,
          letter,
        },
      ],
    }));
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
    updateActiveScenario((sc) => ({
      ...sc,
      plannedCourses: [...sc.plannedCourses, ...additions],
    }));
    const addedCredits = additions.reduce((sum, x) => sum + (Number(x.credits) || 0), 0);
    setStatusMsg(`Đã tự động thêm ${additions.length} mục · ${addedCredits} TC mức điểm ${defaultLetter}.`);
  };

  const updatePlanned = (id, patch) => {
    updateActiveScenario((sc) => ({
      ...sc,
      plannedCourses: sc.plannedCourses.map((p) => (p.id === id ? { ...p, ...patch } : p)),
    }));
  };

  const removePlanned = (id) => {
    updateActiveScenario((sc) => ({
      ...sc,
      plannedCourses: sc.plannedCourses.filter((p) => p.id !== id),
    }));
  };

  const toggleRetake = (course, enabled) => {
    updateActiveScenario((sc) => {
      const rest = sc.retakeOverrides.filter((r) => r.maMonHoc !== course.maMonHoc);
      return {
        ...sc,
        retakeOverrides: enabled
          ? [...rest, { maMonHoc: course.maMonHoc, targetLetter: defaultLetter === "F" ? "A" : defaultLetter }]
          : rest,
      };
    });
  };

  const updateRetakeTarget = (maMonHoc, targetLetter) => {
    updateActiveScenario((sc) => ({
      ...sc,
      retakeOverrides: sc.retakeOverrides.map((r) =>
        r.maMonHoc === maMonHoc ? { ...r, targetLetter } : r
      ),
    }));
  };

  const handleApplyRetakes = (selectedCourses) => {
    if (!Array.isArray(selectedCourses) || selectedCourses.length === 0) return;
    let scheduledLabels = "";
    updateActiveScenario((sc) => {
      const map = new Map(sc.retakeOverrides.map((r) => [r.maMonHoc, r.targetLetter]));
      for (const c of selectedCourses) {
        map.set(c.maMonHoc, c.targetLetter);
      }
      const nextOverrides = [...map.entries()].map(([maMonHoc, targetLetter]) => ({
        maMonHoc,
        targetLetter,
      }));
      const isRoadmap = sc.mode === "roadmap" || sc.semesters.length > 0;
      if (!isRoadmap) {
        return { ...sc, retakeOverrides: nextOverrides };
      }
      const { semesters: nextSems, targetSemCodes } = scheduleImprovementsIntoRoadmap(
        sc.semesters,
        selectedCourses,
        { profile, currentSemesterCode }
      );
      scheduledLabels = targetSemCodes.map((code) => formatSemesterLabel(code)).join(", ");
      return {
        ...sc,
        mode: nextSems.length > 0 ? "roadmap" : sc.mode,
        semesters: nextSems,
        retakeOverrides: nextOverrides,
      };
    });
    setStatusMsg(
      activeIsRoadmap
        ? `Đã xếp ${selectedCourses.length} môn cải thiện vào lộ trình (${scheduledLabels || "học kỳ kế tiếp"}) và cập nhật GPA lộ trình cho kịch bản "${activeScenario.name}".`
        : `Đã áp dụng ${selectedCourses.length} môn cải thiện vào kịch bản "${activeScenario.name}".`
    );
  };

  const handleApplyReconciledSemesters = (nextSemesters, sug) => {
    if (!Array.isArray(nextSemesters)) return;
    const nextState = {
      ...scenariosState,
      scenarios: scenariosState.scenarios.map((sc) =>
        sc.id === scenariosState.activeId
          ? {
              ...sc,
              mode: nextSemesters.length > 0 ? "roadmap" : "flat",
              semesters: nextSemesters,
            }
          : sc
      ),
    };
    setScenariosState(nextState);
    let savedOk = false;
    try {
      saveScenariosState(studentId, nextState);
      savedOk = true;
    } catch {}
    const label = sug?.title || "Cập nhật lộ trình";
    setStatusMsg(
      savedOk
        ? `Đã áp dụng và tự động lưu phương án "${label}" cho kịch bản "${activeScenario.name}" (${nextSemesters.length} học kỳ còn lại).`
        : `Đã áp dụng phương án "${label}" cho kịch bản "${activeScenario.name}" (${nextSemesters.length} học kỳ còn lại), nhưng không thể lưu trên trình duyệt này.`
    );
  };

  const handleApplyReconciledOptimization = (sug) => {
    const selected = Array.isArray(sug?.selectedCourses) ? sug.selectedCourses : [];
    if (selected.length === 0) return;
    const map = new Map(
      (activeScenario.retakeOverrides || []).map((r) => [r.maMonHoc, r.targetLetter])
    );
    for (const c of selected) {
      map.set(c.maMonHoc, c.targetLetter || "A");
    }
    const nextOverrides = [...map.entries()].map(([maMonHoc, targetLetter]) => ({
      maMonHoc,
      targetLetter,
    }));

    let nextSemesters = activeScenario.semesters;
    let scheduledLabels = "";
    if (activeIsRoadmap) {
      const baseSems = roadmapReconciliation?.hasReconcilableSemesters
        ? roadmapReconciliation.settledSemesters
        : activeScenario.semesters;
      const scheduled = scheduleImprovementsIntoRoadmap(baseSems, selected, {
        profile,
        currentSemesterCode,
      });
      nextSemesters = scheduled.semesters;
      scheduledLabels = scheduled.targetSemCodes
        .map((code) => formatSemesterLabel(code))
        .join(", ");
    }

    const nextState = {
      ...scenariosState,
      scenarios: scenariosState.scenarios.map((sc) =>
        sc.id === scenariosState.activeId
          ? {
              ...sc,
              mode: activeIsRoadmap && nextSemesters.length > 0 ? "roadmap" : sc.mode,
              semesters: activeIsRoadmap ? nextSemesters : sc.semesters,
              retakeOverrides: nextOverrides,
            }
          : sc
      ),
    };
    setScenariosState(nextState);
    let savedOk = false;
    try {
      saveScenariosState(studentId, nextState);
      savedOk = true;
    } catch {}
    if (activeIsRoadmap) {
      setStatusMsg(
        savedOk
          ? `Đã xếp và tự động lưu ${selected.length} môn cải thiện vào lộ trình (${scheduledLabels || "học kỳ kế tiếp"}) cho kịch bản "${activeScenario.name}".`
          : `Đã xếp ${selected.length} môn cải thiện vào lộ trình (${scheduledLabels || "học kỳ kế tiếp"}) cho kịch bản "${activeScenario.name}", nhưng không thể lưu trên trình duyệt này.`
      );
    } else {
      setStatusMsg(
        savedOk
          ? `Đã áp dụng và tự động lưu ${selected.length} môn cải thiện vào Danh sách môn của kịch bản "${activeScenario.name}".`
          : `Đã áp dụng ${selected.length} môn cải thiện vào Danh sách môn của kịch bản "${activeScenario.name}", nhưng không thể lưu trên trình duyệt này.`
      );
    }
  };

  const handleCreateScenario = () => {
    setScenariosState((prev) => {
      if (prev.scenarios.length >= MAX_SCENARIOS) return prev;
      const nextNum = prev.scenarios.length + 1;
      const created = createEmptyScenario(makeScenarioId(), `Kịch bản ${nextNum}`, profile);
      return {
        ...prev,
        activeId: created.id,
        scenarios: [...prev.scenarios, created],
      };
    });
  };

  const handleDuplicateScenario = () => {
    setScenariosState((prev) => {
      if (prev.scenarios.length >= MAX_SCENARIOS) return prev;
      const current = prev.scenarios.find((s) => s.id === prev.activeId) || prev.scenarios[0];
      const copy = {
        ...JSON.parse(JSON.stringify(current)),
        id: makeScenarioId(),
        name: `${current.name || "Kịch bản"} (bản sao)`,
      };
      return {
        ...prev,
        activeId: copy.id,
        scenarios: [...prev.scenarios, copy],
      };
    });
  };

  const handleRenameScenario = (id, name) => {
    setScenariosState((prev) => ({
      ...prev,
      scenarios: prev.scenarios.map((s) => (s.id === id ? { ...s, name } : s)),
    }));
  };

  const handleDeleteScenario = () => {
    setScenariosState((prev) => {
      if (prev.scenarios.length <= 1) return prev;
      const remaining = prev.scenarios.filter((s) => s.id !== prev.activeId);
      const nextActive = remaining[0].id;
      const nextBaseline = remaining.some((s) => s.id === prev.baselineId)
        ? prev.baselineId
        : remaining[0].id;
      return { activeId: nextActive, baselineId: nextBaseline, scenarios: remaining };
    });
  };

  const handleSave = () => {
    try {
      saveScenariosState(studentId, scenariosState);
      setStatusMsg("Đã lưu kịch bản riêng cho tài khoản này.");
    } catch {
      setStatusMsg("Không thể lưu trên trình duyệt này.");
    }
  };

  const handleReset = () => {
    const resetSc = createEmptyScenario(activeScenario.id, activeScenario.name, profile);
    const nextState = {
      ...scenariosState,
      scenarios: scenariosState.scenarios.map((s) => (s.id === activeScenario.id ? resetSc : s)),
    };
    setScenariosState(nextState);
    try {
      if (nextState.scenarios.length <= 1) {
        localStorage.removeItem(getScenariosStorageKey(studentId));
        localStorage.removeItem(getLegacyStorageKey(studentId));
      } else {
        saveScenariosState(studentId, nextState);
      }
    } catch {}
    setStatusMsg("Đã đặt lại kịch bản.");
  };

  const handleExport = () => {
    const payload = {
      version: 3,
      studentId,
      activeId,
      baselineId,
      scenarios,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], {
      type: "application/json",
    });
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
      if (Array.isArray(parsed?.scenarios) && parsed.scenarios.length > 0) {
        const defaultCfg = createDefaultTuitionConfig(profile);
        const imported = parsed.scenarios.slice(0, MAX_SCENARIOS).map((s, idx) => ({
          id: String(s?.id || `sc_imp_${idx + 1}`),
          name: String(s?.name || `Kịch bản ${idx + 1}`),
          mode: s?.mode === "roadmap" ? "roadmap" : "flat",
          plannedCourses: Array.isArray(s?.plannedCourses) ? s.plannedCourses : [],
          retakeOverrides: Array.isArray(s?.retakeOverrides) ? s.retakeOverrides : [],
          semesters: Array.isArray(s?.semesters) ? s.semesters : [],
          tuitionConfig:
            s?.tuitionConfig && typeof s.tuitionConfig === "object"
              ? { ...defaultCfg, ...s.tuitionConfig }
              : defaultCfg,
        }));
        const nextActive = imported.some((s) => s.id === parsed.activeId)
          ? parsed.activeId
          : imported[0].id;
        const nextBase = imported.some((s) => s.id === parsed.baselineId)
          ? parsed.baselineId
          : imported[0].id;
        setScenariosState({ activeId: nextActive, baselineId: nextBase, scenarios: imported });
      } else {
        updateActiveScenario((sc) => ({
          ...sc,
          mode: "flat",
          plannedCourses: Array.isArray(parsed?.plannedCourses) ? parsed.plannedCourses : [],
          retakeOverrides: Array.isArray(parsed?.retakeOverrides) ? parsed.retakeOverrides : [],
        }));
      }
      setStatusMsg("Đã mở kịch bản từ tệp.");
    } catch {
      setStatusMsg("Tệp không hợp lệ.");
    }
    event.target.value = "";
  };

  const milestone = pickStickyMilestone(displayPredictions);
  const deltaSign = deltaGpa4 >= 0 ? "+" : "";

  const retakeColumns = [
    {
      key: "pick",
      label: "Môn học",
      render: ({ course }) => (
        <label className="retake-pick-label">
          <input
            type="checkbox"
            checked={overrideMap.has(course.maMonHoc)}
            onChange={(e) => toggleRetake(course, e.target.checked)}
          />
          <span className="retake-pick-meta">
            <strong>{course.maMonHoc}</strong>
            <span className="muted">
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

  const fileActions = (
    <div className="row" style={{ gap: "0.3rem" }}>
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
  );

  return (
    <div className="stack">
      <div className="sim-bar stack" style={{ gap: "0.5rem" }}>
        <div className="row-between">
          <div>
            <div className="ledger-label">GPA dự kiến</div>
            <div className="row" style={{ alignItems: "baseline", gap: "0.5rem" }}>
              <strong className="ledger-num tabular" style={{ fontSize: "1.65rem" }}>
                <NumberTicker value={displaySummary.gpa4Exact} decimals={4} />
              </strong>
              <span className={`pill ${deltaGpa4 >= 0 ? "pill-success" : "pill-danger"} tabular`}>
                {deltaSign}
                {deltaGpa4.toFixed(4)}
              </span>
              <span className="muted tabular">Xét TN: {displaySummary.gpa4Round2.toFixed(2)}</span>
            </div>
          </div>

          <div className="sim-meta-stack">
            <span className="muted tabular">
              {displaySummary.earnedCredits}/{displaySummary.requiredCredits} TC · Học lại{" "}
              {(displaySummary.retakeRatio * 100).toFixed(1)}%
              {(displaySummary.improvementCredits || 0) > 0 &&
                ` · Cải thiện ${displaySummary.improvementCredits} TC`}
            </span>
            {milestone?.primary && (
              <span
                className={`status-inline ${
                  milestone.mode === "achieved"
                    ? displaySummary.exceedsRetakeLimit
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
                  ? displaySummary.exceedsRetakeLimit
                    ? "Đạt GPA nhưng vượt 5% học lại, có nguy cơ hạ bậc"
                    : `Đạt mốc ${milestone.primary.displayThreshold.toFixed(2)} (gốc ≥ ${milestone.primary.rawThreshold.toFixed(3)})`
                  : milestone.mode === "achievable"
                    ? `Cần TB ≥ ${ceilTo2(milestone.primary.requiredAvgGpa4).toFixed(2)}`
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

        {displaySummary.exceedsRetakeLimit && (
          <div className="sim-bar-warn" role="alert">
            Kịch bản này có <strong>{displaySummary.retakeCredits} TC</strong> học lại môn không đạt,
            chiếm {(displaySummary.retakeRatio * 100).toFixed(1)}% vượt trần 5% — có nguy cơ bị hạ bậc
            tốt nghiệp.
          </div>
        )}
      </div>

      {statusMsg && <div className="notice notice-info">{statusMsg}</div>}

      <ScenarioComparison
        profile={profile}
        studentId={studentId}
        scenarios={scenarios}
        activeId={activeScenario.id}
        baselineId={baselineId}
        evaluatedList={evaluatedEntries}
        onSelectScenario={(id) => setScenariosState((prev) => ({ ...prev, activeId: id }))}
        onCreateScenario={handleCreateScenario}
        onDuplicateScenario={handleDuplicateScenario}
        onRenameScenario={handleRenameScenario}
        onDeleteScenario={handleDeleteScenario}
        onChangeBaseline={(id) => setScenariosState((prev) => ({ ...prev, baselineId: id }))}
        extraActions={fileActions}
      />

      <div className="row-between sim-subnav-row">
        <div className="segmented" role="group" aria-label="Chế độ mô phỏng">
          {SUB_VIEWS.map((view) => {
            const active = subView === view.id;
            return (
              <button
                key={view.id}
                type="button"
                className="seg-btn"
                aria-pressed={active}
                onClick={() => setSubView(view.id)}
              >
                {active && (
                  <motion.span
                    layoutId="sim-subview-pill"
                    className="seg-pill-bg"
                    transition={SPRING_PILL}
                    aria-hidden="true"
                  />
                )}
                <span className="seg-label">{view.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {roadmapReconciliation?.hasReconcilableSemesters && subView !== "roadmap" && (
        <div className="notice notice-info row-between" role="status">
          <span>
            Đã có điểm thực tế cho {roadmapReconciliation.reconciledSemesters.length} học kỳ
            trong lộ trình đang bật.
          </span>
          <button
            type="button"
            className="btn btn-sm"
            onClick={() => setSubView("roadmap")}
          >
            Xem đối soát
          </button>
        </div>
      )}

      {subView === "flat" && (
        <div className="stack">
          {activeIsRoadmap && (
            <div className="notice notice-info" role="status">
              Kịch bản này đang tính GPA, xếp loại và biểu đồ theo{" "}
              <strong>Lộ trình học kỳ</strong>. Các chỉnh sửa trong{" "}
              <strong>Danh sách môn</strong> chỉ áp dụng khi kịch bản không có học kỳ lộ trình.
            </div>
          )}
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
                          className="icon-btn icon-btn-sm icon-btn-danger"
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
      )}

      {subView === "roadmap" && (
        <RoadmapPanel
          profile={profile}
          baseSummary={baseSummary}
          ctdtBlocks={ctdtBlocks}
          currentSemesterCode={currentSemesterCode}
          semesters={activeScenario.semesters}
          tuitionConfig={activeScenario.tuitionConfig}
          evaluation={activeIsRoadmap ? activeEntry?.evaluated : null}
          reconciliation={roadmapReconciliation}
          defaultLetter={defaultLetter}
          onChangeDefaultLetter={setDefaultLetter}
          onChangeTuitionConfig={(nextCfg) =>
            updateActiveScenario((sc) => ({ ...sc, tuitionConfig: nextCfg }))
          }
          onChangeSemesters={(nextSems, opts) =>
            updateActiveScenario((sc) => ({
              ...sc,
              mode: opts?.mode || (nextSems.length > 0 ? "roadmap" : "flat"),
              semesters: nextSems,
            }))
          }
          onApplyReconciledSemesters={handleApplyReconciledSemesters}
          onApplyReconciledOptimization={handleApplyReconciledOptimization}
          onOpenOptimizer={() => setSubView("optimizer")}
          onNotify={setStatusMsg}
        />
      )}

      {subView === "optimizer" && (
        <RetakeOptimizer
          key={activeScenario.id}
          baseSummary={baseSummary}
          tuitionConfig={activeScenario.tuitionConfig}
          roadmapEvaluation={activeIsRoadmap ? activeEntry?.evaluated : null}
          plannedCourses={plannedCourses}
          onApplyRetakes={handleApplyRetakes}
        />
      )}
    </div>
  );
}
