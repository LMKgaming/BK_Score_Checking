// @vitest-environment jsdom
import React from "react";
import { describe, it, expect, vi, afterEach } from "vitest";
import {
  render,
  screen,
  fireEvent,
  cleanup,
  waitFor,
  within,
} from "@testing-library/react";
import "@testing-library/jest-dom/vitest";
import {
  buildTranscriptCsv,
  calculateExactGpa,
  calculateSemesterSummary,
  evaluateGraduationMilestones,
  evaluateRoadmapScenario,
  isCoursePassed,
  isGraduationBlock,
  isGraduationCourse,
  parseSemesterNumeric,
  predictHonors,
} from "@bksc/core";
import { App } from "../src/index.js";

const EMOJI_RE = /\p{Extended_Pictographic}/u;

afterEach(() => {
  cleanup();
  localStorage.clear();
  vi.restoreAllMocks();
});

function buildScholarshipSemesters(transcriptCourses, ctdtBlocks, requiredCredits) {
  const mainSems = [
    ...new Set(
      transcriptCourses
        .map((c) => String(c.maHocKy || "").trim())
        .filter((s) => /^\d{4}[12]$/.test(s))
    ),
  ].sort((a, b) => parseSemesterNumeric(a) - parseSemesterNumeric(b));

  const desc = [];
  for (const sem of mainSems) {
    const semSummary = calculateSemesterSummary(transcriptCourses, sem);
    const semNum = parseSemesterNumeric(sem);
    const upToRows = transcriptCourses.filter((row) => {
      const n = parseSemesterNumeric(row.maHocKy);
      return n === 0 || n <= semNum;
    });
    const cumSummary = calculateExactGpa(
      upToRows,
      { sotctl: `0/${requiredCredits}` },
      { ctdtBlocks }
    );
    desc.unshift({
      maNamHocHocKy: sem,
      diemTBTLHKHe4:
        cumSummary.gradedCredits > 0 ? semSummary.gpa4Round2.toFixed(2) : "0.00",
      diemTBTLChungHe4: cumSummary.gpa4Round2.toFixed(2),
      diemTBTLHKHe10: semSummary.gpa10Round2.toFixed(2),
    });
  }
  return desc;
}

function buildLatestBlockRecordMap(courses, ctdtBlocks) {
  const map = new Map();
  for (const row of courses) {
    const code = String(row.maMonHoc || "").trim().toUpperCase();
    if (!code) continue;
    const isGrad = isGraduationCourse(row, ctdtBlocks);
    const prev = map.get(code);
    if (!prev) {
      map.set(code, row);
      continue;
    }
    const prevPassed =
      isCoursePassed(prev, { isGraduation: isGrad }) ||
      (!isGrad && String(prev.diemDat) === "1");
    const rowPassed =
      isCoursePassed(row, { isGraduation: isGrad }) ||
      (!isGrad && String(row.diemDat) === "1");
    if (rowPassed && (!prevPassed || Number(row.diemSo) >= Number(prev.diemSo))) {
      map.set(code, row);
    } else if (!prevPassed && Number(row.diemSo) >= Number(prev.diemSo)) {
      map.set(code, row);
    }
  }
  return map;
}

function buildPersonaBundle({
  profile,
  requiredCredits,
  courses,
  blocks,
  socialWork = null,
  currentSemesterCode = "261",
  outsideCtdt = [],
}) {
  const transcriptCourses = courses.map((row) => ({ ...row }));
  const rawDefs = blocks.map((def) => ({
    ...def,
    courses: (def.codes || []).map((c) => ({ ...c })),
  }));
  const recordByCode = buildLatestBlockRecordMap(transcriptCourses, rawDefs);

  const ctdtBlocks = blocks.map((def) => {
    const isGradBlock = isGraduationBlock(def);
    let earnedCredits = 0;
    const blockCourses = (def.codes || []).map((entry) => {
      const code = String(entry.maMonHoc || "").trim().toUpperCase();
      const record = recordByCode.get(code);
      const isGrad = isGradBlock || isGraduationCourse(entry, rawDefs);
      const letter = String(record?.diemChu || "").trim().toUpperCase();
      const passed = Boolean(
        record &&
          (isGrad
            ? isCoursePassed(record, { isGraduation: true })
            : isCoursePassed(record, { isGraduation: false }) ||
              ((letter === "MT" || letter === "DT") && String(record.diemDat) === "1"))
      );
      if (passed) earnedCredits += Number(entry.soTinChi) || 0;
      return {
        maMonHoc: code,
        tenMonHoc: entry.tenMonHoc,
        soTinChi: entry.soTinChi,
        diemSo: record ? record.diemSo : null,
        diemChu: record ? record.diemChu : "--",
        passed,
        temporaryPass: false,
        ghichu: null,
      };
    });
    const cappedEarned = def.isRequired
      ? earnedCredits
      : Math.min(Number(def.requiredCredits) || earnedCredits, earnedCredits);
    return {
      id: def.id,
      name: def.name,
      groupType: def.groupType || (def.isRequired ? "Bắt buộc" : "Tự chọn"),
      isRequired: Boolean(def.isRequired),
      requiredCredits: def.requiredCredits,
      earnedCredits: cappedEarned,
      completed: cappedEarned >= def.requiredCredits,
      courses: blockCourses,
    };
  });

  const gpaSummary = calculateExactGpa(
    transcriptCourses,
    { sotctl: `0/${requiredCredits}` },
    { ctdtBlocks }
  );
  const ctdtSummary = {
    masv: profile.mssv,
    sotctl: `${gpaSummary.earnedCredits}/${requiredCredits}`,
    tbtlhe10: `${gpaSummary.gpa10Round2.toFixed(2)}/10`,
    tbtlhe4: `${gpaSummary.gpa4Round1.toFixed(1)}/4.0`,
    mactdt: profile.programCode,
    namapdung: profile.applyYear,
    tenctdt: profile.programName,
    tenkhoa: profile.faculty,
  };
  const scholarshipSemesters = buildScholarshipSemesters(
    transcriptCourses,
    ctdtBlocks,
    requiredCredits
  );
  const predictions = predictHonors(gpaSummary);

  return {
    profile: { ...profile },
    ctdtSummary,
    ctdtBlocks,
    outsideCtdt,
    transcriptCourses,
    transcriptSemesters: scholarshipSemesters.map((s) => ({ ...s })),
    scholarshipSemesters,
    currentSemesterCode,
    gpaSummary,
    predictions,
    socialWork,
    isDemo: false,
    fetchedAt: "2027-03-15T09:00:00.000Z",
  };
}

function makeDataSource(bundle, earlyImpl) {
  return {
    mode: "extension",
    loadInitialData: vi.fn().mockResolvedValue(bundle),
    refresh: vi.fn().mockResolvedValue(bundle),
    fetchEarlyGrades: earlyImpl ? vi.fn(earlyImpl) : vi.fn().mockResolvedValue([]),
    logout: vi.fn().mockResolvedValue(undefined),
  };
}

function spyConsoleError() {
  const unexpected = [];
  const spy = vi.spyOn(console, "error").mockImplementation((...args) => {
    const first = String(args[0] || "");
    if (first.includes("not wrapped in act(")) return;
    unexpected.push(args.map(String).join(" "));
  });
  return { spy, unexpected };
}

function assertUiInvariants(container, unexpectedErrors) {
  expect(unexpectedErrors).toEqual([]);
  const text = container.textContent || "";
  expect(EMOJI_RE.test(text)).toBe(false);
  expect(text).not.toContain("NaN");
  const tabs = [...container.querySelectorAll('[role="tab"]')].map((t) => t.textContent);
  expect(tabs).toEqual(["Tổng quan", "Thử tính điểm", "Bảng điểm"]);
}

function makeCourseList(prefix, totalCredits, startIdx = 1) {
  const list = [];
  let remaining = totalCredits;
  let idx = startIdx;
  while (remaining > 0) {
    const tc = remaining >= 4 && remaining !== 6 && remaining !== 5 ? 4 : remaining >= 3 ? 3 : remaining;
    list.push({
      maMonHoc: `${prefix}${String(idx).padStart(4, "0")}`,
      tenMonHoc: `Học phần ${prefix} ${idx}`,
      soTinChi: tc,
    });
    remaining -= tc;
    idx += 1;
  }
  return list;
}

