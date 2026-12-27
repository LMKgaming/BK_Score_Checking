import { LETTER_TO_GPA4, score10ToGpa4 } from "./constants.js";

export const MIN_GRADUATION_REGISTER_GPA4 = 2.0;

const MSSV_Z_TO_PROGRAM = Object.freeze({
  1: "CQ",
  2: "BANG_2",
  3: "VLVH",
  4: "DTTXA",
  5: "CTTA",
});

export const PROGRAM_LABELS = Object.freeze({
  CQ: "Chính quy",
  BANG_2: "Bằng 2",
  VLVH: "Vừa làm vừa học",
  DTTXA: "Đào tạo từ xa",
  CTTA: "Chất lượng cao / Tiếng Anh",
  PFIEV: "PFIEV (Việt-Pháp)",
  SONG_NGANH: "Song ngành",
  CTHNB: "Định hướng / Chuyển tiếp Nhật Bản",
  CTTT: "Chương trình Tiên tiến",
  CTQT: "Chuyển tiếp quốc tế",
  TAI_NANG: "Kỹ sư Tài năng",
});

const DURATION_BY_PROGRAM = Object.freeze({
  PFIEV: Object.freeze({ plannedSemesters: 10, standardSemesters: 10, maxSemesters: 14 }),
  SONG_NGANH: Object.freeze({ plannedSemesters: 10, standardSemesters: 10, maxSemesters: 14 }),
  VLVH: Object.freeze({ plannedSemesters: 10, standardSemesters: 10, maxSemesters: 16 }),
  DTTXA: Object.freeze({ plannedSemesters: 10, standardSemesters: 10, maxSemesters: 16 }),
});

const DEFAULT_REGULAR_DURATION = Object.freeze({
  plannedSemesters: 8,
  standardSemesters: 8,
  maxSemesters: 12,
});

const CREDIT_LIMITS_REGULAR = Object.freeze({
  minCreditsMain: 11,
  designCreditsMain: 17,
  maxCreditsMain: 25,
  maxAuditCreditsMain: 10,
  maxTotalWithAuditMain: 28,
});

const CREDIT_LIMITS_PART_TIME = Object.freeze({
  minCreditsMain: 9,
  designCreditsMain: 14,
  maxCreditsMain: 19,
  maxAuditCreditsMain: 10,
  maxTotalWithAuditMain: 19,
});

const GRADUATION_THRESHOLDS_PFIEV = Object.freeze({
  techInternship: 0.52,
  engInternship: 0.72,
  project: 0.76,
  thesis: 0.86,
});

const GRADUATION_THRESHOLDS_SONG_NGANH = Object.freeze({
  internship: 0.52,
  project: 0.76,
  thesis: 0.86,
});

const GRADUATION_THRESHOLDS_REGULAR = Object.freeze({
  internship: 0.65,
  project: 0.70,
  thesis: 0.825,
});

export function normalizeVi(str) {
  if (typeof str !== "string") return "";
  return str
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d")
    .replace(/Đ/g, "d")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}

function refineProgramType(baseType, programName, programCode) {
  const combined = normalizeVi(`${programName || ""} ${programCode || ""}`);
  if (!combined) return baseType;

  if (combined.includes("pfiev") || /viet[\s-]+phap/.test(combined)) return "PFIEV";
  if (combined.includes("song nganh")) return "SONG_NGANH";
  if (
    combined.includes("nhat ban") ||
    combined.includes("cthnb") ||
    combined.includes("ctnb")
  ) {
    return "CTHNB";
  }
  if (combined.includes("tien tien") || combined.includes("cttt")) return "CTTT";
  if (combined.includes("chuyen tiep quoc te") || combined.includes("ctqt")) return "CTQT";
  if (
    combined.includes("tieng anh") ||
    combined.includes("chat luong cao") ||
    combined.includes("ctta")
  ) {
    return "CTTA";
  }
  if (combined.includes("tai nang")) return "TAI_NANG";
  if (combined.includes("vua lam vua hoc") || combined.includes("vlvh")) return "VLVH";
  if (combined.includes("tu xa") || combined.includes("dttxa")) return "DTTXA";

  return baseType;
}

