import React, { useMemo, useRef, useState } from "react";
import { motion } from "motion/react";
import {
  LETTER_TO_GPA4,
  buildTranscriptCsv,
  calculateBlockGpas,
  calculateMajorGpa,
  calculateSemesterSummary,
  deduplicateCourses,
  isGraduationCourse,
  makeGradeCourseKey,
  parseSemesterNumeric,
} from "@bksc/core";
import { EASE_OUT, SPRING_PILL } from "../components/MotionPrimitives.jsx";
import { DataTable } from "../components/DataTable.jsx";
import { GradeChip } from "../components/VisualWidgets.jsx";
import { IconChevronDown, IconDownload, IconPrinter, IconRefresh } from "../components/Icons.jsx";
import { downloadCsvFile } from "../components/downloadCsv.js";

function formatScore10(score) {
  if (score === null || score === undefined || score === "") return "—";
  const num = Number(score);
  if (!Number.isFinite(num) || num > 10 || num < 0) return "—";
  return num.toFixed(1);
}

function formatLetter(letter) {
  const code = String(letter || "").trim().toUpperCase();
  if (code === "MT") return "Miễn";
  if (code === "DT") return "Đạt";
  if (!code || code === "--") return "Chưa học";
  return code;
}

function toSem5(code) {
  const raw = String(code || "").trim().toUpperCase();
  if (/^\d{5}$/.test(raw)) return raw;
  if (/^\d{3}$/.test(raw)) return `20${raw}`;
  return "";
}

function toSem3(code) {
  const raw = String(code || "").trim().toUpperCase();
  if (/^20\d{3}$/.test(raw)) return raw.slice(2);
  if (/^\d{3}$/.test(raw)) return raw;
  return "";
}

function formatSemesterShort(code) {
  const raw = String(code || "").trim().toUpperCase();
  if (!raw) return "—";
  if (raw === "BL") return "Bảo lưu";
  if (/^\d{5}$/.test(raw)) {
    const yy = Number(raw.slice(2, 4));
    const hk = raw.slice(4);
    return `HK${hk} ${String(yy).padStart(2, "0")}–${String(yy + 1).padStart(2, "0")}`;
  }
  return raw;
}

function formatSemesterOption(code) {
  const raw = String(code || "").trim().toUpperCase();
  if (raw === "BL") return "Bảo lưu / Miễn";
  if (/^\d{5}$/.test(raw)) {
    const year = Number(raw.slice(0, 4));
    const hk = raw.slice(4);
    return `HK${hk} ${year}–${year + 1}`;
  }
  return raw;
}

function formatComponentsText(components) {
  if (!Array.isArray(components) || components.length === 0) return "";
  return components
    .map((c) => `${c.nameVi || c.nameEn || c.code} ${c.percentage}%: ${c.grade}`)
    .join(" · ");
}

function getStandingPillClass(standing) {
  if (standing === "Xuất sắc" || standing === "Giỏi") return "pill-success";
  if (standing === "Khá") return "pill-info";
  if (standing === "Trung bình") return "pill-warn";
  if (standing === "Yếu" || standing === "Kém") return "pill-danger";
  return "pill-neutral";
}

function isFailedGraduationMinC(course, ctdtBlocks) {
  if (!course) return false;
  const letter = String(course?.diemChu || "").trim().toUpperCase();
  if (letter !== "D" && letter !== "D+") return false;
  return Boolean(course.requiresMinC || isGraduationCourse(course, ctdtBlocks));
}

function hasPassedGpaGrade(course) {
  const letter = String(course?.diemChu || "").trim().toUpperCase();
  return Boolean(letter && letter !== "F" && letter in LETTER_TO_GPA4);
}

