import { normalizeVi } from "./academicRules.js";

export const STANDARD_TUITION_CAP_CREDITS = 18;

export const LOW_CREDIT_DISCOUNTS = Object.freeze([
  Object.freeze({ maxCredits: 0, discountRate: 1 }),
  Object.freeze({ maxCredits: 6, discountRate: 0.45 }),
  Object.freeze({ maxCredits: 9, discountRate: 0.3 }),
  Object.freeze({ maxCredits: 12, discountRate: 0.15 }),
]);

const BASE_ACADEMIC_YEAR = "2026-2027";
const INTERNSHIP_RE =
  /thuc tap ngoai truong|thuc tap ky su|thuc tap ky thuat|thuc tap tot nghiep/;

const PROGRAM_GROUP_ALIASES = Object.freeze({
  CQ: "CQ",
  BANG_2: "CQ",
  PFIEV: "CQ",
  TAI_NANG: "CQ",
  SONG_NGANH: "CQ",
  CTTA: "CTTA",
  CTTT: "CTTA",
  CTQT: "CTTA",
  CTHNB: "CTHNB",
  CTNB: "CTHNB",
  VLVH: "VLVH",
  DTTXA: "DTTXA",
});

// Bảng 3.1–3.6 — Thông báo điều chỉnh mức thu học phí năm học 2026–2027
export const TUITION_PROGRAMS = Object.freeze({
  CQ: Object.freeze({
    baseFlatPerSem: 15_750_000,
    baseCreditRate: 930_000,
    baseAnnual: 31_500_000,
    auditRateByCampus: Object.freeze({ cs1: 1_670_000, cs2: 1_300_000 }),
    annualByCohort: Object.freeze({
      le2023: Object.freeze({ "2026-2027": 31_500_000 }),
      y2024: Object.freeze({ "2026-2027": 31_500_000, "2027-2028": 33_000_000 }),
      y2025: Object.freeze({
        "2026-2027": 31_500_000,
        "2027-2028": 33_000_000,
        "2028-2029": 35_500_000,
      }),
      ge2026: Object.freeze({
        "2026-2027": 31_500_000,
        "2027-2028": 33_000_000,
        "2028-2029": 35_500_000,
        "2029-2030": 37_500_000,
      }),
    }),
  }),
  CTTA: Object.freeze({
    auditRate: 3_370_000,
    standardEarly: Object.freeze({
      baseFlatPerSem: 40_000_000,
      baseCreditRate: 2_470_000,
      baseAnnual: 80_000_000,
      annual: Object.freeze({ "2026-2027": 80_000_000, "2027-2028": 80_000_000 }),
    }),
    standardCurrent: Object.freeze({
      baseFlatPerSem: 44_000_000,
      baseCreditRate: 2_810_000,
      baseAnnual: 88_000_000,
      annualK25: Object.freeze({
        "2026-2027": 88_000_000,
        "2027-2028": 94_000_000,
        "2028-2029": 100_000_000,
      }),
      annualK26: Object.freeze({
        "2026-2027": 88_000_000,
        "2027-2028": 94_000_000,
        "2028-2029": 100_000_000,
        "2029-2030": 110_000_000,
      }),
    }),
    k25Special: Object.freeze({
      baseFlatPerSem: 42_000_000,
      baseCreditRate: 2_680_000,
      baseAnnual: 84_000_000,
      annual: Object.freeze({
        "2026-2027": 84_000_000,
        "2027-2028": 88_000_000,
        "2028-2029": 94_000_000,
      }),
    }),
    k26Promo: Object.freeze({
      firstYearFlatPerSem: 20_900_000,
      firstYearCreditRate: 1_240_000,
      firstYearAnnual: 41_800_000,
      subsequentAnnual: Object.freeze({
        "2027-2028": 94_000_000,
        "2028-2029": 100_000_000,
        "2029-2030": 110_000_000,
      }),
    }),
  }),
  CTHNB: Object.freeze({
    auditRate: 2_270_000,
    standardEarly: Object.freeze({
      baseFlatPerSem: 30_000_000,
      baseCreditRate: 1_140_000,
      baseAnnual: 60_000_000,
      annual: Object.freeze({ "2026-2027": 60_000_000, "2027-2028": 60_000_000 }),
    }),
    standardCurrent: Object.freeze({
      baseFlatPerSem: 31_500_000,
      baseCreditRate: 1_890_000,
      baseAnnual: 63_000_000,
      annual: Object.freeze({
        "2026-2027": 63_000_000,
        "2027-2028": 67_000_000,
        "2028-2029": 71_000_000,
        "2029-2030": 75_000_000,
      }),
    }),
  }),
  VLVH: Object.freeze({
    auditRateByCampus: Object.freeze({ cs1: 1_690_000, cs2: 1_410_000 }),
    legacyCreditRate: 1_410_000,
    cohort22To24: Object.freeze({
      baseFlatPerSem: 18_900_000,
      baseCreditRate: 1_410_000,
      baseAnnual: 37_800_000,
      annual: Object.freeze({
        "2026-2027": 37_800_000,
        "2027-2028": 39_600_000,
        "2028-2029": 41_500_000,
      }),
    }),
    standardCurrent: Object.freeze({
      baseFlatPerSem: 19_000_000,
      baseCreditRate: 1_410_000,
      baseAnnual: 38_000_000,
      annual: Object.freeze({
        "2026-2027": 38_000_000,
        "2027-2028": 40_000_000,
        "2028-2029": 42_500_000,
        "2029-2030": 45_000_000,
        "2030-2031": 48_000_000,
      }),
    }),
  }),
  DTTXA: Object.freeze({
    auditRateByCampus: Object.freeze({ cs1: 1_690_000, cs2: 1_410_000 }),
    cohort22To24: Object.freeze({
      baseFlatPerSem: 12_600_000,
      baseCreditRate: 950_000,
      baseAnnual: 25_200_000,
      annual: Object.freeze({
        "2026-2027": 25_200_000,
        "2027-2028": 26_400_000,
        "2028-2029": 27_700_000,
      }),
    }),
    standardCurrent: Object.freeze({
      baseFlatPerSem: 19_000_000,
      baseCreditRate: 1_410_000,
      baseAnnual: 38_000_000,
      annual: Object.freeze({
        "2026-2027": 38_000_000,
        "2027-2028": 40_000_000,
        "2028-2029": 42_500_000,
        "2029-2030": 45_000_000,
        "2030-2031": 48_000_000,
      }),
    }),
  }),
});

