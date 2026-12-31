import {
  isCoursePassed,
  isGraduationCourse,
  parseStudentProgramInfo,
} from "./academicRules.js";
import {
  HONOR_TIERS,
  LETTER_TO_GPA4,
  score10ToLetter,
} from "./constants.js";
import { parseSemesterNumeric } from "./gpa.js";
import {
  evaluateRoadmapScenario,
  formatSemesterLabel,
  nextSemesterCode,
  optimizeRetakeCombination,
  parseSemesterParts,
} from "./roadmapSimulator.js";

const BOOST_CANDIDATE_LETTERS = Object.freeze(["C", "C+", "B", "B+", "A"]);

function roundTo(value, decimals) {
  const factor = 10 ** decimals;
  return Math.round((value + Number.EPSILON) * factor) / factor;
}

function normCode(item) {
  return String(item?.code ?? item?.maMonHoc ?? "").trim().toUpperCase();
}

function normLetter(value, fallback = "") {
  const s = String(value ?? "").trim().toUpperCase();
  return s in LETTER_TO_GPA4 ? s : fallback;
}

function cloneSemesters(semesters) {
  return (Array.isArray(semesters) ? semesters : []).map((s) => ({
    ...s,
    courses: Array.isArray(s?.courses) ? s.courses.map((c) => ({ ...c })) : [],
    retakes: Array.isArray(s?.retakes) ? s.retakes.map((r) => ({ ...r })) : [],
  }));
}

function getSemNonAuditCredits(sem) {
  const all = [
    ...(Array.isArray(sem?.courses) ? sem.courses : []),
    ...(Array.isArray(sem?.retakes) ? sem.retakes : []),
  ];
  return all.reduce(
    (sum, it) => sum + (it?.isAudit ? 0 : Math.max(0, Number(it?.credits ?? it?.soTinChi) || 0)),
    0
  );
}

function buildActualGradeLookups(transcriptCourses, earlyGrades, mergeEarlyEnabled) {
  const actualBySem5 = new Map();
  const actualLatestByCode = new Map();

  for (const row of Array.isArray(transcriptCourses) ? transcriptCourses : []) {
    const parts = parseSemesterParts(row?.maHocKy);
    if (!parts) continue;
    const sem5 = parts.sem5;
    const semNum = parseSemesterNumeric(sem5);
    const code = String(row?.maMonHoc ?? row?.code ?? "").trim().toUpperCase();
    const letter = String(row?.diemChu || "").trim().toUpperCase();
    const credits = Number(row?.soTinChi ?? row?.credits) || 0;
    if (!code || credits <= 0 || !(letter in LETTER_TO_GPA4)) continue;

    const normalizedRow = {
      ...row,
      maHocKy: sem5,
      maMonHoc: code,
      soTinChi: credits,
      diemChu: letter,
    };
    let semMap = actualBySem5.get(sem5);
    if (!semMap) {
      semMap = new Map();
      actualBySem5.set(sem5, semMap);
    }
    semMap.set(code, normalizedRow);

    const prevLatest = actualLatestByCode.get(code);
    if (!prevLatest || semNum >= prevLatest.semNum) {
      actualLatestByCode.set(code, { course: normalizedRow, sem5, semNum });
    }
  }

  if (mergeEarlyEnabled === true) {
    for (const eg of Array.isArray(earlyGrades) ? earlyGrades : []) {
      const parts = parseSemesterParts(eg?.maHocKy);
      if (!parts) continue;
      const sem5 = parts.sem5;
      const semNum = parseSemesterNumeric(sem5);
      const code = String(eg?.maMonHoc ?? eg?.code ?? "").trim().toUpperCase();
      const credits = Number(eg?.soTinChi ?? eg?.credits) || 0;
      const totalGrade = eg?.totalGrade;
      if (
        !code ||
        credits <= 0 ||
        totalGrade === null ||
        totalGrade === undefined ||
        typeof totalGrade !== "number" ||
        !Number.isFinite(totalGrade) ||
        totalGrade < 0 ||
        totalGrade > 10
      ) {
        continue;
      }

      const rawLetter = String(eg?.diemChu || "").trim().toUpperCase();
      const letter =
        rawLetter && rawLetter in LETTER_TO_GPA4
          ? rawLetter
          : score10ToLetter(totalGrade);

      let semMap = actualBySem5.get(sem5);
      if (!semMap) {
        semMap = new Map();
        actualBySem5.set(sem5, semMap);
      }
      if (!semMap.has(code)) {
        const earlyCourse = {
          ...eg,
          maHocKy: sem5,
          maMonHoc: code,
          tenMonHoc: eg?.tenMonHoc || code,
          soTinChi: credits,
          diemSo: totalGrade,
          diemChu: letter,
          diemDat: letter === "F" ? "0" : "1",
          isEarlyGrade: true,
        };
        semMap.set(code, earlyCourse);

        const prevLatest = actualLatestByCode.get(code);
        if (!prevLatest || semNum >= prevLatest.semNum) {
          actualLatestByCode.set(code, { course: earlyCourse, sem5, semNum });
        }
      }
    }
  }

  return { actualBySem5, actualLatestByCode };
}

