import { describe, it, expect } from "vitest";
import {
  MIN_GRADUATION_REGISTER_GPA4,
  computeReducedPlannedSemesters,
  isCoursePassed,
  isGraduationBlock,
  isGraduationCourse,
  normalizeVi,
  parseStudentProgramInfo,
} from "../src/index.js";

describe("normalizeVi", () => {
  it("strips Vietnamese diacritics, converts đ/Đ, lowercases, and collapses spaces", () => {
    expect(normalizeVi("  Đào tạo   từ xa  ")).toBe("dao tao tu xa");
    expect(normalizeVi("Khóa luận Tốt nghiệp")).toBe("khoa luan tot nghiep");
    expect(normalizeVi("Việt-Pháp")).toBe("viet-phap");
  });
});

describe("parseStudentProgramInfo", () => {
  it("parses MSSV YYZXXXX digit Z for CQ, Bằng 2, VLVH, ĐTTXa, and CTTA", () => {
    const cq = parseStudentProgramInfo({ mssv: "2310001" });
    expect(cq.admissionYear).toBe(2023);
    expect(cq.programType).toBe("CQ");
    expect(cq.trainingMode).toBe("regular");
    expect(cq.programLabel).toBeTruthy();

    const bang2 = parseStudentProgramInfo({ mssv: "2220001" });
    expect(bang2.admissionYear).toBe(2022);
    expect(bang2.programType).toBe("BANG_2");
    expect(bang2.trainingMode).toBe("regular");

    const vlvh = parseStudentProgramInfo({ mssv: "2330001" });
    expect(vlvh.admissionYear).toBe(2023);
    expect(vlvh.programType).toBe("VLVH");
    expect(vlvh.trainingMode).toBe("part_time");

    const dttxa = parseStudentProgramInfo({ mssv: "2440001" });
    expect(dttxa.admissionYear).toBe(2024);
    expect(dttxa.programType).toBe("DTTXA");
    expect(dttxa.trainingMode).toBe("part_time");

    const ctta = parseStudentProgramInfo({ mssv: "2550001" });
    expect(ctta.admissionYear).toBe(2025);
    expect(ctta.programType).toBe("CTTA");
    expect(ctta.trainingMode).toBe("regular");
  });

  it("falls back to applyYear when MSSV is invalid or missing, and handles both missing", () => {
    const fallback = parseStudentProgramInfo({ mssv: "INVALID", applyYear: "2024" });
    expect(fallback.admissionYear).toBe(2024);
    expect(fallback.programType).toBe("CQ");
    expect(fallback.trainingMode).toBe("regular");

    const empty = parseStudentProgramInfo({});
    expect(empty.admissionYear).toBeNull();
    expect(empty.programType).toBe("CQ");
    expect(empty.trainingMode).toBe("regular");
  });

  it("refines programType using programName and programCode", () => {
    expect(
      parseStudentProgramInfo({ mssv: "2310001", programName: "Kỹ sư Việt-Pháp" }).programType
    ).toBe("PFIEV");
    expect(
      parseStudentProgramInfo({ mssv: "2310001", programCode: "PFIEV23" }).programType
    ).toBe("PFIEV");
    expect(
      parseStudentProgramInfo({ mssv: "2310001", programName: "Chương trình Song ngành" }).programType
    ).toBe("SONG_NGANH");
    expect(
      parseStudentProgramInfo({ mssv: "2310001", programName: "Định hướng Nhật Bản" }).programType
    ).toBe("CTHNB");
    expect(
      parseStudentProgramInfo({ mssv: "2310001", programCode: "CTNB23" }).programType
    ).toBe("CTHNB");
    expect(
      parseStudentProgramInfo({ mssv: "2310001", programName: "Chương trình Tiên tiến" }).programType
    ).toBe("CTTT");
    expect(
      parseStudentProgramInfo({ mssv: "2310001", programCode: "CTTT" }).programType
    ).toBe("CTTT");
    expect(
      parseStudentProgramInfo({ mssv: "2310001", programName: "Chuyển tiếp quốc tế" }).programType
    ).toBe("CTQT");
    expect(
      parseStudentProgramInfo({ mssv: "2310001", programCode: "CTQT2023" }).programType
    ).toBe("CTQT");
    expect(
      parseStudentProgramInfo({ mssv: "2310001", programName: "Chất lượng cao" }).programType
    ).toBe("CTTA");
    expect(
      parseStudentProgramInfo({ mssv: "2310001", programName: "Dạy bằng tiếng Anh" }).programType
    ).toBe("CTTA");
    expect(
      parseStudentProgramInfo({ mssv: "2310001", programName: "Kỹ sư Tài năng" }).programType
    ).toBe("TAI_NANG");
    expect(
      parseStudentProgramInfo({ mssv: "2310001", programName: "Vừa làm vừa học" }).programType
    ).toBe("VLVH");
    expect(
      parseStudentProgramInfo({ mssv: "2310001", programName: "Đào tạo từ xa" }).programType
    ).toBe("DTTXA");
  });

  it("returns QĐ 1260 duration, credit limits, and graduation thresholds", () => {
    expect(MIN_GRADUATION_REGISTER_GPA4).toBe(2.0);

    const regular = parseStudentProgramInfo({ mssv: "2310001" });
    expect(regular.duration).toEqual({
      plannedSemesters: 8,
      standardSemesters: 8,
      maxSemesters: 12,
    });
    expect(regular.creditLimits).toEqual({
      minCreditsMain: 11,
      designCreditsMain: 17,
      maxCreditsMain: 25,
      maxAuditCreditsMain: 10,
      maxTotalWithAuditMain: 28,
    });
    expect(regular.graduationThresholds).toEqual({
      internship: 0.65,
      project: 0.70,
      thesis: 0.825,
    });

    const pfiev = parseStudentProgramInfo({ mssv: "2310001", programName: "PFIEV" });
    expect(pfiev.duration).toEqual({
      plannedSemesters: 10,
      standardSemesters: 10,
      maxSemesters: 14,
    });
    expect(pfiev.creditLimits).toEqual(regular.creditLimits);
    expect(pfiev.graduationThresholds).toEqual({
      techInternship: 0.52,
      engInternship: 0.72,
      project: 0.76,
      thesis: 0.86,
    });

    const dual = parseStudentProgramInfo({ mssv: "2310001", programName: "Song ngành" });
    expect(dual.duration).toEqual({
      plannedSemesters: 10,
      standardSemesters: 10,
      maxSemesters: 14,
    });
    expect(dual.graduationThresholds).toEqual({
      internship: 0.52,
      project: 0.76,
      thesis: 0.86,
    });

    const vlvh = parseStudentProgramInfo({ mssv: "2330001" });
    expect(vlvh.duration).toEqual({
      plannedSemesters: 10,
      standardSemesters: 10,
      maxSemesters: 16,
    });
    expect(vlvh.creditLimits).toEqual({
      minCreditsMain: 9,
      designCreditsMain: 14,
      maxCreditsMain: 19,
      maxAuditCreditsMain: 10,
      maxTotalWithAuditMain: 19,
    });
    expect(vlvh.graduationThresholds).toEqual(regular.graduationThresholds);

    const dttxa = parseStudentProgramInfo({ mssv: "2440001" });
    expect(dttxa.duration).toEqual(vlvh.duration);
    expect(dttxa.creditLimits).toEqual(vlvh.creditLimits);
  });
});

