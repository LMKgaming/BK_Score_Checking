// @vitest-environment jsdom
import React from "react";
import { describe, it, expect, vi, afterEach } from "vitest";
import { render, screen, fireEvent, cleanup, waitFor, within } from "@testing-library/react";
import "@testing-library/jest-dom/vitest";
import { calculateExactGpa, predictHonors } from "@bksc/core";
import { App } from "../src/index.js";
import { GpaTrendChart } from "../src/components/GpaTrendChart.jsx";

afterEach(() => {
  cleanup();
  localStorage.clear();
});

const EMOJI_RE = /\p{Extended_Pictographic}/u;

const BASE_COURSES = [
  { maHocKy: "20241", maMonHoc: "CS101", tenMonHoc: "Lập trình cơ bản", soTinChi: 4, diemSo: 8.8, diemChu: "A", diemDat: "1" },
  { maHocKy: "20241", maMonHoc: "MT1003", tenMonHoc: "Giải tích 1", soTinChi: 4, diemSo: 5.8, diemChu: "C", diemDat: "1" },
  { maHocKy: "20242", maMonHoc: "CS102", tenMonHoc: "Cấu trúc dữ liệu", soTinChi: 4, diemSo: 7.4, diemChu: "B", diemDat: "1" },
  { maHocKy: "20242", maMonHoc: "PH1003", tenMonHoc: "Vật lý 1", soTinChi: 4, diemSo: 6.7, diemChu: "C+", diemDat: "1" },
  { maHocKy: "20251", maMonHoc: "CS201", tenMonHoc: "Kiến trúc máy tính", soTinChi: 4, diemSo: 7.2, diemChu: "B", diemDat: "1" },
];

const BASE_SUMMARY = calculateExactGpa(BASE_COURSES, { sotctl: "20/36" });

const BASE_BUNDLE = {
  profile: {
    mssv: "2410123",
    fullName: "TRAN THI B",
    classCode: "MT24DEMO",
    faculty: "Khoa KH&KT Máy tính",
    programName: "Khoa học Máy tính",
    applyYear: "2024",
    currentSemesterTitle: "Năm học 2026 - 2027 / Học kỳ 1",
    lastUpdated: "15/11/2026 09:00",
  },
  ctdtSummary: { sotctl: "20/36", tbtlhe10: "7.18/10", tbtlhe4: "3.0/4.0" },
  ctdtBlocks: [
    {
      id: "major",
      name: "Chuyên ngành",
      groupType: "Bắt buộc",
      isRequired: true,
      requiredCredits: 16,
      earnedCredits: 0,
      completed: false,
      courses: [
        { maMonHoc: "CS301", tenMonHoc: "Học máy", soTinChi: 4, diemSo: null, diemChu: "--", passed: false },
        { maMonHoc: "CS302", tenMonHoc: "Hệ quản trị CSDL", soTinChi: 4, diemSo: null, diemChu: "--", passed: false },
        { maMonHoc: "CO3011", tenMonHoc: "Thực tập ngoài trường", soTinChi: 2, diemSo: null, diemChu: "--", passed: false },
        { maMonHoc: "CO4029", tenMonHoc: "Đồ án tốt nghiệp", soTinChi: 6, diemSo: null, diemChu: "--", passed: false },
      ],
    },
  ],
  outsideCtdt: [],
  transcriptCourses: BASE_COURSES,
  transcriptSemesters: [],
  scholarshipSemesters: [
    { maNamHocHocKy: "20241", diemTBTLHKHe4: "3.00", diemTBTLChungHe4: "3.00", diemTBTLHKHe10: "7.30" },
    { maNamHocHocKy: "20242", diemTBTLHKHe4: "2.75", diemTBTLChungHe4: "2.88", diemTBTLHKHe10: "7.05" },
    { maNamHocHocKy: "20251", diemTBTLHKHe4: "3.00", diemTBTLChungHe4: "2.90", diemTBTLHKHe10: "7.20" },
  ],
  currentSemesterCode: "261",
  gpaSummary: BASE_SUMMARY,
  predictions: predictHonors(BASE_SUMMARY),
};

