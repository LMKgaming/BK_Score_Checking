import { isCoursePassed, isGraduationBlock, isGraduationCourse, normalizeVi } from "./academicRules.js";
import {
  LATEST_ATTEMPT_POLICY_SEMESTER,
  LETTER_TO_GPA4,
  RETAKE_DEMOTION_RATIO,
  score10ToLetter,
} from "./constants.js";

function roundTo(value, decimals) {
  const factor = 10 ** decimals;
  return Math.round((value + Number.EPSILON) * factor) / factor;
}

export function parseSotctl(sotctl) {
  if (typeof sotctl !== "string") return { earned: null, required: 0 };
  const parts = sotctl.split("/").map((p) => Number.parseInt(p.trim(), 10));
  if (parts.length === 2 && Number.isFinite(parts[0]) && Number.isFinite(parts[1])) {
    return { earned: parts[0], required: parts[1] };
  }
  if (parts.length === 1 && Number.isFinite(parts[0])) {
    return { earned: parts[0], required: parts[0] };
  }
  return { earned: null, required: 0 };
}

export function isGpaEligibleCourse(row) {
  if (!row || typeof row !== "object") return false;
  const credits = Number(row.soTinChi);
  if (!Number.isFinite(credits) || credits <= 0) return false;
  const letter = String(row.diemChu || "").trim().toUpperCase();
  if (!(letter in LETTER_TO_GPA4)) return false;
  const score = Number(row.diemSo);
  if (!Number.isFinite(score) || score < 0 || score > 10) return false;
  return true;
}

function isExemptRow(row) {
  if (!row || typeof row !== "object") return false;
  const credits = Number(row.soTinChi);
  if (!Number.isFinite(credits) || credits <= 0) return false;
  const letter = String(row.diemChu || "").trim().toUpperCase();
  const sem = String(row.maHocKy || "").trim().toUpperCase();
  return (letter === "MT" || sem === "BL") && String(row.diemDat) === "1";
}

export function parseSemesterNumeric(maHocKy) {
  const s = String(maHocKy || "").trim().toUpperCase();
  if (!s || s === "BL") return 0;
  if (s === "EARLY") return 99999;
  if (/^\d{5}$/.test(s)) return Number(s);
  if (/^\d{3}$/.test(s)) return 20000 + Number(s);
  return 0;
}

function compareAttempts(a, b) {
  const scoreDiff = Number(a.diemSo) - Number(b.diemSo);
  if (Math.abs(scoreDiff) > 1e-9) return scoreDiff;
  const gpaDiff = (LETTER_TO_GPA4[a.diemChu] ?? 0) - (LETTER_TO_GPA4[b.diemChu] ?? 0);
  if (Math.abs(gpaDiff) > 1e-9) return gpaDiff;
  return String(a.maHocKy || "").localeCompare(String(b.maHocKy || ""));
}

function isFailedAttempt(row) {
  if (!row || typeof row !== "object") return false;
  const letter = String(row.diemChu || "").trim().toUpperCase();
  const score = Number(row.diemSo);
  return letter === "F" || (Number.isFinite(score) && score < 4.0) || String(row.diemDat) === "0";
}

function buildElectiveOnlyCodes(ctdtBlocks) {
  const requiredCodes = new Set();
  const electiveCodes = new Set();
  for (const block of Array.isArray(ctdtBlocks) ? ctdtBlocks : []) {
    const target = block?.isRequired ? requiredCodes : electiveCodes;
    for (const c of Array.isArray(block?.courses) ? block.courses : []) {
      const code = String(c?.maMonHoc || "").trim().toUpperCase();
      if (code) target.add(code);
    }
  }
  const onlyElective = new Set();
  for (const code of electiveCodes) {
    if (!requiredCodes.has(code)) onlyElective.add(code);
  }
  return onlyElective;
}

function isFreeElectiveBlock(block) {
  if (block?.isRequired) return false;
  const text = normalizeVi(`${block?.name || ""} ${block?.groupType || ""}`);
  return /tu chon tu do|tin chi tu do|free elective/.test(text);
}

function isSpilloverSourceBlock(block) {
  if (block?.isRequired || isFreeElectiveBlock(block)) return false;
  const text = normalizeVi(`${block?.name || ""} ${block?.groupType || ""}`);
  if (/dai cuong|ngoai ngu|anh van|phap van|tieng nhat|the chat|quoc phong|chinh tri|xa hoi|ky nang/.test(text)) {
    return false;
  }
  return true;
}

function pickOptimalElectiveSubset(courses, requiredCredits, baseCredits, basePoints4) {
  const n = courses.length;
  if (n > 20) {
    const sorted = [...courses].sort((a, b) => {
      if (Math.abs(b.gpa4 - a.gpa4) > 1e-9) return b.gpa4 - a.gpa4;
      return b.diemSo - a.diemSo;
    });
    const picked = [];
    let sum = 0;
    for (const c of sorted) {
      if (sum >= requiredCredits) break;
      picked.push(c);
      sum += c.soTinChi;
    }
    return picked;
  }

  const credits = courses.map((c) => c.soTinChi);
  const pts4 = courses.map((c) => c.gpa4 * c.soTinChi);
  const pts10 = courses.map((c) => c.diemSo * c.soTinChi);
  const suffixCredits = new Array(n + 1).fill(0);
  for (let i = n - 1; i >= 0; i--) {
    suffixCredits[i] = suffixCredits[i + 1] + credits[i];
  }

  let bestMask = -1;
  let bestGpa4 = -Infinity;
  let bestPts10 = -Infinity;
  let bestCredits = Infinity;

  function dfs(idx, mask, subCredits, subPts4, subPts10) {
    if (subCredits + suffixCredits[idx] < requiredCredits) return;

    if (idx === n) {
      const totalCredits = baseCredits + subCredits;
      const gpa4 = (basePoints4 + subPts4) / totalCredits;
      const gpaBetter = gpa4 > bestGpa4 + 1e-12;
      const gpaTie = Math.abs(gpa4 - bestGpa4) <= 1e-12;
      const pts10Better = subPts10 > bestPts10 + 1e-12;
      const pts10Tie = Math.abs(subPts10 - bestPts10) <= 1e-12;

      if (
        bestMask === -1 ||
        gpaBetter ||
        (gpaTie && pts10Better) ||
        (gpaTie && pts10Tie && subCredits < bestCredits)
      ) {
        bestMask = mask;
        bestGpa4 = gpa4;
        bestPts10 = subPts10;
        bestCredits = subCredits;
      }
      return;
    }

    dfs(
      idx + 1,
      mask | (1 << idx),
      subCredits + credits[idx],
      subPts4 + pts4[idx],
      subPts10 + pts10[idx]
    );
    dfs(idx + 1, mask, subCredits, subPts4, subPts10);
  }

  dfs(0, 0, 0, 0, 0);

  const picked = [];
  if (bestMask >= 0) {
    for (let i = 0; i < n; i++) {
      if (bestMask & (1 << i)) picked.push(courses[i]);
    }
  }
  return picked;
}