export function getLowCreditDiscountRate(tuitionCredits) {
  const tc = Number(tuitionCredits) || 0;
  for (const tier of LOW_CREDIT_DISCOUNTS) {
    if (tc <= tier.maxCredits) return tier.discountRate;
  }
  return 0;
}

function projectFromAnnualTable(
  { baseFlatPerSem, baseCreditRate, baseAnnual },
  annualMap,
  academicYear
) {
  const years = Object.keys(annualMap).sort();
  let targetYear = academicYear;
  if (!(targetYear in annualMap)) {
    if (targetYear > years[years.length - 1]) {
      targetYear = years[years.length - 1];
    } else if (targetYear < years[0]) {
      targetYear = years[0];
    } else {
      for (const y of years) {
        if (y <= academicYear) targetYear = y;
      }
    }
  }

  const targetAnnual = annualMap[targetYear];
  const isProjected = academicYear > BASE_ACADEMIC_YEAR;
  if (targetAnnual === baseAnnual) {
    return {
      flatPerSem: baseFlatPerSem,
      creditRate: baseCreditRate,
      isProjected,
    };
  }
  return {
    flatPerSem: Math.round(targetAnnual / 2),
    creditRate: Math.round((baseCreditRate * (targetAnnual / baseAnnual)) / 10_000) * 10_000,
    isProjected,
  };
}

function parseSemAcademicContext(semCode) {
  const s = String(semCode || "").trim().toUpperCase();
  if (/^\d{5}$/.test(s)) {
    const year = Number(s.slice(0, 4));
    const term = Number(s.slice(4));
    if (term >= 1 && term <= 3) {
      return { academicYear: `${year}-${year + 1}`, semesterTerm: term };
    }
  }
  if (/^\d{3}$/.test(s)) {
    const year = 2000 + Number(s.slice(0, 2));
    const term = Number(s.slice(2));
    if (term >= 1 && term <= 3) {
      return { academicYear: `${year}-${year + 1}`, semesterTerm: term };
    }
  }
  return null;
}

