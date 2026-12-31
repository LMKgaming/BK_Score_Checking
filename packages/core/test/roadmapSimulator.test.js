import { describe, it, expect } from "vitest";
import {
  academicYearFromSem5,
  autoScheduleRoadmap,
  calculateExactGpa,
  compareScenarios,
  countCompletedMainSemesters,
  evaluateRoadmapScenario,
  formatSemesterLabel,
  nextSemesterCode,
  optimizeRetakeCombination,
  parseSemesterParts,
  scheduleImprovementsIntoRoadmap,
} from "../src/index.js";

describe("semester helper functions", () => {
  it("parses 5-digit and 3-digit codes and rejects invalid/BL", () => {
    expect(parseSemesterParts("20261")).toEqual({ year: 2026, term: 1, sem5: "20261" });
    expect(parseSemesterParts("263")).toEqual({ year: 2026, term: 3, sem5: "20263" });
    expect(parseSemesterParts("BL")).toBeNull();
    expect(parseSemesterParts("20269")).toBeNull();
    expect(parseSemesterParts("")).toBeNull();
  });

  it("maps sem5 to academic year, formats labels, and computes next semester", () => {
    expect(academicYearFromSem5("20261")).toBe("2026-2027");
    expect(academicYearFromSem5("20262")).toBe("2026-2027");
    expect(academicYearFromSem5("20263")).toBe("2026-2027");

    expect(formatSemesterLabel("20261")).toBe("HK1 2026–2027");
    expect(formatSemesterLabel("20263")).toBe("HK hè 2026–2027");

    expect(nextSemesterCode("20261")).toBe("20262");
    expect(nextSemesterCode("20262")).toBe("20271");
    expect(nextSemesterCode("20262", { includeSummer: true })).toBe("20263");
    expect(nextSemesterCode("20263")).toBe("20271");
  });

  it("counts distinct completed main semesters excluding summer and BL", () => {
    const count = countCompletedMainSemesters([
      { maHocKy: "20241" },
      { maHocKy: "241" },
      { maHocKy: "20242" },
      { maHocKy: "20243" },
      { maHocKy: "BL" },
      { maHocKy: "20251" },
    ]);
    expect(count).toBe(3);
  });
});

