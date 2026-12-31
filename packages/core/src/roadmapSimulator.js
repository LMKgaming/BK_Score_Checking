import {
  MIN_GRADUATION_REGISTER_GPA4,
  computeReducedPlannedSemesters,
  isCoursePassed,
  isGraduationCourse,
  normalizeVi,
  parseStudentProgramInfo,
} from "./academicRules.js";
import {
  HONOR_TIERS,
  LATEST_ATTEMPT_POLICY_SEMESTER,
  LETTER_TO_GPA4,
  RETAKE_DEMOTION_RATIO,
} from "./constants.js";
import { parseSemesterNumeric } from "./gpa.js";
import {
  buildAutoPlannedCourses,
  predictHonors,
  rankRetakeCandidates,
} from "./predictor.js";
import {
  estimateSemesterTuition,
  getCourseTuitionCredits,
  isInternshipCourse,
  resolveTuitionRate,
} from "./tuitionRules.js";

const LETTER_MIDPOINT_10 = Object.freeze({
  "A+": 9.7,
  A: 8.8,
  "B+": 8.2,
  B: 7.5,
  "C+": 6.7,
  C: 6.0,
  "D+": 5.2,
  D: 4.5,
  F: 2.0,
});

const THESIS_RE = /khoa luan tot nghiep|luan van tot nghiep|do an tot nghiep/;
const PROJECT_RE = /do an chuyen nganh/;
const MAX_OPTIMIZER_POOL = 24;
const MAX_DFS_NODES = 120000;

function isEquivalentCandidate(a, b) {
  return (
    a.credits === b.credits &&
    a.retakeCreditCost === b.retakeCreditCost &&
    Math.abs(a.gain - b.gain) <= 1e-12
  );
}

function runOptimizerDfs(
  poolSlice,
  {
    neededGain,
    creditLimit,
    isBetter,
    pruneUpperBound,
    stopOnFeasible = true,
    maxNodes = MAX_DFS_NODES,
  }
) {
  const m = poolSlice.length;
  if (m === 0) return null;

  const suffixGain = new Array(m + 1).fill(0);
  const suffixMaxDensity = new Array(m + 1).fill(0);
  const suffixMaxGain = new Array(m + 1).fill(0);
  for (let i = m - 1; i >= 0; i--) {
    suffixGain[i] = suffixGain[i + 1] + poolSlice[i].gain;
    suffixMaxDensity[i] = Math.max(suffixMaxDensity[i + 1], poolSlice[i].density);
    suffixMaxGain[i] = Math.max(suffixMaxGain[i + 1], poolSlice[i].gain);
  }

  let best = null;
  const chosen = [];
  let nodes = 0;

  function dfs(idx, curCredits, curRetake, curGain, prevSkipped) {
    if (nodes >= maxNodes) return;
    nodes += 1;

    if (curGain + 1e-12 >= neededGain) {
      const candidate = {
        credits: curCredits,
        retake: curRetake,
        count: chosen.length,
        gain: curGain,
        indices: [...chosen],
      };
      if (!best || isBetter(candidate, best)) {
        best = candidate;
      }
      if (stopOnFeasible) return;
    }

    if (idx === m) return;
    if (curGain + suffixGain[idx] + 1e-12 < neededGain) return;

    if (
      best &&
      pruneUpperBound &&
      pruneUpperBound({
        idx,
        curCredits,
        curRetake,
        curGain,
        chosenCount: chosen.length,
        best,
        suffixGain,
        suffixMaxDensity,
        suffixMaxGain,
      })
    ) {
      return;
    }

    const item = poolSlice[idx];
    const skipSymmetry =
      prevSkipped && idx > 0 && isEquivalentCandidate(item, poolSlice[idx - 1]);
    if (!skipSymmetry && curCredits + item.credits <= creditLimit) {
      chosen.push(idx);
      dfs(
        idx + 1,
        curCredits + item.credits,
        curRetake + item.retakeCreditCost,
        curGain + item.gain,
        false
      );
      chosen.pop();
    }

    dfs(idx + 1, curCredits, curRetake, curGain, true);
  }

  dfs(0, 0, 0, 0, false);
  return best;
}

function roundTo(value, decimals) {
  const factor = 10 ** decimals;
  return Math.round((value + Number.EPSILON) * factor) / factor;
}

function isThesisCourse(item) {
  const name = normalizeVi(item?.tenMonHoc ?? item?.name ?? "");
  if (name.includes("de cuong")) return false;
  return THESIS_RE.test(name);
}

function isProjectCourse(item) {
  const name = normalizeVi(item?.tenMonHoc ?? item?.name ?? "");
  return PROJECT_RE.test(name);
}

function getStandingLabel(finalSummary = {}) {
  const hasRound2 =
    finalSummary.gpa4Round2 !== null &&
    finalSummary.gpa4Round2 !== undefined &&
    Number.isFinite(Number(finalSummary.gpa4Round2));
  const gpa4 = hasRound2 ? Number(finalSummary.gpa4Round2) : Number(finalSummary.gpa4Exact) || 0;
  let tierIdx = HONOR_TIERS.findIndex((t) =>
    hasRound2 ? gpa4 + 1e-12 >= t.displayThreshold : gpa4 + 1e-12 >= t.rawThreshold
  );
  if (tierIdx === -1) return "Yếu / Dưới TB";
  if (finalSummary.exceedsRetakeLimit && tierIdx <= 1) {
    tierIdx += 1;
  }
  return HONOR_TIERS[tierIdx].name;
}

export function parseSemesterParts(semCode) {
  const s = String(semCode || "").trim().toUpperCase();
  if (!s || s === "BL" || s === "EARLY") return null;

  if (/^\d{5}$/.test(s)) {
    const year = Number(s.slice(0, 4));
    const term = Number(s.slice(4));
    if (term >= 1 && term <= 3) {
      return { year, term, sem5: s };
    }
    return null;
  }

  if (/^\d{3}$/.test(s)) {
    const year = 2000 + Number(s.slice(0, 2));
    const term = Number(s.slice(2));
    if (term >= 1 && term <= 3) {
      return { year, term, sem5: `${year}${term}` };
    }
    return null;
  }

  return null;
}

export function academicYearFromSem5(sem5) {
  const parts = parseSemesterParts(sem5);
  if (!parts) return "2026-2027";
  return `${parts.year}-${parts.year + 1}`;
}

export function nextSemesterCode(semCode, { includeSummer = false } = {}) {
  const parts = parseSemesterParts(semCode);
  if (!parts) return "20261";
  if (parts.term === 1) return `${parts.year}2`;
  if (parts.term === 2) {
    return includeSummer ? `${parts.year}3` : `${parts.year + 1}1`;
  }
  return `${parts.year + 1}1`;
}

export function countCompletedMainSemesters(transcriptCourses) {
  const seen = new Set();
  for (const row of Array.isArray(transcriptCourses) ? transcriptCourses : []) {
    const parts = parseSemesterParts(row?.maHocKy);
    if (parts && (parts.term === 1 || parts.term === 2)) {
      seen.add(parts.sem5);
    }
  }
  return seen.size;
}

export function formatSemesterLabel(sem5) {
  const parts = parseSemesterParts(sem5);
  if (!parts) return String(sem5 || "");
  if (parts.term === 3) {
    return `HK hè ${parts.year}–${parts.year + 1}`;
  }
  return `HK${parts.term} ${parts.year}–${parts.year + 1}`;
}

