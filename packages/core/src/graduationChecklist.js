import { normalizeVi, parseStudentProgramInfo } from "./academicRules.js";

export const ENGLISH_CERTIFICATE_CONVERSION_2026 = Object.freeze([
  Object.freeze({
    toeicLr: 400,
    toeflIbt: 40,
    toefl2026: 2.5,
    ielts: "-",
    pet: "-",
    fce: "-",
    cae: "-",
    pte: "-",
    linguaskill: "-",
    aptis: "-",
    vstep: "-",
    vept: "-",
    exemptedCourses: Object.freeze(["AVCB"]),
  }),
  Object.freeze({
    toeicLr: 450,
    toeflIbt: 49,
    toefl2026: 3,
    ielts: "-",
    pet: "-",
    fce: "-",
    cae: "-",
    pte: "-",
    linguaskill: 140,
    aptis: "-",
    vstep: 4.0,
    vept: 43,
    exemptedCourses: Object.freeze(["AVCB", "AV1"]),
  }),
  Object.freeze({
    toeicLr: 500,
    toeflIbt: 54,
    toefl2026: 3,
    ielts: 4.0,
    pet: "Grade C",
    fce: "-",
    cae: "-",
    pte: "-",
    linguaskill: 143,
    aptis: "-",
    vstep: 4.5,
    vept: 51,
    exemptedCourses: Object.freeze(["AVCB", "AV1", "AV2"]),
  }),
  Object.freeze({
    toeicLr: 550,
    toeflIbt: 59,
    toefl2026: 3.5,
    ielts: 4.5,
    pet: "Grade B",
    fce: "-",
    cae: "-",
    pte: "-",
    linguaskill: 146,
    aptis: "-",
    vstep: 5.0,
    vept: 59,
    exemptedCourses: Object.freeze(["AVCB", "AV1", "AV2", "AV3"]),
  }),
  Object.freeze({
    toeicLr: 600,
    toeflIbt: 64,
    toefl2026: 3.5,
    ielts: 5.0,
    pet: "Grade B",
    fce: "-",
    cae: "-",
    pte: 41,
    linguaskill: 149,
    aptis: "B1",
    vstep: 5.5,
    vept: 67,
    exemptedCourses: Object.freeze(["AVCB", "AV1", "AV2", "AV3", "AV4"]),
  }),
  Object.freeze({
    toeicLr: 650,
    toeflIbt: 70,
    toefl2026: 3.5,
    ielts: 5.0,
    pet: "Grade A",
    fce: "-",
    cae: "-",
    pte: 43,
    linguaskill: 152,
    aptis: "-",
    vstep: "X",
    vept: "X",
    exemptedCourses: Object.freeze(["AV1", "AV2", "AV3", "AV4"]),
  }),
  Object.freeze({
    toeicLr: 700,
    toeflIbt: 79,
    toefl2026: 4,
    ielts: 5.5,
    pet: "Grade A",
    fce: "-",
    cae: "-",
    pte: 45,
    linguaskill: 155,
    aptis: "B1",
    vstep: "X",
    vept: "X",
    exemptedCourses: Object.freeze(["AV1", "AV2", "AV3", "AV4"]),
  }),
  Object.freeze({
    toeicLr: 785,
    toeflIbt: 85,
    toefl2026: 4,
    ielts: 5.5,
    pet: "X",
    fce: "Grade C/B/A",
    cae: "Level B2",
    pte: 48,
    linguaskill: 160,
    aptis: "B2",
    vstep: "X",
    vept: "X",
    exemptedCourses: Object.freeze(["AV1", "AV2", "AV3", "AV4"]),
  }),
]);

export const ENGLISH_CERTIFICATE_NOTE_2026 =
  "Không sử dụng chứng chỉ TOEFL iBT Home Edition. Chứng chỉ còn thời hạn 2 năm.";

const CQ_LANGUAGE_STANDARD = "TOEIC 600 L&R + 200 S&W (K20+); 550 (K19); 500 (≤ K18)";
const INTL_LANGUAGE_STANDARD =
  "IELTS 6.0 / PTE 52 / TOEFL iBT 79 / TOEFL iBT 2026 4 / TOEIC 730 L&R + 280 S&W (K21+)";
const PART_TIME_LANGUAGE_STANDARD =
  "TOEIC 600 L&R + 200 S&W (K21+); 500 (K19); 450 (K18); 400 (≤ K17)";

