import {
  HONOR_TIERS,
  LETTER_TO_GPA4,
  RETAKE_DEMOTION_RATIO,
} from "./constants.js";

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

function roundTo(value, decimals) {
  const factor = 10 ** decimals;
  return Math.round((value + Number.EPSILON) * factor) / factor;
}

function estimateMinRetakeCredits(dedupedCourses, shortfall, excludedSurplusCourses = []) {
  if (!Array.isArray(dedupedCourses) || dedupedCourses.length === 0 || shortfall <= 0) {
    return null;
  }
  const excludedSet = new Set(
    (Array.isArray(excludedSurplusCourses) ? excludedSurplusCourses : [])
      .map((c) => String(c?.maMonHoc ?? c?.code ?? "").trim().toUpperCase())
      .filter(Boolean)
  );
  const candidates = [];
  for (const c of dedupedCourses) {
    if (c?.isPlanned) continue;
    const code = String(c?.maMonHoc ?? c?.code ?? "").trim().toUpperCase();
    if (code && excludedSet.has(code)) continue;
    const credits = Number(c?.soTinChi) || 0;
    const gpa4 =
      typeof c?.gpa4 === "number"
        ? c.gpa4
        : LETTER_TO_GPA4[String(c?.diemChu || "").toUpperCase()] ?? null;
    if (credits <= 0 || gpa4 === null || gpa4 >= 4.0) continue;
    const density = 4.0 - gpa4;
    candidates.push({ credits, density, gain: density * credits });
  }
  if (candidates.length === 0) return null;
  candidates.sort((a, b) => {
    if (Math.abs(b.density - a.density) > 1e-12) return b.density - a.density;
    if (Math.abs(b.gain - a.gain) > 1e-12) return b.gain - a.gain;
    return a.credits - b.credits;
  });
  let gained = 0;
  let creditsUsed = 0;
  for (const item of candidates) {
    gained += item.gain;
    creditsUsed += item.credits;
    if (gained + 1e-9 >= shortfall) return creditsUsed;
  }
  return null;
}

function formatRetakeHint(tier, shortfall, gpaSummary) {
  const estCredits = estimateMinRetakeCredits(
    gpaSummary?.dedupedCourses,
    shortfall,
    gpaSummary?.excludedSurplusElectiveCourses
  );
  const thresholdNote = `(mốc gốc ≥ ${tier.rawThreshold.toFixed(3)} → ${tier.displayThreshold.toFixed(2)})`;
  if (estCredits !== null) {
    return `Thiếu ${shortfall.toFixed(2)} điểm quy đổi ${thresholdNote} — ước tính cần cải thiện khoảng ${estCredits} TC lên A (xem tab Thử tính điểm → Tối ưu cải thiện).`;
  }
  return `Thiếu ${shortfall.toFixed(2)} điểm quy đổi ${thresholdNote} — cải thiện khoảng ${Math.ceil(shortfall)} TC từ B lên A.`;
}