export function resolveTuitionRate({
  programType = "CQ",
  admissionYear,
  academicYear = BASE_ACADEMIC_YEAR,
  semesterTerm = 1,
  isOverdue = false,
  tuitionVariant = "default",
  auditCampus = "cs2",
} = {}) {
  const normalizedProgram = String(programType || "CQ").trim().toUpperCase();
  const programGroup = PROGRAM_GROUP_ALIASES[normalizedProgram] || "CQ";
  const parsedYear = Number(admissionYear);
  const year = Number.isFinite(parsedYear) && parsedYear > 0 ? parsedYear : 2026;
  const term = Number(semesterTerm) || 1;
  const overdue = Boolean(isOverdue);
  const campus = auditCampus === "cs1" ? "cs1" : "cs2";
  const safeAcademicYear = String(academicYear || BASE_ACADEMIC_YEAR).trim() || BASE_ACADEMIC_YEAR;

  const baseResult = (fields) => ({
    mode: "flat",
    programGroup,
    capCredits: STANDARD_TUITION_CAP_CREDITS,
    academicYear: safeAcademicYear,
    isOverdue: overdue,
    ...fields,
  });

  if (programGroup === "CQ") {
    const cfg = TUITION_PROGRAMS.CQ;
    const auditRate = cfg.auditRateByCampus[campus];
    let annualMap;
    if (overdue || year >= 2026) {
      annualMap = cfg.annualByCohort.ge2026;
    } else if (year === 2025) {
      annualMap = cfg.annualByCohort.y2025;
    } else if (year === 2024) {
      annualMap = cfg.annualByCohort.y2024;
    } else {
      annualMap = cfg.annualByCohort.le2023;
    }
    const projected = projectFromAnnualTable(cfg, annualMap, safeAcademicYear);
    return baseResult({ ...projected, auditRate });
  }

  if (programGroup === "CTTA") {
    const cfg = TUITION_PROGRAMS.CTTA;
    const auditRate = cfg.auditRate;

    if (tuitionVariant === "ctta_k25_special") {
      const projected = projectFromAnnualTable(
        cfg.k25Special,
        cfg.k25Special.annual,
        safeAcademicYear
      );
      return baseResult({ ...projected, auditRate });
    }

    if (tuitionVariant === "ctta_k26_promo") {
      if (safeAcademicYear <= BASE_ACADEMIC_YEAR) {
        return baseResult({
          flatPerSem: cfg.k26Promo.firstYearFlatPerSem,
          creditRate: cfg.k26Promo.firstYearCreditRate,
          auditRate,
          isProjected: false,
        });
      }
      const projected = projectFromAnnualTable(
        cfg.standardCurrent,
        cfg.k26Promo.subsequentAnnual,
        safeAcademicYear
      );
      return baseResult({ ...projected, auditRate });
    }

    if (year === 2022 && safeAcademicYear === BASE_ACADEMIC_YEAR && term === 1) {
      return baseResult({
        flatPerSem: cfg.standardEarly.baseFlatPerSem,
        creditRate: cfg.standardEarly.baseCreditRate,
        auditRate,
        isProjected: false,
      });
    }

    if (year === 2022 && safeAcademicYear < BASE_ACADEMIC_YEAR) {
      return baseResult({
        flatPerSem: cfg.standardEarly.baseFlatPerSem,
        creditRate: cfg.standardEarly.baseCreditRate,
        auditRate,
        isProjected: false,
      });
    }

    if ((year === 2023 || year === 2024) && !overdue) {
      const projected = projectFromAnnualTable(
        cfg.standardEarly,
        cfg.standardEarly.annual,
        safeAcademicYear
      );
      return baseResult({ ...projected, auditRate });
    }

    const annualMap =
      year === 2025 && !overdue ? cfg.standardCurrent.annualK25 : cfg.standardCurrent.annualK26;
    const projected = projectFromAnnualTable(cfg.standardCurrent, annualMap, safeAcademicYear);
    return baseResult({ ...projected, auditRate });
  }

  if (programGroup === "CTHNB") {
    const cfg = TUITION_PROGRAMS.CTHNB;
    const auditRate = cfg.auditRate;

    if (year === 2022 && safeAcademicYear <= BASE_ACADEMIC_YEAR && term === 1) {
      return baseResult({
        flatPerSem: cfg.standardEarly.baseFlatPerSem,
        creditRate: cfg.standardEarly.baseCreditRate,
        auditRate,
        isProjected: false,
      });
    }

    if ((year === 2023 || year === 2024) && !overdue) {
      const projected = projectFromAnnualTable(
        cfg.standardEarly,
        cfg.standardEarly.annual,
        safeAcademicYear
      );
      return baseResult({ ...projected, auditRate });
    }

    const projected = projectFromAnnualTable(
      cfg.standardCurrent,
      cfg.standardCurrent.annual,
      safeAcademicYear
    );
    return baseResult({ ...projected, auditRate });
  }

  if (programGroup === "VLVH") {
    const cfg = TUITION_PROGRAMS.VLVH;
    const auditRate = cfg.auditRateByCampus[campus];

    if (year <= 2020) {
      return baseResult({
        mode: "per_credit",
        flatPerSem: 0,
        creditRate: cfg.legacyCreditRate,
        auditRate,
        isProjected: safeAcademicYear > BASE_ACADEMIC_YEAR,
      });
    }

    if (year >= 2022 && year <= 2024 && !overdue) {
      const projected = projectFromAnnualTable(
        cfg.cohort22To24,
        cfg.cohort22To24.annual,
        safeAcademicYear
      );
      return baseResult({ ...projected, auditRate });
    }

    const projected = projectFromAnnualTable(
      cfg.standardCurrent,
      cfg.standardCurrent.annual,
      safeAcademicYear
    );
    return baseResult({ ...projected, auditRate });
  }

  // DTTXA
  const cfg = TUITION_PROGRAMS.DTTXA;
  const auditRate = cfg.auditRateByCampus[campus];
  if (year >= 2022 && year <= 2024 && !overdue) {
    const projected = projectFromAnnualTable(
      cfg.cohort22To24,
      cfg.cohort22To24.annual,
      safeAcademicYear
    );
    return baseResult({ ...projected, auditRate });
  }
  const projected = projectFromAnnualTable(
    cfg.standardCurrent,
    cfg.standardCurrent.annual,
    safeAcademicYear
  );
  return baseResult({ ...projected, auditRate });
}