describe("autoScheduleRoadmap", () => {
  const ctdtBlocks = [
    {
      id: "major",
      name: "Chuyên ngành",
      requiredCredits: 18,
      earnedCredits: 0,
      completed: false,
      courses: [
        { maMonHoc: "CO3001", tenMonHoc: "Công nghệ phần mềm", soTinChi: 4 },
        { maMonHoc: "CO3005", tenMonHoc: "Nguyên lý ngôn ngữ", soTinChi: 4 },
        { maMonHoc: "CO3011", tenMonHoc: "Quản lý dự án", soTinChi: 4 },
        { maMonHoc: "CO3015", tenMonHoc: "Kiểm thử phần mềm", soTinChi: 4 },
        { maMonHoc: "CO3335", tenMonHoc: "Thực tập ngoài trường", soTinChi: 2 },
      ],
    },
    {
      id: "grad",
      name: "Tốt nghiệp",
      requiredCredits: 6,
      earnedCredits: 0,
      completed: false,
      courses: [{ maMonHoc: "CO4337", tenMonHoc: "Khóa luận tốt nghiệp", soTinChi: 6 }],
    },
  ];

  it("places failed retakes, summer internship before final main sem, and thesis in final main sem", () => {
    const baseSummary = {
      dedupedCourses: [
        {
          maMonHoc: "CO2001",
          tenMonHoc: "Kỹ năng chuyên nghiệp",
          soTinChi: 3,
          diemChu: "F",
          gpa4: 0,
          requiresMinC: false,
        },
      ],
    };

    const plan = autoScheduleRoadmap({
      ctdtBlocks,
      baseSummary,
      currentSemesterCode: "20261",
      defaultLetter: "A",
      targetMaxCredits: 18,
      includeSummer: true,
    });

    expect(plan.semesters.length).toBeGreaterThanOrEqual(3);
    const retakeItem = plan.semesters
      .flatMap((s) => s.retakes)
      .find((r) => r.maMonHoc === "CO2001");
    expect(retakeItem).toBeDefined();
    expect(retakeItem.isRetake).toBe(true);

    const summerSem = plan.semesters.find((s) => s.isSummer);
    expect(summerSem).toBeDefined();
    expect(summerSem.semCode).toBe("20263");
    expect(summerSem.courses.some((c) => c.isInternship)).toBe(true);

    const lastMain = [...plan.semesters].reverse().find((s) => !s.isSummer);
    expect(lastMain.courses.some((c) => c.isThesis)).toBe(true);
    expect(plan.semesters.indexOf(summerSem)).toBeLessThan(plan.semesters.indexOf(lastMain));
  });

  it("keeps internship in main semesters when includeSummer is false", () => {
    const plan = autoScheduleRoadmap({
      ctdtBlocks,
      baseSummary: { dedupedCourses: [] },
      currentSemesterCode: "20261",
      targetMaxCredits: 18,
      includeSummer: false,
    });
    expect(plan.semesters.some((s) => s.isSummer)).toBe(false);
    expect(plan.semesters.flatMap((s) => s.courses).some((c) => c.isInternship)).toBe(true);
  });

  it("does not double-count failed mandatory courses or emit spurious placeholders in uncompleted blocks", () => {
    const blocks = [
      {
        id: "core",
        name: "Cơ sở ngành",
        requiredCredits: 6,
        earnedCredits: 0,
        completed: false,
        courses: [
          { maMonHoc: "CO2001", tenMonHoc: "Kỹ năng chuyên nghiệp", soTinChi: 3, passed: false, diemChu: "F" },
          { maMonHoc: "CO2003", tenMonHoc: "Cấu trúc dữ liệu", soTinChi: 3, passed: false },
        ],
      },
    ];
    const baseSummary = {
      dedupedCourses: [
        { maMonHoc: "CO2001", tenMonHoc: "Kỹ năng chuyên nghiệp", soTinChi: 3, diemChu: "F", gpa4: 0 },
      ],
    };

    const plan = autoScheduleRoadmap({
      ctdtBlocks: blocks,
      baseSummary,
      currentSemesterCode: "20261",
      targetMaxCredits: 18,
    });

    const allRetakes = plan.semesters.flatMap((s) => s.retakes);
    const allCourses = plan.semesters.flatMap((s) => s.courses);
    expect(allRetakes.map((r) => r.maMonHoc)).toEqual(["CO2001"]);
    expect(allCourses.map((c) => c.maMonHoc)).toEqual(["CO2003"]);
    expect(allCourses.some((c) => c.isPlaceholder)).toBe(false);
    const totalCredits = [...allRetakes, ...allCourses].reduce((s, x) => s + x.credits, 0);
    expect(totalCredits).toBe(6);
  });
});