function pickMinimalCoverElectiveSubset(courses, targetCredits, baseCredits, basePoints4) {
  if (targetCredits <= 0) return [];
  const totalCredits = courses.reduce((sum, c) => sum + c.soTinChi, 0);
  if (totalCredits <= targetCredits) return [...courses];

  const n = courses.length;
  if (n > 20) {
    const sorted = [...courses].sort((a, b) => {
      if (Math.abs(b.gpa4 - a.gpa4) > 1e-9) return b.gpa4 - a.gpa4;
      return b.diemSo - a.diemSo;
    });
    const picked = [];
    let sum = 0;
    for (const c of sorted) {
      if (sum >= targetCredits) break;
      picked.push(c);
      sum += c.soTinChi;
    }
    return picked;
  }

  const credits = courses.map((c) => c.soTinChi);
  const pts4 = courses.map((c) => c.gpa4 * c.soTinChi);
  const pts10 = courses.map((c) => c.diemSo * c.soTinChi);
  const suffixCredits = new Array(n + 1).fill(0);
  for (let i = n - 1; i >= 0; i--) {
    suffixCredits[i] = suffixCredits[i + 1] + credits[i];
  }

  let bestMask = -1;
  let bestGpa4 = -Infinity;
  let bestPts10 = -Infinity;
  let bestCredits = Infinity;

  function dfs(idx, mask, subCredits, subPts4, subPts10, minCourseCredit) {
    if (subCredits >= targetCredits) {
      if (subCredits - minCourseCredit < targetCredits) {
        const total = baseCredits + subCredits;
        const gpa4 = (basePoints4 + subPts4) / total;
        const gpaBetter = gpa4 > bestGpa4 + 1e-12;
        const gpaTie = Math.abs(gpa4 - bestGpa4) <= 1e-12;
        const pts10Better = subPts10 > bestPts10 + 1e-12;
        const pts10Tie = Math.abs(subPts10 - bestPts10) <= 1e-12;

        if (
          bestMask === -1 ||
          gpaBetter ||
          (gpaTie && pts10Better) ||
          (gpaTie && pts10Tie && subCredits < bestCredits)
        ) {
          bestMask = mask;
          bestGpa4 = gpa4;
          bestPts10 = subPts10;
          bestCredits = subCredits;
        }
      }
      return;
    }

    if (subCredits + suffixCredits[idx] < targetCredits) return;
    if (idx === n) return;

    dfs(
      idx + 1,
      mask | (1 << idx),
      subCredits + credits[idx],
      subPts4 + pts4[idx],
      subPts10 + pts10[idx],
      Math.min(minCourseCredit, credits[idx])
    );
    dfs(idx + 1, mask, subCredits, subPts4, subPts10, minCourseCredit);
  }

  dfs(0, 0, 0, 0, 0, Infinity);

  const picked = [];
  if (bestMask >= 0) {
    for (let i = 0; i < n; i++) {
      if (bestMask & (1 << i)) picked.push(courses[i]);
    }
  }
  return picked;
}

