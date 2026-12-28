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
});

const BASE_COURSES = [
  { maHocKy: "20261", maMonHoc: "CS101", tenMonHoc: "Lập trình cơ bản", soTinChi: 4, diemSo: 8.5, diemChu: "A", diemDat: "1" },
  { maHocKy: "20261", maMonHoc: "CS102", tenMonHoc: "Cấu trúc dữ liệu", soTinChi: 4, diemSo: 7.5, diemChu: "B", diemDat: "1" },
];

function makeBundle(courses = BASE_COURSES) {
  const gpaSummary = calculateExactGpa(courses, { sotctl: "8/128" });
  return {
    profile: {
      mssv: "2310001",
      fullName: "NGUYEN VAN A",
      classCode: "MT23DEMO",
      programName: "Khoa học Máy tính",
    },
    ctdtSummary: { sotctl: "8/128" },
    ctdtBlocks: [],
    outsideCtdt: [],
    transcriptCourses: courses,
    transcriptSemesters: [],
    scholarshipSemesters: [],
    currentSemesterCode: "261",
    gpaSummary,
    predictions: predictHonors(gpaSummary),
  };
}

describe("GradeDiff badge & UI notifications", () => {
  it("saves silent baseline on first load with NO banner and NO setBadgeCount", async () => {
    const bundle = makeBundle();
    const saveGradeSnapshot = vi.fn().mockResolvedValue(undefined);
    const setBadgeCount = vi.fn().mockResolvedValue(undefined);
    const dataSource = {
      mode: "extension",
      loadInitialData: vi.fn().mockResolvedValue(bundle),
      refresh: vi.fn().mockResolvedValue(bundle),
      fetchEarlyGrades: vi.fn().mockResolvedValue([]),
      getGradeSnapshot: vi.fn().mockResolvedValue(null),
      saveGradeSnapshot,
      setBadgeCount,
      clearBadge: vi.fn().mockResolvedValue(undefined),
      logout: vi.fn().mockResolvedValue(undefined),
    };

    render(<App dataSource={dataSource} />);
    await screen.findByRole("tabpanel", { name: /Tổng quan/i });

    await waitFor(() => {
      expect(saveGradeSnapshot).toHaveBeenCalledWith(
        "2310001",
        expect.objectContaining({
          "20261_CS101": { diemSo: 8.5, diemChu: "A", compSig: "" },
          "20261_CS102": { diemSo: 7.5, diemChu: "B", compSig: "" },
        })
      );
    });
    expect(setBadgeCount).not.toHaveBeenCalled();
    expect(screen.queryByText(/vừa cập nhật điểm mới/i)).toBeNull();
  });

  it("shows banner, calls setBadgeCount, highlights Bảng điểm rows, and clears on Đã xem", async () => {
    const prevSnapshot = {
      "20261_CS101": { diemSo: 8.5, diemChu: "A", compSig: "" },
      "20261_CS102": { diemSo: 7.5, diemChu: "B", compSig: "" },
    };

    const updatedCourses = [
      { maHocKy: "20261", maMonHoc: "CS101", tenMonHoc: "Lập trình cơ bản", soTinChi: 4, diemSo: 8.5, diemChu: "A", diemDat: "1" },
      { maHocKy: "20261", maMonHoc: "CS102", tenMonHoc: "Cấu trúc dữ liệu", soTinChi: 4, diemSo: 8.2, diemChu: "B+", diemDat: "1" },
      { maHocKy: "20261", maMonHoc: "CS103", tenMonHoc: "Mạng máy tính", soTinChi: 3, diemSo: 9.0, diemChu: "A", diemDat: "1" },
    ];

    const setBadgeCount = vi.fn().mockResolvedValue(undefined);
    const clearBadge = vi.fn().mockResolvedValue(undefined);
    const saveGradeSnapshot = vi.fn().mockResolvedValue(undefined);

    const dataSource = {
      mode: "extension",
      loadInitialData: vi.fn().mockResolvedValue(makeBundle(updatedCourses)),
      refresh: vi.fn().mockResolvedValue(makeBundle(updatedCourses)),
      fetchEarlyGrades: vi.fn().mockResolvedValue([]),
      getGradeSnapshot: vi.fn().mockResolvedValue(prevSnapshot),
      saveGradeSnapshot,
      setBadgeCount,
      clearBadge,
      logout: vi.fn().mockResolvedValue(undefined),
    };

    render(<App dataSource={dataSource} />);

    expect(await screen.findByText("Có 2 môn vừa cập nhật điểm mới")).toBeInTheDocument();
    expect(setBadgeCount).toHaveBeenCalledWith(2);

    // Check Transcript tab highlights both updated courses
    fireEvent.click(screen.getByRole("tab", { name: /^Bảng điểm$/i }));
    const transcriptPanel = screen.getByRole("tabpanel", { name: /Bảng điểm/i });
    const badges = within(transcriptPanel).getAllByText("Vừa cập nhật");
    expect(badges).toHaveLength(2);
    expect(transcriptPanel.querySelectorAll(".row-updated")).toHaveLength(2);

    // Acknowledge updates
    fireEvent.click(screen.getByRole("button", { name: "Đã xem" }));
    expect(clearBadge).toHaveBeenCalledTimes(1);
    expect(screen.queryByText(/vừa cập nhật điểm mới/i)).toBeNull();
    expect(within(transcriptPanel).queryAllByText("Vừa cập nhật")).toHaveLength(0);
  });

  it("skips snapshot read/write and badge updates in demo mode", async () => {
    const getGradeSnapshot = vi.fn().mockResolvedValue(null);
    const saveGradeSnapshot = vi.fn().mockResolvedValue(undefined);
    const setBadgeCount = vi.fn().mockResolvedValue(undefined);

    const dataSource = {
      mode: "extension",
      loadInitialData: vi.fn().mockResolvedValue(null),
      openMyBkLogin: vi.fn(),
      refresh: vi.fn(),
      fetchEarlyGrades: vi.fn(),
      getGradeSnapshot,
      saveGradeSnapshot,
      setBadgeCount,
      clearBadge: vi.fn(),
      logout: vi.fn(),
    };

    render(<App dataSource={dataSource} />);
    fireEvent.click(await screen.findByRole("button", { name: /Xem thử với dữ liệu mẫu/i }));
    await screen.findByText(/Đang xem chế độ dữ liệu mẫu/i);

    fireEvent.click(screen.getByRole("button", { name: /Làm mới dữ liệu/i }));
    fireEvent.click(screen.getByRole("tab", { name: /^Bảng điểm$/i }));
    const tPanel = screen.getByRole("tabpanel", { name: /Bảng điểm/i });
    fireEvent.click(within(tPanel).getByRole("button", { name: /Tải điểm mới/i }));
    await within(tPanel).findByText(/Học máy/);

    expect(getGradeSnapshot).not.toHaveBeenCalled();
    expect(saveGradeSnapshot).not.toHaveBeenCalled();
    expect(setBadgeCount).not.toHaveBeenCalled();
  });
});
