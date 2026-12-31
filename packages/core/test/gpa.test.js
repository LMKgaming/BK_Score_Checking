import { describe, it, expect } from "vitest";
import {
  buildSemesterTrend,
  calculateExactGpa,
  calculateBlockGpas,
  calculateMajorGpa,
  calculateSemesterSummary,
  normalizeEarlyGrades,
  score10ToLetter,
  parseSemesterFromTitle,
  syncCtdtBlocksWithGrades,
} from "../src/index.js";

const SYNTHETIC_TRANSCRIPT = [
  { maHocKy: "20231", maMonHoc: "CS101", tenMonHoc: "Lập trình cơ bản", soTinChi: 25, diemSo: 9.16, diemChu: "A", diemDat: "1" },
  { maHocKy: "20232", maMonHoc: "CS102", tenMonHoc: "Cấu trúc dữ liệu", soTinChi: 39, diemSo: 8.3, diemChu: "B+", diemDat: "1" },
  // Retake: earlier lower attempt should be replaced by higher attempt
  { maHocKy: "20232", maMonHoc: "CS103", tenMonHoc: "Mạng máy tính", soTinChi: 20, diemSo: 6.0, diemChu: "C", diemDat: "1" },
  { maHocKy: "20241", maMonHoc: "CS103", tenMonHoc: "Mạng máy tính", soTinChi: 20, diemSo: 7.6, diemChu: "B", diemDat: "1" },
  { maHocKy: "20242", maMonHoc: "CS104", tenMonHoc: "Hệ điều hành", soTinChi: 13, diemSo: 7.9, diemChu: "B", diemDat: "1" },
  // Outside-CTDT graded course MUST still count in official GPA
  { maHocKy: "20251", maMonHoc: "IM1021", tenMonHoc: "Khởi nghiệp", soTinChi: 3, diemSo: 9.3, diemChu: "A", diemDat: "1" },
  // Exempt transfer credits (MT / BL)
  { maHocKy: "BL", maMonHoc: "LA1003", tenMonHoc: "Anh văn 1", soTinChi: 2, diemSo: 12, diemChu: "MT", diemDat: "1" },
  { maHocKy: "BL", maMonHoc: "LA1005", tenMonHoc: "Anh văn 2", soTinChi: 2, diemSo: 12, diemChu: "MT", diemDat: "1" },
  { maHocKy: "BL", maMonHoc: "LA1007", tenMonHoc: "Anh văn 3", soTinChi: 2, diemSo: 12, diemChu: "MT", diemDat: "1" },
  { maHocKy: "BL", maMonHoc: "LA1009", tenMonHoc: "Anh văn 4", soTinChi: 2, diemSo: 12, diemChu: "MT", diemDat: "1" },
  // Zero-credit & special non-GPA rows
  { maHocKy: "20231", maMonHoc: "PE1017", tenMonHoc: "Cầu lông", soTinChi: 0, diemSo: 8.0, diemChu: "B+", diemDat: "1" },
  { maHocKy: "20232", maMonHoc: "MI1003", tenMonHoc: "Giáo dục Quốc phòng", soTinChi: 0, diemSo: 21, diemChu: "DT", diemDat: "1" },
  { maHocKy: "20241", maMonHoc: "SA0002", tenMonHoc: "Sinh hoạt sinh viên", soTinChi: 0, diemSo: 9.0, diemChu: "A", diemDat: "1" },
  { maHocKy: "BL", maMonHoc: "CCGDTC", tenMonHoc: "Chứng chỉ GDTC", soTinChi: 0, diemSo: 21, diemChu: "DT", diemDat: "-1" },
  // Withdrawn / absent / special codes must be excluded
  { maHocKy: "20242", maMonHoc: "EE1001", tenMonHoc: "Môn rút", soTinChi: 3, diemSo: 0, diemChu: "RT", diemDat: "0" },
  { maHocKy: "20242", maMonHoc: "EE1002", tenMonHoc: "Môn vắng thi", soTinChi: 3, diemSo: 0, diemChu: "VT", diemDat: "0" },
  { maHocKy: "20242", maMonHoc: "EE1003", tenMonHoc: "Điểm đặc biệt >10", soTinChi: 3, diemSo: 13, diemChu: "A", diemDat: "1" },
];

describe("constants helpers", () => {
  it("maps 10-point score to letter grade accurately", () => {
    expect(score10ToLetter(9.5)).toBe("A+");
    expect(score10ToLetter(8.5)).toBe("A");
    expect(score10ToLetter(8.0)).toBe("B+");
    expect(score10ToLetter(7.0)).toBe("B");
    expect(score10ToLetter(6.5)).toBe("C+");
    expect(score10ToLetter(5.5)).toBe("C");
    expect(score10ToLetter(5.0)).toBe("D+");
    expect(score10ToLetter(4.0)).toBe("D");
    expect(score10ToLetter(3.9)).toBe("F");
  });

  it("parses semester code from Vietnamese academic year title", () => {
    expect(parseSemesterFromTitle("Năm học 2026 - 2027 / Học kỳ 1")).toBe("261");
    expect(parseSemesterFromTitle("Năm học 2025 - 2026 / Học kỳ 2")).toBe("252");
    expect(parseSemesterFromTitle("Năm học 2024 - 2025 / Học kỳ 3")).toBe("243");
    expect(parseSemesterFromTitle("Không rõ")).toBeNull();
  });
});