describe("evaluateRoadmapScenario", () => {
  it("rolls summer internship tuition into preceding HK2, enforces unlock gates, min-C, credit limits, TB436, overdue & gold medal", () => {
    const profile = { mssv: "2410001" }; // CQ 2024, planned 8, max 12
    const transcriptCourses = [
      { maHocKy: "20241" },
      { maHocKy: "20242" },
      { maHocKy: "20251" },
      { maHocKy: "20252" },
      { maHocKy: "20261" },
    ]; // 5 completed main semesters

    const baseSummary = {
      dedupedCourses: [
        {
          maMonHoc: "CO1001",
          tenMonHoc: "Nhập môn",
          soTinChi: 40,
          diemChu: "A",
          diemSo: 8.8,
          gpa4: 4.0,
        },
        {
          maMonHoc: "CO1002",
          tenMonHoc: "Cấu trúc rời rạc",
          soTinChi: 40,
          diemChu: "B",
          diemSo: 7.5,
          gpa4: 3.0,
        },
      ],
      gradedCredits: 80,
      earnedCredits: 80,
      exemptCredits: 0,
      requiredCredits: 120,
      retakeCredits: 0,
      improvementCredits: 0,
    };

    const evaluated = evaluateRoadmapScenario({
      baseSummary,
      profile,
      transcriptCourses,
      currentSemesterCode: "20261",
      semesters: [
        {
          semCode: "20262",
          courses: [{ code: "CO3001", name: "Môn A", credits: 15, letter: "A" }],
        },
        {
          semCode: "20263",
          isSummer: true,
          courses: [{ code: "CO3335", name: "Thực tập ngoài trường", credits: 2, letter: "A" }],
        },
        {
          semCode: "20271",
          courses: [
            { code: "CO3002", name: "Môn B", credits: 17, letter: "A" },
            { code: "CO4337", name: "Đồ án tốt nghiệp", credits: 6, letter: "D+" },
          ],
          retakes: [{ code: "CO1001", name: "Nhập môn", credits: 40, letter: "B" }],
        },
      ],
    });

    // Summer internship 2 TC rolled into 20262: 15 + 2 = 17 regular tuition credits (<=18 -> flat 15.75M)
    const hk2 = evaluated.semesters.find((s) => s.semCode === "20262");
    expect(hk2.rolledInInternshipCredits).toBe(2);
    expect(hk2.tuition.regularCredits).toBe(17);
    expect(hk2.tuition.totalTuition).toBe(15_750_000);

    const summer = evaluated.semesters.find((s) => s.semCode === "20263");
    expect(summer.tuition.summerInternshipCreditsToRoll).toBe(2);
    expect(summer.tuition.totalTuition).toBe(0);

    // 20271 has graduation course D+ -> min-C warning AND TB 436 lower grade warning
    const hk271 = evaluated.semesters.find((s) => s.semCode === "20271");
    expect(hk271.warnings.some((w) => w.code === "graduation_min_c")).toBe(true);
    expect(hk271.warnings.some((w) => w.code === "tb436_lower_grade")).toBe(true);

    // 5 + 2 = 7 main semesters (< 8 planned), has summer term -> gold medal ineligible
    expect(evaluated.totalMainSemestersProjected).toBe(7);
    expect(evaluated.semestersDelta).toBe(-1);
    expect(evaluated.hasSummerTerm).toBe(true);
    expect(evaluated.goldMedalEligible.eligible).toBe(false);
    expect(evaluated.hasRuleViolations).toBe(true);
    expect(evaluated.projectedTrendPoints.length).toBe(3);
  });

  it("warns on early graduation unlock gate violations, credit limits, and overdue tuition", () => {
    const profile = { mssv: "2410001" }; // CQ 2024, planned 8
    const transcriptCourses = [
      { maHocKy: "20241" },
      { maHocKy: "20242" },
      { maHocKy: "20251" },
      { maHocKy: "20252" },
      { maHocKy: "20261" },
      { maHocKy: "20262" },
      { maHocKy: "20271" },
    ]; // 7 completed main semesters

    const baseSummary = {
      dedupedCourses: [
        { maMonHoc: "MA1001", tenMonHoc: "Giải tích", soTinChi: 40, diemChu: "D", diemSo: 4.5, gpa4: 1.0 },
      ],
      gradedCredits: 40,
      earnedCredits: 40,
      requiredCredits: 120,
      retakeCredits: 0,
      improvementCredits: 0,
    };

    const evaluated = evaluateRoadmapScenario({
      baseSummary,
      profile,
      transcriptCourses,
      semesters: [
        {
          semCode: "20272", // 8th main sem
          courses: [
            { code: "CO4337", name: "Khóa luận tốt nghiệp", credits: 6, letter: "A" },
            { code: "CO2001", name: "Môn nặng", credits: 22, letter: "A" }, // total 28 > max 25
          ],
        },
        {
          semCode: "20281", // 9th main sem -> overdue!
          courses: [{ code: "CO2002", name: "Môn thêm", credits: 12, letter: "A" }],
        },
      ],
    });

    const sem8 = evaluated.semesters[0];
    expect(sem8.warnings.some((w) => w.code === "unlock_credits")).toBe(true);
    expect(sem8.warnings.some((w) => w.code === "unlock_gpa")).toBe(true);
    expect(sem8.warnings.some((w) => w.code === "over_max_credits")).toBe(true);

    const sem9 = evaluated.semesters[1];
    expect(sem9.isOverdue).toBe(true);
    expect(evaluated.isOverdue).toBe(true);
    expect(evaluated.semestersDelta).toBe(1);
    expect(evaluated.earlyGraduationAward).toBe(false);
    expect(evaluated.goldMedalEligible.eligible).toBe(false);
  });

  it("recognizes early graduation award and gold medal eligibility when on track", () => {
    const evaluated = evaluateRoadmapScenario({
      profile: { mssv: "2410001" },
      transcriptCourses: [
        { maHocKy: "20241" },
        { maHocKy: "20242" },
        { maHocKy: "20251" },
        { maHocKy: "20252" },
        { maHocKy: "20261" },
        { maHocKy: "20262" },
      ], // 6 completed
      baseSummary: {
        dedupedCourses: [
          { maMonHoc: "MA1", tenMonHoc: "Core", soTinChi: 110, diemChu: "A", diemSo: 9.0, gpa4: 4.0 },
        ],
        gradedCredits: 110,
        earnedCredits: 110,
        requiredCredits: 120,
        retakeCredits: 0,
        improvementCredits: 0,
      },
      semesters: [
        {
          semCode: "20271", // 7th main sem (< 8 planned!)
          courses: [{ code: "CO4337", name: "Khóa luận tốt nghiệp", credits: 10, letter: "A" }],
        },
      ],
    });

    expect(evaluated.finalSummary.remainingCredits).toBe(0);
    expect(evaluated.earlyGraduationAward).toBe(true);
    expect(evaluated.goldMedalEligible.eligible).toBe(true);
    expect(evaluated.goldMedalEligible.reasons).toEqual([]);
  });

  it("reports unmatched summer internship credits when preceding HK2 is absent", () => {
    const evaluated = evaluateRoadmapScenario({
      profile: { mssv: "2410001" },
      transcriptCourses: [],
      baseSummary: { requiredCredits: 120, gradedCredits: 0, earnedCredits: 0 },
      semesters: [
        {
          semCode: "20263",
          isSummer: true,
          courses: [{ code: "CO3335", name: "Thực tập ngoài trường", credits: 2, letter: "A" }],
        },
      ],
    });
    expect(evaluated.unmatchedInternshipCredits).toBe(2);
    expect(evaluated.semesters[0].warnings.some((w) => w.code === "unmatched_summer_internship")).toBe(true);
  });

  it("does not roll summer internship into an empty HK2 placeholder row", () => {
    const evaluated = evaluateRoadmapScenario({
      profile: { mssv: "2410001" },
      transcriptCourses: [],
      baseSummary: { requiredCredits: 120, gradedCredits: 0, earnedCredits: 0 },
      semesters: [
        { semCode: "20262", courses: [], retakes: [] },
        {
          semCode: "20263",
          isSummer: true,
          courses: [{ code: "CO3335", name: "Thực tập ngoài trường", credits: 2, letter: "A" }],
        },
      ],
    });
    const hk2 = evaluated.semesters.find((s) => s.semCode === "20262");
    const summer = evaluated.semesters.find((s) => s.semCode === "20263");
    expect(hk2.rolledInInternshipCredits).toBe(0);
    expect(hk2.tuition.totalTuition).toBe(0);
    expect(evaluated.unmatchedInternshipCredits).toBe(2);
    expect(summer.warnings.some((w) => w.code === "unmatched_summer_internship")).toBe(true);
  });

  it("disqualifies goldMedalEligible when remainingCredits > 0 and exposes hasPriorSummerTerm", () => {
    const evaluated = evaluateRoadmapScenario({
      profile: { mssv: "2410001" },
      transcriptCourses: [
        { maHocKy: "20241" },
        { maHocKy: "20242" },
        { maHocKy: "20243" },
      ],
      baseSummary: {
        dedupedCourses: [
          { maMonHoc: "MA1", tenMonHoc: "Core", soTinChi: 60, diemChu: "A", diemSo: 9.0, gpa4: 4.0 },
        ],
        gradedCredits: 60,
        earnedCredits: 60,
        requiredCredits: 120,
        retakeCredits: 0,
      },
      semesters: [
        {
          semCode: "20251",
          courses: [{ code: "MA2", name: "Core 2", credits: 15, letter: "A" }],
        },
      ],
    });
    expect(evaluated.finalSummary.remainingCredits).toBe(45);
    expect(evaluated.goldMedalEligible.eligible).toBe(false);
    expect(evaluated.goldMedalEligible.reasons.some((r) => r.includes("tín chỉ"))).toBe(true);
    expect(evaluated.hasPriorSummerTerm).toBe(true);
    expect(evaluated.hasSummerTerm).toBe(false);
  });
});