function addItemToSemester(sem, item) {
  if (item.isRetake) {
    sem.retakes.push(item);
  } else {
    sem.courses.push(item);
  }
}

function buildSurplusExcludedCodes(baseSummary) {
  return new Set(
    (Array.isArray(baseSummary?.excludedSurplusElectiveCourses)
      ? baseSummary.excludedSurplusElectiveCourses
      : []
    )
      .map((c) => String(c?.maMonHoc ?? c?.code ?? "").trim().toUpperCase())
      .filter(Boolean)
  );
}

export function autoScheduleRoadmap({
  ctdtBlocks = [],
  baseSummary = {},
  profile = {},
  currentSemesterCode = "20261",
  startSemesterCode = null,
  defaultLetter = "A",
  targetMaxCredits = 18,
  includeSummer = false,
} = {}) {
  // Keep profile parameter accepted for future program-specific scheduling heuristics.
  void profile;
  const safeLetter = defaultLetter in LETTER_TO_GPA4 ? defaultLetter : "A";
  const maxCr = Math.max(1, Number(targetMaxCredits) || 18);

  const failedCourses = [];
  const failedCourseCodes = new Set();
  for (const c of Array.isArray(baseSummary?.dedupedCourses) ? baseSummary.dedupedCourses : []) {
    const code = String(c?.maMonHoc ?? c?.code ?? "").trim().toUpperCase();
    const isGrad = Boolean(c?.requiresMinC) || isGraduationCourse(c, ctdtBlocks);
    if (!isCoursePassed(c, { isGraduation: isGrad })) {
      if (code) failedCourseCodes.add(code);
      failedCourses.push({
        id: `retake_${code || failedCourses.length + 1}`,
        code,
        maMonHoc: code,
        name: c.tenMonHoc ? `${code} ${c.tenMonHoc}` : code,
        credits: Math.max(0, Number(c.soTinChi ?? c.credits) || 0),
        letter: safeLetter,
        isRetake: true,
        isAudit: false,
        isInternship: isInternshipCourse(c),
        isGraduation: isGrad,
        isProject: isProjectCourse(c),
        isThesis: isThesisCourse(c),
        isPlaceholder: false,
      });
    }
  }

  const plannedRaw = buildAutoPlannedCourses(ctdtBlocks, {
    existingPlanned: failedCourses.filter((f) => f.code),
    failedCourseCodes,
    defaultLetter: safeLetter,
  });

  const plannedItems = plannedRaw.map((p) => {
    const isGrad = isGraduationCourse(p, ctdtBlocks);
    return {
      id: p.id,
      code: p.code || "",
      maMonHoc: p.code || "",
      name: p.name,
      credits: Math.max(0, Number(p.credits) || 0),
      letter: p.letter,
      isRetake: false,
      isAudit: false,
      isInternship: isInternshipCourse(p),
      isGraduation: isGrad,
      isProject: isProjectCourse(p),
      isThesis: isThesisCourse(p),
      isPlaceholder: Boolean(p.isPlaceholder),
    };
  });

  const allItems = [...failedCourses, ...plannedItems];
  if (allItems.length === 0) {
    return { semesters: [] };
  }

  const thesisItems = [];
  const internshipItems = [];
  const regularItems = [];

  for (const item of allItems) {
    if (item.isThesis) {
      thesisItems.push(item);
    } else if (item.isInternship) {
      internshipItems.push(item);
    } else {
      regularItems.push(item);
    }
  }

  const startParts =
    parseSemesterParts(startSemesterCode) ||
    parseSemesterParts(nextSemesterCode(currentSemesterCode, { includeSummer: false }));
  let cursor = startParts ? startParts.sem5 : "20262";
  if (parseSemesterParts(cursor)?.term === 3) {
    cursor = nextSemesterCode(cursor, { includeSummer: false });
  }

  const mainQueue = includeSummer ? regularItems : [...regularItems, ...internshipItems];
  const mainSems = [];
  let currentSem = null;
  let currentCredits = 0;

  for (const item of mainQueue) {
    if (
      !currentSem ||
      (currentCredits > 0 && currentCredits + item.credits > maxCr)
    ) {
      currentSem = { semCode: cursor, isSummer: false, courses: [], retakes: [] };
      mainSems.push(currentSem);
      cursor = nextSemesterCode(cursor, { includeSummer: false });
      currentCredits = 0;
    }
    addItemToSemester(currentSem, item);
    currentCredits += item.credits;
  }

  const semesters = [...mainSems];
  let placedInternshipInSummer = false;

  if (includeSummer && internshipItems.length > 0) {
    let targetHk2Idx = -1;
    for (let i = semesters.length - 1; i >= 0; i--) {
      if (parseSemesterParts(semesters[i].semCode)?.term === 2) {
        targetHk2Idx = i;
        break;
      }
    }
    if (targetHk2Idx !== -1) {
      const hk2Parts = parseSemesterParts(semesters[targetHk2Idx].semCode);
      const summerSem = {
        semCode: `${hk2Parts.year}3`,
        isSummer: true,
        courses: [],
        retakes: [],
      };
      for (const item of internshipItems) addItemToSemester(summerSem, item);
      semesters.splice(targetHk2Idx + 1, 0, summerSem);
      placedInternshipInSummer = true;
    }
  }

  if (includeSummer && internshipItems.length > 0 && !placedInternshipInSummer) {
    let targetSem = mainSems[mainSems.length - 1] || null;
    const targetCredits = targetSem
      ? [...targetSem.courses, ...targetSem.retakes].reduce((s, x) => s + x.credits, 0)
      : 0;
    const internCredits = internshipItems.reduce((s, x) => s + x.credits, 0);
    if (!targetSem || (targetCredits > 0 && targetCredits + internCredits > maxCr)) {
      targetSem = { semCode: cursor, isSummer: false, courses: [], retakes: [] };
      mainSems.push(targetSem);
      semesters.push(targetSem);
      cursor = nextSemesterCode(cursor, { includeSummer: false });
    }
    for (const item of internshipItems) addItemToSemester(targetSem, item);
  }

  if (thesisItems.length > 0) {
    const thesisCredits = thesisItems.reduce((s, x) => s + x.credits, 0);
    const lastMain = mainSems[mainSems.length - 1] || null;
    const lastMainCredits = lastMain
      ? [...lastMain.courses, ...lastMain.retakes].reduce((s, x) => s + x.credits, 0)
      : 0;
    const lastOverall = semesters[semesters.length - 1] || null;

    const canReuseLastMain =
      lastMain &&
      lastOverall === lastMain &&
      (lastMainCredits === 0 || lastMainCredits + thesisCredits <= maxCr);

    if (canReuseLastMain) {
      for (const item of thesisItems) addItemToSemester(lastMain, item);
    } else {
      const thesisSem = { semCode: cursor, isSummer: false, courses: [], retakes: [] };
      for (const item of thesisItems) addItemToSemester(thesisSem, item);
      semesters.push(thesisSem);
    }
  }

  return { semesters };
}