function selectSurplusElectiveExclusions(dedupedCourses, ctdtBlocks) {
  const emptyResult = () => ({
    excludedCodes: new Set(),
    excludedCourses: [],
    excludedCredits: 0,
    spilledToFreeCodes: new Set(),
    spilledToFreeCourses: [],
    spilledToFreeCredits: 0,
  });

  const blocks = Array.isArray(ctdtBlocks) ? ctdtBlocks : [];
  if (blocks.length === 0) {
    return emptyResult();
  }

  const requiredCodes = new Set();
  for (const block of blocks) {
    if (!block?.isRequired) continue;
    for (const c of Array.isArray(block?.courses) ? block.courses : []) {
      const code = String(c?.maMonHoc || "").trim().toUpperCase();
      if (code) requiredCodes.add(code);
    }
  }

  const byCode = new Map(dedupedCourses.map((c) => [c.maMonHoc, c]));
  const assignedElectiveCodes = new Set();
  const overflowingBlocks = [];
  const overflowingCodes = new Set();
  let freeDeficit = 0;

  for (const block of blocks) {
    const reqCredits = Number(block?.requiredCredits);
    if (block?.isRequired || !Number.isFinite(reqCredits) || reqCredits <= 0) continue;

    const exclusivePassed = [];
    let passedSum = 0;
    const seenInBlock = new Set();

    for (const raw of Array.isArray(block?.courses) ? block.courses : []) {
      const code = String(raw?.maMonHoc || "").trim().toUpperCase();
      if (!code || seenInBlock.has(code)) continue;
      seenInBlock.add(code);
      if (requiredCodes.has(code) || assignedElectiveCodes.has(code)) continue;
      assignedElectiveCodes.add(code);

      const course = byCode.get(code);
      if (!course || !isCoursePassed(course, { isGraduation: course.requiresMinC })) continue;
      exclusivePassed.push(course);
      passedSum += course.soTinChi;
    }

    if (isFreeElectiveBlock(block)) {
      const existingFreeCredits = Math.max(passedSum, Math.max(0, Number(block?.earnedCredits) || 0));
      freeDeficit += Math.max(0, reqCredits - existingFreeCredits);
      if (passedSum > reqCredits) {
        overflowingBlocks.push({ requiredCredits: reqCredits, courses: exclusivePassed, canSpillover: false });
        for (const c of exclusivePassed) overflowingCodes.add(c.maMonHoc);
      }
    } else if (passedSum > reqCredits) {
      overflowingBlocks.push({
        requiredCredits: reqCredits,
        courses: exclusivePassed,
        canSpillover: isSpilloverSourceBlock(block),
      });
      for (const c of exclusivePassed) overflowingCodes.add(c.maMonHoc);
    }
  }

  if (overflowingBlocks.length === 0) {
    return emptyResult();
  }

  let baseCredits = 0;
  let basePoints4 = 0;
  for (const c of dedupedCourses) {
    if (overflowingCodes.has(c.maMonHoc)) continue;
    baseCredits += c.soTinChi;
    basePoints4 += c.gpa4 * c.soTinChi;
  }

  const excludedCodes = new Set();
  const excludedCourses = [];
  let excludedCredits = 0;
  const spilloverCandidates = [];

  for (const { requiredCredits, courses, canSpillover } of overflowingBlocks) {
    const picked = pickOptimalElectiveSubset(courses, requiredCredits, baseCredits, basePoints4);
    const pickedCodes = new Set(picked.map((c) => c.maMonHoc));

    for (const c of picked) {
      baseCredits += c.soTinChi;
      basePoints4 += c.gpa4 * c.soTinChi;
    }
    for (const c of courses) {
      if (!pickedCodes.has(c.maMonHoc)) {
        if (canSpillover) {
          spilloverCandidates.push(c);
        } else {
          excludedCodes.add(c.maMonHoc);
          excludedCourses.push(c);
          excludedCredits += c.soTinChi;
        }
      }
    }
  }

  const spilledToFreeCodes = new Set();
  const spilledToFreeCourses = [];
  let spilledToFreeCredits = 0;

  if (freeDeficit > 0 && spilloverCandidates.length > 0) {
    const spilled = pickMinimalCoverElectiveSubset(
      spilloverCandidates,
      freeDeficit,
      baseCredits,
      basePoints4
    );
    const spilledSet = new Set(spilled.map((c) => c.maMonHoc));
    for (const c of spilloverCandidates) {
      if (spilledSet.has(c.maMonHoc)) {
        spilledToFreeCodes.add(c.maMonHoc);
        spilledToFreeCourses.push(c);
        spilledToFreeCredits += c.soTinChi;
      } else {
        excludedCodes.add(c.maMonHoc);
        excludedCourses.push(c);
        excludedCredits += c.soTinChi;
      }
    }
  } else {
    for (const c of spilloverCandidates) {
      excludedCodes.add(c.maMonHoc);
      excludedCourses.push(c);
      excludedCredits += c.soTinChi;
    }
  }

  return {
    excludedCodes,
    excludedCourses,
    excludedCredits,
    spilledToFreeCodes,
    spilledToFreeCourses,
    spilledToFreeCredits,
  };
}

export function deduplicateCourses(rows, { electiveOnlyCodes } = {}) {
  const grouped = new Map();
  for (const row of Array.isArray(rows) ? rows : []) {
    if (!isGpaEligibleCourse(row)) continue;
    const code = String(row.maMonHoc || "").trim().toUpperCase();
    if (!code) continue;
    const normalized = {
      ...row,
      maMonHoc: code,
      soTinChi: Number(row.soTinChi),
      diemSo: Number(row.diemSo),
      diemChu: String(row.diemChu).trim().toUpperCase(),
    };
    if (!grouped.has(code)) {
      grouped.set(code, []);
    }
    grouped.get(code).push(normalized);
  }

  const deduped = [];
  let retakeCredits = 0;
  let improvementCredits = 0;
  let failedElectiveCredits = 0;

  for (const [code, attempts] of grouped.entries()) {
    const ordered = attempts
      .map((item, idx) => ({ item, idx, semNum: parseSemesterNumeric(item.maHocKy) }))
      .sort((a, b) => (a.semNum !== b.semNum ? a.semNum - b.semNum : a.idx - b.idx))
      .map((x) => x.item);
    const latest = ordered[ordered.length - 1];
    const usesLatestPolicy =
      ordered.length > 1 &&
      parseSemesterNumeric(latest.maHocKy) >= LATEST_ATTEMPT_POLICY_SEMESTER;

    let best = ordered[0];
    if (usesLatestPolicy) {
      best = latest;
    } else {
      for (let i = 1; i < ordered.length; i++) {
        if (compareAttempts(ordered[i], best) > 0) {
          best = ordered[i];
        }
      }
    }
    const gpa4 = LETTER_TO_GPA4[best.diemChu];
    const hasFailedAttempt = ordered.some(isFailedAttempt);
    // HCMUT rule: passed course re-taken for higher grade is học cải thiện (NOT counted in 5%).
    // Failed mandatory/unknown course, or failed elective retaken with same code, counts as học lại.
    const isImprovement = ordered.length > 1 && !hasFailedAttempt;
    const isDroppedFailedElective =
      hasFailedAttempt &&
      ordered.length === 1 &&
      Boolean(electiveOnlyCodes?.has(code));
    const isRetake = hasFailedAttempt && !isDroppedFailedElective;

    if (isRetake) {
      retakeCredits += best.soTinChi;
    } else if (isImprovement) {
      improvementCredits += best.soTinChi;
    } else if (isDroppedFailedElective) {
      failedElectiveCredits += best.soTinChi;
    }

    deduped.push({
      ...best,
      gpa4,
      attempts: ordered.length,
      hasFailedAttempt,
      isImprovement,
      isRetake,
      policyApplied: usesLatestPolicy ? "latest_attempt_436" : "highest_attempt_legacy",
    });
  }

  return { deduped, retakeCredits, improvementCredits, failedElectiveCredits };
}

