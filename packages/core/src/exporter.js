import { formatSemesterLabel } from "./roadmapSimulator.js";

const UTF8_BOM = "\uFEFF";
const CRLF = "\r\n";

function toCsvRow(cells) {
  return cells.map((cell) => escapeCsvCell(cell)).join(",");
}

function formatFixed(value, decimals) {
  const num = Number(value);
  return Number.isFinite(num) ? num.toFixed(decimals) : (0).toFixed(decimals);
}

function formatCourseNote(course) {
  const notes = [];
  if (course?.isEarlyRow) notes.push("Điểm mới");
  if (course?.isImprovement) notes.push("Học cải thiện");
  if (course?.isRetake) notes.push("Học lại");
  if (String(course?.diemChu || "").trim().toUpperCase() === "MT") {
    notes.push("Miễn");
  }
  if (Array.isArray(course?.components) && course.components.length > 0) {
    const compText = course.components
      .map((c) => `${c.nameVi || c.nameEn || c.code} ${c.percentage}%: ${c.grade}`)
      .join(" · ");
    if (compText) notes.push(compText);
  }
  return notes.join("; ");
}

function formatCourseScore10(score) {
  if (score === null || score === undefined || score === "") return "";
  const num = Number(score);
  if (!Number.isFinite(num) || num < 0 || num > 10) return "";
  return num;
}

export function escapeCsvCell(val, { protectFormula = true } = {}) {
  if (val === null || val === undefined) return "";
  if (typeof val === "number") {
    return Number.isFinite(val) ? String(val) : "";
  }

  let s = String(val);
  if (protectFormula && s.length > 0) {
    const first = s[0];
    if (
      first === "=" ||
      first === "@" ||
      first === "\t" ||
      first === "\r" ||
      ((first === "+" || first === "-") && !/^[+-]?\d+(\.\d+)?$/.test(s))
    ) {
      s = `'${s}`;
    }
  }

  if (/[",\n\r]/.test(s)) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

export function buildTranscriptCsv({ profile = {}, summary = {}, courses = [] } = {}) {
  const p = profile || {};
  const s = summary || {};
  const list = Array.isArray(courses) ? courses : [];

  const rows = [
    toCsvRow(["Họ và tên", p.fullName ?? ""]),
    toCsvRow(["MSSV", p.mssv ?? ""]),
    toCsvRow(["Lớp", p.classCode ?? ""]),
    toCsvRow(["Chương trình", p.programName ?? ""]),
    "",
    toCsvRow(["Học kỳ", "Mã môn", "Tên môn", "Tín chỉ", "Điểm hệ 10", "Điểm chữ", "Ghi chú"]),
  ];

  for (const course of list) {
    const credits = Number.isFinite(Number(course?.soTinChi))
      ? Number(course.soTinChi)
      : course?.soTinChi ?? "";
    rows.push(
      toCsvRow([
        course?.maHocKy ?? "",
        course?.maMonHoc ?? "",
        course?.tenMonHoc ?? "",
        credits,
        formatCourseScore10(course?.diemSo),
        course?.diemChu ?? "",
        formatCourseNote(course),
      ])
    );
  }

  const earned = Number.isFinite(Number(s.earnedCredits)) ? Number(s.earnedCredits) : 0;
  const required = Number.isFinite(Number(s.requiredCredits)) ? Number(s.requiredCredits) : 0;

  rows.push(
    "",
    toCsvRow(["GPA hệ 4 chính xác", formatFixed(s.gpa4Exact, 4)]),
    toCsvRow(["GPA xét tốt nghiệp (0.01)", formatFixed(s.gpa4Round2, 2)]),
    toCsvRow(["GPA hệ 10 chính xác", formatFixed(s.gpa10Exact, 4)]),
    toCsvRow(["Tín chỉ tích lũy", `${earned}/${required}`])
  );

  return UTF8_BOM + rows.join(CRLF);
}

export function buildScenarioComparisonCsv({ profile = {}, comparisons = [] } = {}) {
  const p = profile || {};
  const list = Array.isArray(comparisons) ? comparisons : [];
  const baselineRow = list.find((r) => r?.isBaseline);
  const baselineHasRoadmap = baselineRow ? Boolean(baselineRow.endSemesterCode) : true;

  const rows = [
    toCsvRow(["MSSV", p.mssv ?? ""]),
    toCsvRow(["Họ và tên", p.fullName ?? ""]),
    "",
    toCsvRow([
      "Kịch bản",
      "GPA hệ 4",
      "Xét TN (0.01)",
      "Xếp loại",
      "Mốc ra trường",
      "Tổng học phí ước tính (VNĐ)",
      "Chênh lệch học phí",
      "Hợp lệ quy chế",
    ]),
  ];

  for (const row of list) {
    const hasRoadmap = Boolean(row?.endSemesterCode);
    const endLabel = hasRoadmap ? formatSemesterLabel(row.endSemesterCode) : "Chưa chia HK";
    const tuition = hasRoadmap ? Math.round(Number(row?.totalTuition) || 0) : "";
    const deltaTuition = !hasRoadmap
      ? ""
      : row?.isBaseline
        ? 0
        : !baselineHasRoadmap
          ? ""
          : Math.round(Number(row?.deltaTuition) || 0);
    const status = row?.exceedsRetakeLimit
      ? "Vượt 5% học lại"
      : row?.hasRuleViolations
        ? "Lưu ý quy chế"
        : "Hợp lệ";

    rows.push(
      toCsvRow([
        row?.name ?? "",
        formatFixed(row?.gpa4Exact, 4),
        formatFixed(row?.gpa4Round2, 2),
        row?.standing ?? "",
        endLabel,
        tuition,
        deltaTuition,
        status,
      ])
    );
  }

  return UTF8_BOM + rows.join(CRLF);
}