export function predictHonors(gpaSummary, { extraCredits = 0 } = {}) {
  const gradedCredits = Number(gpaSummary?.gradedCredits) || 0;
  const totalGradePoints4 = Number(gpaSummary?.totalGradePoints4) || 0;
  const gpa4Exact =
    Number.isFinite(gpaSummary?.gpa4Exact)
      ? gpaSummary.gpa4Exact
      : gradedCredits > 0
        ? totalGradePoints4 / gradedCredits
        : 0;
  const remainingBase = Math.max(0, Number(gpaSummary?.remainingCredits) || 0);
  const remainingTotal = remainingBase + Math.max(0, Number(extraCredits) || 0);
  const totalFinalCredits = gradedCredits + remainingTotal;
  const exceedsRetakeLimit = Boolean(gpaSummary?.exceedsRetakeLimit);

  const maxPoints = totalGradePoints4 + remainingTotal * 4.0;
  const minPoints = totalGradePoints4;
  const maxAchievableGpa4 = totalFinalCredits > 0 ? maxPoints / totalFinalCredits : 0;
  const minAchievableGpa4 = totalFinalCredits > 0 ? minPoints / totalFinalCredits : 0;

  return HONOR_TIERS.map((tier) => {
    const neededTotalPoints = tier.rawThreshold * totalFinalCredits;
    const deficitGradePoints = Math.max(0, neededTotalPoints - maxPoints);

    let status;
    let requiredAvgGpa4 = null;
    let retakeHint = "";

    if (remainingTotal === 0) {
      if (gpa4Exact + 1e-12 >= tier.rawThreshold) {
        status = "guaranteed";
        requiredAvgGpa4 = 0;
      } else {
        status = "impossible_without_retake";
        const shortfall = Math.max(0, (tier.rawThreshold - gpa4Exact) * gradedCredits);
        retakeHint = formatRetakeHint(tier, shortfall, gpaSummary);
      }
    } else if (minAchievableGpa4 + 1e-12 >= tier.rawThreshold) {
      status = "guaranteed";
      requiredAvgGpa4 = 0;
    } else if (maxAchievableGpa4 + 1e-12 >= tier.rawThreshold) {
      status = "achievable";
      const rawReq = (neededTotalPoints - totalGradePoints4) / remainingTotal;
      requiredAvgGpa4 = roundTo(Math.max(0, Math.min(4.0, rawReq)), 4);
    } else {
      status = "impossible_without_retake";
      requiredAvgGpa4 = roundTo((neededTotalPoints - totalGradePoints4) / remainingTotal, 4);
      retakeHint = formatRetakeHint(tier, deficitGradePoints, gpaSummary);
    }

    const demotionWarning =
      exceedsRetakeLimit && (tier.key === "excellent" || tier.key === "very_good");

    return {
      key: tier.key,
      name: tier.name,
      displayThreshold: tier.displayThreshold,
      rawThreshold: tier.rawThreshold,
      requiredAvgGpa4,
      maxAchievableGpa4: roundTo(maxAchievableGpa4, 4),
      minAchievableGpa4: roundTo(minAchievableGpa4, 4),
      status,
      deficitGradePoints: roundTo(deficitGradePoints, 4),
      retakeHint,
      demotionWarning,
    };
  });
}

export function rankRetakeCandidates(dedupedCourses) {
  const candidates = [];
  for (const course of Array.isArray(dedupedCourses) ? dedupedCourses : []) {
    const credits = Number(course?.soTinChi) || 0;
    const gpa4 =
      typeof course?.gpa4 === "number"
        ? course.gpa4
        : LETTER_TO_GPA4[String(course?.diemChu || "").toUpperCase()] ?? null;
    if (credits <= 0 || gpa4 === null || gpa4 >= 4.0) continue;
    candidates.push({
      course,
      maxGainPoints4: roundTo((4.0 - gpa4) * credits, 4),
    });
  }
  candidates.sort((a, b) => b.maxGainPoints4 - a.maxGainPoints4);
  return candidates;
}