export function normalizeEarlyGrades(rawSubjects, semesterCode = "") {
  if (!Array.isArray(rawSubjects)) return [];
  const sem = String(semesterCode || "").trim();

  return rawSubjects.map((item) => {
    const sub = item?.subject || {};
    const code = String(sub.code || "").trim().toUpperCase();
    const credits = Number(sub.numOfCredits) || 0;
    const details = Array.isArray(item?.studentSubjectGradeDetails)
      ? item.studentSubjectGradeDetails
      : [];

    let rawTotal = null;
    const components = [];

    for (const g of details) {
      const dict = g?.gradeColumnDictionary || {};
      const colCode = String(dict.code || "");
      const parsedGrade = Number.parseFloat(g?.grade);
      const gradeValue = Number.isFinite(parsedGrade) ? parsedGrade : null;

      if (colCode === "tkethp" || colCode === "tket") {
        if (colCode === "tkethp" && gradeValue !== null) {
          rawTotal = gradeValue;
        } else if (rawTotal === null && gradeValue !== null) {
          rawTotal = gradeValue;
        }
      } else {
        components.push({
          code: colCode,
          nameEn: dict.nameEn || colCode,
          nameVi: dict.nameVi || "",
          percentage: Number(g?.percentage) || 0,
          grade: g?.grade ?? "N/A",
          gradeValue,
        });
      }
    }

    const totalGrade =
      rawTotal !== null && rawTotal >= 0 && rawTotal <= 10 ? rawTotal : null;
    const letter = totalGrade !== null ? score10ToLetter(totalGrade) : null;

    return {
      maMonHoc: code,
      tenMonHoc: sub.nameVi || sub.nameEn || code,
      tenMonHocEn: sub.nameEn || "",
      soTinChi: credits,
      maHocKy: sem ? (sem.length === 3 ? `20${sem}` : sem) : "EARLY",
      totalGrade,
      diemChu: letter,
      gpa4: letter ? LETTER_TO_GPA4[letter] : null,
      components,
    };
  });
}