export const GRADUATION_LANGUAGE_STANDARDS = Object.freeze({
  CQ: CQ_LANGUAGE_STANDARD,
  BANG_2: CQ_LANGUAGE_STANDARD,
  TAI_NANG: "TOEIC 700 L&R + 245 S&W (K20+); 650 (K19); 600 (≤ K18)",
  PFIEV: "TOEIC 700 L&R + 245 S&W (K20+) và DELF B1 / TCF B1 (tiếng Pháp)",
  CTTA: INTL_LANGUAGE_STANDARD,
  CTTT: INTL_LANGUAGE_STANDARD,
  CTQT: INTL_LANGUAGE_STANDARD,
  CTHNB: "JLPT N3 (tiếng Nhật)",
  VLVH: PART_TIME_LANGUAGE_STANDARD,
  DTTXA: PART_TIME_LANGUAGE_STANDARD,
});

export const SOCIAL_WORK_THRESHOLDS = Object.freeze({
  thesisRegisterHk261: 10,
  thesisRegisterFromHk262: 12,
  graduation: 15,
});

export const SOCIAL_WORK_POLICY_NOTE_2026 =
  "Theo KL HĐHV HK252 (09/04/2026): hoãn áp dụng chuẩn ngày CTXH từng năm trong HK261, áp dụng chính thức từ HK262; đăng ký Đồ án tốt nghiệp trong HK261 áp dụng tối thiểu 10 ngày (chuẩn cũ), tốt nghiệp tối thiểu 15 ngày.";

export const SOCIAL_WORK_DAYS_BY_YEAR = Object.freeze([
  Object.freeze({ year: 1, label: "Năm 1", minDays: 0 }),
  Object.freeze({ year: 2, label: "Năm 2", minDays: 4 }),
  Object.freeze({ year: 3, label: "Năm 3", minDays: 8 }),
  Object.freeze({ year: 4, label: "Năm 4 / ĐATN", minDays: 12, hk261MinDays: 10 }),
  Object.freeze({ year: "grad", label: "Tốt nghiệp", minDays: 15 }),
]);

/**
 * Returns a concise graduation language requirement for the student's program and cohort.
 */
export function getCohortLanguageStandard(programType, admissionYear) {
  const hasYear =
    admissionYear !== null &&
    admissionYear !== undefined &&
    admissionYear !== "" &&
    typeof admissionYear !== "boolean" &&
    Number.isFinite(Number(admissionYear));
  const year = hasYear ? Number(admissionYear) : null;

  if (programType === "CQ" || programType === "BANG_2" || programType === "SONG_NGANH") {
    if (!hasYear) return GRADUATION_LANGUAGE_STANDARDS.CQ;
    if (year >= 2020) return "TOEIC 600 L&R + 200 S&W";
    if (year === 2019) return "TOEIC 550 L&R + 200 S&W";
    return "TOEIC 500 L&R + 200 S&W";
  }

  if (programType === "TAI_NANG") {
    if (!hasYear) return GRADUATION_LANGUAGE_STANDARDS.TAI_NANG;
    if (year >= 2020) return "TOEIC 700 L&R + 245 S&W";
    if (year === 2019) return "TOEIC 650 L&R + 245 S&W";
    return "TOEIC 600 L&R + 245 S&W";
  }

  if (programType === "PFIEV") {
    if (!hasYear) return GRADUATION_LANGUAGE_STANDARDS.PFIEV;
    if (year >= 2020) return "TOEIC 700 L&R + 245 S&W & DELF/TCF B1";
    if (year === 2019) return "TOEIC 650 L&R + 245 S&W & DELF/TCF B1";
    return "TOEIC 600 L&R + 245 S&W & DELF/TCF B1";
  }

  if (programType === "CTTA" || programType === "CTTT" || programType === "CTQT") {
    return "IELTS 6.0 / PTE 52 / TOEFL iBT 79 / TOEIC 730+280";
  }

  if (programType === "CTHNB") {
    return "JLPT N3 (tiếng Nhật)";
  }

  if (programType === "VLVH" || programType === "DTTXA") {
    if (!hasYear) return GRADUATION_LANGUAGE_STANDARDS.VLVH;
    if (year >= 2021) return "TOEIC 600 L&R + 200 S&W";
    if (year === 2020) return "TOEIC 600 L&R";
    if (year === 2019) return "TOEIC 500 L&R";
    if (year === 2018) return "TOEIC 450 L&R";
    return "TOEIC 400 L&R";
  }

  return GRADUATION_LANGUAGE_STANDARDS[programType] || GRADUATION_LANGUAGE_STANDARDS.CQ;
}

