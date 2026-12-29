import { describe, it, expect } from "vitest";
import {
  ENGLISH_CERTIFICATE_CONVERSION_2026,
  ENGLISH_CERTIFICATE_NOTE_2026,
  GRADUATION_LANGUAGE_STANDARDS,
  SOCIAL_WORK_DAYS_BY_YEAR,
  SOCIAL_WORK_POLICY_NOTE_2026,
  SOCIAL_WORK_THRESHOLDS,
  evaluateGraduationMilestones,
  getCohortLanguageStandard,
} from "../src/index.js";

describe("graduationChecklist constants (QĐ 1260 & PL1 27/05/2026)", () => {
  it("contains the official 27/05/2026 English certificate conversion table", () => {
    expect(ENGLISH_CERTIFICATE_CONVERSION_2026).toHaveLength(8);

    const toeic400 = ENGLISH_CERTIFICATE_CONVERSION_2026.find((r) => r.toeicLr === 400);
    expect(toeic400).toMatchObject({
      toeicLr: 400,
      toeflIbt: 40,
      toefl2026: 2.5,
      ielts: "-",
      exemptedCourses: ["AVCB"],
    });

    const toeic600 = ENGLISH_CERTIFICATE_CONVERSION_2026.find((r) => r.toeicLr === 600);
    expect(toeic600).toMatchObject({
      toeicLr: 600,
      toeflIbt: 64,
      toefl2026: 3.5,
      ielts: 5.0,
      pet: "Grade B",
      pte: 41,
      linguaskill: 149,
      aptis: "B1",
      vstep: 5.5,
      vept: 67,
      exemptedCourses: ["AVCB", "AV1", "AV2", "AV3", "AV4"],
    });

    const toeic700 = ENGLISH_CERTIFICATE_CONVERSION_2026.find((r) => r.toeicLr === 700);
    expect(toeic700).toMatchObject({
      toeicLr: 700,
      toeflIbt: 79,
      toefl2026: 4,
      ielts: 5.5,
      pet: "Grade A",
      pte: 45,
      linguaskill: 155,
      aptis: "B1",
      vstep: "X",
      vept: "X",
      exemptedCourses: ["AV1", "AV2", "AV3", "AV4"],
    });

    const toeic785 = ENGLISH_CERTIFICATE_CONVERSION_2026.find((r) => r.toeicLr === 785);
    expect(toeic785).toMatchObject({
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
      exemptedCourses: ["AV1", "AV2", "AV3", "AV4"],
    });

    expect(ENGLISH_CERTIFICATE_NOTE_2026).toBe(
      "Không sử dụng chứng chỉ TOEFL iBT Home Edition. Chứng chỉ còn thời hạn 2 năm."
    );
  });

  it("exports language standards for all program types and social work days by year", () => {
    expect(GRADUATION_LANGUAGE_STANDARDS.CQ).toContain("TOEIC 600 L&R");
    expect(GRADUATION_LANGUAGE_STANDARDS.BANG_2).toBe(GRADUATION_LANGUAGE_STANDARDS.CQ);
    expect(GRADUATION_LANGUAGE_STANDARDS.TAI_NANG).toContain("TOEIC 700 L&R");
    expect(GRADUATION_LANGUAGE_STANDARDS.PFIEV).toContain("DELF B1");
    expect(GRADUATION_LANGUAGE_STANDARDS.CTTA).toContain("IELTS 6.0");
    expect(GRADUATION_LANGUAGE_STANDARDS.CTTT).toBe(GRADUATION_LANGUAGE_STANDARDS.CTTA);
    expect(GRADUATION_LANGUAGE_STANDARDS.CTQT).toBe(GRADUATION_LANGUAGE_STANDARDS.CTTA);
    expect(GRADUATION_LANGUAGE_STANDARDS.CTHNB).toContain("JLPT N3");
    expect(GRADUATION_LANGUAGE_STANDARDS.VLVH).toContain("TOEIC 600 L&R");
    expect(GRADUATION_LANGUAGE_STANDARDS.DTTXA).toBe(GRADUATION_LANGUAGE_STANDARDS.VLVH);

    expect(SOCIAL_WORK_THRESHOLDS).toEqual({
      thesisRegisterHk261: 10,
      thesisRegisterFromHk262: 12,
      graduation: 15,
    });
    expect(SOCIAL_WORK_POLICY_NOTE_2026).toContain("HĐHV HK252 (09/04/2026)");
    expect(SOCIAL_WORK_POLICY_NOTE_2026).toContain("HK261");
    expect(SOCIAL_WORK_POLICY_NOTE_2026).toContain("10 ngày");

    expect(SOCIAL_WORK_DAYS_BY_YEAR).toEqual([
      { year: 1, label: "Năm 1", minDays: 0 },
      { year: 2, label: "Năm 2", minDays: 4 },
      { year: 3, label: "Năm 3", minDays: 8 },
      { year: 4, label: "Năm 4 / ĐATN", minDays: 12, hk261MinDays: 10 },
      { year: "grad", label: "Tốt nghiệp", minDays: 15 },
    ]);
  });

  it("returns concise cohort-specific language standards via getCohortLanguageStandard", () => {
    expect(getCohortLanguageStandard("CQ", 2023)).toBe("TOEIC 600 L&R + 200 S&W");
    expect(getCohortLanguageStandard("CQ", 2019)).toBe("TOEIC 550 L&R + 200 S&W");
    expect(getCohortLanguageStandard("CQ", 2018)).toBe("TOEIC 500 L&R + 200 S&W");
    expect(getCohortLanguageStandard("CTTA", 2023)).toBe(
      "IELTS 6.0 / PTE 52 / TOEFL iBT 79 / TOEIC 730+280"
    );
    expect(getCohortLanguageStandard("PFIEV", 2022)).toBe("TOEIC 700 L&R + 245 S&W & DELF/TCF B1");
    expect(getCohortLanguageStandard("CTHNB", 2023)).toBe("JLPT N3 (tiếng Nhật)");
    expect(getCohortLanguageStandard("VLVH", 2021)).toBe("TOEIC 600 L&R + 200 S&W");
    expect(getCohortLanguageStandard("VLVH", 2018)).toBe("TOEIC 450 L&R");
  });
});