export function calculateExactGpa(
  transcriptCourses,
  ctdtSummary = {},
  { earlyGrades = [], ctdtBlocks = [] } = {}
) {
  const existingOfficialSemKeys = new Set();
  const existingGradedCodes = new Set();
  const baseRows = Array.isArray(transcriptCourses) ? transcriptCourses : [];

  for (const row of baseRows) {
    const code = String(row?.maMonHoc || "").trim().toUpperCase();
    if (!code) continue;
    const sem5 = normalizeSemesterCode5(row?.maHocKy);
    if (isGpaEligibleCourse(row)) {
      if (sem5) existingOfficialSemKeys.add(`${sem5}_${code}`);
      existingGradedCodes.add(code);
    } else if (String(row?.maHocKy || "").trim().toUpperCase() === "BL") {
      existingGradedCodes.add(code);
    }
  }

  let mergedEarlyCount = 0;
  let mergedEarlyCredits = 0;
  const earlyRowsToMerge = [];

  for (const eg of Array.isArray(earlyGrades) ? earlyGrades : []) {
    const code = String(eg?.maMonHoc || "").trim().toUpperCase();
    if (!code) continue;
    const egSem5 = normalizeSemesterCode5(eg?.maHocKy);
    if (egSem5) {
      if (existingOfficialSemKeys.has(`${egSem5}_${code}`)) continue;
    } else if (existingGradedCodes.has(code)) {
      continue;
    }
    const score = eg?.totalGrade;
    const credits = Number(eg?.soTinChi) || 0;
    if (credits <= 0 || typeof score !== "number" || !Number.isFinite(score) || score < 0 || score > 10) {
      continue;
    }
    const letter = eg?.diemChu && eg.diemChu in LETTER_TO_GPA4 ? eg.diemChu : score10ToLetter(score);
    earlyRowsToMerge.push({
      maHocKy: egSem5 || eg.maHocKy || "EARLY",
      maMonHoc: code,
      tenMonHoc: eg.tenMonHoc || code,
      soTinChi: credits,
      diemSo: score,
      diemChu: letter,
      diemDat: letter === "F" ? "0" : "1",
      isEarlyGrade: true,
    });
    if (egSem5) {
      existingOfficialSemKeys.add(`${egSem5}_${code}`);
    }
    existingGradedCodes.add(code);
    mergedEarlyCount += 1;
    mergedEarlyCredits += credits;
  }

  const combinedRows = earlyRowsToMerge.length > 0 ? [...baseRows, ...earlyRowsToMerge] : baseRows;
  const electiveOnlyCodes = buildElectiveOnlyCodes(ctdtBlocks);
  const { deduped, retakeCredits, improvementCredits, failedElectiveCredits } = deduplicateCourses(
    combinedRows,
    { electiveOnlyCodes }
  );

  const annotatedDeduped = deduped.map((c) => ({
    ...c,
    requiresMinC: isGraduationCourse(c, ctdtBlocks),
  }));

  const {
    excludedCodes: excludedSurplusCodes,
    excludedCourses: excludedSurplusElectiveCourses,
    excludedCredits: excludedSurplusElectiveCredits,
    spilledToFreeCourses,
    spilledToFreeCredits,
  } = selectSurplusElectiveExclusions(annotatedDeduped, ctdtBlocks);

  const exemptSeen = new Set();
  let exemptCredits = 0;
  for (const row of baseRows) {
    if (!isExemptRow(row)) continue;
    const code = String(row.maMonHoc || "").trim().toUpperCase();
    if (!code || exemptSeen.has(code)) continue;
    exemptSeen.add(code);
    exemptCredits += Number(row.soTinChi);
  }

  let gradedCredits = 0;
  let passedGradedCredits = 0;
  let totalGradePoints4 = 0;
  let totalWeighted10 = 0;

  for (const c of annotatedDeduped) {
    if (excludedSurplusCodes.has(c.maMonHoc)) continue;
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

  const { required: parsedRequired } = parseSotctl(ctdtSummary?.sotctl);
  const earnedCredits = passedGradedCredits + exemptCredits;
  const requiredCredits =
    parsedRequired > 0 ? parsedRequired : Number(ctdtSummary?.requiredCredits) || earnedCredits;
  const remainingCredits = Math.max(0, requiredCredits - earnedCredits);
  const retakeRatio = requiredCredits > 0 ? retakeCredits / requiredCredits : 0;

  return {
    gpa4Exact: roundTo(gpa4Exact, 4),
    gpa4Round2: roundTo(gpa4Exact, 2),
    gpa4Round1: roundTo(gpa4Exact, 1),
    gpa10Exact: roundTo(gpa10Exact, 4),
    gpa10Round2: roundTo(gpa10Exact, 2),
    totalGradePoints4: roundTo(totalGradePoints4, 4),
    totalWeighted10: roundTo(totalWeighted10, 4),
    gradedCredits,
    passedGradedCredits,
    failedCredits,
    exemptCredits,
    earnedCredits,
    requiredCredits,
    remainingCredits,
    retakeCredits,
    improvementCredits,
    failedElectiveCredits,
    retakeRatio: roundTo(retakeRatio, 4),
    exceedsRetakeLimit: retakeRatio > RETAKE_DEMOTION_RATIO,
    dedupedCourses: annotatedDeduped,
    excludedSurplusElectiveCourses,
    excludedSurplusElectiveCredits,
    spilledToFreeElectiveCourses: spilledToFreeCourses,
    spilledToFreeElectiveCredits: spilledToFreeCredits,
    mergedEarlyCount,
    mergedEarlyCredits,
  };
}

const KKHT_NOTE = "Chỉ xét học lực, chưa gồm ĐRL & quỹ Khoa";

function normalizeSemesterCode5(code) {
  const num = parseSemesterNumeric(code);
  return num >= 10000 && num < 99999 ? String(num) : "";
}

function getSemesterStanding(gradedCredits, gpa4Round2) {
  if (gradedCredits === 0) return "Chưa có điểm";
  if (gpa4Round2 >= 3.6) return "Xuất sắc";
  if (gpa4Round2 >= 3.2) return "Giỏi";
  if (gpa4Round2 >= 2.5) return "Khá";
  if (gpa4Round2 >= 2.0) return "Trung bình";
  if (gpa4Round2 >= 1.0) return "Yếu";
  return "Kém";
}

function evaluateKkhtAcademic(targetSem, gradedCredits, failedCredits, hasBelow5, gpa4Round2) {
  const term = targetSem ? targetSem.slice(4) : "";
  if (term === "3") {
    return {
      eligible: false,
      tier: null,
      reason: "Học kỳ hè không xét học bổng KKHT",
      note: KKHT_NOTE,
    };
  }
  if (term !== "1" && term !== "2") {
    return {
      eligible: false,
      tier: null,
      reason: "Học kỳ không xét học bổng KKHT",
      note: KKHT_NOTE,
    };
  }
  if (gradedCredits === 0) {
    return {
      eligible: false,
      tier: null,
      reason: "Chưa có môn tính điểm",
      note: KKHT_NOTE,
    };
  }
  if (gradedCredits < 14) {
    return {
      eligible: false,
      tier: null,
      reason: `Chưa đủ 14 TC tính điểm (${gradedCredits} TC)`,
      note: KKHT_NOTE,
    };
  }
  if (failedCredits > 0 || hasBelow5) {
    return {
      eligible: false,
      tier: null,
      reason: "Có môn chưa đạt hoặc dưới 5.0",
      note: KKHT_NOTE,
    };
  }
  if (gpa4Round2 < 2.5) {
    return {
      eligible: false,
      tier: null,
      reason: "GPA kỳ dưới 2.50",
      note: KKHT_NOTE,
    };
  }

  const tier = gpa4Round2 >= 3.6 ? "Xuất sắc" : gpa4Round2 >= 3.2 ? "Giỏi" : "Khá";
  return {
    eligible: true,
    tier,
    reason: `Đủ chuẩn học lực (${tier})`,
    note: KKHT_NOTE,
  };
}

export function calculateSemesterSummary(courses, semesterCode) {
  const targetSem = normalizeSemesterCode5(semesterCode);
  const rows = Array.isArray(courses) ? courses : [];
  const semRows = targetSem
    ? rows.filter((row) => normalizeSemesterCode5(row?.maHocKy) === targetSem)
    : [];

  let gradedCredits = 0;
  let passedCredits = 0;
  let exemptCredits = 0;
  let totalGradePoints4 = 0;
  let totalWeighted10 = 0;
  let hasBelow5 = false;

  for (const row of semRows) {
    if (isExemptRow(row)) {
      exemptCredits += Number(row.soTinChi);
      continue;
    }
    if (!isGpaEligibleCourse(row)) continue;

    const credits = Number(row.soTinChi);
    const score = Number(row.diemSo);
    const letter = String(row.diemChu).trim().toUpperCase();
    const gpa4 = LETTER_TO_GPA4[letter];

    gradedCredits += credits;
    totalGradePoints4 += gpa4 * credits;
    totalWeighted10 += score * credits;

    if (score < 5.0) hasBelow5 = true;
    if (
      score >= 4.0 &&
      isCoursePassed({ ...row, gpa4 }, { isGraduation: Boolean(row.requiresMinC) })
    ) {
      passedCredits += credits;
    }
  }

  const failedCredits = gradedCredits - passedCredits;
  const rawGpa4 = gradedCredits > 0 ? totalGradePoints4 / gradedCredits : 0;
  const rawGpa10 = gradedCredits > 0 ? totalWeighted10 / gradedCredits : 0;
  const gpa4Round2 = roundTo(rawGpa4, 2);

  return {
    semesterCode: targetSem,
    courseCount: semRows.length,
    gradedCredits,
    passedCredits,
    failedCredits,
    exemptCredits,
    gpa4Exact: roundTo(rawGpa4, 4),
    gpa4Round2,
    gpa10Exact: roundTo(rawGpa10, 4),
    gpa10Round2: roundTo(rawGpa10, 2),
    standing: getSemesterStanding(gradedCredits, gpa4Round2),
    kkhtAcademic: evaluateKkhtAcademic(
      targetSem,
      gradedCredits,
      failedCredits,
      hasBelow5,
      gpa4Round2
    ),
  };
}

const MAJOR_INCLUDE_RE = /(co so nganh|chuyen nganh|kien thuc nganh|nganh)/;
const MAJOR_EXCLUDE_RE = /(dai cuong|ngoai nganh)/;

function buildDedupedCourseMap(dedupedCourses) {
  const map = new Map();
  for (const course of Array.isArray(dedupedCourses) ? dedupedCourses : []) {
    const code = String(course?.maMonHoc || "").trim().toUpperCase();
    if (!code) continue;
    map.set(code, course);
  }
  return map;
}

function extractCourseGpaValues(course) {
  if (!course || typeof course !== "object") return null;
  const credits = Number(course.soTinChi);
  if (!Number.isFinite(credits) || credits <= 0) return null;

  const letter = String(course.diemChu || "").trim().toUpperCase();
  const hasFiniteGpa4 = typeof course.gpa4 === "number" && Number.isFinite(course.gpa4);
  if (!hasFiniteGpa4 && !(letter in LETTER_TO_GPA4)) return null;

  const rawScore = course.diemSo;
  const score =
    rawScore !== null && rawScore !== undefined && rawScore !== ""
      ? Number(rawScore)
      : Number.NaN;

  if (!hasFiniteGpa4 && Number.isFinite(score) && !isGpaEligibleCourse(course)) {
    return null;
  }

  return {
    credits,
    gpa4: hasFiniteGpa4 ? course.gpa4 : LETTER_TO_GPA4[letter],
    score: Number.isFinite(score) && score >= 0 && score <= 10 ? score : null,
  };
}

function summarizeGradedCourses(courses) {
  let gradedCredits = 0;
  let totalPoints4 = 0;
  let totalWeighted10 = 0;
  let weighted10Credits = 0;
  let courseCount = 0;

  for (const course of courses) {
    const vals = extractCourseGpaValues(course);
    if (!vals) continue;
    gradedCredits += vals.credits;
    totalPoints4 += vals.gpa4 * vals.credits;
    if (vals.score !== null) {
      totalWeighted10 += vals.score * vals.credits;
      weighted10Credits += vals.credits;
    }
    courseCount += 1;
  }

  const rawGpa4 = gradedCredits > 0 ? totalPoints4 / gradedCredits : 0;
  const rawGpa10 = weighted10Credits > 0 ? totalWeighted10 / weighted10Credits : 0;

  return {
    gradedCredits,
    totalPoints4: roundTo(totalPoints4, 4),
    totalWeighted10: roundTo(totalWeighted10, 4),
    gpa4Exact: roundTo(rawGpa4, 4),
    gpa4Round2: roundTo(rawGpa4, 2),
    gpa10Exact: roundTo(rawGpa10, 4),
    gpa10Round2: roundTo(rawGpa10, 2),
    courseCount,
  };
}

export function calculateBlockGpas(ctdtBlocks, dedupedCourses) {
  const blocks = Array.isArray(ctdtBlocks) ? ctdtBlocks : [];
  const courseMap = buildDedupedCourseMap(dedupedCourses);
  const results = [];

  for (const block of blocks) {
    if (!block || typeof block !== "object") continue;
    const seenCodes = new Set();
    const matchedCourses = [];

    for (const raw of Array.isArray(block.courses) ? block.courses : []) {
      const code = String(raw?.maMonHoc || "").trim().toUpperCase();
      if (!code || seenCodes.has(code)) continue;
      seenCodes.add(code);
      const entry = courseMap.get(code);
      if (entry) matchedCourses.push(entry);
    }

    const summary = summarizeGradedCourses(matchedCourses);
    const normalizedName = normalizeVi(block.name || "");
    const isMajorDefault =
      MAJOR_INCLUDE_RE.test(normalizedName) && !MAJOR_EXCLUDE_RE.test(normalizedName);

    results.push({
      id: String(block.id),
      name: block.name,
      groupType: block.groupType || "",
      gradedCredits: summary.gradedCredits,
      earnedCredits: Number(block.earnedCredits) || 0,
      requiredCredits: Number(block.requiredCredits) || 0,
      gpa4Exact: summary.gpa4Exact,
      gpa4Round2: summary.gpa4Round2,
      gpa10Exact: summary.gpa10Exact,
      courseCount: summary.courseCount,
      isMajorDefault,
    });
  }

  return results;
}

export function calculateMajorGpa(ctdtBlocks, dedupedCourses, selectedBlockIds) {
  const blocks = Array.isArray(ctdtBlocks) ? ctdtBlocks : [];
  const rawIds =
    Array.isArray(selectedBlockIds) || selectedBlockIds instanceof Set
      ? [...selectedBlockIds]
      : [];
  const uniqueSelectedIds = [...new Set(rawIds.map((id) => String(id)))];
  const selectedIdSet = new Set(uniqueSelectedIds);
  const courseMap = buildDedupedCourseMap(dedupedCourses);

  const seenCodes = new Set();
  const matchedCourses = [];

  for (const block of blocks) {
    if (!block || typeof block !== "object") continue;
    if (!selectedIdSet.has(String(block.id))) continue;

    for (const raw of Array.isArray(block.courses) ? block.courses : []) {
      const code = String(raw?.maMonHoc || "").trim().toUpperCase();
      if (!code || seenCodes.has(code)) continue;
      seenCodes.add(code);
      const entry = courseMap.get(code);
      if (entry) matchedCourses.push(entry);
    }
  }

  const summary = summarizeGradedCourses(matchedCourses);
  return {
    gpa4Exact: summary.gpa4Exact,
    gpa4Round2: summary.gpa4Round2,
    gpa10Exact: summary.gpa10Exact,
    gpa10Round2: summary.gpa10Round2,
    gradedCredits: summary.gradedCredits,
    courseCount: summary.courseCount,
    selectedCount: uniqueSelectedIds.length,
  };
}

function mergeEarlyRowsForCalculation(baseRows, earlyGrades = []) {
  const existingOfficialSemKeys = new Set();
  const existingGradedCodes = new Set();
  for (const row of baseRows) {
    const code = String(row?.maMonHoc || "").trim().toUpperCase();
    if (!code) continue;
    const sem5 = normalizeSemesterCode5(row?.maHocKy);
    if (isGpaEligibleCourse(row)) {
      if (sem5) existingOfficialSemKeys.add(`${sem5}_${code}`);
      existingGradedCodes.add(code);
    } else if (String(row?.maHocKy || "").trim().toUpperCase() === "BL") {
      existingGradedCodes.add(code);
    }
  }

  const extras = [];
  const earlyUpdatedSems = new Set();
  for (const eg of Array.isArray(earlyGrades) ? earlyGrades : []) {
    const code = String(eg?.maMonHoc || "").trim().toUpperCase();
    if (!code) continue;
    const egSem5 = normalizeSemesterCode5(eg?.maHocKy);
    if (egSem5) {
      if (existingOfficialSemKeys.has(`${egSem5}_${code}`)) continue;
    } else if (existingGradedCodes.has(code)) {
      continue;
    }
    const score = eg?.totalGrade;
    const credits = Number(eg?.soTinChi) || 0;
    if (credits <= 0 || typeof score !== "number" || !Number.isFinite(score) || score < 0 || score > 10) {
      continue;
    }
    const letter = eg?.diemChu && eg.diemChu in LETTER_TO_GPA4 ? eg.diemChu : score10ToLetter(score);
    extras.push({
      maHocKy: egSem5 || eg.maHocKy || "EARLY",
      maMonHoc: code,
      tenMonHoc: eg.tenMonHoc || code,
      soTinChi: credits,
      diemSo: score,
      diemChu: letter,
      diemDat: letter === "F" ? "0" : "1",
      isEarlyGrade: true,
    });
    if (egSem5) {
      existingOfficialSemKeys.add(`${egSem5}_${code}`);
      earlyUpdatedSems.add(egSem5);
    }
    existingGradedCodes.add(code);
  }

  return {
    rows: extras.length > 0 ? [...baseRows, ...extras] : baseRows,
    earlyUpdatedSems,
  };
}

/**
 * Pure helper that projects newer transcriptCourses / earlyGrades (and elective spillover
 * computed by calculateExactGpa) onto stale ctdtBlocks without mutating input blocks.
 * Callers must keep passing raw ctdtBlocks to calculateExactGpa to avoid double-applying spillover.
 */
export function syncCtdtBlocksWithGrades(
  ctdtBlocks,
  transcriptCourses = [],
  { earlyGrades = [], summary = null } = {}
) {
  const blocks = Array.isArray(ctdtBlocks) ? ctdtBlocks : [];
  if (blocks.length === 0) return [];

  const baseRows = Array.isArray(transcriptCourses) ? transcriptCourses : [];
  const hasEarly = Array.isArray(earlyGrades) && earlyGrades.length > 0;
  const effectiveSummary =
    summary && typeof summary === "object"
      ? summary
      : calculateExactGpa(baseRows, {}, { earlyGrades, ctdtBlocks: blocks });

  const dedupedList = Array.isArray(effectiveSummary?.dedupedCourses)
    ? effectiveSummary.dedupedCourses
    : deduplicateCourses(
        hasEarly ? mergeEarlyRowsForCalculation(baseRows, earlyGrades).rows : baseRows
      ).deduped;

  const effectiveByCode = new Map();
  for (const c of dedupedList) {
    const code = String(c?.maMonHoc || "").trim().toUpperCase();
    if (!code) continue;
    effectiveByCode.set(code, { ...c, _isPassOnly: false });
  }

  for (const row of baseRows) {
    const code = String(row?.maMonHoc || "").trim().toUpperCase();
    if (!code || effectiveByCode.has(code)) continue;
    const letter = String(row?.diemChu || "").trim().toUpperCase();
    const isPassOnly =
      isExemptRow(row) ||
      letter === "DT" ||
      (String(row?.diemDat) === "1" && Number(row?.soTinChi) === 0);
    if (isPassOnly) {
      effectiveByCode.set(code, {
        ...row,
        maMonHoc: code,
        diemChu: letter,
        _isPassOnly: true,
      });
    }
  }

  let remainingSpillCredits = Math.max(
    0,
    Number(effectiveSummary?.spilledToFreeElectiveCredits) || 0
  );

  return blocks.map((block) => {
    const isGradBlock = isGraduationBlock(block);
    const origCourses = Array.isArray(block?.courses) ? block.courses : [];
    const seenCodes = new Set();
    let syncedPassedCredits = 0;
    let newlyPassedCredits = 0;
    let newlyFailedCredits = 0;

    const updatedCourses = origCourses.map((course) => {
      const code = String(course?.maMonHoc || "").trim().toUpperCase();
      const origCredits = Number(course?.soTinChi) || 0;
      const origPassed = Boolean(course?.passed);
      const origTempPass = Boolean(course?.temporaryPass);

      const rec = code ? effectiveByCode.get(code) : null;
      let nextCourse;
      if (rec) {
        const isGrad = isGradBlock || isGraduationCourse(course, blocks);
        const syncedPassed = rec._isPassOnly
          ? true
          : isCoursePassed(rec, { isGraduation: isGrad });
        nextCourse = {
          ...course,
          diemSo: rec.diemSo !== undefined ? rec.diemSo : course.diemSo,
          diemChu: rec.diemChu || course.diemChu,
          passed: syncedPassed,
          isEarlyRow: Boolean(rec.isEarlyGrade),
        };
      } else {
        nextCourse = { ...course };
      }

      if (code && !seenCodes.has(code)) {
        seenCodes.add(code);
        if (nextCourse.passed) {
          syncedPassedCredits += origCredits;
        }
        if (!origPassed && !origTempPass && nextCourse.passed) {
          newlyPassedCredits += origCredits;
        } else if (origPassed && !nextCourse.passed) {
          newlyFailedCredits += origCredits;
        }
      }

      return nextCourse;
    });

    const requiredCredits = Number(block?.requiredCredits) || 0;
    const rawEarned = Math.max(0, Number(block?.earnedCredits) || 0);
    let earnedCredits = rawEarned;
    let completed = Boolean(block?.completed);

    if (requiredCredits > 0) {
      if (isFreeElectiveBlock(block)) {
        const baseEarned = Math.max(rawEarned, syncedPassedCredits);
        const spillUsed = Math.min(
          Math.max(0, requiredCredits - baseEarned),
          remainingSpillCredits
        );
        remainingSpillCredits -= spillUsed;
        earnedCredits = Math.min(requiredCredits, baseEarned + spillUsed);
      } else if (newlyFailedCredits > 0) {
        earnedCredits = Math.min(
          requiredCredits,
          Math.max(0, rawEarned + newlyPassedCredits - newlyFailedCredits)
        );
      } else {
        earnedCredits = Math.min(
          requiredCredits,
          Math.max(rawEarned + newlyPassedCredits, syncedPassedCredits)
        );
      }
      completed = earnedCredits >= requiredCredits;
    }

    return {
      ...block,
      earnedCredits,
      completed,
      courses: updatedCourses,
    };
  });
}

/**
 * Merges scholarshipSemesters with newer semesters present in transcriptCourses
 * (and optional earlyGrades when mergeEarlyEnabled is true).
 * Returns array sorted descending by semester code (matching GpaTrendChart's .reverse()).
 */
export function buildSemesterTrend(
  transcriptCourses = [],
  scholarshipSemesters = [],
  { earlyGrades = [], mergeEarlyEnabled = false, ctdtBlocks = [] } = {}
) {
  const bySem = new Map();
  for (const s of Array.isArray(scholarshipSemesters) ? scholarshipSemesters : []) {
    const rawCode = String(s?.maNamHocHocKy || "").trim().toUpperCase();
    if (!rawCode || rawCode === "BL") continue;
    const sem5 = normalizeSemesterCode5(rawCode);
    if (!sem5) continue;
    bySem.set(sem5, { ...s, maNamHocHocKy: sem5 });
  }

  const baseRows = Array.isArray(transcriptCourses) ? transcriptCourses : [];
  const { rows: effectiveRows, earlyUpdatedSems } = mergeEarlyEnabled
    ? mergeEarlyRowsForCalculation(baseRows, earlyGrades)
    : { rows: baseRows, earlyUpdatedSems: new Set() };

  const semSet = new Set();
  for (const row of effectiveRows) {
    const sem5 = normalizeSemesterCode5(row?.maHocKy);
    if (sem5) semSet.add(sem5);
  }
  const sortedSems = [...semSet].sort(
    (a, b) => parseSemesterNumeric(a) - parseSemesterNumeric(b)
  );

  for (const sem5 of sortedSems) {
    if (bySem.has(sem5) && !earlyUpdatedSems.has(sem5)) continue;
    const semSum = calculateSemesterSummary(effectiveRows, sem5);
    if (semSum.gradedCredits <= 0) continue;

    const semNum = parseSemesterNumeric(sem5);
    const upToRows = effectiveRows.filter((row) => {
      const n = parseSemesterNumeric(row?.maHocKy);
      return n === 0 || n <= semNum;
    });
    const cumSum = calculateExactGpa(upToRows, {}, { ctdtBlocks });

    bySem.set(sem5, {
      maNamHocHocKy: sem5,
      diemTBTLHKHe4: semSum.gpa4Round2.toFixed(2),
      diemTBTLChungHe4: cumSum.gpa4Round2.toFixed(2),
      diemTBTLHKHe10: semSum.gpa10Round2.toFixed(2),
    });
  }

  return [...bySem.values()].sort(
    (a, b) => parseSemesterNumeric(b.maNamHocHocKy) - parseSemesterNumeric(a.maNamHocHocKy)
  );
}