function resolveUnlockThreshold(item, programInfo, ctdtBlocks) {
  const thresholds = programInfo.graduationThresholds;
  const isThesis = isThesisCourse(item) || isGraduationCourse(item, ctdtBlocks);
  if (isThesis) {
    return { label: "khóa luận/đồ án tốt nghiệp", ratio: thresholds.thesis };
  }
  if (isProjectCourse(item)) {
    return { label: "đồ án chuyên ngành", ratio: thresholds.project };
  }
  if (isInternshipCourse(item)) {
    if (programInfo.programType === "PFIEV") {
      const norm = normalizeVi(item?.tenMonHoc ?? item?.name ?? "");
      const isEng = norm.includes("ky su") || norm.includes("tot nghiep");
      return {
        label: isEng ? "thực tập kỹ sư" : "thực tập kỹ thuật",
        ratio: isEng ? thresholds.engInternship : thresholds.techInternship,
      };
    }
    return { label: "thực tập", ratio: thresholds.internship };
  }
  return null;
}

export function evaluateRoadmapScenario({
  baseSummary = {},
  profile = {},
  ctdtBlocks = [],
  transcriptCourses = [],
  currentSemesterCode = "20261",
  semesters = [],
  tuitionConfig = {},
} = {}) {
  void currentSemesterCode;
  const programInfo = parseStudentProgramInfo(profile);
  const plannedSemesters = programInfo.duration.plannedSemesters;
  const maxSemesters = programInfo.duration.maxSemesters;
  const requiredCredits = Number(baseSummary?.requiredCredits) || 0;
  const exemptCredits = Math.max(0, Number(baseSummary?.exemptCredits) || 0);
  const reducedPlannedSemesters = computeReducedPlannedSemesters(
    plannedSemesters,
    exemptCredits,
    requiredCredits || 1
  );

  const effectiveTuitionConfig = {
    ...tuitionConfig,
    programType: tuitionConfig?.programType || programInfo.programType,
    admissionYear:
      tuitionConfig?.admissionYear !== undefined && tuitionConfig?.admissionYear !== null
        ? tuitionConfig.admissionYear
        : programInfo.admissionYear,
  };

  const normalizedSemesters = (Array.isArray(semesters) ? semesters : [])
    .map((s, idx) => {
      const parts = parseSemesterParts(s?.semCode);
      const semCode = parts ? parts.sem5 : String(s?.semCode || "").trim();
      return {
        idx,
        semNum: parseSemesterNumeric(semCode),
        semCode,
        isSummer: Boolean(s?.isSummer) || parts?.term === 3,
        courses: Array.isArray(s?.courses) ? s.courses : [],
        retakes: Array.isArray(s?.retakes) ? s.retakes : [],
      };
    })
    .sort((a, b) => (a.semNum !== b.semNum ? a.semNum - b.semNum : a.idx - b.idx));

  // Pre-pass: roll summer internship tuition credits into preceding non-empty HK2 (YYYY2).
  const hk2Set = new Set(
    normalizedSemesters
      .filter(
        (s) =>
          !s.isSummer &&
          parseSemesterParts(s.semCode)?.term === 2 &&
          s.courses.length + s.retakes.length > 0
      )
      .map((s) => s.semCode)
  );
  const rolledInBySem5 = new Map();
  const unmatchedInternshipBySem5 = new Map();
  let unmatchedInternshipCredits = 0;

  for (const s of normalizedSemesters) {
    if (!s.isSummer) continue;
    const allItems = [...s.courses, ...s.retakes];
    const rollCredits = allItems.reduce(
      (sum, item) => sum + (isInternshipCourse(item) ? getCourseTuitionCredits(item) : 0),
      0
    );
    if (rollCredits <= 0) continue;
    const parts = parseSemesterParts(s.semCode);
    const prevHk2 = parts ? `${parts.year}2` : null;
    if (prevHk2 && hk2Set.has(prevHk2)) {
      rolledInBySem5.set(prevHk2, (rolledInBySem5.get(prevHk2) || 0) + rollCredits);
    } else {
      unmatchedInternshipBySem5.set(
        s.semCode,
        (unmatchedInternshipBySem5.get(s.semCode) || 0) + rollCredits
      );
      unmatchedInternshipCredits += rollCredits;
    }
  }

  const surplusExcludedCodes = buildSurplusExcludedCodes(baseSummary);

  const courseMap = new Map();
  for (const c of Array.isArray(baseSummary?.dedupedCourses) ? baseSummary.dedupedCourses : []) {
    const code = String(c?.maMonHoc ?? c?.code ?? "").trim().toUpperCase();
    const credits = Number(c?.soTinChi ?? c?.credits) || 0;
    const letter = String(c?.diemChu || "").trim().toUpperCase();
    if (!code || credits <= 0 || !(letter in LETTER_TO_GPA4)) continue;
    const gpa4 = LETTER_TO_GPA4[letter];
    const diemSo = Number.isFinite(Number(c.diemSo))
      ? Number(c.diemSo)
      : LETTER_MIDPOINT_10[letter];
    const requiresMinC = Boolean(c.requiresMinC) || isGraduationCourse(c, ctdtBlocks);
    courseMap.set(code, {
      ...c,
      maMonHoc: code,
      soTinChi: credits,
      diemChu: letter,
      gpa4,
      diemSo,
      requiresMinC,
      isRetake: Boolean(c.isRetake),
      isImprovement: Boolean(c.isImprovement),
    });
  }

  const hasSyntheticBase = courseMap.size === 0 && (Number(baseSummary?.gradedCredits) || 0) > 0;
  const syntheticGradedCredits = hasSyntheticBase ? Number(baseSummary.gradedCredits) || 0 : 0;
  const syntheticPassedCredits = hasSyntheticBase
    ? Number(baseSummary.passedGradedCredits ?? baseSummary.earnedCredits) || 0
    : 0;
  const syntheticPoints4 = hasSyntheticBase ? Number(baseSummary.totalGradePoints4) || 0 : 0;
  const syntheticWeighted10 = hasSyntheticBase ? Number(baseSummary.totalWeighted10) || 0 : 0;

  let retakeCredits = Number(baseSummary?.retakeCredits) || 0;
  let improvementCredits = Number(baseSummary?.improvementCredits) || 0;
  const completedMainSemCodes = new Set();
  for (const row of Array.isArray(transcriptCourses) ? transcriptCourses : []) {
    const parts = parseSemesterParts(row?.maHocKy);
    if (parts && (parts.term === 1 || parts.term === 2)) {
      completedMainSemCodes.add(parts.sem5);
    }
  }
  const completedMainSems = completedMainSemCodes.size;

  function computeStats() {
    let gradedCredits = syntheticGradedCredits;
    let passedGradedCredits = syntheticPassedCredits;
    let totalGradePoints4 = syntheticPoints4;
    let totalWeighted10 = syntheticWeighted10;

    for (const c of courseMap.values()) {
      if (surplusExcludedCodes.has(c.maMonHoc)) continue;
      gradedCredits += c.soTinChi;
      if (isCoursePassed(c, { isGraduation: c.requiresMinC })) {
        passedGradedCredits += c.soTinChi;
      }
      totalGradePoints4 += c.gpa4 * c.soTinChi;
      totalWeighted10 += c.diemSo * c.soTinChi;
    }

    const failedCredits = gradedCredits - passedGradedCredits;
    const gpa4Exact = gradedCredits > 0 ? totalGradePoints4 / gradedCredits : 0;
    const gpa10Exact = gradedCredits > 0 ? totalWeighted10 / gradedCredits : 0;
    const earnedCredits = passedGradedCredits + exemptCredits;
    const effectiveRequired = requiredCredits > 0 ? requiredCredits : earnedCredits;
    const remainingCredits = Math.max(0, effectiveRequired - earnedCredits);
    const retakeRatio = effectiveRequired > 0 ? retakeCredits / effectiveRequired : 0;

    return {
      gradedCredits,
      passedGradedCredits,
      failedCredits,
      totalGradePoints4,
      totalWeighted10,
      gpa4Exact,
      gpa10Exact,
      earnedCredits,
      effectiveRequired,
      remainingCredits,
      retakeRatio,
      exceedsRetakeLimit: retakeRatio > RETAKE_DEMOTION_RATIO,
    };
  }

  let mainSemCountSoFar = 0;
  let totalTuition = 0;
  let hasSummerTerm = false;
  let endSemesterCode = null;
  let hasRuleViolations = false;
  const projectedTrendPoints = [];
  const semesterResults = [];

  for (const s of normalizedSemesters) {
    const parts = parseSemesterParts(s.semCode);
    const allItems = [...s.courses, ...s.retakes];
    const hasItems = allItems.length > 0;
    const isAlreadyCompleted =
      !s.isSummer && hasItems && completedMainSemCodes.has(s.semCode);

    if (hasItems) {
      endSemesterCode = s.semCode;
      if (s.isSummer) hasSummerTerm = true;
    }
    if (!s.isSummer && hasItems && !isAlreadyCompleted) {
      mainSemCountSoFar += 1;
    }

    const mainSemIndex = completedMainSems + mainSemCountSoFar;
    const isOverdue = hasItems && mainSemIndex > plannedSemesters;
    const exceedsMaxDuration = !s.isSummer && hasItems && mainSemIndex > maxSemesters;
    const warnings = [];
    if (isAlreadyCompleted) {
      warnings.push({
        code: "already_completed_semester",
        severity: "warn",
        message:
          "Học kỳ này đã có điểm thật trên MyBK — hãy đối soát lộ trình để tránh tính trùng học phí và điểm.",
      });
    }

    const prevStats = computeStats();
    const prevGpa4Round2 = roundTo(prevStats.gpa4Exact, 2);
    const prevEarnRatio =
      prevStats.effectiveRequired > 0 ? prevStats.earnedCredits / prevStats.effectiveRequired : 0;

    let regularAcademicCredits = 0;
    let auditAcademicCredits = 0;
    for (const item of allItems) {
      const cr = Math.max(0, Number(item?.credits ?? item?.soTinChi) || 0);
      if (item?.isAudit) {
        auditAcademicCredits += cr;
      } else {
        regularAcademicCredits += cr;
        // Unlock gates (QĐ 1260 Khoản 5.5 & PL4 mục 6)
        const gate = resolveUnlockThreshold(item, programInfo, ctdtBlocks);
        if (gate) {
          if (prevStats.effectiveRequired > 0 && prevEarnRatio + 1e-9 < gate.ratio) {
            warnings.push({
              code: "unlock_credits",
              severity: "warn",
              message: `Chưa đủ ${(gate.ratio * 100).toFixed(1).replace(/\.0$/, "")}% tín chỉ tích lũy để đăng ký ${gate.label} (${(prevEarnRatio * 100).toFixed(1)}%).`,
            });
          }
          if (prevStats.gradedCredits > 0 && prevGpa4Round2 < MIN_GRADUATION_REGISTER_GPA4) {
            warnings.push({
              code: "unlock_gpa",
              severity: "warn",
              message: `GPA tích lũy (${prevGpa4Round2.toFixed(2)}) dưới 2.00 khi đăng ký ${gate.label}.`,
            });
          }
        }
      }
    }
    const totalAcademicCredits = regularAcademicCredits + auditAcademicCredits;

    let semGradedCredits = 0;
    let semPts4 = 0;
    let semPts10 = 0;
    let semIdx = 0;

    for (const item of allItems) {
      if (item?.isAudit) continue;
      const credits = Math.max(0, Number(item?.credits ?? item?.soTinChi) || 0);
      const letter = String(item?.letter ?? item?.diemChu ?? "").trim().toUpperCase();
      if (credits <= 0 || !(letter in LETTER_TO_GPA4)) continue;

      const gpa4 = LETTER_TO_GPA4[letter];
      const diemSo = Number.isFinite(Number(item?.score10 ?? item?.diemSo))
        ? Number(item.score10 ?? item.diemSo)
        : LETTER_MIDPOINT_10[letter];
      const code = String(item?.code ?? item?.maMonHoc ?? "").trim().toUpperCase();
      const isGrad = Boolean(item?.isGraduation) || isGraduationCourse(item, ctdtBlocks);

      semGradedCredits += credits;
      semPts4 += gpa4 * credits;
      semPts10 += diemSo * credits;

      if (isGrad && gpa4 < MIN_GRADUATION_REGISTER_GPA4) {
        warnings.push({
          code: "graduation_min_c",
          severity: "warn",
          message: `Môn tốt nghiệp ${code || item?.name || ""} cần tối thiểu điểm C (hiện tại ${letter}).`,
        });
      }

      if (code && courseMap.has(code)) {
        const existing = courseMap.get(code);
        if (s.semNum >= LATEST_ATTEMPT_POLICY_SEMESTER && gpa4 < existing.gpa4) {
          warnings.push({
            code: "tb436_lower_grade",
            severity: "warn",
            message: `Theo TB 436, điểm mới (${letter}) của ${code} thấp hơn điểm cũ (${existing.diemChu}) sẽ ghi đè điểm cũ.`,
          });
        }
        const wasFailed = !isCoursePassed(existing, { isGraduation: existing.requiresMinC });
        const becomesFailed = !isCoursePassed(
          { gpa4, diemChu: letter },
          { isGraduation: isGrad || existing.requiresMinC }
        );
        if (wasFailed || becomesFailed) {
          if (!existing.isRetake) {
            retakeCredits += existing.soTinChi;
            existing.isRetake = true;
          }
        } else if (!existing.isImprovement) {
          improvementCredits += existing.soTinChi;
          existing.isImprovement = true;
        }
        existing.gpa4 = gpa4;
        existing.diemChu = letter;
        existing.diemSo = diemSo;
        existing.requiresMinC = existing.requiresMinC || isGrad;
      } else {
        semIdx += 1;
        const key = code || `PLAN_${s.semCode}_${item?.id || semIdx}`;
        courseMap.set(key, {
          maMonHoc: key,
          tenMonHoc: item?.name ?? item?.tenMonHoc ?? key,
          soTinChi: credits,
          diemChu: letter,
          gpa4,
          diemSo,
          requiresMinC: isGrad,
          isRetake: Boolean(item?.isRetake),
          isImprovement: false,
          isPlanned: true,
        });
      }
    }

    const afterStats = computeStats();

    if (!s.isSummer && hasItems) {
      const limits = programInfo.creditLimits;
      const isFinalMainSemester = afterStats.remainingCredits === 0;
      if (regularAcademicCredits < limits.minCreditsMain && !isFinalMainSemester) {
        warnings.push({
          code: "under_min_credits",
          severity: "warn",
          message: `Đăng ký ${regularAcademicCredits} TC dưới mức tối thiểu ${limits.minCreditsMain} TC/HK chính.`,
        });
      }
      if (regularAcademicCredits > limits.maxCreditsMain) {
        warnings.push({
          code: "over_max_credits",
          severity: "error",
          message: `Đăng ký ${regularAcademicCredits} TC vượt mức tối đa ${limits.maxCreditsMain} TC/HK chính.`,
        });
      }
      if (auditAcademicCredits > limits.maxAuditCreditsMain) {
        warnings.push({
          code: "over_max_audit_credits",
          severity: "error",
          message: `Học dự thính ${auditAcademicCredits} TC vượt tối đa ${limits.maxAuditCreditsMain} TC/HK.`,
        });
      }
      if (totalAcademicCredits > limits.maxTotalWithAuditMain) {
        warnings.push({
          code: "over_max_total_credits",
          severity: "error",
          message: `Tổng ${totalAcademicCredits} TC (kể cả dự thính) vượt mức tối đa ${limits.maxTotalWithAuditMain} TC.`,
        });
      }
    }

    if (exceedsMaxDuration) {
      warnings.push({
        code: "exceeds_max_duration",
        severity: "error",
        message: `HK chính thứ ${mainSemIndex} vượt thời gian đào tạo tối đa (${maxSemesters} HK).`,
      });
    } else if (!s.isSummer && isOverdue) {
      warnings.push({
        code: "overdue_duration",
        severity: "warn",
        message: `HK chính thứ ${mainSemIndex} vượt thời gian thiết kế (${plannedSemesters} HK) — áp dụng học phí quá hạn.`,
      });
    }

    if (unmatchedInternshipBySem5.has(s.semCode)) {
      const cr = unmatchedInternshipBySem5.get(s.semCode);
      warnings.push({
        code: "unmatched_summer_internship",
        severity: "warn",
        message: `Có ${cr} TC thực tập hè nhưng không tìm thấy HK2 liền trước trong lộ trình để gộp học phí.`,
      });
    }

    if (afterStats.exceedsRetakeLimit && !prevStats.exceedsRetakeLimit) {
      warnings.push({
        code: "exceeds_retake_limit",
        severity: "warn",
        message: `Tỷ lệ tín chỉ học lại vượt ngưỡng 5% (${(afterStats.retakeRatio * 100).toFixed(2)}%) — bị hạ bậc tốt nghiệp Xuất sắc/Giỏi.`,
      });
    }

    const rolledInInternshipCredits = !s.isSummer ? rolledInBySem5.get(s.semCode) || 0 : 0;
    const academicYear = academicYearFromSem5(s.semCode);
    const semesterTerm = parts?.term || (s.isSummer ? 3 : 1);
    const tuition = estimateSemesterTuition(
      {
        semCode: s.semCode,
        isSummer: s.isSummer,
        courses: s.courses,
        retakes: s.retakes,
        rolledInInternshipCredits,
      },
      {
        ...effectiveTuitionConfig,
        academicYear,
        semesterTerm,
        isOverdue,
      }
    );
    totalTuition += tuition.totalTuition;

    const semGpa4 = semGradedCredits > 0 ? semPts4 / semGradedCredits : 0;
    const semGpa10 = semGradedCredits > 0 ? semPts10 / semGradedCredits : 0;
    if (hasItems && semGradedCredits > 0) {
      projectedTrendPoints.push({
        code: s.semCode,
        hk4: roundTo(semGpa4, 2),
        cum4: roundTo(afterStats.gpa4Exact, 2),
        hk10: roundTo(semGpa10, 2),
        isProjected: true,
      });
    }

    if (warnings.some((w) => w.severity === "error" || w.severity === "warn")) {
      hasRuleViolations = true;
    }

    semesterResults.push({
      semCode: s.semCode,
      label: formatSemesterLabel(s.semCode),
      isSummer: s.isSummer,
      academicYear,
      mainSemIndex: !s.isSummer && hasItems ? mainSemIndex : null,
      isOverdue,
      exceedsMaxDuration,
      regularAcademicCredits,
      auditAcademicCredits,
      totalAcademicCredits,
      rolledInInternshipCredits,
      semesterGpa4: roundTo(semGpa4, 4),
      semesterGpa10: roundTo(semGpa10, 4),
      cumGpa4Exact: roundTo(afterStats.gpa4Exact, 4),
      cumGpa4Round2: roundTo(afterStats.gpa4Exact, 2),
      cumGpa10Exact: roundTo(afterStats.gpa10Exact, 4),
      earnedCredits: afterStats.earnedCredits,
      remainingCredits: afterStats.remainingCredits,
      retakeCredits: afterStats.retakeCredits,
      improvementCredits: afterStats.improvementCredits,
      retakeRatio: roundTo(afterStats.retakeRatio, 4),
      exceedsRetakeLimit: afterStats.exceedsRetakeLimit,
      tuition,
      warnings,
    });
  }

  const endStats = computeStats();
  const finalSummary = {
    gpa4Exact: roundTo(endStats.gpa4Exact, 4),
    gpa4Round2: roundTo(endStats.gpa4Exact, 2),
    gpa4Round1: roundTo(endStats.gpa4Exact, 1),
    gpa10Exact: roundTo(endStats.gpa10Exact, 4),
    gpa10Round2: roundTo(endStats.gpa10Exact, 2),
    totalGradePoints4: roundTo(endStats.totalGradePoints4, 4),
    totalWeighted10: roundTo(endStats.totalWeighted10, 4),
    gradedCredits: endStats.gradedCredits,
    passedGradedCredits: endStats.passedGradedCredits,
    failedCredits: endStats.failedCredits,
    exemptCredits,
    earnedCredits: endStats.earnedCredits,
    requiredCredits: endStats.effectiveRequired,
    remainingCredits: endStats.remainingCredits,
    retakeCredits,
    improvementCredits,
    retakeRatio: roundTo(endStats.retakeRatio, 4),
    exceedsRetakeLimit: endStats.exceedsRetakeLimit,
    dedupedCourses: [...courseMap.values()],
  };

  if (finalSummary.exceedsRetakeLimit) {
    hasRuleViolations = true;
  }

  const totalMainSemestersProjected = completedMainSems + mainSemCountSoFar;
  const isOverdue = totalMainSemestersProjected > plannedSemesters;
  const exceedsMaxDuration = totalMainSemestersProjected > maxSemesters;
  const semestersDelta = totalMainSemestersProjected - plannedSemesters;
  const endParts = parseSemesterParts(endSemesterCode);
  const earlyGraduationAward =
    finalSummary.remainingCredits === 0 && totalMainSemestersProjected < plannedSemesters;

  const hasPriorSummerTerm = (Array.isArray(transcriptCourses) ? transcriptCourses : []).some(
    (row) => parseSemesterParts(row?.maHocKy)?.term === 3
  );

  // QĐ 1259 PL3: must complete program by end of standard HK2 ("không tính học kỳ hè");
  // prior intermediate summer terms are reported via hasPriorSummerTerm for visibility.
  const goldReasons = [];
  if (finalSummary.remainingCredits > 0) {
    goldReasons.push("Chưa hoàn thành đủ tín chỉ tốt nghiệp");
  }
  if (isOverdue) {
    goldReasons.push("Vượt thời gian thiết kế chương trình");
  }
  if (hasSummerTerm || endParts?.term === 3) {
    goldReasons.push("Có học kỳ hè (không tính học kỳ hè khi xét Huy chương Vàng)");
  }
  if (finalSummary.gpa4Round2 < 3.2) {
    goldReasons.push("GPA tích lũy dưới mức Giỏi (3.20)");
  }
  if (finalSummary.retakeCredits > 0) {
    goldReasons.push("Có tín chỉ học lại do không đạt");
  }
  if (finalSummary.exceedsRetakeLimit) {
    goldReasons.push("Vượt ngưỡng 5% tín chỉ học lại");
  }

  return {
    programInfo,
    semesters: semesterResults,
    finalSummary,
    predictions: predictHonors(finalSummary),
    totalTuition,
    endSemesterCode,
    completedMainSemesters: completedMainSems,
    addedMainSemesters: mainSemCountSoFar,
    totalMainSemestersProjected,
    plannedSemesters,
    reducedPlannedSemesters,
    maxSemesters,
    isOverdue,
    exceedsMaxDuration,
    semestersDelta,
    hasSummerTerm,
    hasPriorSummerTerm,
    unmatchedInternshipCredits,
    earlyGraduationAward,
    goldMedalEligible: {
      eligible: goldReasons.length === 0,
      reasons: goldReasons,
      manualCriteriaNote:
        "Cần đáp ứng thêm: ĐRL Xuất sắc, điểm bảo vệ khóa luận/đồ án >= 8.0, top 10 ngành.",
    },
    hasRuleViolations,
    projectedTrendPoints,
  };
}

