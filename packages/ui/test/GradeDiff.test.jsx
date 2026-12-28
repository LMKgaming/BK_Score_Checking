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

  it("calls loadInitialData only once when entering and exiting demo mode, and skips clearBadge on demo exit", async () => {
    const loadInitialData = vi.fn().mockResolvedValue(null);
    const clearBadge = vi.fn().mockResolvedValue(undefined);
    const dataSource = {
      mode: "extension",
      loadInitialData,
      openMyBkLogin: vi.fn(),
      refresh: vi.fn(),
      fetchEarlyGrades: vi.fn(),
      getGradeSnapshot: vi.fn(),
      saveGradeSnapshot: vi.fn(),
      setBadgeCount: vi.fn(),
      clearBadge,
      logout: vi.fn(),
    };

    render(<App dataSource={dataSource} />);
    fireEvent.click(await screen.findByRole("button", { name: /Xem thử với dữ liệu mẫu/i }));
    await screen.findByText(/Đang xem chế độ dữ liệu mẫu/i);

    fireEvent.click(screen.getByRole("button", { name: /Thoát chế độ mẫu/i }));
    await screen.findByRole("button", { name: /Xem thử với dữ liệu mẫu/i });

    expect(loadInitialData).toHaveBeenCalledTimes(1);
    expect(clearBadge).not.toHaveBeenCalled();
  });

  it("checks and saves snapshot when logging in after exiting demo mode, and clears banner/badge on logout", async () => {
    const prevSnapshot = {
      "20261_CS101": { diemSo: 8.5, diemChu: "A", compSig: "" },
    };
    const bundle = makeBundle(BASE_COURSES);
    const saveGradeSnapshot = vi.fn().mockResolvedValue(undefined);
    const setBadgeCount = vi.fn().mockResolvedValue(undefined);
    const clearBadge = vi.fn().mockResolvedValue(undefined);

    const dataSource = {
      mode: "web",
      loadInitialData: vi.fn().mockResolvedValue(null),
      login: vi.fn().mockResolvedValue(bundle),
      refresh: vi.fn().mockResolvedValue(bundle),
      fetchEarlyGrades: vi.fn().mockResolvedValue([]),
      getGradeSnapshot: vi.fn().mockResolvedValue(prevSnapshot),
      saveGradeSnapshot,
      setBadgeCount,
      clearBadge,
      logout: vi.fn().mockResolvedValue(undefined),
    };

    render(<App dataSource={dataSource} />);
    fireEvent.click(await screen.findByRole("button", { name: /Xem thử với dữ liệu mẫu/i }));
    await screen.findByText(/Đang xem chế độ dữ liệu mẫu/i);
    fireEvent.click(screen.getByRole("button", { name: /Thoát chế độ mẫu/i }));

    fireEvent.change(await screen.findByLabelText(/BKNetID/i), { target: { value: "student" } });
    fireEvent.change(screen.getByLabelText(/^Mật khẩu$/i), { target: { value: "pw" } });
    fireEvent.click(screen.getByRole("button", { name: /Đăng nhập MyBK/i }));

    expect(await screen.findByText("Có 1 môn vừa cập nhật điểm mới")).toBeInTheDocument();
    expect(saveGradeSnapshot).toHaveBeenCalledWith(
      "2310001",
      expect.objectContaining({
        "20261_CS101": { diemSo: 8.5, diemChu: "A", compSig: "" },
        "20261_CS102": { diemSo: 7.5, diemChu: "B", compSig: "" },
      })
    );
    expect(setBadgeCount).toHaveBeenCalledWith(1);

    fireEvent.click(screen.getByRole("button", { name: /Đăng xuất/i }));
    await screen.findByLabelText(/BKNetID/i);
    expect(clearBadge).toHaveBeenCalledTimes(1);
    expect(screen.queryByText(/vừa cập nhật điểm mới/i)).toBeNull();
  });

  it("merges updatedCourseKeys across refresh and fetchEarlyGrades and passes merged count to setBadgeCount", async () => {
    let savedSnapshot = {
      "20261_CS101": { diemSo: 8.5, diemChu: "A", compSig: "" },
      "20261_CS102": { diemSo: 7.5, diemChu: "B", compSig: "" },
    };

    const refreshedCourses = [
      ...BASE_COURSES,
      { maHocKy: "20261", maMonHoc: "CS103", tenMonHoc: "Mạng máy tính", soTinChi: 3, diemSo: 9.0, diemChu: "A", diemDat: "1" },
    ];

    const setBadgeCount = vi.fn().mockResolvedValue(undefined);
    const saveGradeSnapshot = vi.fn().mockImplementation(async (_mssv, snap) => {
      savedSnapshot = snap;
    });

    const dataSource = {
      mode: "extension",
      loadInitialData: vi.fn().mockResolvedValue(makeBundle(BASE_COURSES)),
      refresh: vi.fn().mockResolvedValue(makeBundle(refreshedCourses)),
      fetchEarlyGrades: vi.fn().mockResolvedValue([
        {
          maHocKy: "20261",
          maMonHoc: "CS301",
          tenMonHoc: "Học máy",
          soTinChi: 3,
          totalGrade: 9.0,
          diemChu: "A",
          components: [{ code: "thi", grade: "9.0" }],
        },
      ]),
      getGradeSnapshot: vi.fn().mockImplementation(async () => savedSnapshot),
      saveGradeSnapshot,
      setBadgeCount,
      clearBadge: vi.fn().mockResolvedValue(undefined),
      logout: vi.fn().mockResolvedValue(undefined),
    };

    render(<App dataSource={dataSource} />);
    await screen.findByRole("tabpanel", { name: /Tổng quan/i });
    expect(setBadgeCount).not.toHaveBeenCalled();

    // Refresh adds CS103 -> 1 updated
    fireEvent.click(screen.getByRole("button", { name: /Làm mới dữ liệu/i }));
    expect(await screen.findByText("Có 1 môn vừa cập nhật điểm mới")).toBeInTheDocument();
    expect(setBadgeCount).toHaveBeenLastCalledWith(1);

    // Fetch early adds CS301 -> merged count 2
    fireEvent.click(screen.getByRole("tab", { name: /^Bảng điểm$/i }));
    const tPanel = screen.getByRole("tabpanel", { name: /Bảng điểm/i });
    fireEvent.click(within(tPanel).getByRole("button", { name: /Tải điểm mới/i }));

    expect(await screen.findByText("Có 2 môn vừa cập nhật điểm mới")).toBeInTheDocument();
    expect(setBadgeCount).toHaveBeenLastCalledWith(2);
  });

  it("preserves previously saved early-only entries and compSig when reopening without fetching early grades", async () => {
    const prevSnapshotWithEarly = {
      "20261_CS101": { diemSo: 8.5, diemChu: "A", compSig: "gk:8.0|thi:9.0" },
      "20261_CS102": { diemSo: 7.5, diemChu: "B", compSig: "" },
      "20261_CS301": { diemSo: null, diemChu: "", compSig: "gk:8.0" },
    };

    const saveGradeSnapshot = vi.fn().mockResolvedValue(undefined);
    const setBadgeCount = vi.fn().mockResolvedValue(undefined);
    const dataSource = {
      mode: "extension",
      loadInitialData: vi.fn().mockResolvedValue(makeBundle(BASE_COURSES)),
      refresh: vi.fn().mockResolvedValue(makeBundle(BASE_COURSES)),
      fetchEarlyGrades: vi.fn().mockResolvedValue([]),
      getGradeSnapshot: vi.fn().mockResolvedValue(prevSnapshotWithEarly),
      saveGradeSnapshot,
      setBadgeCount,
      clearBadge: vi.fn().mockResolvedValue(undefined),
      logout: vi.fn().mockResolvedValue(undefined),
    };

    render(<App dataSource={dataSource} />);
    await screen.findByRole("tabpanel", { name: /Tổng quan/i });

    await waitFor(() => {
      expect(saveGradeSnapshot).toHaveBeenCalledWith("2310001", prevSnapshotWithEarly);
    });
    expect(setBadgeCount).not.toHaveBeenCalled();
    expect(screen.queryByText(/vừa cập nhật điểm mới/i)).toBeNull();
  });
});
