// @vitest-environment jsdom
import React from "react";
import { describe, it, expect, vi, afterEach } from "vitest";
import { render, screen, fireEvent, cleanup, waitFor, within } from "@testing-library/react";
import "@testing-library/jest-dom/vitest";
import { calculateExactGpa, predictHonors } from "@bksc/core";
import { App } from "../src/index.js";

afterEach(() => {
  cleanup();
  localStorage.clear();
  document.head.querySelectorAll('meta[name="color-scheme"]').forEach((m) => m.remove());
});

const SYNTHETIC_COURSES = [
  { maHocKy: "20231", maMonHoc: "CS101", tenMonHoc: "Lập trình cơ bản", soTinChi: 25, diemSo: 9.16, diemChu: "A", diemDat: "1" },
  { maHocKy: "20232", maMonHoc: "CS102", tenMonHoc: "Cấu trúc dữ liệu", soTinChi: 39, diemSo: 8.3, diemChu: "B+", diemDat: "1" },
  { maHocKy: "20241", maMonHoc: "CS103", tenMonHoc: "Mạng máy tính", soTinChi: 20, diemSo: 7.6, diemChu: "B", diemDat: "1" },
  { maHocKy: "20242", maMonHoc: "CS104", tenMonHoc: "Hệ điều hành", soTinChi: 13, diemSo: 7.9, diemChu: "B", diemDat: "1" },
  { maHocKy: "20251", maMonHoc: "IM1021", tenMonHoc: "Khởi nghiệp", soTinChi: 3, diemSo: 9.3, diemChu: "A", diemDat: "1" },
  { maHocKy: "BL", maMonHoc: "LA1003", tenMonHoc: "Anh văn 1", soTinChi: 8, diemSo: 12, diemChu: "MT", diemDat: "1" },
];

const SYNTHETIC_SUMMARY = calculateExactGpa(SYNTHETIC_COURSES, { sotctl: "108/128" });
const SYNTHETIC_BUNDLE = {
  profile: {
    mssv: "2310001",
    fullName: "NGUYEN VAN A",
    classCode: "MT23DEMO",
    faculty: "Khoa KH&KT Máy tính",
    programName: "Khoa học Máy tính",
    currentSemesterTitle: "Năm học 2026 - 2027 / Học kỳ 1",
    lastUpdated: "14/10/2026 17:36",
  },
  ctdtSummary: { sotctl: "108/128", tbtlhe10: "8.35/10", tbtlhe4: "3.5/4.0" },
  ctdtBlocks: [
    {
      id: "1",
      name: "Chuyên ngành",
      groupType: "Bắt buộc",
      isRequired: true,
      requiredCredits: 15,
      earnedCredits: 9,
      completed: false,
      courses: [
        { maMonHoc: "CS301", tenMonHoc: "Học máy", soTinChi: 3, diemSo: null, diemChu: "--", passed: false },
      ],
    },
  ],
  outsideCtdt: [
    { maMonHoc: "IM1021", tenMonHoc: "Khởi nghiệp", soTinChi: 3, diemSo: 9.3, diemChu: "A" },
  ],
  transcriptCourses: SYNTHETIC_COURSES,
  transcriptSemesters: [],
  scholarshipSemesters: [
    { maNamHocHocKy: "20241", diemTBTLHKHe4: "3.5", diemTBTLChungHe4: "3.5", diemTBTLHKHe10: "8.44" },
    { maNamHocHocKy: "20252", diemTBTLHKHe4: "3.6", diemTBTLChungHe4: "3.5", diemTBTLHKHe10: "8.58" },
  ],
  currentSemesterCode: "261",
  gpaSummary: SYNTHETIC_SUMMARY,
  predictions: predictHonors(SYNTHETIC_SUMMARY),
};