describe("optimizeRetakeCombination", () => {
  const baseSummary = {
    gradedCredits: 100,
    totalGradePoints4: 315, // 3.15 GPA, needs >= 319.5 for Giỏi (3.195) -> gain >= 4.5
    retakeCredits: 0,
    requiredCredits: 120,
    dedupedCourses: [
      { maMonHoc: "M1", tenMonHoc: "Môn 1", soTinChi: 3, diemChu: "C", gpa4: 2.0 }, // gain 6.0 in 3 TC
      { maMonHoc: "M2", tenMonHoc: "Môn 2", soTinChi: 4, diemChu: "B", gpa4: 3.0 }, // gain 4.0 in 4 TC
      { maMonHoc: "M3", tenMonHoc: "Môn 3", soTinChi: 3, diemChu: "F", gpa4: 0.0 }, // gain 12.0 in 3 TC (failed retake)
      { maMonHoc: "M4", tenMonHoc: "Môn 4", soTinChi: 2, diemChu: "C+", gpa4: 2.5 }, // gain 3.0 in 2 TC
    ],
  };

  it("picks minimum-credit combination, prefers fewer failed-retake credits on ties, and deducts free slots", () => {
    const res = optimizeRetakeCombination({
      baseSummary,
      targetTierKey: "very_good",
      targetLetter: "A",
      maxCredits: 18,
      freeSlotCredits: 2,
      tuitionConfig: { programType: "CQ", admissionYear: 2024 },
    });

    expect(res.achievable).toBe(true);
    // M1 (3 TC, gain 6.0, non-failed) ties M3 (3 TC, gain 12.0, failed retake) on credits=3,
    // so optimizer MUST prefer M1 (0 failed-retake credits)!
    expect(res.totalCredits).toBe(3);
    expect(res.selectedCourses.map((c) => c.maMonHoc)).toEqual(["M1"]);
    expect(res.retakeCreditsAdded).toBe(0);
    expect(res.improvementCreditsAdded).toBe(3);
    expect(res.projectedGpa4Exact).toBe(3.21);
    expect(res.freeSlotCreditsUsed).toBe(2);
    expect(res.paidCredits).toBe(1);
    expect(res.estimatedExtraTuition).toBe(930_000);
    expect(res.tb436Warning).toBe(true);
  });

  it("respects excludedCodes and maxCredits, returning unachievable when impossible", () => {
    const res = optimizeRetakeCombination({
      baseSummary,
      targetTierKey: "excellent",
      excludedCodes: ["M3"],
      targetLetter: "A",
      maxCredits: 6,
    });
    expect(res.achievable).toBe(false);
    expect(res.selectedCourses).toEqual([]);
  });

  it("excludes excludedSurplusElectiveCourses from optimization candidates", () => {
    const summaryWithSurplus = {
      ...baseSummary,
      excludedSurplusElectiveCourses: [{ maMonHoc: "M1" }],
    };
    const res = optimizeRetakeCombination({
      baseSummary: summaryWithSurplus,
      targetTierKey: "very_good",
      targetLetter: "A",
      maxCredits: 18,
    });
    expect(res.achievable).toBe(true);
    expect(res.selectedCourses.some((c) => c.maMonHoc === "M1")).toBe(false);
    // Without M1 (3 TC non-failed), next 3 TC option is M3 (failed retake)
    expect(res.selectedCourses.map((c) => c.maMonHoc)).toEqual(["M3"]);
  });

  it("derives projected tuition academicYear/term from semCode, normalizes invalid targetLetter, and guards null totalGradePoints4", () => {
    const res = optimizeRetakeCombination({
      baseSummary: {
        ...baseSummary,
        totalGradePoints4: null,
        gpa4Exact: 3.15,
      },
      targetTierKey: "very_good",
      targetLetter: "INVALID",
      maxCredits: 18,
      semCode: "20281",
      tuitionConfig: { programType: "CQ", admissionYear: 2025 },
    });
    expect(res.targetLetter).toBe("A");
    expect(res.achievable).toBe(true);
    expect(res.totalCredits).toBe(3);
    // CQ K25 2028-2029 projected creditRate = 1,050,000 VND/TC
    expect(res.estimatedExtraTuition).toBe(3 * 1_050_000);
    expect(res.tb436Warning).toBe(true);
  });

  it("generates multiple distinct options (min_credits, min_courses, safe_improvement, max_gpa_margin, alt) without duplicate signatures", () => {
    // base: 100 TC, 310 pts (3.10 GPA) -> Giỏi (3.195) needs gain >= 9.5
    const multiPoolSummary = {
      gradedCredits: 100,
      totalGradePoints4: 310,
      retakeCredits: 0,
      requiredCredits: 120,
      dedupedCourses: [
        { maMonHoc: "F1", tenMonHoc: "Học lại nhỏ", soTinChi: 2, diemChu: "F", gpa4: 0.0 }, // gain 8.0, density 4.0, retake 2
        { maMonHoc: "S1", tenMonHoc: "Cải thiện 1 TC", soTinChi: 1, diemChu: "C", gpa4: 2.0 }, // gain 2.0, density 2.0, retake 0
        { maMonHoc: "F_BIG", tenMonHoc: "Học lại lớn", soTinChi: 4, diemChu: "F", gpa4: 0.0 }, // gain 16.0, density 4.0, retake 4
        { maMonHoc: "M1", tenMonHoc: "Cải thiện D", soTinChi: 3, diemChu: "D", gpa4: 1.0 }, // gain 9.0, density 3.0, retake 0
      ],
    };

    const res = optimizeRetakeCombination({
      baseSummary: multiPoolSummary,
      targetTierKey: "very_good",
      targetLetter: "A",
      maxCredits: 18,
      maxOptions: 4,
    });

    expect(res.achievable).toBe(true);
    expect(res.options).toHaveLength(4);
    expect(res.options.map((o) => o.id)).toEqual([
      "min_credits",
      "min_courses",
      "safe_improvement",
      "max_gpa_margin",
    ]);

    // Option 0 (min_credits): F1 + S1 (3 TC, 2 courses) and matches top-level fields
    expect(res.options[0].totalCredits).toBe(3);
    expect(res.options[0].selectedCourses.map((c) => c.maMonHoc)).toEqual(["F1", "S1"]);
    expect(res.totalCredits).toBe(res.options[0].totalCredits);
    expect(res.selectedCourses).toEqual(res.options[0].selectedCourses);
    expect(res.projectedGpa4Exact).toBe(res.options[0].projectedGpa4Exact);

    // Option 1 (min_courses): F_BIG (1 course, 4 TC)
    expect(res.options[1].courseCount).toBe(1);
    expect(res.options[1].selectedCourses.map((c) => c.maMonHoc)).toEqual(["F_BIG"]);

    // Option 2 (safe_improvement): M1 + S1 (0 failed retake credits)
    expect(res.options[2].retakeCreditsAdded).toBe(0);
    expect(res.options[2].selectedCourses.map((c) => c.maMonHoc)).toEqual(["M1", "S1"]);

    // Option 3 (max_gpa_margin): uses up to +4 TC above min_credits (<= 7 TC) for higher GPA
    expect(res.options[3].totalCredits).toBeLessThanOrEqual(7);
    expect(res.options[3].projectedGpa4Exact).toBeGreaterThan(res.options[0].projectedGpa4Exact);

    // Deduplication: every option has a distinct sorted course-code signature
    const signatures = res.options.map((o) =>
      o.selectedCourses
        .map((c) => c.maMonHoc)
        .sort()
        .join("|")
    );
    expect(new Set(signatures).size).toBe(res.options.length);
  });

  it("respects maxOptions, excludedCodes, and maxCredits across generated options", () => {
    const res = optimizeRetakeCombination({
      baseSummary,
      targetTierKey: "very_good",
      excludedCodes: ["M3"],
      targetLetter: "A",
      maxCredits: 6,
      maxOptions: 2,
    });

    expect(res.achievable).toBe(true);
    expect(res.options.length).toBeLessThanOrEqual(2);
    for (const opt of res.options) {
      expect(opt.totalCredits).toBeLessThanOrEqual(6);
      expect(opt.selectedCourses.some((c) => c.maMonHoc === "M3")).toBe(false);
    }
  });

  it("returns empty options when already achieved or unachievable", () => {
    const already = optimizeRetakeCombination({
      baseSummary: { gradedCredits: 100, totalGradePoints4: 365, requiredCredits: 120, dedupedCourses: [] },
      targetTierKey: "very_good",
    });
    expect(already.achievable).toBe(true);
    expect(already.options).toEqual([]);

    const impossible = optimizeRetakeCombination({
      baseSummary,
      targetTierKey: "excellent",
      excludedCodes: ["M3"],
      maxCredits: 6,
    });
    expect(impossible.achievable).toBe(false);
    expect(impossible.options).toEqual([]);
  });

  it("breaks symmetry cleanly on 24 identical symmetric courses C(24,8) under 25ms", () => {
    const symmetricCourses = [
      ...Array.from({ length: 24 }, (_, idx) => ({
        maMonHoc: `SYM${String(idx + 1).padStart(2, "0")}`,
        tenMonHoc: `Môn đối xứng ${idx + 1}`,
        soTinChi: 3,
        diemSo: 7.5,
        diemChu: "B",
        maHocKy: "20241",
        diemDat: "1",
      })),
      ...Array.from({ length: 16 }, (_, idx) => ({
        maMonHoc: `ANC${String(idx + 1).padStart(2, "0")}`,
        tenMonHoc: `Môn neo ${idx + 1}`,
        soTinChi: 3,
        diemSo: 8.8,
        diemChu: "A",
        maHocKy: "20242",
        diemDat: "1",
      })),
    ];
    const baseSummarySymmetric = calculateExactGpa(symmetricCourses, { sotctl: "120/128" });

    const t0 = performance.now();
    const res = optimizeRetakeCombination({
      baseSummary: baseSummarySymmetric,
      targetTierKey: "excellent",
      targetLetter: "A",
      maxCredits: 25,
      maxOptions: 4,
    });
    const elapsedMs = performance.now() - t0;

    expect(res.achievable).toBe(true);
    expect(res.totalCredits).toBe(24);
    expect(res.options.length).toBeGreaterThanOrEqual(2);
    for (const opt of res.options) {
      expect(opt.projectedGpa4Round2).toBeGreaterThanOrEqual(3.6);
    }
    expect(elapsedMs).toBeLessThan(25);
  });
});

