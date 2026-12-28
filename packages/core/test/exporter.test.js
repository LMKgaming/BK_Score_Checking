import { describe, it, expect } from "vitest";
import {
  buildScenarioComparisonCsv,
  buildTranscriptCsv,
  compareScenarios,
  escapeCsvCell,
} from "../src/index.js";

describe("exporter", () => {
  describe("escapeCsvCell", () => {
    it("returns empty string for null, undefined, and non-finite numbers", () => {
      expect(escapeCsvCell(null)).toBe("");
      expect(escapeCsvCell(undefined)).toBe("");
      expect(escapeCsvCell(Number.NaN)).toBe("");
      expect(escapeCsvCell(Number.POSITIVE_INFINITY)).toBe("");
    });

    it("keeps finite numbers unquoted and without formula prefix", () => {
      expect(escapeCsvCell(0)).toBe("0");
      expect(escapeCsvCell(4)).toBe("4");
      expect(escapeCsvCell(3.475)).toBe("3.475");
      expect(escapeCsvCell(-0.15)).toBe("-0.15");
      expect(escapeCsvCell(-1.5)).toBe("-1.5");
    });

    it("preserves plain numeric strings including negative numbers", () => {
      expect(escapeCsvCell("-0.15")).toBe("-0.15");
      expect(escapeCsvCell("-1.5")).toBe("-1.5");
      expect(escapeCsvCell("+2.50")).toBe("+2.50");
      expect(escapeCsvCell("42")).toBe("42");
    });

    it("neutralizes formula injection payloads", () => {
      expect(escapeCsvCell("=SUM(A1)")).toBe("'=SUM(A1)");
      expect(escapeCsvCell("@cmd")).toBe("'@cmd");
      expect(escapeCsvCell("\tcmd")).toBe("'\tcmd");
      expect(escapeCsvCell("\rcmd")).toBe('"\'\rcmd"');
      expect(escapeCsvCell("+cmd")).toBe("'+cmd");
      expect(escapeCsvCell("-cmd")).toBe("'-cmd");
      expect(escapeCsvCell("=1,2")).toBe('"\'=1,2"');
      expect(escapeCsvCell("=SUM(A1)", { protectFormula: false })).toBe("=SUM(A1)");
    });

    it("applies RFC-4180 quoting for commas, quotes, and newlines", () => {
      expect(escapeCsvCell("Khoa học, Kỹ thuật")).toBe('"Khoa học, Kỹ thuật"');
      expect(escapeCsvCell('Môn "Chuyên ngành"')).toBe('"Môn ""Chuyên ngành"""');
      expect(escapeCsvCell("Dòng 1\nDòng 2")).toBe('"Dòng 1\nDòng 2"');
    });
  });

  describe("buildTranscriptCsv", () => {
    it("starts with UTF-8 BOM, uses CRLF, preserves Vietnamese diacritics, and formats metadata, courses, notes, and summary", () => {
      const csv = buildTranscriptCsv({
        profile: {
          fullName: "Nguyễn Văn Ánh",
          mssv: "2310001",
          classCode: "MT23KHM1",
          programName: "Khoa học Máy tính",
        },
        summary: {
          gpa4Exact: 3.475,
          gpa4Round2: 3.48,
          gpa10Exact: 8.3125,
          earnedCredits: 108,
          requiredCredits: 128,
        },
        courses: [
          {
            maHocKy: "20241",
            maMonHoc: "CO2003",
            tenMonHoc: "Cấu trúc dữ liệu, giải thuật",
            soTinChi: 4,
            diemSo: 9.0,
            diemChu: "A",
            isImprovement: true,
          },
          {
            maHocKy: "20242",
            maMonHoc: "MT1007",
            tenMonHoc: "Đại số tuyến tính",
            soTinChi: 3,
            diemSo: 7.5,
            diemChu: "B",
            isRetake: true,
          },
          {
            maHocKy: "BL",
            maMonHoc: "LA1003",
            tenMonHoc: "Anh văn 1",
            soTinChi: 2,
            diemSo: 12,
            diemChu: "MT",
          },
          {
            maHocKy: "20261",
            maMonHoc: "CO3001",
            tenMonHoc: "Công nghệ phần mềm",
            soTinChi: 3,
            diemSo: 8.6,
            diemChu: "A",
            isEarlyRow: true,
            components: [
              { code: "bt", nameVi: "Bài tập", percentage: 20, grade: "9.0" },
              { code: "thi", nameVi: "Thi", percentage: 80, grade: "8.5" },
            ],
          },
        ],
      });

      expect(csv.charCodeAt(0)).toBe(0xfeff);
      expect(csv.startsWith("\uFEFF")).toBe(true);
      expect(csv).toContain("\r\n");
      const lines = csv.slice(1).split("\r\n");

      expect(lines[0]).toBe("Họ và tên,Nguyễn Văn Ánh");
      expect(lines[1]).toBe("MSSV,2310001");
      expect(lines[2]).toBe("Lớp,MT23KHM1");
      expect(lines[3]).toBe("Chương trình,Khoa học Máy tính");
      expect(lines[4]).toBe("");
      expect(lines[5]).toBe("Học kỳ,Mã môn,Tên môn,Tín chỉ,Điểm hệ 10,Điểm chữ,Ghi chú");
      expect(lines[6]).toBe('20241,CO2003,"Cấu trúc dữ liệu, giải thuật",4,9,A,Học cải thiện');
      expect(lines[7]).toBe("20242,MT1007,Đại số tuyến tính,3,7.5,B,Học lại");
      expect(lines[8]).toBe("BL,LA1003,Anh văn 1,2,,MT,Miễn");
      expect(lines[9]).toBe(
        "20261,CO3001,Công nghệ phần mềm,3,8.6,A,Điểm mới; Bài tập 20%: 9.0 · Thi 80%: 8.5"
      );
      expect(lines[10]).toBe("");
      expect(lines[11]).toBe("GPA hệ 4 chính xác,3.4750");
      expect(lines[12]).toBe("GPA xét tốt nghiệp (0.01),3.48");
      expect(lines[13]).toBe("GPA hệ 10 chính xác,8.3125");
      expect(lines[14]).toBe("Tín chỉ tích lũy,108/128");
    });

    it("neutralizes formula injection in profile and course fields", () => {
      const csv = buildTranscriptCsv({
        profile: { fullName: "=EVIL()", mssv: "2310001" },
        summary: { gpa4Exact: 0, gpa4Round2: 0, gpa10Exact: 0, earnedCredits: 0, requiredCredits: 128 },
        courses: [{ maHocKy: "20241", maMonHoc: "CS101", tenMonHoc: "@CMD", soTinChi: 3, diemSo: 8, diemChu: "A" }],
      });
      expect(csv).toContain("Họ và tên,'=EVIL()");
      expect(csv).toContain("20241,CS101,'@CMD,3,8,A,");
    });
  });

  describe("buildScenarioComparisonCsv", () => {
    it("formats roadmap and flat scenarios with BOM, CRLF, tuition handling, and status labels", () => {
      const evaluatedList = [
        {
          id: "sc_1",
          name: "Kịch bản gốc",
          evaluated: {
            finalSummary: { gpa4Exact: 3.4, gpa4Round2: 3.4, exceedsRetakeLimit: false },
            endSemesterCode: "20272",
            totalMainSemestersProjected: 8,
            semestersDelta: 0,
            totalTuition: 30000000,
            hasRuleViolations: false,
          },
        },
        {
          id: "sc_2",
          name: "Học nhanh",
          evaluated: {
            finalSummary: { gpa4Exact: 3.62, gpa4Round2: 3.62, exceedsRetakeLimit: false },
            endSemesterCode: "20271",
            totalMainSemestersProjected: 7,
            semestersDelta: -1,
            totalTuition: 26500000,
            hasRuleViolations: true,
          },
        },
        {
          id: "sc_3",
          name: "Danh sách phẳng",
          evaluated: {
            finalSummary: { gpa4Exact: 3.1, gpa4Round2: 3.1, exceedsRetakeLimit: true },
            endSemesterCode: null,
            totalMainSemestersProjected: 0,
            semestersDelta: 0,
            totalTuition: 0,
            hasRuleViolations: true,
          },
        },
      ];

      const comparisons = compareScenarios(evaluatedList, "sc_1");
      const csv = buildScenarioComparisonCsv({
        profile: { mssv: "2310001", fullName: "Trần Thị Bình" },
        comparisons,
      });

      expect(csv.startsWith("\uFEFF")).toBe(true);
      const lines = csv.slice(1).split("\r\n");
      expect(lines[0]).toBe("MSSV,2310001");
      expect(lines[1]).toBe("Họ và tên,Trần Thị Bình");
      expect(lines[2]).toBe("");
      expect(lines[3]).toBe(
        "Kịch bản,GPA hệ 4,Xét TN (0.01),Xếp loại,Mốc ra trường,Tổng học phí ước tính (VNĐ),Chênh lệch học phí,Hợp lệ quy chế"
      );
      expect(lines[4]).toBe("Kịch bản gốc,3.4000,3.40,Giỏi,HK2 2027–2028,30000000,0,Hợp lệ");
      expect(lines[5]).toBe("Học nhanh,3.6200,3.62,Xuất sắc,HK1 2027–2028,26500000,-3500000,Lưu ý quy chế");
      expect(lines[6]).toBe("Danh sách phẳng,3.1000,3.10,Khá,Chưa chia HK,,,Vượt 5% học lại");
    });

    it("omits tuition delta when baseline has no roadmap", () => {
      const evaluatedList = [
        {
          id: "sc_flat",
          name: "Gốc phẳng",
          evaluated: {
            finalSummary: { gpa4Exact: 3.0, gpa4Round2: 3.0, exceedsRetakeLimit: false },
            endSemesterCode: null,
            totalTuition: 0,
            hasRuleViolations: false,
          },
        },
        {
          id: "sc_road",
          name: "Có lộ trình",
          evaluated: {
            finalSummary: { gpa4Exact: 3.3, gpa4Round2: 3.3, exceedsRetakeLimit: false },
            endSemesterCode: "20272",
            totalTuition: 20000000,
            hasRuleViolations: false,
          },
        },
      ];

      const comparisons = compareScenarios(evaluatedList, "sc_flat");
      const csv = buildScenarioComparisonCsv({
        profile: { mssv: "2310001", fullName: "Nguyễn Văn A" },
        comparisons,
      });
      const lines = csv.slice(1).split("\r\n");
      expect(lines[4]).toBe("Gốc phẳng,3.0000,3.00,Khá,Chưa chia HK,,,Hợp lệ");
      expect(lines[5]).toBe("Có lộ trình,3.3000,3.30,Giỏi,HK2 2027–2028,20000000,,Hợp lệ");
    });
  });
});