function makeDataSource(bundle = BASE_BUNDLE) {
  return {
    mode: "extension",
    loadInitialData: vi.fn().mockResolvedValue(bundle),
    refresh: vi.fn().mockResolvedValue(bundle),
    fetchEarlyGrades: vi.fn().mockResolvedValue([]),
    logout: vi.fn().mockResolvedValue(undefined),
  };
}

async function openSimulatorTab(bundle = BASE_BUNDLE) {
  const result = render(<App dataSource={makeDataSource(bundle)} />);
  await screen.findByRole("tabpanel", { name: /Tổng quan/i });
  fireEvent.click(screen.getByRole("tab", { name: /^Thử tính điểm$/i }));
  const simPanel = screen.getByRole("tabpanel", { name: /Thử tính điểm/i });
  return { ...result, simPanel };
}

describe("Multi-Scenario, Roadmap Tuition & Retake Optimizer UI", () => {
  it("migrates legacy v2 scenario into v3 Kịch bản 1 automatically when v3 is absent", async () => {
    localStorage.setItem(
      "bksc_simulator_scenario_v2_2410123",
      JSON.stringify({
        plannedCourses: [
          { id: "legacy_1", code: "CS301", blockId: "major", name: "CS301 Học máy", credits: 4, letter: "A" },
        ],
        retakeOverrides: [{ maMonHoc: "MT1003", targetLetter: "A" }],
      })
    );

    const { simPanel, container } = await openSimulatorTab();
    expect(within(simPanel).getByLabelText(/Tên kịch bản/i)).toHaveValue("Kịch bản 1");
    expect(within(simPanel).getByDisplayValue("CS301 Học máy")).toBeInTheDocument();
    expect(within(simPanel).getByLabelText("Điểm mục tiêu MT1003")).toHaveValue("A");

    // Save writes v3 key
    fireEvent.click(within(simPanel).getByRole("button", { name: /Lưu tạm/i }));
    const savedRaw = localStorage.getItem("bksc_simulator_scenarios_v3_2410123");
    expect(savedRaw).toBeTruthy();
    const saved = JSON.parse(savedRaw);
    expect(saved.scenarios).toHaveLength(1);
    expect(saved.scenarios[0].name).toBe("Kịch bản 1");
    expect(saved.scenarios[0].plannedCourses[0].code).toBe("CS301");
    expect(EMOJI_RE.test(container.textContent || "")).toBe(false);
  });

  it("supports creating, duplicating, renaming, switching, baseline selection, deleting (max 4, min 1), and comparison table", async () => {
    const { simPanel } = await openSimulatorTab();

    // Cannot delete when only 1 scenario exists
    const deleteBtn = within(simPanel).getByRole("button", { name: /Xóa kịch bản/i });
    expect(deleteBtn).toBeDisabled();

    // Rename active scenario
    const nameInput = within(simPanel).getByLabelText(/Tên kịch bản/i);
    fireEvent.change(nameInput, { target: { value: "Phương án A" } });
    expect(within(simPanel).getByRole("button", { name: /^Phương án A$/i })).toHaveAttribute(
      "aria-pressed",
      "true"
    );

    // Duplicate creates copy and selects it
    fireEvent.click(within(simPanel).getByRole("button", { name: /Nhân bản/i }));
    const renamedDup = within(simPanel).getByLabelText(/Tên kịch bản/i);
    expect(renamedDup.value).toMatch(/bản sao/i);
    fireEvent.change(renamedDup, { target: { value: "Phương án B" } });

    // Create up to max 4
    const createBtn = within(simPanel).getByRole("button", { name: /\+ Tạo kịch bản/i });
    fireEvent.click(createBtn);
    fireEvent.click(createBtn);
    expect(createBtn).toBeDisabled();
    expect(within(simPanel).getByRole("button", { name: /Nhân bản/i })).toBeDisabled();

    // Comparison table shows all 4 scenarios and status column
    const compareRegion = within(simPanel).getByRole("region", { name: /So sánh kịch bản/i });
    expect(within(compareRegion).getAllByText(/Phương án A/i).length).toBeGreaterThan(0);
    expect(within(compareRegion).getAllByText(/Phương án B/i).length).toBeGreaterThan(0);
    expect(within(compareRegion).getAllByText(/Hợp lệ/i).length).toBeGreaterThan(0);

    // Switch baseline selector to Phương án B
    const baselineSelect = within(compareRegion).getByLabelText(/Kịch bản gốc/i);
    const optionB = [...baselineSelect.querySelectorAll("option")].find((o) =>
      o.textContent?.includes("Phương án B")
    );
    expect(optionB).toBeTruthy();
    fireEvent.change(baselineSelect, { target: { value: optionB.value } });
    expect(baselineSelect).toHaveValue(optionB.value);

    // Switch back to Phương án A and delete active scenario
    fireEvent.click(within(simPanel).getByRole("button", { name: /^Phương án A$/i }));
    fireEvent.click(within(simPanel).getByRole("button", { name: /Xóa kịch bản/i }));
    expect(within(simPanel).queryByRole("button", { name: /^Phương án A$/i })).toBeNull();
    expect(createBtn).not.toBeDisabled();
  });

  it("isolates v3 scenarios strictly per MSSV", async () => {
    localStorage.setItem(
      "bksc_simulator_scenarios_v3_2410123",
      JSON.stringify({
        activeId: "sc1",
        baselineId: "sc1",
        scenarios: [
          {
            id: "sc1",
            name: "Riêng SV A",
            mode: "flat",
            plannedCourses: [{ id: "p1", code: "SECRET999", name: "SECRET999 Môn bí mật", credits: 3, letter: "A" }],
            retakeOverrides: [],
            semesters: [],
            tuitionConfig: { programType: "CQ", admissionYear: 2024, tuitionVariant: "default", auditCampus: "cs2" },
          },
        ],
      })
    );

    const otherBundle = {
      ...BASE_BUNDLE,
      profile: { ...BASE_BUNDLE.profile, mssv: "2410999", fullName: "LE VAN C" },
    };

    const { simPanel } = await openSimulatorTab(otherBundle);
    expect(within(simPanel).queryByRole("button", { name: /Riêng SV A/i })).toBeNull();
    expect(within(simPanel).queryByDisplayValue(/SECRET999/i)).toBeNull();
    expect(within(simPanel).getByLabelText(/Tên kịch bản/i)).toHaveValue("Kịch bản 1");
  });

  it("auto-schedules roadmap, renders tuition TB 2026-2027, credit meter, milestone & gold medal note, and updates Overview projected trend", async () => {
    const { simPanel, container } = await openSimulatorTab();

    // Exactly 3 top-level tabs still
    expect(screen.getAllByRole("tab").map((t) => t.textContent)).toEqual([
      "Tổng quan",
      "Thử tính điểm",
      "Bảng điểm",
    ]);

    // Switch internal segmented view to Lộ trình học kỳ
    fireEvent.click(within(simPanel).getByRole("button", { name: /^Lộ trình học kỳ$/i }));
    expect(within(simPanel).getByText("Học phí ước tính theo TB 2026–2027")).toBeInTheDocument();
    expect(within(simPanel).getByText(/Khóa 2024/i)).toBeInTheDocument();

    // Trigger one-click auto schedule
    fireEvent.click(within(simPanel).getByRole("button", { name: /Tự chia lộ trình theo quy chế/i }));

    // Semester cards created with credit limits label and VND tuition
    const limitBadges = await within(simPanel).findAllByText(/11–18–25 TC/);
    expect(limitBadges.length).toBeGreaterThanOrEqual(2);
    expect(within(simPanel).getAllByText(/đ/).length).toBeGreaterThan(0);
    expect(within(simPanel).getByText(/Huy chương vàng/i)).toBeInTheDocument();
    expect(within(simPanel).getByText(/ĐRL Xuất sắc/i)).toBeInTheDocument();
    expect(EMOJI_RE.test(container.textContent || "")).toBe(false);

    // Switch back to Tổng quan and verify projected trend legend appears
    fireEvent.click(screen.getByRole("tab", { name: /^Tổng quan$/i }));
    const overviewPanel = screen.getByRole("tabpanel", { name: /Tổng quan/i });
    expect(await within(overviewPanel).findByText("Dự kiến")).toBeInTheDocument();
    expect(EMOJI_RE.test(container.textContent || "")).toBe(false);
  });

  it("runs Smart Retake Optimizer, excludes a course chip, and applies recommendation to retakeOverrides", async () => {
    const { simPanel, container } = await openSimulatorTab();

    fireEvent.click(within(simPanel).getByRole("button", { name: /^Tối ưu cải thiện$/i }));

    // Select target tier Giỏi 3.20 and target letter A
    const tierSelect = within(simPanel).getByLabelText(/Mục tiêu xếp loại/i);
    fireEvent.change(tierSelect, { target: { value: "very_good" } });
    const letterSelect = within(simPanel).getByLabelText(/Điểm mục tiêu học lại/i);
    fireEvent.change(letterSelect, { target: { value: "A" } });

    // Exclude MT1003 chip before optimizing
    const excludeMt1003 = within(simPanel).getByRole("button", { name: /MT1003/i });
    fireEvent.click(excludeMt1003);
    expect(excludeMt1003).toHaveAttribute("aria-pressed", "true");

    // Run optimizer
    fireEvent.click(within(simPanel).getByRole("button", { name: /Gợi ý tổ hợp tối ưu/i }));
    expect(await within(simPanel).findByText(/Có thể đạt mục tiêu/i)).toBeInTheDocument();
    expect(within(simPanel).getByText(/TB 436/i)).toBeInTheDocument();

    // MT1003 should NOT be in the recommended list since it was excluded
    const resultRegion = within(simPanel).getByRole("region", { name: /Kết quả gợi ý cải thiện/i });
    expect(within(resultRegion).queryByText(/MT1003/)).toBeNull();
    expect(EMOJI_RE.test(container.textContent || "")).toBe(false);

    // Apply recommendation to scenario
    fireEvent.click(within(simPanel).getByRole("button", { name: /Áp dụng vào kịch bản/i }));
    expect(within(simPanel).getByText(/Đã áp dụng/i)).toBeInTheDocument();

    // Switch back to Danh sách môn and confirm at least one retake target is set (e.g., PH1003)
    fireEvent.click(within(simPanel).getByRole("button", { name: /^Danh sách môn$/i }));
    expect(within(simPanel).getByLabelText("Điểm mục tiêu PH1003")).toHaveValue("A");
  });

  it("renders selectable option cards in RetakeOptimizer, switches metrics/courses, and applies the chosen option", async () => {
    const { simPanel, container } = await openSimulatorTab();

    fireEvent.click(within(simPanel).getByRole("button", { name: /^Tối ưu cải thiện$/i }));
    fireEvent.click(within(simPanel).getByRole("button", { name: /Gợi ý tổ hợp tối ưu/i }));

    const resultRegion = await within(simPanel).findByRole("region", {
      name: /Kết quả gợi ý cải thiện/i,
    });

    const optionCards = within(resultRegion).getAllByRole("button", { pressed: undefined });
    const selectableCards = optionCards.filter((btn) =>
      btn.classList.contains("optimizer-option-card")
    );
    expect(selectableCards.length).toBeGreaterThanOrEqual(2);
    expect(selectableCards[0]).toHaveAttribute("aria-pressed", "true");

    // Option 1 (min_credits) picks MT1003 only (4 TC, GPA 3.3000)
    const metricsEl = resultRegion.querySelector(".optimizer-metrics");
    const listEl = resultRegion.querySelector(".optimizer-list");
    expect(metricsEl).toHaveTextContent("4 TC");
    expect(metricsEl).toHaveTextContent("3.3000");
    expect(listEl).toHaveTextContent("MT1003");

    // Switch to "Dư biên GPA cao hơn" -> metrics and course list update
    const marginCard = selectableCards.find((btn) =>
      btn.textContent?.includes("Dư biên GPA cao hơn")
    );
    expect(marginCard).toBeTruthy();
    fireEvent.click(marginCard);
    expect(marginCard).toHaveAttribute("aria-pressed", "true");
    expect(metricsEl).toHaveTextContent("8 TC");
    expect(metricsEl).toHaveTextContent("3.6000");
    expect(listEl).toHaveTextContent("MT1003");
    expect(listEl).toHaveTextContent("PH1003");

    // Select "Phương án thay thế" (which skips MT1003 and picks PH1003)
    const altCard = selectableCards.find((btn) =>
      btn.textContent?.includes("Phương án thay thế")
    );
    expect(altCard).toBeTruthy();
    fireEvent.click(altCard);
    expect(altCard).toHaveAttribute("aria-pressed", "true");
    expect(selectableCards[0]).toHaveAttribute("aria-pressed", "false");

    expect(metricsEl).toHaveTextContent("4 TC");
    expect(metricsEl).toHaveTextContent("3.2000");
    expect(listEl).toHaveTextContent("PH1003");
    expect(listEl).not.toHaveTextContent("MT1003");

    // Apply the selected alternative option
    fireEvent.click(within(resultRegion).getByRole("button", { name: /Áp dụng vào kịch bản/i }));
    fireEvent.click(within(simPanel).getByRole("button", { name: /^Danh sách môn$/i }));

    expect(within(simPanel).getByLabelText("Điểm mục tiêu PH1003")).toHaveValue("A");
    expect(within(simPanel).queryByLabelText("Điểm mục tiêu MT1003")).toBeNull();
    expect(EMOJI_RE.test(container.textContent || "")).toBe(false);
  });

  it("renders projected dashed trend line, hollow points, Dự kiến legend and readout on GpaTrendChart", () => {
    const historical = [
      { maNamHocHocKy: "20241", diemTBTLHKHe4: "3.00", diemTBTLChungHe4: "3.00", diemTBTLHKHe10: "7.30" },
      { maNamHocHocKy: "20242", diemTBTLHKHe4: "3.20", diemTBTLChungHe4: "3.10", diemTBTLHKHe10: "7.60" },
    ];

    // Without projectedSemesters: no Dự kiến legend
    const { rerender, container } = render(<GpaTrendChart semesters={historical} />);
    expect(screen.queryByText("Dự kiến")).toBeNull();
    expect(container.querySelectorAll('path[stroke-dasharray="5 4"]')).toHaveLength(0);

    // With projectedSemesters: dashed continuation, hollow circles, legend & hover readout
    const projected = [
      { code: "20251", hk4: 3.6, cum4: 3.25, hk10: 8.5, isProjected: true },
      { code: "20252", hk4: 3.8, cum4: 3.4, hk10: 8.9, isProjected: true },
    ];
    rerender(<GpaTrendChart semesters={historical} projectedSemesters={projected} />);
    expect(screen.getByText("Dự kiến")).toBeInTheDocument();
    expect(container.querySelectorAll('path[stroke-dasharray="5 4"]').length).toBeGreaterThanOrEqual(1);

    const projHitbox = screen.getByRole("button", { name: /20251.*Dự kiến/i });
    fireEvent.focus(projHitbox);
    const readout = screen.getByRole("status");
    expect(readout).toHaveTextContent("Dự kiến");
    expect(readout).toHaveTextContent("3.25");
  });

  it("renders em-dash tuition without delta for flat vs roadmap comparison and includes table scope attributes", async () => {
    const { simPanel } = await openSimulatorTab();

    // Create scenario 2 and auto-schedule a roadmap while scenario 1 remains flat baseline
    fireEvent.click(within(simPanel).getByRole("button", { name: /\+ Tạo kịch bản/i }));
    fireEvent.click(within(simPanel).getByRole("button", { name: /^Lộ trình học kỳ$/i }));
    fireEvent.click(within(simPanel).getByRole("button", { name: /Tự chia lộ trình theo quy chế/i }));

    const compareRegion = within(simPanel).getByRole("region", { name: /So sánh kịch bản/i });
    const colHeaders = [...compareRegion.querySelectorAll("thead th")];
    expect(colHeaders.every((th) => th.getAttribute("scope") === "col")).toBe(true);
    const rowHeaders = [...compareRegion.querySelectorAll("tbody th")];
    expect(rowHeaders.every((th) => th.getAttribute("scope") === "row")).toBe(true);

    const rows = [...compareRegion.querySelectorAll("tbody tr")];
    expect(rows).toHaveLength(2);
    const flatTuitionCell = rows[0].querySelector('td[data-label="Học phí ước tính"]');
    const roadmapTuitionCell = rows[1].querySelector('td[data-label="Học phí ước tính"]');
    expect(flatTuitionCell).toHaveTextContent("—");
    expect(flatTuitionCell).not.toHaveTextContent("0 đ");
    expect(roadmapTuitionCell).toHaveTextContent("đ");
    expect(roadmapTuitionCell.querySelector(".scenario-delta")).toBeNull();
  });

  it("shows explicit roadmap override notice in Danh sách môn and schedules optimizer retakes into roadmap mode", async () => {
    const { simPanel } = await openSimulatorTab();

    fireEvent.click(within(simPanel).getByRole("button", { name: /^Lộ trình học kỳ$/i }));
    fireEvent.click(within(simPanel).getByRole("button", { name: /Tự chia lộ trình theo quy chế/i }));

    // Flat view shows notice that roadmap drives GPA/chart
    fireEvent.click(within(simPanel).getByRole("button", { name: /^Danh sách môn$/i }));
    expect(
      within(simPanel).getByText(/đang tính GPA, xếp loại và biểu đồ theo/i)
    ).toBeInTheDocument();

    // Optimizer apply in roadmap mode schedules retakes directly into roadmap semesters
    fireEvent.click(within(simPanel).getByRole("button", { name: /^Tối ưu cải thiện$/i }));
    fireEvent.change(within(simPanel).getByLabelText(/Mục tiêu xếp loại/i), {
      target: { value: "excellent" },
    });
    expect(within(simPanel).getByLabelText(/Phạm vi tín chỉ tính tối ưu/i)).toHaveValue(
      "graduation"
    );
    fireEvent.click(within(simPanel).getByRole("button", { name: /Gợi ý tổ hợp tối ưu/i }));
    const resultRegion = await within(simPanel).findByRole("region", {
      name: /Kết quả gợi ý cải thiện/i,
    });
    expect(resultRegion).toHaveTextContent("3.595");
    expect(resultRegion).toHaveTextContent("Làm tròn 0.01");

    fireEvent.click(within(simPanel).getByRole("button", { name: /Áp dụng vào kịch bản/i }));
    expect(
      within(simPanel).getByText(/Đã xếp .* môn cải thiện vào lộ trình/i)
    ).toBeInTheDocument();

    // Confirm scheduled retake badge appears inside Lộ trình học kỳ
    fireEvent.click(within(simPanel).getByRole("button", { name: /^Lộ trình học kỳ$/i }));
    expect(within(simPanel).getAllByText("Học lại").length).toBeGreaterThanOrEqual(1);
  });

  it("displays explicit 3.595 rounding thresholds in OverviewTab and allows switching optimizer scope", async () => {
    const { container, simPanel } = await openSimulatorTab();
    fireEvent.click(screen.getByRole("tab", { name: /^Tổng quan$/i }));
    const overviewPanel = screen.getByRole("tabpanel", { name: /Tổng quan/i });
    expect(within(overviewPanel).getAllByText(/gốc ≥ 3\.595/i).length).toBeGreaterThanOrEqual(1);
    expect(within(overviewPanel).getAllByText(/gốc ≥ 3\.195/i).length).toBeGreaterThanOrEqual(1);

    fireEvent.click(screen.getByRole("tab", { name: /^Thử tính điểm$/i }));
    fireEvent.click(within(simPanel).getByRole("button", { name: /^Tối ưu cải thiện$/i }));
    const scopeSelect = within(simPanel).getByLabelText(/Phạm vi tín chỉ tính tối ưu/i);
    expect(scopeSelect).toHaveValue("current");
    expect(within(simPanel).getByText(/đạt TB ≥/i)).toBeInTheDocument();

    fireEvent.change(scopeSelect, { target: { value: "graduation" } });
    expect(scopeSelect).toHaveValue("graduation");
    expect(within(simPanel).getByText(/Đang tính trên tổng/i)).toBeInTheDocument();
    expect(EMOJI_RE.test(container.textContent || "")).toBe(false);
  });

  it("clears stale RetakeOptimizer results when controls or active scenario change", async () => {
    const { simPanel } = await openSimulatorTab();
    fireEvent.click(within(simPanel).getByRole("button", { name: /^Tối ưu cải thiện$/i }));

    const runOptimizer = () =>
      fireEvent.click(within(simPanel).getByRole("button", { name: /Gợi ý tổ hợp tối ưu/i }));
    const queryResult = () =>
      within(simPanel).queryByRole("region", { name: /Kết quả gợi ý cải thiện/i });

    runOptimizer();
    expect(queryResult()).toBeInTheDocument();

    fireEvent.change(within(simPanel).getByLabelText(/Điểm mục tiêu học lại/i), {
      target: { value: "B+" },
    });
    expect(queryResult()).toBeNull();

    runOptimizer();
    fireEvent.change(within(simPanel).getByLabelText(/Mục tiêu xếp loại/i), {
      target: { value: "excellent" },
    });
    expect(queryResult()).toBeNull();

    runOptimizer();
    fireEvent.change(within(simPanel).getByLabelText(/Số tín chỉ học lại tối đa/i), {
      target: { value: "12" },
    });
    expect(queryResult()).toBeNull();

    runOptimizer();
    fireEvent.click(within(simPanel).getByRole("button", { name: /MT1003/i }));
    expect(queryResult()).toBeNull();

    runOptimizer();
    expect(queryResult()).toBeInTheDocument();
    fireEvent.click(within(simPanel).getByRole("button", { name: /\+ Tạo kịch bản/i }));
    expect(queryResult()).toBeNull();
  });

  it("sorts unsorted semesters chronologically and adds unique sorted codes after deleting a middle semester", async () => {
    localStorage.setItem(
      "bksc_simulator_scenarios_v3_2410123",
      JSON.stringify({
        activeId: "sc_u",
        baselineId: "sc_u",
        scenarios: [
          {
            id: "sc_u",
            name: "Chưa sắp xếp",
            mode: "roadmap",
            plannedCourses: [],
            retakeOverrides: [],
            semesters: [
              { semCode: "20271", isSummer: false, courses: [], retakes: [] },
              { semCode: "20262", isSummer: false, courses: [], retakes: [] },
              { semCode: "20263", isSummer: true, courses: [], retakes: [] },
            ],
            tuitionConfig: {
              programType: "CQ",
              admissionYear: 2024,
              tuitionVariant: "default",
              auditCampus: "cs2",
            },
          },
        ],
      })
    );

    const { simPanel } = await openSimulatorTab();
    fireEvent.click(within(simPanel).getByRole("button", { name: /^Lộ trình học kỳ$/i }));

    const getCardTitles = () =>
      [...simPanel.querySelectorAll(".sem-card-head strong")].map((el) => el.textContent);

    expect(getCardTitles()).toEqual([
      "HK2 2026–2027",
      "HK hè 2026–2027",
      "HK1 2027–2028",
    ]);

    // Delete middle summer semester, then add a main and two summer semesters
    fireEvent.click(within(simPanel).getByRole("button", { name: /Xóa HK hè 2026–2027/i }));
    fireEvent.click(within(simPanel).getByRole("button", { name: /\+ Thêm HK chính/i }));
    fireEvent.click(within(simPanel).getByRole("button", { name: /\+ Thêm HK hè/i }));
    fireEvent.click(within(simPanel).getByRole("button", { name: /\+ Thêm HK hè/i }));

    const titles = getCardTitles();
    expect(titles).toEqual([
      "HK2 2026–2027",
      "HK1 2027–2028",
      "HK2 2027–2028",
      "HK hè 2027–2028",
      "HK hè 2028–2029",
    ]);
    expect(new Set(titles).size).toBe(titles.length);
  });
});