describe("computeReducedPlannedSemesters", () => {
  it("floors reduction and enforces minimum of 1 semester", () => {
    expect(computeReducedPlannedSemesters(8, 32, 128)).toBe(6);
    expect(computeReducedPlannedSemesters(8, 31, 128)).toBe(7);
    expect(computeReducedPlannedSemesters(10, 30, 140)).toBe(8);
    expect(computeReducedPlannedSemesters(8, 128, 128)).toBe(1);
    expect(computeReducedPlannedSemesters(8, 200, 128)).toBe(1);
    expect(computeReducedPlannedSemesters(8, 0, 0)).toBe(8);
  });
});

describe("graduation course rules (QĐ 1259 Khoản 14.2)", () => {
  const ctdtBlocks = [
    {
      id: "grad",
      name: "Khối kiến thức Tốt nghiệp",
      isRequired: true,
      courses: [
        { maMonHoc: "CO4337", tenMonHoc: "Đồ án tốt nghiệp" },
        { maMonHoc: "CO4029", tenMonHoc: "Đề cương luận văn" },
      ],
    },
    {
      id: "prop",
      name: "Đề cương khóa luận",
      isRequired: true,
      courses: [{ maMonHoc: "CO4028", tenMonHoc: "Đề cương chuyên ngành" }],
    },
  ];

  it("identifies graduation blocks while excluding đề cương", () => {
    expect(isGraduationBlock({ name: "Khối kiến thức Tốt nghiệp" })).toBe(true);
    expect(isGraduationBlock({ name: "Khóa luận" })).toBe(true);
    expect(isGraduationBlock({ name: "Luận văn thạc sĩ" })).toBe(true);
    expect(isGraduationBlock({ name: "Đề cương luận văn" })).toBe(false);
    expect(isGraduationBlock({ name: "Đề cương tốt nghiệp" })).toBe(false);
    expect(isGraduationBlock({ name: "Kiến thức cơ sở ngành" })).toBe(false);
  });

  it("identifies graduation courses by block membership or name while excluding đề cương", () => {
    expect(isGraduationCourse({ maMonHoc: "CO4337", tenMonHoc: "Môn đặc biệt" }, ctdtBlocks)).toBe(true);
    expect(isGraduationCourse({ code: "CO4337", name: "Môn đặc biệt" }, ctdtBlocks)).toBe(true);
    expect(isGraduationCourse({ maMonHoc: "XX9999", tenMonHoc: "Khóa luận tốt nghiệp" }, [])).toBe(true);
    expect(isGraduationCourse({ maMonHoc: "XX9999", tenMonHoc: "Luận văn tốt nghiệp" }, [])).toBe(true);
    expect(isGraduationCourse({ maMonHoc: "XX9999", tenMonHoc: "Đồ án tốt nghiệp" }, [])).toBe(true);
    expect(isGraduationCourse({ maMonHoc: "CO4029", tenMonHoc: "Đề cương luận văn" }, ctdtBlocks)).toBe(false);
    expect(isGraduationCourse({ maMonHoc: "CO4028", tenMonHoc: "Đề cương chuyên ngành" }, ctdtBlocks)).toBe(false);
    expect(isGraduationCourse({ maMonHoc: "CS101", tenMonHoc: "Lập trình cơ bản" }, ctdtBlocks)).toBe(false);
  });

  it("enforces min-C (gpa4 >= 2.0) for graduation courses and min-D (gpa4 >= 1.0) otherwise", () => {
    expect(isCoursePassed({ gpa4: 1.0 }, { isGraduation: false })).toBe(true);
    expect(isCoursePassed({ gpa4: 1.5 }, { isGraduation: true })).toBe(false);
    expect(isCoursePassed({ gpa4: 1.0 }, { isGraduation: true })).toBe(false);
    expect(isCoursePassed({ gpa4: 2.0 }, { isGraduation: true })).toBe(true);

    // Fallback to diemChu when gpa4 is missing/null
    expect(isCoursePassed({ diemChu: "D" }, { isGraduation: false })).toBe(true);
    expect(isCoursePassed({ diemChu: "D", gpa4: null }, { isGraduation: true })).toBe(false);
    expect(isCoursePassed({ diemChu: "D+" }, { isGraduation: true })).toBe(false);
    expect(isCoursePassed({ diemChu: "C" }, { isGraduation: true })).toBe(true);
    expect(isCoursePassed({ diemChu: "F" }, { isGraduation: false })).toBe(false);

    // Fallback to diemSo when gpa4 and diemChu are missing
    expect(isCoursePassed({ diemSo: 5.5 }, { isGraduation: true })).toBe(true);
    expect(isCoursePassed({ diemSo: 5.4 }, { isGraduation: true })).toBe(false);
    expect(isCoursePassed({ diemSo: 4.0 }, { isGraduation: false })).toBe(true);
    expect(isCoursePassed({ diemSo: 3.9 }, { isGraduation: false })).toBe(false);
  });
});