export function TranscriptTab({
  profile,
  summary,
  transcriptCourses,
  dedupedCourses,
  ctdtBlocks,
  outsideCtdt,
  defaultSemester,
  earlyGrades = [],
  loadedEarlySemester = null,
  earlyLoading = false,
  earlyError = "",
  mergeEarlyEnabled = false,
  onToggleMergeEarly,
  onFetchEarly,
  onFetchSemesterDetails,
  updatedCourseKeys = [],
}) {
  const [subView, setSubView] = useState("transcript");
  const [semFilter, setSemFilter] = useState("ALL");
  const [courseSearch, setCourseSearch] = useState("");
  const [blockFilter, setBlockFilter] = useState("ALL");
  const [selectedBlockId, setSelectedBlockId] = useState(null);
  const [majorBlockSelection, setMajorBlockSelection] = useState(null);
  const [showMajorChips, setShowMajorChips] = useState(true);
  const [expandedKeys, setExpandedKeys] = useState(() => new Set());
  const [semesterDetailsCache, setSemesterDetailsCache] = useState({});
  const [loadingSemesters, setLoadingSemesters] = useState(() => new Set());
  const [semesterErrors, setSemesterErrors] = useState({});
  const loadingSemRef = useRef(new Set());

  const updatedKeySet = useMemo(
    () => new Set(Array.isArray(updatedCourseKeys) ? updatedCourseKeys : []),
    [updatedCourseKeys]
  );

  const surplusExcludedSet = useMemo(() => {
    const list = Array.isArray(summary?.excludedSurplusElectiveCourses)
      ? summary.excludedSurplusElectiveCourses
      : [];
    return new Set(
      list
        .map((c) => String(c?.maMonHoc || "").trim().toUpperCase())
        .filter(Boolean)
    );
  }, [summary]);

  const spilledFreeSet = useMemo(() => {
    const list = Array.isArray(summary?.spilledToFreeElectiveCourses)
      ? summary.spilledToFreeElectiveCourses
      : [];
    return new Set(
      list
        .map((c) => String(c?.maMonHoc || "").trim().toUpperCase())
        .filter(Boolean)
    );
  }, [summary]);

  const defaultSem5 = toSem5(defaultSemester || "261");

  const semesters = useMemo(() => {
    const set = new Set();
    if (defaultSem5) set.add(defaultSem5);
    for (const c of transcriptCourses || []) {
      if (c.maHocKy) set.add(c.maHocKy);
    }
    return [...set].sort((a, b) => parseSemesterNumeric(b) - parseSemesterNumeric(a));
  }, [transcriptCourses, defaultSem5]);

  const targetSem3 = useMemo(() => {
    if (semFilter !== "ALL" && semFilter !== "BL") {
      return toSem3(semFilter) || toSem3(defaultSemester) || "261";
    }
    return toSem3(defaultSemester) || "261";
  }, [semFilter, defaultSemester]);

  const targetSemLabel = useMemo(
    () => formatSemesterOption(toSem5(targetSem3)),
    [targetSem3]
  );

  const hasGradedEarly = useMemo(
    () => Array.isArray(earlyGrades) && earlyGrades.some((eg) => eg.totalGrade !== null),
    [earlyGrades]
  );

  const earlyByKey = useMemo(() => {
    const map = new Map();
    for (const eg of Array.isArray(earlyGrades) ? earlyGrades : []) {
      const code = String(eg?.maMonHoc || "").trim().toUpperCase();
      const sem5 = toSem5(eg?.maHocKy || loadedEarlySemester);
      if (code && sem5) map.set(`${sem5}_${code}`, eg);
    }
    return map;
  }, [earlyGrades, loadedEarlySemester]);

  const loadedSem5 = toSem5(loadedEarlySemester);
  const loadedSemEarlyCount = useMemo(() => {
    if (loadedEarlySemester === null) return 0;
    return (Array.isArray(earlyGrades) ? earlyGrades : []).filter((eg) => {
      const s5 = toSem5(eg?.maHocKy);
      return !s5 || !loadedSem5 || s5 === loadedSem5;
    }).length;
  }, [earlyGrades, loadedEarlySemester, loadedSem5]);

  const mergedCourses = useMemo(() => {
    const official = Array.isArray(transcriptCourses) ? transcriptCourses : [];
    const earlyList = Array.isArray(earlyGrades) ? earlyGrades : [];

    const officialKeys = new Set();
    const enriched = official.map((c) => {
      const code = String(c?.maMonHoc || "").trim().toUpperCase();
      const sem5 = toSem5(c?.maHocKy) || String(c?.maHocKy || "").trim().toUpperCase();
      const key = `${sem5}_${code}`;
      officialKeys.add(key);
      const match = earlyByKey.get(key);
      const requiresMinC = isGraduationCourse(c, ctdtBlocks);
      return match?.components?.length
        ? { ...c, components: match.components, requiresMinC }
        : { ...c, requiresMinC };
    });

    const extras = [];
    for (const eg of earlyList) {
      const code = String(eg?.maMonHoc || "").trim().toUpperCase();
      const sem5 = toSem5(eg?.maHocKy || loadedEarlySemester);
      const key = `${sem5}_${code}`;
      if (!code || !sem5 || officialKeys.has(key)) continue;
      const row = {
        maHocKy: sem5,
        maMonHoc: code,
        tenMonHoc: eg.tenMonHoc || code,
        soTinChi: eg.soTinChi,
        diemSo: eg.totalGrade,
        diemChu: eg.diemChu || "--",
        isEarlyRow: true,
        components: eg.components || [],
      };
      row.requiresMinC = isGraduationCourse(row, ctdtBlocks);
      extras.push(row);
    }

    return [...extras, ...enriched];
  }, [transcriptCourses, earlyGrades, earlyByKey, loadedEarlySemester, ctdtBlocks]);

  const latestCourseByCode = useMemo(() => {
    const map = new Map();
    for (const c of mergedCourses) {
      const code = String(c?.maMonHoc || "").trim().toUpperCase();
      if (!code) continue;
      const semNum = parseSemesterNumeric(c.maHocKy);
      const prev = map.get(code);
      if (!prev || semNum >= parseSemesterNumeric(prev.maHocKy)) {
        map.set(code, c);
      }
    }
    return map;
  }, [mergedCourses]);

  const resolveComponents = (course, sem5Override) => {
    if (Array.isArray(course?.components) && course.components.length > 0) {
      return course.components;
    }
    const sem5 = toSem5(sem5Override || course?.maHocKy);
    const code = String(course?.maMonHoc || "").trim().toUpperCase();
    if (!sem5 || !code) return [];
    const earlyMatch = earlyByKey.get(`${sem5}_${code}`);
    if (Array.isArray(earlyMatch?.components) && earlyMatch.components.length > 0) {
      return earlyMatch.components;
    }
    const cached = semesterDetailsCache[sem5]?.get(code);
    return Array.isArray(cached) ? cached : [];
  };

  const loadSemesterDetails = async (sem5) => {
    if (!/^\d{5}$/.test(sem5) || !onFetchSemesterDetails) return;
    if (sem5 in semesterDetailsCache || loadingSemRef.current.has(sem5)) return;

    loadingSemRef.current.add(sem5);
    setLoadingSemesters((prev) => {
      const next = new Set(prev);
      next.add(sem5);
      return next;
    });
    setSemesterErrors((prev) => {
      if (!(sem5 in prev)) return prev;
      const next = { ...prev };
      delete next[sem5];
      return next;
    });

    try {
      const list = await onFetchSemesterDetails(toSem3(sem5));
      const compMap = new Map();
      for (const item of Array.isArray(list) ? list : []) {
        const code = String(item?.maMonHoc || "").trim().toUpperCase();
        if (code && Array.isArray(item?.components)) {
          compMap.set(code, item.components);
        }
      }
      setSemesterDetailsCache((prev) => ({ ...prev, [sem5]: compMap }));
    } catch (err) {
      setSemesterErrors((prev) => ({
        ...prev,
        [sem5]: err?.message || "Không thể tải điểm thành phần.",
      }));
    } finally {
      loadingSemRef.current.delete(sem5);
      setLoadingSemesters((prev) => {
        if (!prev.has(sem5)) return prev;
        const next = new Set(prev);
        next.delete(sem5);
        return next;
      });
    }
  };

  const handleToggleCourse = (rowKey, sem5, shouldSkipFetch) => {
    const isOpening = !expandedKeys.has(rowKey);
    setExpandedKeys((prev) => {
      const next = new Set(prev);
      if (next.has(rowKey)) next.delete(rowKey);
      else next.add(rowKey);
      return next;
    });

    if (
      isOpening &&
      /^\d{5}$/.test(sem5) &&
      !shouldSkipFetch &&
      !(sem5 in semesterDetailsCache) &&
      !loadingSemRef.current.has(sem5)
    ) {
      loadSemesterDetails(sem5);
    }
  };

  const renderComponentDrawer = (course, sem5) => {
    const letter = String(course?.diemChu || "").trim().toUpperCase();
    const components = resolveComponents(course, sem5);
    const isExempt = sem5 === "BL" || letter === "MT";
    const isPassOnly = letter === "DT" || Number(course?.soTinChi) === 0;

    return (
      <div className="course-comp-drawer">
        {isExempt ? (
          <p className="muted course-comp-empty">
            Môn miễn / chuyển điểm không có điểm thành phần.
          </p>
        ) : components.length > 0 ? (
          <div className="course-comp-grid">
            {components.map((comp, idx) => (
              <div key={`${comp.code || "comp"}_${idx}`} className="course-comp-item">
                <div className="course-comp-head">
                  <span className="course-comp-name">
                    {comp.nameVi || comp.nameEn || comp.code}
                  </span>
                  <span className="course-comp-pct mono tabular">
                    {comp.percentage}%
                  </span>
                </div>
                <strong className="course-comp-grade mono tabular">
                  {comp.grade ?? "N/A"}
                </strong>
              </div>
            ))}
          </div>
        ) : isPassOnly ? (
          <p className="muted course-comp-empty">
            Môn đạt / không tính điểm không có chi tiết thành phần.
          </p>
        ) : loadingSemesters.has(sem5) ? (
          <p className="muted course-comp-empty" role="status">
            Đang tải điểm thành phần...
          </p>
        ) : semesterErrors[sem5] ? (
          <div className="course-comp-error">
            <span className="course-comp-error-text">{semesterErrors[sem5]}</span>
            <button
              type="button"
              className="btn btn-sm"
              onClick={() => loadSemesterDetails(sem5)}
            >
              Thử lại
            </button>
          </div>
        ) : (
          <p className="muted course-comp-empty">
            MyBK chưa có chi tiết điểm thành phần cho môn này.
          </p>
        )}
      </div>
    );
  };

  const semesterSummary = useMemo(() => {
    if (semFilter === "ALL" || semFilter === "BL") return null;
    return calculateSemesterSummary(mergedCourses, semFilter);
  }, [mergedCourses, semFilter]);

  const filteredCourses = useMemo(() => {
    const q = courseSearch.trim().toLowerCase();
    return mergedCourses
      .filter((c) => {
        if (semFilter !== "ALL" && c.maHocKy !== semFilter) return false;
        if (!q) return true;
        return (
          String(c.maMonHoc || "").toLowerCase().includes(q) ||
          String(c.tenMonHoc || "").toLowerCase().includes(q)
        );
      })
      .map((c, idx) => ({ c, idx, semNum: parseSemesterNumeric(c.maHocKy) }))
      .sort((a, b) => {
        if (a.semNum !== b.semNum) return b.semNum - a.semNum;
        if (Boolean(a.c.isEarlyRow) !== Boolean(b.c.isEarlyRow)) {
          return a.c.isEarlyRow ? -1 : 1;
        }
        return a.idx - b.idx;
      })
      .map((x) => x.c);
  }, [mergedCourses, semFilter, courseSearch]);

  const effectiveDedupedCourses = useMemo(() => {
    if (Array.isArray(dedupedCourses)) return dedupedCourses;
    return deduplicateCourses(transcriptCourses).deduped;
  }, [dedupedCourses, transcriptCourses]);

  const blockGpas = useMemo(
    () => calculateBlockGpas(ctdtBlocks, effectiveDedupedCourses),
    [ctdtBlocks, effectiveDedupedCourses]
  );

  const blockGpaById = useMemo(
    () => new Map(blockGpas.map((b) => [b.id, b])),
    [blockGpas]
  );

  const gradedBlockGpas = useMemo(
    () => blockGpas.filter((b) => b.gradedCredits > 0),
    [blockGpas]
  );

  const defaultMajorBlockIds = useMemo(() => {
    const majorDefaults = gradedBlockGpas
      .filter((b) => b.isMajorDefault)
      .map((b) => b.id);
    if (majorDefaults.length > 0) return majorDefaults;
    return gradedBlockGpas.map((b) => b.id);
  }, [gradedBlockGpas]);

  const validGradedBlockIdSet = useMemo(
    () => new Set(gradedBlockGpas.map((b) => b.id)),
    [gradedBlockGpas]
  );

  const activeMajorBlockIds = useMemo(() => {
    const base = majorBlockSelection === null ? defaultMajorBlockIds : majorBlockSelection;
    return base.filter((id) => validGradedBlockIdSet.has(id));
  }, [majorBlockSelection, defaultMajorBlockIds, validGradedBlockIdSet]);

  const majorGpa = useMemo(
    () => calculateMajorGpa(ctdtBlocks, effectiveDedupedCourses, activeMajorBlockIds),
    [ctdtBlocks, effectiveDedupedCourses, activeMajorBlockIds]
  );

  const toggleMajorBlock = (blockId) => {
    const id = String(blockId);
    setMajorBlockSelection((prev) => {
      const base = prev === null ? defaultMajorBlockIds : prev;
      return base.includes(id) ? base.filter((x) => x !== id) : [...base, id];
    });
  };

  const filteredBlocks = useMemo(() => {
    const list = Array.isArray(ctdtBlocks) ? ctdtBlocks : [];
    if (blockFilter === "INCOMPLETE") return list.filter((b) => !b.completed);
    if (blockFilter === "COMPLETED") return list.filter((b) => b.completed);
    return list;
  }, [ctdtBlocks, blockFilter]);

  const totalBlockCount = Array.isArray(ctdtBlocks) ? ctdtBlocks.length : 0;
  const completedBlockCount = Array.isArray(ctdtBlocks)
    ? ctdtBlocks.filter((b) => b.completed).length
    : 0;

  const activeBlock = useMemo(() => {
    if (filteredBlocks.length === 0) return null;
    return (
      filteredBlocks.find((b) => String(b.id) === String(selectedBlockId)) ||
      filteredBlocks[0]
    );
  }, [filteredBlocks, selectedBlockId]);

  const handleLoadEarly = async () => {
    if (!onFetchEarly) return;
    await onFetchEarly(targetSem3);
  };

  const getTranscriptRowKey = (c, idx) => `t_${c.maHocKy}_${c.maMonHoc}_${idx}`;

  const renderRegulationPills = (course) => {
    const code = String(course?.maMonHoc || "").trim().toUpperCase();
    const failedMinC = isFailedGraduationMinC(course, ctdtBlocks);
    const passedGpaGrade = hasPassedGpaGrade(course);
    const isSpilledFree = spilledFreeSet.has(code) && passedGpaGrade;
    const isSurplusExcluded =
      !isSpilledFree && surplusExcludedSet.has(code) && passedGpaGrade;
    if (!failedMinC && !isSpilledFree && !isSurplusExcluded) return null;
    return (
      <>
        {failedMinC && (
          <span
            className="pill pill-danger"
            title="QĐ 1259 Khoản 14.2: môn tốt nghiệp cần tối thiểu điểm C (5.5)"
          >
            Chưa đạt (≥ C)
          </span>
        )}
        {isSpilledFree && (
          <span
            className="pill pill-info"
            title="Môn tự chọn chuyên ngành vượt định mức được dự kiến chuyển sang khối Tự chọn tự do (chờ MyBK rà soát chính thức)"
          >
            Chuyển TCTD (dự kiến)
          </span>
        )}
        {isSurplusExcluded && (
          <span
            className="pill pill-neutral"
            title="QĐ 1259 Khoản 15.1: vượt định mức tín chỉ khối tự chọn nên không tính vào GPA/TC tích lũy"
          >
            Vượt trần TC
          </span>
        )}
      </>
    );
  };

  const courseColumns = [
    {
      key: "code",
      label: "Mã môn",
      render: (c) => (
        <span className="course-code-cell">
          <IconChevronDown size={14} className="row-expand-chevron" />
          <strong className="mono">{c.maMonHoc}</strong>
        </span>
      ),
    },
    {
      key: "name",
      label: "Tên môn",
      render: (c) => {
        const compText = formatComponentsText(c.components);
        const isUpdated = updatedKeySet.has(makeGradeCourseKey(c.maHocKy, c.maMonHoc));
        return (
          <div className={`course-cell${isUpdated ? " row-updated" : ""}`}>
            <div className="row" style={{ gap: "0.4rem" }}>
              <span>{c.tenMonHoc}</span>
              {c.isEarlyRow && <span className="pill pill-info">Mới</span>}
              {isUpdated && <span className="pill pill-success">Vừa cập nhật</span>}
              {renderRegulationPills(c)}
            </div>
            {compText && <div className="early-components muted tabular">{compText}</div>}
          </div>
        );
      },
    },
    {
      key: "hk",
      label: "Học kỳ",
      render: (c) => (
        <span className="nowrap tabular" title={c.maHocKy}>
          {formatSemesterShort(c.maHocKy)}
        </span>
      ),
    },
    { key: "tc", label: "TC", render: (c) => <span className="mono">{c.soTinChi}</span> },
    { key: "score", label: "Hệ 10", render: (c) => <span className="mono">{formatScore10(c.diemSo)}</span> },
    {
      key: "letter",
      label: "Điểm chữ",
      render: (c) =>
        c.isEarlyRow && c.diemSo === null ? (
          <span className="muted nowrap">Chưa có điểm</span>
        ) : (
          <GradeChip letter={c.diemChu} label={formatLetter(c.diemChu)} />
        ),
    },
  ];

  const isBlockCourseExpandable = (c) => {
    const code = String(c?.maMonHoc || "").trim().toUpperCase();
    if (latestCourseByCode.has(code)) return true;
    const letter = String(c?.diemChu || "").trim().toUpperCase();
    return Boolean(letter && letter !== "--");
  };

  const getBlockRowSem5 = (c) => {
    const code = String(c?.maMonHoc || "").trim().toUpperCase();
    const matched = latestCourseByCode.get(code);
    const rawSem = String(matched?.maHocKy || "").trim().toUpperCase();
    if (rawSem === "BL") return "BL";
    return toSem5(rawSem);
  };

  const blockCourseColumns = [
    {
      key: "code",
      label: "Mã môn",
      render: (c) => (
        <span className="course-code-cell">
          {isBlockCourseExpandable(c) && (
            <IconChevronDown size={14} className="row-expand-chevron" />
          )}
          <strong className="mono">{c.maMonHoc}</strong>
        </span>
      ),
    },
    {
      key: "name",
      label: "Tên môn",
      render: (c) => {
        const pills = renderRegulationPills(c);
        if (!pills) return c.tenMonHoc;
        return (
          <div className="row" style={{ gap: "0.4rem" }}>
            <span>{c.tenMonHoc}</span>
            {pills}
          </div>
        );
      },
    },
    { key: "tc", label: "TC", render: (c) => <span className="mono">{c.soTinChi}</span> },
    { key: "score", label: "Hệ 10", render: (c) => <span className="mono">{formatScore10(c.diemSo)}</span> },
    {
      key: "letter",
      label: "Điểm chữ",
      render: (c) => <GradeChip letter={c.diemChu} label={formatLetter(c.diemChu)} />,
    },
  ];

  const segOptions = [
    { id: "transcript", label: "Theo học kỳ" },
    { id: "ctdt", label: "Chương trình học" },
    { id: "outside", label: "Ngoài khung", count: outsideCtdt?.length || 0 },
  ];

  return (
    <div className="stack">
      <div>
        <div className="segmented" role="group" aria-label="Chế độ xem bảng điểm">
          {segOptions.map((opt) => {
            const pressed = subView === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                className="seg-btn"
                aria-pressed={pressed}
                onClick={() => setSubView(opt.id)}
              >
                {pressed && (
                  <motion.span
                    layoutId="bk-transcript-seg-pill"
                    className="seg-pill-bg"
                    transition={SPRING_PILL}
                    aria-hidden="true"
                  />
                )}
                <span className="seg-label">
                  {opt.label}
                  {typeof opt.count === "number" && (
                    <span className="seg-count mono">{opt.count}</span>
                  )}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {subView === "transcript" && (
        <section className="panel stack">
          <div className="row-between">
            <h2 style={{ margin: 0, fontSize: "1rem" }}>
              Chi tiết điểm · {filteredCourses.length} môn
            </h2>
            <div className="row" style={{ gap: "0.45rem" }}>
              <input
                className="input input-sm"
                style={{ inlineSize: "190px" }}
                type="search"
                aria-label="Tìm môn trong bảng điểm"
                placeholder="Tìm mã hoặc tên môn"
                value={courseSearch}
                onChange={(e) => setCourseSearch(e.target.value)}
              />
              <select
                className="bk-select bk-select-sm"
                style={{ inlineSize: "auto", minInlineSize: "168px" }}
                aria-label="Lọc theo học kỳ"
                value={semFilter}
                onChange={(e) => setSemFilter(e.target.value)}
              >
                <option value="ALL">Tất cả học kỳ</option>
                {semesters.map((s) => (
                  <option key={s} value={s}>
                    {formatSemesterOption(s)}
                  </option>
                ))}
              </select>
              {onFetchEarly && (
                <button
                  type="button"
                  className="btn btn-sm"
                  disabled={earlyLoading}
                  title={`Tải điểm thành phần và tổng kết mới cho ${targetSemLabel}`}
                  onClick={handleLoadEarly}
                >
                  <IconRefresh size={14} />
                  {earlyLoading ? "Đang tải..." : "Tải điểm mới"}
                </button>
              )}
              <button
                type="button"
                className="btn btn-sm btn-quiet"
                onClick={() =>
                  downloadCsvFile(
                    `bk-transcript-${profile?.mssv || "student"}.csv`,
                    buildTranscriptCsv({ profile, summary, courses: filteredCourses })
                  )
                }
              >
                <IconDownload size={14} />
                Xuất CSV
              </button>
              <button
                type="button"
                className="btn btn-sm btn-quiet"
                onClick={() => window.print()}
              >
                <IconPrinter size={14} />
                In / PDF
              </button>
            </div>
          </div>

          {earlyError && (
            <div className="notice notice-danger" role="alert">
              {earlyError}
            </div>
          )}

          {loadedEarlySemester !== null && (
            <div className="early-inline-bar">
              <span className="muted tabular">
                {loadedSemEarlyCount > 0
                  ? `Đã tải ${loadedSemEarlyCount} môn kỳ ${formatSemesterOption(loadedSem5)}`
                  : `Chưa có điểm mới cho ${formatSemesterOption(loadedSem5)}`}
              </span>
              {hasGradedEarly && onToggleMergeEarly && (
                <label className="roadmap-check" style={{ fontSize: "0.82rem" }}>
                  <input
                    type="checkbox"
                    checked={mergeEarlyEnabled}
                    onChange={(e) => onToggleMergeEarly(e.target.checked)}
                  />
                  <span>Tính kèm GPA dự kiến</span>
                </label>
              )}
            </div>
          )}

          {semesterSummary && (
            <div
              className="sem-summary-bar"
              role="region"
              aria-label={`Tóm tắt ${formatSemesterOption(semesterSummary.semesterCode)}`}
            >
              <div className="sem-summary-metrics">
                <div className="sem-summary-item">
                  <span className="sem-summary-label">GPA học kỳ</span>
                  <div className="sem-summary-value">
                    <strong className="mono tabular">
                      {semesterSummary.gpa4Exact.toFixed(4)}
                    </strong>
                    <span className="muted mono tabular">
                      Xét: {semesterSummary.gpa4Round2.toFixed(2)}
                    </span>
                  </div>
                </div>

                <div className="sem-summary-item">
                  <span className="sem-summary-label">Hệ 10</span>
                  <div className="sem-summary-value">
                    <strong className="mono tabular">
                      {semesterSummary.gpa10Exact.toFixed(4)}
                    </strong>
                  </div>
                </div>

                <div className="sem-summary-item">
                  <span className="sem-summary-label">Tín chỉ</span>
                  <div className="sem-summary-value">
                    <strong className="mono tabular">
                      {semesterSummary.passedCredits}/{semesterSummary.gradedCredits} TC đạt
                    </strong>
                    {semesterSummary.failedCredits > 0 && (
                      <span className="muted tabular">
                        {" · "}
                        {semesterSummary.failedCredits} TC rớt
                      </span>
                    )}
                    {semesterSummary.exemptCredits > 0 && (
                      <span className="muted tabular">
                        {" · "}
                        {semesterSummary.exemptCredits} TC miễn
                      </span>
                    )}
                  </div>
                </div>

                <div className="sem-summary-item">
                  <span className="sem-summary-label">Xếp loại</span>
                  <div className="sem-summary-value">
                    <span className={`pill ${getStandingPillClass(semesterSummary.standing)}`}>
                      {semesterSummary.standing}
                    </span>
                  </div>
                </div>
              </div>

              <div className="sem-summary-kkht">
                <div className="sem-summary-kkht-row">
                  <span className="sem-summary-label">KKHT</span>
                  <span
                    className={`pill ${
                      semesterSummary.kkhtAcademic.eligible ? "pill-success" : "pill-warn"
                    }`}
                    title={semesterSummary.kkhtAcademic.reason}
                  >
                    {semesterSummary.kkhtAcademic.eligible
                      ? `Đủ chuẩn xét KKHT · ${semesterSummary.kkhtAcademic.tier}`
                      : "Chưa đủ chuẩn KKHT"}
                  </span>
                  {!semesterSummary.kkhtAcademic.eligible && (
                    <span className="sem-summary-reason muted">
                      {semesterSummary.kkhtAcademic.reason}
                    </span>
                  )}
                </div>
                <span className="sem-summary-note muted">
                  {semesterSummary.kkhtAcademic.note}
                </span>
              </div>
            </div>
          )}

          {(summary?.excludedSurplusElectiveCredits || 0) > 0 && (
            <p className="muted" style={{ margin: 0, fontSize: "0.8rem" }}>
              Đã loại {summary.excludedSurplusElectiveCredits} TC tự chọn vượt định mức (QĐ 1259 Khoản 15.1) khỏi GPA và TC tích lũy.
            </p>
          )}
          {(summary?.spilledToFreeElectiveCredits || 0) > 0 && (
            <p className="muted" style={{ margin: 0, fontSize: "0.8rem" }}>
              Dự kiến chuyển {summary.spilledToFreeElectiveCredits} TC tự chọn chuyên ngành dư sang khối Tự chọn tự do (chờ MyBK rà soát danh mục loại trừ của Khoa).
            </p>
          )}

          <DataTable
            caption="Bảng điểm theo học kỳ"
            columns={courseColumns}
            rows={filteredCourses}
            getRowKey={getTranscriptRowKey}
            isRowExpandable={() => true}
            isRowExpanded={(c, idx) => expandedKeys.has(getTranscriptRowKey(c, idx))}
            onToggleRow={(c, idx) => {
              const rowKey = getTranscriptRowKey(c, idx);
              const rawSem = String(c?.maHocKy || "").trim().toUpperCase();
              const sem5 = rawSem === "BL" ? "BL" : toSem5(rawSem);
              const letter = String(c?.diemChu || "").trim().toUpperCase();
              const hasPreloaded = resolveComponents(c, sem5).length > 0;
              const skipFetch =
                hasPreloaded ||
                sem5 === "BL" ||
                letter === "MT" ||
                letter === "DT" ||
                Number(c?.soTinChi) === 0;
              handleToggleCourse(rowKey, sem5, skipFetch);
            }}
            renderExpandedRow={(c) => {
              const rawSem = String(c?.maHocKy || "").trim().toUpperCase();
              const sem5 = rawSem === "BL" ? "BL" : toSem5(rawSem);
              return renderComponentDrawer(c, sem5);
            }}
          />
        </section>
      )}

      {subView === "ctdt" && (
        <section className="panel stack">
          <div className="row-between">
            <div>
              <h2 style={{ margin: 0, fontSize: "1rem" }}>Tiến độ chương trình học</h2>
              {totalBlockCount > 0 && (
                <p className="section-sub" style={{ marginTop: "0.15rem" }}>
                  Hoàn thành {completedBlockCount}/{totalBlockCount} khối kiến thức
                </p>
              )}
            </div>
            <select
              className="bk-select bk-select-sm"
              style={{ inlineSize: "auto", minInlineSize: "172px" }}
              aria-label="Lọc khối kiến thức"
              value={blockFilter}
              onChange={(e) => setBlockFilter(e.target.value)}
            >
              <option value="ALL">Tất cả khối</option>
              <option value="INCOMPLETE">Chưa hoàn thành</option>
              <option value="COMPLETED">Đã hoàn thành</option>
            </select>
          </div>

          {totalBlockCount > 0 && (
            <div className="major-gpa-bar" role="region" aria-label="Major GPA">
              <div className="major-gpa-head">
                <div className="major-gpa-metrics-inline major-gpa-metrics">
                  <span className="sem-summary-label">Major GPA</span>
                  <strong className="major-gpa-score mono tabular">
                    {majorGpa.gpa4Exact.toFixed(4)}
                  </strong>
                  <span className="muted mono tabular">
                    Xét: {majorGpa.gpa4Round2.toFixed(2)}
                  </span>
                  <span className="muted mono tabular">
                    Hệ 10: {majorGpa.gpa10Round2.toFixed(2)}
                  </span>
                  <span className="muted tabular">
                    {majorGpa.gradedCredits} TC · {majorGpa.courseCount} môn
                  </span>
                </div>
                {gradedBlockGpas.length > 0 && (
                  <button
                    type="button"
                    className="btn btn-sm btn-quiet major-gpa-toggle"
                    aria-expanded={showMajorChips}
                    onClick={() => setShowMajorChips((v) => !v)}
                  >
                    {showMajorChips
                      ? "Ẩn chọn khối"
                      : `Chọn khối (${activeMajorBlockIds.length}/${gradedBlockGpas.length})`}
                    <IconChevronDown size={13} />
                  </button>
                )}
              </div>

              {gradedBlockGpas.length > 0 ? (
                showMajorChips && (
                  <>
                    <div className="major-gpa-chips" role="group" aria-label="Chọn khối tính Major GPA">
                      {gradedBlockGpas.map((b) => {
                        const pressed = activeMajorBlockIds.includes(b.id);
                        return (
                          <button
                            key={b.id}
                            type="button"
                            className="chip-btn"
                            aria-pressed={pressed}
                            onClick={() => toggleMajorBlock(b.id)}
                          >
                            <span>{b.name}</span>
                            <span className="mono tabular">{b.gpa4Round2.toFixed(2)}</span>
                          </button>
                        );
                      })}
                    </div>
                    {activeMajorBlockIds.length === 0 && (
                      <p className="muted" style={{ margin: 0 }}>
                        Chọn ít nhất một khối kiến thức để tính Major GPA.
                      </p>
                    )}
                  </>
                )
              ) : (
                <p className="muted" style={{ margin: 0 }}>
                  Chưa có khối kiến thức nào có môn tính điểm.
                </p>
              )}
            </div>
          )}

          {filteredBlocks.length === 0 ? (
            <p className="muted" style={{ margin: 0 }}>
              Không có khối kiến thức phù hợp.
            </p>
          ) : (
            <div className="ctdt-layout">
              <div className="ctdt-sidebar">
                <div className="ctdt-block-list" role="group" aria-label="Danh sách khối kiến thức">
                  {filteredBlocks.map((b) => {
                    const earned = Number(b.earnedCredits) || 0;
                    const required = Number(b.requiredCredits) || 0;
                    const missing = Math.max(0, required - earned);
                    const pct = required > 0 ? Math.min(100, Math.round((earned / required) * 100)) : 0;
                    const isSelected = activeBlock && String(activeBlock.id) === String(b.id);
                    const blockGpa = blockGpaById.get(String(b.id));

                    return (
                      <button
                        key={b.id}
                        type="button"
                        className="ctdt-block-btn"
                        aria-pressed={Boolean(isSelected)}
                        onClick={() => setSelectedBlockId(b.id)}
                      >
                        <div className="ctdt-block-top">
                          <strong className="ctdt-block-name">{b.name}</strong>
                          <span className="ctdt-block-tc mono nowrap">
                            {earned}/{required} TC
                          </span>
                        </div>
                        <div className="ctdt-mini-bar" aria-hidden="true">
                          <span
                            className={`ctdt-mini-fill ${b.completed ? "bg-success" : "bg-accent"}`}
                            style={{ inlineSize: `${pct}%` }}
                          />
                        </div>
                        <div className="ctdt-block-meta">
                          {b.completed ? (
                            <span className="status-inline status-success">
                              <span className="status-dot" aria-hidden="true" />
                              Hoàn thành
                            </span>
                          ) : (
                            <span className="status-inline status-warn">
                              <span className="status-dot" aria-hidden="true" />
                              Thiếu {missing} TC
                            </span>
                          )}
                          <div className="ctdt-block-meta-right">
                            {blockGpa?.gradedCredits > 0 && (
                              <span className="ctdt-block-gpa mono tabular">
                                GPA {blockGpa.gpa4Round2.toFixed(2)}
                              </span>
                            )}
                            <span className="muted mono">{pct}%</span>
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {activeBlock && (() => {
                const earned = Number(activeBlock.earnedCredits) || 0;
                const required = Number(activeBlock.requiredCredits) || 0;
                const missing = Math.max(0, required - earned);
                const pct = required > 0 ? Math.min(100, Math.round((earned / required) * 100)) : 0;
                const activeBlockGpa = blockGpaById.get(String(activeBlock.id));

                return (
                  <div className="ctdt-detail-panel">
                    <motion.div
                      key={activeBlock.id}
                      initial={{ opacity: 0, y: 4 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ duration: 0.16, ease: EASE_OUT }}
                      className="ctdt-detail-motion"
                    >
                      <div className="ctdt-detail-head">
                        <div className="row-between" style={{ gap: "0.5rem" }}>
                          <div className="row" style={{ gap: "0.5rem" }}>
                            <h3 className="ctdt-detail-title">{activeBlock.name}</h3>
                            {activeBlock.groupType && (
                              <span className="count-pill">{activeBlock.groupType}</span>
                            )}
                          </div>
                          <div className="row" style={{ gap: "0.65rem" }}>
                            <strong className="mono nowrap">
                              {earned}/{required} TC
                            </strong>
                            {activeBlock.completed ? (
                              <span className="status-inline status-success">
                                <span className="status-dot" aria-hidden="true" />
                                Hoàn thành
                              </span>
                            ) : (
                              <span className="status-inline status-warn">
                                <span className="status-dot" aria-hidden="true" />
                                Thiếu {missing} TC
                              </span>
                            )}
                          </div>
                        </div>
                        {activeBlockGpa?.gradedCredits > 0 && (
                          <div className="ctdt-detail-gpa">
                            <strong className="mono tabular">
                              GPA {activeBlockGpa.gpa4Exact.toFixed(4)}
                            </strong>
                            <span className="muted mono tabular">
                              Hệ 10: {activeBlockGpa.gpa10Exact.toFixed(2)}
                            </span>
                          </div>
                        )}
                        <div className="ctdt-mini-bar ctdt-detail-bar" aria-hidden="true">
                          <span
                            className={`ctdt-mini-fill ${activeBlock.completed ? "bg-success" : "bg-accent"}`}
                            style={{ inlineSize: `${pct}%` }}
                          />
                        </div>
                      </div>

                      <DataTable
                        caption={`Môn học trong khối ${activeBlock.name}`}
                        columns={blockCourseColumns}
                        rows={activeBlock.courses || []}
                        getRowKey={(c, idx) => `b_${activeBlock.id}_${c.maMonHoc}_${idx}`}
                        emptyText="Khối này chưa có danh sách môn chi tiết."
                        isRowExpandable={isBlockCourseExpandable}
                        isRowExpanded={(c, idx) =>
                          expandedKeys.has(`b_${activeBlock.id}_${c.maMonHoc}_${idx}`)
                        }
                        onToggleRow={(c, idx) => {
                          const rowKey = `b_${activeBlock.id}_${c.maMonHoc}_${idx}`;
                          const sem5 = getBlockRowSem5(c);
                          const code = String(c?.maMonHoc || "").trim().toUpperCase();
                          const matched = latestCourseByCode.get(code) || c;
                          const letter = String(matched?.diemChu || "").trim().toUpperCase();
                          const hasPreloaded = resolveComponents(matched, sem5).length > 0;
                          const skipFetch =
                            hasPreloaded ||
                            sem5 === "BL" ||
                            letter === "MT" ||
                            letter === "DT" ||
                            Number(matched?.soTinChi) === 0;
                          handleToggleCourse(rowKey, sem5, skipFetch);
                        }}
                        renderExpandedRow={(c) => {
                          const sem5 = getBlockRowSem5(c);
                          const code = String(c?.maMonHoc || "").trim().toUpperCase();
                          const matched = latestCourseByCode.get(code) || c;
                          return renderComponentDrawer(matched, sem5);
                        }}
                      />
                    </motion.div>
                  </div>
                );
              })()}
            </div>
          )}
        </section>
      )}

      {subView === "outside" && (
        <section className="panel">
          <div className="section-head">
            <h2>Môn ngoài khung</h2>
            <p className="section-sub">
              Các môn có tín chỉ và điểm số trong bảng điểm vẫn được tính vào GPA.
            </p>
          </div>
          <DataTable
            caption="Môn học ngoài chương trình"
            columns={[
              { key: "code", label: "Mã môn", render: (c) => <strong className="mono">{c.maMonHoc}</strong> },
              {
                key: "name",
                label: "Tên môn",
                render: (c) => {
                  const pills = renderRegulationPills(c);
                  if (!pills) return c.tenMonHoc;
                  return (
                    <div className="row" style={{ gap: "0.4rem" }}>
                      <span>{c.tenMonHoc}</span>
                      {pills}
                    </div>
                  );
                },
              },
              { key: "tc", label: "TC", render: (c) => <span className="mono">{c.soTinChi}</span> },
              { key: "score", label: "Hệ 10", render: (c) => <span className="mono">{formatScore10(c.diemSo)}</span> },
              {
                key: "letter",
                label: "Điểm chữ",
                render: (c) => <GradeChip letter={c.diemChu} label={formatLetter(c.diemChu)} />,
              },
            ]}
            rows={outsideCtdt || []}
            getRowKey={(c) => c.maMonHoc}
            emptyText="Không có môn ngoài khung."
          />
        </section>
      )}
    </div>
  );
}
