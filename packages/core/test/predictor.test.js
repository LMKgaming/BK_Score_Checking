import { describe, it, expect } from "vitest";
import {
  calculateExactGpa,
  predictHonors,
  rankRetakeCandidates,
  simulateScenario,
  buildAutoPlannedCourses,
} from "../src/index.js";

describe("predictHonors", () => {
  it("evaluates real-world 3.4750 / 100 TC with 20 TC remaining under 2-decimal thresholds", () => {
    const summary = {
      gpa4Exact: 3.475,
      totalGradePoints4: 347.5,
      gradedCredits: 100,
      exemptCredits: 8,
      earnedCredits: 108,
      requiredCredits: 128,
      remainingCredits: 20,
      retakeCredits: 0,
      exceedsRetakeLimit: false,
    };

    const predictions = predictHonors(summary);
    const exc = predictions.find((t) => t.key === "excellent");
    const vgood = predictions.find((t) => t.key === "very_good");
    const good = predictions.find((t) => t.key === "good");
    const avg = predictions.find((t) => t.key === "average");

    expect(exc.rawThreshold).toBe(3.595);
    expect(exc.displayThreshold).toBe(3.6);
    expect(exc.status).toBe("impossible_without_retake");
    expect(exc.maxAchievableGpa4).toBeCloseTo(3.5625, 4);
    expect(exc.deficitGradePoints).toBeCloseTo(3.9, 4);
    expect(exc.retakeHint).toContain("cải thiện");

    expect(vgood.status).toBe("achievable");
    expect(vgood.requiredAvgGpa4).toBeCloseTo(1.795, 3);

    expect(good.status).toBe("guaranteed");
    expect(avg.status).toBe("guaranteed");
  });

  it("enforces exact 2-decimal rounding boundary (3.5949 vs 3.5950)", () => {
    const below = predictHonors({
      gpa4Exact: 3.5949,
      totalGradePoints4: 359.49,
      gradedCredits: 100,
      remainingCredits: 0,
      requiredCredits: 100,
      exceedsRetakeLimit: false,
    });
    const at = predictHonors({
      gpa4Exact: 3.595,
      totalGradePoints4: 359.5,
      gradedCredits: 100,
      remainingCredits: 0,
      requiredCredits: 100,
      exceedsRetakeLimit: false,
    });

    expect(below.find((t) => t.key === "excellent").status).toBe("impossible_without_retake");
    expect(at.find((t) => t.key === "excellent").status).toBe("guaranteed");
  });

  it("handles remainingCredits === 0 without division by zero or NaN", () => {
    const preds = predictHonors({
      gpa4Exact: 3.25,
      totalGradePoints4: 390,
      gradedCredits: 120,
      remainingCredits: 0,
      requiredCredits: 120,
      exceedsRetakeLimit: false,
    });
    for (const p of preds) {
      expect(Number.isFinite(p.maxAchievableGpa4)).toBe(true);
      expect(Number.isFinite(p.minAchievableGpa4)).toBe(true);
    }
    expect(preds.find((t) => t.key === "excellent").status).toBe("impossible_without_retake");
    expect(preds.find((t) => t.key === "very_good").status).toBe("guaranteed");
  });

  it("sets demotionWarning on Xuất sắc and Giỏi when retake ratio exceeds 5%", () => {
    const preds = predictHonors({
      gpa4Exact: 3.65,
      totalGradePoints4: 365,
      gradedCredits: 100,
      remainingCredits: 20,
      requiredCredits: 128,
      exceedsRetakeLimit: true,
    });
    expect(preds.find((t) => t.key === "excellent").demotionWarning).toBe(true);
    expect(preds.find((t) => t.key === "very_good").demotionWarning).toBe(true);
    expect(preds.find((t) => t.key === "good").demotionWarning).toBe(false);
  });
});