const ENGLISH_COURSES = Object.freeze([
  Object.freeze({ key: "AV1", label: "AV1", code: "LA1003", pattern: /\banh van 1\b/ }),
  Object.freeze({ key: "AV2", label: "AV2", code: "LA1005", pattern: /\banh van 2\b/ }),
  Object.freeze({ key: "AV3", label: "AV3", code: "LA1007", pattern: /\banh van 3\b/ }),
  Object.freeze({ key: "AV4", label: "AV4", code: "LA1009", pattern: /\banh van 4\b/ }),
]);

function isChecklistRowPassed(row, { isPeOrMi = false } = {}) {
  if (!row || typeof row !== "object") return false;
  if (String(row.diemDat) === "1") return true;
  const letter = String(row.diemChu || "").trim().toUpperCase();
  if (letter === "MT" || letter === "DT" || letter === "P") return true;
  if (
    row.diemSo !== null &&
    row.diemSo !== undefined &&
    row.diemSo !== "" &&
    typeof row.diemSo !== "boolean"
  ) {
    const score = Number(row.diemSo);
    if (Number.isFinite(score)) {
      return score >= (isPeOrMi ? 5.0 : 4.0);
    }
  }
  return false;
}

function buildUnlockGates(programInfo, earnedCredits, requiredCredits, creditProgressPct) {
  const t = programInfo.graduationThresholds;
  const defs =
    programInfo.programType === "PFIEV"
      ? [
          { key: "techInternship", label: "TT kỹ thuật", thresholdPct: t.techInternship },
          { key: "engInternship", label: "TT kỹ sư", thresholdPct: t.engInternship },
          { key: "project", label: "ĐACN", thresholdPct: t.project },
          { key: "thesis", label: "KLTN", thresholdPct: t.thesis },
        ]
      : [
          { key: "internship", label: "TTNT", thresholdPct: t.internship },
          { key: "project", label: "ĐACN", thresholdPct: t.project },
          { key: "thesis", label: "KLTN", thresholdPct: t.thesis },
        ];

  return defs.map(({ key, label, thresholdPct }) => {
    const requiredCreditsAtGate =
      requiredCredits > 0 ? Math.ceil(requiredCredits * thresholdPct - 1e-9) : 0;
    const unlocked = requiredCredits > 0 && creditProgressPct + 1e-9 >= thresholdPct;
    const creditsShort =
      requiredCredits > 0 ? Math.max(0, requiredCreditsAtGate - earnedCredits) : 0;
    return {
      key,
      label,
      thresholdPct,
      requiredCreditsAtGate,
      unlocked,
      creditsShort,
    };
  });
}

const EXCLUDED_MATH_RE = /\b(an|ke|tinh)\s+toan\b/;

function isGeneralBlockName(normalizedName) {
  if (!normalizedName) return false;
  if (
    normalizedName.includes("dai cuong") ||
    normalizedName.includes("khoa hoc tu nhien") ||
    normalizedName.includes("toan va khoa hoc tu nhien") ||
    normalizedName.includes("toan ung dung") ||
    normalizedName.includes("toan hoc") ||
    normalizedName.includes("toan cao cap")
  ) {
    return true;
  }
  return /^toan(\b|\s|-)/.test(normalizedName) && !EXCLUDED_MATH_RE.test(normalizedName);
}

