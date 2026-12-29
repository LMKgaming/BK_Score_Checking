// @vitest-environment jsdom
import React from "react";
import { describe, it, expect, afterEach } from "vitest";
import { render, screen, fireEvent, cleanup, within } from "@testing-library/react";
import "@testing-library/jest-dom/vitest";
import { MilestonesCard } from "../src/components/MilestonesCard.jsx";

afterEach(() => {
  cleanup();
  localStorage.clear();
});

const BASE_COURSES = [
  { maMonHoc: "LA1003", tenMonHoc: "Anh văn 1", diemChu: "MT", diemDat: "1" },
  { maMonHoc: "LA1005", tenMonHoc: "Anh văn 2", diemSo: 7.5, diemDat: "1" },
  { maMonHoc: "PE1003", tenMonHoc: "Bóng rổ", diemSo: 7.0, diemDat: "1" },
];

describe("MilestonesCard", () => {
  it("renders unlock gates, auto-checked pills, zero emojis, and hides MOS Excel for regular CQ", () => {
    const { container } = render(
      <MilestonesCard
        profile={{ mssv: "2310001", programName: "Khoa học Máy tính" }}
        gpaSummary={{ earnedCredits: 90, requiredCredits: 128, gradedCredits: 80, gpa4Round2: 3.1 }}
        ctdtBlocks={[
          { name: "Kiến thức đại cương", completed: true },
          { name: "Chuyên ngành", completed: false },
        ]}
        transcriptCourses={BASE_COURSES}
      />
    );

    expect(/\p{Extended_Pictographic}/u.test(container.textContent || "")).toBe(false);
    expect(screen.getByText(/TTNT/i)).toBeInTheDocument();
    expect(screen.getByText(/ĐACN/i)).toBeInTheDocument();
    expect(screen.getByText(/KLTN/i)).toBeInTheDocument();
    expect(screen.getAllByText(/Đã mở/i)).toHaveLength(2);
    expect(screen.getByText(/Thiếu 16 TC/i)).toBeInTheDocument();

    expect(screen.getByText(/GPA ≥ 2\.00/i)).toBeInTheDocument();
    expect(screen.getByText(/Anh văn 2\/4/i)).toBeInTheDocument();
    expect(screen.getByText("GDTC")).toBeInTheDocument();
    expect(screen.getByText("GDQP")).toBeInTheDocument();
    expect(screen.getByText("Đại cương")).toBeInTheDocument();
    expect(screen.queryByRole("checkbox", { name: /MOS Excel/i })).toBeNull();
  });

  it("shows MOS Excel checkbox for CTTA K23+ and persists manual checkboxes per MSSV without leaking", () => {
    const { rerender } = render(
      <MilestonesCard
        key="2350001"
        profile={{ mssv: "2350001", programName: "Chất lượng cao" }}
        gpaSummary={{ earnedCredits: 60, requiredCredits: 128, gradedCredits: 60, gpa4Round2: 3.2 }}
        ctdtBlocks={[]}
        transcriptCourses={[]}
      />
    );

    const langCb = screen.getByRole("checkbox", { name: /Chứng chỉ ngoại ngữ quốc tế/i });
    const ctxhCb = screen.getByRole("checkbox", { name: /Đủ 15 ngày CTXH/i });
    const mosCb = screen.getByRole("checkbox", { name: /MOS Excel/i });

    expect(langCb).not.toBeChecked();
    fireEvent.click(langCb);
    fireEvent.click(ctxhCb);
    fireEvent.click(mosCb);

    const stored = JSON.parse(localStorage.getItem("bksc_milestones_manual_2350001"));
    expect(stored).toEqual({ langCert: true, socialWork: true, mosExcel: true });

    // Switching MSSV must not leak saved checkboxes
    rerender(
      <MilestonesCard
        key="2350099"
        profile={{ mssv: "2350099", programName: "Chất lượng cao" }}
        gpaSummary={{ earnedCredits: 60, requiredCredits: 128, gradedCredits: 60, gpa4Round2: 3.2 }}
        ctdtBlocks={[]}
        transcriptCourses={[]}
      />
    );
    expect(screen.getByRole("checkbox", { name: /Chứng chỉ ngoại ngữ quốc tế/i })).not.toBeChecked();
    expect(screen.getByRole("checkbox", { name: /Đủ 15 ngày CTXH/i })).not.toBeChecked();
    expect(screen.getByRole("checkbox", { name: /MOS Excel/i })).not.toBeChecked();

    // Switching back restores persisted checkboxes
    rerender(
      <MilestonesCard
        key="2350001"
        profile={{ mssv: "2350001", programName: "Chất lượng cao" }}
        gpaSummary={{ earnedCredits: 60, requiredCredits: 128, gradedCredits: 60, gpa4Round2: 3.2 }}
        ctdtBlocks={[]}
        transcriptCourses={[]}
      />
    );
    expect(screen.getByRole("checkbox", { name: /Chứng chỉ ngoại ngữ quốc tế/i })).toBeChecked();
    expect(screen.getByRole("checkbox", { name: /Đủ 15 ngày CTXH/i })).toBeChecked();
    expect(screen.getByRole("checkbox", { name: /MOS Excel/i })).toBeChecked();
  });

  it("renders PFIEV gates and collapsible 27/05/2026 certificate conversion & CTXH reference", () => {
    const { container } = render(
      <MilestonesCard
        profile={{ mssv: "2210002", programName: "PFIEV Việt-Pháp" }}
        gpaSummary={{ earnedCredits: 110, requiredCredits: 150, gradedCredits: 100, gpa4Round2: 2.8 }}
        ctdtBlocks={[]}
        transcriptCourses={[]}
      />
    );

    expect(screen.getByText(/TT kỹ thuật/i)).toBeInTheDocument();
    expect(screen.getByText(/TT kỹ sư/i)).toBeInTheDocument();
    expect(screen.queryByText("Đại cương")).toBeNull();

    const details = container.querySelector("details.bk-disclosure");
    expect(details).not.toBeNull();
    const summaryEl = details.querySelector("summary");
    fireEvent.click(summaryEl);

    expect(within(details).getByText("TOEFL iBT Home Edition", { exact: false })).toBeInTheDocument();
    expect(within(details).getByText("785")).toBeInTheDocument();
    expect(within(details).getByText("Grade C/B/A")).toBeInTheDocument();
    expect(within(details).getByText("Level B2")).toBeInTheDocument();
    expect(within(details).getByText(/HĐHV HK252/i)).toBeInTheDocument();
    expect(within(details).getByText("Năm 4 / ĐATN")).toBeInTheDocument();
    expect(within(details).getByText(/HK261: 10 ngày/i)).toBeInTheDocument();
    expect(within(details).getByText("15 ngày")).toBeInTheDocument();
    expect(/\p{Extended_Pictographic}/u.test(container.textContent || "")).toBe(false);
  });

  it("renders live CTXH Bento tile (no checkbox) and concise K23 CQ language standard", () => {
    const { container, rerender } = render(
      <MilestonesCard
        profile={{ mssv: "2310001", programName: "Khoa học Máy tính" }}
        gpaSummary={{ earnedCredits: 90, requiredCredits: 128, gradedCredits: 80, gpa4Round2: 3.1 }}
        ctdtBlocks={[]}
        transcriptCourses={BASE_COURSES}
        socialWork={{ totalDays: 12.5, activityCount: 8 }}
      />
    );

    expect(screen.getByText("12.5/15 ngày")).toBeInTheDocument();
    expect(screen.getByText(/Đủ ĐATN/i)).toBeInTheDocument();
    expect(screen.queryByRole("checkbox", { name: /CTXH/i })).toBeNull();
    expect(screen.getByText("TOEIC 600 L&R + 200 S&W")).toBeInTheDocument();
    expect(screen.queryByText(/K18/)).toBeNull();
    expect(screen.queryByText(/K19/)).toBeNull();
    expect(/\p{Extended_Pictographic}/u.test(container.textContent || "")).toBe(false);

    rerender(
      <MilestonesCard
        profile={{ mssv: "2310001", programName: "Khoa học Máy tính" }}
        gpaSummary={{ earnedCredits: 90, requiredCredits: 128, gradedCredits: 80, gpa4Round2: 3.1 }}
        ctdtBlocks={[]}
        transcriptCourses={BASE_COURSES}
        socialWork={{ totalDays: 15, activityCount: 10 }}
      />
    );
    expect(screen.getByText("Đủ tốt nghiệp")).toBeInTheDocument();

    rerender(
      <MilestonesCard
        profile={{ mssv: "2310001", programName: "Khoa học Máy tính" }}
        gpaSummary={{ earnedCredits: 90, requiredCredits: 128, gradedCredits: 80, gpa4Round2: 3.1 }}
        ctdtBlocks={[]}
        transcriptCourses={BASE_COURSES}
        socialWork={{ totalDays: 8, activityCount: 5 }}
      />
    );
    expect(screen.getByText("Thiếu 2 ngày ĐATN")).toBeInTheDocument();
  });

  it("renders 'Chưa đủ dữ liệu' instead of 'Thiếu 0 TC' when requiredCredits is 0", () => {
    render(
      <MilestonesCard
        profile={{ mssv: "2310001" }}
        gpaSummary={{ earnedCredits: 0, requiredCredits: 0, gradedCredits: 0, gpa4Round2: 0 }}
        ctdtBlocks={[]}
        transcriptCourses={[]}
      />
    );
    expect(screen.getAllByText("Chưa đủ dữ liệu")).toHaveLength(3);
    expect(screen.queryByText(/Thiếu 0 TC/i)).toBeNull();
  });
});