describe("compareScenarios", () => {
  it("computes deltas against baselineId (defaulting to first item)", () => {
    const compared = compareScenarios(
      [
        {
          id: "base",
          name: "Chuẩn",
          evaluated: {
            finalSummary: { gpa4Exact: 3.1, gpa4Round2: 3.1, exceedsRetakeLimit: false },
            endSemesterCode: "20272",
            totalMainSemestersProjected: 8,
            semestersDelta: 0,
            totalTuition: 30_000_000,
            hasRuleViolations: false,
          },
        },
        {
          id: "fast",
          name: "Sớm",
          evaluated: {
            finalSummary: { gpa4Exact: 3.35, gpa4Round2: 3.35, exceedsRetakeLimit: false },
            endSemesterCode: "20271",
            totalMainSemestersProjected: 7,
            semestersDelta: -1,
            totalTuition: 20_000_000,
            hasRuleViolations: true,
          },
        },
      ],
      "base"
    );

    expect(compared).toHaveLength(2);
    expect(compared[0].isBaseline).toBe(true);
    expect(compared[0].standing).toBe("Khá");
    expect(compared[0].deltaGpa4).toBe(0);
    expect(compared[1].isBaseline).toBe(false);
    expect(compared[1].standing).toBe("Giỏi");
    expect(compared[1].deltaGpa4).toBe(0.25);
    expect(compared[1].deltaTuition).toBe(-10_000_000);
    expect(compared[1].deltaMainSemesters).toBe(-1);
    expect(compared[1].hasRuleViolations).toBe(true);
  });

  it("uses exact displayThreshold for gpa4Round2 in getStandingLabel", () => {
    const compared = compareScenarios(
      [
        {
          id: "exact_359",
          name: "3.59",
          evaluated: {
            finalSummary: { gpa4Exact: 3.594, gpa4Round2: 3.59, exceedsRetakeLimit: false },
          },
        },
        {
          id: "exact_360",
          name: "3.60",
          evaluated: {
            finalSummary: { gpa4Exact: 3.595, gpa4Round2: 3.6, exceedsRetakeLimit: false },
          },
        },
      ],
      "exact_359"
    );
    expect(compared[0].standing).toBe("Giỏi");
    expect(compared[1].standing).toBe("Xuất sắc");
  });
});

