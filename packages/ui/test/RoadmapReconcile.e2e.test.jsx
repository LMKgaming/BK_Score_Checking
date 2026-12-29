// @vitest-environment jsdom
import React from "react";
import { describe, it, expect, vi, afterEach } from "vitest";
import {
  render,
  screen,
  fireEvent,
  cleanup,
  within,
} from "@testing-library/react";
import "@testing-library/jest-dom/vitest";
import {
  calculateExactGpa,
  isCoursePassed,
  isGraduationBlock,
  isGraduationCourse,
  parseSemesterNumeric,
  predictHonors,
} from "@bksc/core";
import { App } from "../src/index.js";
import {
  createDefaultTuitionConfig,
  getScenariosStorageKey,
} from "../src/components/ScenarioComparison.jsx";

const EMOJI_RE = /\p{Extended_Pictographic}/u;

const NON_TOOLBAR_BUTTON_CLASSES = [
  "tab-btn",
  "seg-btn",
  "chip-btn",
  "scenario-pill",
  "ctdt-block-btn",
  "chart-hitbox",
];

afterEach(() => {
  cleanup();
  localStorage.clear();
  vi.restoreAllMocks();
});

function assertControlsAndCleanDom(root) {
  expect(EMOJI_RE.test(root.textContent || "")).toBe(false);

  for (const sel of root.querySelectorAll("select")) {
    expect(sel).toHaveClass("bk-select");
  }

  for (const btn of root.querySelectorAll("button")) {
    if (NON_TOOLBAR_BUTTON_CLASSES.some((cls) => btn.classList.contains(cls))) {
      continue;
    }
    expect(
      btn.classList.contains("btn") || btn.classList.contains("icon-btn")
    ).toBe(true);
  }
}

function buildBundle({
  profile,
  requiredCredits,
  transcriptCourses,
  blocks,
  currentSemesterCode = "262",
}) {
  const rawDefs = blocks.map((b) => ({
    ...b,
    courses: (b.courses || []).map((c) => ({ ...c })),
  }));
  const latestByCode = new Map();
  for (const row of transcriptCourses) {
    const code = String(row.maMonHoc || "").toUpperCase();
    const prev = latestByCode.get(code);
    if (
      !prev ||
      parseSemesterNumeric(row.maHocKy) >= parseSemesterNumeric(prev.maHocKy)
    ) {
      latestByCode.set(code, row);
    }
  }

  const ctdtBlocks = blocks.map((b) => {
    const isGradBlock = isGraduationBlock(b);
    let earnedCredits = 0;
    const blockCourses = (b.courses || []).map((c) => {
      const code = String(c.maMonHoc || "").toUpperCase();
      const rec = latestByCode.get(code);
      const isGrad = isGradBlock || isGraduationCourse(c, rawDefs);
      const passed = Boolean(rec && isCoursePassed(rec, { isGraduation: isGrad }));
      if (passed) earnedCredits += Number(c.soTinChi) || 0;
      return {
        maMonHoc: code,
        tenMonHoc: c.tenMonHoc,
        soTinChi: c.soTinChi,
        diemSo: rec ? rec.diemSo : null,
        diemChu: rec ? rec.diemChu : "--",
        passed,
        temporaryPass: false,
      };
    });
    const cappedEarned = b.isRequired
      ? earnedCredits
      : Math.min(b.requiredCredits, earnedCredits);
    return {
      id: b.id,
      name: b.name,
      groupType: b.groupType || (b.isRequired ? "Bắt buộc" : "Tự chọn"),
      isRequired: Boolean(b.isRequired),
      requiredCredits: b.requiredCredits,
      earnedCredits: cappedEarned,
      completed: cappedEarned >= b.requiredCredits,
      courses: blockCourses,
    };
  });

  const gpaSummary = calculateExactGpa(
    transcriptCourses,
    { sotctl: `0/${requiredCredits}` },
    { ctdtBlocks }
  );

  return {
    profile,
    ctdtSummary: {
      masv: profile.mssv,
      sotctl: `${gpaSummary.earnedCredits}/${requiredCredits}`,
      tbtlhe10: `${gpaSummary.gpa10Round2.toFixed(2)}/10`,
      tbtlhe4: `${gpaSummary.gpa4Round2.toFixed(2)}/4.0`,
    },
    ctdtBlocks,
    outsideCtdt: [],
    transcriptCourses,
    transcriptSemesters: [],
    scholarshipSemesters: [],
    currentSemesterCode,
    gpaSummary,
    predictions: predictHonors(gpaSummary),
  };
}

function seedSavedRoadmap(mssv, profile, semesters, name = "Lộ trình chính") {
  localStorage.setItem(
    getScenariosStorageKey(mssv),
    JSON.stringify({
      activeId: "sc_1",
      baselineId: "sc_1",
      scenarios: [
        {
          id: "sc_1",
          name,
          mode: "roadmap",
          plannedCourses: [],
          retakeOverrides: [],
          semesters,
          tuitionConfig: createDefaultTuitionConfig(profile),
        },
      ],
    })
  );
}