describe("4-Persona HCMUT Student Lifecycle E2E Suite", () => {
  it("Persona 1: Year 1 K26 Regular CS — 13/128 TC, failed course, 1-sem chart, 2027-2030 tuition, early grades & component caching", async () => {
    const t0 = performance.now();
    const { unexpected } = spyConsoleError();

    const courses = [
      { maHocKy: "20261", maMonHoc: "MT1007", tenMonHoc: "Đại số tuyến tính", soTinChi: 3, diemSo: 3.0, diemChu: "F", diemDat: "0" },
      { maHocKy: "20261", maMonHoc: "MT1003", tenMonHoc: "Giải tích 1", soTinChi: 4, diemSo: 8.7, diemChu: "A", diemDat: "1" },
      { maHocKy: "20261", maMonHoc: "CO1007", tenMonHoc: "Cấu trúc rời rạc cho KHMT", soTinChi: 4, diemSo: 8.2, diemChu: "B+", diemDat: "1" },
      { maHocKy: "20261", maMonHoc: "PH1003", tenMonHoc: "Vật lý 1", soTinChi: 3, diemSo: 7.4, diemChu: "B", diemDat: "1" },
      { maHocKy: "20261", maMonHoc: "SP1031", tenMonHoc: "Triết học Mác - Lênin", soTinChi: 2, diemSo: 6.8, diemChu: "C+", diemDat: "1" },
      { maHocKy: "20261", maMonHoc: "PE1003", tenMonHoc: "Giáo dục thể chất 1", soTinChi: 0, diemSo: null, diemChu: "DT", diemDat: "1" },
    ];

    const blocks = [
      {
        id: "1",
        name: "Đại cương",
        isRequired: true,
        requiredCredits: 38,
        codes: [
          { maMonHoc: "MT1007", tenMonHoc: "Đại số tuyến tính", soTinChi: 3 },
          { maMonHoc: "MT1003", tenMonHoc: "Giải tích 1", soTinChi: 4 },
          { maMonHoc: "PH1003", tenMonHoc: "Vật lý 1", soTinChi: 3 },
          { maMonHoc: "SP1031", tenMonHoc: "Triết học Mác - Lênin", soTinChi: 2 },
          { maMonHoc: "PE1003", tenMonHoc: "Giáo dục thể chất 1", soTinChi: 0 },
          ...makeCourseList("DC", 26, 101),
        ],
      },
      {
        id: "2",
        name: "Cơ sở ngành",
        isRequired: true,
        requiredCredits: 32,
        codes: [
          { maMonHoc: "CO1007", tenMonHoc: "Cấu trúc rời rạc cho KHMT", soTinChi: 4 },
          ...makeCourseList("CO2", 28, 101),
        ],
      },
      {
        id: "3",
        name: "Chuyên ngành",
        isRequired: true,
        requiredCredits: 42,
        codes: makeCourseList("CO3", 42, 101),
      },
      {
        id: "4",
        name: "Tốt nghiệp",
        isRequired: true,
        requiredCredits: 16,
        codes: [
          { maMonHoc: "CO3335", tenMonHoc: "Thực tập ngoài trường", soTinChi: 2 },
          { maMonHoc: "CO4029", tenMonHoc: "Đồ án chuyên ngành", soTinChi: 4 },
          { maMonHoc: "CO4337", tenMonHoc: "Đồ án tốt nghiệp", soTinChi: 6 },
          { maMonHoc: "CO4031", tenMonHoc: "Chuyên đề nghiên cứu KHMT", soTinChi: 4 },
        ],
      },
    ];

    const bundle = buildPersonaBundle({
      profile: {
        mssv: "2610123",
        fullName: "TRẦN GIA BẢO (TEST)",
        classCode: "MT26KHM1",
        faculty: "Khoa KH&KT Máy tính",
        programCode: "DH_KHMT",
        programName: "Khoa học Máy tính",
        applyYear: "2026",
        currentSemesterTitle: "Năm học 2026 - 2027 / Học kỳ 2",
        lastUpdated: "15/03/2027 09:00",
      },
      requiredCredits: 128,
      courses,
      blocks,
      socialWork: { totalDays: 0, activityCount: 0 },
      currentSemesterCode: "262",
    });

    expect(bundle.gpaSummary.earnedCredits).toBe(13);
    expect(bundle.gpaSummary.failedCredits).toBe(3);
    expect(bundle.gpaSummary.retakeCredits).toBe(3);
    expect(bundle.gpaSummary.gpa4Exact).toBe(2.75);

    const earlyImpl = async (sem3) => {
      if (sem3 === "262") {
        return [
          {
            maMonHoc: "CO1027",
            tenMonHoc: "Kỹ thuật lập trình",
            soTinChi: 3,
            maHocKy: "20262",
            totalGrade: 9.0,
            diemChu: "A",
            gpa4: 4.0,
            components: [
              { code: "kt", nameVi: "KT", percentage: 20, grade: "8.5", gradeValue: 8.5 },
              { code: "btl", nameVi: "BTL", percentage: 30, grade: "9.0", gradeValue: 9.0 },
              { code: "thi", nameVi: "Thi", percentage: 50, grade: "9.2", gradeValue: 9.2 },
            ],
          },
          {
            maMonHoc: "MT1005",
            tenMonHoc: "Giải tích 2",
            soTinChi: 4,
            maHocKy: "20262",
            totalGrade: null,
            diemChu: null,
            gpa4: null,
            components: [
              { code: "kt", nameVi: "KT", percentage: 20, grade: "7.5", gradeValue: 7.5 },
            ],
          },
        ];
      }
      if (sem3 === "261") {
        return [
          {
            maMonHoc: "MT1003",
            tenMonHoc: "Giải tích 1",
            soTinChi: 4,
            maHocKy: "20261",
            totalGrade: 8.7,
            diemChu: "A",
            gpa4: 4.0,
            components: [
              { code: "kt", nameVi: "KT", percentage: 30, grade: "8.5", gradeValue: 8.5 },
              { code: "thi", nameVi: "Thi", percentage: 70, grade: "8.8", gradeValue: 8.8 },
            ],
          },
          {
            maMonHoc: "CO1007",
            tenMonHoc: "Cấu trúc rời rạc cho KHMT",
            soTinChi: 4,
            maHocKy: "20261",
            totalGrade: 8.2,
            diemChu: "B+",
            gpa4: 3.5,
            components: [
              { code: "thi", nameVi: "Thi", percentage: 100, grade: "8.2", gradeValue: 8.2 },
            ],
          },
        ];
      }
      return [];
    };

    const dataSource = makeDataSource(bundle, earlyImpl);
    const { container } = render(<App dataSource={dataSource} />);

    // 1. Overview checks
    const overviewPanel = await screen.findByRole("tabpanel", { name: /Tổng quan/i });
    expect(within(overviewPanel).getByText("2.7500")).toBeInTheDocument();
    expect(within(overviewPanel).getByText(/13\s*\/\s*128|13\/128/)).toBeInTheDocument();
    expect(within(overviewPanel).getByText(/Chính quy\s*·\s*K26/)).toBeInTheDocument();
    expect(within(overviewPanel).getByText(/13\/128 TC/)).toBeInTheDocument();
    expect(within(overviewPanel).getByText("TTNT")).toBeInTheDocument();
    expect(within(overviewPanel).getByText("ĐACN")).toBeInTheDocument();
    expect(within(overviewPanel).getByText("KLTN")).toBeInTheDocument();
    expect(within(overviewPanel).queryByText("Đã mở")).toBeNull();
    expect(within(overviewPanel).getByText("Thiếu 71 TC")).toBeInTheDocument();
    expect(within(overviewPanel).getByText("Thiếu 77 TC")).toBeInTheDocument();
    expect(within(overviewPanel).getByText("Thiếu 93 TC")).toBeInTheDocument();
    expect(within(overviewPanel).getByText("0/15 ngày")).toBeInTheDocument();
    expect(within(overviewPanel).getByText("Thiếu 10 ngày ĐATN")).toBeInTheDocument();
    expect(within(overviewPanel).getByText("Học kỳ 20261")).toBeInTheDocument();
    expect(
      within(overviewPanel).getByText(/Biểu đồ xu hướng sẽ hiển thị khi có từ 2 học kỳ/i)
    ).toBeInTheDocument();
    assertUiInvariants(container, unexpected);

    // 2. Simulator checks: MT1007 flagged Học lại, auto-schedule 7 semesters 2027-2030
    fireEvent.click(screen.getByRole("tab", { name: /^Thử tính điểm$/i }));
    const simPanel = screen.getByRole("tabpanel", { name: /Thử tính điểm/i });
    const mt1007Row = within(simPanel).getByText("MT1007").closest("tr");
    expect(mt1007Row).toHaveTextContent("Học lại");

    fireEvent.click(within(simPanel).getByRole("button", { name: /^Lộ trình học kỳ$/i }));
    fireEvent.click(within(simPanel).getByRole("button", { name: /Tự chia lộ trình theo quy chế/i }));

    const semCards = [...simPanel.querySelectorAll(".sem-card")];
    expect(semCards).toHaveLength(7);
    expect(within(simPanel).getByText("Đúng tiến độ")).toBeInTheDocument();
    expect(within(simPanel).queryByText("Quá hạn")).toBeNull();

    const cardTitles = [...simPanel.querySelectorAll(".sem-card-head strong")].map(
      (el) => el.textContent
    );
    expect(cardTitles[0]).toContain("2027");
    expect(cardTitles[cardTitles.length - 1]).toContain("2030");

    // Verify core evaluateRoadmapScenario on 2027-2030 projected tuition rates
    const projectedEval = evaluateRoadmapScenario({
      baseSummary: bundle.gpaSummary,
      profile: bundle.profile,
      ctdtBlocks: bundle.ctdtBlocks,
      transcriptCourses: bundle.transcriptCourses,
      currentSemesterCode: bundle.currentSemesterCode,
      semesters: [
        { semCode: "20271", isSummer: false, courses: [{ id: "p1", credits: 18, letter: "A" }], retakes: [] },
        { semCode: "20281", isSummer: false, courses: [{ id: "p2", credits: 18, letter: "A" }], retakes: [] },
        { semCode: "20291", isSummer: false, courses: [{ id: "p3", credits: 18, letter: "A" }], retakes: [] },
      ],
    });
    const rates = projectedEval.semesters.map((s) => s.tuition.rate.flatPerSem);
    expect(rates).toEqual([16_500_000, 17_750_000, 18_750_000]);
    expect(projectedEval.semesters.every((s) => s.tuition.rate.isProjected)).toBe(true);
    expect(projectedEval.totalTuition).toBe(53_000_000);
    assertUiInvariants(container, unexpected);

    // 3. Transcript checks: early grades 20262, merge checkbox updates GPA, component expansion & caching
    fireEvent.click(screen.getByRole("tab", { name: /^Bảng điểm$/i }));
    const tPanel = screen.getByRole("tabpanel", { name: /Bảng điểm/i });
    expect(tPanel.querySelector("details")).toBeNull();

    fireEvent.click(within(tPanel).getByRole("button", { name: /Tải điểm mới/i }));
    expect(await within(tPanel).findByText(/Kỹ thuật lập trình/)).toBeInTheDocument();
    expect(within(tPanel).getByText(/Giải tích 2/)).toBeInTheDocument();
    expect(dataSource.fetchEarlyGrades).toHaveBeenCalledWith("262");

    // Expand preloaded early course component drawer
    const earlyRow = within(tPanel).getByText("CO1027").closest("tr");
    fireEvent.click(earlyRow);
    expect(earlyRow).toHaveAttribute("aria-expanded", "true");
    expect(within(tPanel.querySelector(".course-comp-drawer")).getByText("9.2")).toBeInTheDocument();

    // Toggle "Tính kèm GPA dự kiến" -> (44 + 3*4.0) / 19 = 56 / 19 = 2.9474
    fireEvent.click(within(tPanel).getByRole("checkbox", { name: /Tính kèm GPA dự kiến/i }));
    fireEvent.click(screen.getByRole("tab", { name: /^Tổng quan$/i }));
    await waitFor(() => {
      expect(within(screen.getByRole("tabpanel", { name: /Tổng quan/i })).getByText("2.9474")).toBeInTheDocument();
    });

    // Return to Transcript and inspect completed 20261 course components -> fetched once and cached
    fireEvent.click(screen.getByRole("tab", { name: /^Bảng điểm$/i }));
    const mt1003Row = within(tPanel).getByText("MT1003").closest("tr");
    fireEvent.click(mt1003Row);
    expect(await within(tPanel).findByText("8.8")).toBeInTheDocument();
    expect(dataSource.fetchEarlyGrades).toHaveBeenCalledTimes(2); // 1 for "262", 1 for "261"

    // Collapse and re-expand MT1003, plus expand sibling CO1007 -> still cached (no extra call)
    fireEvent.click(mt1003Row);
    fireEvent.click(mt1003Row);
    const co1007Row = within(tPanel).getByText("CO1007").closest("tr");
    fireEvent.click(co1007Row);
    await waitFor(() => {
      const detailRow = co1007Row.nextElementSibling;
      expect(detailRow).toHaveClass("expanded-detail-row");
      expect(within(detailRow).getByText("8.2")).toBeInTheDocument();
    });
    expect(dataSource.fetchEarlyGrades).toHaveBeenCalledTimes(2);
    expect(tPanel.querySelector("details")).toBeNull();

    assertUiInvariants(container, unexpected);
    expect(performance.now() - t0).toBeLessThan(10000);
  }, 15000);

  it("Persona 2: Year 2 K25 CTTA CompEng — improvement retake (0% cap), MOS Excel, Retake Optimizer options, CTTA tuition & free-slot tip", async () => {
    const t0 = performance.now();
    const { unexpected } = spyConsoleError();

    // 52 graded credits, 158.5 points -> GPA 3.0481 (3.05 Khá), MT1003 improved C -> A
    const courses = [
      { maHocKy: "20251", maMonHoc: "MT1003", tenMonHoc: "Giải tích 1", soTinChi: 4, diemSo: 6.0, diemChu: "C", diemDat: "1" },
      { maHocKy: "20251", maMonHoc: "PH1003", tenMonHoc: "Vật lý 1", soTinChi: 4, diemSo: 5.8, diemChu: "C", diemDat: "1" },
      { maHocKy: "20251", maMonHoc: "CO1005", tenMonHoc: "Nhập môn điện toán", soTinChi: 3, diemSo: 8.9, diemChu: "A", diemDat: "1" },
      { maHocKy: "20251", maMonHoc: "CO1023", tenMonHoc: "Hệ thống số", soTinChi: 3, diemSo: 6.7, diemChu: "C+", diemDat: "1" },
      { maHocKy: "20251", maMonHoc: "SP1031", tenMonHoc: "Triết học Mác - Lênin", soTinChi: 3, diemSo: 7.4, diemChu: "B", diemDat: "1" },

      { maHocKy: "20252", maMonHoc: "MT1003", tenMonHoc: "Giải tích 1", soTinChi: 4, diemSo: 8.8, diemChu: "A", diemDat: "1" },
      { maHocKy: "20252", maMonHoc: "MT1005", tenMonHoc: "Giải tích 2", soTinChi: 4, diemSo: 7.5, diemChu: "B", diemDat: "1" },
      { maHocKy: "20252", maMonHoc: "MT1007", tenMonHoc: "Đại số tuyến tính", soTinChi: 3, diemSo: 6.8, diemChu: "C+", diemDat: "1" },
      { maHocKy: "20252", maMonHoc: "CO1027", tenMonHoc: "Kỹ thuật lập trình", soTinChi: 3, diemSo: 9.1, diemChu: "A", diemDat: "1" },
      { maHocKy: "20252", maMonHoc: "CH1003", tenMonHoc: "Hóa đại cương", soTinChi: 3, diemSo: 6.1, diemChu: "C", diemDat: "1" },
      { maHocKy: "20252", maMonHoc: "SP1033", tenMonHoc: "Kinh tế chính trị", soTinChi: 2, diemSo: 7.3, diemChu: "B", diemDat: "1" },
      { maHocKy: "20252", maMonHoc: "LA1003", tenMonHoc: "Anh văn 1", soTinChi: 2, diemSo: 8.1, diemChu: "B+", diemDat: "1" },

      { maHocKy: "20261", maMonHoc: "MT2013", tenMonHoc: "Xác suất và Thống kê", soTinChi: 4, diemSo: 7.3, diemChu: "B", diemDat: "1" },
      { maHocKy: "20261", maMonHoc: "CO2003", tenMonHoc: "Cấu trúc dữ liệu và giải thuật", soTinChi: 4, diemSo: 7.5, diemChu: "B", diemDat: "1" },
      { maHocKy: "20261", maMonHoc: "CO2007", tenMonHoc: "Kiến trúc máy tính", soTinChi: 4, diemSo: 7.6, diemChu: "B", diemDat: "1" },
      { maHocKy: "20261", maMonHoc: "CO2011", tenMonHoc: "Mô hình hóa toán học", soTinChi: 3, diemSo: 6.6, diemChu: "C+", diemDat: "1" },
      { maHocKy: "20261", maMonHoc: "CO2013", tenMonHoc: "Hệ cơ sở dữ liệu", soTinChi: 3, diemSo: 8.7, diemChu: "A", diemDat: "1" },
    ];

    const blocks = [
      {
        id: "gen",
        name: "Đại cương",
        isRequired: true,
        requiredCredits: 38,
        codes: [
          { maMonHoc: "MT1003", tenMonHoc: "Giải tích 1", soTinChi: 4 },
          { maMonHoc: "PH1003", tenMonHoc: "Vật lý 1", soTinChi: 4 },
          { maMonHoc: "SP1031", tenMonHoc: "Triết học Mác - Lênin", soTinChi: 3 },
          { maMonHoc: "MT1005", tenMonHoc: "Giải tích 2", soTinChi: 4 },
          { maMonHoc: "MT1007", tenMonHoc: "Đại số tuyến tính", soTinChi: 3 },
          { maMonHoc: "CH1003", tenMonHoc: "Hóa đại cương", soTinChi: 3 },
          { maMonHoc: "SP1033", tenMonHoc: "Kinh tế chính trị", soTinChi: 2 },
          { maMonHoc: "LA1003", tenMonHoc: "Anh văn 1", soTinChi: 2 },
          { maMonHoc: "MT2013", tenMonHoc: "Xác suất và Thống kê", soTinChi: 4 },
          ...makeCourseList("DC", 9, 201),
        ],
      },
      {
        id: "core",
        name: "Cơ sở ngành",
        isRequired: true,
        requiredCredits: 34,
        codes: [
          { maMonHoc: "CO1005", tenMonHoc: "Nhập môn điện toán", soTinChi: 3 },
          { maMonHoc: "CO1023", tenMonHoc: "Hệ thống số", soTinChi: 3 },
          { maMonHoc: "CO1027", tenMonHoc: "Kỹ thuật lập trình", soTinChi: 3 },
          { maMonHoc: "CO2003", tenMonHoc: "Cấu trúc dữ liệu và giải thuật", soTinChi: 4 },
          { maMonHoc: "CO2007", tenMonHoc: "Kiến trúc máy tính", soTinChi: 4 },
          { maMonHoc: "CO2011", tenMonHoc: "Mô hình hóa toán học", soTinChi: 3 },
          { maMonHoc: "CO2013", tenMonHoc: "Hệ cơ sở dữ liệu", soTinChi: 3 },
          ...makeCourseList("CE2", 11, 201),
        ],
      },
      {
        id: "spec",
        name: "Chuyên ngành",
        isRequired: true,
        requiredCredits: 40,
        codes: makeCourseList("CE3", 40, 201),
      },
      {
        id: "grad",
        name: "Tốt nghiệp",
        isRequired: true,
        requiredCredits: 16,
        codes: [
          { maMonHoc: "CO3335", tenMonHoc: "Thực tập ngoài trường", soTinChi: 2 },
          { maMonHoc: "CO4029", tenMonHoc: "Đồ án chuyên ngành", soTinChi: 4 },
          { maMonHoc: "CO4337", tenMonHoc: "Đồ án tốt nghiệp", soTinChi: 6 },
          { maMonHoc: "CO4031", tenMonHoc: "Chuyên đề KTMT", soTinChi: 4 },
        ],
      },
    ];

    const bundle = buildPersonaBundle({
      profile: {
        mssv: "2550456",
        fullName: "LÊ NGỌC MINH ANH (TEST)",
        classCode: "MT25KH1",
        faculty: "Khoa KH&KT Máy tính",
        programCode: "CLC_KTMT",
        programName: "Kỹ thuật Máy tính (Chất lượng cao)",
        applyYear: "2025",
        currentSemesterTitle: "Năm học 2026 - 2027 / Học kỳ 2",
        lastUpdated: "15/03/2027 09:00",
      },
      requiredCredits: 128,
      courses,
      blocks,
      socialWork: { totalDays: 6, activityCount: 4 },
      currentSemesterCode: "262",
    });

    expect(bundle.gpaSummary.earnedCredits).toBe(52);
    expect(bundle.gpaSummary.gpa4Round2).toBe(3.05);
    expect(bundle.gpaSummary.retakeRatio).toBe(0);
    expect(bundle.gpaSummary.improvementCredits).toBe(4);

    const dataSource = makeDataSource(bundle, async (sem3) => {
      if (sem3 === "261") {
        return [
          {
            maMonHoc: "CO2013",
            tenMonHoc: "Hệ cơ sở dữ liệu",
            soTinChi: 3,
            maHocKy: "20261",
            totalGrade: 8.7,
            diemChu: "A",
            gpa4: 4.0,
            components: [
              { code: "kt", nameVi: "KT", percentage: 25, grade: "8.5", gradeValue: 8.5 },
              { code: "btl", nameVi: "BTL", percentage: 25, grade: "9.0", gradeValue: 9.0 },
              { code: "thi", nameVi: "Thi", percentage: 50, grade: "8.7", gradeValue: 8.7 },
            ],
          },
        ];
      }
      return [];
    });

    const { container } = render(<App dataSource={dataSource} />);

    // 1. Overview checks
    const overviewPanel = await screen.findByRole("tabpanel", { name: /Tổng quan/i });
    expect(within(overviewPanel).getByText(/Chất lượng cao \/ Tiếng Anh\s*·\s*K25/)).toBeInTheDocument();
    expect(within(overviewPanel).getByText(/Cải thiện: 4 TC · không tính trần/)).toBeInTheDocument();
    expect(within(overviewPanel).getByText("6/15 ngày")).toBeInTheDocument();
    expect(within(overviewPanel).getByText("Thiếu 4 ngày ĐATN")).toBeInTheDocument();

    const mosCb = within(overviewPanel).getByRole("checkbox", { name: /MOS Excel/i });
    expect(mosCb).not.toBeChecked();
    fireEvent.click(mosCb);
    expect(mosCb).toBeChecked();
    assertUiInvariants(container, unexpected);

    // 2. Simulator -> Retake Optimizer
    fireEvent.click(screen.getByRole("tab", { name: /^Thử tính điểm$/i }));
    const simPanel = screen.getByRole("tabpanel", { name: /Thử tính điểm/i });
    fireEvent.click(within(simPanel).getByRole("button", { name: /^Tối ưu cải thiện$/i }));

    fireEvent.change(within(simPanel).getByLabelText(/Mục tiêu xếp loại/i), {
      target: { value: "very_good" },
    });
    fireEvent.click(within(simPanel).getByRole("button", { name: /Gợi ý tổ hợp tối ưu/i }));

    const resultRegion = await within(simPanel).findByRole("region", {
      name: /Kết quả gợi ý cải thiện/i,
    });
    const optionCards = [...resultRegion.querySelectorAll(".optimizer-option-card")];
    expect(optionCards.length).toBeGreaterThanOrEqual(2);
    expect(optionCards[0]).toHaveAttribute("aria-pressed", "true");

    // Switch to another option and apply
    fireEvent.click(optionCards[1]);
    expect(optionCards[1]).toHaveAttribute("aria-pressed", "true");
    fireEvent.click(within(resultRegion).getByRole("button", { name: /Áp dụng vào kịch bản/i }));
    expect(within(simPanel).getByText(/Đã áp dụng/i)).toBeInTheDocument();

    // Confirm GPA and retakeOverrides updated in Danh sách môn
    fireEvent.click(within(simPanel).getByRole("button", { name: /^Danh sách môn$/i }));
    const retakeTargetSelects = within(simPanel).getAllByLabelText(/^Điểm mục tiêu /);
    expect(retakeTargetSelects.length).toBeGreaterThanOrEqual(1);
    expect(retakeTargetSelects[0]).toHaveValue("A");
    expect(within(simPanel).getByText(/GPA dự kiến/i)).toBeInTheDocument();
    const simBar = simPanel.querySelector(".sim-bar");
    expect(simBar).toHaveTextContent(/\+0\.\d{4}/);
    expect(simBar).toHaveTextContent(/Xét TN:\s*3\.\d{2}/);

    // 3. Simulator -> Lộ trình học kỳ with CTTA K25 special rate & free-slot tip
    fireEvent.click(within(simPanel).getByRole("button", { name: /^Lộ trình học kỳ$/i }));
    fireEvent.change(within(simPanel).getByLabelText("Hệ đào tạo"), {
      target: { value: "CTTA" },
    });
    fireEvent.change(within(simPanel).getByLabelText("Diện học phí đặc thù"), {
      target: { value: "ctta_k25_special" },
    });
    fireEvent.click(within(simPanel).getByRole("button", { name: /Tự chia lộ trình theo quy chế/i }));

    // Check CTTA rate (>= 40,000,000 VND per standard main semester) and free-slot tip
    const tuitionTotals = [...simPanel.querySelectorAll(".sem-tuition-total")].map((el) =>
      Number((el.textContent || "").replace(/[^\d]/g, ""))
    );
    expect(tuitionTotals.some((v) => v >= 40_000_000)).toBe(true);
    expect(
      within(simPanel).getAllByText(/TC trống trong mức trần 18 TC/i).length
    ).toBeGreaterThanOrEqual(1);
    assertUiInvariants(container, unexpected);

    // 4. Transcript -> Chương trình học: Major GPA strip, block selector, component drawer, zero <details>
    fireEvent.click(screen.getByRole("tab", { name: /^Bảng điểm$/i }));
    const tPanel = screen.getByRole("tabpanel", { name: /Bảng điểm/i });
    fireEvent.click(within(tPanel).getByRole("button", { name: /^Chương trình học$/i }));

    expect(tPanel.querySelector("details")).toBeNull();
    const majorBar = tPanel.querySelector(".major-gpa-bar");
    expect(majorBar).not.toBeNull();
    expect(within(majorBar).getByText("Major GPA")).toBeInTheDocument();
    const coreMajorChip = within(majorBar).getByRole("button", { name: /Cơ sở ngành/i });
    expect(coreMajorChip).toHaveAttribute("aria-pressed", "true");
    fireEvent.click(coreMajorChip);
    expect(coreMajorChip).toHaveAttribute("aria-pressed", "false");
    fireEvent.click(coreMajorChip);
    expect(coreMajorChip).toHaveAttribute("aria-pressed", "true");

    const sidebar = tPanel.querySelector(".ctdt-block-list");
    fireEvent.click(within(sidebar).getByRole("button", { name: /Cơ sở ngành/i }));
    const co2013Row = within(tPanel).getByText("CO2013").closest("tr");
    fireEvent.click(co2013Row);
    await waitFor(() => {
      const detailRow = co2013Row.nextElementSibling;
      expect(detailRow).toHaveClass("expanded-detail-row");
      expect(within(detailRow).getByText("8.7")).toBeInTheDocument();
    });
    expect(tPanel.querySelector("details")).toBeNull();

    assertUiInvariants(container, unexpected);
    expect(performance.now() - t0).toBeLessThan(10000);
  }, 15000);

  it("Persona 3: Year 3 K24 PFIEV — 96/150 TC (elective over-credit 3 TC excluded), 4 PFIEV gates, KKHT, summer internship roll-up & comparison", async () => {
    const t0 = performance.now();
    const { unexpected } = spyConsoleError();

    // 99 TC attempted across 5 semesters (96 counted after 3 TC surplus elective PF3903 excluded):
    // 27 TC A (108) + 32 TC B+ (112) + 28 TC B (84) + 6 TC C+ (15) + 3 TC C (6) = 325 / 96 = 3.3854
    const courses = [
      // 20241: 19 TC (>= 14 TC, no F, GPA >= 2.50 -> KKHT eligible)
      { maHocKy: "20241", maMonHoc: "PF1001", tenMonHoc: "Toán giải tích PFIEV 1", soTinChi: 4, diemSo: 8.8, diemChu: "A", diemDat: "1" },
      { maHocKy: "20241", maMonHoc: "PF1002", tenMonHoc: "Đại số tuyến tính PFIEV", soTinChi: 4, diemSo: 8.2, diemChu: "B+", diemDat: "1" },
      { maHocKy: "20241", maMonHoc: "PF1003", tenMonHoc: "Vật lý đại cương 1", soTinChi: 4, diemSo: 7.5, diemChu: "B", diemDat: "1" },
      { maHocKy: "20241", maMonHoc: "PF1004", tenMonHoc: "Tin học cơ sở", soTinChi: 4, diemSo: 8.9, diemChu: "A", diemDat: "1" },
      { maHocKy: "20241", maMonHoc: "PF1005", tenMonHoc: "Tiếng Pháp 1", soTinChi: 3, diemSo: 8.1, diemChu: "B+", diemDat: "1" },

      // 20242: 20 TC
      { maHocKy: "20242", maMonHoc: "PF1006", tenMonHoc: "Toán giải tích PFIEV 2", soTinChi: 4, diemSo: 8.6, diemChu: "A", diemDat: "1" },
      { maHocKy: "20242", maMonHoc: "PF1007", tenMonHoc: "Vật lý đại cương 2", soTinChi: 4, diemSo: 8.3, diemChu: "B+", diemDat: "1" },
      { maHocKy: "20242", maMonHoc: "PF1008", tenMonHoc: "Cấu trúc rời rạc", soTinChi: 4, diemSo: 7.4, diemChu: "B", diemDat: "1" },
      { maHocKy: "20242", maMonHoc: "PF1009", tenMonHoc: "Tiếng Pháp 2", soTinChi: 4, diemSo: 7.6, diemChu: "B", diemDat: "1" },
      { maHocKy: "20242", maMonHoc: "PF1010", tenMonHoc: "Triết học", soTinChi: 4, diemSo: 6.8, diemChu: "C+", diemDat: "1" },

      // 20251: 20 TC
      { maHocKy: "20251", maMonHoc: "PF2001", tenMonHoc: "Xác suất thống kê", soTinChi: 4, diemSo: 8.7, diemChu: "A", diemDat: "1" },
      { maHocKy: "20251", maMonHoc: "PF2002", tenMonHoc: "Cấu trúc dữ liệu", soTinChi: 4, diemSo: 8.2, diemChu: "B+", diemDat: "1" },
      { maHocKy: "20251", maMonHoc: "PF2003", tenMonHoc: "Kiến trúc máy tính", soTinChi: 4, diemSo: 8.1, diemChu: "B+", diemDat: "1" },
      { maHocKy: "20251", maMonHoc: "PF2004", tenMonHoc: "Cơ sở dữ liệu", soTinChi: 4, diemSo: 7.5, diemChu: "B", diemDat: "1" },
      { maHocKy: "20251", maMonHoc: "PF2005", tenMonHoc: "Tiếng Pháp 3", soTinChi: 4, diemSo: 7.4, diemChu: "B", diemDat: "1" },

      // 20252: 20 TC
      { maHocKy: "20252", maMonHoc: "PF2006", tenMonHoc: "Hệ điều hành", soTinChi: 4, diemSo: 8.6, diemChu: "A", diemDat: "1" },
      { maHocKy: "20252", maMonHoc: "PF2007", tenMonHoc: "Mạng máy tính", soTinChi: 4, diemSo: 8.3, diemChu: "B+", diemDat: "1" },
      { maHocKy: "20252", maMonHoc: "PF2008", tenMonHoc: "Công nghệ phần mềm", soTinChi: 4, diemSo: 7.6, diemChu: "B", diemDat: "1" },
      { maHocKy: "20252", maMonHoc: "PF2009", tenMonHoc: "Tiếng Pháp 4", soTinChi: 4, diemSo: 8.0, diemChu: "B+", diemDat: "1" },
      { maHocKy: "20252", maMonHoc: "PF2010", tenMonHoc: "Kỹ năng mềm", soTinChi: 4, diemSo: 7.3, diemChu: "B", diemDat: "1" },

      // 20261: 11 TC core + 9 TC elective (6 required + 3 surplus excluded) = 20 TC
      { maHocKy: "20261", maMonHoc: "PF2011", tenMonHoc: "Trí tuệ nhân tạo", soTinChi: 4, diemSo: 8.8, diemChu: "A", diemDat: "1" },
      { maHocKy: "20261", maMonHoc: "PF2012", tenMonHoc: "Phát triển ứng dụng", soTinChi: 2, diemSo: 6.7, diemChu: "C+", diemDat: "1" },
      { maHocKy: "20261", maMonHoc: "PF2013", tenMonHoc: "An toàn thông tin", soTinChi: 2, diemSo: 8.2, diemChu: "B+", diemDat: "1" },
      { maHocKy: "20261", maMonHoc: "PF2014", tenMonHoc: "Kinh tế kỹ thuật", soTinChi: 3, diemSo: 6.0, diemChu: "C", diemDat: "1" },
      { maHocKy: "20261", maMonHoc: "PF3901", tenMonHoc: "Tự chọn Pháp 1", soTinChi: 3, diemSo: 8.9, diemChu: "A", diemDat: "1" },
      { maHocKy: "20261", maMonHoc: "PF3902", tenMonHoc: "Tự chọn Pháp 2", soTinChi: 3, diemSo: 8.1, diemChu: "B+", diemDat: "1" },
      { maHocKy: "20261", maMonHoc: "PF3903", tenMonHoc: "Tự chọn Pháp 3", soTinChi: 3, diemSo: 6.0, diemChu: "C", diemDat: "1" },
    ];

    const blocks = [
      {
        id: "gen",
        name: "Đại cương PFIEV",
        isRequired: true,
        requiredCredits: 48,
        codes: courses.slice(0, 12).map((c) => ({
          maMonHoc: c.maMonHoc,
          tenMonHoc: c.tenMonHoc,
          soTinChi: c.soTinChi,
        })),
      },
      {
        id: "core",
        name: "Cơ sở ngành PFIEV",
        isRequired: true,
        requiredCredits: 42,
        codes: courses.slice(12, 24).map((c) => ({
          maMonHoc: c.maMonHoc,
          tenMonHoc: c.tenMonHoc,
          soTinChi: c.soTinChi,
        })),
      },
      {
        id: "elec",
        name: "Tự chọn liên ngành",
        isRequired: false,
        requiredCredits: 6,
        codes: [
          { maMonHoc: "PF3901", tenMonHoc: "Tự chọn Pháp 1", soTinChi: 3 },
          { maMonHoc: "PF3902", tenMonHoc: "Tự chọn Pháp 2", soTinChi: 3 },
          { maMonHoc: "PF3903", tenMonHoc: "Tự chọn Pháp 3", soTinChi: 3 },
        ],
      },
      {
        id: "spec",
        name: "Chuyên ngành PFIEV",
        isRequired: true,
        requiredCredits: 36,
        codes: makeCourseList("PF3", 36, 101),
      },
      {
        id: "grad",
        name: "Tốt nghiệp PFIEV",
        isRequired: true,
        requiredCredits: 18,
        codes: [
          { maMonHoc: "PF3335", tenMonHoc: "Thực tập kỹ thuật", soTinChi: 2 },
          { maMonHoc: "PF4335", tenMonHoc: "Thực tập kỹ sư", soTinChi: 4 },
          { maMonHoc: "PF4029", tenMonHoc: "Đồ án chuyên ngành", soTinChi: 4 },
          { maMonHoc: "PF4337", tenMonHoc: "Đồ án tốt nghiệp", soTinChi: 8 },
        ],
      },
    ];

    const bundle = buildPersonaBundle({
      profile: {
        mssv: "2410789",
        fullName: "PHẠM HOÀNG NAM (TEST)",
        classCode: "VP24KHM1",
        faculty: "Khoa KH&KT Máy tính",
        programCode: "PFIEV_CNTT",
        programName: "Kỹ sư Chất lượng cao Việt-Pháp (PFIEV)",
        applyYear: "2024",
        currentSemesterTitle: "Năm học 2026 - 2027 / Học kỳ 2",
        lastUpdated: "15/03/2027 09:00",
      },
      requiredCredits: 150,
      courses,
      blocks,
      socialWork: { totalDays: 11.5, activityCount: 7 },
      currentSemesterCode: "262",
    });

    // Core Khoản 15.1 verification
    expect(bundle.gpaSummary.excludedSurplusElectiveCredits).toBe(3);
    expect(bundle.gpaSummary.excludedSurplusElectiveCourses.map((c) => c.maMonHoc)).toEqual(["PF3903"]);
    expect(bundle.gpaSummary.earnedCredits).toBe(96);
    expect(bundle.gpaSummary.gpa4Exact).toBe(3.3854);
    expect(bundle.gpaSummary.gpa4Round2).toBe(3.39);

    const dataSource = makeDataSource(bundle);
    const { container } = render(<App dataSource={dataSource} />);

    // 1. Overview checks: PFIEV label, K24, 4 gates (52% Đã mở; 72%, 76%, 86% locked), CTXH
    const overviewPanel = await screen.findByRole("tabpanel", { name: /Tổng quan/i });
    expect(within(overviewPanel).getByText(/PFIEV \(Việt-Pháp\)\s*·\s*K24/)).toBeInTheDocument();
    expect(within(overviewPanel).getByText("TT kỹ thuật")).toBeInTheDocument();
    expect(within(overviewPanel).getByText("TT kỹ sư")).toBeInTheDocument();
    expect(within(overviewPanel).getByText("ĐACN")).toBeInTheDocument();
    expect(within(overviewPanel).getByText("KLTN")).toBeInTheDocument();
    expect(within(overviewPanel).getAllByText("Đã mở")).toHaveLength(1);
    expect(within(overviewPanel).getByText("Thiếu 12 TC")).toBeInTheDocument();
    expect(within(overviewPanel).getByText("Thiếu 18 TC")).toBeInTheDocument();
    expect(within(overviewPanel).getByText("Thiếu 33 TC")).toBeInTheDocument();
    expect(within(overviewPanel).getByText("11.5/15 ngày")).toBeInTheDocument();
    expect(within(overviewPanel).getByText("Đủ ĐATN · thiếu 3.5 ngày")).toBeInTheDocument();
    assertUiInvariants(container, unexpected);

    // 2. Transcript -> Theo học kỳ -> PF3903 shows Vượt trần TC + muted note; 20241 shows KKHT academic eligibility in .sem-summary-bar
    fireEvent.click(screen.getByRole("tab", { name: /^Bảng điểm$/i }));
    const tPanel = screen.getByRole("tabpanel", { name: /Bảng điểm/i });
    expect(tPanel.querySelector("details")).toBeNull();

    const pf3903Row = within(tPanel).getByText("PF3903").closest("tr");
    expect(pf3903Row).not.toBeNull();
    expect(within(pf3903Row).getByText("Vượt trần TC")).toBeInTheDocument();
    expect(
      within(tPanel).getByText(/Đã loại 3 TC tự chọn vượt định mức.*15\.1/i)
    ).toBeInTheDocument();

    fireEvent.change(within(tPanel).getByLabelText(/Lọc theo học kỳ/i), {
      target: { value: "20241" },
    });
    const semBar = tPanel.querySelector(".sem-summary-bar");
    expect(semBar).not.toBeNull();
    expect(within(semBar).getByText(/Đủ chuẩn xét KKHT/i)).toBeInTheDocument();

    // 3. Simulator -> 2 scenarios: Scenario 1 standard roadmap, Scenario 2 with summer internship roll-up
    fireEvent.click(screen.getByRole("tab", { name: /^Thử tính điểm$/i }));
    const simPanel = screen.getByRole("tabpanel", { name: /Thử tính điểm/i });

    fireEvent.click(within(simPanel).getByRole("button", { name: /^Lộ trình học kỳ$/i }));
    fireEvent.click(within(simPanel).getByRole("button", { name: /Tự chia lộ trình theo quy chế/i }));

    // Create 2nd scenario and schedule WITH summer term (auto-places internship in summer -> rolls up to preceding HK2)
    fireEvent.click(within(simPanel).getByRole("button", { name: /\+ Tạo kịch bản/i }));
    fireEvent.click(within(simPanel).getByRole("checkbox", { name: /Thêm HK hè/i }));
    fireEvent.click(within(simPanel).getByRole("button", { name: /Tự chia lộ trình theo quy chế/i }));

    expect(within(simPanel).getByText(/Gộp thực tập hè: 6 TC/i)).toBeInTheDocument();

    const compareRegion = within(simPanel).getByRole("region", { name: /So sánh kịch bản/i });
    const rows = [...compareRegion.querySelectorAll("tbody tr")];
    expect(rows).toHaveLength(2);
    expect(rows[0]).toHaveTextContent("Kịch bản 1");
    expect(rows[1]).toHaveTextContent("Kịch bản 2");
    expect(rows[0].querySelector('td[data-label="Học phí ước tính"]')).toHaveTextContent("đ");
    expect(rows[1].querySelector('td[data-label="Học phí ước tính"]')).toHaveTextContent("đ");
    expect(rows[1].querySelector('td[data-label="Mốc ra trường"]')).toHaveTextContent("HK");

    assertUiInvariants(container, unexpected);
    expect(performance.now() - t0).toBeLessThan(10000);
  }, 15000);

  it("Persona 4: Final-Year K22 Regular EE — EE4337 D+ graduation fail, >5% retake demotion, BOM/CRLF/formula CSV, HK9 overdue & 45% discount", async () => {
    const t0 = performance.now();
    const { unexpected } = spyConsoleError();

    // 120 passed TC (54 A, 45 B+, 21 B = 436.5 pts) + EE4337 4 TC D+ (6.0 pts) = 442.5 / 124 = 3.5685 (3.57)
    // Plus 8 TC failed & retaken (EE1001 4 TC, EE2001 4 TC) -> 8/128 = 6.25% > 5%
    const courses = [
      // 20221: 12 passed + 4 F = 16 TC
      { maHocKy: "20221", maMonHoc: "EE1001", tenMonHoc: "Mạch điện 1", soTinChi: 4, diemSo: 2.5, diemChu: "F", diemDat: "0" },
      { maHocKy: "20221", maMonHoc: "MT1003", tenMonHoc: "Giải tích 1", soTinChi: 4, diemSo: 8.8, diemChu: "A", diemDat: "1" },
      { maHocKy: "20221", maMonHoc: "PH1003", tenMonHoc: "Vật lý 1", soTinChi: 4, diemSo: 8.1, diemChu: "B+", diemDat: "1" },
      { maHocKy: "20221", maMonHoc: "SP1031", tenMonHoc: "Triết học Mác - Lênin", soTinChi: 4, diemSo: 7.4, diemChu: "B", diemDat: "1" },

      // 20222: 16 TC passed (incl retake EE1001 -> A)
      { maHocKy: "20222", maMonHoc: "EE1001", tenMonHoc: "Mạch điện 1", soTinChi: 4, diemSo: 8.9, diemChu: "A", diemDat: "1" },
      { maHocKy: "20222", maMonHoc: "MT1005", tenMonHoc: "Giải tích 2", soTinChi: 4, diemSo: 8.2, diemChu: "B+", diemDat: "1" },
      { maHocKy: "20222", maMonHoc: "MT1007", tenMonHoc: "Đại số tuyến tính", soTinChi: 4, diemSo: 8.7, diemChu: "A", diemDat: "1" },
      { maHocKy: "20222", maMonHoc: "EE1003", tenMonHoc: "Kỹ thuật số", soTinChi: 4, diemSo: 7.5, diemChu: "B", diemDat: "1" },

      // 20231: 12 passed + 4 F = 16 TC
      { maHocKy: "20231", maMonHoc: "EE2001", tenMonHoc: "Trường điện từ", soTinChi: 4, diemSo: 3.0, diemChu: "F", diemDat: "0" },
      { maHocKy: "20231", maMonHoc: "EE2003", tenMonHoc: "Điện tử cơ bản", soTinChi: 4, diemSo: 8.6, diemChu: "A", diemDat: "1" },
      { maHocKy: "20231", maMonHoc: "MT2013", tenMonHoc: "Xác suất thống kê", soTinChi: 4, diemSo: 8.3, diemChu: "B+", diemDat: "1" },
      { maHocKy: "20231", maMonHoc: "LA1003", tenMonHoc: "Anh văn 1", soTinChi: 4, diemSo: 7.6, diemChu: "B", diemDat: "1" },

      // 20232: 16 TC passed (incl retake EE2001 -> A)
      { maHocKy: "20232", maMonHoc: "EE2001", tenMonHoc: "Trường điện từ", soTinChi: 4, diemSo: 8.8, diemChu: "A", diemDat: "1" },
      { maHocKy: "20232", maMonHoc: "EE2005", tenMonHoc: "Tín hiệu và hệ thống", soTinChi: 4, diemSo: 8.1, diemChu: "B+", diemDat: "1" },
      { maHocKy: "20232", maMonHoc: "EE2007", tenMonHoc: "Vi xử lý", soTinChi: 4, diemSo: 8.7, diemChu: "A", diemDat: "1" },
      { maHocKy: "20232", maMonHoc: "EE2009", tenMonHoc: "Máy điện", soTinChi: 4, diemSo: 7.4, diemChu: "B", diemDat: "1" },

      // 20241: 16 TC passed
      { maHocKy: "20241", maMonHoc: "EE3001", tenMonHoc: "Điều khiển tự động", soTinChi: 4, diemSo: 8.9, diemChu: "A", diemDat: "1" },
      { maHocKy: "20241", maMonHoc: "EE3003", tenMonHoc: "Điện tử công suất", soTinChi: 4, diemSo: 8.2, diemChu: "B+", diemDat: "1" },
      { maHocKy: "20241", maMonHoc: "EE3005", tenMonHoc: "Hệ thống cung cấp điện", soTinChi: 4, diemSo: 8.6, diemChu: "A", diemDat: "1" },
      { maHocKy: "20241", maMonHoc: "EE3007", tenMonHoc: "Đo lường điện", soTinChi: 4, diemSo: 8.1, diemChu: "B+", diemDat: "1" },

      // 20242: 16 TC passed
      { maHocKy: "20242", maMonHoc: "EE3009", tenMonHoc: "Truyền động điện", soTinChi: 4, diemSo: 8.8, diemChu: "A", diemDat: "1" },
      { maHocKy: "20242", maMonHoc: "EE3011", tenMonHoc: "Mạng điện", soTinChi: 4, diemSo: 8.3, diemChu: "B+", diemDat: "1" },
      { maHocKy: "20242", maMonHoc: "EE3013", tenMonHoc: "Thiết kế mạch số", soTinChi: 4, diemSo: 8.7, diemChu: "A", diemDat: "1" },
      { maHocKy: "20242", maMonHoc: "EE3015", tenMonHoc: "Lý thuyết điều khiển", soTinChi: 4, diemSo: 8.0, diemChu: "B+", diemDat: "1" },

      // 20251: 16 TC passed
      { maHocKy: "20251", maMonHoc: "EE3017", tenMonHoc: "Kỹ thuật cao áp", soTinChi: 4, diemSo: 8.6, diemChu: "A", diemDat: "1" },
      { maHocKy: "20251", maMonHoc: "EE3019", tenMonHoc: "Bảo vệ rơle", soTinChi: 4, diemSo: 8.2, diemChu: "B+", diemDat: "1" },
      { maHocKy: "20251", maMonHoc: "EE3021", tenMonHoc: "Nhà máy điện", soTinChi: 4, diemSo: 8.9, diemChu: "A", diemDat: "1" },
      { maHocKy: "20251", maMonHoc: "EE3023", tenMonHoc: "PLC và SCADA", soTinChi: 4, diemSo: 8.1, diemChu: "B+", diemDat: "1" },

      // 20252: 16 TC passed (5 B+ = 17 TC? Wait: we need 45 B+ (11*4 + 1 = 45) & 21 B (5*4 + 1 = 21) & 54 A (13*4 + 2 = 54))
      // Above (20221..20251): A = 11*4 = 44; B+ = 11*4 = 44; B = 4*4 = 16 -> sum = 104 TC.
      // Remaining 16 TC in 20252: 10 A + 1 B+ + 5 B = 16 TC!
      { maHocKy: "20252", maMonHoc: "EE4001", tenMonHoc: "Đồ án chuyên ngành", soTinChi: 4, diemSo: 8.8, diemChu: "A", diemDat: "1" },
      { maHocKy: "20252", maMonHoc: "EE4003", tenMonHoc: "Thực tập ngoài trường", soTinChi: 2, diemSo: 8.7, diemChu: "A", diemDat: "1" },
      { maHocKy: "20252", maMonHoc: "EE4005", tenMonHoc: "Hệ thống nhúng", soTinChi: 4, diemSo: 8.2, diemChu: "B+", diemDat: "1" },
      { maHocKy: "20252", maMonHoc: "EE4007", tenMonHoc: "An toàn điện", soTinChi: 1, diemSo: 8.2, diemChu: "B+", diemDat: "1" },
      { maHocKy: "20252", maMonHoc: "EE4009", tenMonHoc: "Tối ưu hóa hệ thống", soTinChi: 5, diemSo: 7.4, diemChu: "B", diemDat: "1" },
      // Graduation course D+ (4.8) marked diemDat: "1" by MyBK -> must FAIL under Khoản 14.2!
      { maHocKy: "20252", maMonHoc: "EE4337", tenMonHoc: "Đồ án tốt nghiệp", soTinChi: 4, diemSo: 4.8, diemChu: "D+", diemDat: "1" },
    ];

    const passedBeforeGrad = courses.filter((c) => c.maMonHoc !== "EE4337" && c.diemDat === "1");
    const uniquePassed = [...new Map(passedBeforeGrad.map((c) => [c.maMonHoc, c])).values()];
    const blocks = [
      {
        id: "gen_core_spec",
        name: "Khối kiến thức ngành ĐĐT",
        isRequired: true,
        requiredCredits: 120,
        codes: uniquePassed.map((c) => ({
          maMonHoc: c.maMonHoc,
          tenMonHoc: c.tenMonHoc,
          soTinChi: c.soTinChi,
        })),
      },
      {
        id: "grad",
        name: "Tốt nghiệp",
        isRequired: true,
        requiredCredits: 8,
        codes: [
          { maMonHoc: "EE4337", tenMonHoc: "Đồ án tốt nghiệp", soTinChi: 4 },
          { maMonHoc: "EE4031", tenMonHoc: "Chuyên đề tốt nghiệp ĐĐT", soTinChi: 4 },
        ],
      },
    ];

    const bundle = buildPersonaBundle({
      profile: {
        mssv: "2210998",
        fullName: "VÕ THANH TÙNG (TEST)",
        classCode: "DD22KDD1",
        faculty: "Khoa Điện - Điện tử",
        programCode: "DH_DDT",
        programName: "Kỹ thuật Điện - Điện tử",
        applyYear: "2022",
        currentSemesterTitle: "Năm học 2025 - 2026 / Học kỳ 2",
        lastUpdated: "15/03/2027 09:00",
      },
      requiredCredits: 128,
      courses,
      blocks,
      socialWork: { totalDays: 16, activityCount: 10 },
      currentSemesterCode: "252",
    });

    // Core checks: EE4337 requiresMinC = true & excluded from earnedCredits; 8 TC retake > 5%
    const ee4337 = bundle.gpaSummary.dedupedCourses.find((c) => c.maMonHoc === "EE4337");
    expect(ee4337.requiresMinC).toBe(true);
    expect(bundle.gpaSummary.earnedCredits).toBe(120);
    expect(bundle.gpaSummary.failedCredits).toBe(4);
    expect(bundle.gpaSummary.gpa4Exact).toBe(3.5685);
    expect(bundle.gpaSummary.retakeCredits).toBe(8);
    expect(bundle.gpaSummary.retakeRatio).toBe(0.0625);
    expect(bundle.gpaSummary.exceedsRetakeLimit).toBe(true);

    const dataSource = makeDataSource(bundle);
    const { container } = render(<App dataSource={dataSource} />);

    // 1. Overview checks
    const overviewPanel = await screen.findByRole("tabpanel", { name: /Tổng quan/i });
    expect(within(overviewPanel).getByText(/Chính quy\s*·\s*K22/)).toBeInTheDocument();
    expect(within(overviewPanel).getAllByText("Đã mở")).toHaveLength(3);
    expect(within(overviewPanel).getByText("16/15 ngày")).toBeInTheDocument();
    expect(within(overviewPanel).getByText("Đủ tốt nghiệp")).toBeInTheDocument();
    expect(within(overviewPanel).getAllByText("Nguy cơ hạ bậc").length).toBeGreaterThanOrEqual(1);
    expect(within(overviewPanel).getByText(/vượt mức 5%.*hạ bậc/i)).toBeInTheDocument();
    assertUiInvariants(container, unexpected);

    // 2. Transcript: 20252 shows EE4337 (D+) treated as 4 TC rớt; CSV BOM/CRLF/formula injection
    fireEvent.click(screen.getByRole("tab", { name: /^Bảng điểm$/i }));
    const tPanel = screen.getByRole("tabpanel", { name: /Bảng điểm/i });
    expect(tPanel.querySelector("details")).toBeNull();

    fireEvent.change(within(tPanel).getByLabelText(/Lọc theo học kỳ/i), {
      target: { value: "20252" },
    });
    const semBar = tPanel.querySelector(".sem-summary-bar");
    expect(within(semBar).getByText("16/20 TC đạt")).toBeInTheDocument();
    expect(within(semBar).getByText(/4 TC rớt/)).toBeInTheDocument();
    expect(within(semBar).getByText("Chưa đủ chuẩn KKHT")).toBeInTheDocument();
    const ee4337Row = within(tPanel).getByText("EE4337").closest("tr");
    expect(ee4337Row).not.toBeNull();
    expect(within(ee4337Row).getByText("Chưa đạt (≥ C)")).toBeInTheDocument();

    // Verify CSV formula-injection neutralization, BOM, CRLF
    const csv = buildTranscriptCsv({
      profile: { ...bundle.profile, fullName: "=CMD|'/C calc'!A0" },
      summary: bundle.gpaSummary,
      courses: [
        ...bundle.transcriptCourses,
        { maHocKy: "20252", maMonHoc: "+1+1", tenMonHoc: "@SUM(A1)", soTinChi: 2, diemSo: 8.5, diemChu: "-evil" },
      ],
    });
    expect(csv.startsWith("\uFEFF")).toBe(true);
    expect(csv).toContain("\r\n");
    expect(csv).toContain("'=CMD|'/C calc'!A0");
    expect(csv).toContain("'+1+1,'@SUM(A1)");
    expect(csv).toContain("'-evil");

    // 3. Simulator -> Lộ trình học kỳ: add HK9 (20261) with 6 TC including Tốt nghiệp course
    fireEvent.click(screen.getByRole("tab", { name: /^Thử tính điểm$/i }));
    const simPanel = screen.getByRole("tabpanel", { name: /Thử tính điểm/i });
    fireEvent.click(within(simPanel).getByRole("button", { name: /^Lộ trình học kỳ$/i }));
    fireEvent.click(within(simPanel).getByRole("button", { name: /\+ Thêm HK chính/i }));

    expect(await within(simPanel).findByText("HK1 2026–2027")).toBeInTheDocument();
    fireEvent.click(within(simPanel).getByRole("button", { name: /^Thêm môn$/i }));
    fireEvent.change(within(simPanel).getByLabelText("Tên môn thêm nhanh"), {
      target: { value: "EE4337 Đồ án tốt nghiệp" },
    });
    fireEvent.change(within(simPanel).getByLabelText("Số tín chỉ thêm nhanh"), {
      target: { value: "4" },
    });
    fireEvent.click(within(simPanel).getByRole("button", { name: /^Thêm$/i }));

    // Add 2 TC second course so total = 6 TC <= 6 (45% discount)
    fireEvent.click(within(simPanel).getByRole("button", { name: /^Thêm môn$/i }));
    fireEvent.change(within(simPanel).getByLabelText("Tên môn thêm nhanh"), {
      target: { value: "Chuyên đề ĐĐT" },
    });
    fireEvent.change(within(simPanel).getByLabelText("Số tín chỉ thêm nhanh"), {
      target: { value: "2" },
    });
    fireEvent.click(within(simPanel).getByRole("button", { name: /^Thêm$/i }));

    // Flag Đồ án tốt nghiệp as "Tốt nghiệp"
    const totNghiepCheckboxes = within(simPanel).getAllByRole("checkbox", { name: /Tốt nghiệp/i });
    fireEvent.click(totNghiepCheckboxes[0]);
    expect(totNghiepCheckboxes[0]).toBeChecked();

    expect(within(simPanel).getByText("Quá hạn")).toBeInTheDocument();
    expect(within(simPanel).getByText("Quá thời gian kế hoạch")).toBeInTheDocument();
    expect(within(simPanel).getByText("Giảm 45% mức TC thấp")).toBeInTheDocument();
    expect(within(simPanel).getAllByText("8.662.500 đ").length).toBeGreaterThanOrEqual(1);
    expect(within(simPanel).getByText("Vượt thời gian thiết kế chương trình")).toBeInTheDocument();
    expect(within(simPanel).getByText("Vượt ngưỡng 5% tín chỉ học lại")).toBeInTheDocument();

    assertUiInvariants(container, unexpected);
    expect(performance.now() - t0).toBeLessThan(10000);
  }, 15000);
});