export function buildPlannedBaseSummary(baseSummary, reconciledSemesters, sortedSemesters) {
  const deduped = Array.isArray(baseSummary?.dedupedCourses)
    ? baseSummary.dedupedCourses
    : [];
  const plannedCodesInRoadmap = new Set();
  for (const s of sortedSemesters) {
    for (const it of [...(s.courses || []), ...(s.retakes || [])]) {
      const c = normCode(it);
      if (c) plannedCodesInRoadmap.add(c);
    }
  }

  const matchedByCode = new Map();
  const unmatchedInReconciledCodes = new Set();
  let matchedActualCr = 0;
  let matchedActualPts4 = 0;
  let matchedActualPassedCr = 0;

  for (const rSem of reconciledSemesters) {
    for (const it of rSem.items) {
      if (it.status === "pending" || it.status === "unmatched_placeholder" || !it.code) continue;
      matchedByCode.set(it.code, it);
      const aGpa4 = LETTER_TO_GPA4[it.actualLetter] ?? 0;
      matchedActualCr += it.credits;
      matchedActualPts4 += aGpa4 * it.credits;
      if (it.actualPassed) matchedActualPassedCr += it.credits;
    }
    for (const u of rSem.unmatchedActualCourses) {
      const uCode = normCode(u);
      if (uCode && !plannedCodesInRoadmap.has(uCode)) {
        unmatchedInReconciledCodes.add(uCode);
      }
    }
  }

  if (deduped.length > 0) {
    let retakeAdjust = 0;
    const nextDeduped = [];
    for (const c of deduped) {
      const code = normCode(c);
      if (unmatchedInReconciledCodes.has(code)) continue;
      const matched = matchedByCode.get(code);
      if (matched) {
        const pLetter = matched.plannedLetter;
        const pGpa4 = LETTER_TO_GPA4[pLetter] ?? 0;
        const plannedPassed = isCoursePassed(
          { diemChu: pLetter, gpa4: pGpa4 },
          { isGraduation: Boolean(matched.isGraduation) }
        );
        const clearFailRetake =
          !matched.actualPassed && plannedPassed && !matched.isRetake && c.isRetake;
        if (clearFailRetake) {
          retakeAdjust += Number(c.soTinChi ?? c.credits) || 0;
        }
        nextDeduped.push({
          ...c,
          diemChu: pLetter,
          gpa4: pGpa4,
          isRetake: clearFailRetake ? false : Boolean(c.isRetake),
        });
      } else {
        nextDeduped.push(c);
      }
    }
    return {
      ...baseSummary,
      retakeCredits: Math.max(0, (Number(baseSummary?.retakeCredits) || 0) - retakeAdjust),
      dedupedCourses: nextDeduped,
    };
  }

  if ((Number(baseSummary?.gradedCredits) || 0) > 0) {
    return {
      ...baseSummary,
      gradedCredits: Math.max(0, (Number(baseSummary.gradedCredits) || 0) - matchedActualCr),
      passedGradedCredits: Math.max(
        0,
        (Number(baseSummary.passedGradedCredits ?? baseSummary.earnedCredits) || 0) - matchedActualPassedCr
      ),
      earnedCredits: Math.max(0, (Number(baseSummary.earnedCredits) || 0) - matchedActualPassedCr),
      totalGradePoints4: Math.max(
        0,
        (Number(baseSummary.totalGradePoints4) || 0) - matchedActualPts4
      ),
    };
  }

  return baseSummary;
}