export function evaluateGraduationMilestones({
  profile = {},
  gpaSummary = {},
  ctdtBlocks = [],
  transcriptCourses = [],
  socialWork = null,
} = {}) {
  const programInfo = parseStudentProgramInfo(profile);
  const earnedCredits = Math.max(0, Number(gpaSummary?.earnedCredits) || 0);
  const requiredCredits = Math.max(0, Number(gpaSummary?.requiredCredits) || 0);
  const creditProgressPct =
    requiredCredits > 0 ? Math.min(1, Math.max(0, earnedCredits / requiredCredits)) : 0;
  const gpaGatePassed =
    (Number(gpaSummary?.gradedCredits) || 0) > 0 && (Number(gpaSummary?.gpa4Round2) || 0) >= 2.0;

  const unlockGates = buildUnlockGates(
    programInfo,
    earnedCredits,
    requiredCredits,
    creditProgressPct
  );

  const rows = Array.isArray(transcriptCourses) ? transcriptCourses : [];
  const normalizedRows = rows.map((row) => ({
    raw: row,
    code: String(row?.maMonHoc ?? row?.code ?? "").trim().toUpperCase(),
    name: normalizeVi(row?.tenMonHoc ?? row?.name ?? ""),
  }));

  const englishItems = ENGLISH_COURSES.map((def) => {
    const completed = normalizedRows.some(
      (entry) =>
        (entry.code === def.code || def.pattern.test(entry.name)) &&
        isChecklistRowPassed(entry.raw, { isPeOrMi: false })
    );
    return { key: def.key, label: def.label, completed };
  });
  const completedEnglishCount = englishItems.filter((item) => item.completed).length;

  const gdtcCompleted = normalizedRows.some(
    (entry) =>
      (entry.code.startsWith("PE") || entry.name.includes("giao duc the chat")) &&
      isChecklistRowPassed(entry.raw, { isPeOrMi: true })
  );

  const gdqpCompleted = normalizedRows.some(
    (entry) =>
      (entry.code.startsWith("MI") || entry.name.includes("giao duc quoc phong")) &&
      isChecklistRowPassed(entry.raw, { isPeOrMi: true })
  );

  const blocks = Array.isArray(ctdtBlocks) ? ctdtBlocks : [];
  const generalBlocks = blocks.filter((block) => isGeneralBlockName(normalizeVi(block?.name || "")));
  const generalBlockCompleted =
    generalBlocks.length > 0 ? generalBlocks.every((block) => Boolean(block?.completed)) : null;

  const admissionYear = programInfo.admissionYear;
  const requiresMosExcel =
    admissionYear !== null &&
    ((["CTTA", "CTTT", "CTQT"].includes(programInfo.programType) && admissionYear >= 2023) ||
      (programInfo.programType === "CTHNB" && admissionYear >= 2024));

  const languageStandardText =
    GRADUATION_LANGUAGE_STANDARDS[programInfo.programType] || GRADUATION_LANGUAGE_STANDARDS.CQ;
  const languageStandardShort = getCohortLanguageStandard(
    programInfo.programType,
    programInfo.admissionYear
  );

  const round2 = (v) => Math.round((v + Number.EPSILON) * 100) / 100;
  const rawTotalDays = socialWork && typeof socialWork === "object" ? socialWork.totalDays : null;
  const isValidDays =
    rawTotalDays !== null &&
    rawTotalDays !== undefined &&
    typeof rawTotalDays !== "boolean" &&
    typeof rawTotalDays !== "object" &&
    !(typeof rawTotalDays === "string" && rawTotalDays.trim() === "") &&
    Number.isFinite(Number(rawTotalDays)) &&
    Number(rawTotalDays) >= 0;

  let socialWorkStatus;
  if (isValidDays) {
    const totalDays = round2(Number(rawTotalDays));
    socialWorkStatus = {
      available: true,
      totalDays,
      activityCount: Math.max(0, Number(socialWork.activityCount) || 0),
      graduationTarget: SOCIAL_WORK_THRESHOLDS.graduation,
      thesisTargetHk261: SOCIAL_WORK_THRESHOLDS.thesisRegisterHk261,
      thesisTargetFromHk262: SOCIAL_WORK_THRESHOLDS.thesisRegisterFromHk262,
      meetsGraduation: totalDays >= SOCIAL_WORK_THRESHOLDS.graduation,
      meetsThesisHk261: totalDays >= SOCIAL_WORK_THRESHOLDS.thesisRegisterHk261,
      meetsThesisFromHk262: totalDays >= SOCIAL_WORK_THRESHOLDS.thesisRegisterFromHk262,
      daysShortGraduation: Math.max(0, round2(SOCIAL_WORK_THRESHOLDS.graduation - totalDays)),
      daysShortThesisHk261: Math.max(
        0,
        round2(SOCIAL_WORK_THRESHOLDS.thesisRegisterHk261 - totalDays)
      ),
    };
  } else {
    socialWorkStatus = {
      available: false,
      totalDays: null,
      activityCount: 0,
      graduationTarget: SOCIAL_WORK_THRESHOLDS.graduation,
      thesisTargetHk261: SOCIAL_WORK_THRESHOLDS.thesisRegisterHk261,
      thesisTargetFromHk262: SOCIAL_WORK_THRESHOLDS.thesisRegisterFromHk262,
      meetsGraduation: false,
      meetsThesisHk261: false,
      meetsThesisFromHk262: false,
      daysShortGraduation: SOCIAL_WORK_THRESHOLDS.graduation,
      daysShortThesisHk261: SOCIAL_WORK_THRESHOLDS.thesisRegisterHk261,
    };
  }

  return {
    programInfo,
    earnedCredits,
    requiredCredits,
    creditProgressPct,
    gpaGatePassed,
    unlockGates,
    englishCourses: {
      completedCount: completedEnglishCount,
      total: ENGLISH_COURSES.length,
      items: englishItems,
      allPassed: completedEnglishCount === ENGLISH_COURSES.length,
    },
    gdtcCompleted,
    gdqpCompleted,
    generalBlockCompleted,
    requiresMosExcel,
    languageStandardText,
    languageStandardShort,
    socialWorkStatus,
  };
}