describe("calculateExactGpa", () => {
  it("reproduces exact 4-decimal, 2-decimal, and 1-decimal GPA and credits matching MyBK rules", () => {
    const result = calculateExactGpa(SYNTHETIC_TRANSCRIPT, { sotctl: "108/128" });

    expect(result.gradedCredits).toBe(100);
    expect(result.exemptCredits).toBe(8);
    expect(result.earnedCredits).toBe(108);
    expect(result.requiredCredits).toBe(128);
    expect(result.remainingCredits).toBe(20);
    expect(result.gpa10Exact).toBeCloseTo(8.353, 4);
    expect(result.gpa10Round2).toBe(8.35);
    expect(result.gpa4Exact).toBeCloseTo(3.475, 4);
    expect(result.gpa4Round2).toBe(3.48);
    expect(result.gpa4Round1).toBe(3.5);
    expect(result.totalGradePoints4).toBeCloseTo(347.5, 4);
    // CS103 improved from C (6.0) to B (7.6) is học cải thiện -> NOT counted in 5% học lại cap
    expect(result.retakeCredits).toBe(0);
    expect(result.improvementCredits).toBe(20);
    expect(result.failedElectiveCredits).toBe(0);
    expect(result.retakeRatio).toBe(0);
    expect(result.exceedsRetakeLimit).toBe(false);
    expect(result.dedupedCourses).toHaveLength(5);
    expect(result.dedupedCourses.find((c) => c.maMonHoc === "CS103").diemSo).toBe(7.6);
    expect(result.dedupedCourses.find((c) => c.maMonHoc === "CS103").isImprovement).toBe(true);
    expect(result.dedupedCourses.find((c) => c.maMonHoc === "CS103").isRetake).toBe(false);
  });

  it("distinguishes học cải thiện vs học lại across all 4 official HCMUT regulation cases", () => {
    const courses = [
      // 1. Passed course improved (C -> A): học cải thiện, NOT counted in 5%
      { maHocKy: "20231", maMonHoc: "M_IMP", tenMonHoc: "Cải thiện", soTinChi: 3, diemSo: 6.0, diemChu: "C", diemDat: "1" },
      { maHocKy: "20232", maMonHoc: "M_IMP", tenMonHoc: "Cải thiện", soTinChi: 3, diemSo: 8.8, diemChu: "A", diemDat: "1" },
      // 2. Failed mandatory course retaken (F -> B): học lại, counted in 5%
      { maHocKy: "20231", maMonHoc: "M_MAND_F", tenMonHoc: "Bắt buộc rớt", soTinChi: 4, diemSo: 2.5, diemChu: "F", diemDat: "0" },
      { maHocKy: "20241", maMonHoc: "M_MAND_F", tenMonHoc: "Bắt buộc rớt", soTinChi: 4, diemSo: 7.4, diemChu: "B", diemDat: "1" },
      // 3. Failed elective course retaken SAME code (F -> B+): học lại, counted in 5%
      { maHocKy: "20232", maMonHoc: "M_ELEC_RE", tenMonHoc: "Tự chọn học lại cùng mã", soTinChi: 3, diemSo: 3.0, diemChu: "F", diemDat: "0" },
      { maHocKy: "20242", maMonHoc: "M_ELEC_RE", tenMonHoc: "Tự chọn học lại cùng mã", soTinChi: 3, diemSo: 8.1, diemChu: "B+", diemDat: "1" },
      // 4. Failed elective course NOT retaken (replaced by another elective): NOT counted in 5%
      { maHocKy: "20232", maMonHoc: "M_ELEC_DROP", tenMonHoc: "Tự chọn rớt bỏ", soTinChi: 3, diemSo: 2.0, diemChu: "F", diemDat: "0" },
    ];
    const ctdtBlocks = [
      {
        id: "req",
        isRequired: true,
        courses: [{ maMonHoc: "M_MAND_F" }, { maMonHoc: "M_IMP" }],
      },
      {
        id: "elec",
        isRequired: false,
        courses: [{ maMonHoc: "M_ELEC_RE" }, { maMonHoc: "M_ELEC_DROP" }],
      },
    ];

    const res = calculateExactGpa(courses, { requiredCredits: 100 }, { ctdtBlocks });
    expect(res.improvementCredits).toBe(3);
    expect(res.retakeCredits).toBe(7); // 4 (M_MAND_F) + 3 (M_ELEC_RE)
    expect(res.failedElectiveCredits).toBe(3); // M_ELEC_DROP
    expect(res.retakeRatio).toBeCloseTo(7 / 100, 4);
    expect(res.exceedsRetakeLimit).toBe(true);
  });

  it("applies legacy highest-attempt rule before HK 20263 and TB 436 latest-attempt rule from HK 20263", () => {
    const courses = [
      // Pre-20263: later attempt lower -> keeps highest (7.6 B)
      { maHocKy: "20241", maMonHoc: "M_PRE_DROP", tenMonHoc: "Trước 20263 tụt", soTinChi: 3, diemSo: 7.6, diemChu: "B", diemDat: "1" },
      { maHocKy: "20251", maMonHoc: "M_PRE_DROP", tenMonHoc: "Trước 20263 tụt", soTinChi: 3, diemSo: 6.0, diemChu: "C", diemDat: "1" },
      // >= 20263: later attempt lower -> takes LATEST (6.0 C)
      { maHocKy: "20241", maMonHoc: "M_NEW_DROP", tenMonHoc: "Từ 20263 tụt", soTinChi: 3, diemSo: 7.6, diemChu: "B", diemDat: "1" },
      { maHocKy: "20263", maMonHoc: "M_NEW_DROP", tenMonHoc: "Từ 20263 tụt", soTinChi: 3, diemSo: 6.0, diemChu: "C", diemDat: "1" },
      // >= 20263: later attempt higher -> takes LATEST (8.8 A)
      { maHocKy: "20241", maMonHoc: "M_NEW_UP", tenMonHoc: "Từ 20263 tăng", soTinChi: 3, diemSo: 6.0, diemChu: "C", diemDat: "1" },
      { maHocKy: "20263", maMonHoc: "M_NEW_UP", tenMonHoc: "Từ 20263 tăng", soTinChi: 3, diemSo: 8.8, diemChu: "A", diemDat: "1" },
    ];

    const res = calculateExactGpa(courses, { requiredCredits: 100 });
    const preDrop = res.dedupedCourses.find((c) => c.maMonHoc === "M_PRE_DROP");
    const newDrop = res.dedupedCourses.find((c) => c.maMonHoc === "M_NEW_DROP");
    const newUp = res.dedupedCourses.find((c) => c.maMonHoc === "M_NEW_UP");

    expect(preDrop.diemSo).toBe(7.6);
    expect(preDrop.diemChu).toBe("B");
    expect(preDrop.policyApplied).toBe("highest_attempt_legacy");

    expect(newDrop.diemSo).toBe(6.0);
    expect(newDrop.diemChu).toBe("C");
    expect(newDrop.policyApplied).toBe("latest_attempt_436");
    expect(newDrop.isImprovement).toBe(true);

    expect(newUp.diemSo).toBe(8.8);
    expect(newUp.diemChu).toBe("A");
    expect(newUp.policyApplied).toBe("latest_attempt_436");
    expect(newUp.isImprovement).toBe(true);

    expect(res.retakeCredits).toBe(0);
    expect(res.improvementCredits).toBe(9);
  });

  it("merges legacy early grades without double-counting synced courses or producing NaN", () => {
    const rawEarly = [
      {
        subject: { code: "CS101", nameEn: "Intro", nameVi: "Lập trình cơ bản", numOfCredits: 25 },
        studentSubjectGradeDetails: [
          { percentage: 100, grade: "9.5", gradeColumnDictionary: { code: "tkethp", nameEn: "Final", nameVi: "Tổng kết" } },
        ],
      },
      {
        subject: { code: "CS201", nameEn: "AI", nameVi: "Trí tuệ nhân tạo", numOfCredits: 3 },
        studentSubjectGradeDetails: [
          { percentage: 50, grade: "8.0", gradeColumnDictionary: { code: "thi", nameEn: "Exam", nameVi: "Thi" } },
          { percentage: 100, grade: "9.0", gradeColumnDictionary: { code: "tkethp", nameEn: "Total", nameVi: "Tổng kết" } },
        ],
      },
      {
        subject: { code: "CS202", nameEn: "Security", nameVi: "Bảo mật", numOfCredits: 3 },
        studentSubjectGradeDetails: [
          { percentage: 100, grade: "--", gradeColumnDictionary: { code: "tkethp", nameEn: "Total", nameVi: "Tổng kết" } },
        ],
      },
      {
        subject: { code: "CS203", nameEn: "Pending", nameVi: "Chưa có điểm", numOfCredits: 3 },
        studentSubjectGradeDetails: [],
      },
    ];

    const normalized = normalizeEarlyGrades(rawEarly, "231");
    expect(normalized).toHaveLength(4);
    expect(normalized[1].totalGrade).toBe(9.0);
    expect(normalized[2].totalGrade).toBeNull();
    expect(normalized[3].totalGrade).toBeNull();

    // Only CS201 (3 TC, 9.0 -> A = 4.0) is new & graded; same-semester CS101 already exists in transcript
    const merged = calculateExactGpa(SYNTHETIC_TRANSCRIPT, { sotctl: "108/128" }, { earlyGrades: normalized });
    expect(merged.mergedEarlyCount).toBe(1);
    expect(merged.gradedCredits).toBe(103);
    expect(merged.totalGradePoints4).toBeCloseTo(347.5 + 12.0, 4);
    expect(Number.isNaN(merged.gpa4Exact)).toBe(false);
    expect(merged.gpa4Exact).toBeCloseTo(359.5 / 103, 4);
  });

  it("handles empty transcript and empty earlyGrades safely without NaN", () => {
    const empty = calculateExactGpa([], { sotctl: "0/128" }, { earlyGrades: [] });
    expect(empty.gpa4Exact).toBe(0);
    expect(empty.gpa10Exact).toBe(0);
    expect(empty.gradedCredits).toBe(0);
    expect(empty.passedGradedCredits).toBe(0);
    expect(empty.failedCredits).toBe(0);
    expect(empty.remainingCredits).toBe(128);
    expect(empty.exceedsRetakeLimit).toBe(false);
  });

  it("excludes failed F course credits from earnedCredits while keeping them in gradedCredits denominator", () => {
    const courses = [
      { maHocKy: "20251", maMonHoc: "MT1003", tenMonHoc: "Giải tích 1", soTinChi: 4, diemSo: 3.2, diemChu: "F", diemDat: "0" },
      { maHocKy: "20251", maMonHoc: "PH1003", tenMonHoc: "Vật lý 1", soTinChi: 4, diemSo: 7.4, diemChu: "B", diemDat: "1" },
      { maHocKy: "20251", maMonHoc: "ME1001", tenMonHoc: "Nhập môn", soTinChi: 3, diemSo: 8.6, diemChu: "A", diemDat: "1" },
      { maHocKy: "BL", maMonHoc: "LA1003", tenMonHoc: "Anh văn 1", soTinChi: 2, diemSo: 12, diemChu: "MT", diemDat: "1" },
    ];
    const res = calculateExactGpa(courses, { sotctl: "9/132" });
    expect(res.gradedCredits).toBe(11);
    expect(res.passedGradedCredits).toBe(7);
    expect(res.failedCredits).toBe(4);
    expect(res.exemptCredits).toBe(2);
    expect(res.earnedCredits).toBe(9);
    expect(res.remainingCredits).toBe(123);
    // GPA still divides by all 11 graded credits: (0 + 12 + 12) / 11
    expect(res.gpa4Exact).toBeCloseTo(24 / 11, 4);
    expect(res.excludedSurplusElectiveCourses).toEqual([]);
    expect(res.excludedSurplusElectiveCredits).toBe(0);
  });

  it("caps overflowing elective blocks by selecting highest GPA4 subset meeting requiredCredits", () => {
    const courses = [
      // Base required course: 4 TC, B (3.0) -> 12.0 points
      { maHocKy: "20241", maMonHoc: "REQ1", tenMonHoc: "Bắt buộc 1", soTinChi: 4, diemSo: 7.5, diemChu: "B", diemDat: "1" },
      // Elective block requires 6 TC, student passed 9 TC (3 courses x 3 TC)
      { maHocKy: "20241", maMonHoc: "EL1", tenMonHoc: "Tự chọn 1", soTinChi: 3, diemSo: 9.0, diemChu: "A", diemDat: "1" },
      { maHocKy: "20242", maMonHoc: "EL2", tenMonHoc: "Tự chọn 2", soTinChi: 3, diemSo: 8.2, diemChu: "B+", diemDat: "1" },
      { maHocKy: "20251", maMonHoc: "EL3", tenMonHoc: "Tự chọn 3", soTinChi: 3, diemSo: 6.0, diemChu: "C", diemDat: "1" },
    ];
    const ctdtBlocks = [
      { id: "req", isRequired: true, requiredCredits: 4, courses: [{ maMonHoc: "REQ1" }] },
      {
        id: "elec",
        isRequired: false,
        requiredCredits: 6,
        courses: [{ maMonHoc: "EL1" }, { maMonHoc: "EL2" }, { maMonHoc: "EL3" }],
      },
    ];

    const res = calculateExactGpa(courses, { requiredCredits: 10 }, { ctdtBlocks });
    // Picked EL1 (A=4.0) + EL2 (B+=3.5), excluded EL3 (C=2.0)
    expect(res.gradedCredits).toBe(10);
    expect(res.passedGradedCredits).toBe(10);
    expect(res.totalGradePoints4).toBeCloseTo(12 + 12 + 10.5, 4);
    expect(res.gpa4Exact).toBeCloseTo(34.5 / 10, 4);
    expect(res.totalWeighted10).toBeCloseTo(4 * 7.5 + 3 * 9.0 + 3 * 8.2, 4);
    expect(res.excludedSurplusElectiveCredits).toBe(3);
    expect(res.excludedSurplusElectiveCourses.map((c) => c.maMonHoc)).toEqual(["EL3"]);
  });

  it("does not treat a course also in a required block as an exclusive elective", () => {
    const courses = [
      { maHocKy: "20241", maMonHoc: "SHARED", tenMonHoc: "Vừa bắt buộc vừa tự chọn", soTinChi: 3, diemSo: 6.0, diemChu: "C", diemDat: "1" },
      { maHocKy: "20241", maMonHoc: "EL1", tenMonHoc: "Tự chọn 1", soTinChi: 3, diemSo: 9.0, diemChu: "A", diemDat: "1" },
      { maHocKy: "20242", maMonHoc: "EL2", tenMonHoc: "Tự chọn 2", soTinChi: 3, diemSo: 6.8, diemChu: "C+", diemDat: "1" },
    ];
    const ctdtBlocks = [
      { id: "req", isRequired: true, requiredCredits: 3, courses: [{ maMonHoc: "SHARED" }] },
      {
        id: "elec",
        isRequired: false,
        requiredCredits: 3,
        courses: [{ maMonHoc: "SHARED" }, { maMonHoc: "EL1" }, { maMonHoc: "EL2" }],
      },
    ];

    const res = calculateExactGpa(courses, { requiredCredits: 6 }, { ctdtBlocks });
    // Exclusive electives are EL1 (3 TC, A) and EL2 (3 TC, C+); SHARED is required so kept in base.
    // {EL1} gives (6 + 12) / 6 = 3.0; {EL1, EL2} gives (6 + 12 + 7.5) / 9 = 2.8333 -> EL2 excluded.
    expect(res.excludedSurplusElectiveCredits).toBe(3);
    expect(res.excludedSurplusElectiveCourses.map((c) => c.maMonHoc)).toEqual(["EL2"]);
    expect(res.gradedCredits).toBe(6);
    expect(res.gpa4Exact).toBeCloseTo((3 * 2.0 + 3 * 4.0) / 6, 4);
  });

  it("keeps extra elective courses when they raise or tie cumulative GPA4 with higher subPoints10", () => {
    const courses = [
      // Base: 3 TC @ C (2.0) = 6.0; EL1 (3 TC, A=4.0) -> (6 + 12) / 6 = 3.0
      // EL2 (3 TC, B=3.0) ties GPA4 at (6 + 12 + 9) / 9 = 3.0 with higher subPoints10 (49.5 > 27.0)
      { maHocKy: "20241", maMonHoc: "REQ1", tenMonHoc: "Bắt buộc", soTinChi: 3, diemSo: 6.0, diemChu: "C", diemDat: "1" },
      { maHocKy: "20241", maMonHoc: "EL1", tenMonHoc: "Tự chọn 1", soTinChi: 3, diemSo: 9.0, diemChu: "A", diemDat: "1" },
      { maHocKy: "20242", maMonHoc: "EL2", tenMonHoc: "Tự chọn 2", soTinChi: 3, diemSo: 7.5, diemChu: "B", diemDat: "1" },
    ];
    const ctdtBlocks = [
      { id: "req", isRequired: true, requiredCredits: 3, courses: [{ maMonHoc: "REQ1" }] },
      {
        id: "elec",
        isRequired: false,
        requiredCredits: 3,
        courses: [{ maMonHoc: "EL1" }, { maMonHoc: "EL2" }],
      },
    ];

    const res = calculateExactGpa(courses, { requiredCredits: 6 }, { ctdtBlocks });
    expect(res.excludedSurplusElectiveCredits).toBe(0);
    expect(res.excludedSurplusElectiveCourses).toEqual([]);
    expect(res.gradedCredits).toBe(9);
    expect(res.gpa4Exact).toBeCloseTo(3.0, 4);
  });

  it("handles multiple overflowing elective blocks sequentially against running base", () => {
    const courses = [
      { maHocKy: "20241", maMonHoc: "REQ1", tenMonHoc: "Bắt buộc", soTinChi: 3, diemSo: 7.5, diemChu: "B", diemDat: "1" },
      // Block 1 requires 3 TC: B1_A (A=4.0) picked, B1_C (C=2.0) excluded -> base becomes 6 TC, 21 pts (3.5)
      { maHocKy: "20241", maMonHoc: "B1_A", tenMonHoc: "TC1-A", soTinChi: 3, diemSo: 9.0, diemChu: "A", diemDat: "1" },
      { maHocKy: "20241", maMonHoc: "B1_C", tenMonHoc: "TC1-C", soTinChi: 3, diemSo: 6.0, diemChu: "C", diemDat: "1" },
      // Block 2 requires 3 TC: B2_A (A=4.0) picked, B2_B (B=3.0 < running base 3.5) excluded
      { maHocKy: "20242", maMonHoc: "B2_A", tenMonHoc: "TC2-A", soTinChi: 3, diemSo: 9.2, diemChu: "A", diemDat: "1" },
      { maHocKy: "20242", maMonHoc: "B2_B", tenMonHoc: "TC2-B", soTinChi: 3, diemSo: 7.5, diemChu: "B", diemDat: "1" },
    ];
    const ctdtBlocks = [
      { id: "req", isRequired: true, requiredCredits: 3, courses: [{ maMonHoc: "REQ1" }] },
      { id: "e1", isRequired: false, requiredCredits: 3, courses: [{ maMonHoc: "B1_A" }, { maMonHoc: "B1_C" }] },
      { id: "e2", isRequired: false, requiredCredits: 3, courses: [{ maMonHoc: "B2_A" }, { maMonHoc: "B2_B" }] },
    ];

    const res = calculateExactGpa(courses, { requiredCredits: 9 }, { ctdtBlocks });
    expect(res.excludedSurplusElectiveCredits).toBe(6);
    expect(res.excludedSurplusElectiveCourses.map((c) => c.maMonHoc)).toEqual(["B1_C", "B2_B"]);
    expect(res.gradedCredits).toBe(9);
    expect(res.gpa4Exact).toBeCloseTo((9 + 12 + 12) / 9, 4);
  });

  it("marks graduation courses requiresMinC and fails D/D+ while passing C", () => {
    const courses = [
      { maHocKy: "20251", maMonHoc: "CS101", tenMonHoc: "Cơ sở", soTinChi: 4, diemSo: 4.5, diemChu: "D", diemDat: "1" },
      { maHocKy: "20252", maMonHoc: "CO4337", tenMonHoc: "Đồ án tốt nghiệp", soTinChi: 4, diemSo: 5.2, diemChu: "D+", diemDat: "1" },
      { maHocKy: "20252", maMonHoc: "CO4338", tenMonHoc: "Khóa luận tốt nghiệp", soTinChi: 6, diemSo: 5.5, diemChu: "C", diemDat: "1" },
    ];
    const ctdtBlocks = [
      {
        id: "grad",
        name: "Tốt nghiệp",
        isRequired: true,
        courses: [{ maMonHoc: "CO4337" }],
      },
    ];

    const res = calculateExactGpa(courses, { requiredCredits: 14 }, { ctdtBlocks });
    const base = res.dedupedCourses.find((c) => c.maMonHoc === "CS101");
    const gradDPlus = res.dedupedCourses.find((c) => c.maMonHoc === "CO4337");
    const gradC = res.dedupedCourses.find((c) => c.maMonHoc === "CO4338");

    expect(base.requiresMinC).toBe(false);
    expect(gradDPlus.requiresMinC).toBe(true);
    expect(gradC.requiresMinC).toBe(true);

    // CS101 (4 TC, D) passes; CO4337 (4 TC, D+) fails; CO4338 (6 TC, C) passes
    expect(res.gradedCredits).toBe(14);
    expect(res.passedGradedCredits).toBe(10);
    expect(res.failedCredits).toBe(4);
    expect(res.earnedCredits).toBe(10);
    expect(res.remainingCredits).toBe(4);
    expect(res.gpa4Exact).toBeCloseTo((4 * 1.0 + 4 * 1.5 + 6 * 2.0) / 14, 4);
  });

  it("uses greedy fallback when an overflowing elective block has more than 20 courses", () => {
    const courses = [
      { maHocKy: "20241", maMonHoc: "REQ1", tenMonHoc: "Bắt buộc", soTinChi: 4, diemSo: 7.0, diemChu: "B", diemDat: "1" },
    ];
    const blockCourses = [];
    for (let i = 1; i <= 22; i++) {
      const code = `EL${String(i).padStart(2, "0")}`;
      const isTop = i <= 2;
      const isMid = i === 3;
      courses.push({
        maHocKy: "20242",
        maMonHoc: code,
        tenMonHoc: `Tự chọn ${i}`,
        soTinChi: 3,
        diemSo: isTop ? 9.0 : isMid ? 8.2 : 6.0,
        diemChu: isTop ? "A" : isMid ? "B+" : "C",
        diemDat: "1",
      });
      blockCourses.push({ maMonHoc: code });
    }
    const ctdtBlocks = [
      { id: "req", isRequired: true, requiredCredits: 4, courses: [{ maMonHoc: "REQ1" }] },
      { id: "elec", isRequired: false, requiredCredits: 6, courses: blockCourses },
    ];

    const res = calculateExactGpa(courses, { requiredCredits: 10 }, { ctdtBlocks });
    // Greedy picks EL01 (A) + EL02 (A) = 6 TC, excludes the other 20 courses (60 TC)
    expect(res.gradedCredits).toBe(10);
    expect(res.excludedSurplusElectiveCredits).toBe(60);
    expect(res.excludedSurplusElectiveCourses).toHaveLength(20);
    expect(res.gpa4Exact).toBeCloseTo((4 * 3.0 + 3 * 4.0 + 3 * 4.0) / 10, 4);
  });

  it("spills surplus specialized elective credits into free elective deficit when deficit is larger", () => {
    const courses = [
      { maHocKy: "20241", maMonHoc: "REQ1", tenMonHoc: "Bắt buộc", soTinChi: 4, diemSo: 7.5, diemChu: "B", diemDat: "1" },
      { maHocKy: "20241", maMonHoc: "EL1", tenMonHoc: "TC Chuyên ngành 1", soTinChi: 3, diemSo: 9.0, diemChu: "A", diemDat: "1" },
      { maHocKy: "20242", maMonHoc: "EL2", tenMonHoc: "TC Chuyên ngành 2", soTinChi: 3, diemSo: 8.2, diemChu: "B+", diemDat: "1" },
      { maHocKy: "20251", maMonHoc: "EL3", tenMonHoc: "TC Chuyên ngành 3", soTinChi: 3, diemSo: 6.0, diemChu: "C", diemDat: "1" },
    ];
    const ctdtBlocks = [
      { id: "req", name: "Cơ sở ngành", isRequired: true, requiredCredits: 4, courses: [{ maMonHoc: "REQ1" }] },
      {
        id: "spec",
        name: "Tự chọn chuyên ngành",
        isRequired: false,
        requiredCredits: 6,
        courses: [{ maMonHoc: "EL1" }, { maMonHoc: "EL2" }, { maMonHoc: "EL3" }],
      },
      {
        id: "free",
        name: "Tự chọn tự do",
        isRequired: false,
        requiredCredits: 9,
        earnedCredits: 3,
        courses: [],
      },
    ];

    const res = calculateExactGpa(courses, { requiredCredits: 19 }, { ctdtBlocks });
    expect(res.spilledToFreeElectiveCredits).toBe(3);
    expect(res.spilledToFreeElectiveCourses.map((c) => c.maMonHoc)).toEqual(["EL3"]);
    expect(res.excludedSurplusElectiveCredits).toBe(0);
    expect(res.excludedSurplusElectiveCourses).toEqual([]);
    expect(res.gradedCredits).toBe(13);
    expect(res.earnedCredits).toBe(13);
    expect(res.gpa4Exact).toBeCloseTo((4 * 3.0 + 3 * 4.0 + 3 * 3.5 + 3 * 2.0) / 13, 4);
  });

  it("partially spills surplus specialized electives to meet free elective deficit and excludes remainder", () => {
    const courses = [
      { maHocKy: "20241", maMonHoc: "REQ1", tenMonHoc: "Bắt buộc", soTinChi: 3, diemSo: 9.0, diemChu: "A", diemDat: "1" },
      { maHocKy: "20241", maMonHoc: "FREE1", tenMonHoc: "Tự do 1", soTinChi: 3, diemSo: 8.0, diemChu: "B+", diemDat: "1" },
      { maHocKy: "20241", maMonHoc: "EL1", tenMonHoc: "TC CN 1", soTinChi: 3, diemSo: 9.2, diemChu: "A", diemDat: "1" },
      { maHocKy: "20242", maMonHoc: "EL2", tenMonHoc: "TC CN 2", soTinChi: 3, diemSo: 8.2, diemChu: "B+", diemDat: "1" },
      { maHocKy: "20251", maMonHoc: "EL3", tenMonHoc: "TC CN 3", soTinChi: 3, diemSo: 7.5, diemChu: "B", diemDat: "1" },
      { maHocKy: "20252", maMonHoc: "EL4", tenMonHoc: "TC CN 4", soTinChi: 3, diemSo: 6.0, diemChu: "C", diemDat: "1" },
    ];
    const ctdtBlocks = [
      { id: "req", name: "Cơ sở ngành", isRequired: true, requiredCredits: 3, courses: [{ maMonHoc: "REQ1" }] },
      {
        id: "spec",
        name: "Tự chọn chuyên ngành",
        isRequired: false,
        requiredCredits: 6,
        courses: [{ maMonHoc: "EL1" }, { maMonHoc: "EL2" }, { maMonHoc: "EL3" }, { maMonHoc: "EL4" }],
      },
      {
        id: "free",
        name: "Tự chọn tự do",
        isRequired: false,
        requiredCredits: 6,
        earnedCredits: 3,
        courses: [{ maMonHoc: "FREE1" }],
      },
    ];

    const res = calculateExactGpa(courses, { requiredCredits: 15 }, { ctdtBlocks });
    expect(res.spilledToFreeElectiveCredits).toBe(3);
    expect(res.spilledToFreeElectiveCourses.map((c) => c.maMonHoc)).toEqual(["EL3"]);
    expect(res.excludedSurplusElectiveCredits).toBe(3);
    expect(res.excludedSurplusElectiveCourses.map((c) => c.maMonHoc)).toEqual(["EL4"]);
    expect(res.gradedCredits).toBe(15);
    expect(res.gpa4Exact).toBeCloseTo((3 * 4.0 + 3 * 3.5 + 3 * 4.0 + 3 * 3.5 + 3 * 3.0) / 15, 4);
  });

  it("enforces minimal cover when spilling over so extra high-grade surplus courses are never pulled beyond free deficit", () => {
    const courses = [
      { maHocKy: "20241", maMonHoc: "REQ1", tenMonHoc: "Bắt buộc", soTinChi: 3, diemSo: 9.0, diemChu: "A", diemDat: "1" },
      // Block 1 (req 3 TC): B1_A picked, leaving B1_S1 (B+=3.5) and B1_S2 (B+=3.5) as surplus
      { maHocKy: "20241", maMonHoc: "B1_A", tenMonHoc: "CN1 A", soTinChi: 3, diemSo: 9.1, diemChu: "A", diemDat: "1" },
      { maHocKy: "20242", maMonHoc: "B1_S1", tenMonHoc: "CN1 B+ cao", soTinChi: 3, diemSo: 8.4, diemChu: "B+", diemDat: "1" },
      { maHocKy: "20242", maMonHoc: "B1_S2", tenMonHoc: "CN1 B+ thấp", soTinChi: 3, diemSo: 8.1, diemChu: "B+", diemDat: "1" },
      // Block 2 (req 6 TC): picks 2 C courses, pulling running base GPA down to exact 3.0
      { maHocKy: "20251", maMonHoc: "B2_C1", tenMonHoc: "CN2 C1", soTinChi: 3, diemSo: 6.0, diemChu: "C", diemDat: "1" },
      { maHocKy: "20251", maMonHoc: "B2_C2", tenMonHoc: "CN2 C2", soTinChi: 3, diemSo: 6.2, diemChu: "C", diemDat: "1" },
      { maHocKy: "20252", maMonHoc: "B2_D1", tenMonHoc: "CN2 D1", soTinChi: 3, diemSo: 4.5, diemChu: "D", diemDat: "1" },
    ];
    const ctdtBlocks = [
      { id: "req", name: "Cơ sở ngành", isRequired: true, requiredCredits: 3, courses: [{ maMonHoc: "REQ1" }] },
      {
        id: "spec1",
        name: "Tự chọn chuyên ngành 1",
        isRequired: false,
        requiredCredits: 3,
        courses: [{ maMonHoc: "B1_A" }, { maMonHoc: "B1_S1" }, { maMonHoc: "B1_S2" }],
      },
      {
        id: "spec2",
        name: "Tự chọn chuyên ngành 2",
        isRequired: false,
        requiredCredits: 6,
        courses: [{ maMonHoc: "B2_C1" }, { maMonHoc: "B2_C2" }, { maMonHoc: "B2_D1" }],
      },
      {
        id: "free",
        name: "Tự chọn tự do",
        isRequired: false,
        requiredCredits: 3,
        earnedCredits: 0,
        courses: [],
      },
    ];

    // Running base before Step 2 = (3*4 + 3*4 + 6*2) / 12 = 3.0; both B1_S1 and B1_S2 (3.5) > 3.0.
    // Minimal cover for 3 TC spills ONLY B1_S1 (3 TC) and excludes B1_S2 (3 TC) + B2_D1 (3 TC).
    const res = calculateExactGpa(courses, { requiredCredits: 15 }, { ctdtBlocks });
    expect(res.spilledToFreeElectiveCredits).toBe(3);
    expect(res.spilledToFreeElectiveCourses.map((c) => c.maMonHoc)).toEqual(["B1_S1"]);
    expect(res.excludedSurplusElectiveCredits).toBe(6);
    expect(res.excludedSurplusElectiveCourses.map((c) => c.maMonHoc)).toEqual(["B1_S2", "B2_D1"]);
    expect(res.gradedCredits).toBe(15);
    expect(res.gpa4Exact).toBeCloseTo((36 + 3 * 3.5) / 15, 4);
  });

  it("does not spill over surplus from general education elective blocks into free elective", () => {
    const courses = [
      { maHocKy: "20241", maMonHoc: "REQ1", tenMonHoc: "Bắt buộc", soTinChi: 3, diemSo: 9.0, diemChu: "A", diemDat: "1" },
      { maHocKy: "20241", maMonHoc: "GE1", tenMonHoc: "Đại cương TC 1", soTinChi: 3, diemSo: 9.0, diemChu: "A", diemDat: "1" },
      { maHocKy: "20242", maMonHoc: "GE2", tenMonHoc: "Đại cương TC 2", soTinChi: 3, diemSo: 6.0, diemChu: "C", diemDat: "1" },
    ];
    const ctdtBlocks = [
      { id: "req", name: "Cơ sở ngành", isRequired: true, requiredCredits: 3, courses: [{ maMonHoc: "REQ1" }] },
      {
        id: "gen_elec",
        name: "Tự chọn Đại cương",
        isRequired: false,
        requiredCredits: 3,
        courses: [{ maMonHoc: "GE1" }, { maMonHoc: "GE2" }],
      },
      {
        id: "free",
        name: "Tự chọn tự do",
        isRequired: false,
        requiredCredits: 6,
        earnedCredits: 0,
        courses: [],
      },
    ];

    const res = calculateExactGpa(courses, { requiredCredits: 12 }, { ctdtBlocks });
    expect(res.spilledToFreeElectiveCredits).toBe(0);
    expect(res.spilledToFreeElectiveCourses).toEqual([]);
    expect(res.excludedSurplusElectiveCredits).toBe(3);
    expect(res.excludedSurplusElectiveCourses.map((c) => c.maMonHoc)).toEqual(["GE2"]);
  });

  it("preserves Khoản 15.1 exclusion when there is no free elective block or free elective is already satisfied", () => {
    const courses = [
      { maHocKy: "20241", maMonHoc: "REQ1", tenMonHoc: "Bắt buộc", soTinChi: 4, diemSo: 7.5, diemChu: "B", diemDat: "1" },
      { maHocKy: "20241", maMonHoc: "EL1", tenMonHoc: "Tự chọn 1", soTinChi: 3, diemSo: 9.0, diemChu: "A", diemDat: "1" },
      { maHocKy: "20242", maMonHoc: "EL2", tenMonHoc: "Tự chọn 2", soTinChi: 3, diemSo: 8.2, diemChu: "B+", diemDat: "1" },
      { maHocKy: "20251", maMonHoc: "EL3", tenMonHoc: "Tự chọn 3", soTinChi: 3, diemSo: 6.0, diemChu: "C", diemDat: "1" },
    ];
    const baseBlocks = [
      { id: "req", name: "Cơ sở ngành", isRequired: true, requiredCredits: 4, courses: [{ maMonHoc: "REQ1" }] },
      {
        id: "spec",
        name: "Tự chọn chuyên ngành",
        isRequired: false,
        requiredCredits: 6,
        courses: [{ maMonHoc: "EL1" }, { maMonHoc: "EL2" }, { maMonHoc: "EL3" }],
      },
    ];

    const noFreeRes = calculateExactGpa(courses, { requiredCredits: 10 }, { ctdtBlocks: baseBlocks });
    expect(noFreeRes.spilledToFreeElectiveCredits).toBe(0);
    expect(noFreeRes.spilledToFreeElectiveCourses).toEqual([]);
    expect(noFreeRes.excludedSurplusElectiveCredits).toBe(3);
    expect(noFreeRes.excludedSurplusElectiveCourses.map((c) => c.maMonHoc)).toEqual(["EL3"]);

    const satisfiedFreeBlocks = [
      ...baseBlocks,
      {
        id: "free",
        name: "Tự chọn tự do",
        isRequired: false,
        requiredCredits: 6,
        earnedCredits: 6,
        courses: [],
      },
    ];
    const satisfiedRes = calculateExactGpa(courses, { requiredCredits: 16 }, { ctdtBlocks: satisfiedFreeBlocks });
    expect(satisfiedRes.spilledToFreeElectiveCredits).toBe(0);
    expect(satisfiedRes.spilledToFreeElectiveCourses).toEqual([]);
    expect(satisfiedRes.excludedSurplusElectiveCredits).toBe(3);
    expect(satisfiedRes.excludedSurplusElectiveCourses.map((c) => c.maMonHoc)).toEqual(["EL3"]);
  });
});

