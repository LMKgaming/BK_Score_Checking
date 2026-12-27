import { describe, it, expect } from "vitest";
import {
  LOW_CREDIT_DISCOUNTS,
  STANDARD_TUITION_CAP_CREDITS,
  TUITION_PROGRAMS,
  estimateSemesterTuition,
  getCourseTuitionCredits,
  getLowCreditDiscountRate,
  resolveTuitionRate,
} from "../src/index.js";

describe("tuitionRules constants & low-credit discounts (Bảng 1.2)", () => {
  it("exports STANDARD_TUITION_CAP_CREDITS = 18 and LOW_CREDIT_DISCOUNTS", () => {
    expect(STANDARD_TUITION_CAP_CREDITS).toBe(18);
    expect(LOW_CREDIT_DISCOUNTS).toBeDefined();
    expect(TUITION_PROGRAMS).toBeDefined();
  });

  it("computes exact discount rates by credit band", () => {
    expect(getLowCreditDiscountRate(-2)).toBe(1);
    expect(getLowCreditDiscountRate(0)).toBe(1);
    expect(getLowCreditDiscountRate(1)).toBe(0.45);
    expect(getLowCreditDiscountRate(6)).toBe(0.45);
    expect(getLowCreditDiscountRate(7)).toBe(0.30);
    expect(getLowCreditDiscountRate(9)).toBe(0.30);
    expect(getLowCreditDiscountRate(10)).toBe(0.15);
    expect(getLowCreditDiscountRate(12)).toBe(0.15);
    expect(getLowCreditDiscountRate(13)).toBe(0);
    expect(getLowCreditDiscountRate(18)).toBe(0);
    expect(getLowCreditDiscountRate(24)).toBe(0);
  });
});

