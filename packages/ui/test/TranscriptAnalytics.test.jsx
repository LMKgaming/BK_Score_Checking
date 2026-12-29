// @vitest-environment jsdom
import React, { useState } from "react";
import { describe, it, expect, afterEach } from "vitest";
import { render, screen, fireEvent, cleanup, within } from "@testing-library/react";
import "@testing-library/jest-dom/vitest";
import { TranscriptTab } from "../src/views/TranscriptTab.jsx";

afterEach(() => {
  cleanup();
});

const SAMPLE_COURSES = [
  { maHocKy: "20251", maMonHoc: "CO2003", tenMonHoc: "Cấu trúc dữ liệu", soTinChi: 4, diemSo: 9.0, diemChu: "A", diemDat: "1" },
  { maHocKy: "20251", maMonHoc: "CO2011", tenMonHoc: "Mô hình hóa toán học", soTinChi: 3, diemSo: 8.2, diemChu: "B+", diemDat: "1" },
  { maHocKy: "20251", maMonHoc: "CO2013", tenMonHoc: "Hệ cơ sở dữ liệu", soTinChi: 4, diemSo: 7.5, diemChu: "B", diemDat: "1" },
  { maHocKy: "20251", maMonHoc: "CO2017", tenMonHoc: "Hệ điều hành", soTinChi: 3, diemSo: 8.6, diemChu: "A", diemDat: "1" },
  { maHocKy: "20251", maMonHoc: "LA2001", tenMonHoc: "Anh văn chuyên ngành", soTinChi: 2, diemSo: 12, diemChu: "MT", diemDat: "1" },
  { maHocKy: "20252", maMonHoc: "CO3001", tenMonHoc: "Công nghệ phần mềm", soTinChi: 3, diemSo: 3.0, diemChu: "F", diemDat: "0" },
  { maHocKy: "20252", maMonHoc: "CO3005", tenMonHoc: "Nguyên lý ngôn ngữ lập trình", soTinChi: 4, diemSo: 8.5, diemChu: "A", diemDat: "1" },
  { maHocKy: "BL", maMonHoc: "LA1003", tenMonHoc: "Anh văn 1", soTinChi: 2, diemSo: 12, diemChu: "MT", diemDat: "1" },
];

const SAMPLE_BLOCKS = [
  {
    id: "core",
    name: "Cơ sở ngành",
    groupType: "Bắt buộc",
    completed: false,
    requiredCredits: 14,
    earnedCredits: 7,
    courses: [
      { maMonHoc: "CO2003", tenMonHoc: "Cấu trúc dữ liệu", soTinChi: 4, diemSo: 9.0, diemChu: "A", passed: true },
    ],
  },
];