describe("calculateSemesterSummary", () => {
  it("handles empty or unmatched semester safely without NaN", () => {
    const res = calculateSemesterSummary(SYNTHETIC_TRANSCRIPT, "20261");
    expect(res).toEqual({
      semesterCode: "20261",
      courseCount: 0,
      gradedCredits: 0,
      passedCredits: 0,
      failedCredits: 0,
      exemptCredits: 0,
      gpa4Exact: 0,
      gpa4Round2: 0,
      gpa10Exact: 0,
      gpa10Round2: 0,
      standing: "Chưa có điểm",
      kkhtAcademic: {
        eligible: false,
        tier: null,
        reason: "Chưa có môn tính điểm",
        note: "Chỉ xét học lực, chưa gồm ĐRL & quỹ Khoa",
      },
    });
  });

  it("identifies KKHT-eligible semesters across Khá, Giỏi, and Xuất sắc tiers", () => {
    const makeCourses = (sem, scores) =>
      scores.map(([code, credits, score, letter]) => ({
        maHocKy: sem,
        maMonHoc: code,
        tenMonHoc: `Môn ${code}`,
        soTinChi: credits,
        diemSo: score,
        diemChu: letter,
        diemDat: "1",
      }));

    // Khá: 15 TC (6 TC B=3.0 + 9 TC C+=2.5) -> 40.5/15 = 2.70
    const kha = calculateSemesterSummary(
      makeCourses("20251", [
        ["C1", 3, 7.2, "B"],
        ["C2", 3, 7.4, "B"],
        ["C3", 3, 6.6, "C+"],
        ["C4", 3, 6.7, "C+"],
        ["C5", 3, 6.8, "C+"],
      ]),
      "20251"
    );
    expect(kha.gradedCredits).toBe(15);
    expect(kha.passedCredits).toBe(15);
    expect(kha.failedCredits).toBe(0);
    expect(kha.gpa4Exact).toBe(2.7);
    expect(kha.gpa4Round2).toBe(2.7);
    expect(kha.standing).toBe("Khá");
    expect(kha.kkhtAcademic.eligible).toBe(true);
    expect(kha.kkhtAcademic.tier).toBe("Khá");
    expect(kha.kkhtAcademic.reason).toBe("Đủ chuẩn học lực (Khá)");
    expect(kha.kkhtAcademic.note).toBe("Chỉ xét học lực, chưa gồm ĐRL & quỹ Khoa");

    // Giỏi: 14 TC (8 TC B+=3.5 + 6 TC B=3.0) -> 46/14 = 3.2857 -> 3.29
    const gioi = calculateSemesterSummary(
      makeCourses("20252", [
        ["G1", 4, 8.2, "B+"],
        ["G2", 4, 8.1, "B+"],
        ["G3", 3, 7.5, "B"],
        ["G4", 3, 7.2, "B"],
      ]),
      "20252"
    );
    expect(gioi.gradedCredits).toBe(14);
    expect(gioi.gpa4Exact).toBeCloseTo(46 / 14, 4);
    expect(gioi.gpa4Round2).toBe(3.29);
    expect(gioi.standing).toBe("Giỏi");
    expect(gioi.kkhtAcademic.eligible).toBe(true);
    expect(gioi.kkhtAcademic.tier).toBe("Giỏi");
    expect(gioi.kkhtAcademic.reason).toBe("Đủ chuẩn học lực (Giỏi)");

    // Xuất sắc: 15 TC (9 TC A=4.0 + 6 TC B+=3.5) -> 57/15 = 3.80
    const xs = calculateSemesterSummary(
      makeCourses("20251", [
        ["X1", 3, 9.0, "A"],
        ["X2", 3, 8.8, "A"],
        ["X3", 3, 8.6, "A"],
        ["X4", 3, 8.1, "B+"],
        ["X5", 3, 8.0, "B+"],
      ]),
      "20251"
    );
    expect(xs.gpa4Exact).toBe(3.8);
    expect(xs.gpa4Round2).toBe(3.8);
    expect(xs.standing).toBe("Xuất sắc");
    expect(xs.kkhtAcademic.eligible).toBe(true);
    expect(xs.kkhtAcademic.tier).toBe("Xuất sắc");
    expect(xs.kkhtAcademic.reason).toBe("Đủ chuẩn học lực (Xuất sắc)");
  });

  it("disqualifies KKHT when graded credits are below 14", () => {
    const courses = [
      { maHocKy: "20251", maMonHoc: "A1", tenMonHoc: "Môn 1", soTinChi: 4, diemSo: 9.0, diemChu: "A", diemDat: "1" },
      { maHocKy: "20251", maMonHoc: "A2", tenMonHoc: "Môn 2", soTinChi: 4, diemSo: 8.8, diemChu: "A", diemDat: "1" },
      { maHocKy: "20251", maMonHoc: "A3", tenMonHoc: "Môn 3", soTinChi: 4, diemSo: 9.1, diemChu: "A", diemDat: "1" },
      { maHocKy: "20251", maMonHoc: "EX1", tenMonHoc: "Miễn", soTinChi: 3, diemSo: 12, diemChu: "MT", diemDat: "1" },
    ];
    const res = calculateSemesterSummary(courses, "20251");
    expect(res.courseCount).toBe(4);
    expect(res.gradedCredits).toBe(12);
    expect(res.passedCredits).toBe(12);
    expect(res.failedCredits).toBe(0);
    expect(res.exemptCredits).toBe(3);
    expect(res.standing).toBe("Xuất sắc");
    expect(res.kkhtAcademic.eligible).toBe(false);
    expect(res.kkhtAcademic.tier).toBeNull();
    expect(res.kkhtAcademic.reason).toBe("Chưa đủ 14 TC tính điểm (12 TC)");
  });

  it("disqualifies KKHT on failed course, requiresMinC failure, or passed course with diemSo < 5.0", () => {
    const withFail = [
      { maHocKy: "20251", maMonHoc: "F1", tenMonHoc: "A1", soTinChi: 4, diemSo: 9.0, diemChu: "A", diemDat: "1" },
      { maHocKy: "20251", maMonHoc: "F2", tenMonHoc: "A2", soTinChi: 4, diemSo: 9.0, diemChu: "A", diemDat: "1" },
      { maHocKy: "20251", maMonHoc: "F3", tenMonHoc: "A3", soTinChi: 4, diemSo: 9.0, diemChu: "A", diemDat: "1" },
      { maHocKy: "20251", maMonHoc: "F4", tenMonHoc: "Rớt", soTinChi: 3, diemSo: 3.2, diemChu: "F", diemDat: "0" },
    ];
    const failRes = calculateSemesterSummary(withFail, "20251");
    expect(failRes.gradedCredits).toBe(15);
    expect(failRes.passedCredits).toBe(12);
    expect(failRes.failedCredits).toBe(3);
    expect(failRes.kkhtAcademic.eligible).toBe(false);
    expect(failRes.kkhtAcademic.reason).toBe("Có môn chưa đạt hoặc dưới 5.0");

    const withSub5 = [
      { maHocKy: "20251", maMonHoc: "S1", tenMonHoc: "A1", soTinChi: 4, diemSo: 9.0, diemChu: "A", diemDat: "1" },
      { maHocKy: "20251", maMonHoc: "S2", tenMonHoc: "A2", soTinChi: 4, diemSo: 9.0, diemChu: "A", diemDat: "1" },
      { maHocKy: "20251", maMonHoc: "S3", tenMonHoc: "A3", soTinChi: 4, diemSo: 9.0, diemChu: "A", diemDat: "1" },
      { maHocKy: "20251", maMonHoc: "S4", tenMonHoc: "D", soTinChi: 2, diemSo: 4.5, diemChu: "D", diemDat: "1" },
    ];
    const sub5Res = calculateSemesterSummary(withSub5, "20251");
    expect(sub5Res.passedCredits).toBe(14);
    expect(sub5Res.failedCredits).toBe(0);
    expect(sub5Res.kkhtAcademic.eligible).toBe(false);
    expect(sub5Res.kkhtAcademic.reason).toBe("Có môn chưa đạt hoặc dưới 5.0");

    const withMinCFail = [
      { maHocKy: "20252", maMonHoc: "M1", tenMonHoc: "A1", soTinChi: 4, diemSo: 9.0, diemChu: "A", diemDat: "1" },
      { maHocKy: "20252", maMonHoc: "M2", tenMonHoc: "A2", soTinChi: 4, diemSo: 9.0, diemChu: "A", diemDat: "1" },
      { maHocKy: "20252", maMonHoc: "M3", tenMonHoc: "A3", soTinChi: 4, diemSo: 9.0, diemChu: "A", diemDat: "1" },
      { maHocKy: "20252", maMonHoc: "CO4337", tenMonHoc: "ĐATN", soTinChi: 4, diemSo: 5.2, diemChu: "D+", diemDat: "1", requiresMinC: true },
    ];
    const minCRes = calculateSemesterSummary(withMinCFail, "20252");
    expect(minCRes.passedCredits).toBe(12);
    expect(minCRes.failedCredits).toBe(4);
    expect(minCRes.kkhtAcademic.eligible).toBe(false);
    expect(minCRes.kkhtAcademic.reason).toBe("Có môn chưa đạt hoặc dưới 5.0");
  });

  it("disqualifies KKHT when GPA is below 2.50 and covers Trung bình, Yếu, and Kém standings", () => {
    const avgCourses = [
      { maHocKy: "20251", maMonHoc: "C1", tenMonHoc: "C1", soTinChi: 14, diemSo: 5.8, diemChu: "C", diemDat: "1" },
    ];
    const avg = calculateSemesterSummary(avgCourses, "20251");
    expect(avg.standing).toBe("Trung bình");
    expect(avg.kkhtAcademic.eligible).toBe(false);
    expect(avg.kkhtAcademic.reason).toBe("GPA kỳ dưới 2.50");

    const weak = calculateSemesterSummary(
      [{ maHocKy: "20251", maMonHoc: "D1", tenMonHoc: "D1", soTinChi: 4, diemSo: 5.0, diemChu: "D+", diemDat: "1" }],
      "20251"
    );
    expect(weak.standing).toBe("Yếu");

    const poor = calculateSemesterSummary(
      [{ maHocKy: "20251", maMonHoc: "F1", tenMonHoc: "F1", soTinChi: 4, diemSo: 2.0, diemChu: "F", diemDat: "0" }],
      "20251"
    );
    expect(poor.standing).toBe("Kém");
  });

  it("disqualifies KKHT for summer semester (term 3)", () => {
    const summer = [
      { maHocKy: "20253", maMonHoc: "S1", tenMonHoc: "Hè 1", soTinChi: 15, diemSo: 9.2, diemChu: "A", diemDat: "1" },
    ];
    const res = calculateSemesterSummary(summer, "20253");
    expect(res.semesterCode).toBe("20253");
    expect(res.gradedCredits).toBe(15);
    expect(res.standing).toBe("Xuất sắc");
    expect(res.kkhtAcademic.eligible).toBe(false);
    expect(res.kkhtAcademic.tier).toBeNull();
    expect(res.kkhtAcademic.reason).toBe("Học kỳ hè không xét học bổng KKHT");
  });

  it("normalizes 3-digit semester code (261 -> 20261) and excludes non-GPA rows", () => {
    const courses = [
      { maHocKy: "20261", maMonHoc: "CS1", tenMonHoc: "AI", soTinChi: 3, diemSo: 8.8, diemChu: "A", diemDat: "1" },
      { maHocKy: "261", maMonHoc: "CS2", tenMonHoc: "ML", soTinChi: 4, diemSo: 8.0, diemChu: "B+", diemDat: "1" },
      { maHocKy: "20261", maMonHoc: "RT1", tenMonHoc: "Môn rút", soTinChi: 3, diemSo: 0, diemChu: "RT", diemDat: "0" },
      { maHocKy: "20261", maMonHoc: "PE1", tenMonHoc: "GDTC", soTinChi: 0, diemSo: 9.0, diemChu: "A", diemDat: "1" },
      { maHocKy: "20261", maMonHoc: "EARLY1", tenMonHoc: "Chưa điểm", soTinChi: 3, diemSo: null, diemChu: "--" },
      { maHocKy: "20261", maMonHoc: "EX1", tenMonHoc: "Anh văn", soTinChi: 2, diemSo: 12, diemChu: "MT", diemDat: "1" },
      { maHocKy: "20252", maMonHoc: "OTHER", tenMonHoc: "Kỳ khác", soTinChi: 4, diemSo: 5.0, diemChu: "D+", diemDat: "1" },
    ];
    const res = calculateSemesterSummary(courses, "261");
    expect(res.semesterCode).toBe("20261");
    expect(res.courseCount).toBe(6);
    expect(res.gradedCredits).toBe(7);
    expect(res.passedCredits).toBe(7);
    expect(res.failedCredits).toBe(0);
    expect(res.exemptCredits).toBe(2);
    expect(res.gpa4Exact).toBeCloseTo((3 * 4.0 + 4 * 3.5) / 7, 4);
    expect(res.gpa4Round2).toBe(3.71);
    expect(res.gpa10Exact).toBeCloseTo((3 * 8.8 + 4 * 8.0) / 7, 4);
    expect(res.gpa10Round2).toBe(8.34);
  });

  it("rounds gpa4Round2 to 0.01 for standing and KKHT tier thresholds", () => {
    // (59*4.0 + 40*3.0 + 1*3.5) / 100 = 359.5 / 100 = 3.595 -> rounds to 3.60 (Xuất sắc)
    const borderExc = calculateSemesterSummary(
      [
        { maHocKy: "20251", maMonHoc: "A1", tenMonHoc: "A", soTinChi: 59, diemSo: 9.0, diemChu: "A", diemDat: "1" },
        { maHocKy: "20251", maMonHoc: "B1", tenMonHoc: "B", soTinChi: 40, diemSo: 7.5, diemChu: "B", diemDat: "1" },
        { maHocKy: "20251", maMonHoc: "BP1", tenMonHoc: "B+", soTinChi: 1, diemSo: 8.1, diemChu: "B+", diemDat: "1" },
      ],
      "20251"
    );
    expect(borderExc.gpa4Exact).toBe(3.595);
    expect(borderExc.gpa4Round2).toBe(3.6);
    expect(borderExc.standing).toBe("Xuất sắc");
    expect(borderExc.kkhtAcademic.eligible).toBe(true);
    expect(borderExc.kkhtAcademic.tier).toBe("Xuất sắc");

    // (49*3.0 + 50*2.0 + 1*2.5) / 100 = 249.5 / 100 = 2.495 -> rounds to 2.50 (Khá)
    const borderKha = calculateSemesterSummary(
      [
        { maHocKy: "20251", maMonHoc: "B1", tenMonHoc: "B", soTinChi: 49, diemSo: 7.5, diemChu: "B", diemDat: "1" },
        { maHocKy: "20251", maMonHoc: "C1", tenMonHoc: "C", soTinChi: 50, diemSo: 6.0, diemChu: "C", diemDat: "1" },
        { maHocKy: "20251", maMonHoc: "CP1", tenMonHoc: "C+", soTinChi: 1, diemSo: 6.6, diemChu: "C+", diemDat: "1" },
      ],
      "20251"
    );
    expect(borderKha.gpa4Exact).toBe(2.495);
    expect(borderKha.gpa4Round2).toBe(2.5);
    expect(borderKha.standing).toBe("Khá");
    expect(borderKha.kkhtAcademic.eligible).toBe(true);
    expect(borderKha.kkhtAcademic.tier).toBe("Khá");
  });
});