function resolveTargetTier({
  targetTierKey,
  baseSummary,
  profile,
  ctdtBlocks,
  transcriptCourses,
  reconciledSemesters,
  sortedSemesters,
  tuitionConfig,
}) {
  if (targetTierKey) {
    const explicit = HONOR_TIERS.find((t) => t.key === targetTierKey);
    if (explicit) return explicit;
  }

  const plannedBaseSummary = buildPlannedBaseSummary(
    baseSummary,
    reconciledSemesters,
    sortedSemesters
  );
  const originalEvaluation = evaluateRoadmapScenario({
    baseSummary: plannedBaseSummary,
    profile,
    ctdtBlocks,
    transcriptCourses,
    semesters: sortedSemesters,
    tuitionConfig,
  });
  const plannedGpa4 = originalEvaluation.finalSummary.gpa4Exact;
  const matchedTier = HONOR_TIERS.find((t) => plannedGpa4 + 1e-12 >= t.rawThreshold);
  if (matchedTier) return matchedTier;
  return HONOR_TIERS[HONOR_TIERS.length - 1];
}

function buildScheduleRetakesSuggestion({
  settledSemesters,
  settledEvaluation,
  failedItems,
  targetTier,
  baseSummary,
  profile,
  ctdtBlocks,
  transcriptCourses,
  tuitionConfig,
}) {
  const retakeNextSems = cloneSemesters(settledSemesters);
  const programInfo = parseStudentProgramInfo(profile);
  const limits = programInfo.creditLimits;
  const preferredCap =
    programInfo.trainingMode === "part_time" ? limits.designCreditsMain : 18;

  const sortedFailed = [...failedItems].sort(
    (a, b) => parseSemesterNumeric(a.sourceSemCode) - parseSemesterNumeric(b.sourceSemCode)
  );
  const scheduledRetakes = [];

  for (const failed of sortedFailed) {
    const code = failed.code;
    if (
      code &&
      retakeNextSems.some((s) =>
        (s.retakes || []).some((r) => normCode(r) === code)
      )
    ) {
      continue;
    }

    const retakeLetter = targetTier.key === "excellent" ? "A" : "B+";
    const retakeEntry = {
      id: `reconcile_retake_${code || "item"}_${failed.sourceSemCode}`,
      code,
      maMonHoc: code,
      name: failed.name || code,
      credits: failed.credits,
      letter: retakeLetter,
      isRetake: true,
      isAudit: false,
      isInternship: Boolean(failed.isInternship),
      isGraduation: Boolean(failed.isGraduation),
      isPlaceholder: false,
    };

    const sourceSemNum = parseSemesterNumeric(failed.sourceSemCode);
    let targetSem = retakeNextSems.find(
      (s) =>
        !s.isSummer &&
        parseSemesterNumeric(s.semCode) > sourceSemNum &&
        getSemNonAuditCredits(s) + failed.credits <= preferredCap
    );

    if (!targetSem) {
      targetSem = retakeNextSems.find(
        (s) =>
          !s.isSummer &&
          parseSemesterNumeric(s.semCode) > sourceSemNum &&
          getSemNonAuditCredits(s) + failed.credits <= limits.maxCreditsMain
      );
    }

    if (!targetSem) {
      let lastSemCode = failed.sourceSemCode;
      let maxSemNum = sourceSemNum;
      for (const s of retakeNextSems) {
        const sNum = parseSemesterNumeric(s.semCode);
        if (sNum > maxSemNum) {
          maxSemNum = sNum;
          lastSemCode = s.semCode;
        }
      }
      const newSemCode = nextSemesterCode(lastSemCode, { includeSummer: false });
      targetSem = {
        semCode: newSemCode,
        isSummer: false,
        courses: [],
        retakes: [],
      };
      retakeNextSems.push(targetSem);
      retakeNextSems.sort(
        (a, b) => parseSemesterNumeric(a.semCode) - parseSemesterNumeric(b.semCode)
      );
    }

    targetSem.retakes.push(retakeEntry);
    scheduledRetakes.push({
      code,
      name: retakeEntry.name,
      credits: retakeEntry.credits,
      sourceSemCode: failed.sourceSemCode,
      targetSemCode: targetSem.semCode,
      letter: retakeLetter,
    });
  }

  const retakeEval = evaluateRoadmapScenario({
    baseSummary,
    profile,
    ctdtBlocks,
    transcriptCourses,
    semesters: retakeNextSems,
    tuitionConfig,
  });

  const extraTuition = retakeEval.totalTuition - settledEvaluation.totalTuition;
  const targetSemLabels = [...new Set(scheduledRetakes.map((r) => formatSemesterLabel(r.targetSemCode)))].join(", ");

  return {
    suggestion: {
      id: "schedule_retakes",
      type: "schedule_retakes",
      title: "Tự xếp học lại môn chưa đạt",
      description: `Xếp ${scheduledRetakes.length} môn chưa đạt vào ${targetSemLabels || "học kỳ kế tiếp"} (mục tiêu ${targetTier.key === "excellent" ? "A" : "B+"}).`,
      impactSummary: `GPA ${retakeEval.finalSummary.gpa4Round2.toFixed(2)} • Học phí phát sinh ${extraTuition.toLocaleString("vi-VN")} đ${retakeEval.isOverdue ? " • Quá hạn đào tạo" : ""}`,
      feasible: true,
      nextSemesters: retakeNextSems,
      projectedGpa4Exact: retakeEval.finalSummary.gpa4Exact,
      projectedGpa4Round2: retakeEval.finalSummary.gpa4Round2,
      totalTuition: retakeEval.totalTuition,
      extraTuition,
      endSemesterCode: retakeEval.endSemesterCode,
      willBeOverdue: retakeEval.isOverdue,
      willExceedRetakeLimit: retakeEval.finalSummary.exceedsRetakeLimit,
      goldMedalReasons: retakeEval.goldMedalEligible?.reasons || [],
      scheduledRetakes,
    },
    retakeEval,
  };
}