export function simulateScenario(
  baseCourses,
  { plannedCourses = [], retakeOverrides = [] } = {},
  requiredCredits = 0,
  exemptCredits = 0,
  baseRetakeCredits = 0,
  baseImprovementCredits = 0
) {
  const courseMap = new Map();
  let baseCredits = 0;
  let basePoints4 = 0;
  let baseWeighted10 = 0;

  for (const c of Array.isArray(baseCourses) ? baseCourses : []) {
    const code = String(c?.maMonHoc || "").trim().toUpperCase();
    const credits = Number(c?.soTinChi) || 0;
    const letter = String(c?.diemChu || "").trim().toUpperCase();
    if (!code || credits <= 0 || !(letter in LETTER_TO_GPA4)) continue;
    const gpa4 = LETTER_TO_GPA4[letter];
    const diemSo = Number.isFinite(Number(c.diemSo)) ? Number(c.diemSo) : LETTER_MIDPOINT_10[letter];

    courseMap.set(code, {
      ...c,
      maMonHoc: code,
      soTinChi: credits,
      diemChu: letter,
      gpa4,
      diemSo,
      isRetake: Boolean(c.isRetake),
      isImprovement: Boolean(c.isImprovement),
    });
    baseCredits += credits;
    basePoints4 += gpa4 * credits;
    baseWeighted10 += diemSo * credits;
  }

  const baseGpa4 = baseCredits > 0 ? basePoints4 / baseCredits : 0;
  const baseGpa10 = baseCredits > 0 ? baseWeighted10 / baseCredits : 0;

  let addedRetakeCredits = 0;
  let addedImprovementCredits = 0;
  for (const override of Array.isArray(retakeOverrides) ? retakeOverrides : []) {
    const code = String(override?.maMonHoc || "").trim().toUpperCase();
    const targetLetter = String(override?.targetLetter || "").trim().toUpperCase();
    const course = courseMap.get(code);
    if (!course || !(targetLetter in LETTER_TO_GPA4)) continue;
    const targetGpa4 = LETTER_TO_GPA4[targetLetter];
    const wasFailed = course.diemChu === "F" || course.gpa4 === 0;
    const becomesFailed = targetLetter === "F";
    // TB 436/TB-ĐHBK (HK 20263+): latest attempt always replaces previous grade (even if lower).
    if (wasFailed || becomesFailed) {
      if (!course.isRetake) {
        addedRetakeCredits += course.soTinChi;
        course.isRetake = true;
      }
    } else if (!course.isImprovement) {
      addedImprovementCredits += course.soTinChi;
      course.isImprovement = true;
    }
    course.gpa4 = targetGpa4;
    course.diemChu = targetLetter;
    course.diemSo = LETTER_MIDPOINT_10[targetLetter];
  }

  const activeCourses = [...courseMap.values()];
  for (const planned of Array.isArray(plannedCourses) ? plannedCourses : []) {
    const credits = Number(planned?.credits) || 0;
    const letter = String(planned?.letter || "").trim().toUpperCase();
    if (credits <= 0 || !(letter in LETTER_TO_GPA4)) continue;
    const diemSo = Number.isFinite(Number(planned?.score10))
      ? Number(planned.score10)
      : LETTER_MIDPOINT_10[letter];
    activeCourses.push({
      maMonHoc: planned.id || `PLAN_${activeCourses.length}`,
      tenMonHoc: planned.name || "Môn dự kiến",
      soTinChi: credits,
      diemChu: letter,
      gpa4: LETTER_TO_GPA4[letter],
      diemSo,
      isPlanned: true,
    });
  }

  let gradedCredits = 0;
  let passedGradedCredits = 0;
  let totalGradePoints4 = 0;
  let totalWeighted10 = 0;
  for (const c of activeCourses) {
    gradedCredits += c.soTinChi;
    if (c.diemChu !== "F" && c.gpa4 > 0) {
      passedGradedCredits += c.soTinChi;
    }
    totalGradePoints4 += c.gpa4 * c.soTinChi;
    totalWeighted10 += c.diemSo * c.soTinChi;
  }

  const failedCredits = gradedCredits - passedGradedCredits;
  const gpa4Exact = gradedCredits > 0 ? totalGradePoints4 / gradedCredits : 0;
  const gpa10Exact = gradedCredits > 0 ? totalWeighted10 / gradedCredits : 0;
  const earnedCredits = passedGradedCredits + (Number(exemptCredits) || 0);
  const reqCredits = Number(requiredCredits) > 0 ? Number(requiredCredits) : earnedCredits;
  const remainingCredits = Math.max(0, reqCredits - earnedCredits);
  const retakeCredits = (Number(baseRetakeCredits) || 0) + addedRetakeCredits;
  const improvementCredits = (Number(baseImprovementCredits) || 0) + addedImprovementCredits;
  const retakeRatio = reqCredits > 0 ? retakeCredits / reqCredits : 0;

  const summary = {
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
    exemptCredits: Number(exemptCredits) || 0,
    earnedCredits,
    requiredCredits: reqCredits,
    remainingCredits,
    retakeCredits,
    improvementCredits,
    retakeRatio: roundTo(retakeRatio, 4),
    exceedsRetakeLimit: retakeRatio > RETAKE_DEMOTION_RATIO,
    dedupedCourses: activeCourses,
  };

  return {
    summary,
    predictions: predictHonors(summary),
    deltaGpa4: roundTo(gpa4Exact - baseGpa4, 4),
    deltaGpa10: roundTo(gpa10Exact - baseGpa10, 4),
  };
}

