// @vitest-environment jsdom
import React from "react";
import { describe, it, expect, vi, afterEach } from "vitest";
import { render, screen, fireEvent, cleanup, within } from "@testing-library/react";
import "@testing-library/jest-dom/vitest";
import { calculateExactGpa, createDemoBundle, createDemoEarlyGrades } from "@bksc/core";
import { App } from "../src/index.js";

afterEach(() => {
  cleanup();
  localStorage.clear();
});

describe("Demo mode", () => {
  it("builds a mathematically consistent synthetic HCMUT demo bundle", () => {
    const bundle = createDemoBundle();
    expect(bundle.isDemo).toBe(true);
    expect(bundle.profile.mssv).toBe("2310999");
    expect(bundle.profile.fullName).toBe("NGUYỄN MINH KHÔI (MẪU)");
    expect(bundle.currentSemesterCode).toBe("261");

    const recomputed = calculateExactGpa(bundle.transcriptCourses, bundle.ctdtSummary, {
      ctdtBlocks: bundle.ctdtBlocks,
    });
    expect(bundle.gpaSummary.gpa4Exact).toBe(recomputed.gpa4Exact);
    expect(bundle.gpaSummary.earnedCredits).toBe(recomputed.earnedCredits);
    expect(bundle.gpaSummary.earnedCredits).toBe(94);
    expect(bundle.gpaSummary.requiredCredits).toBe(128);
    expect(bundle.ctdtSummary.sotctl).toBe(
      `${bundle.gpaSummary.earnedCredits}/${bundle.gpaSummary.requiredCredits}`
    );
    expect(bundle.gpaSummary.improvementCredits).toBeGreaterThan(0);
    expect(bundle.gpaSummary.retakeCredits).toBeGreaterThan(0);
    expect(bundle.scholarshipSemesters).toHaveLength(5);
    expect(bundle.ctdtBlocks).toHaveLength(4);
    expect(bundle.ctdtBlocks.filter((b) => b.completed)).toHaveLength(2);
    expect(bundle.ctdtBlocks.filter((b) => !b.completed)).toHaveLength(2);
    expect(bundle.outsideCtdt).toHaveLength(1);

    const early = createDemoEarlyGrades();
    expect(early).toHaveLength(2);
    expect(early.filter((c) => c.totalGrade !== null)).toHaveLength(1);
    expect(early.filter((c) => c.totalGrade === null)).toHaveLength(1);
  });

  it("renders demo button on web login screen", async () => {
    const dataSource = {
      mode: "web",
      loadInitialData: vi.fn().mockResolvedValue(null),
      login: vi.fn(),
      refresh: vi.fn(),
      fetchEarlyGrades: vi.fn(),
    };

    render(<App dataSource={dataSource} />);
    expect(await screen.findByRole("button", { name: /Xem thử với dữ liệu mẫu/i })).toBeInTheDocument();
    expect(dataSource.login).not.toHaveBeenCalled();
  });

  it("renders demo button on extension login screen with no password inputs and runs fully offline", async () => {
    const dataSource = {
      mode: "extension",
      loadInitialData: vi.fn().mockResolvedValue(null),
      openMyBkLogin: vi.fn(),
      refresh: vi.fn(),
      fetchEarlyGrades: vi.fn(),
      logout: vi.fn(),
    };

    const { container } = render(<App dataSource={dataSource} />);
    const demoBtn = await screen.findByRole("button", { name: /Xem thử với dữ liệu mẫu/i });
    expect(document.querySelector('input[type="password"]')).toBeNull();

    fireEvent.click(demoBtn);

    expect(await screen.findByText("NGUYỄN MINH KHÔI (MẪU)")).toBeInTheDocument();
    expect(screen.getByText(/Đang xem chế độ dữ liệu mẫu/i)).toBeInTheDocument();
    expect(screen.getAllByRole("tab").map((t) => t.textContent)).toEqual([
      "Tổng quan",
      "Thử tính điểm",
      "Bảng điểm",
    ]);

    expect(dataSource.refresh).not.toHaveBeenCalled();
    expect(dataSource.fetchEarlyGrades).not.toHaveBeenCalled();

    // Check zero emojis on Overview tab
    expect(/\p{Extended_Pictographic}/u.test(container.textContent || "")).toBe(false);

    // Refresh stays local in demo mode
    fireEvent.click(screen.getByRole("button", { name: /Làm mới dữ liệu/i }));
    expect(dataSource.refresh).not.toHaveBeenCalled();
    expect(screen.getByText("NGUYỄN MINH KHÔI (MẪU)")).toBeInTheDocument();

    // Switch to Simulator tab and check zero emojis
    fireEvent.click(screen.getByRole("tab", { name: /^Thử tính điểm$/i }));
    expect(/\p{Extended_Pictographic}/u.test(container.textContent || "")).toBe(false);

    // Switch to Transcript tab and load early grades locally
    fireEvent.click(screen.getByRole("tab", { name: /^Bảng điểm$/i }));
    const tPanel = screen.getByRole("tabpanel", { name: /Bảng điểm/i });
    fireEvent.click(within(tPanel).getByRole("button", { name: /Tải điểm mới/i }));

    expect(await within(tPanel).findByText(/Học máy/)).toBeInTheDocument();
    expect(within(tPanel).getByText(/Nguyên lý ngôn ngữ lập trình/)).toBeInTheDocument();
    expect(dataSource.fetchEarlyGrades).not.toHaveBeenCalled();
    expect(/\p{Extended_Pictographic}/u.test(container.textContent || "")).toBe(false);

    // Exit demo mode without invoking dataSource.logout
    fireEvent.click(screen.getByRole("button", { name: /Thoát chế độ mẫu/i }));
    expect(await screen.findByRole("button", { name: /Xem thử với dữ liệu mẫu/i })).toBeInTheDocument();
    expect(dataSource.logout).not.toHaveBeenCalled();
  });

  it("exits demo mode cleanly even when dataSource.logout is absent", async () => {
    const dataSource = {
      mode: "web",
      loadInitialData: vi.fn().mockResolvedValue(null),
      login: vi.fn(),
      refresh: vi.fn(),
      fetchEarlyGrades: vi.fn(),
    };

    render(<App dataSource={dataSource} />);
    fireEvent.click(await screen.findByRole("button", { name: /Xem thử với dữ liệu mẫu/i }));
    expect(await screen.findByText(/Đang xem chế độ dữ liệu mẫu/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /Thoát chế độ mẫu/i }));
    expect(await screen.findByLabelText(/BKNetID/i)).toBeInTheDocument();
  });
});