export function optimizeRetakeCombination({
  baseSummary = {},
  targetTierKey = "very_good",
  excludedCodes = [],
  targetLetter = "A",
  maxCredits = 18,
  freeSlotCredits = 0,
  futureCredits = 0,
  futurePoints4 = 0,
  tuitionConfig = {},
  semCode = "",
  maxOptions = 4,
} = {}) {
  const safeMaxOptions = Math.max(1, Math.min(8, Math.trunc(Number(maxOptions) || 4)));
  const tier =
    HONOR_TIERS.find((t) => t.key === targetTierKey) ||
    HONOR_TIERS.find((t) => t.key === "very_good");
  const rawLetter = String(targetLetter || "A").trim().toUpperCase();
  const safeLetter = rawLetter in LETTER_TO_GPA4 ? rawLetter : "A";
  const targetGpa = LETTER_TO_GPA4[safeLetter];
  const excludedSet = new Set(
    (Array.isArray(excludedCodes) ? excludedCodes : [])
      .map((c) => String(c || "").trim().toUpperCase())
      .filter(Boolean)
  );
  const surplusExcludedCodes = buildSurplusExcludedCodes(baseSummary);

  const baseGradedCredits = Number(baseSummary?.gradedCredits) || 0;
  const hasPoints4 =
    baseSummary?.totalGradePoints4 !== null &&
    baseSummary?.totalGradePoints4 !== undefined &&
    baseSummary?.totalGradePoints4 !== "" &&
    typeof baseSummary?.totalGradePoints4 !== "boolean" &&
    Number.isFinite(Number(baseSummary.totalGradePoints4));
  const basePoints4 = hasPoints4
    ? Number(baseSummary.totalGradePoints4)
    : (Number(baseSummary?.gpa4Exact) || 0) * baseGradedCredits;
  const extraCr = Math.max(0, Number(futureCredits) || 0);
  const extraPts4 = extraCr > 0 ? Math.max(0, Number(futurePoints4) || 0) : 0;
  const effectiveGradedCredits = baseGradedCredits + extraCr;
  const effectivePoints4 = basePoints4 + extraPts4;
  const baseRetakeCredits = Number(baseSummary?.retakeCredits) || 0;
  const requiredCredits = Number(baseSummary?.requiredCredits) || effectiveGradedCredits || 1;
  const maxCr = Math.max(0, Number(maxCredits) || 0);
  const freeSlots = Math.max(0, Number(freeSlotCredits) || 0);
  const semParts = parseSemesterParts(semCode);
  const derivedAcademicYear = semParts ? academicYearFromSem5(semParts.sem5) : undefined;
  const derivedSemesterTerm = semParts ? semParts.term : undefined;
  const rate = resolveTuitionRate({
    ...tuitionConfig,
    academicYear: tuitionConfig?.academicYear || derivedAcademicYear,
    semesterTerm: tuitionConfig?.semesterTerm ?? derivedSemesterTerm,
    isOverdue: Boolean(tuitionConfig?.isOverdue),
  });
  const tb436Warning = !semCode || parseSemesterNumeric(semCode) >= LATEST_ATTEMPT_POLICY_SEMESTER;

  const baseResult = (fields) => ({
    targetTier: tier,
    targetLetter: safeLetter,
    tb436Warning,
    ...fields,
  });

  if (effectiveGradedCredits <= 0) {
    return baseResult({
      achievable: false,
      selectedCourses: [],
      totalCredits: 0,
      retakeCreditsAdded: 0,
      improvementCreditsAdded: 0,
      projectedGpa4Exact: 0,
      projectedGpa4Round2: 0,
      exceedsRetakeLimit: false,
      freeSlotCreditsUsed: 0,
      paidCredits: 0,
      estimatedExtraTuition: 0,
      options: [],
    });
  }

  const baseGpa4 = effectivePoints4 / effectiveGradedCredits;
  if (baseGpa4 + 1e-12 >= tier.rawThreshold) {
    return baseResult({
      achievable: true,
      selectedCourses: [],
      totalCredits: 0,
      retakeCreditsAdded: 0,
      improvementCreditsAdded: 0,
      projectedGpa4Exact: roundTo(baseGpa4, 4),
      projectedGpa4Round2: roundTo(baseGpa4, 2),
      exceedsRetakeLimit: baseRetakeCredits / requiredCredits > RETAKE_DEMOTION_RATIO,
      freeSlotCreditsUsed: 0,
      paidCredits: 0,
      estimatedExtraTuition: 0,
      options: [],
    });
  }

  const neededGain = tier.rawThreshold * effectiveGradedCredits - effectivePoints4;
  const ranked = rankRetakeCandidates(baseSummary?.dedupedCourses);
  const pool = [];

  for (const { course } of ranked) {
    if (course?.isPlanned) continue;
    const code = String(course?.maMonHoc ?? course?.code ?? "").trim().toUpperCase();
    if (!code || excludedSet.has(code) || surplusExcludedCodes.has(code)) continue;
    const credits = Number(course?.soTinChi) || 0;
    const curGpa =
      typeof course?.gpa4 === "number"
        ? course.gpa4
        : LETTER_TO_GPA4[String(course?.diemChu || "").toUpperCase()] ?? 0;
    if (credits <= 0 || credits > maxCr || curGpa >= targetGpa) continue;
    const gain = (targetGpa - curGpa) * credits;
    const isFailed =
      String(course?.diemChu || "").trim().toUpperCase() === "F" || curGpa === 0;
    const retakeCreditCost = isFailed && !course?.isRetake ? credits : 0;

    pool.push({
      course,
      code,
      credits,
      curGpa,
      gain,
      density: gain / credits,
      retakeCreditCost,
    });
  }

  pool.sort((a, b) => {
    if (Math.abs(b.density - a.density) > 1e-12) return b.density - a.density;
    if (Math.abs(b.gain - a.gain) > 1e-12) return b.gain - a.gain;
    if (a.credits !== b.credits) return a.credits - b.credits;
    return a.retakeCreditCost - b.retakeCreditCost;
  });

  if (pool.length > MAX_OPTIMIZER_POOL) {
    pool.length = MAX_OPTIMIZER_POOL;
  }

  function buildOption(indices, poolSlice, { id, label, description }) {
    let totalGain = 0;
    let totalCredits = 0;
    let retakeCreditsAdded = 0;
    const selectedCourses = indices.map((idx) => {
      const item = poolSlice[idx];
      totalGain += item.gain;
      totalCredits += item.credits;
      retakeCreditsAdded += item.retakeCreditCost;
      return {
        ...item.course,
        maMonHoc: item.code,
        soTinChi: item.credits,
        currentLetter: item.course.diemChu,
        targetLetter: safeLetter,
        gainPoints4: roundTo(item.gain, 4),
        isFailedRetake: item.retakeCreditCost > 0,
      };
    });

    selectedCourses.sort((a, b) => {
      if (Math.abs(b.gainPoints4 - a.gainPoints4) > 1e-12) {
        return b.gainPoints4 - a.gainPoints4;
      }
      if (a.soTinChi !== b.soTinChi) return a.soTinChi - b.soTinChi;
      return a.maMonHoc.localeCompare(b.maMonHoc);
    });

    const projectedGpa4 = (effectivePoints4 + totalGain) / effectiveGradedCredits;
    const freeSlotCreditsUsed = Math.min(totalCredits, freeSlots);
    const paidCredits = Math.max(0, totalCredits - freeSlots);

    return {
      id,
      label,
      description,
      selectedCourses,
      totalCredits,
      courseCount: selectedCourses.length,
      retakeCreditsAdded,
      improvementCreditsAdded: totalCredits - retakeCreditsAdded,
      projectedGpa4Exact: roundTo(projectedGpa4, 4),
      projectedGpa4Round2: roundTo(projectedGpa4, 2),
      exceedsRetakeLimit:
        (baseRetakeCredits + retakeCreditsAdded) / requiredCredits > RETAKE_DEMOTION_RATIO,
      freeSlotCreditsUsed,
      paidCredits,
      estimatedExtraTuition: paidCredits * rate.creditRate,
    };
  }

  const isBetterMinCredits = (cand, best) => {
    if (cand.credits !== best.credits) return cand.credits < best.credits;
    if (cand.retake !== best.retake) return cand.retake < best.retake;
    if (cand.count !== best.count) return cand.count < best.count;
    return cand.gain > best.gain + 1e-12;
  };

  const pruneMinCredits = ({ idx, curCredits, curGain, best, suffixMaxDensity }) => {
    if (curCredits > best.credits) return true;
    const remGain = neededGain - curGain;
    const maxDensity = suffixMaxDensity[idx];
    if (maxDensity <= 0) return true;
    const minExtraCredits = Math.ceil(remGain / maxDensity - 1e-9);
    return curCredits + minExtraCredits > best.credits;
  };

  const bestMinCredits = runOptimizerDfs(pool, {
    neededGain,
    creditLimit: maxCr,
    isBetter: isBetterMinCredits,
    pruneUpperBound: pruneMinCredits,
  });

  if (!bestMinCredits) {
    return baseResult({
      achievable: false,
      selectedCourses: [],
      totalCredits: 0,
      retakeCreditsAdded: 0,
      improvementCreditsAdded: 0,
      projectedGpa4Exact: roundTo(baseGpa4, 4),
      projectedGpa4Round2: roundTo(baseGpa4, 2),
      exceedsRetakeLimit: baseRetakeCredits / requiredCredits > RETAKE_DEMOTION_RATIO,
      freeSlotCreditsUsed: 0,
      paidCredits: 0,
      estimatedExtraTuition: 0,
      options: [],
    });
  }

  const options = [];
  const seenSignatures = new Set();

  function tryPushOption(option) {
    if (!option || options.length >= safeMaxOptions) return false;
    const sig = option.selectedCourses
      .map((c) => String(c.maMonHoc || "").trim().toUpperCase())
      .sort()
      .join("|");
    if (seenSignatures.has(sig)) return false;
    seenSignatures.add(sig);
    options.push(option);
    return true;
  }

  // Strategy 1: Minimum total credits
  const opt1 = buildOption(bestMinCredits.indices, pool, {
    id: "min_credits",
    label: "Ít tín chỉ nhất",
    description: "Ưu tiên tổng số tín chỉ tối thiểu",
  });
  tryPushOption(opt1);

  // Strategy 2: Minimum number of courses
  if (options.length < safeMaxOptions) {
    const courseSortedPool = [...pool].sort((a, b) => {
      if (Math.abs(b.gain - a.gain) > 1e-12) return b.gain - a.gain;
      if (a.credits !== b.credits) return a.credits - b.credits;
      return a.retakeCreditCost - b.retakeCreditCost;
    });
    const bestMinCourses = runOptimizerDfs(courseSortedPool, {
      neededGain,
      creditLimit: maxCr,
      isBetter: (cand, best) => {
        if (cand.count !== best.count) return cand.count < best.count;
        if (cand.credits !== best.credits) return cand.credits < best.credits;
        return cand.retake < best.retake;
      },
      pruneUpperBound: ({ idx, curGain, chosenCount, best, suffixMaxGain }) => {
        if (chosenCount >= best.count) return true;
        const maxAddable = best.count - chosenCount;
        return curGain + maxAddable * suffixMaxGain[idx] + 1e-12 < neededGain;
      },
    });
    if (bestMinCourses) {
      tryPushOption(
        buildOption(bestMinCourses.indices, courseSortedPool, {
          id: "min_courses",
          label: "Ít môn nhất",
          description: "Giảm số môn phải đăng ký",
        })
      );
    }
  }

  // Strategy 3: Safe improvement only (no failed-retake credits)
  if (options.length < safeMaxOptions) {
    const safePool = pool.filter((p) => p.retakeCreditCost === 0);
    const bestSafe = runOptimizerDfs(safePool, {
      neededGain,
      creditLimit: maxCr,
      isBetter: isBetterMinCredits,
      pruneUpperBound: pruneMinCredits,
    });
    if (bestSafe) {
      tryPushOption(
        buildOption(bestSafe.indices, safePool, {
          id: "safe_improvement",
          label: "An toàn trần 5%",
          description: "Chỉ cải thiện môn đã đạt, không tăng học lại",
        })
      );
    }
  }

  // Strategy 4: Higher GPA safety margin (+4 credits max)
  if (options.length < safeMaxOptions) {
    const creditCap = Math.min(maxCr, opt1.totalCredits + 4);
    const bestMargin = runOptimizerDfs(pool, {
      neededGain,
      creditLimit: creditCap,
      stopOnFeasible: false,
      isBetter: (cand, best) => {
        if (Math.abs(cand.gain - best.gain) > 1e-9) return cand.gain > best.gain;
        if (cand.credits !== best.credits) return cand.credits < best.credits;
        if (cand.retake !== best.retake) return cand.retake < best.retake;
        return cand.count < best.count;
      },
      pruneUpperBound: ({ idx, curCredits, curGain, best, suffixGain, suffixMaxDensity }) => {
        const remCredits = creditCap - curCredits;
        const maxPossibleExtraGain = Math.min(
          suffixGain[idx],
          remCredits * suffixMaxDensity[idx]
        );
        return curGain + maxPossibleExtraGain + 1e-12 < best.gain;
      },
    });
    if (bestMargin) {
      const marginOpt = buildOption(bestMargin.indices, pool, {
        id: "max_gpa_margin",
        label: "Dư biên GPA cao hơn",
        description: "Thêm tối đa 4 TC để tạo biên an toàn",
      });
      if (marginOpt.projectedGpa4Exact > opt1.projectedGpa4Exact + 1e-6) {
        tryPushOption(marginOpt);
      }
    }
  }

  // Strategy 5: Fallback alternatives excluding each course in Strategy 1
  if (options.length < safeMaxOptions) {
    let altSeq = 0;
    for (const excludedCourse of opt1.selectedCourses) {
      if (options.length >= safeMaxOptions) break;
      const altPool = pool.filter((p) => p.code !== excludedCourse.maMonHoc);
      const bestAlt = runOptimizerDfs(altPool, {
        neededGain,
        creditLimit: maxCr,
        isBetter: isBetterMinCredits,
        pruneUpperBound: pruneMinCredits,
      });
      if (bestAlt) {
        altSeq += 1;
        tryPushOption(
          buildOption(bestAlt.indices, altPool, {
            id: `alt_${altSeq}`,
            label: "Phương án thay thế",
            description: "Tổ hợp khác bỏ qua một môn trong phương án đầu",
          })
        );
      }
    }
  }

  const primary = options[0];
  return baseResult({
    achievable: true,
    selectedCourses: primary.selectedCourses,
    totalCredits: primary.totalCredits,
    retakeCreditsAdded: primary.retakeCreditsAdded,
    improvementCreditsAdded: primary.improvementCreditsAdded,
    projectedGpa4Exact: primary.projectedGpa4Exact,
    projectedGpa4Round2: primary.projectedGpa4Round2,
    exceedsRetakeLimit: primary.exceedsRetakeLimit,
    freeSlotCreditsUsed: primary.freeSlotCreditsUsed,
    paidCredits: primary.paidCredits,
    estimatedExtraTuition: primary.estimatedExtraTuition,
    options,
  });
}