export function buildAutoPlannedCourses(
  ctdtBlocks,
  {
    existingPlanned = [],
    failedCourseCodes = new Set(),
    defaultLetter = "A",
    blockId = null,
  } = {}
) {
  const safeLetter = defaultLetter in LETTER_TO_GPA4 ? defaultLetter : "A";
  const failedSet = new Set(
    [...(failedCourseCodes || [])].map((c) => String(c || "").trim().toUpperCase())
  );
  const existingCodes = new Set();
  for (const p of Array.isArray(existingPlanned) ? existingPlanned : []) {
    const code = String(p?.code || "").trim().toUpperCase();
    if (code) existingCodes.add(code);
  }

  const additions = [];
  const seqBase = Date.now();
  let seq = 0;

  for (const block of Array.isArray(ctdtBlocks) ? ctdtBlocks : []) {
    if (!block || block.completed) continue;
    if (blockId !== null && String(block.id) !== String(blockId)) continue;
    const missing = Math.max(0, (Number(block.requiredCredits) || 0) - (Number(block.earnedCredits) || 0));
    if (missing <= 0) continue;

    const blockCourseCodes = new Set(
      (Array.isArray(block.courses) ? block.courses : [])
        .map((c) => String(c?.maMonHoc || "").trim().toUpperCase())
        .filter(Boolean)
    );

    let alreadyPlannedCredits = 0;
    for (const p of Array.isArray(existingPlanned) ? existingPlanned : []) {
      const pCode = String(p?.code || "").trim().toUpperCase();
      if (String(p?.blockId ?? "") === String(block.id) || (pCode && blockCourseCodes.has(pCode))) {
        alreadyPlannedCredits += Number(p?.credits) || 0;
      }
    }

    let remainingSlot = Math.max(0, missing - alreadyPlannedCredits);
    if (remainingSlot <= 0) continue;

    for (const c of Array.isArray(block.courses) ? block.courses : []) {
      if (remainingSlot <= 0) break;
      const code = String(c?.maMonHoc || "").trim().toUpperCase();
      const credits = Number(c?.soTinChi) || 0;
      if (!code || credits <= 0) continue;
      if (c.passed || c.temporaryPass) continue;
      if (existingCodes.has(code)) continue;
      if (failedSet.has(code) || String(c.diemChu || "").trim().toUpperCase() === "F") continue;

      seq += 1;
      additions.push({
        id: `auto_${seqBase}_${seq}`,
        code,
        blockId: String(block.id),
        name: c.tenMonHoc ? `${code} ${c.tenMonHoc}` : code,
        credits,
        letter: safeLetter,
        isPlaceholder: false,
      });
      existingCodes.add(code);
      remainingSlot = Math.max(0, remainingSlot - credits);
    }

    if (remainingSlot > 0) {
      seq += 1;
      additions.push({
        id: `auto_slot_${seqBase}_${seq}`,
        code: "",
        blockId: String(block.id),
        name: `Tự chọn — ${block.name}`,
        credits: remainingSlot,
        letter: safeLetter,
        isPlaceholder: true,
      });
    }
  }

  return additions;
}