describe("calculateBlockGpas and calculateMajorGpa", () => {
  const dedupedCourses = [
    { maMonHoc: "MT1003", tenMonHoc: "Giải tích 1", soTinChi: 4, diemSo: 8.0, diemChu: "B+", gpa4: 3.5 },
    { maMonHoc: "CO2003", tenMonHoc: "Cấu trúc dữ liệu", soTinChi: 4, diemSo: 9.0, diemChu: "A", gpa4: 4.0 },
    { maMonHoc: "CO2013", tenMonHoc: "Cơ sở dữ liệu", soTinChi: 4, diemSo: 7.5, diemChu: "B", gpa4: 3.0 },
    { maMonHoc: "CO3001", tenMonHoc: "Công nghệ phần mềm", soTinChi: 3, diemSo: 8.5, diemChu: "A", gpa4: 4.0 },
    { maMonHoc: "CO3005", tenMonHoc: "Nguyên lý NNLT", soTinChi: 4, diemSo: 6.0, diemChu: "C", gpa4: 2.0 },
    { maMonHoc: "IM1021", tenMonHoc: "Khởi nghiệp", soTinChi: 3, diemSo: 9.2, diemChu: "A", gpa4: 4.0 },
    { maMonHoc: "LA1003", tenMonHoc: "Anh văn 1", soTinChi: 2, diemSo: 12, diemChu: "MT" },
    { maMonHoc: "PE1017", tenMonHoc: "Cầu lông", soTinChi: 0, diemSo: 8.0, diemChu: "B+", gpa4: 3.5 },
    { maMonHoc: "EE1003", tenMonHoc: "Điểm đặc biệt", soTinChi: 3, diemSo: 13, diemChu: "A" },
  ];

  const ctdtBlocks = [
    {
      id: "gen",
      name: "Kiến thức giáo dục đại cương",
      groupType: "Bắt buộc",
      earnedCredits: 4,
      requiredCredits: 30,
      courses: [
        { maMonHoc: "mt1003" },
        { maMonHoc: "LA1003" },
        { maMonHoc: "PE1017" },
        { maMonHoc: "EE1003" },
      ],
    },
    {
      id: "core",
      name: "Cơ sở ngành",
      groupType: "Bắt buộc",
      earnedCredits: 8,
      requiredCredits: 16,
      courses: [
        { maMonHoc: "CO2003" },
        { maMonHoc: " co2003 " }, // duplicate within same block
        { maMonHoc: "CO2013" },
      ],
    },
    {
      id: "spec",
      name: "Chuyên ngành",
      groupType: "Tự chọn",
      earnedCredits: 7,
      requiredCredits: 15,
      courses: [
        { maMonHoc: "CO2013" }, // overlaps with core block
        { maMonHoc: "CO3001" },
        { maMonHoc: "CO3005" },
      ],
    },
    {
      id: "outside_major",
      name: "Kiến thức ngoài ngành",
      groupType: "Tự chọn",
      earnedCredits: 3,
      requiredCredits: 6,
      courses: [{ maMonHoc: "IM1021" }],
    },
    {
      id: "gen_core_mix",
      name: "Đại cương cơ sở ngành",
      earnedCredits: 0,
      requiredCredits: 4,
      courses: [{ maMonHoc: "MT1003" }],
    },
    {
      id: "major_plain",
      name: "Kiến thức ngành",
      earnedCredits: 0,
      requiredCredits: 9,
      courses: [{ maMonHoc: "UNTAKEN1" }],
    },
    {
      id: "grad",
      name: "Tốt nghiệp",
      groupType: "Bắt buộc",
      earnedCredits: 0,
      requiredCredits: 10,
      courses: [],
    },
    {
      id: "nganh_alt",
      name: "Ngành KHMT",
      earnedCredits: 0,
      requiredCredits: 6,
      courses: [],
    },
  ];

  it("calculates per-block GPAs, deduplicates codes within a block, and detects isMajorDefault", () => {
    const res = calculateBlockGpas(ctdtBlocks, dedupedCourses);
    expect(res).toHaveLength(ctdtBlocks.length);

    const byId = new Map(res.map((b) => [b.id, b]));

    expect(byId.get("gen")).toEqual({
      id: "gen",
      name: "Kiến thức giáo dục đại cương",
      groupType: "Bắt buộc",
      gradedCredits: 4,
      earnedCredits: 4,
      requiredCredits: 30,
      gpa4Exact: 3.5,
      gpa4Round2: 3.5,
      gpa10Exact: 8.0,
      courseCount: 1,
      isMajorDefault: false,
    });

    // core: CO2003 (4 TC, 4.0, 9.0) + CO2013 (4 TC, 3.0, 7.5) -> deduplicated = 8 TC, 3.5, 8.25
    expect(byId.get("core")).toEqual({
      id: "core",
      name: "Cơ sở ngành",
      groupType: "Bắt buộc",
      gradedCredits: 8,
      earnedCredits: 8,
      requiredCredits: 16,
      gpa4Exact: 3.5,
      gpa4Round2: 3.5,
      gpa10Exact: 8.25,
      courseCount: 2,
      isMajorDefault: true,
    });

    // spec: CO2013 (4 TC, 3.0, 7.5) + CO3001 (3 TC, 4.0, 8.5) + CO3005 (4 TC, 2.0, 6.0) -> 11 TC
    // pts4 = 12 + 12 + 8 = 32 -> 32/11 = 2.9091 (2.91); pts10 = 30 + 25.5 + 24 = 79.5 -> 7.2273
    expect(byId.get("spec")).toEqual({
      id: "spec",
      name: "Chuyên ngành",
      groupType: "Tự chọn",
      gradedCredits: 11,
      earnedCredits: 7,
      requiredCredits: 15,
      gpa4Exact: 2.9091,
      gpa4Round2: 2.91,
      gpa10Exact: 7.2273,
      courseCount: 3,
      isMajorDefault: true,
    });

    // Excludes dai cuong & ngoai nganh even if they contain nganh / co so nganh
    expect(byId.get("outside_major").isMajorDefault).toBe(false);
    expect(byId.get("gen_core_mix").isMajorDefault).toBe(false);
    expect(byId.get("major_plain").isMajorDefault).toBe(true);
    expect(byId.get("nganh_alt").isMajorDefault).toBe(true);

    // Block with no graded courses returns zeros safely
    expect(byId.get("grad")).toEqual({
      id: "grad",
      name: "Tốt nghiệp",
      groupType: "Bắt buộc",
      gradedCredits: 0,
      earnedCredits: 0,
      requiredCredits: 10,
      gpa4Exact: 0,
      gpa4Round2: 0,
      gpa10Exact: 0,
      courseCount: 0,
      isMajorDefault: false,
    });
  });

  it("handles raw transcript rows with valid diemChu in LETTER_TO_GPA4 without gpa4 field", () => {
    const res = calculateBlockGpas(
      [{ id: "raw", name: "Cơ sở ngành", courses: [{ maMonHoc: "CS1" }, { maMonHoc: "CS2" }] }],
      [
        { maMonHoc: "CS1", soTinChi: 3, diemSo: 8.6, diemChu: "A" },
        { maMonHoc: "CS2", soTinChi: 3, diemChu: "B" },
      ]
    );
    expect(res[0].gradedCredits).toBe(6);
    expect(res[0].courseCount).toBe(2);
    expect(res[0].gpa4Exact).toBe(3.5);
    expect(res[0].gpa10Exact).toBe(8.6);
  });

  it("calculates Major GPA with cross-block course deduplication and handles empty selection", () => {
    const empty = calculateMajorGpa(ctdtBlocks, dedupedCourses, []);
    expect(empty).toEqual({
      gpa4Exact: 0,
      gpa4Round2: 0,
      gpa10Exact: 0,
      gpa10Round2: 0,
      gradedCredits: 0,
      courseCount: 0,
      selectedCount: 0,
    });

    // core + spec share CO2013 -> unique: CO2003 (4, 4.0, 9.0), CO2013 (4, 3.0, 7.5), CO3001 (3, 4.0, 8.5), CO3005 (4, 2.0, 6.0)
    // credits = 15; pts4 = 16 + 12 + 12 + 8 = 48 -> 3.2000; pts10 = 36 + 30 + 25.5 + 24 = 115.5 -> 7.7000
    const major = calculateMajorGpa(ctdtBlocks, dedupedCourses, ["core", "spec", "core"]);
    expect(major).toEqual({
      gpa4Exact: 3.2,
      gpa4Round2: 3.2,
      gpa10Exact: 7.7,
      gpa10Round2: 7.7,
      gradedCredits: 15,
      courseCount: 4,
      selectedCount: 2,
    });

    // Adding gen adds MT1003 (4, 3.5, 8.0) -> 19 TC, pts4 = 62 -> 3.2632 (3.26), pts10 = 147.5 -> 7.7632 (7.76)
    const withGen = calculateMajorGpa(ctdtBlocks, dedupedCourses, ["core", "spec", "gen"]);
    expect(withGen).toEqual({
      gpa4Exact: 3.2632,
      gpa4Round2: 3.26,
      gpa10Exact: 7.7632,
      gpa10Round2: 7.76,
      gradedCredits: 19,
      courseCount: 5,
      selectedCount: 3,
    });
  });
});