export function compareScenarios(evaluatedList = [], baselineId) {
  if (!Array.isArray(evaluatedList) || evaluatedList.length === 0) {
    return [];
  }
  const baseline = evaluatedList.find((item) => item?.id === baselineId) || evaluatedList[0];
  const baseEv = baseline?.evaluated || {};
  const baseGpa4 = Number(baseEv.finalSummary?.gpa4Exact) || 0;
  const baseTuition = Number(baseEv.totalTuition) || 0;
  const baseMainSems = Number(baseEv.totalMainSemestersProjected) || 0;

  return evaluatedList.map((item) => {
    const ev = item?.evaluated || {};
    const fs = ev.finalSummary || {};
    const gpa4Exact = Number(fs.gpa4Exact) || 0;
    const gpa4Round2 = Number(fs.gpa4Round2) || 0;
    const totalTuition = Number(ev.totalTuition) || 0;
    const totalMainSemestersProjected = Number(ev.totalMainSemestersProjected) || 0;

    return {
      id: item.id,
      name: item.name,
      gpa4Exact,
      gpa4Round2,
      standing: getStandingLabel(fs),
      endSemesterCode: ev.endSemesterCode ?? null,
      totalMainSemestersProjected,
      semestersDelta: Number(ev.semestersDelta) || 0,
      totalTuition,
      deltaGpa4: roundTo(gpa4Exact - baseGpa4, 4),
      deltaTuition: totalTuition - baseTuition,
      deltaMainSemesters: totalMainSemestersProjected - baseMainSems,
      hasRuleViolations: Boolean(ev.hasRuleViolations),
      exceedsRetakeLimit: Boolean(fs.exceedsRetakeLimit),
      isBaseline: item.id === baseline.id,
    };
  });
}