describe("resolveTuitionRate (Bảng 3.1–3.6)", () => {
  it("resolves CQ (and aliases BANG_2, PFIEV, TAI_NANG) rates and multi-year projections", () => {
    for (const programType of ["CQ", "BANG_2", "PFIEV", "TAI_NANG"]) {
      const r = resolveTuitionRate({ programType, admissionYear: 2024 });
      expect(r.mode).toBe("flat");
      expect(r.programGroup).toBe("CQ");
      expect(r.flatPerSem).toBe(15_750_000);
      expect(r.creditRate).toBe(930_000);
      expect(r.auditRate).toBe(1_300_000);
      expect(r.capCredits).toBe(18);
      expect(r.isProjected).toBe(false);
    }

    const cs1 = resolveTuitionRate({
      programType: "CQ",
      admissionYear: 2024,
      auditCampus: "cs1",
    });
    expect(cs1.auditRate).toBe(1_670_000);

    // K23 clamps at 2026-2027 (31.5M)
    const k23Later = resolveTuitionRate({
      programType: "CQ",
      admissionYear: 2023,
      academicYear: "2028-2029",
    });
    expect(k23Later.flatPerSem).toBe(15_750_000);
    expect(k23Later.creditRate).toBe(930_000);

    // K24 2027-2028 -> 33M/yr -> 16.5M/HK, 930000 * (33/31.5) = 974,285.7 -> 970,000
    const k24_2728 = resolveTuitionRate({
      programType: "CQ",
      admissionYear: 2024,
      academicYear: "2027-2028",
    });
    expect(k24_2728.flatPerSem).toBe(16_500_000);
    expect(k24_2728.creditRate).toBe(970_000);
    expect(k24_2728.isProjected).toBe(true);

    // K25 2028-2029 -> 35.5M/yr -> 17.75M/HK, 930000 * (35.5/31.5) = 1,048,095 -> 1,050,000
    const k25_2829 = resolveTuitionRate({
      programType: "CQ",
      admissionYear: 2025,
      academicYear: "2028-2029",
    });
    expect(k25_2829.flatPerSem).toBe(17_750_000);
    expect(k25_2829.creditRate).toBe(1_050_000);

    // K26 / overdue 2029-2030 -> 37.5M/yr -> 18.75M/HK, 930000 * (37.5/31.5) = 1,107,142 -> 1,110,000
    const k26_2930 = resolveTuitionRate({
      programType: "CQ",
      admissionYear: 2026,
      academicYear: "2029-2030",
    });
    expect(k26_2930.flatPerSem).toBe(18_750_000);
    expect(k26_2930.creditRate).toBe(1_110_000);

    // Overdue K23 jumps to K26 projection
    const k23Overdue = resolveTuitionRate({
      programType: "CQ",
      admissionYear: 2023,
      academicYear: "2029-2030",
      isOverdue: true,
    });
    expect(k23Overdue.flatPerSem).toBe(18_750_000);
    expect(k23Overdue.creditRate).toBe(1_110_000);
    expect(k23Overdue.isOverdue).toBe(true);
  });

  it("resolves CTTA (and CTTT, CTQT) standard, K22 term split, K25 special, and K26 promo", () => {
    for (const programType of ["CTTA", "CTTT", "CTQT"]) {
      const r = resolveTuitionRate({ programType, admissionYear: 2023 });
      expect(r.programGroup).toBe("CTTA");
      expect(r.auditRate).toBe(3_370_000);
      expect(r.flatPerSem).toBe(40_000_000);
      expect(r.creditRate).toBe(2_470_000);
    }

    // K22 HK1 2026-2027 vs HK2 2026-2027
    const k22Term1 = resolveTuitionRate({
      programType: "CTTA",
      admissionYear: 2022,
      academicYear: "2026-2027",
      semesterTerm: 1,
    });
    expect(k22Term1.flatPerSem).toBe(40_000_000);
    expect(k22Term1.creditRate).toBe(2_470_000);

    const k22Term2 = resolveTuitionRate({
      programType: "CTTA",
      admissionYear: 2022,
      academicYear: "2026-2027",
      semesterTerm: 2,
    });
    expect(k22Term2.flatPerSem).toBe(44_000_000);
    expect(k22Term2.creditRate).toBe(2_810_000);

    // K23/K24 overdue jumps to 44M / 2.81M
    const k24Overdue = resolveTuitionRate({
      programType: "CTTA",
      admissionYear: 2024,
      academicYear: "2026-2027",
      isOverdue: true,
    });
    expect(k24Overdue.flatPerSem).toBe(44_000_000);
    expect(k24Overdue.creditRate).toBe(2_810_000);

    // K25 special variant
    const k25Special = resolveTuitionRate({
      programType: "CTTA",
      admissionYear: 2025,
      tuitionVariant: "ctta_k25_special",
      academicYear: "2026-2027",
    });
    expect(k25Special.flatPerSem).toBe(42_000_000);
    expect(k25Special.creditRate).toBe(2_680_000);

    const k25Special2728 = resolveTuitionRate({
      programType: "CTTA",
      admissionYear: 2025,
      tuitionVariant: "ctta_k25_special",
      academicYear: "2027-2028",
    });
    expect(k25Special2728.flatPerSem).toBe(44_000_000);
    expect(k25Special2728.creditRate).toBe(2_810_000);

    // K26 promo variant
    const k26Promo = resolveTuitionRate({
      programType: "CTTA",
      admissionYear: 2026,
      tuitionVariant: "ctta_k26_promo",
      academicYear: "2026-2027",
    });
    expect(k26Promo.flatPerSem).toBe(20_900_000);
    expect(k26Promo.creditRate).toBe(1_240_000);

    const k26Promo2728 = resolveTuitionRate({
      programType: "CTTA",
      admissionYear: 2026,
      tuitionVariant: "ctta_k26_promo",
      academicYear: "2027-2028",
    });
    expect(k26Promo2728.flatPerSem).toBe(47_000_000);
    expect(k26Promo2728.creditRate).toBe(3_000_000);
    expect(k26Promo2728.isProjected).toBe(true);

    const k26Promo2930 = resolveTuitionRate({
      programType: "CTTA",
      admissionYear: 2026,
      tuitionVariant: "ctta_k26_promo",
      academicYear: "2029-2030",
    });
    expect(k26Promo2930.flatPerSem).toBe(55_000_000);
    expect(k26Promo2930.creditRate).toBe(3_510_000);

    // K25 standard clamps at 2028-2029 (100M/yr -> 50M/HK) when not overdue
    const k25Clamp = resolveTuitionRate({
      programType: "CTTA",
      admissionYear: 2025,
      academicYear: "2029-2030",
      isOverdue: false,
    });
    expect(k25Clamp.flatPerSem).toBe(50_000_000);
  });

  it("resolves CTHNB (and CTNB) rates", () => {
    const k22Term1 = resolveTuitionRate({
      programType: "CTNB",
      admissionYear: 2022,
      academicYear: "2026-2027",
      semesterTerm: 1,
    });
    expect(k22Term1.programGroup).toBe("CTHNB");
    expect(k22Term1.auditRate).toBe(2_270_000);
    expect(k22Term1.flatPerSem).toBe(30_000_000);
    expect(k22Term1.creditRate).toBe(1_140_000);

    const k22Term2 = resolveTuitionRate({
      programType: "CTHNB",
      admissionYear: 2022,
      academicYear: "2026-2027",
      semesterTerm: 2,
    });
    expect(k22Term2.flatPerSem).toBe(31_500_000);
    expect(k22Term2.creditRate).toBe(1_890_000);

    const k26_2930 = resolveTuitionRate({
      programType: "CTHNB",
      admissionYear: 2026,
      academicYear: "2029-2030",
    });
    expect(k26_2930.flatPerSem).toBe(37_500_000);
    expect(k26_2930.creditRate).toBe(2_250_000);
  });

  it("resolves VLVH and DTTXA rates including <=2020 per-credit mode and campus audit rates", () => {
    const vlvhOld = resolveTuitionRate({
      programType: "VLVH",
      admissionYear: 2020,
      auditCampus: "cs1",
    });
    expect(vlvhOld.mode).toBe("per_credit");
    expect(vlvhOld.flatPerSem).toBe(0);
    expect(vlvhOld.creditRate).toBe(1_410_000);
    expect(vlvhOld.auditRate).toBe(1_690_000);

    const vlvh23 = resolveTuitionRate({
      programType: "VLVH",
      admissionYear: 2023,
      auditCampus: "cs2",
    });
    expect(vlvh23.mode).toBe("flat");
    expect(vlvh23.flatPerSem).toBe(18_900_000);
    expect(vlvh23.creditRate).toBe(1_410_000);
    expect(vlvh23.auditRate).toBe(1_410_000);

    const vlvh25_3031 = resolveTuitionRate({
      programType: "VLVH",
      admissionYear: 2025,
      academicYear: "2030-2031",
    });
    expect(vlvh25_3031.flatPerSem).toBe(24_000_000);
    expect(vlvh25_3031.creditRate).toBe(1_780_000);

    const dttxa24 = resolveTuitionRate({
      programType: "DTTXA",
      admissionYear: 2024,
    });
    expect(dttxa24.flatPerSem).toBe(12_600_000);
    expect(dttxa24.creditRate).toBe(950_000);
    expect(dttxa24.auditRate).toBe(1_410_000);

    const dttxa25 = resolveTuitionRate({
      programType: "DTTXA",
      admissionYear: 2025,
    });
    expect(dttxa25.flatPerSem).toBe(19_000_000);
    expect(dttxa25.creditRate).toBe(1_410_000);
  });
});