describe("rankRetakeCandidates & simulateScenario", () => {
  const baseCourses = [
    { maMonHoc: "CS101", tenMonHoc: "A course", soTinChi: 4, diemSo: 9.0, diemChu: "A", gpa4: 4.0 },
    { maMonHoc: "CS102", tenMonHoc: "B course", soTinChi: 3, diemSo: 7.5, diemChu: "B", gpa4: 3.0 },
    { maMonHoc: "CS103", tenMonHoc: "C+ course", soTinChi: 4, diemSo: 6.6, diemChu: "C+", gpa4: 2.5 },
  ];

  it("ranks retake candidates by maximum GPA point gain descending", () => {
    const ranked = rankRetakeCandidates(baseCourses);
    expect(ranked).toHaveLength(2);
    expect(ranked[0].course.maMonHoc).toBe("CS103");
    expect(ranked[0].maxGainPoints4).toBeCloseTo(6.0, 4); // (4.0 - 2.5) * 4
    expect(ranked[1].course.maMonHoc).toBe("CS102");
    expect(ranked[1].maxGainPoints4).toBeCloseTo(3.0, 4); // (4.0 - 3.0) * 3
  });

  it("simulates planned courses and grade improvement WITHOUT triggering 5% retake penalty", () => {
    const baseSummary = calculateExactGpa(baseCourses, { requiredCredits: 20 });
    const sim = simulateScenario(
      baseCourses,
      {
        plannedCourses: [{ id: "p1", name: "Luận văn", credits: 4, letter: "A" }],
        retakeOverrides: [
          { maMonHoc: "CS103", targetLetter: "A" }, // passed C+ -> A is học cải thiện, NOT học lại!
        ],
      },
      20,
      0,
      0,
      0
    );

    // Base: (16 + 9 + 10) / 11 = 35 / 11 = 3.1818
    // Sim: (16 + 9 + 16 + 16) / 15 = 57 / 15 = 3.8
    expect(baseSummary.gpa4Exact).toBeCloseTo(35 / 11, 4);
    expect(sim.summary.gradedCredits).toBe(15);
    expect(sim.summary.gpa4Exact).toBeCloseTo(3.8, 4);
    expect(sim.deltaGpa4).toBeCloseTo(3.8 - baseSummary.gpa4Exact, 4);
    expect(sim.summary.retakeCredits).toBe(0);
    expect(sim.summary.improvementCredits).toBe(4);
    expect(sim.summary.exceedsRetakeLimit).toBe(false);
    expect(sim.predictions.find((t) => t.key === "excellent").demotionWarning).toBe(false);
  });

  it("triggers 5% retake demotion warning when simulating retaking a failed F course", () => {
    const withFailed = [
      ...baseCourses,
      { maMonHoc: "CS104", tenMonHoc: "F course", soTinChi: 4, diemSo: 2.0, diemChu: "F", gpa4: 0.0, isRetake: false },
    ];
    const sim = simulateScenario(
      withFailed,
      {
        plannedCourses: [{ id: "p1", name: "Luận văn", credits: 4, letter: "A" }],
        retakeOverrides: [{ maMonHoc: "CS104", targetLetter: "A" }], // 4/20 = 20% > 5%
      },
      20,
      0,
      0,
      0
    );

    expect(sim.summary.retakeCredits).toBe(4);
    expect(sim.summary.improvementCredits).toBe(0);
    expect(sim.summary.exceedsRetakeLimit).toBe(true);
    expect(sim.summary.failedCredits).toBe(0);
    expect(sim.summary.earnedCredits).toBe(19);
    expect(sim.predictions.find((t) => t.key === "excellent").demotionWarning).toBe(true);
    expect(sim.predictions.find((t) => t.key === "very_good").demotionWarning).toBe(true);
  });

  it("keeps unpassed F course out of earnedCredits in simulation until passed on retake", () => {
    const withFailed = [
      ...baseCourses,
      { maMonHoc: "CS104", tenMonHoc: "F course", soTinChi: 4, diemSo: 2.0, diemChu: "F", gpa4: 0.0, isRetake: false },
    ];
    const baseSim = simulateScenario(withFailed, {}, 20, 0, 0, 0);
    expect(baseSim.summary.gradedCredits).toBe(15);
    expect(baseSim.summary.passedGradedCredits).toBe(11);
    expect(baseSim.summary.failedCredits).toBe(4);
    expect(baseSim.summary.earnedCredits).toBe(11);

    const passSim = simulateScenario(
      withFailed,
      { retakeOverrides: [{ maMonHoc: "CS104", targetLetter: "B" }] },
      20,
      0,
      0,
      0
    );
    expect(passSim.summary.failedCredits).toBe(0);
    expect(passSim.summary.earnedCredits).toBe(15);
  });

  it("replaces score even when simulated target is LOWER per TB 436/TB-ĐHBK latest-attempt rule", () => {
    const sim = simulateScenario(
      baseCourses,
      {
        plannedCourses: [],
        retakeOverrides: [{ maMonHoc: "CS101", targetLetter: "B" }], // A (4.0) -> B (3.0) drops GPA
      },
      20,
      0,
      0,
      0
    );
    // Base: (16 + 9 + 10) / 11 = 35 / 11
    // Sim: (12 + 9 + 10) / 11 = 31 / 11
    expect(sim.summary.gpa4Exact).toBeCloseTo(31 / 11, 4);
    expect(sim.deltaGpa4).toBeLessThan(0);
    expect(sim.summary.retakeCredits).toBe(0);
    expect(sim.summary.improvementCredits).toBe(4);
  });

  it("counts simulated improvement that scores F as học lại under TB 436/TB-ĐHBK", () => {
    const sim = simulateScenario(
      baseCourses,
      {
        plannedCourses: [],
        retakeOverrides: [{ maMonHoc: "CS102", targetLetter: "F" }], // B (3.0) -> F (0.0)
      },
      20,
      0,
      0,
      0
    );
    expect(sim.summary.retakeCredits).toBe(3);
    expect(sim.summary.exceedsRetakeLimit).toBe(true);
  });
});