function buildBoostFutureGradesSuggestion({
  baseNextSems,
  baseNextEval,
  targetTier,
  baseSummary,
  profile,
  ctdtBlocks,
  transcriptCourses,
  tuitionConfig,
}) {
  let futureCredits = 0;
  let futureCurrentPts = 0;
  for (const s of baseNextSems) {
    for (const it of [...(s.courses || []), ...(s.retakes || [])]) {
      if (it?.isAudit) continue;
      const cr = Math.max(0, Number(it?.credits ?? it?.soTinChi) || 0);
      if (cr <= 0) continue;
      const letter = normLetter(it?.letter ?? it?.diemChu, "A");
      futureCredits += cr;
      futureCurrentPts += (LETTER_TO_GPA4[letter] ?? 0) * cr;
    }
  }

  if (futureCredits <= 0) return null;

  const currentPts = baseNextEval.finalSummary.totalGradePoints4;
  const currentCr = baseNextEval.finalSummary.gradedCredits;
  const neededDelta = targetTier.rawThreshold * currentCr - currentPts;
  const requiredFutureGpa4 = (futureCurrentPts + neededDelta) / futureCredits;

  if (requiredFutureGpa4 <= 1e-9) {
    return null;
  }

  if (requiredFutureGpa4 > 4.0 + 1e-9) {
    return {
      id: "boost_future_grades",
      type: "boost_future_grades",
      title: "Không đủ tín chỉ tương lai để tự kéo GPA về mục tiêu",
      description: `Các môn còn lại cần GPA trung bình ${roundTo(requiredFutureGpa4, 2).toFixed(2)} (> 4.00) để đạt mức ${targetTier.name}. Hãy kết hợp học cải thiện thêm môn cũ.`,
      impactSummary: `Cần ${roundTo(requiredFutureGpa4, 2).toFixed(2)}/4.00 ở ${futureCredits} TC còn lại`,
      feasible: false,
      requiredFutureGpa4: roundTo(requiredFutureGpa4, 4),
    };
  }

  for (const candidateLetter of BOOST_CANDIDATE_LETTERS) {
    const candGpa4 = LETTER_TO_GPA4[candidateLetter];
    const candSems = cloneSemesters(baseNextSems);
    let raisedCount = 0;
    for (const s of candSems) {
      for (const bucket of [s.courses, s.retakes]) {
        for (const it of bucket) {
          if (it?.isAudit) continue;
          const curLetter = normLetter(it?.letter ?? it?.diemChu, "A");
          const curGpa4 = LETTER_TO_GPA4[curLetter] ?? 0;
          if (curGpa4 < candGpa4) {
            it.letter = candidateLetter;
            raisedCount += 1;
          }
        }
      }
    }
    if (raisedCount === 0) continue;

    const candEval = evaluateRoadmapScenario({
      baseSummary,
      profile,
      ctdtBlocks,
      transcriptCourses,
      semesters: candSems,
      tuitionConfig,
    });
    const demotesCand =
      candEval.finalSummary.exceedsRetakeLimit &&
      (targetTier.key === "excellent" || targetTier.key === "very_good");

    if (!demotesCand && candEval.finalSummary.gpa4Exact + 1e-12 >= targetTier.rawThreshold) {
      const clampedReq = Math.max(0, roundTo(requiredFutureGpa4, 4));
      return {
        id: "boost_future_grades",
        type: "boost_future_grades",
        title: `Nâng mục tiêu các môn sắp tới lên ${candidateLetter}`,
        description: `Điều chỉnh các môn tương lai đạt tối thiểu ${candidateLetter} (yêu cầu TB ${clampedReq.toFixed(2)}/4.00) để giữ vững mức ${targetTier.name}.`,
        impactSummary: `GPA ${candEval.finalSummary.gpa4Round2.toFixed(2)} • Đạt mục tiêu ${targetTier.name}`,
        feasible: true,
        nextSemesters: candSems,
        recommendedLetter: candidateLetter,
        requiredFutureGpa4: clampedReq,
        projectedGpa4Exact: candEval.finalSummary.gpa4Exact,
        projectedGpa4Round2: candEval.finalSummary.gpa4Round2,
        totalTuition: candEval.totalTuition,
        endSemesterCode: candEval.endSemesterCode,
        willBeOverdue: candEval.isOverdue,
        willExceedRetakeLimit: candEval.finalSummary.exceedsRetakeLimit,
      };
    }
  }

  return {
    id: "boost_future_grades",
    type: "boost_future_grades",
    title: "Không thể đạt mục tiêu chỉ bằng nâng điểm các môn tương lai",
    description: `Cần kết hợp học cải thiện môn cũ để đạt mức ${targetTier.name}.`,
    impactSummary: `Cần ${Math.max(0, roundTo(requiredFutureGpa4, 2)).toFixed(2)}/4.00 ở ${futureCredits} TC còn lại`,
    feasible: false,
    requiredFutureGpa4: roundTo(requiredFutureGpa4, 4),
  };
}