function makeDataSource(bundle, earlyBySem = {}) {
  return {
    mode: "extension",
    loadInitialData: vi.fn().mockResolvedValue(bundle),
    refresh: vi.fn().mockResolvedValue(bundle),
    fetchEarlyGrades: vi.fn(async (sem) => earlyBySem[String(sem)] || []),
    logout: vi.fn().mockResolvedValue(undefined),
  };
}

async function openReconcileView(bundle) {
  const result = render(<App dataSource={makeDataSource(bundle)} />);
  await screen.findByRole("tabpanel", { name: /Tổng quan/i });

  // Verify TranscriptTab has zero <details>
  fireEvent.click(screen.getByRole("tab", { name: /^Bảng điểm$/i }));
  const transcriptPanel = screen.getByRole("tabpanel", { name: /Bảng điểm/i });
  expect(transcriptPanel.querySelector("details")).toBeNull();

  // Switch to Thử tính điểm and click "Xem đối soát" notice button
  fireEvent.click(screen.getByRole("tab", { name: /^Thử tính điểm$/i }));
  const simPanel = screen.getByRole("tabpanel", { name: /Thử tính điểm/i });
  const viewReconcileBtn = within(simPanel).getByRole("button", {
    name: /Xem đối soát/i,
  });
  fireEvent.click(viewReconcileBtn);

  const reconcileRegion = within(simPanel).getByRole("region", {
    name: /Đối soát lộ trình thực tế/i,
  });
  assertControlsAndCleanDom(result.container);

  return { ...result, simPanel, reconcileRegion };
}