describe("buildAutoPlannedCourses", () => {
  const sampleBlocks = [
    {
      id: "done",
      name: "Cơ sở ngành",
      completed: true,
      requiredCredits: 8,
      earnedCredits: 8,
      courses: [{ maMonHoc: "CS101", tenMonHoc: "LTCB", soTinChi: 4, passed: true }],
    },
    {
      id: "major",
      name: "Chuyên ngành",
      completed: false,
      requiredCredits: 12,
      earnedCredits: 6,
      courses: [
        { maMonHoc: "CS301", tenMonHoc: "Học máy", soTinChi: 3, passed: false, diemChu: "--" },
        { maMonHoc: "CS302", tenMonHoc: "An toàn mạng", soTinChi: 3, passed: false, diemChu: "--" },
        { maMonHoc: "CS303", tenMonHoc: "Môn dư", soTinChi: 3, passed: false, diemChu: "--" },
        { maMonHoc: "CS299", tenMonHoc: "Môn đã rớt", soTinChi: 3, passed: false, diemChu: "F" },
      ],
    },
    {
      id: "elec",
      name: "Tự chọn tự do",
      completed: false,
      requiredCredits: 9,
      earnedCredits: 3,
      courses: [
        { maMonHoc: "EL101", tenMonHoc: "Kỹ năng mềm", soTinChi: 2, passed: false, diemChu: "--" },
      ],
    },
  ];

  it("auto-fills required courses and adds placeholder slots to match exact missing credits", () => {
    const added = buildAutoPlannedCourses(sampleBlocks, {
      failedCourseCodes: new Set(["CS299"]),
      defaultLetter: "B+",
    });

    // Major needs 6 TC -> CS301 (3) + CS302 (3); skips CS299 (failed) & stops before CS303
    const majorItems = added.filter((x) => x.blockId === "major");
    expect(majorItems.map((x) => x.code)).toEqual(["CS301", "CS302"]);
    expect(majorItems.every((x) => x.letter === "B+")).toBe(true);

    // Elec needs 6 TC -> EL101 (2) + placeholder (4)
    const elecItems = added.filter((x) => x.blockId === "elec");
    expect(elecItems).toHaveLength(2);
    expect(elecItems[0].code).toBe("EL101");
    expect(elecItems[1].isPlaceholder).toBe(true);
    expect(elecItems[1].credits).toBe(4);
    expect(elecItems[1].name).toContain("Tự chọn tự do");
  });

  it("is idempotent when existingPlanned already covers missing courses/credits", () => {
    const first = buildAutoPlannedCourses(sampleBlocks, {
      failedCourseCodes: new Set(["CS299"]),
    });
    const second = buildAutoPlannedCourses(sampleBlocks, {
      existingPlanned: first,
      failedCourseCodes: new Set(["CS299"]),
    });
    expect(second).toEqual([]);
  });

  it("supports filtering auto-fill to a single blockId", () => {
    const onlyMajor = buildAutoPlannedCourses(sampleBlocks, { blockId: "major" });
    expect(onlyMajor.every((x) => x.blockId === "major")).toBe(true);
    expect(onlyMajor.reduce((sum, x) => sum + x.credits, 0)).toBe(6);
  });
});