describe("Shared UI App", () => {
  it("renders autofill-compliant login form in web mode and logs in", async () => {
    const dataSource = {
      mode: "web",
      loadInitialData: vi.fn().mockResolvedValue(null),
      login: vi.fn().mockResolvedValue(SYNTHETIC_BUNDLE),
      refresh: vi.fn().mockResolvedValue(SYNTHETIC_BUNDLE),
      fetchEarlyGrades: vi.fn().mockResolvedValue([]),
      logout: vi.fn().mockResolvedValue(undefined),
    };

    render(<App dataSource={dataSource} />);
    const usernameInput = await screen.findByLabelText(/BKNetID/i);
    const passwordInput = screen.getByLabelText(/^Mật khẩu$/i);

    expect(usernameInput).toHaveAttribute("autocomplete", "username");
    expect(usernameInput).toHaveAttribute("spellcheck", "false");
    expect(usernameInput).toHaveAttribute("placeholder", "BKNetID");
    expect(passwordInput).toHaveAttribute("autocomplete", "current-password");

    fireEvent.change(usernameInput, { target: { value: "student.demo" } });
    fireEvent.change(passwordInput, { target: { value: "pw123" } });
    fireEvent.click(screen.getByRole("button", { name: /Đăng nhập MyBK/i }));

    const overviewPanel = await screen.findByRole("tabpanel", { name: /Tổng quan/i });
    expect(within(overviewPanel).getByText("3.4750")).toBeInTheDocument();
    expect(within(overviewPanel).getByText(/3\.48/)).toBeInTheDocument();
    expect(dataSource.login).toHaveBeenCalledWith("student.demo", "pw123");
  });

  it("renders NO password input in extension mode and offers MyBK login button", async () => {
    const openMyBkLogin = vi.fn().mockResolvedValue(undefined);
    const dataSource = {
      mode: "extension",
      loadInitialData: vi.fn().mockResolvedValue(null),
      openMyBkLogin,
      refresh: vi.fn().mockResolvedValue(null),
      fetchEarlyGrades: vi.fn().mockResolvedValue([]),
      logout: vi.fn().mockResolvedValue(undefined),
    };

    render(<App dataSource={dataSource} />);
    const openBtn = await screen.findByRole("button", { name: /Mở MyBK để đăng nhập/i });
    expect(document.querySelector('input[type="password"]')).toBeNull();
    fireEvent.click(openBtn);
    expect(openMyBkLogin).toHaveBeenCalledTimes(1);
  });

  it("switches across all 4 tabs, merges early grades, simulates courses, toggles color-scheme, and uses zero emojis", async () => {
    const meta = document.createElement("meta");
    meta.name = "color-scheme";
    meta.content = "light dark";
    document.head.appendChild(meta);

    const dataSource = {
      mode: "extension",
      loadInitialData: vi.fn().mockResolvedValue(SYNTHETIC_BUNDLE),
      refresh: vi.fn().mockResolvedValue(SYNTHETIC_BUNDLE),
      fetchEarlyGrades: vi.fn().mockResolvedValue([
        {
          maMonHoc: "CS301",
          tenMonHoc: "Học máy",
          tenMonHocEn: "Machine Learning",
          soTinChi: 3,
          maHocKy: "20261",
          totalGrade: 9.0,
          diemChu: "A",
          gpa4: 4.0,
          components: [{ code: "thi", nameEn: "Exam", nameVi: "Thi", percentage: 100, grade: "9.0", gradeValue: 9.0 }],
        },
      ]),
      logout: vi.fn().mockResolvedValue(undefined),
    };

    const { container } = render(<App dataSource={dataSource} />);
    const overviewPanel = await screen.findByRole("tabpanel", { name: /Tổng quan/i });
    expect(within(overviewPanel).getByText("3.4750")).toBeInTheDocument();
    expect(overviewPanel.querySelector("details")).not.toBeNull();
    // Ensure zero emoji pictographs in UI copy
    expect(/\p{Extended_Pictographic}/u.test(container.textContent || "")).toBe(false);

    // Two-state color-scheme toggle updates meta tag
    const toggleBtn = screen.getByRole("button", { name: /Chuyển sang giao diện tối/i });
    fireEvent.click(toggleBtn);
    expect(meta.getAttribute("content")).toBe("dark");
    expect(localStorage.getItem("color-scheme")).toBe("dark");

    // Verify top navigation is streamlined to 3 main tabs
    expect(screen.getAllByRole("tab").map((t) => t.textContent)).toEqual([
      "Tổng quan",
      "Thử tính điểm",
      "Bảng điểm",
    ]);

    // Overview uses concise copy without parenthetical labels
    expect(within(overviewPanel).getByText("GPA tích lũy · Hệ 4")).toBeInTheDocument();
    expect(within(overviewPanel).getByText("Tỉ lệ học lại")).toBeInTheDocument();

    // Early grades now load directly inside Bảng điểm -> Theo học kỳ
    fireEvent.click(screen.getByRole("tab", { name: /^Bảng điểm$/i }));
    const transcriptPanel = screen.getByRole("tabpanel", { name: /Bảng điểm/i });
    expect(within(transcriptPanel).getByRole("button", { name: /^Theo học kỳ$/i })).toBeInTheDocument();
    expect(within(transcriptPanel).getByRole("button", { name: /^Chương trình học$/i })).toBeInTheDocument();
    expect(within(transcriptPanel).getByRole("button", { name: /^Ngoài khung/i })).toBeInTheDocument();
    expect(within(transcriptPanel).queryByRole("button", { name: /Điểm sớm/i })).toBeNull();

    fireEvent.click(within(transcriptPanel).getByRole("button", { name: /Tải điểm mới/i }));
    expect(await within(transcriptPanel).findByText(/Học máy/)).toBeInTheDocument();
    expect(within(transcriptPanel).getByText(/Thi 100%: 9.0/)).toBeInTheDocument();
    expect(within(transcriptPanel).getByText("Miễn")).toBeInTheDocument();

    // Merge early grades into projected GPA
    fireEvent.click(within(transcriptPanel).getByRole("checkbox", { name: /Tính kèm GPA dự kiến/i }));

    // Verify merged GPA on Overview: (347.5 + 12) / 103 = 3.4903
    fireEvent.click(screen.getByRole("tab", { name: /^Tổng quan$/i }));
    await waitFor(() => {
      const panel = screen.getByRole("tabpanel", { name: /Tổng quan/i });
      expect(within(panel).getByText("3.4903")).toBeInTheDocument();
    });

    // Tab 2: Thử tính điểm
    fireEvent.click(screen.getByRole("tab", { name: /^Thử tính điểm$/i }));
    fireEvent.click(screen.getByRole("button", { name: /Thêm môn/i }));
    await waitFor(() => {
      const simPanel = screen.getByRole("tabpanel", { name: /Thử tính điểm/i });
      expect(within(simPanel).getByText(/GPA dự kiến/i)).toBeInTheDocument();
    });

    // Switch back to Bảng điểm -> Theo học kỳ
    fireEvent.click(screen.getByRole("tab", { name: /^Bảng điểm$/i }));
    const tPanel = screen.getByRole("tabpanel", { name: /Bảng điểm/i });
    expect(await within(tPanel).findByText(/Lập trình cơ bản/)).toBeInTheDocument();
  });

  it("isolates saved simulator scenarios per student MSSV and supports curriculum auto-fill", async () => {
    localStorage.setItem(
      "bksc_simulator_scenario_v2_2310001",
      JSON.stringify({
        plannedCourses: [{ id: "p1", code: "CS999", blockId: "1", name: "CS999 Môn riêng CS", credits: 3, letter: "A" }],
        retakeOverrides: [],
      })
    );

    const chemBundle = {
      ...SYNTHETIC_BUNDLE,
      profile: {
        ...SYNTHETIC_BUNDLE.profile,
        mssv: "2210885",
        fullName: "NGUYEN NGOC HAN",
        programName: "Kỹ thuật Hóa học",
        applyYear: "2022",
      },
      ctdtBlocks: [
        {
          id: "ch1",
          name: "Chuyên ngành Hóa",
          completed: false,
          requiredCredits: 6,
          earnedCredits: 0,
          courses: [
            { maMonHoc: "CH3025", tenMonHoc: "Thiết kế nhà máy", soTinChi: 3, passed: false, diemChu: "--" },
          ],
        },
      ],
    };

    const chemSource = {
      mode: "extension",
      loadInitialData: vi.fn().mockResolvedValue(chemBundle),
      refresh: vi.fn().mockResolvedValue(chemBundle),
      fetchEarlyGrades: vi.fn().mockResolvedValue([]),
      logout: vi.fn().mockResolvedValue(undefined),
    };

    render(<App dataSource={chemSource} />);
    await screen.findByRole("tabpanel", { name: /Tổng quan/i });
    fireEvent.click(screen.getByRole("tab", { name: /^Thử tính điểm$/i }));

    const simPanel = screen.getByRole("tabpanel", { name: /Thử tính điểm/i });
    // Must NOT leak CS student's saved course into Chem student's session
    expect(within(simPanel).queryByDisplayValue(/CS999/i)).toBeNull();

    // Auto-fill curriculum adds CH3025 (3 TC) + placeholder (3 TC) and disables CH3025 chip
    fireEvent.click(within(simPanel).getByRole("button", { name: /Điền tự động môn còn thiếu/i }));
    expect(within(simPanel).getByDisplayValue(/CH3025/i)).toBeInTheDocument();
    expect(within(simPanel).getByDisplayValue(/Tự chọn — Chuyên ngành Hóa/i)).toBeInTheDocument();
    expect(within(simPanel).getByRole("button", { name: /✓ CH3025/i })).toBeDisabled();
  });

  it("exposes theme toggle on login screen before authentication", async () => {
    const meta = document.createElement("meta");
    meta.name = "color-scheme";
    meta.content = "light dark";
    document.head.appendChild(meta);

    const dataSource = {
      mode: "web",
      loadInitialData: vi.fn().mockResolvedValue(null),
      login: vi.fn(),
      refresh: vi.fn(),
      fetchEarlyGrades: vi.fn(),
      logout: vi.fn(),
    };

    render(<App dataSource={dataSource} />);
    const toggleBtn = await screen.findByRole("button", { name: /Chuyển sang giao diện tối/i });
    fireEvent.click(toggleBtn);
    expect(meta.getAttribute("content")).toBe("dark");
  });

  it("loads inline early grades from the styled semester dropdown inside Theo học kỳ", async () => {
    const fetchEarlyGrades = vi.fn().mockImplementation(async (sem) => {
      if (sem === "252") {
        return [
          {
            maMonHoc: "CS201",
            tenMonHoc: "Trí tuệ nhân tạo",
            soTinChi: 3,
            maHocKy: "20252",
            totalGrade: 8.5,
            diemChu: "A",
            gpa4: 4.0,
            components: [
              { code: "thi", nameVi: "Thi cuối kỳ", percentage: 100, grade: "8.5", gradeValue: 8.5 },
            ],
          },
        ];
      }
      return [];
    });

    const dataSource = {
      mode: "extension",
      loadInitialData: vi.fn().mockResolvedValue(SYNTHETIC_BUNDLE),
      refresh: vi.fn().mockResolvedValue(SYNTHETIC_BUNDLE),
      fetchEarlyGrades,
      logout: vi.fn().mockResolvedValue(undefined),
    };

    render(<App dataSource={dataSource} />);
    await screen.findByRole("tabpanel", { name: /Tổng quan/i });
    fireEvent.click(screen.getByRole("tab", { name: /^Bảng điểm$/i }));
    const tPanel = screen.getByRole("tabpanel", { name: /Bảng điểm/i });

    const semSelect = within(tPanel).getByLabelText(/Lọc theo học kỳ/i);
    expect(semSelect).toHaveClass("bk-select");
    const optionValues = [...semSelect.querySelectorAll("option")].map((opt) => opt.value);
    expect(optionValues).toEqual(expect.arrayContaining(["ALL", "20261", "20251", "BL"]));

    // Filter to 20252 and load inline early grades
    fireEvent.change(semSelect, { target: { value: "20252" } });
    // Note: 20252 is in transcript only if present; verify default 20261 empty state first
    fireEvent.change(semSelect, { target: { value: "20261" } });
    fireEvent.click(within(tPanel).getByRole("button", { name: /Tải điểm mới/i }));
    expect(fetchEarlyGrades).toHaveBeenCalledWith("261");
    expect(await within(tPanel).findByText(/Chưa có điểm mới cho HK1 2026–2027/i)).toBeInTheDocument();

    // Switching sub-view and returning preserves loaded status banner
    fireEvent.click(within(tPanel).getByRole("button", { name: /^Chương trình học$/i }));
    fireEvent.click(within(tPanel).getByRole("button", { name: /^Theo học kỳ$/i }));
    expect(within(tPanel).getByText(/Chưa có điểm mới cho HK1 2026–2027/i)).toBeInTheDocument();
  });

  it("renders GradeChip in Ngoài khung and avoids F chip when student has 0 graded courses", async () => {
    const emptySummary = calculateExactGpa([], { sotctl: "0/132" });
    const emptyBundle = {
      ...SYNTHETIC_BUNDLE,
      transcriptCourses: [],
      scholarshipSemesters: [],
      gpaSummary: emptySummary,
      predictions: predictHonors(emptySummary),
    };
    const dataSource = {
      mode: "extension",
      loadInitialData: vi.fn().mockResolvedValue(emptyBundle),
      refresh: vi.fn().mockResolvedValue(emptyBundle),
      fetchEarlyGrades: vi.fn().mockResolvedValue([]),
      logout: vi.fn().mockResolvedValue(undefined),
    };

    render(<App dataSource={dataSource} />);
    const overviewPanel = await screen.findByRole("tabpanel", { name: /Tổng quan/i });
    expect(within(overviewPanel).getByText("Chưa có điểm")).toBeInTheDocument();
    expect(overviewPanel.querySelector(".grade-f")).toBeNull();

    // Check Ngoài khung uses colored GradeChip
    fireEvent.click(screen.getByRole("tab", { name: /^Bảng điểm$/i }));
    const transcriptPanel = screen.getByRole("tabpanel", { name: /Bảng điểm/i });
    fireEvent.click(within(transcriptPanel).getByRole("button", { name: /Ngoài khung/i }));
    expect(transcriptPanel.querySelector(".grade-chip.grade-a")).not.toBeNull();
  });

  it("shows interactive Glass Tooltip on GpaTrendChart hover/focus", async () => {
    const dataSource = {
      mode: "extension",
      loadInitialData: vi.fn().mockResolvedValue(SYNTHETIC_BUNDLE),
      refresh: vi.fn().mockResolvedValue(SYNTHETIC_BUNDLE),
      fetchEarlyGrades: vi.fn().mockResolvedValue([]),
      logout: vi.fn().mockResolvedValue(undefined),
    };

    render(<App dataSource={dataSource} />);
    const overviewPanel = await screen.findByRole("tabpanel", { name: /Tổng quan/i });
    const hitbox = within(overviewPanel).getByRole("button", { name: /HK 20241/i });
    fireEvent.focus(hitbox);
    const tooltip = within(overviewPanel).getByRole("status");
    expect(tooltip).toHaveTextContent("HK 20241");
    expect(tooltip).toHaveTextContent("3.50");
    fireEvent.blur(hitbox);
    expect(within(overviewPanel).queryByRole("status")).toBeNull();
  });

  it("renders curriculum progress as master-detail without details accordions and switches blocks cleanly", async () => {
    const multiBlockBundle = {
      ...SYNTHETIC_BUNDLE,
      ctdtBlocks: [
        {
          id: "gen",
          name: "Đại cương",
          groupType: "Bắt buộc",
          completed: true,
          requiredCredits: 32,
          earnedCredits: 32,
          courses: [
            { maMonHoc: "MT1003", tenMonHoc: "Giải tích 1", soTinChi: 4, diemSo: 8.8, diemChu: "A", passed: true },
          ],
        },
        {
          id: "major",
          name: "Chuyên ngành",
          groupType: "Bắt buộc",
          completed: false,
          requiredCredits: 15,
          earnedCredits: 9,
          courses: [
            { maMonHoc: "CS301", tenMonHoc: "Học máy", soTinChi: 3, diemSo: null, diemChu: "--", passed: false },
          ],
        },
      ],
    };

    const dataSource = {
      mode: "extension",
      loadInitialData: vi.fn().mockResolvedValue(multiBlockBundle),
      refresh: vi.fn().mockResolvedValue(multiBlockBundle),
      fetchEarlyGrades: vi.fn().mockResolvedValue([]),
      logout: vi.fn().mockResolvedValue(undefined),
    };

    render(<App dataSource={dataSource} />);
    await screen.findByRole("tabpanel", { name: /Tổng quan/i });
    fireEvent.click(screen.getByRole("tab", { name: /^Bảng điểm$/i }));
    const tPanel = screen.getByRole("tabpanel", { name: /Bảng điểm/i });
    fireEvent.click(within(tPanel).getByRole("button", { name: /^Chương trình học$/i }));

    expect(tPanel.querySelector("details")).toBeNull();
    expect(within(tPanel).getByText(/Hoàn thành 1\/2 khối kiến thức/i)).toBeInTheDocument();
    expect(within(tPanel).getByText("Giải tích 1")).toBeInTheDocument();

    // Clicking another block updates the detail table directly
    fireEvent.click(within(tPanel).getByRole("button", { name: /Chuyên ngành/i }));
    expect(await within(tPanel).findByText("Học máy")).toBeInTheDocument();
    expect(within(tPanel).queryByText("Giải tích 1")).toBeNull();

    // Filtering to completed auto-selects Đại cương
    fireEvent.change(within(tPanel).getByLabelText(/Lọc khối kiến thức/i), {
      target: { value: "COMPLETED" },
    });
    expect(await within(tPanel).findByText("Giải tích 1")).toBeInTheDocument();
  });
});
