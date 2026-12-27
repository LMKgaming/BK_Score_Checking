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
});