describe("optimizeRetakeCombination with future credits & scheduleImprovementsIntoRoadmap", () => {
  it("factors futureCredits/futurePoints4 into total denominator and skips isPlanned courses from pool", () => {
    // 114 graded credits + 6 future A credits = 120 total credits; 400 + 24 = 424 points -> 3.5333
    // Threshold 3.595 * 120 = 431.4 -> need +7.4 points -> PH1003 (4tc, +6.0) + PH1007 (1tc, +1.5) = 5 TC -> 431.5/120 = 3.5958 -> 3.60!
    const baseSummary = {
      gradedCredits: 114,
      totalGradePoints4: 400,
      requiredCredits: 128,
      retakeCredits: 0,
      dedupedCourses: [
        { maMonHoc: "A_REST", tenMonHoc: "Other A", soTinChi: 105, diemChu: "A", gpa4: 4.0 },
        { maMonHoc: "PH1003", tenMonHoc: "Vật lý 1", soTinChi: 4, diemChu: "C+", gpa4: 2.5 },
        { maMonHoc: "PH1007", tenMonHoc: "TN Vật lý", soTinChi: 1, diemChu: "C+", gpa4: 2.5 },
        { maMonHoc: "SP1035", tenMonHoc: "CNXHKH", soTinChi: 2, diemChu: "C", gpa4: 2.0 },
        { maMonHoc: "SP1039", tenMonHoc: "Lịch sử Đảng", soTinChi: 2, diemChu: "C+", gpa4: 2.5 },
        { maMonHoc: "FUTURE_FAKE", tenMonHoc: "Môn dự kiến", soTinChi: 0, diemChu: "C", gpa4: 2.0, isPlanned: true },
      ],
    };

    // Wait: 105*4 + 4*2.5 + 1*2.5 + 2*2 + 2*2.5 = 420 + 10 + 2.5 + 4 + 5 = 441.5 (adjust A_REST so sum = 400)
    baseSummary.totalGradePoints4 = 400;
    const res = optimizeRetakeCombination({
      baseSummary,
      targetTierKey: "excellent",
      targetLetter: "A",
      maxCredits: 18,
      futureCredits: 6,
      futurePoints4: 24,
    });
    expect(res.achievable).toBe(true);
    expect(res.totalCredits).toBe(5);
    expect(res.projectedGpa4Exact).toBe(3.5958);
    expect(res.projectedGpa4Round2).toBe(3.6);
    expect(res.selectedCourses.map((c) => c.maMonHoc)).toEqual(["PH1003", "PH1007"]);
    expect(res.selectedCourses.some((c) => c.maMonHoc === "FUTURE_FAKE")).toBe(false);
  });

  it("schedules selected improvements into earliest semester with capacity and updates existing retakes", () => {
    const { semesters, targetSemCodes } = scheduleImprovementsIntoRoadmap(
      [
        {
          semCode: "20262",
          isSummer: false,
          courses: [{ id: "c1", code: "CO4337", name: "ĐATN", credits: 6, letter: "A" }],
          retakes: [{ id: "r0", code: "MT1003", name: "MT1003", credits: 4, letter: "B+" }],
        },
      ],
      [
        { maMonHoc: "MT1003", tenMonHoc: "Giải tích 1", soTinChi: 4, targetLetter: "A" },
        { maMonHoc: "PH1003", tenMonHoc: "Vật lý 1", soTinChi: 4, targetLetter: "A" },
      ],
      { profile: { mssv: "2311593" }, currentSemesterCode: "261" }
    );
    expect(targetSemCodes).toEqual(["20262"]);
    expect(semesters).toHaveLength(1);
    expect(semesters[0].retakes).toHaveLength(2);
    expect(semesters[0].retakes.find((r) => r.code === "MT1003").letter).toBe("A");
    expect(semesters[0].retakes.find((r) => r.code === "PH1003").letter).toBe("A");
  });
});
