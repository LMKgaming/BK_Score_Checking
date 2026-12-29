// @vitest-environment jsdom
import React from "react";
import { describe, it, expect, vi, afterEach } from "vitest";
import { render, screen, fireEvent, cleanup, waitFor, within } from "@testing-library/react";
import "@testing-library/jest-dom/vitest";
import { createDemoEarlyGrades } from "@bksc/core";
import { App } from "../src/index.js";
import { TranscriptTab } from "../src/views/TranscriptTab.jsx";

afterEach(() => {
  cleanup();
  localStorage.clear();
});

const SAMPLE_COURSES = [
  { maHocKy: "20251", maMonHoc: "CO3001", tenMonHoc: "Công nghệ phần mềm", soTinChi: 3, diemSo: 8.8, diemChu: "A", diemDat: "1" },
  { maHocKy: "20251", maMonHoc: "CO3093", tenMonHoc: "Mạng máy tính", soTinChi: 3, diemSo: 7.5, diemChu: "B", diemDat: "1" },
  { maHocKy: "20242", maMonHoc: "CO2013", tenMonHoc: "Hệ cơ sở dữ liệu", soTinChi: 4, diemSo: 8.6, diemChu: "A", diemDat: "1" },
  { maHocKy: "20241", maMonHoc: "CO2003", tenMonHoc: "Cấu trúc dữ liệu và giải thuật", soTinChi: 4, diemSo: 8.0, diemChu: "B+", diemDat: "1" },
  { maHocKy: "BL", maMonHoc: "LA1003", tenMonHoc: "Anh văn 1", soTinChi: 2, diemSo: 12, diemChu: "MT", diemDat: "1" },
  { maHocKy: "20231", maMonHoc: "PE1003", tenMonHoc: "Giáo dục thể chất 1", soTinChi: 0, diemSo: null, diemChu: "DT", diemDat: "1" },
];

const SAMPLE_BLOCKS = [
  {
    id: "spec",
    name: "Chuyên ngành",
    groupType: "Bắt buộc",
    completed: false,
    requiredCredits: 12,
    earnedCredits: 6,
    courses: [
      { maMonHoc: "CO3001", tenMonHoc: "Công nghệ phần mềm", soTinChi: 3, diemSo: 8.8, diemChu: "A", passed: true },
      { maMonHoc: "CO3093", tenMonHoc: "Mạng máy tính", soTinChi: 3, diemSo: 7.5, diemChu: "B", passed: true },
      { maMonHoc: "CO4029", tenMonHoc: "Đồ án chuyên ngành", soTinChi: 4, diemSo: null, diemChu: "--", passed: false },
    ],
  },
];