describe("evaluateGraduationMilestones", () => {
  it("computes regular CQ unlock gates (65% / 70% / 82.5%) and GPA gate", () => {
    const res = evaluateGraduationMilestones({
      profile: { mssv: "2310001", programName: "Khoa học Máy tính" },
      gpaSummary: { earnedCredits: 90, requiredCredits: 128, gradedCredits: 82, gpa4Round2: 3.15 },
    });

    expect(res.earnedCredits).toBe(90);
    expect(res.requiredCredits).toBe(128);
    expect(res.creditProgressPct).toBeCloseTo(90 / 128, 6);
    expect(res.gpaGatePassed).toBe(true);
    expect(res.unlockGates).toEqual([
      { key: "internship", label: "TTNT", thresholdPct: 0.65, requiredCreditsAtGate: 84, unlocked: true, creditsShort: 0 },
      { key: "project", label: "ĐACN", thresholdPct: 0.7, requiredCreditsAtGate: 90, unlocked: true, creditsShort: 0 },
      { key: "thesis", label: "KLTN", thresholdPct: 0.825, requiredCreditsAtGate: 106, unlocked: false, creditsShort: 16 },
    ]);
    expect(res.languageStandardText).toBe(GRADUATION_LANGUAGE_STANDARDS.CQ);
    expect(res.requiresMosExcel).toBe(false);
    expect(res.generalBlockCompleted).toBeNull();
  });

  it("handles float edge case cleanly at exact threshold (140 * 0.70)", () => {
    const res = evaluateGraduationMilestones({
      profile: { mssv: "2310001" },
      gpaSummary: { earnedCredits: 98, requiredCredits: 140, gradedCredits: 90, gpa4Round2: 2.0 },
    });

    const projectGate = res.unlockGates.find((g) => g.key === "project");
    expect(projectGate).toEqual({
      key: "project",
      label: "ĐACN",
      thresholdPct: 0.7,
      requiredCreditsAtGate: 98,
      unlocked: true,
      creditsShort: 0,
    });
    expect(res.gpaGatePassed).toBe(true);
  });

  it("computes PFIEV and SONG_NGANH unlock gates", () => {
    const pfiev = evaluateGraduationMilestones({
      profile: { mssv: "2210002", programName: "Chương trình Việt-Pháp (PFIEV)" },
      gpaSummary: { earnedCredits: 110, requiredCredits: 150, gradedCredits: 100, gpa4Round2: 2.8 },
    });
    expect(pfiev.unlockGates.map((g) => [g.key, g.thresholdPct, g.unlocked])).toEqual([
      ["techInternship", 0.52, true],
      ["engInternship", 0.72, true],
      ["project", 0.76, false],
      ["thesis", 0.86, false],
    ]);
    expect(pfiev.languageStandardText).toBe(GRADUATION_LANGUAGE_STANDARDS.PFIEV);

    const dual = evaluateGraduationMilestones({
      profile: { mssv: "2210003", programName: "Song ngành Cơ khí - Máy tính" },
      gpaSummary: { earnedCredits: 100, requiredCredits: 190, gradedCredits: 100, gpa4Round2: 3.1 },
    });
    expect(dual.unlockGates.map((g) => [g.key, g.thresholdPct, g.requiredCreditsAtGate, g.unlocked])).toEqual([
      ["internship", 0.52, 99, true],
      ["project", 0.76, 145, false],
      ["thesis", 0.86, 164, false],
    ]);
  });

  it("fails gpaGatePassed when gradedCredits is 0 or gpa4Round2 < 2.0", () => {
    expect(
      evaluateGraduationMilestones({
        gpaSummary: { earnedCredits: 0, requiredCredits: 128, gradedCredits: 0, gpa4Round2: 0 },
      }).gpaGatePassed
    ).toBe(false);

    expect(
      evaluateGraduationMilestones({
        gpaSummary: { earnedCredits: 60, requiredCredits: 128, gradedCredits: 60, gpa4Round2: 1.99 },
      }).gpaGatePassed
    ).toBe(false);
  });

  it("auto-detects English courses (including exempt MT/DT/P), GDTC, and GDQP", () => {
    const res = evaluateGraduationMilestones({
      profile: { mssv: "2310001" },
      gpaSummary: { earnedCredits: 60, requiredCredits: 128, gradedCredits: 40, gpa4Round2: 3.0 },
      transcriptCourses: [
        { maMonHoc: "LA1003", tenMonHoc: "Anh văn 1", diemChu: "MT", diemDat: "1", diemSo: null },
        { maMonHoc: "LA1005", tenMonHoc: "Anh văn 2", diemChu: "DT", diemDat: "0", diemSo: null },
        { maMonHoc: "CUSTOM1", tenMonHoc: "Anh văn 3", diemSo: 4.0 },
        { maMonHoc: "LA1009", tenMonHoc: "Anh văn 4", diemSo: 3.5, diemDat: "0", diemChu: "F" },
        { maMonHoc: "PE1003", tenMonHoc: "Bóng đá", diemSo: 5.0 },
        { maMonHoc: "MI1001", tenMonHoc: "Giáo dục quốc phòng", diemSo: 4.5, diemDat: "0" },
      ],
    });

    expect(res.englishCourses).toEqual({
      completedCount: 3,
      total: 4,
      allPassed: false,
      items: [
        { key: "AV1", label: "AV1", completed: true },
        { key: "AV2", label: "AV2", completed: true },
        { key: "AV3", label: "AV3", completed: true },
        { key: "AV4", label: "AV4", completed: false },
      ],
    });
    expect(res.gdtcCompleted).toBe(true);
    expect(res.gdqpCompleted).toBe(false);
  });

  it("evaluates GDTC/GDQP by normalized Vietnamese name and P letter", () => {
    const res = evaluateGraduationMilestones({
      transcriptCourses: [
        { maMonHoc: "X1", tenMonHoc: "Giáo dục thể chất 1", diemChu: "P" },
        { maMonHoc: "X2", tenMonHoc: "Giáo dục quốc phòng và an ninh", diemSo: 6.5 },
        { maMonHoc: "LA1009", tenMonHoc: "Anh văn 4", diemSo: 7.0, diemDat: "1" },
      ],
    });
    expect(res.gdtcCompleted).toBe(true);
    expect(res.gdqpCompleted).toBe(true);
    expect(res.englishCourses.items.find((i) => i.key === "AV4")?.completed).toBe(true);
  });

  it("evaluates generalBlockCompleted from ctdtBlocks", () => {
    expect(
      evaluateGraduationMilestones({
        ctdtBlocks: [
          { name: "Kiến thức đại cương", completed: true },
          { name: "Toán và Khoa học tự nhiên", completed: true },
          { name: "Chuyên ngành", completed: false },
        ],
      }).generalBlockCompleted
    ).toBe(true);

    expect(
      evaluateGraduationMilestones({
        ctdtBlocks: [
          { name: "Đại cương", completed: true },
          { name: "Toán ứng dụng", completed: false },
        ],
      }).generalBlockCompleted
    ).toBe(false);

    expect(
      evaluateGraduationMilestones({
        ctdtBlocks: [{ name: "Chuyên ngành", completed: false }],
      }).generalBlockCompleted
    ).toBeNull();

    // Non-math blocks containing "toan" must NOT match as general education blocks
    expect(
      evaluateGraduationMilestones({
        ctdtBlocks: [
          { name: "An toàn thông tin", completed: false },
          { name: "An toàn lao động", completed: false },
          { name: "Kế toán", completed: false },
          { name: "Tính toán khoa học", completed: false },
        ],
      }).generalBlockCompleted
    ).toBeNull();

    expect(
      evaluateGraduationMilestones({
        ctdtBlocks: [
          { name: "Kiến thức đại cương", completed: true },
          { name: "Toán cao cấp", completed: true },
          { name: "An toàn thông tin", completed: false },
          { name: "Kế toán", completed: false },
        ],
      }).generalBlockCompleted
    ).toBe(true);
  });

  it("determines requiresMosExcel by program and admission cohort", () => {
    expect(evaluateGraduationMilestones({ profile: { mssv: "2250001" } }).requiresMosExcel).toBe(false);
    expect(evaluateGraduationMilestones({ profile: { mssv: "2350001" } }).requiresMosExcel).toBe(true);
    expect(
      evaluateGraduationMilestones({
        profile: { mssv: "2310001", programName: "Chương trình Tiên tiến" },
      }).requiresMosExcel
    ).toBe(true);
    expect(
      evaluateGraduationMilestones({
        profile: { mssv: "2410001", programName: "Chuyển tiếp quốc tế" },
      }).requiresMosExcel
    ).toBe(true);
    expect(
      evaluateGraduationMilestones({
        profile: { mssv: "2310001", programName: "Định hướng Nhật Bản" },
      }).requiresMosExcel
    ).toBe(false);
    expect(
      evaluateGraduationMilestones({
        profile: { mssv: "2410001", programName: "Định hướng Nhật Bản" },
      }).requiresMosExcel
    ).toBe(true);
    expect(evaluateGraduationMilestones({ profile: { mssv: "2510001" } }).requiresMosExcel).toBe(false);
  });

  it("evaluates socialWorkStatus and languageStandardShort for live vs null socialWork", () => {
    const at8 = evaluateGraduationMilestones({
      profile: { mssv: "2310001", programName: "Khoa học Máy tính" },
      socialWork: { totalDays: 8, activityCount: 5 },
    });
    expect(at8.languageStandardShort).toBe("TOEIC 600 L&R + 200 S&W");
    expect(at8.socialWorkStatus).toEqual({
      available: true,
      totalDays: 8,
      activityCount: 5,
      graduationTarget: 15,
      thesisTargetHk261: 10,
      thesisTargetFromHk262: 12,
      meetsGraduation: false,
      meetsThesisHk261: false,
      meetsThesisFromHk262: false,
      daysShortGraduation: 7,
      daysShortThesisHk261: 2,
    });

    const at115 = evaluateGraduationMilestones({
      profile: { mssv: "2310001" },
      socialWork: { totalDays: 11.5, activityCount: 7 },
    });
    expect(at115.socialWorkStatus).toMatchObject({
      available: true,
      totalDays: 11.5,
      meetsGraduation: false,
      meetsThesisHk261: true,
      meetsThesisFromHk262: false,
      daysShortGraduation: 3.5,
      daysShortThesisHk261: 0,
    });

    const at155 = evaluateGraduationMilestones({
      profile: { mssv: "2310001" },
      socialWork: { totalDays: 15.5, activityCount: 10 },
    });
    expect(at155.socialWorkStatus).toMatchObject({
      available: true,
      totalDays: 15.5,
      meetsGraduation: true,
      meetsThesisHk261: true,
      meetsThesisFromHk262: true,
      daysShortGraduation: 0,
      daysShortThesisHk261: 0,
    });

    const offline = evaluateGraduationMilestones({
      profile: { mssv: "2310001" },
      socialWork: null,
    });
    expect(offline.socialWorkStatus).toEqual({
      available: false,
      totalDays: null,
      activityCount: 0,
      graduationTarget: 15,
      thesisTargetHk261: 10,
      thesisTargetFromHk262: 12,
      meetsGraduation: false,
      meetsThesisHk261: false,
      meetsThesisFromHk262: false,
      daysShortGraduation: 15,
      daysShortThesisHk261: 10,
    });
  });
});
