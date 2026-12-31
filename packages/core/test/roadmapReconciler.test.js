import { describe, it, expect } from "vitest";
import {
  buildPlannedBaseSummary,
  calculateExactGpa,
  evaluateRoadmapScenario,
  reconcileRoadmapWithTranscript,
} from "../src/index.js";

describe("reconcileRoadmapWithTranscript", () => {
  it("returns hasReconcilableSemesters: false when no roadmap semester overlaps transcript", () => {
    const transcriptCourses = [
      { maHocKy: "20251", maMonHoc: "CO1001", tenMonHoc: "Nhập môn", soTinChi: 3, diemSo: 8.8, diemChu: "A", diemDat: "1" },
    ];
    const baseSummary = calculateExactGpa(transcriptCourses, { sotctl: "3/128" });
    const result = reconcileRoadmapWithTranscript({
      semesters: [
        { semCode: "20262", courses: [{ code: "CO2002", credits: 3, letter: "A" }], retakes: [] },
        { semCode: "20261", courses: [{ code: "CO2001", credits: 3, letter: "B+" }], retakes: [] },
      ],
      transcriptCourses,
      baseSummary,
      profile: { mssv: "2510001" },
    });

    expect(result.hasReconcilableSemesters).toBe(false);
    expect(result.overallStatus).toBe("none");
    expect(result.reconciledSemesters).toEqual([]);
    expect(result.settledSemesters.map((s) => s.semCode)).toEqual(["20261", "20262"]);
    expect(result.suggestions).toEqual([]);
  });

  it("handles partially graded semesters by keeping pending and audit courses in settledSemesters", () => {
    const transcriptCourses = [
      { maHocKy: "20251", maMonHoc: "CO1001", tenMonHoc: "Môn nền", soTinChi: 12, diemSo: 8.0, diemChu: "B+", diemDat: "1" },
      { maHocKy: "20252", maMonHoc: "CO2001", tenMonHoc: "Môn 1", soTinChi: 3, diemSo: 8.8, diemChu: "A", diemDat: "1" },
      { maHocKy: "20252", maMonHoc: "CO2002", tenMonHoc: "Môn 2", soTinChi: 3, diemSo: 9.0, diemChu: "A", diemDat: "1" },
      { maHocKy: "20252", maMonHoc: "CO2003", tenMonHoc: "Môn 3", soTinChi: 3, diemSo: 8.6, diemChu: "A", diemDat: "1" },
    ];
    const baseSummary = calculateExactGpa(transcriptCourses, { sotctl: "21/120" });
    const result = reconcileRoadmapWithTranscript({
      semesters: [
        {
          semCode: "20252",
          courses: [
            { code: "CO2001", credits: 3, letter: "B" },
            { code: "CO2002", credits: 3, letter: "B" },
            { code: "CO2003", credits: 3, letter: "B+" },
            { code: "CO2004", name: "Chưa có điểm", credits: 4, letter: "B+" },
            { code: "PE1001", name: "Giáo dục thể chất", credits: 1, letter: "A", isAudit: true },
          ],
          retakes: [],
        },
      ],
      transcriptCourses,
      baseSummary,
      profile: { mssv: "2410001" },
    });

    expect(result.hasReconcilableSemesters).toBe(true);
    expect(result.overallStatus).toBe("exceeded");
    expect(result.reconciledSemesters).toHaveLength(1);
    const rSem = result.reconciledSemesters[0];
    expect(rSem.isPartiallyGraded).toBe(true);
    expect(rSem.isFullyGraded).toBe(false);
    expect(rSem.counts.exceeded).toBe(3);
    expect(rSem.counts.pending).toBe(1);

    expect(result.settledSemesters).toHaveLength(1);
    expect(result.settledSemesters[0].courses.map((c) => c.code)).toEqual(["CO2004", "PE1001"]);
    expect(result.settledSemesters[0].courses[1].isAudit).toBe(true);
  });

  it("settles exceeded and met semesters cleanly and drops completed semester", () => {
    const transcriptCourses = [
      { maHocKy: "20251", maMonHoc: "CO1001", tenMonHoc: "Môn 1", soTinChi: 12, diemSo: 7.5, diemChu: "B", diemDat: "1" },
      { maHocKy: "20252", maMonHoc: "CO2001", tenMonHoc: "Môn 2", soTinChi: 4, diemSo: 8.8, diemChu: "A", diemDat: "1" },
    ];
    const baseSummary = calculateExactGpa(transcriptCourses, { sotctl: "16/120" });

    const metResult = reconcileRoadmapWithTranscript({
      semesters: [
        { semCode: "20252", courses: [{ code: "CO2001", credits: 4, letter: "A" }], retakes: [] },
        { semCode: "20261", courses: [{ code: "CO3001", credits: 4, letter: "A" }], retakes: [] },
      ],
      transcriptCourses,
      baseSummary,
      profile: { mssv: "2410001" },
    });
    expect(metResult.overallStatus).toBe("met");
    expect(metResult.totalDeltaPoints4).toBe(0);
    expect(metResult.settledSemesters.map((s) => s.semCode)).toEqual(["20261"]);
    expect(metResult.suggestions.map((s) => s.id)).toEqual(["settle_clean"]);

    const exceededResult = reconcileRoadmapWithTranscript({
      semesters: [
        { semCode: "20252", courses: [{ code: "CO2001", credits: 4, letter: "B" }], retakes: [] },
        { semCode: "20261", courses: [{ code: "CO3001", credits: 4, letter: "A" }], retakes: [] },
      ],
      transcriptCourses,
      baseSummary,
      profile: { mssv: "2410001" },
    });
    expect(exceededResult.overallStatus).toBe("exceeded");
    expect(exceededResult.totalDeltaPoints4).toBe(4);
    expect(exceededResult.settledSemesters.map((s) => s.semCode)).toEqual(["20261"]);
    expect(exceededResult.suggestions[0].id).toBe("settle_clean");
  });

  it("computes requiredFutureGpa4 and generates boost_future_grades & optimize_retakes when below target", () => {
    const transcriptCourses = [
      { maHocKy: "20241", maMonHoc: "M1", tenMonHoc: "Môn 1", soTinChi: 15, diemSo: 8.8, diemChu: "A", diemDat: "1" },
      { maHocKy: "20242", maMonHoc: "M2", tenMonHoc: "Môn 2", soTinChi: 15, diemSo: 7.5, diemChu: "B", diemDat: "1" },
      { maHocKy: "20251", maMonHoc: "M3", tenMonHoc: "Môn 3", soTinChi: 10, diemSo: 5.8, diemChu: "C", diemDat: "1" },
      { maHocKy: "20251", maMonHoc: "M4", tenMonHoc: "Môn 4", soTinChi: 5, diemSo: 8.8, diemChu: "A", diemDat: "1" },
      // 20252 actual dropped from planned A to C+/B
      { maHocKy: "20252", maMonHoc: "M5", tenMonHoc: "Môn 5", soTinChi: 5, diemSo: 6.7, diemChu: "C+", diemDat: "1" },
      { maHocKy: "20252", maMonHoc: "M6", tenMonHoc: "Môn 6", soTinChi: 5, diemSo: 7.4, diemChu: "B", diemDat: "1" },
      { maHocKy: "20252", maMonHoc: "M7", tenMonHoc: "Môn 7", soTinChi: 5, diemSo: 7.5, diemChu: "B", diemDat: "1" },
    ];
    const baseSummary = calculateExactGpa(transcriptCourses, { sotctl: "60/75" });
    const result = reconcileRoadmapWithTranscript({
      semesters: [
        {
          semCode: "20252",
          courses: [
            { code: "M5", credits: 5, letter: "A" },
            { code: "M6", credits: 5, letter: "A" },
            { code: "M7", credits: 5, letter: "A" },
          ],
          retakes: [],
        },
        {
          semCode: "20261",
          courses: [
            { code: "M8", credits: 5, letter: "B" },
            { code: "M9", credits: 5, letter: "B" },
            { code: "M10", credits: 5, letter: "B" },
          ],
          retakes: [],
        },
      ],
      transcriptCourses,
      baseSummary,
      profile: { mssv: "2410001" },
    });

    expect(result.overallStatus).toBe("below");
    expect(result.targetTier?.key).toBe("very_good");
    expect(result.stillMeetsTargetTier).toBe(false);
    expect(result.totalDeltaPoints4).toBe(-17.5);

    const boostSug = result.suggestions.find((s) => s.type === "boost_future_grades");
    expect(boostSug).toBeDefined();
    expect(boostSug.feasible).toBe(true);
    expect(boostSug.requiredFutureGpa4).toBeCloseTo(3.475, 3);
    expect(boostSug.recommendedLetter).toBe("B+");
    expect(boostSug.projectedGpa4Exact).toBeGreaterThanOrEqual(result.targetTier.rawThreshold);

    const optSug = result.suggestions.find((s) => s.type === "optimize_retakes");
    expect(optSug).toBeDefined();
    expect(optSug.feasible).toBe(true);
    expect(optSug.selectedCourses.length).toBeGreaterThan(0);
    expect(optSug.projectedGpa4Exact).toBeGreaterThanOrEqual(result.targetTier.rawThreshold);
  });

  it("schedules retakes for failed F course respecting <= 18 TC preferred cap and maxCreditsMain fallback", () => {
    const transcriptCourses = [
      { maHocKy: "20251", maMonHoc: "CO1001", tenMonHoc: "Môn 1", soTinChi: 15, diemSo: 8.8, diemChu: "A", diemDat: "1" },
      { maHocKy: "20252", maMonHoc: "CO2001", tenMonHoc: "Môn rớt 1", soTinChi: 3, diemSo: 2.0, diemChu: "F", diemDat: "0" },
      { maHocKy: "20252", maMonHoc: "CO2002", tenMonHoc: "Môn rớt 2", soTinChi: 4, diemSo: 2.5, diemChu: "F", diemDat: "0" },
    ];
    const baseSummary = calculateExactGpa(transcriptCourses, { sotctl: "15/120" });
    const result = reconcileRoadmapWithTranscript({
      semesters: [
        {
          semCode: "20252",
          courses: [
            { code: "CO2001", credits: 3, letter: "B+" },
            { code: "CO2002", credits: 4, letter: "B+" },
          ],
          retakes: [],
        },
        {
          semCode: "20261",
          courses: [{ code: "CO3001", credits: 16, letter: "A" }],
          retakes: [],
        },
        {
          semCode: "20262",
          courses: [{ code: "CO3002", credits: 14, letter: "A" }],
          retakes: [],
        },
      ],
      transcriptCourses,
      baseSummary,
      profile: { mssv: "2410001" },
    });

    expect(result.overallStatus).toBe("failed");
    expect(result.failedItems).toHaveLength(2);

    const retakeSug = result.suggestions.find((s) => s.type === "schedule_retakes");
    expect(retakeSug).toBeDefined();
    expect(retakeSug.feasible).toBe(true);

    // CO2001 (3 TC): 16 + 3 = 19 > 18 in 20261, fits 14 + 3 = 17 <= 18 in 20262!
    // CO2002 (4 TC): 16 + 4 = 20 > 18 in 20261 and 17 + 4 = 21 > 18 in 20262 -> fallback <= 25 picks 20261 (20 <= 25)
    const hk261 = retakeSug.nextSemesters.find((s) => s.semCode === "20261");
    const hk262 = retakeSug.nextSemesters.find((s) => s.semCode === "20262");
    expect(hk262.retakes.map((r) => r.code)).toEqual(["CO2001"]);
    expect(hk261.retakes.map((r) => r.code)).toEqual(["CO2002"]);
  });

  it("detects graduation course EE4337 scoring D+ in HK8 as failed and opens HK9 overdue with 45% tuition discount", () => {
    const ctdtBlocks = [
      {
        id: "grad",
        name: "Tốt nghiệp",
        isRequired: true,
        requiredCredits: 6,
        courses: [{ maMonHoc: "EE4337", tenMonHoc: "Đồ án tốt nghiệp", soTinChi: 6 }],
      },
    ];
    const transcriptCourses = [
      { maHocKy: "20221", maMonHoc: "EE1001", tenMonHoc: "Môn 1", soTinChi: 16, diemSo: 8.2, diemChu: "B+", diemDat: "1" },
      { maHocKy: "20222", maMonHoc: "EE1002", tenMonHoc: "Môn 2", soTinChi: 16, diemSo: 8.2, diemChu: "B+", diemDat: "1" },
      { maHocKy: "20231", maMonHoc: "EE2001", tenMonHoc: "Môn 3", soTinChi: 16, diemSo: 8.2, diemChu: "B+", diemDat: "1" },
      { maHocKy: "20232", maMonHoc: "EE2002", tenMonHoc: "Môn 4", soTinChi: 16, diemSo: 8.2, diemChu: "B+", diemDat: "1" },
      { maHocKy: "20241", maMonHoc: "EE3001", tenMonHoc: "Môn 5", soTinChi: 16, diemSo: 8.2, diemChu: "B+", diemDat: "1" },
      { maHocKy: "20242", maMonHoc: "EE3002", tenMonHoc: "Môn 6", soTinChi: 17, diemSo: 8.2, diemChu: "B+", diemDat: "1" },
      { maHocKy: "20251", maMonHoc: "EE4001", tenMonHoc: "Môn 7", soTinChi: 17, diemSo: 8.2, diemChu: "B+", diemDat: "1" },
      // HK8 graduation course D+ even though MyBK raw diemDat="1"
      { maHocKy: "20252", maMonHoc: "EE4337", tenMonHoc: "Đồ án tốt nghiệp", soTinChi: 6, diemSo: 5.2, diemChu: "D+", diemDat: "1" },
    ];
    const baseSummary = calculateExactGpa(transcriptCourses, { sotctl: "114/120" }, { ctdtBlocks });
    const result = reconcileRoadmapWithTranscript({
      semesters: [
        {
          semCode: "20252",
          courses: [{ code: "EE4337", name: "Đồ án tốt nghiệp", credits: 6, letter: "B+" }],
          retakes: [],
        },
      ],
      transcriptCourses,
      baseSummary,
      profile: { mssv: "2210001" },
      ctdtBlocks,
    });

    expect(result.overallStatus).toBe("failed");
    expect(result.failedItems).toHaveLength(1);
    expect(result.failedItems[0].code).toBe("EE4337");
    expect(result.failedItems[0].isGraduation).toBe(true);
    expect(result.failedItems[0].actualPassed).toBe(false);

    const retakeSug = result.suggestions.find((s) => s.type === "schedule_retakes");
    expect(retakeSug).toBeDefined();
    expect(retakeSug.endSemesterCode).toBe("20261");
    expect(retakeSug.willBeOverdue).toBe(true);
    expect(retakeSug.nextSemesters).toHaveLength(1);
    expect(retakeSug.nextSemesters[0].semCode).toBe("20261");
    expect(retakeSug.nextSemesters[0].retakes.map((r) => r.code)).toEqual(["EE4337"]);

    // Verify 45% low-credit discount on 6 TC in HK9
    const hk9Eval = evaluateRoadmapScenario({
      baseSummary,
      profile: { mssv: "2210001" },
      ctdtBlocks,
      transcriptCourses,
      semesters: retakeSug.nextSemesters,
    });
    expect(hk9Eval.semesters[0].tuition.discountRate).toBe(0.45);
    expect(retakeSug.totalTuition).toBe(hk9Eval.totalTuition);
  });

  it("honors earlyGrades only when mergeEarlyEnabled is true", () => {
    const transcriptCourses = [
      { maHocKy: "20251", maMonHoc: "CO1001", tenMonHoc: "Môn 1", soTinChi: 12, diemSo: 8.8, diemChu: "A", diemDat: "1" },
    ];
    const earlyGrades = [
      { maHocKy: "20252", maMonHoc: "CO2001", tenMonHoc: "Môn sớm", soTinChi: 4, totalGrade: 8.9, diemChu: "A" },
    ];
    const semesters = [
      { semCode: "20252", courses: [{ code: "CO2001", credits: 4, letter: "B" }], retakes: [] },
    ];

    const ignored = reconcileRoadmapWithTranscript({
      semesters,
      transcriptCourses,
      earlyGrades,
      mergeEarlyEnabled: false,
      baseSummary: calculateExactGpa(transcriptCourses, { sotctl: "12/120" }),
      profile: { mssv: "2410001" },
    });
    expect(ignored.hasReconcilableSemesters).toBe(false);

    const honored = reconcileRoadmapWithTranscript({
      semesters,
      transcriptCourses,
      earlyGrades,
      mergeEarlyEnabled: true,
      baseSummary: calculateExactGpa(transcriptCourses, { sotctl: "12/120" }, { earlyGrades }),
      profile: { mssv: "2410001" },
    });
    expect(honored.hasReconcilableSemesters).toBe(true);
    expect(honored.overallStatus).toBe("exceeded");
    expect(honored.settledSemesters).toEqual([]);
  });

  it("evaluateRoadmapScenario does not double-count completedMainSemCodes and emits already_completed_semester warning", () => {
    const transcriptCourses = [
      { maHocKy: "20241" },
      { maHocKy: "20242" },
      { maHocKy: "20251" },
    ];
    const baseSummary = {
      dedupedCourses: [
        { maMonHoc: "CO1001", tenMonHoc: "Môn 1", soTinChi: 15, diemChu: "A", diemSo: 8.8, gpa4: 4.0 },
      ],
      gradedCredits: 15,
      earnedCredits: 15,
      requiredCredits: 120,
    };

    const evaluated = evaluateRoadmapScenario({
      baseSummary,
      profile: { mssv: "2410001" },
      transcriptCourses,
      semesters: [
        { semCode: "20251", courses: [{ code: "CO2001", credits: 14, letter: "A" }] },
        { semCode: "20252", courses: [{ code: "CO2002", credits: 14, letter: "A" }] },
      ],
    });

    // 3 completed main semesters + 1 new main semester (20252); 20251 is NOT double-counted!
    expect(evaluated.completedMainSemesters).toBe(3);
    expect(evaluated.addedMainSemesters).toBe(1);
    expect(evaluated.totalMainSemestersProjected).toBe(4);
    expect(evaluated.semesters[0].warnings.some((w) => w.code === "already_completed_semester")).toBe(true);
    expect(evaluated.semesters[1].warnings.some((w) => w.code === "already_completed_semester")).toBe(false);
  });

  it("buildPlannedBaseSummary does not clear isRetake or retakeCredits when a failed graduation course (EE4337) is planned at D+", () => {
    const ctdtBlocks = [
      {
        id: "grad",
        name: "Tốt nghiệp",
        isRequired: true,
        requiredCredits: 6,
        courses: [{ maMonHoc: "EE4337", tenMonHoc: "Đồ án tốt nghiệp", soTinChi: 6 }],
      },
    ];
    const transcriptCourses = [
      { maHocKy: "20251", maMonHoc: "EE3001", tenMonHoc: "Môn nền", soTinChi: 14, diemSo: 8.2, diemChu: "B+", diemDat: "1" },
      { maHocKy: "20252", maMonHoc: "EE4337", tenMonHoc: "Đồ án tốt nghiệp", soTinChi: 6, diemSo: 2.5, diemChu: "F", diemDat: "0" },
    ];
    const baseSummary = calculateExactGpa(transcriptCourses, { sotctl: "14/120" }, { ctdtBlocks });
    expect(baseSummary.retakeCredits).toBe(6);
    expect(baseSummary.dedupedCourses.find((c) => c.maMonHoc === "EE4337")?.isRetake).toBe(true);

    const plannedDPlusSemesters = [
      {
        semCode: "20252",
        courses: [{ code: "EE4337", name: "Đồ án tốt nghiệp", credits: 6, letter: "D+", isGraduation: true }],
        retakes: [],
      },
    ];
    const reconciled = reconcileRoadmapWithTranscript({
      semesters: plannedDPlusSemesters,
      transcriptCourses,
      baseSummary,
      profile: { mssv: "2210001" },
      ctdtBlocks,
    });
    expect(reconciled.reconciledSemesters[0].items[0].isGraduation).toBe(true);
    expect(reconciled.reconciledSemesters[0].items[0].plannedLetter).toBe("D+");
    expect(reconciled.reconciledSemesters[0].items[0].actualPassed).toBe(false);

    const plannedBaseDPlus = buildPlannedBaseSummary(
      baseSummary,
      reconciled.reconciledSemesters,
      plannedDPlusSemesters
    );
    expect(plannedBaseDPlus.retakeCredits).toBe(6);
    expect(plannedBaseDPlus.dedupedCourses.find((c) => c.maMonHoc === "EE4337")?.isRetake).toBe(true);

    // Contrast: when planned at passing grade C, clearFailRetake clears isRetake and retakeCredits
    const reconciledC = reconcileRoadmapWithTranscript({
      semesters: [
        {
          semCode: "20252",
          courses: [{ code: "EE4337", name: "Đồ án tốt nghiệp", credits: 6, letter: "C", isGraduation: true }],
          retakes: [],
        },
      ],
      transcriptCourses,
      baseSummary,
      profile: { mssv: "2210001" },
      ctdtBlocks,
    });
    const plannedBaseC = buildPlannedBaseSummary(
      baseSummary,
      reconciledC.reconciledSemesters,
      [{ semCode: "20252", courses: [{ code: "EE4337", credits: 6, letter: "C", isGraduation: true }], retakes: [] }]
    );
    expect(plannedBaseC.retakeCredits).toBe(0);
    expect(plannedBaseC.dedupedCourses.find((c) => c.maMonHoc === "EE4337")?.isRetake).toBe(false);
  });

  it("does not emit bogus boost_future_grades suggestion when stillMeetsTargetTier is true", () => {
    const transcriptCourses = [
      { maHocKy: "20251", maMonHoc: "M1", tenMonHoc: "Nền", soTinChi: 90, diemSo: 9.0, diemChu: "A", diemDat: "1" },
      { maHocKy: "20261", maMonHoc: "CO3017", tenMonHoc: "KT", soTinChi: 3, diemSo: 8.3, diemChu: "B+", diemDat: "1" },
      { maHocKy: "20261", maMonHoc: "SP1037", tenMonHoc: "TTHCM", soTinChi: 2, diemSo: 7.7, diemChu: "B", diemDat: "1" },
    ];
    const baseSummary = calculateExactGpa(transcriptCourses, { sotctl: "95/101" });
    const result = reconcileRoadmapWithTranscript({
      semesters: [
        {
          semCode: "20261",
          courses: [
            { code: "CO3017", credits: 3, letter: "A" },
            { code: "SP1037", credits: 2, letter: "A" },
          ],
          retakes: [],
        },
        {
          semCode: "20262",
          courses: [
            { code: "CO4029", credits: 2, letter: "A" },
            { code: "CO4337", credits: 4, letter: "A" },
          ],
          retakes: [],
        },
      ],
      transcriptCourses,
      baseSummary,
      profile: { mssv: "2311593" },
      targetTierKey: "very_good",
    });

    expect(result.overallStatus).toBe("below");
    expect(result.stillMeetsTargetTier).toBe(true);
    expect(result.suggestions.find((s) => s.type === "boost_future_grades")).toBeUndefined();
    expect(result.suggestions.map((s) => s.id)).toEqual(["settle_clean"]);
  });

  it("runs optimize_retakes against settledEvaluation.finalSummary instead of current baseSummary", () => {
    // 114 TC, 400 pts4: 63*4 + 41*3 + 1*3.5 + 4*2.5 + 1*2.5 + 2*2 + 2*2.5 = 400
    const exactCourses = [
      { maHocKy: "20241", maMonHoc: "A1", tenMonHoc: "Core A", soTinChi: 63, diemSo: 9.0, diemChu: "A", diemDat: "1" },
      { maHocKy: "20242", maMonHoc: "B1", tenMonHoc: "Core B", soTinChi: 41, diemSo: 7.5, diemChu: "B", diemDat: "1" },
      { maHocKy: "20261", maMonHoc: "BP1", tenMonHoc: "Core B+", soTinChi: 1, diemSo: 8.2, diemChu: "B+", diemDat: "1" },
      { maHocKy: "20242", maMonHoc: "PH1003", tenMonHoc: "Vật lý 1", soTinChi: 4, diemSo: 6.7, diemChu: "C+", diemDat: "1" },
      { maHocKy: "20242", maMonHoc: "PH1007", tenMonHoc: "TN Vật lý", soTinChi: 1, diemSo: 6.5, diemChu: "C+", diemDat: "1" },
      { maHocKy: "20251", maMonHoc: "SP1035", tenMonHoc: "CNXHKH", soTinChi: 2, diemSo: 6.4, diemChu: "C", diemDat: "1" },
      { maHocKy: "20252", maMonHoc: "SP1039", tenMonHoc: "LSĐ", soTinChi: 2, diemSo: 6.7, diemChu: "C+", diemDat: "1" },
    ];
    const baseSummary = calculateExactGpa(exactCourses, { sotctl: "114/120" });
    const result = reconcileRoadmapWithTranscript({
      semesters: [
        { semCode: "20261", courses: [{ code: "BP1", credits: 1, letter: "A" }], retakes: [] },
        { semCode: "20262", courses: [{ code: "CO4029", credits: 2, letter: "A" }, { code: "CO4337", credits: 4, letter: "A" }], retakes: [] },
      ],
      transcriptCourses: exactCourses,
      baseSummary,
      profile: { mssv: "2311593" },
      targetTierKey: "excellent",
    });
    const optSug = result.suggestions.find((s) => s.type === "optimize_retakes");
    expect(optSug).toBeDefined();
    expect(optSug.totalCredits).toBe(5);
    expect(optSug.projectedGpa4Round2).toBe(3.6);
  });
});