export function isInternshipCourse(item) {
  if (!item || typeof item !== "object") return false;
  if (item.isInternship) return true;
  const name = normalizeVi(item.tenMonHoc ?? item.name ?? "");
  return INTERNSHIP_RE.test(name);
}

export function getCourseTuitionCredits(course) {
  if (!course || typeof course !== "object") return 0;
  const explicit = course.tuitionCredits;
  if (
    explicit !== null &&
    explicit !== undefined &&
    explicit !== "" &&
    typeof explicit !== "boolean"
  ) {
    const num = Number(explicit);
    if (Number.isFinite(num) && num >= 0) return num;
  }

  const academicCredits = Math.max(0, Number(course.credits ?? course.soTinChi) || 0);
  const name = normalizeVi(course.tenMonHoc ?? course.name ?? "");
  if (name.includes("de cuong") && academicCredits === 0) {
    return 2;
  }
  return academicCredits;
}

export function estimateSemesterTuition(semesterPlan = {}, tuitionConfig = {}) {
  const semCode = String(semesterPlan?.semCode || "").trim();
  const semCtx = parseSemAcademicContext(semCode);
  const isSummer = Boolean(semesterPlan?.isSummer) || semCtx?.semesterTerm === 3;
  const academicYear =
    tuitionConfig?.academicYear || semCtx?.academicYear || BASE_ACADEMIC_YEAR;
  const semesterTerm =
    tuitionConfig?.semesterTerm ?? semCtx?.semesterTerm ?? (isSummer ? 3 : 1);

  const rate = resolveTuitionRate({
    ...tuitionConfig,
    academicYear,
    semesterTerm,
  });

  const courses = Array.isArray(semesterPlan?.courses) ? semesterPlan.courses : [];
  const retakes = Array.isArray(semesterPlan?.retakes) ? semesterPlan.retakes : [];
  const allItems = [...courses, ...retakes];
  const rolledInInternshipCredits = Math.max(
    0,
    Number(semesterPlan?.rolledInInternshipCredits) || 0
  );
  const tips = [];

  if (isSummer) {
    let summerInternshipCreditsToRoll = 0;
    let auditCredits = 0;
    for (const item of allItems) {
      const tc = getCourseTuitionCredits(item);
      if (isInternshipCourse(item)) {
        summerInternshipCreditsToRoll += tc;
      } else {
        auditCredits += tc;
      }
    }

    const auditTuition = auditCredits * rate.auditRate;
    if (auditCredits > 0 && rate.creditRate < rate.auditRate) {
      const diffPerCredit = rate.auditRate - rate.creditRate;
      const savingVnd = auditCredits * diffPerCredit;
      tips.push({
        kind: "summer_to_main",
        message: `Học hè tính đơn giá dự thính (${rate.auditRate.toLocaleString("vi-VN")} đ/TC). Chuyển ${auditCredits} TC sang HK chính có thể tiết kiệm tối đa ${diffPerCredit.toLocaleString("vi-VN")} đ/TC (${savingVnd.toLocaleString("vi-VN")} đ).`,
        savingVnd,
      });
    }

    return {
      semCode,
      isSummer: true,
      academicYear,
      regularCredits: 0,
      auditCredits,
      rolledInInternshipCredits: 0,
      tuitionCredits: auditCredits,
      discountRate: 0,
      baseTuition: 0,
      overflowCredits: 0,
      overflowTuition: 0,
      auditTuition,
      totalTuition: auditTuition,
      freeSlotCredits: 0,
      summerInternshipCreditsToRoll,
      rate,
      tips,
    };
  }

  let regularCredits = rolledInInternshipCredits;
  let auditCredits = 0;
  for (const item of allItems) {
    const tc = getCourseTuitionCredits(item);
    if (item?.isAudit) {
      auditCredits += tc;
    } else {
      regularCredits += tc;
    }
  }

  let discountRate = 0;
  let baseTuition = 0;
  let overflowCredits = 0;
  let overflowTuition = 0;
  let freeSlotCredits = 0;

  if (rate.mode === "per_credit") {
    baseTuition = regularCredits * rate.creditRate;
  } else {
    discountRate = getLowCreditDiscountRate(regularCredits);
    baseTuition = Math.round(rate.flatPerSem * (1 - discountRate));
    overflowCredits = Math.max(0, regularCredits - STANDARD_TUITION_CAP_CREDITS);
    overflowTuition = overflowCredits * rate.creditRate;
    if (regularCredits > 12 && regularCredits < STANDARD_TUITION_CAP_CREDITS) {
      freeSlotCredits = STANDARD_TUITION_CAP_CREDITS - regularCredits;
      const savingVnd = freeSlotCredits * rate.auditRate;
      tips.push({
        kind: "free_slot",
        message: `Còn ${freeSlotCredits} TC trống trong mức trần 18 TC (0 đ phát sinh) — tiết kiệm ${savingVnd.toLocaleString("vi-VN")} đ so với học hè.`,
        savingVnd,
      });
    }

    if (regularCredits === 7 || regularCredits === 10 || regularCredits === 13) {
      const prevDiscount = getLowCreditDiscountRate(regularCredits - 1);
      const prevBase = Math.round(rate.flatPerSem * (1 - prevDiscount));
      const savingVnd = baseTuition - prevBase;
      tips.push({
        kind: "cliff",
        message: `Đang vượt ngưỡng giảm học phí 1 TC (${regularCredits} TC > ${regularCredits - 1} TC). Giảm 1 TC giúp tiết kiệm ${savingVnd.toLocaleString("vi-VN")} đ.`,
        savingVnd,
      });
    }
  }

  const auditTuition = auditCredits * rate.auditRate;
  const totalTuition = baseTuition + overflowTuition + auditTuition;

  return {
    semCode,
    isSummer: false,
    academicYear,
    regularCredits,
    auditCredits,
    rolledInInternshipCredits,
    tuitionCredits: regularCredits + auditCredits,
    discountRate,
    baseTuition,
    overflowCredits,
    overflowTuition,
    auditTuition,
    totalTuition,
    freeSlotCredits,
    summerInternshipCreditsToRoll: 0,
    rate,
    tips,
  };
}