export function reconcileRoadmapWithTranscript({
  semesters = [],
  transcriptCourses = [],
  earlyGrades = [],
  mergeEarlyEnabled = false,
  baseSummary = {},
  profile = {},
  ctdtBlocks = [],
  tuitionConfig = {},
  targetTierKey = null,
} = {}) {
  const sortedSemesters = (Array.isArray(semesters) ? semesters : [])
    .map((s, idx) => {
      const parts = parseSemesterParts(s?.semCode);
      const semCode = parts ? parts.sem5 : String(s?.semCode || "").trim();
      return {
        idx,
        semNum: parseSemesterNumeric(semCode),
        sem: {
          ...s,
          semCode,
          isSummer: Boolean(s?.isSummer) || parts?.term === 3,
          courses: Array.isArray(s?.courses) ? s.courses.map((c) => ({ ...c })) : [],
          retakes: Array.isArray(s?.retakes) ? s.retakes.map((r) => ({ ...r })) : [],
        },
      };
    })
    .sort((a, b) => (a.semNum !== b.semNum ? a.semNum - b.semNum : a.idx - b.idx))
    .map((x) => x.sem);

  const { actualBySem5, actualLatestByCode } = buildActualGradeLookups(
    transcriptCourses,
    earlyGrades,
    mergeEarlyEnabled
  );

  const reconciledSemesters = [];
  const settledSemesters = [];
  const failedItems = [];
  const totalCounts = {
    exceeded: 0,
    met: 0,
    below: 0,
    failed: 0,
    pending: 0,
    unmatched_placeholder: 0,
  };
  let totalDeltaPoints4 = 0;

  for (const sem of sortedSemesters) {
    const semCode = sem.semCode;
    const semNum = parseSemesterNumeric(semCode);
    const allTagged = [
      ...sem.courses.map((it) => ({ ...it, _bucket: "courses" })),
      ...sem.retakes.map((it) => ({ ...it, _bucket: "retakes" })),
    ];
    const auditTagged = allTagged.filter((it) => Boolean(it?.isAudit));
    const nonAuditTagged = allTagged.filter((it) => !it?.isAudit);

    const semActualMap = actualBySem5.get(semCode) || null;
    const items = [];
    const pendingCourses = [];
    const pendingRetakes = [];
    const matchedCodes = new Set();
    const counts = {
      exceeded: 0,
      met: 0,
      below: 0,
      failed: 0,
      pending: 0,
      unmatched_placeholder: 0,
    };
    let plannedPts4 = 0;
    let plannedCr = 0;
    let actualPts4 = 0;
    let actualCr = 0;
    let deltaPoints4 = 0;
    let matchedGradedCount = 0;

    for (const taggedItem of nonAuditTagged) {
      const { _bucket, ...item } = taggedItem;
      const code = normCode(item);
      const credits = Math.max(0, Number(item?.credits ?? item?.soTinChi) || 0);
      const plannedLetter = normLetter(item?.letter ?? item?.diemChu, "A");
      const plannedGpa4 = LETTER_TO_GPA4[plannedLetter] ?? 0;

      let actual = null;
      let actualSem5 = null;
      if (code) {
        if (semActualMap && semActualMap.has(code)) {
          actual = semActualMap.get(code);
          actualSem5 = semCode;
        } else if (
          actualLatestByCode.has(code) &&
          actualLatestByCode.get(code).semNum >= semNum
        ) {
          const latest = actualLatestByCode.get(code);
          actual = latest.course;
          actualSem5 = latest.sem5;
        }
      }

      if (code && actual) {
        matchedCodes.add(code);
        const actualLetter = String(actual.diemChu || "").trim().toUpperCase();
        const actualGpa4 = LETTER_TO_GPA4[actualLetter] ?? 0;
        const isGrad =
          Boolean(item?.isGraduation) ||
          isGraduationCourse(actual, ctdtBlocks) ||
          isGraduationCourse(item, ctdtBlocks);
        const actualPassed = isCoursePassed(
          { ...actual, diemChu: actualLetter, gpa4: actualGpa4 },
          { isGraduation: isGrad }
        );

        let status;
        if (!actualPassed) {
          status = "failed";
        } else if (actualGpa4 > plannedGpa4 + 1e-9) {
          status = "exceeded";
        } else if (Math.abs(actualGpa4 - plannedGpa4) <= 1e-9) {
          status = "met";
        } else {
          status = "below";
        }

        const itemDeltaPts4 = roundTo((actualGpa4 - plannedGpa4) * credits, 4);
        counts[status] += 1;
        matchedGradedCount += 1;
        plannedPts4 += plannedGpa4 * credits;
        plannedCr += credits;
        actualPts4 += actualGpa4 * credits;
        actualCr += credits;
        deltaPoints4 += itemDeltaPts4;

        const reconciledItem = {
          ...item,
          code,
          name: item.name || actual.tenMonHoc || code,
          credits,
          plannedLetter,
          actualLetter,
          actualScore10: actual.diemSo ?? null,
          actualSem5,
          actualPassed,
          isGraduation: isGrad,
          status,
          deltaPoints4: itemDeltaPts4,
        };
        items.push(reconciledItem);
        if (status === "failed") {
          failedItems.push({ ...reconciledItem, sourceSemCode: semCode });
        }
      } else if (code) {
        counts.pending += 1;
        const pendingItem = {
          ...item,
          code,
          credits,
          plannedLetter,
          actualLetter: null,
          actualScore10: null,
          actualPassed: null,
          status: "pending",
          deltaPoints4: 0,
        };
        items.push(pendingItem);
        if (_bucket === "retakes") {
          pendingRetakes.push({ ...item });
        } else {
          pendingCourses.push({ ...item });
        }
      } else if (semActualMap && semActualMap.size > 0) {
        counts.unmatched_placeholder += 1;
        items.push({
          ...item,
          code: "",
          credits,
          plannedLetter,
          actualLetter: null,
          actualScore10: null,
          actualPassed: null,
          status: "unmatched_placeholder",
          deltaPoints4: 0,
        });
      } else {
        counts.pending += 1;
        items.push({
          ...item,
          code: "",
          credits,
          plannedLetter,
          actualLetter: null,
          actualScore10: null,
          actualPassed: null,
          status: "pending",
          deltaPoints4: 0,
        });
        if (_bucket === "retakes") {
          pendingRetakes.push({ ...item });
        } else {
          pendingCourses.push({ ...item });
        }
      }
    }

    const unmatchedActualCourses = [];
    if (semActualMap) {
      for (const [actualCode, actualCourse] of semActualMap.entries()) {
        if (!matchedCodes.has(actualCode)) {
          unmatchedActualCourses.push(actualCourse);
        }
      }
    }

    const hasReconcileData =
      matchedGradedCount > 0 || Boolean(semActualMap && semActualMap.size > 0);

    if (!hasReconcileData) {
      settledSemesters.push(sem);
      continue;
    }

    let isPartiallyGraded = counts.pending > 0 && matchedGradedCount > 0;
    let isFullyGraded =
      counts.pending === 0 && (matchedGradedCount > 0 || unmatchedActualCourses.length > 0);
    if (counts.pending > 0 && matchedGradedCount === 0 && unmatchedActualCourses.length > 0) {
      isPartiallyGraded = true;
      isFullyGraded = false;
    }

    const plannedSemGpa4 = plannedCr > 0 ? roundTo(plannedPts4 / plannedCr, 4) : null;
    const actualSemGpa4 = actualCr > 0 ? roundTo(actualPts4 / actualCr, 4) : null;
    const deltaSemGpa4 =
      plannedSemGpa4 !== null && actualSemGpa4 !== null
        ? roundTo(actualSemGpa4 - plannedSemGpa4, 4)
        : null;
    const semOverallStatus =
      counts.failed > 0
        ? "failed"
        : counts.below > 0
          ? "below"
          : counts.exceeded > 0
            ? "exceeded"
            : "met";
    const roundedSemDelta = roundTo(deltaPoints4, 4);

    for (const key of Object.keys(totalCounts)) {
      totalCounts[key] += counts[key];
    }
    totalDeltaPoints4 += roundedSemDelta;

    reconciledSemesters.push({
      semCode,
      label: formatSemesterLabel(semCode),
      isSummer: sem.isSummer,
      items,
      unmatchedActualCourses,
      counts,
      matchedGradedCount,
      isPartiallyGraded,
      isFullyGraded,
      plannedCredits: plannedCr,
      actualCredits: actualCr,
      plannedSemGpa4,
      actualSemGpa4,
      deltaSemGpa4,
      deltaPoints4: roundedSemDelta,
      overallStatus: semOverallStatus,
    });

    if (isPartiallyGraded && !isFullyGraded) {
      for (const taggedAudit of auditTagged) {
        const { _bucket, ...auditItem } = taggedAudit;
        if (_bucket === "retakes") {
          pendingRetakes.push(auditItem);
        } else {
          pendingCourses.push(auditItem);
        }
      }
      settledSemesters.push({
        ...sem,
        courses: pendingCourses,
        retakes: pendingRetakes,
      });
    }
  }

  if (reconciledSemesters.length === 0) {
    return {
      hasReconcilableSemesters: false,
      overallStatus: "none",
      reconciledSemesters: [],
      settledSemesters: sortedSemesters,
      failedItems: [],
      totalDeltaPoints4: 0,
      targetTier: null,
      stillMeetsTargetTier: true,
      settledEvaluation: null,
      suggestions: [],
    };
  }

  totalDeltaPoints4 = roundTo(totalDeltaPoints4, 4);
  const overallStatus =
    totalCounts.failed > 0
      ? "failed"
      : totalCounts.below > 0
        ? "below"
        : totalCounts.exceeded > 0
          ? "exceeded"
          : "met";

  const targetTier = resolveTargetTier({
    targetTierKey,
    baseSummary,
    profile,
    ctdtBlocks,
    transcriptCourses,
    reconciledSemesters,
    sortedSemesters,
    tuitionConfig,
  });

  const settledEvaluation = evaluateRoadmapScenario({
    baseSummary,
    profile,
    ctdtBlocks,
    transcriptCourses,
    semesters: settledSemesters,
    tuitionConfig,
  });

  const demotesTarget =
    settledEvaluation.finalSummary.exceedsRetakeLimit &&
    (targetTier.key === "excellent" || targetTier.key === "very_good");
  const stillMeetsTargetTier =
    !demotesTarget &&
    settledEvaluation.finalSummary.gpa4Exact + 1e-12 >= targetTier.rawThreshold;

  const suggestions = [];
  const fullyGradedCount = reconciledSemesters.filter((r) => r.isFullyGraded).length;
  const partialCount = reconciledSemesters.filter((r) => r.isPartiallyGraded).length;
  const settleDescParts = [];
  if (fullyGradedCount > 0) settleDescParts.push(`xóa ${fullyGradedCount} HK đã có đủ điểm`);
  if (partialCount > 0) settleDescParts.push(`giữ môn chưa có điểm ở ${partialCount} HK`);

  suggestions.push({
    id: "settle_clean",
    type: "settle_clean",
    title: "Chốt kết quả & cập nhật lộ trình",
    description: `Cập nhật lộ trình (${settleDescParts.join(", ") || "đã đối soát"}) còn ${settledSemesters.length} học kỳ.`,
    impactSummary: `GPA dự kiến ${settledEvaluation.finalSummary.gpa4Round2.toFixed(2)} • Học phí còn lại ${settledEvaluation.totalTuition.toLocaleString("vi-VN")} đ`,
    feasible: true,
    nextSemesters: settledSemesters,
    projectedGpa4Exact: settledEvaluation.finalSummary.gpa4Exact,
    projectedGpa4Round2: settledEvaluation.finalSummary.gpa4Round2,
    totalTuition: settledEvaluation.totalTuition,
    endSemesterCode: settledEvaluation.endSemesterCode,
    willBeOverdue: settledEvaluation.isOverdue,
    willExceedRetakeLimit: settledEvaluation.finalSummary.exceedsRetakeLimit,
  });

  let scheduleRetakesSug = null;
  let retakeEval = null;
  if (failedItems.length > 0) {
    const built = buildScheduleRetakesSuggestion({
      settledSemesters,
      settledEvaluation,
      failedItems,
      targetTier,
      baseSummary,
      profile,
      ctdtBlocks,
      transcriptCourses,
      tuitionConfig,
    });
    scheduleRetakesSug = built.suggestion;
    retakeEval = built.retakeEval;
    suggestions.push(scheduleRetakesSug);
  }

  let boostSug = null;
  if ((failedItems.length > 0 || totalCounts.below > 0) && !stillMeetsTargetTier) {
    const baseNextSems = scheduleRetakesSug
      ? scheduleRetakesSug.nextSemesters
      : settledSemesters;
    const baseNextEval = scheduleRetakesSug ? retakeEval : settledEvaluation;
    boostSug = buildBoostFutureGradesSuggestion({
      baseNextSems,
      baseNextEval,
      targetTier,
      baseSummary,
      profile,
      ctdtBlocks,
      transcriptCourses,
      tuitionConfig,
    });
    if (boostSug) {
      suggestions.push(boostSug);
    }
  }

  if (
    (failedItems.length > 0 || totalCounts.below > 0) &&
    (!stillMeetsTargetTier || boostSug?.feasible === false)
  ) {
    const opt = optimizeRetakeCombination({
      baseSummary: settledEvaluation.finalSummary,
      targetTierKey: targetTier.key,
      targetLetter: "A",
      maxCredits: 18,
      tuitionConfig,
      maxOptions: 3,
    });
    if (opt.achievable && opt.selectedCourses.length > 0) {
      suggestions.push({
        id: "optimize_retakes",
        type: "optimize_retakes",
        title: "Gợi ý cải thiện môn cũ để bù GPA",
        description: `Học cải thiện ${opt.selectedCourses.length} môn (${opt.totalCredits} TC) lên điểm A để đạt mức ${opt.targetTier.name}.`,
        impactSummary: `GPA ${opt.projectedGpa4Round2.toFixed(2)} • +${opt.totalCredits} TC • ${opt.estimatedExtraTuition.toLocaleString("vi-VN")} đ`,
        feasible: true,
        targetTier: opt.targetTier,
        selectedCourses: opt.selectedCourses,
        totalCredits: opt.totalCredits,
        estimatedExtraTuition: opt.estimatedExtraTuition,
        projectedGpa4Exact: opt.projectedGpa4Exact,
        projectedGpa4Round2: opt.projectedGpa4Round2,
        exceedsRetakeLimit: opt.exceedsRetakeLimit,
        options: opt.options,
      });
    }
  }

  return {
    hasReconcilableSemesters: true,
    overallStatus,
    reconciledSemesters,
    settledSemesters,
    failedItems,
    totalCounts,
    totalDeltaPoints4,
    targetTier,
    stillMeetsTargetTier,
    settledEvaluation,
    suggestions,
  };
}
