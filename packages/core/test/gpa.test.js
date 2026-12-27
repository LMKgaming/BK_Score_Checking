import { describe, it, expect } from "vitest";
import {
  calculateExactGpa,
  normalizeEarlyGrades,
  score10ToLetter,
  parseSemesterFromTitle,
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

    const normalized = normalizeEarlyGrades(rawEarly, "261");
    expect(normalized).toHaveLength(4);
    expect(normalized[1].totalGrade).toBe(9.0);
    expect(normalized[2].totalGrade).toBeNull();
    expect(normalized[3].totalGrade).toBeNull();

    // Only CS201 (3 TC, 9.0 -> A = 4.0) is new & graded; CS101 already exists in transcript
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
});