describe("retake early grades, syncCtdtBlocksWithGrades & buildSemesterTrend", () => {
  it("merges an early grade for a retaken/improved course from a newer semester", () => {
    const base = [
      { maHocKy: "20231", maMonHoc: "PH1003", tenMonHoc: "Vật lý 1", soTinChi: 4, diemSo: 6.7, diemChu: "C+", diemDat: "1" },
    ];
    const early = [
      { maHocKy: "20261", maMonHoc: "PH1003", tenMonHoc: "Vật lý 1", soTinChi: 4, totalGrade: 9.0, diemChu: "A" },
    ];
    const res = calculateExactGpa(base, { sotctl: "4/128" }, { earlyGrades: early });
    expect(res.mergedEarlyCount).toBe(1);
    expect(res.mergedEarlyCredits).toBe(4);
    expect(res.dedupedCourses[0].diemChu).toBe("A");
    expect(res.dedupedCourses[0].isImprovement).toBe(true);
    expect(res.gpa4Exact).toBe(4);
  });

  it("syncCtdtBlocksWithGrades updates stale blocks, early grades, and spillover without mutating input blocks", () => {
    const rawBlocks = [
      {
        id: "spec",
        name: "Chuyên ngành",
        isRequired: false,
        requiredCredits: 6,
        earnedCredits: 3,
        completed: false,
        courses: [
          { maMonHoc: "CO3017", tenMonHoc: "KT", soTinChi: 3, diemSo: null, diemChu: "--", passed: false },
          { maMonHoc: "CO3069", tenMonHoc: "MM", soTinChi: 3, diemSo: null, diemChu: "--", passed: false },
          { maMonHoc: "CO3027", tenMonHoc: "TMĐT", soTinChi: 3, diemSo: 9.5, diemChu: "A+", passed: true },
        ],
      },
      {
        id: "free",
        name: "Tự chọn tự do",
        isRequired: false,
        requiredCredits: 3,
        earnedCredits: 0,
        completed: false,
        courses: [],
      },
      {
        id: "pol",
        name: "Chính trị",
        isRequired: true,
        requiredCredits: 2,
        earnedCredits: 0,
        completed: false,
        courses: [
          { maMonHoc: "SP1037", tenMonHoc: "TTHCM", soTinChi: 2, diemSo: null, diemChu: "--", passed: false },
        ],
      },
      {
        id: "cond",
        name: "Điều kiện tốt nghiệp",
        isRequired: true,
        requiredCredits: 0,
        earnedCredits: 0,
        completed: false,
        courses: [{ maMonHoc: "ENG", tenMonHoc: "English", soTinChi: 0, passed: false }],
      },
    ];
    const transcript = [
      { maHocKy: "20261", maMonHoc: "CO3027", tenMonHoc: "TMĐT", soTinChi: 3, diemSo: 9.5, diemChu: "A+", diemDat: "1" },
      { maHocKy: "20261", maMonHoc: "CO3017", tenMonHoc: "KT", soTinChi: 3, diemSo: 8.3, diemChu: "B+", diemDat: "1" },
      { maHocKy: "20261", maMonHoc: "CO3069", tenMonHoc: "MM", soTinChi: 3, diemSo: 9.1, diemChu: "A", diemDat: "1" },
    ];
    const early = [
      { maHocKy: "20261", maMonHoc: "SP1037", tenMonHoc: "TTHCM", soTinChi: 2, totalGrade: 7.7, diemChu: "B" },
    ];
    const summary = calculateExactGpa(transcript, { sotctl: "3/11" }, { earlyGrades: early, ctdtBlocks: rawBlocks });
    const synced = syncCtdtBlocksWithGrades(rawBlocks, transcript, { earlyGrades: early, summary });

    // Input blocks stay untouched
    expect(rawBlocks[0].earnedCredits).toBe(3);
    expect(rawBlocks[1].earnedCredits).toBe(0);
    expect(rawBlocks[2].courses[0].passed).toBe(false);

    // Synced blocks reflect official + early + spillover
    expect(synced[0].earnedCredits).toBe(6);
    expect(synced[0].completed).toBe(true);
    expect(synced[0].courses[0].diemChu).toBe("B+");
    expect(synced[1].earnedCredits).toBe(3);
    expect(synced[1].completed).toBe(true);
    expect(synced[2].earnedCredits).toBe(2);
    expect(synced[2].completed).toBe(true);
    expect(synced[2].courses[0].isEarlyRow).toBe(true);
    // 0-credit requirement block preserved
    expect(synced[3].completed).toBe(false);
  });

  it("buildSemesterTrend appends missing latest semester and updates on mergeEarlyEnabled", () => {
    const transcript = [
      { maHocKy: "20252", maMonHoc: "C1", tenMonHoc: "M1", soTinChi: 4, diemSo: 7.5, diemChu: "B", diemDat: "1" },
      { maHocKy: "20261", maMonHoc: "C2", tenMonHoc: "M2", soTinChi: 4, diemSo: 9.0, diemChu: "A", diemDat: "1" },
    ];
    const scholarship = [
      { maNamHocHocKy: "20252", diemTBTLHKHe4: "3.00", diemTBTLChungHe4: "3.00", diemTBTLHKHe10: "7.50" },
    ];
    const early = [
      { maHocKy: "20261", maMonHoc: "C3", tenMonHoc: "M3", soTinChi: 4, totalGrade: 7.5, diemChu: "B" },
    ];

    const off = buildSemesterTrend(transcript, scholarship, { earlyGrades: early, mergeEarlyEnabled: false });
    expect(off.map((s) => s.maNamHocHocKy)).toEqual(["20261", "20252"]);
    expect(off[0].diemTBTLHKHe4).toBe("4.00");
    expect(off[0].diemTBTLChungHe4).toBe("3.50");

    const merged = buildSemesterTrend(transcript, scholarship, { earlyGrades: early, mergeEarlyEnabled: true });
    expect(merged.map((s) => s.maNamHocHocKy)).toEqual(["20261", "20252"]);
    expect(merged[0].diemTBTLHKHe4).toBe("3.50");
    expect(merged[0].diemTBTLChungHe4).toBe("3.33");
  });
});