function getSemNonAuditCreditsLocal(sem) {
  const all = [
    ...(Array.isArray(sem?.courses) ? sem.courses : []),
    ...(Array.isArray(sem?.retakes) ? sem.retakes : []),
  ];
  return all.reduce(
    (sum, it) => sum + (it?.isAudit ? 0 : Math.max(0, Number(it?.credits ?? it?.soTinChi) || 0)),
    0
  );
}

/**
 * Schedules optimized retake/improvement courses into an existing roadmap's semesters,
 * updating existing retake entries or picking the earliest non-summer semester with capacity
 * (preferring 18 TC / 14 TC free-slot cap, then maxCreditsMain, else opening a new semester).
 */
export function scheduleImprovementsIntoRoadmap(
  semesters = [],
  selectedCourses = [],
  { profile = {}, currentSemesterCode = "20261" } = {}
) {
  const programInfo = parseStudentProgramInfo(profile);
  const limits = programInfo.creditLimits;
  const preferredCap =
    programInfo.trainingMode === "part_time" ? limits.designCreditsMain : 18;

  const nextSems = (Array.isArray(semesters) ? semesters : [])
    .map((s) => ({
      ...s,
      courses: Array.isArray(s?.courses) ? s.courses.map((c) => ({ ...c })) : [],
      retakes: Array.isArray(s?.retakes) ? s.retakes.map((r) => ({ ...r })) : [],
    }))
    .sort((a, b) => parseSemesterNumeric(a.semCode) - parseSemesterNumeric(b.semCode));

  const targetSemCodes = [];
  const now = Date.now();
  let seq = 0;

  for (const c of Array.isArray(selectedCourses) ? selectedCourses : []) {
    const code = String(c?.maMonHoc ?? c?.code ?? "").trim().toUpperCase();
    if (!code) continue;
    const credits = Math.max(0, Number(c?.soTinChi ?? c?.credits) || 0);
    const letter = String(c?.targetLetter ?? c?.letter ?? "A").trim().toUpperCase();
    const safeLetter = letter in LETTER_TO_GPA4 ? letter : "A";

    let existingEntry = null;
    let existingSemCode = null;
    for (const s of nextSems) {
      const found = s.retakes.find(
        (r) => String(r?.code ?? r?.maMonHoc ?? "").trim().toUpperCase() === code
      );
      if (found) {
        existingEntry = found;
        existingSemCode = s.semCode;
        break;
      }
    }
    if (existingEntry) {
      existingEntry.letter = safeLetter;
      if (existingSemCode && !targetSemCodes.includes(existingSemCode)) {
        targetSemCodes.push(existingSemCode);
      }
      continue;
    }

    let targetSem = nextSems.find(
      (s) => !s.isSummer && getSemNonAuditCreditsLocal(s) + credits <= preferredCap
    );
    if (!targetSem) {
      targetSem = nextSems.find(
        (s) => !s.isSummer && getSemNonAuditCreditsLocal(s) + credits <= limits.maxCreditsMain
      );
    }
    if (!targetSem) {
      const lastSem = nextSems[nextSems.length - 1];
      const baseSemCode = lastSem?.semCode || currentSemesterCode;
      const newSemCode = nextSemesterCode(baseSemCode, { includeSummer: false });
      targetSem = {
        semCode: newSemCode,
        isSummer: false,
        courses: [],
        retakes: [],
      };
      nextSems.push(targetSem);
      nextSems.sort((a, b) => parseSemesterNumeric(a.semCode) - parseSemesterNumeric(b.semCode));
    }

    seq += 1;
    targetSem.retakes.push({
      id: `opt_retake_${code}_${now}_${seq}`,
      code,
      maMonHoc: code,
      name: c?.tenMonHoc ? `${code} ${c.tenMonHoc}` : code,
      credits,
      letter: safeLetter,
      isRetake: true,
      isAudit: false,
      isInternship: isInternshipCourse(c),
      isGraduation: Boolean(c?.requiresMinC),
      isPlaceholder: false,
    });

    if (!targetSemCodes.includes(targetSem.semCode)) {
      targetSemCodes.push(targetSem.semCode);
    }
  }

  return {
    semesters: nextSems,
    targetSemCodes,
  };
}
