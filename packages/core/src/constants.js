export const CAS_LOGIN_URL =
  "https://sso.hcmut.edu.vn/cas/login?service=https%3A%2F%2Fmybk.hcmut.edu.vn%2Fapp%2Flogin%2Fcas";

export const MYBK_API_BASE = "https://mybk.hcmut.edu.vn";

export const ENDPOINTS = {
  ctdtSummary: `${MYBK_API_BASE}/api/share/ket-qua-hoc-tap/thong-tin-mo-ta-ctdt/v2?tuychon=VIEWONLINE`,
  ctdtCourses: `${MYBK_API_BASE}/api/share/ket-qua-hoc-tap/danh-sach-mon-hoc-ctdt/v2`,
  outsideCtdt: `${MYBK_API_BASE}/api/share/ket-qua-hoc-tap/danh-sach-mon-hoc-ngoai-/v2?tuychon=VIEW_CTDT_SINHVIEN`,
  transcriptCourses: `${MYBK_API_BASE}/api/share/ket-qua-hoc-tap/danh-sach-diem-hoc-ky-mon-hoc/v2?tuychon=BANGDIEM_MONHOC`,
  transcriptSemesters: `${MYBK_API_BASE}/api/share/ket-qua-hoc-tap/danh-sach-diem-hoc-ky-mon-hoc/v2?tuychon=BANGDIEM_HOCKY`,
  scholarshipSemesters: `${MYBK_API_BASE}/api/share/ket-qua-hoc-tap/danh-sach-diem-hoc-ky-mon-hoc/v2?tuychon=BANGDIEM_HOCBONG_HOCKY`,
  transcriptMeta: `${MYBK_API_BASE}/api/share/ket-qua-hoc-tap/thong-tin-mo-ta-bang-diem/v2?tuychon=VIEWONLINE`,
  earlyGradeDetail: `${MYBK_API_BASE}/api/v1/student/subject-grade/detail`,
  socialWorkDays: `${MYBK_API_BASE}/api/v1/student-activities/social-workdays/by-student-code`,
};

export const LETTER_TO_GPA4 = Object.freeze({
  "A+": 4.0,
  A: 4.0,
  "B+": 3.5,
  B: 3.0,
  "C+": 2.5,
  C: 2.0,
  "D+": 1.5,
  D: 1.0,
  F: 0.0,
});

export const LETTER_OPTIONS = Object.freeze([
  "A+",
  "A",
  "B+",
  "B",
  "C+",
  "C",
  "D+",
  "D",
  "F",
]);

export const HONOR_TIERS = Object.freeze([
  { key: "excellent", name: "Xuất sắc", displayThreshold: 3.6, rawThreshold: 3.595 },
  { key: "very_good", name: "Giỏi", displayThreshold: 3.2, rawThreshold: 3.195 },
  { key: "good", name: "Khá", displayThreshold: 2.5, rawThreshold: 2.495 },
  { key: "average", name: "Trung bình", displayThreshold: 2.0, rawThreshold: 1.995 },
]);

export function ceilTo2(value) {
  const num = Number(value);
  if (!Number.isFinite(num) || num <= 0) return 0;
  return Math.ceil(num * 100 - 1e-9) / 100;
}

export function formatTierThreshold(tier) {
  if (!tier) return "";
  return `≥ ${tier.displayThreshold.toFixed(2)} (gốc ≥ ${tier.rawThreshold.toFixed(3)})`;
}

export const RETAKE_DEMOTION_RATIO = 0.05;
export const LATEST_ATTEMPT_POLICY_SEMESTER = 20263;
export const HCMUT_CURRICULUM_CATALOG_URL =
  "https://hcmut.edu.vn/bai-viet/chuong-trinh-dao-tao-tu-khoa-2019";

export function score10ToLetter(score10) {
  const s = Number(score10);
  if (!Number.isFinite(s) || s < 0) return "F";
  if (s >= 9.5) return "A+";
  if (s >= 8.5) return "A";
  if (s >= 8.0) return "B+";
  if (s >= 7.0) return "B";
  if (s >= 6.5) return "C+";
  if (s >= 5.5) return "C";
  if (s >= 5.0) return "D+";
  if (s >= 4.0) return "D";
  return "F";
}

export function score10ToGpa4(score10) {
  return LETTER_TO_GPA4[score10ToLetter(score10)];
}

export function parseSemesterFromTitle(namHocHocKyTen) {
  if (typeof namHocHocKyTen !== "string") return null;
  const yearMatch = namHocHocKyTen.match(/20(\d{2})\s*-\s*20\d{2}/);
  const semMatch = namHocHocKyTen.match(/Học kỳ\s*(\d)/i);
  if (!yearMatch || !semMatch) return null;
  return `${yearMatch[1]}${semMatch[1]}`;
}