describe("TranscriptTab semester summary bar", () => {
  it("hides summary bar for ALL and BL filters, and displays exact stats for a single semester", () => {
    const { container } = render(
      <TranscriptTab
        transcriptCourses={SAMPLE_COURSES}
        ctdtBlocks={SAMPLE_BLOCKS}
        outsideCtdt={[]}
        defaultSemester="261"
      />
    );

    const semSelect = screen.getByLabelText(/Lọc theo học kỳ/i);
    expect(container.querySelector(".sem-summary-bar")).toBeNull();

    fireEvent.change(semSelect, { target: { value: "BL" } });
    expect(container.querySelector(".sem-summary-bar")).toBeNull();

    // 20251: 14 graded TC = (4*4.0 + 3*3.5 + 4*3.0 + 3*4.0) / 14 = 50.5 / 14 = 3.6071 -> 3.61 (Xuất sắc)
    // Hệ 10 = (4*9.0 + 3*8.2 + 4*7.5 + 3*8.6) / 14 = 116.4 / 14 = 8.3143
    // Exempt: 2 TC
    fireEvent.change(semSelect, { target: { value: "20251" } });
    const bar = container.querySelector(".sem-summary-bar");
    expect(bar).not.toBeNull();
    expect(within(bar).getByText("3.6071")).toBeInTheDocument();
    expect(within(bar).getByText("Xét: 3.61")).toBeInTheDocument();
    expect(within(bar).getByText("8.3143")).toBeInTheDocument();
    expect(within(bar).getByText("14/14 TC đạt")).toBeInTheDocument();
    expect(within(bar).getByText(/2 TC miễn/)).toBeInTheDocument();
    expect(within(bar).getByText("Xuất sắc")).toBeInTheDocument();
    expect(within(bar).getByText("Đủ chuẩn xét KKHT · Xuất sắc")).toBeInTheDocument();
    expect(within(bar).getByText("Chỉ xét học lực, chưa gồm ĐRL & quỹ Khoa")).toBeInTheDocument();

    // Summary bar appears directly before the DataTable wrapper
    const tableWrapper = container.querySelector(".table-wrapper");
    expect(bar.compareDocumentPosition(tableWrapper) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();

    // Zero emoji pictographs
    expect(/\p{Extended_Pictographic}/u.test(container.textContent || "")).toBe(false);

    // 20252: 7 graded TC (4 TC passed, 3 TC failed)
    fireEvent.change(semSelect, { target: { value: "20252" } });
    const bar2 = container.querySelector(".sem-summary-bar");
    expect(within(bar2).getByText("4/7 TC đạt")).toBeInTheDocument();
    expect(within(bar2).getByText(/3 TC rớt/)).toBeInTheDocument();
    expect(within(bar2).getByText("Chưa đủ chuẩn KKHT")).toBeInTheDocument();
    expect(within(bar2).getByText("Chưa đủ 14 TC tính điểm (7 TC)")).toBeInTheDocument();

    // Curriculum tab keeps zero <details> elements
    fireEvent.click(screen.getByRole("button", { name: /^Chương trình học$/i }));
    expect(container.querySelector("details")).toBeNull();
  });

  it("does not alter semester GPA when searching inside a semester", () => {
    const { container } = render(
      <TranscriptTab
        transcriptCourses={SAMPLE_COURSES}
        ctdtBlocks={SAMPLE_BLOCKS}
        outsideCtdt={[]}
        defaultSemester="261"
      />
    );

    fireEvent.change(screen.getByLabelText(/Lọc theo học kỳ/i), { target: { value: "20251" } });
    const searchInput = screen.getByLabelText(/Tìm môn trong bảng điểm/i);
    fireEvent.change(searchInput, { target: { value: "CO2013" } });

    // Table filters down to 1 matching course (CO2013, 3.0 B)
    expect(screen.getByText(/Chi tiết điểm · 1 môn/i)).toBeInTheDocument();

    // Semester summary bar STILL reflects all 14 graded credits of 20251
    const bar = container.querySelector(".sem-summary-bar");
    expect(within(bar).getByText("3.6071")).toBeInTheDocument();
    expect(within(bar).getByText("Xét: 3.61")).toBeInTheDocument();
    expect(within(bar).getByText("8.3143")).toBeInTheDocument();
    expect(within(bar).getByText("14/14 TC đạt")).toBeInTheDocument();
    expect(within(bar).getByText("Đủ chuẩn xét KKHT · Xuất sắc")).toBeInTheDocument();
  });

  it("updates semester summary live when early grades are loaded", async () => {
    function StatefulWrapper() {
      const [earlyGrades, setEarlyGrades] = useState([]);
      const [loadedSem, setLoadedSem] = useState(null);
      const [mergeEnabled, setMergeEnabled] = useState(false);

      const handleFetch = async (sem3) => {
        setEarlyGrades([
          {
            maMonHoc: "CS301",
            tenMonHoc: "Học máy",
            soTinChi: 4,
            maHocKy: "20261",
            totalGrade: 9.0,
            diemChu: "A",
            gpa4: 4.0,
            components: [],
          },
          {
            maMonHoc: "CS302",
            tenMonHoc: "Xử lý ảnh",
            soTinChi: 4,
            maHocKy: "20261",
            totalGrade: 7.5,
            diemChu: "B",
            gpa4: 3.0,
            components: [],
          },
        ]);
        setLoadedSem(sem3);
      };

      return (
        <TranscriptTab
          transcriptCourses={SAMPLE_COURSES}
          ctdtBlocks={SAMPLE_BLOCKS}
          outsideCtdt={[]}
          defaultSemester="261"
          earlyGrades={earlyGrades}
          loadedEarlySemester={loadedSem}
          mergeEarlyEnabled={mergeEnabled}
          onToggleMergeEarly={setMergeEnabled}
          onFetchEarly={handleFetch}
        />
      );
    }

    const { container } = render(<StatefulWrapper />);
    fireEvent.change(screen.getByLabelText(/Lọc theo học kỳ/i), { target: { value: "20261" } });

    const barBefore = container.querySelector(".sem-summary-bar");
    expect(within(barBefore).getAllByText("0.0000")).toHaveLength(2);
    expect(within(barBefore).getByText("Xét: 0.00")).toBeInTheDocument();
    expect(within(barBefore).getByText("0/0 TC đạt")).toBeInTheDocument();
    expect(within(barBefore).getByText("Chưa có điểm")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /Tải điểm mới/i }));

    // (4*4.0 + 4*3.0) / 8 = 3.5000, hệ 10 = (4*9.0 + 4*7.5) / 8 = 8.2500
    const barAfter = await screen.findByRole("region", { name: /Tóm tắt HK1 2026–2027/i });
    expect(within(barAfter).getByText("3.5000")).toBeInTheDocument();
    expect(within(barAfter).getByText("Xét: 3.50")).toBeInTheDocument();
    expect(within(barAfter).getByText("8.2500")).toBeInTheDocument();
    expect(within(barAfter).getByText("8/8 TC đạt")).toBeInTheDocument();
    expect(within(barAfter).getByText("Giỏi")).toBeInTheDocument();
    expect(within(barAfter).getByText("Chưa đủ 14 TC tính điểm (8 TC)")).toBeInTheDocument();
  });

  it("treats a graduation-block course scoring D+ (5.2) as failed and disqualifies KKHT in semester summary", () => {
    const gradCourses = [
      { maHocKy: "20252", maMonHoc: "CO4001", tenMonHoc: "Chuyên đề tốt nghiệp", soTinChi: 10, diemSo: 9.5, diemChu: "A+", diemDat: "1" },
      { maHocKy: "20252", maMonHoc: "CO4033", tenMonHoc: "Đồ án tốt nghiệp", soTinChi: 4, diemSo: 5.2, diemChu: "D+", diemDat: "1" },
    ];
    const gradBlocks = [
      {
        id: "grad",
        name: "Tốt nghiệp",
        groupType: "Bắt buộc",
        completed: false,
        requiredCredits: 4,
        earnedCredits: 0,
        courses: [
          { maMonHoc: "CO4033", tenMonHoc: "Đồ án tốt nghiệp", soTinChi: 4, diemSo: 5.2, diemChu: "D+", passed: false },
        ],
      },
    ];

    const { container } = render(
      <TranscriptTab
        transcriptCourses={gradCourses}
        ctdtBlocks={gradBlocks}
        outsideCtdt={[]}
        defaultSemester="261"
      />
    );

    fireEvent.change(screen.getByLabelText(/Lọc theo học kỳ/i), { target: { value: "20252" } });
    const bar = container.querySelector(".sem-summary-bar");
    expect(bar).not.toBeNull();
    expect(within(bar).getByText("10/14 TC đạt")).toBeInTheDocument();
    expect(within(bar).getByText(/4 TC rớt/)).toBeInTheDocument();
    expect(within(bar).getByText("Chưa đủ chuẩn KKHT")).toBeInTheDocument();
  });
});