describe("Course component grades expansion", () => {
  it("expands and collapses preloaded components on click without fetching", () => {
    const onFetchSemesterDetails = vi.fn();
    const earlyGrades = [
      {
        maMonHoc: "CO3117",
        tenMonHoc: "Học máy",
        soTinChi: 3,
        maHocKy: "20261",
        totalGrade: 8.6,
        diemChu: "A",
        gpa4: 4.0,
        components: [
          { code: "kt", nameEn: "Midterm Exam", nameVi: "KT", percentage: 25, grade: "8.0", gradeValue: 8.0 },
          { code: "btl", nameEn: "Assignment", nameVi: "BTL", percentage: 25, grade: "9.0", gradeValue: 9.0 },
          { code: "thi", nameEn: "Final Exam", nameVi: "Thi", percentage: 50, grade: "8.7", gradeValue: 8.7 },
        ],
      },
    ];

    const { container } = render(
      <TranscriptTab
        transcriptCourses={SAMPLE_COURSES}
        ctdtBlocks={SAMPLE_BLOCKS}
        outsideCtdt={[]}
        defaultSemester="261"
        earlyGrades={earlyGrades}
        loadedEarlySemester="261"
        onFetchSemesterDetails={onFetchSemesterDetails}
      />
    );

    const row = screen.getByText("CO3117").closest("tr");
    expect(row).toHaveAttribute("aria-expanded", "false");
    fireEvent.click(row);

    expect(row).toHaveAttribute("aria-expanded", "true");
    const drawer = container.querySelector(".course-comp-drawer");
    expect(drawer).not.toBeNull();
    expect(within(drawer).getByText("KT")).toBeInTheDocument();
    expect(within(drawer).getAllByText("25%")).toHaveLength(2);
    expect(within(drawer).getByText("8.0")).toBeInTheDocument();
    expect(within(drawer).getByText("BTL")).toBeInTheDocument();
    expect(within(drawer).getByText("9.0")).toBeInTheDocument();
    expect(within(drawer).getByText("Thi")).toBeInTheDocument();
    expect(within(drawer).getByText("50%")).toBeInTheDocument();
    expect(within(drawer).getByText("8.7")).toBeInTheDocument();
    expect(onFetchSemesterDetails).not.toHaveBeenCalled();

    // Collapse on second click
    fireEvent.click(row);
    expect(row).toHaveAttribute("aria-expanded", "false");
    expect(container.querySelector(".course-comp-drawer")).toBeNull();
    expect(container.querySelector("details")).toBeNull();
    expect(/\p{Extended_Pictographic}/u.test(container.textContent || "")).toBe(false);
  });

  it("lazily fetches semester details once per semester and caches for sibling courses", async () => {
    const onFetchSemesterDetails = vi.fn().mockResolvedValue([
      {
        maMonHoc: "CO3001",
        tenMonHoc: "Công nghệ phần mềm",
        soTinChi: 3,
        maHocKy: "20251",
        totalGrade: 8.8,
        diemChu: "A",
        gpa4: 4.0,
        components: [
          { code: "kt", nameEn: "Midterm", nameVi: "KT", percentage: 20, grade: "8.5", gradeValue: 8.5 },
          { code: "btl", nameEn: "Project", nameVi: "BTL", percentage: 30, grade: "9.2", gradeValue: 9.2 },
          { code: "thi", nameEn: "Final", nameVi: "Thi", percentage: 50, grade: "8.7", gradeValue: 8.7 },
        ],
      },
      {
        maMonHoc: "CO3093",
        tenMonHoc: "Mạng máy tính",
        soTinChi: 3,
        maHocKy: "20251",
        totalGrade: 7.5,
        diemChu: "B",
        gpa4: 3.0,
        components: [
          { code: "kt", nameEn: "Midterm", nameVi: "KT", percentage: 20, grade: "7.0", gradeValue: 7.0 },
          { code: "btl", nameEn: "Lab", nameVi: "BTL", percentage: 30, grade: "8.0", gradeValue: 8.0 },
          { code: "thi", nameEn: "Final", nameVi: "Thi", percentage: 50, grade: "7.4", gradeValue: 7.4 },
        ],
      },
    ]);

    const { container } = render(
      <TranscriptTab
        transcriptCourses={SAMPLE_COURSES}
        ctdtBlocks={SAMPLE_BLOCKS}
        outsideCtdt={[]}
        defaultSemester="261"
        onFetchSemesterDetails={onFetchSemesterDetails}
      />
    );

    const row1 = screen.getByText("CO3001").closest("tr");
    fireEvent.click(row1);

    expect(onFetchSemesterDetails).toHaveBeenCalledTimes(1);
    expect(onFetchSemesterDetails).toHaveBeenCalledWith("251");
    expect(await screen.findByText("9.2")).toBeInTheDocument();

    // Clicking second course in same semester (20251) uses cache
    const row2 = screen.getByText("CO3093").closest("tr");
    fireEvent.click(row2);

    expect(await screen.findByText("7.4")).toBeInTheDocument();
    expect(onFetchSemesterDetails).toHaveBeenCalledTimes(1);
    expect(container.querySelector("details")).toBeNull();
  });

  it("shows exempt message for BL / MT courses without calling fetch", () => {
    const onFetchSemesterDetails = vi.fn();
    render(
      <TranscriptTab
        transcriptCourses={SAMPLE_COURSES}
        ctdtBlocks={SAMPLE_BLOCKS}
        outsideCtdt={[]}
        defaultSemester="261"
        onFetchSemesterDetails={onFetchSemesterDetails}
      />
    );

    const blRow = screen.getByText("LA1003").closest("tr");
    fireEvent.click(blRow);

    expect(
      screen.getByText("Môn miễn / chuyển điểm không có điểm thành phần.")
    ).toBeInTheDocument();
    expect(onFetchSemesterDetails).not.toHaveBeenCalled();

    const dtRow = screen.getByText("PE1003").closest("tr");
    fireEvent.click(dtRow);
    expect(
      screen.getByText("Môn đạt / không tính điểm không có chi tiết thành phần.")
    ).toBeInTheDocument();
    expect(onFetchSemesterDetails).not.toHaveBeenCalled();
  });

  it("shows empty notice when API returns no component breakdown for a course", async () => {
    const onFetchSemesterDetails = vi.fn().mockResolvedValue([]);
    render(
      <TranscriptTab
        transcriptCourses={SAMPLE_COURSES}
        ctdtBlocks={SAMPLE_BLOCKS}
        outsideCtdt={[]}
        defaultSemester="261"
        onFetchSemesterDetails={onFetchSemesterDetails}
      />
    );

    fireEvent.click(screen.getByText("CO2013").closest("tr"));

    expect(
      await screen.findByText("MyBK chưa có chi tiết điểm thành phần cho môn này.")
    ).toBeInTheDocument();
    expect(onFetchSemesterDetails).toHaveBeenCalledTimes(1);
    expect(onFetchSemesterDetails).toHaveBeenCalledWith("242");
  });

  it("shows inline error notice and retries successfully when clicking Thử lại", async () => {
    const onFetchSemesterDetails = vi
      .fn()
      .mockRejectedValueOnce(new Error("Mất kết nối MyBK"))
      .mockResolvedValueOnce([
        {
          maMonHoc: "CO2003",
          tenMonHoc: "Cấu trúc dữ liệu và giải thuật",
          soTinChi: 4,
          maHocKy: "20241",
          totalGrade: 8.0,
          diemChu: "B+",
          gpa4: 3.5,
          components: [
            { code: "thi", nameEn: "Final", nameVi: "Thi", percentage: 100, grade: "8.0", gradeValue: 8.0 },
          ],
        },
      ]);

    render(
      <TranscriptTab
        transcriptCourses={SAMPLE_COURSES}
        ctdtBlocks={SAMPLE_BLOCKS}
        outsideCtdt={[]}
        defaultSemester="261"
        onFetchSemesterDetails={onFetchSemesterDetails}
      />
    );

    fireEvent.click(screen.getByText("CO2003").closest("tr"));
    expect(await screen.findByText("Mất kết nối MyBK")).toBeInTheDocument();

    const retryBtn = screen.getByRole("button", { name: "Thử lại" });
    fireEvent.click(retryBtn);

    await waitFor(() => {
      expect(screen.queryByText("Mất kết nối MyBK")).toBeNull();
    });
    expect(screen.getByText("100%")).toBeInTheDocument();
    expect(onFetchSemesterDetails).toHaveBeenCalledTimes(2);
  });

  it("generates deterministic demo components for completed semesters and renders them in Demo Mode", async () => {
    expect(createDemoEarlyGrades("261")).toHaveLength(2);
    expect(createDemoEarlyGrades("20261")).toHaveLength(2);
    expect(createDemoEarlyGrades("")).toHaveLength(2);
    expect(createDemoEarlyGrades(undefined)).toHaveLength(2);
    expect(createDemoEarlyGrades("999")).toEqual([]);

    const sem231 = createDemoEarlyGrades("231");
    expect(sem231.length).toBeGreaterThanOrEqual(5);
    expect(createDemoEarlyGrades("20231")).toEqual(sem231);
    const lab = sem231.find((c) => c.maMonHoc === "PH1007");
    expect(lab.components).toEqual([
      { code: "tn", nameEn: "Lab", nameVi: "Thí nghiệm", percentage: 100, grade: "9.6", gradeValue: 9.6 },
    ]);
    const calc = sem231.find((c) => c.maMonHoc === "MT1003");
    expect(calc.components.map((c) => `${c.nameVi} ${c.percentage}%`)).toEqual([
      "KT 20%",
      "BTL 30%",
      "Thi 50%",
    ]);

    const dataSource = {
      mode: "web",
      loadInitialData: vi.fn().mockResolvedValue(null),
      login: vi.fn(),
      refresh: vi.fn(),
      fetchEarlyGrades: vi.fn(),
    };

    const { container } = render(<App dataSource={dataSource} />);
    fireEvent.click(await screen.findByRole("button", { name: /Xem thử với dữ liệu mẫu/i }));
    await screen.findByText("NGUYỄN MINH KHÔI (MẪU)");

    fireEvent.click(screen.getByRole("tab", { name: /^Bảng điểm$/i }));
    const tPanel = screen.getByRole("tabpanel", { name: /Bảng điểm/i });

    // Click a past-semester course (20251)
    const aiRow = within(tPanel).getByText("CO3061").closest("tr");
    fireEvent.click(aiRow);

    await waitFor(() => {
      const drawer = tPanel.querySelector(".course-comp-drawer");
      expect(drawer).not.toBeNull();
      expect(within(drawer).getByText("KT")).toBeInTheDocument();
      expect(within(drawer).getByText("BTL")).toBeInTheDocument();
      expect(within(drawer).getByText("Thi")).toBeInTheDocument();
    });

    // Click 20231 1-credit lab
    const labRow = within(tPanel).getByText("PH1007").closest("tr");
    fireEvent.click(labRow);
    expect(await within(tPanel).findByText("Thí nghiệm")).toBeInTheDocument();
    expect(within(tPanel).getByText("100%")).toBeInTheDocument();

    // Does not mutate early grades bar or call network fetchEarlyGrades
    expect(dataSource.fetchEarlyGrades).not.toHaveBeenCalled();
    expect(within(tPanel).queryByText(/Đã tải .* môn kỳ/i)).toBeNull();
    expect(container.querySelector("details")).not.toBeNull(); // OverviewTab details exists; TranscriptTab must have zero
    expect(tPanel.querySelector("details")).toBeNull();
    expect(/\p{Extended_Pictographic}/u.test(container.textContent || "")).toBe(false);
  });

  it("expands graded courses inside Chương trình học and toggles via keyboard Enter", async () => {
    const onFetchSemesterDetails = vi.fn().mockResolvedValue([
      {
        maMonHoc: "CO3001",
        tenMonHoc: "Công nghệ phần mềm",
        soTinChi: 3,
        maHocKy: "20251",
        totalGrade: 8.8,
        diemChu: "A",
        gpa4: 4.0,
        components: [
          { code: "kt", nameEn: "Midterm", nameVi: "KT", percentage: 20, grade: "8.4", gradeValue: 8.4 },
          { code: "btl", nameEn: "Project", nameVi: "BTL", percentage: 30, grade: "9.0", gradeValue: 9.0 },
          { code: "thi", nameEn: "Final", nameVi: "Thi", percentage: 50, grade: "8.8", gradeValue: 8.8 },
        ],
      },
    ]);

    const { container } = render(
      <TranscriptTab
        transcriptCourses={SAMPLE_COURSES}
        ctdtBlocks={SAMPLE_BLOCKS}
        outsideCtdt={[]}
        defaultSemester="261"
        onFetchSemesterDetails={onFetchSemesterDetails}
      />
    );

    // Keyboard Enter on transcript row
    const transcriptRow = screen.getByText("CO3001").closest("tr");
    fireEvent.keyDown(transcriptRow, { key: "Enter" });
    expect(await screen.findByText("8.4")).toBeInTheDocument();
    expect(onFetchSemesterDetails).toHaveBeenCalledTimes(1);

    // Switch to Chương trình học and click graded course CO3001 -> uses cached 20251 components
    fireEvent.click(screen.getByRole("button", { name: /^Chương trình học$/i }));
    const blockRow = screen.getByText("CO3001").closest("tr");
    expect(blockRow).toHaveAttribute("aria-expanded", "false");
    fireEvent.click(blockRow);

    expect(blockRow).toHaveAttribute("aria-expanded", "true");
    expect(await screen.findByText("9.0")).toBeInTheDocument();
    expect(onFetchSemesterDetails).toHaveBeenCalledTimes(1);

    // Unstudied course CO4029 is not expandable
    const unstudiedRow = screen.getByText("CO4029").closest("tr");
    expect(unstudiedRow).not.toHaveAttribute("aria-expanded");

    expect(container.querySelector("details")).toBeNull();
    expect(/\p{Extended_Pictographic}/u.test(container.textContent || "")).toBe(false);
  });
});