describe("4-Year Student Lifecycle Roadmap Reconciliation E2E", () => {
  it("Năm 1 (2610801, K26 CQ KHMT): detects F course MT1005 & below-plan PH1003, warns 5% cap & Gold Medal, and schedules retake into HK1 2027-2028", async () => {
    const profile = {
      mssv: "2610801",
      fullName: "NGUYEN MINH ANH",
      classCode: "MT26KHMT",
      faculty: "Khoa KH&KT Máy tính",
      programName: "Khoa học Máy tính",
      applyYear: "2026",
    };

    const transcriptCourses = [
      { maHocKy: "20261", maMonHoc: "MT1003", tenMonHoc: "Giải tích 1", soTinChi: 4, diemSo: 8.8, diemChu: "A", diemDat: "1" },
      { maHocKy: "20261", maMonHoc: "CO1005", tenMonHoc: "Nhập môn điện toán", soTinChi: 3, diemSo: 8.1, diemChu: "B+", diemDat: "1" },
      { maHocKy: "20261", maMonHoc: "CO1007", tenMonHoc: "Cấu trúc rời rạc", soTinChi: 4, diemSo: 8.2, diemChu: "B+", diemDat: "1" },
      { maHocKy: "20261", maMonHoc: "CH1003", tenMonHoc: "Hóa đại cương", soTinChi: 3, diemSo: 7.5, diemChu: "B", diemDat: "1" },
      // 20262 actual grades
      { maHocKy: "20262", maMonHoc: "MT1005", tenMonHoc: "Giải tích 2", soTinChi: 4, diemSo: 2.0, diemChu: "F", diemDat: "0" },
      { maHocKy: "20262", maMonHoc: "PH1003", tenMonHoc: "Vật lý 1", soTinChi: 4, diemSo: 6.7, diemChu: "C+", diemDat: "1" },
      { maHocKy: "20262", maMonHoc: "CO1023", tenMonHoc: "Hệ thống số", soTinChi: 3, diemSo: 8.2, diemChu: "B+", diemDat: "1" },
      { maHocKy: "20262", maMonHoc: "CO1027", tenMonHoc: "Kỹ thuật lập trình", soTinChi: 4, diemSo: 8.0, diemChu: "B+", diemDat: "1" },
    ];

    const blocks = [
      {
        id: "core",
        name: "Đại cương & Cơ sở",
        isRequired: true,
        requiredCredits: 40,
        courses: [
          { maMonHoc: "MT1003", tenMonHoc: "Giải tích 1", soTinChi: 4 },
          { maMonHoc: "CO1005", tenMonHoc: "Nhập môn điện toán", soTinChi: 3 },
          { maMonHoc: "CO1007", tenMonHoc: "Cấu trúc rời rạc", soTinChi: 4 },
          { maMonHoc: "CH1003", tenMonHoc: "Hóa đại cương", soTinChi: 3 },
          { maMonHoc: "MT1005", tenMonHoc: "Giải tích 2", soTinChi: 4 },
          { maMonHoc: "PH1003", tenMonHoc: "Vật lý 1", soTinChi: 4 },
          { maMonHoc: "CO1023", tenMonHoc: "Hệ thống số", soTinChi: 3 },
          { maMonHoc: "CO1027", tenMonHoc: "Kỹ thuật lập trình", soTinChi: 4 },
          { maMonHoc: "CO2003", tenMonHoc: "Cấu trúc dữ liệu & Giải thuật", soTinChi: 4 },
        ],
      },
    ];

    const savedSemesters = [
      {
        semCode: "20262",
        isSummer: false,
        courses: [
          { id: "c1", code: "MT1005", name: "Giải tích 2", credits: 4, letter: "B+" },
          { id: "c2", code: "PH1003", name: "Vật lý 1", credits: 4, letter: "B+" },
          { id: "c3", code: "CO1023", name: "Hệ thống số", credits: 3, letter: "B+" },
          { id: "c4", code: "CO1027", name: "Kỹ thuật lập trình", credits: 4, letter: "B+" },
        ],
        retakes: [],
      },
      {
        semCode: "20271",
        isSummer: false,
        courses: [{ id: "c5", code: "CO2003", name: "Cấu trúc dữ liệu & Giải thuật", credits: 14, letter: "B+" }],
        retakes: [],
      },
      {
        semCode: "20272",
        isSummer: false,
        courses: [{ id: "c6", code: "", name: "Khối chuyên ngành 1", credits: 15, letter: "B+" }],
        retakes: [],
      },
      {
        semCode: "20281",
        isSummer: false,
        courses: [{ id: "c7", code: "", name: "Khối chuyên ngành 2", credits: 15, letter: "B+" }],
        retakes: [],
      },
      {
        semCode: "20282",
        isSummer: false,
        courses: [{ id: "c8", code: "", name: "Khối chuyên ngành 3", credits: 15, letter: "B+" }],
        retakes: [],
      },
      {
        semCode: "20291",
        isSummer: false,
        courses: [{ id: "c9", code: "", name: "Thực tập tốt nghiệp", credits: 15, letter: "B+" }],
        retakes: [],
      },
      {
        semCode: "20292",
        isSummer: false,
        courses: [{ id: "c10", code: "", name: "Đồ án tốt nghiệp", credits: 12, letter: "B+", isGraduation: true }],
        retakes: [],
      },
    ];

    seedSavedRoadmap("2610801", profile, savedSemesters);
    const bundle = buildBundle({
      profile,
      requiredCredits: 128,
      transcriptCourses,
      blocks,
      currentSemesterCode: "262",
    });

    const { simPanel, reconcileRegion, container } = await openReconcileView(bundle);

    expect(within(reconcileRegion).getByText("Có môn chưa đạt")).toBeInTheDocument();
    expect(within(reconcileRegion).getByText("MT1005")).toBeInTheDocument();
    expect(within(reconcileRegion).getByText("PH1003")).toBeInTheDocument();
    expect(within(reconcileRegion).getByText("Thấp hơn")).toBeInTheDocument();
    expect(within(reconcileRegion).getByText("Chưa đạt")).toBeInTheDocument();

    const failAlert = within(reconcileRegion).getByRole("alert");
    expect(failAlert).toHaveTextContent(/5%/);
    expect(failAlert).toHaveTextContent(/Huy chương vàng/i);

    const scheduleBtn = within(reconcileRegion).getByRole("button", {
      name: /Tự xếp học lại môn chưa đạt/i,
    });
    expect(scheduleBtn).toHaveClass("btn", "btn-sm", "btn-primary");
    fireEvent.click(scheduleBtn);

    // 20262 removed, 6 remaining semesters (20271..20292), MT1005 retake placed in HK1 2027–2028
    expect(simPanel.querySelector('[aria-label="Đối soát lộ trình thực tế"]')).toBeNull();
    expect(within(simPanel).queryByText("HK2 2026–2027")).not.toBeInTheDocument();
    expect(within(simPanel).getAllByText("HK1 2027–2028").length).toBeGreaterThan(0);
    expect(within(simPanel).getByText("Học lại")).toBeInTheDocument();
    expect(within(simPanel).getByText(/8\/8 HK chính/i)).toBeInTheDocument();
    expect(within(simPanel).getByText(/Đã áp dụng và tự động lưu/i)).toBeInTheDocument();

    // Auto-saved to localStorage without clicking "Lưu tạm"
    const savedRaw = localStorage.getItem(getScenariosStorageKey("2610801"));
    expect(savedRaw).not.toBeNull();
    const savedState = JSON.parse(savedRaw);
    const savedSc = savedState.scenarios.find((s) => s.id === savedState.activeId);
    expect(savedSc.mode).toBe("roadmap");
    expect(savedSc.semesters.some((s) => s.semCode === "20262")).toBe(false);
    const savedHk271 = savedSc.semesters.find((s) => s.semCode === "20271");
    expect(savedHk271).toBeDefined();
    expect(savedHk271.retakes.some((r) => r.code === "MT1005")).toBe(true);
    assertControlsAndCleanDom(container);
  });

  it("Năm 2 (2550802, K25 CTTA KTMT): below-plan grades pull projected GPA below Giỏi (3.20), emits boost_future_grades & optimize_retakes, and recovers >= 3.20 on apply", async () => {
    const profile = {
      mssv: "2550802",
      fullName: "TRAN QUOC BAO",
      classCode: "MT25CTTA",
      faculty: "Khoa KH&KT Máy tính",
      programName: "Kỹ thuật Máy tính (CTTA)",
      applyYear: "2025",
    };

    const transcriptCourses = [
      { maHocKy: "20251", maMonHoc: "MT1003", tenMonHoc: "Calculus 1", soTinChi: 20, diemSo: 8.8, diemChu: "A", diemDat: "1" },
      { maHocKy: "20252", maMonHoc: "CO1007", tenMonHoc: "Discrete Math", soTinChi: 15, diemSo: 7.4, diemChu: "B", diemDat: "1" },
      { maHocKy: "20261", maMonHoc: "CO2001", tenMonHoc: "Digital Systems", soTinChi: 10, diemSo: 5.8, diemChu: "C", diemDat: "1" },
      // 20262 actual dropped from planned A to C+/B
      { maHocKy: "20262", maMonHoc: "CO2011", tenMonHoc: "Computer Architecture", soTinChi: 5, diemSo: 6.7, diemChu: "C+", diemDat: "1" },
      { maHocKy: "20262", maMonHoc: "CO2013", tenMonHoc: "Operating Systems", soTinChi: 5, diemSo: 7.4, diemChu: "B", diemDat: "1" },
      { maHocKy: "20262", maMonHoc: "CO2015", tenMonHoc: "Computer Networks", soTinChi: 5, diemSo: 6.8, diemChu: "C+", diemDat: "1" },
    ];

    const blocks = [
      {
        id: "core",
        name: "Chuyên ngành KTMT",
        isRequired: true,
        requiredCredits: 90,
        courses: [
          { maMonHoc: "CO2011", tenMonHoc: "Computer Architecture", soTinChi: 5 },
          { maMonHoc: "CO2013", tenMonHoc: "Operating Systems", soTinChi: 5 },
          { maMonHoc: "CO2015", tenMonHoc: "Computer Networks", soTinChi: 5 },
          { maMonHoc: "CO3011", tenMonHoc: "Embedded Systems", soTinChi: 15 },
          { maMonHoc: "CO4011", tenMonHoc: "Capstone Design", soTinChi: 15 },
        ],
      },
    ];

    const savedSemesters = [
      {
        semCode: "20262",
        isSummer: false,
        courses: [
          { id: "y2_1", code: "CO2011", name: "Computer Architecture", credits: 5, letter: "A" },
          { id: "y2_2", code: "CO2013", name: "Operating Systems", credits: 5, letter: "A" },
          { id: "y2_3", code: "CO2015", name: "Computer Networks", credits: 5, letter: "A" },
        ],
        retakes: [],
      },
      {
        semCode: "20271",
        isSummer: false,
        courses: [
          { id: "y2_4", code: "CO3011", name: "Embedded Systems", credits: 15, letter: "B" },
        ],
        retakes: [],
      },
      {
        semCode: "20272",
        isSummer: false,
        courses: [
          { id: "y2_5", code: "CO4011", name: "Capstone Design", credits: 15, letter: "B" },
        ],
        retakes: [],
      },
    ];

    seedSavedRoadmap("2550802", profile, savedSemesters);
    const bundle = buildBundle({
      profile,
      requiredCredits: 90,
      transcriptCourses,
      blocks,
      currentSemesterCode: "262",
    });

    const { simPanel, reconcileRegion, container } = await openReconcileView(bundle);

    expect(within(reconcileRegion).getByText("Thấp hơn kỳ vọng")).toBeInTheDocument();
    expect(within(reconcileRegion).getAllByText(/Giỏi/i).length).toBeGreaterThan(0);
    expect(within(reconcileRegion).getByText("Chưa giữ vững mục tiêu")).toBeInTheDocument();

    // Both boost_future_grades and optimize_retakes suggestions are present
    const boostBtn = within(reconcileRegion).getByRole("button", {
      name: /Nâng mục tiêu các môn sắp tới lên B\+/i,
    });
    expect(boostBtn).toHaveClass("btn", "btn-sm", "btn-primary");
    expect(
      within(reconcileRegion).getByRole("button", {
        name: /Gợi ý cải thiện môn cũ để bù GPA/i,
      })
    ).toBeInTheDocument();
    expect(
      within(reconcileRegion).getByRole("button", { name: /Mở tối ưu cải thiện/i })
    ).toBeInTheDocument();

    fireEvent.click(boostBtn);

    // 20262 removed, future grades raised to B+, projected GPA recovers >= 3.20
    expect(within(simPanel).queryByText("HK2 2026–2027")).not.toBeInTheDocument();
    expect(within(simPanel).getByLabelText("Điểm dự kiến CO3011")).toHaveValue("B+");
    expect(within(simPanel).getByLabelText("Điểm dự kiến CO4011")).toHaveValue("B+");
    expect(within(simPanel).getByText(/Giỏi: Đạt mốc 3\.20/i)).toBeInTheDocument();
    assertControlsAndCleanDom(container);
  });

  it("Năm 3 (2410803, K24 PFIEV): handles partially graded 20262 (3/4 exceeded, PF3014 pending) and settles cleanly keeping only PF3014", async () => {
    const profile = {
      mssv: "2410803",
      fullName: "LE HOANG NAM",
      classCode: "PF24DEMO",
      faculty: "Chương trình Đào tạo Kỹ sư Việt Pháp",
      programName: "Kỹ sư Chất lượng cao Việt - Pháp (PFIEV)",
      applyYear: "2024",
    };

    const transcriptCourses = [
      { maHocKy: "20241", maMonHoc: "PF1001", tenMonHoc: "Toán cao cấp 1", soTinChi: 15, diemSo: 8.2, diemChu: "B+", diemDat: "1" },
      { maHocKy: "20242", maMonHoc: "PF1002", tenMonHoc: "Toán cao cấp 2", soTinChi: 15, diemSo: 8.1, diemChu: "B+", diemDat: "1" },
      { maHocKy: "20251", maMonHoc: "PF2001", tenMonHoc: "Cơ học ứng dụng", soTinChi: 15, diemSo: 8.3, diemChu: "B+", diemDat: "1" },
      { maHocKy: "20252", maMonHoc: "PF2002", tenMonHoc: "Điện tử cơ bản", soTinChi: 15, diemSo: 8.4, diemChu: "B+", diemDat: "1" },
      { maHocKy: "20261", maMonHoc: "PF3001", tenMonHoc: "Điều khiển tự động", soTinChi: 15, diemSo: 8.2, diemChu: "B+", diemDat: "1" },
      // 20262: 3/4 courses graded A/A+, PF3014 pending
      { maHocKy: "20262", maMonHoc: "PF3011", tenMonHoc: "Xử lý tín hiệu số", soTinChi: 3, diemSo: 8.8, diemChu: "A", diemDat: "1" },
      { maHocKy: "20262", maMonHoc: "PF3012", tenMonHoc: "Hệ thống nhúng", soTinChi: 3, diemSo: 9.6, diemChu: "A+", diemDat: "1" },
      { maHocKy: "20262", maMonHoc: "PF3013", tenMonHoc: "Mạng công nghiệp", soTinChi: 3, diemSo: 8.6, diemChu: "A", diemDat: "1" },
    ];

    const blocks = [
      {
        id: "pfiev_spec",
        name: "Chuyên ngành PFIEV",
        isRequired: true,
        requiredCredits: 30,
        courses: [
          { maMonHoc: "PF3011", tenMonHoc: "Xử lý tín hiệu số", soTinChi: 3 },
          { maMonHoc: "PF3012", tenMonHoc: "Hệ thống nhúng", soTinChi: 3 },
          { maMonHoc: "PF3013", tenMonHoc: "Mạng công nghiệp", soTinChi: 3 },
          { maMonHoc: "PF3014", tenMonHoc: "Dự án kỹ thuật", soTinChi: 4 },
          { maMonHoc: "PF4011", tenMonHoc: "Thực tập kỹ sư", soTinChi: 6 },
        ],
      },
    ];

    const savedSemesters = [
      {
        semCode: "20262",
        isSummer: false,
        courses: [
          { id: "p1", code: "PF3011", name: "Xử lý tín hiệu số", credits: 3, letter: "B+" },
          { id: "p2", code: "PF3012", name: "Hệ thống nhúng", credits: 3, letter: "B+" },
          { id: "p3", code: "PF3013", name: "Mạng công nghiệp", credits: 3, letter: "B+" },
          { id: "p4", code: "PF3014", name: "Dự án kỹ thuật", credits: 4, letter: "B+" },
        ],
        retakes: [],
      },
      {
        semCode: "20271",
        isSummer: false,
        courses: [
          { id: "p5", code: "PF4011", name: "Thực tập kỹ sư", credits: 6, letter: "A" },
        ],
        retakes: [],
      },
    ];

    seedSavedRoadmap("2410803", profile, savedSemesters);
    const bundle = buildBundle({
      profile,
      requiredCredits: 150,
      transcriptCourses,
      blocks,
      currentSemesterCode: "262",
    });

    const { simPanel, reconcileRegion, container } = await openReconcileView(bundle);

    expect(within(reconcileRegion).getByText("Ra điểm một phần")).toBeInTheDocument();
    expect(within(reconcileRegion).getAllByText("Vượt kỳ vọng").length).toBeGreaterThan(0);
    expect(within(reconcileRegion).getAllByText("Chờ điểm").length).toBeGreaterThan(0);
    expect(within(reconcileRegion).getByText("PF3014")).toBeInTheDocument();

    const settleBtn = within(reconcileRegion).getByRole("button", {
      name: /Chốt kết quả & cập nhật lộ trình/i,
    });
    expect(settleBtn).toHaveClass("btn", "btn-sm", "btn-primary");
    fireEvent.click(settleBtn);

    // 20262 remains with only PF3014 preserved; completed courses removed
    const semList = simPanel.querySelector(".roadmap-sem-list");
    expect(semList).not.toBeNull();
    expect(within(semList).getAllByText("HK2 2026–2027").length).toBeGreaterThan(0);
    expect(within(semList).getByText("Dự án kỹ thuật")).toBeInTheDocument();
    expect(within(semList).queryByText("Xử lý tín hiệu số")).not.toBeInTheDocument();
    expect(within(semList).queryByText("Hệ thống nhúng")).not.toBeInTheDocument();
    expect(within(semList).queryByText("Mạng công nghiệp")).not.toBeInTheDocument();
    expect(within(semList).getByText("Thực tập kỹ sư")).toBeInTheDocument();
    assertControlsAndCleanDom(container);
  });

  it("Năm cuối (2210804, K22 CQ Điện - Điện tử): catches EE4337 D+ (diemDat 1) via QĐ 1259 Khoản 14.2 and opens HK9 (20261) Quá hạn with 45% low-credit discount", async () => {
    const profile = {
      mssv: "2210804",
      fullName: "PHAM DUC THINH",
      classCode: "DD22DTTT",
      faculty: "Khoa Điện - Điện tử",
      programName: "Kỹ thuật Điện - Điện tử",
      applyYear: "2022",
    };

    const transcriptCourses = [
      { maHocKy: "20221", maMonHoc: "EE1001", tenMonHoc: "Giải tích mạch 1", soTinChi: 16, diemSo: 8.2, diemChu: "B+", diemDat: "1" },
      { maHocKy: "20222", maMonHoc: "EE1002", tenMonHoc: "Giải tích mạch 2", soTinChi: 16, diemSo: 8.2, diemChu: "B+", diemDat: "1" },
      { maHocKy: "20231", maMonHoc: "EE2001", tenMonHoc: "Trường điện từ", soTinChi: 16, diemSo: 8.2, diemChu: "B+", diemDat: "1" },
      { maHocKy: "20232", maMonHoc: "EE2002", tenMonHoc: "Điện tử công suất", soTinChi: 16, diemSo: 8.2, diemChu: "B+", diemDat: "1" },
      { maHocKy: "20241", maMonHoc: "EE3001", tenMonHoc: "Máy điện", soTinChi: 16, diemSo: 8.2, diemChu: "B+", diemDat: "1" },
      { maHocKy: "20242", maMonHoc: "EE3002", tenMonHoc: "Hệ thống cung cấp điện", soTinChi: 18, diemSo: 8.2, diemChu: "B+", diemDat: "1" },
      { maHocKy: "20251", maMonHoc: "EE4001", tenMonHoc: "Điều khiển hệ thống điện", soTinChi: 18, diemSo: 8.2, diemChu: "B+", diemDat: "1" },
      // HK8 graduation course D+ (4.8, diemDat="1") -> failed under QĐ 1259 Khoản 14.2
      { maHocKy: "20252", maMonHoc: "EE4337", tenMonHoc: "Đồ án tốt nghiệp", soTinChi: 4, diemSo: 4.8, diemChu: "D+", diemDat: "1" },
    ];

    const blocks = [
      {
        id: "grad",
        name: "Tốt nghiệp",
        isRequired: true,
        requiredCredits: 4,
        courses: [{ maMonHoc: "EE4337", tenMonHoc: "Đồ án tốt nghiệp", soTinChi: 4 }],
      },
    ];

    const savedSemesters = [
      {
        semCode: "20252",
        isSummer: false,
        courses: [
          {
            id: "grad_1",
            code: "EE4337",
            name: "Đồ án tốt nghiệp",
            credits: 4,
            letter: "A",
            isGraduation: true,
          },
        ],
        retakes: [],
      },
    ];

    seedSavedRoadmap("2210804", profile, savedSemesters);
    const bundle = buildBundle({
      profile,
      requiredCredits: 120,
      transcriptCourses,
      blocks,
      currentSemesterCode: "252",
    });

    const { simPanel, reconcileRegion, container } = await openReconcileView(bundle);

    expect(within(reconcileRegion).getByText("Có môn chưa đạt")).toBeInTheDocument();
    expect(within(reconcileRegion).getByText("EE4337")).toBeInTheDocument();
    expect(within(reconcileRegion).getByText("Chưa đạt")).toBeInTheDocument();
    expect(within(reconcileRegion).getByText(/QĐ 1259 Khoản 14\.2/i)).toBeInTheDocument();
    expect(within(reconcileRegion).getAllByText("Quá hạn").length).toBeGreaterThan(0);

    const scheduleBtn = within(reconcileRegion).getByRole("button", {
      name: /Tự xếp học lại môn chưa đạt/i,
    });
    expect(scheduleBtn).toHaveClass("btn", "btn-sm", "btn-primary");
    fireEvent.click(scheduleBtn);

    // HK9 (HK1 2026–2027) opened as Quá hạn with EE4337 retake and 45% low-credit discount
    expect(within(simPanel).getAllByText("HK1 2026–2027").length).toBeGreaterThan(0);
    expect(within(simPanel).getByText("Quá hạn")).toBeInTheDocument();
    expect(within(simPanel).getByText("Đồ án tốt nghiệp")).toBeInTheDocument();
    expect(within(simPanel).getByText("Học lại")).toBeInTheDocument();
    expect(within(simPanel).getByText("Giảm 45% mức TC thấp")).toBeInTheDocument();
    assertControlsAndCleanDom(container);
  });

  it("Early grades (2510805, K25 CQ KHMT): honors earlyGrades only when Tính kèm GPA dự kiến is checked, auto-saves on apply, and persists across reload", async () => {
    const profile = {
      mssv: "2510805",
      fullName: "VO THANH TUAN",
      classCode: "MT25KHMT",
      faculty: "Khoa KH&KT Máy tính",
      programName: "Khoa học Máy tính",
      applyYear: "2025",
    };

    const transcriptCourses = [
      { maHocKy: "20251", maMonHoc: "MT1003", tenMonHoc: "Giải tích 1", soTinChi: 4, diemSo: 8.8, diemChu: "A", diemDat: "1" },
      { maHocKy: "20251", maMonHoc: "CO1005", tenMonHoc: "Nhập môn điện toán", soTinChi: 3, diemSo: 8.2, diemChu: "B+", diemDat: "1" },
      { maHocKy: "20252", maMonHoc: "MT1005", tenMonHoc: "Giải tích 2", soTinChi: 4, diemSo: 8.1, diemChu: "B+", diemDat: "1" },
      { maHocKy: "20252", maMonHoc: "CO1027", tenMonHoc: "Kỹ thuật lập trình", soTinChi: 4, diemSo: 8.3, diemChu: "B+", diemDat: "1" },
      { maHocKy: "20261", maMonHoc: "CO2003", tenMonHoc: "Cấu trúc dữ liệu & Giải thuật", soTinChi: 4, diemSo: 8.4, diemChu: "B+", diemDat: "1" },
      { maHocKy: "20261", maMonHoc: "CO2011", tenMonHoc: "Kiến trúc máy tính", soTinChi: 4, diemSo: 8.0, diemChu: "B+", diemDat: "1" },
    ];

    const blocks = [
      {
        id: "core",
        name: "Cơ sở & Chuyên ngành",
        isRequired: true,
        requiredCredits: 40,
        courses: [
          { maMonHoc: "MT1003", tenMonHoc: "Giải tích 1", soTinChi: 4 },
          { maMonHoc: "CO1005", tenMonHoc: "Nhập môn điện toán", soTinChi: 3 },
          { maMonHoc: "MT1005", tenMonHoc: "Giải tích 2", soTinChi: 4 },
          { maMonHoc: "CO1027", tenMonHoc: "Kỹ thuật lập trình", soTinChi: 4 },
          { maMonHoc: "CO2003", tenMonHoc: "Cấu trúc dữ liệu & Giải thuật", soTinChi: 4 },
          { maMonHoc: "CO2011", tenMonHoc: "Kiến trúc máy tính", soTinChi: 4 },
          { maMonHoc: "CO2013", tenMonHoc: "Hệ điều hành", soTinChi: 4 },
          { maMonHoc: "CO2017", tenMonHoc: "Mạng máy tính", soTinChi: 4 },
          { maMonHoc: "CO3001", tenMonHoc: "Công nghệ phần mềm", soTinChi: 4 },
          { maMonHoc: "CO3005", tenMonHoc: "Nguyên lý ngôn ngữ lập trình", soTinChi: 4 },
        ],
      },
    ];

    const savedSemesters = [
      {
        semCode: "20262",
        isSummer: false,
        courses: [
          { id: "e1", code: "CO2013", name: "Hệ điều hành", credits: 4, letter: "B+" },
          { id: "e2", code: "CO2017", name: "Mạng máy tính", credits: 4, letter: "B+" },
        ],
        retakes: [],
      },
      {
        semCode: "20271",
        isSummer: false,
        courses: [
          { id: "e3", code: "CO3001", name: "Công nghệ phần mềm", credits: 4, letter: "B+" },
          { id: "e4", code: "CO3005", name: "Nguyên lý ngôn ngữ lập trình", credits: 4, letter: "B+" },
        ],
        retakes: [],
      },
    ];

    seedSavedRoadmap("2510805", profile, savedSemesters);
    const bundle = buildBundle({
      profile,
      requiredCredits: 128,
      transcriptCourses,
      blocks,
      currentSemesterCode: "262",
    });

    const early262 = [
      {
        maHocKy: "20262",
        maMonHoc: "CO2013",
        tenMonHoc: "Hệ điều hành",
        soTinChi: 4,
        totalGrade: 8.9,
        diemChu: "A",
        components: [],
      },
      {
        maHocKy: "20262",
        maMonHoc: "CO2017",
        tenMonHoc: "Mạng máy tính",
        soTinChi: 4,
        totalGrade: 3.0,
        diemChu: "F",
        components: [],
      },
    ];

    const dataSource = makeDataSource(bundle, { "262": early262 });
    const firstRender = render(<App dataSource={dataSource} />);
    await screen.findByRole("tabpanel", { name: /Tổng quan/i });

    // 1. Open Bảng điểm -> pick 20262 -> click Tải điểm mới
    fireEvent.click(screen.getByRole("tab", { name: /^Bảng điểm$/i }));
    const transcriptPanel = screen.getByRole("tabpanel", { name: /Bảng điểm/i });
    expect(transcriptPanel.querySelector("details")).toBeNull();

    const semSelect = within(transcriptPanel).getByLabelText(/Lọc theo học kỳ/i);
    expect(within(semSelect).getByRole("option", { name: /HK2 2026–2027/i })).toHaveValue("20262");
    fireEvent.change(semSelect, { target: { value: "20262" } });
    expect(semSelect).toHaveValue("20262");

    fireEvent.click(within(transcriptPanel).getByRole("button", { name: /Tải điểm mới/i }));
    const mergeCheckbox = await within(transcriptPanel).findByLabelText(/Tính kèm GPA dự kiến/i);
    expect(dataSource.fetchEarlyGrades).toHaveBeenCalledWith("262");
    expect(mergeCheckbox).not.toBeChecked();

    // 2. While Tính kèm GPA dự kiến is unchecked -> switch to Thử tính điểm -> NO Xem đối soát & NO reconcile card
    fireEvent.click(screen.getByRole("tab", { name: /^Thử tính điểm$/i }));
    const simPanel = screen.getByRole("tabpanel", { name: /Thử tính điểm/i });
    expect(within(simPanel).queryByRole("button", { name: /Xem đối soát/i })).toBeNull();
    expect(simPanel.querySelector('[aria-label="Đối soát lộ trình thực tế"]')).toBeNull();

    // 3. Return to Bảng điểm -> check Tính kèm GPA dự kiến -> switch to Thử tính điểm -> Xem đối soát
    fireEvent.click(screen.getByRole("tab", { name: /^Bảng điểm$/i }));
    const mergeCheckboxAgain = within(screen.getByRole("tabpanel", { name: /Bảng điểm/i })).getByLabelText(
      /Tính kèm GPA dự kiến/i
    );
    fireEvent.click(mergeCheckboxAgain);
    expect(mergeCheckboxAgain).toBeChecked();

    fireEvent.click(screen.getByRole("tab", { name: /^Thử tính điểm$/i }));
    const simPanelAfter = screen.getByRole("tabpanel", { name: /Thử tính điểm/i });
    const viewReconcileBtn = within(simPanelAfter).getByRole("button", { name: /Xem đối soát/i });
    fireEvent.click(viewReconcileBtn);

    const reconcileRegion = within(simPanelAfter).getByRole("region", {
      name: /Đối soát lộ trình thực tế/i,
    });
    expect(within(reconcileRegion).getByText("Có môn chưa đạt")).toBeInTheDocument();
    expect(within(reconcileRegion).getByText("CO2013")).toBeInTheDocument();
    expect(within(reconcileRegion).getByText("Vượt kỳ vọng")).toBeInTheDocument();
    expect(within(reconcileRegion).getByText("CO2017")).toBeInTheDocument();
    expect(within(reconcileRegion).getByText("Chưa đạt")).toBeInTheDocument();
    assertControlsAndCleanDom(firstRender.container);

    // 4. Click 1-click apply "Tự xếp học lại môn chưa đạt" -> verify localStorage auto-saved
    const scheduleBtn = within(reconcileRegion).getByRole("button", {
      name: /Tự xếp học lại môn chưa đạt/i,
    });
    fireEvent.click(scheduleBtn);
    expect(within(simPanelAfter).getByText(/Đã áp dụng và tự động lưu/i)).toBeInTheDocument();

    const savedRaw = localStorage.getItem(getScenariosStorageKey("2510805"));
    expect(savedRaw).not.toBeNull();
    const savedState = JSON.parse(savedRaw);
    const savedSc = savedState.scenarios.find((s) => s.id === savedState.activeId);
    expect(savedSc.mode).toBe("roadmap");
    expect(savedSc.semesters.some((s) => s.semCode === "20262")).toBe(false);
    const savedHk271 = savedSc.semesters.find((s) => s.semCode === "20271");
    expect(savedHk271).toBeDefined();
    expect(savedHk271.retakes.some((r) => r.code === "CO2017")).toBe(true);

    // 5. Unmount & re-render with same 2510805 data -> verify persisted reconciled roadmap is loaded
    cleanup();
    const secondRender = render(<App dataSource={makeDataSource(bundle, { "262": early262 })} />);
    await screen.findByRole("tabpanel", { name: /Tổng quan/i });

    fireEvent.click(screen.getByRole("tab", { name: /^Bảng điểm$/i }));
    const transcriptPanel2 = screen.getByRole("tabpanel", { name: /Bảng điểm/i });
    expect(transcriptPanel2.querySelector("details")).toBeNull();

    fireEvent.click(screen.getByRole("tab", { name: /^Thử tính điểm$/i }));
    const simPanel2 = screen.getByRole("tabpanel", { name: /Thử tính điểm/i });
    fireEvent.click(within(simPanel2).getByRole("button", { name: /^Lộ trình học kỳ$/i }));

    expect(within(simPanel2).queryByText("HK2 2026–2027")).not.toBeInTheDocument();
    expect(within(simPanel2).getAllByText("HK1 2027–2028").length).toBeGreaterThan(0);
    expect(within(simPanel2).getByText("Mạng máy tính")).toBeInTheDocument();
    expect(within(simPanel2).getByText("Học lại")).toBeInTheDocument();

    // 6. Assert clean DOM invariants
    assertControlsAndCleanDom(secondRender.container);
  });
});