describe("TranscriptTab block GPAs and Major GPA calculator", () => {
  const MULTI_BLOCKS = [
    {
      id: "gen",
      name: "Đại cương",
      groupType: "Bắt buộc",
      completed: true,
      requiredCredits: 4,
      earnedCredits: 4,
      courses: [
        { maMonHoc: "CO2011", tenMonHoc: "Mô hình hóa toán học", soTinChi: 3, diemSo: 8.2, diemChu: "B+", passed: true },
      ],
    },
    {
      id: "core",
      name: "Cơ sở ngành",
      groupType: "Bắt buộc",
      completed: false,
      requiredCredits: 14,
      earnedCredits: 8,
      courses: [
        { maMonHoc: "CO2003", tenMonHoc: "Cấu trúc dữ liệu", soTinChi: 4, diemSo: 9.0, diemChu: "A", passed: true },
        { maMonHoc: "CO2013", tenMonHoc: "Hệ cơ sở dữ liệu", soTinChi: 4, diemSo: 7.5, diemChu: "B", passed: true },
      ],
    },
    {
      id: "spec",
      name: "Chuyên ngành",
      groupType: "Bắt buộc",
      completed: false,
      requiredCredits: 12,
      earnedCredits: 8,
      courses: [
        { maMonHoc: "CO2013", tenMonHoc: "Hệ cơ sở dữ liệu", soTinChi: 4, diemSo: 7.5, diemChu: "B", passed: true },
        { maMonHoc: "CO3005", tenMonHoc: "Nguyên lý ngôn ngữ lập trình", soTinChi: 4, diemSo: 8.5, diemChu: "A", passed: true },
        { maMonHoc: "CO3001", tenMonHoc: "Công nghệ phần mềm", soTinChi: 3, diemSo: 3.0, diemChu: "F", passed: false },
      ],
    },
    {
      id: "empty_block",
      name: "Tốt nghiệp",
      groupType: "Bắt buộc",
      completed: false,
      requiredCredits: 10,
      earnedCredits: 0,
      courses: [],
    },
  ];

  const DEDUPED = [
    { maMonHoc: "CO2011", tenMonHoc: "Mô hình hóa toán học", soTinChi: 3, diemSo: 8.2, diemChu: "B+", gpa4: 3.5 },
    { maMonHoc: "CO2003", tenMonHoc: "Cấu trúc dữ liệu", soTinChi: 4, diemSo: 9.0, diemChu: "A", gpa4: 4.0 },
    { maMonHoc: "CO2013", tenMonHoc: "Hệ cơ sở dữ liệu", soTinChi: 4, diemSo: 7.5, diemChu: "B", gpa4: 3.0 },
    { maMonHoc: "CO3005", tenMonHoc: "Nguyên lý ngôn ngữ lập trình", soTinChi: 4, diemSo: 8.5, diemChu: "A", gpa4: 4.0 },
    { maMonHoc: "CO3001", tenMonHoc: "Công nghệ phần mềm", soTinChi: 3, diemSo: 3.0, diemChu: "F", gpa4: 0.0 },
  ];

  it("renders block GPAs in sidebar and detail header, defaults Major GPA to major blocks, updates live on toggle, and has zero details elements", () => {
    const { container } = render(
      <TranscriptTab
        transcriptCourses={SAMPLE_COURSES}
        dedupedCourses={DEDUPED}
        ctdtBlocks={MULTI_BLOCKS}
        outsideCtdt={[]}
        defaultSemester="261"
      />
    );

    fireEvent.click(screen.getByRole("button", { name: /^Chương trình học$/i }));

    // CRITICAL: ZERO <details> elements and ZERO emoji pictographs
    expect(container.querySelector("details")).toBeNull();
    expect(/\p{Extended_Pictographic}/u.test(container.textContent || "")).toBe(false);

    // Default Major GPA = core + spec deduplicated:
    // CO2003 (4, 4.0, 9.0), CO2013 (4, 3.0, 7.5), CO3005 (4, 4.0, 8.5), CO3001 (3, 0.0, 3.0)
    // gradedCredits = 15, pts4 = 16 + 12 + 16 + 0 = 44 -> 2.9333 (Xét: 2.93)
    // pts10 = 36 + 30 + 34 + 9 = 109 -> 7.2667 (Hệ 10: 7.27)
    const majorBar = container.querySelector(".major-gpa-bar");
    expect(majorBar).not.toBeNull();
    expect(within(majorBar).getByText("Major GPA")).toBeInTheDocument();
    expect(within(majorBar).getByText("2.9333")).toBeInTheDocument();
    expect(within(majorBar).getByText("Xét: 2.93")).toBeInTheDocument();
    expect(within(majorBar).getByText("Hệ 10: 7.27")).toBeInTheDocument();
    expect(within(majorBar).getByText("15 TC · 4 môn")).toBeInTheDocument();

    // Only blocks with gradedCredits > 0 appear as chips; empty_block is excluded
    const genChip = within(majorBar).getByRole("button", { name: /Đại cương/i });
    const coreChip = within(majorBar).getByRole("button", { name: /Cơ sở ngành/i });
    const specChip = within(majorBar).getByRole("button", { name: /Chuyên ngành/i });
    expect(within(majorBar).queryByRole("button", { name: /Tốt nghiệp/i })).toBeNull();
    expect(genChip).toHaveAttribute("aria-pressed", "false");
    expect(coreChip).toHaveAttribute("aria-pressed", "true");
    expect(specChip).toHaveAttribute("aria-pressed", "true");

    // Sidebar block buttons show rounded 2-dec GPA when gradedCredits > 0
    const sidebar = container.querySelector(".ctdt-block-list");
    expect(within(within(sidebar).getByRole("button", { name: /Đại cương/i })).getByText("GPA 3.50")).toBeInTheDocument();
    expect(within(within(sidebar).getByRole("button", { name: /Cơ sở ngành/i })).getByText("GPA 3.50")).toBeInTheDocument();
    expect(within(within(sidebar).getByRole("button", { name: /Chuyên ngành/i })).getByText("GPA 2.55")).toBeInTheDocument();
    expect(within(within(sidebar).getByRole("button", { name: /Tốt nghiệp/i })).queryByText(/GPA /)).toBeNull();

    // Detail header shows 4-dec GPA and 2-dec Hệ 10 for active block (Đại cương initially)
    const detailHead = container.querySelector(".ctdt-detail-head");
    expect(within(detailHead).getByText("GPA 3.5000")).toBeInTheDocument();
    expect(within(detailHead).getByText("Hệ 10: 8.20")).toBeInTheDocument();

    // Switch active block to Chuyên ngành: (4*3.0 + 4*4.0 + 3*0.0)/11 = 28/11 = 2.5455, Hệ 10: (30+34+9)/11 = 6.6364 -> 6.64
    fireEvent.click(within(sidebar).getByRole("button", { name: /Chuyên ngành/i }));
    const updatedHead = container.querySelector(".ctdt-detail-head");
    expect(within(updatedHead).getByText("GPA 2.5455")).toBeInTheDocument();
    expect(within(updatedHead).getByText("Hệ 10: 6.64")).toBeInTheDocument();

    // Toggle off Chuyên ngành chip -> Major GPA becomes Cơ sở ngành only (8 TC, 2 môn, 3.5000, Hệ 10: 8.25)
    fireEvent.click(specChip);
    expect(specChip).toHaveAttribute("aria-pressed", "false");
    expect(within(majorBar).getByText("3.5000")).toBeInTheDocument();
    expect(within(majorBar).getByText("Xét: 3.50")).toBeInTheDocument();
    expect(within(majorBar).getByText("Hệ 10: 8.25")).toBeInTheDocument();
    expect(within(majorBar).getByText("8 TC · 2 môn")).toBeInTheDocument();

    // Toggle on Đại cương chip -> core + gen (11 TC, 3 môn, (16+12+10.5)/11 = 3.5000, Hệ 10: (36+30+24.6)/11 = 8.2364 -> 8.24)
    fireEvent.click(genChip);
    expect(genChip).toHaveAttribute("aria-pressed", "true");
    expect(within(majorBar).getByText("Hệ 10: 8.24")).toBeInTheDocument();
    expect(within(majorBar).getByText("11 TC · 3 môn")).toBeInTheDocument();

    // Still ZERO <details> elements
    expect(container.querySelector("details")).toBeNull();
  });

  it("falls back to deduplicateCourses(transcriptCourses) when dedupedCourses prop is omitted and handles no matching major defaults", () => {
    const { container } = render(
      <TranscriptTab
        transcriptCourses={SAMPLE_COURSES}
        ctdtBlocks={[
          {
            id: "gen_only",
            name: "Đại cương",
            groupType: "Bắt buộc",
            completed: false,
            requiredCredits: 10,
            earnedCredits: 4,
            courses: [{ maMonHoc: "CO2003", tenMonHoc: "Cấu trúc dữ liệu", soTinChi: 4, diemSo: 9.0, diemChu: "A", passed: true }],
          },
        ]}
        outsideCtdt={[]}
        defaultSemester="261"
      />
    );

    fireEvent.click(screen.getByRole("button", { name: /^Chương trình học$/i }));
    const majorBar = container.querySelector(".major-gpa-bar");
    expect(majorBar).not.toBeNull();
    // Falls back to all blocks with gradedCredits > 0 (gen_only)
    expect(within(majorBar).getByRole("button", { name: /Đại cương/i })).toHaveAttribute("aria-pressed", "true");
    expect(within(majorBar).getByText("4.0000")).toBeInTheDocument();
    expect(within(majorBar).getByText("4 TC · 1 môn")).toBeInTheDocument();
    expect(container.querySelector("details")).toBeNull();
  });

  it("collapses and re-expands block chips via toggle button while keeping Major GPA metrics visible", () => {
    const { container } = render(
      <TranscriptTab
        transcriptCourses={SAMPLE_COURSES}
        dedupedCourses={DEDUPED}
        ctdtBlocks={MULTI_BLOCKS}
        outsideCtdt={[]}
        defaultSemester="261"
      />
    );

    fireEvent.click(screen.getByRole("button", { name: /^Chương trình học$/i }));

    const majorBar = container.querySelector(".major-gpa-bar");
    expect(majorBar).not.toBeNull();

    const toggleBtn = within(majorBar).getByRole("button", { name: "Ẩn chọn khối" });
    expect(toggleBtn).toHaveAttribute("aria-expanded", "true");
    expect(within(majorBar).getByRole("group", { name: "Chọn khối tính Major GPA" })).toBeInTheDocument();

    fireEvent.click(toggleBtn);

    expect(toggleBtn).toHaveAttribute("aria-expanded", "false");
    expect(toggleBtn).toHaveTextContent("Chọn khối (2/3)");
    expect(within(majorBar).queryByRole("group", { name: "Chọn khối tính Major GPA" })).toBeNull();
    expect(within(majorBar).getByText("Major GPA")).toBeInTheDocument();
    expect(within(majorBar).getByText("2.9333")).toBeInTheDocument();
    expect(within(majorBar).getByText("Xét: 2.93")).toBeInTheDocument();
    expect(within(majorBar).getByText("Hệ 10: 7.27")).toBeInTheDocument();
    expect(within(majorBar).getByText("15 TC · 4 môn")).toBeInTheDocument();
    expect(container.querySelector("details")).toBeNull();
    expect(/\p{Extended_Pictographic}/u.test(container.textContent || "")).toBe(false);

    fireEvent.click(within(majorBar).getByRole("button", { name: "Chọn khối (2/3)" }));

    expect(toggleBtn).toHaveAttribute("aria-expanded", "true");
    expect(toggleBtn).toHaveTextContent("Ẩn chọn khối");
    expect(within(majorBar).getByRole("group", { name: "Chọn khối tính Major GPA" })).toBeInTheDocument();
    expect(container.querySelector("details")).toBeNull();
    expect(/\p{Extended_Pictographic}/u.test(container.textContent || "")).toBe(false);
  });
});