export function parseStudentProgramInfo(profile = {}) {
  const rawMssv = String(profile?.mssv || "").trim();
  const mssvMatch = rawMssv.match(/^(\d{2})(\d)(\d{4})$/);

  let admissionYear = null;
  let baseProgramType = "CQ";
  if (mssvMatch) {
    admissionYear = 2000 + Number(mssvMatch[1]);
    baseProgramType = MSSV_Z_TO_PROGRAM[mssvMatch[2]] || "CQ";
  } else {
    const fallbackYear = Number(profile?.applyYear);
    if (Number.isFinite(fallbackYear) && fallbackYear > 0) {
      admissionYear = fallbackYear;
    }
  }

  const programType = refineProgramType(
    baseProgramType,
    profile?.programName,
    profile?.programCode
  );
  const trainingMode =
    programType === "VLVH" || programType === "DTTXA" ? "part_time" : "regular";
  const duration = DURATION_BY_PROGRAM[programType] || DEFAULT_REGULAR_DURATION;
  const creditLimits =
    trainingMode === "part_time" ? CREDIT_LIMITS_PART_TIME : CREDIT_LIMITS_REGULAR;
  const graduationThresholds =
    programType === "PFIEV"
      ? GRADUATION_THRESHOLDS_PFIEV
      : programType === "SONG_NGANH"
        ? GRADUATION_THRESHOLDS_SONG_NGANH
        : GRADUATION_THRESHOLDS_REGULAR;

  return {
    mssv: rawMssv,
    admissionYear,
    cohortCode: mssvMatch ? mssvMatch[1] : null,
    zDigit: mssvMatch ? mssvMatch[2] : null,
    programType,
    programLabel: PROGRAM_LABELS[programType] || PROGRAM_LABELS.CQ,
    trainingMode,
    duration: { ...duration },
    creditLimits: { ...creditLimits },
    graduationThresholds: { ...graduationThresholds },
    minGraduationRegisterGpa4: MIN_GRADUATION_REGISTER_GPA4,
  };
}

export function computeReducedPlannedSemesters(
  standardSemesters,
  exemptCredits,
  requiredCredits
) {
  const std = Number(standardSemesters) || 0;
  const exempt = Math.max(0, Number(exemptCredits) || 0);
  const req = Math.max(1, Number(requiredCredits) || 1);
  return Math.max(1, std - Math.floor((std * exempt) / req));
}

export function isGraduationBlock(block) {
  const name = normalizeVi(block?.name || "");
  if (!name || name.includes("de cuong")) return false;
  return (
    name.includes("tot nghiep") ||
    name.includes("khoa luan") ||
    name.includes("luan van")
  );
}

export function isGraduationCourse(course, ctdtBlocks = []) {
  if (!course || typeof course !== "object") return false;
  const code = String(course.maMonHoc ?? course.code ?? "").trim().toUpperCase();
  const name = normalizeVi(course.tenMonHoc ?? course.name ?? "");
  if (name.includes("de cuong")) return false;

  if (code && Array.isArray(ctdtBlocks)) {
    for (const block of ctdtBlocks) {
      if (!isGraduationBlock(block)) continue;
      const courses = Array.isArray(block?.courses) ? block.courses : [];
      if (
        courses.some(
          (c) => String(c?.maMonHoc ?? c?.code ?? "").trim().toUpperCase() === code
        )
      ) {
        return true;
      }
    }
  }

  return (
    name.includes("khoa luan tot nghiep") ||
    name.includes("luan van tot nghiep") ||
    name.includes("do an tot nghiep")
  );
}

export function isCoursePassed(course, { isGraduation = false } = {}) {
  if (!course || typeof course !== "object") return false;
  let gpa4 =
    typeof course.gpa4 === "number" && Number.isFinite(course.gpa4)
      ? course.gpa4
      : Number.NaN;

  if (!Number.isFinite(gpa4)) {
    const letter = String(course.diemChu || "").trim().toUpperCase();
    if (letter in LETTER_TO_GPA4) {
      gpa4 = LETTER_TO_GPA4[letter];
    } else if (
      course.diemSo !== null &&
      course.diemSo !== undefined &&
      course.diemSo !== "" &&
      Number.isFinite(Number(course.diemSo))
    ) {
      gpa4 = score10ToGpa4(course.diemSo);
    } else {
      return false;
    }
  }

  const minGpa4 = isGraduation ? MIN_GRADUATION_REGISTER_GPA4 : 1.0;
  return gpa4 >= minGpa4;
}