describe("getCourseTuitionCredits (Bảng 1.3)", () => {
  it("uses explicit tuitionCredits override, defaults 0-credit đề cương to 2, else academic credits", () => {
    expect(getCourseTuitionCredits({ credits: 3, tuitionCredits: 5 })).toBe(5);
    expect(getCourseTuitionCredits({ credits: 3, tuitionCredits: 0 })).toBe(0);
    expect(getCourseTuitionCredits({ credits: 3, tuitionCredits: null })).toBe(3);
    expect(getCourseTuitionCredits({ name: "Đề cương luận văn", credits: 0 })).toBe(2);
    expect(getCourseTuitionCredits({ tenMonHoc: "Đề cương LVTN", soTinChi: 0 })).toBe(2);
    expect(getCourseTuitionCredits({ tenMonHoc: "Lập trình Web", soTinChi: 3 })).toBe(3);
    expect(getCourseTuitionCredits({ credits: 4 })).toBe(4);
    expect(getCourseTuitionCredits({})).toBe(0);
  });
});

describe("estimateSemesterTuition", () => {
  it("computes flat tuition with low-credit discount, cliff tip, free-slot tip, and overflow", () => {
    const cfg = { programType: "CQ", admissionYear: 2024, academicYear: "2026-2027" };

    // 13 TC -> cliff tip vs 12 TC (saving 2,362,500) AND free_slot tip (5 TC free vs audit)
    const sem13 = estimateSemesterTuition(
      {
        semCode: "20261",
        courses: [{ name: "Môn A", credits: 10 }, { name: "Môn B", credits: 3 }],
      },
      cfg
    );
    expect(sem13.regularCredits).toBe(13);
    expect(sem13.discountRate).toBe(0);
    expect(sem13.baseTuition).toBe(15_750_000);
    expect(sem13.overflowCredits).toBe(0);
    expect(sem13.overflowTuition).toBe(0);
    expect(sem13.totalTuition).toBe(15_750_000);
    expect(sem13.freeSlotCredits).toBe(5);
    const cliffTip = sem13.tips.find((t) => t.kind === "cliff");
    const freeTip = sem13.tips.find((t) => t.kind === "free_slot");
    expect(cliffTip?.savingVnd).toBe(2_362_500);
    expect(freeTip?.savingVnd).toBe(5 * 1_300_000);

    // 20 TC regular + 2 TC audit + 2 TC rolled internship -> 22 regular, 4 overflow
    const semOverflow = estimateSemesterTuition(
      {
        semCode: "20262",
        courses: [
          { name: "Môn chính", credits: 17 },
          { name: "Học dự thính", credits: 2, isAudit: true },
        ],
        retakes: [{ name: "Môn học lại", credits: 3 }],
        rolledInInternshipCredits: 2,
      },
      cfg
    );
    expect(semOverflow.regularCredits).toBe(22);
    expect(semOverflow.auditCredits).toBe(2);
    expect(semOverflow.overflowCredits).toBe(4);
    expect(semOverflow.overflowTuition).toBe(4 * 930_000);
    expect(semOverflow.auditTuition).toBe(2 * 1_300_000);
    expect(semOverflow.totalTuition).toBe(15_750_000 + 4 * 930_000 + 2 * 1_300_000);
    expect(semOverflow.freeSlotCredits).toBe(0);

    // 0 credits -> 0 VND
    const sem0 = estimateSemesterTuition({ semCode: "20261", courses: [] }, cfg);
    expect(sem0.discountRate).toBe(1);
    expect(sem0.totalTuition).toBe(0);
  });

  it("handles summer semester: bills non-internship at auditRate and rolls internship credits", () => {
    const semSummer = estimateSemesterTuition(
      {
        semCode: "20263",
        isSummer: true,
        courses: [
          { name: "Thực tập ngoài trường", credits: 2 },
          { name: "Giải tích 1", credits: 4 },
        ],
      },
      { programType: "CQ", admissionYear: 2024 }
    );
    expect(semSummer.isSummer).toBe(true);
    expect(semSummer.summerInternshipCreditsToRoll).toBe(2);
    expect(semSummer.auditCredits).toBe(4);
    expect(semSummer.auditTuition).toBe(4 * 1_300_000);
    expect(semSummer.totalTuition).toBe(4 * 1_300_000);
    expect(semSummer.tips.length).toBeGreaterThan(0);
    expect(semSummer.tips[0].savingVnd).toBe(4 * (1_300_000 - 930_000));
  });

  it("handles per_credit mode (VLVH <= 2020) without flat fee or discounts", () => {
    const sem = estimateSemesterTuition(
      {
        semCode: "20261",
        courses: [{ name: "Môn A", credits: 6 }],
      },
      { programType: "VLVH", admissionYear: 2020 }
    );
    expect(sem.rate.mode).toBe("per_credit");
    expect(sem.discountRate).toBe(0);
    expect(sem.baseTuition).toBe(6 * 1_410_000);
    expect(sem.overflowTuition).toBe(0);
    expect(sem.totalTuition).toBe(6 * 1_410_000);
    expect(sem.freeSlotCredits).toBe(0);
  });
});