describe("TranscriptTab surplus elective spillover and exclusion badges", () => {
  it("renders spillover badge on passed attempt only, skips prior F attempts, and shows spillover notice without emojis or details", () => {
    const courses = [
      { maHocKy: "20241", maMonHoc: "CO3011", tenMonHoc: "Môn tự chọn chuyển TCTD", soTinChi: 3, diemSo: 3.0, diemChu: "F", diemDat: "0" },
      { maHocKy: "20242", maMonHoc: "CO3011", tenMonHoc: "Môn tự chọn chuyển TCTD", soTinChi: 3, diemSo: 7.5, diemChu: "B", diemDat: "1" },
      { maHocKy: "20251", maMonHoc: "CO3012", tenMonHoc: "Môn tự chọn vượt trần", soTinChi: 3, diemSo: 3.2, diemChu: "F", diemDat: "0" },
      { maHocKy: "20252", maMonHoc: "CO3012", tenMonHoc: "Môn tự chọn vượt trần", soTinChi: 3, diemSo: 6.0, diemChu: "C", diemDat: "1" },
    ];
    const blocks = [
      {
        id: "spec",
        name: "Tự chọn chuyên ngành",
        groupType: "Tự chọn",
        isRequired: false,
        completed: true,
        requiredCredits: 0,
        earnedCredits: 6,
        courses: [
          { maMonHoc: "CO3011", tenMonHoc: "Môn tự chọn chuyển TCTD", soTinChi: 3, diemSo: 7.5, diemChu: "B", passed: true },
          { maMonHoc: "CO3012", tenMonHoc: "Môn tự chọn vượt trần", soTinChi: 3, diemSo: 6.0, diemChu: "C", passed: true },
        ],
      },
    ];
    const summary = {
      spilledToFreeElectiveCourses: [{ maMonHoc: "CO3011", soTinChi: 3 }],
      spilledToFreeElectiveCredits: 3,
      excludedSurplusElectiveCourses: [{ maMonHoc: "CO3012", soTinChi: 3 }],
      excludedSurplusElectiveCredits: 3,
    };

    const { container } = render(
      <TranscriptTab
        summary={summary}
        transcriptCourses={courses}
        ctdtBlocks={blocks}
        outsideCtdt={[]}
        defaultSemester="261"
      />
    );

    expect(
      screen.getByText(/Dự kiến chuyển 3 TC tự chọn chuyên ngành dư sang khối Tự chọn tự do/i)
    ).toBeInTheDocument();
    expect(
      screen.getByText(/Đã loại 3 TC tự chọn vượt định mức \(QĐ 1259 Khoản 15\.1\) khỏi GPA và TC tích lũy\./i)
    ).toBeInTheDocument();

    const rows = [...container.querySelectorAll("tbody tr")];
    expect(rows).toHaveLength(4);

    const co3011FailRow = rows.find((r) => r.textContent?.includes("CO3011") && r.textContent?.includes("3.0"));
    const co3011PassRow = rows.find((r) => r.textContent?.includes("CO3011") && r.textContent?.includes("7.5"));
    const co3012FailRow = rows.find((r) => r.textContent?.includes("CO3012") && r.textContent?.includes("3.2"));
    const co3012PassRow = rows.find((r) => r.textContent?.includes("CO3012") && r.textContent?.includes("6.0"));

    expect(co3011FailRow).toBeDefined();
    expect(co3011PassRow).toBeDefined();
    expect(co3012FailRow).toBeDefined();
    expect(co3012PassRow).toBeDefined();

    // CO3011 F attempt -> must NOT get Chuyển TCTD (dự kiến) or Vượt trần TC
    expect(within(co3011FailRow).queryByText("Chuyển TCTD (dự kiến)")).toBeNull();
    expect(within(co3011FailRow).queryByText("Vượt trần TC")).toBeNull();

    // CO3011 B attempt -> gets Chuyển TCTD (dự kiến)
    expect(within(co3011PassRow).getByText("Chuyển TCTD (dự kiến)")).toBeInTheDocument();
    expect(within(co3011PassRow).queryByText("Vượt trần TC")).toBeNull();

    // CO3012 F attempt -> must NOT get Vượt trần TC or Chuyển TCTD (dự kiến)
    expect(within(co3012FailRow).queryByText("Vượt trần TC")).toBeNull();
    expect(within(co3012FailRow).queryByText("Chuyển TCTD (dự kiến)")).toBeNull();

    // CO3012 C attempt -> gets Vượt trần TC
    expect(within(co3012PassRow).getByText("Vượt trần TC")).toBeInTheDocument();
    expect(within(co3012PassRow).queryByText("Chuyển TCTD (dự kiến)")).toBeNull();

    expect(container.querySelector("details")).toBeNull();
    expect(/\p{Extended_Pictographic}/u.test(container.textContent || "")).toBe(false);

    // Switch to Chương trình học and verify badge renders there too
    fireEvent.click(screen.getByRole("button", { name: /^Chương trình học$/i }));
    expect(screen.getByText("Chuyển TCTD (dự kiến)")).toBeInTheDocument();
    expect(screen.getByText("Vượt trần TC")).toBeInTheDocument();
    expect(container.querySelector("details")).toBeNull();
    expect(/\p{Extended_Pictographic}/u.test(container.textContent || "")).toBe(false);
  });
});
