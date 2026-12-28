// @vitest-environment jsdom
import React from "react";
import { describe, it, expect, vi, afterEach } from "vitest";
import { render, screen, fireEvent, cleanup, within } from "@testing-library/react";
import "@testing-library/jest-dom/vitest";
import { calculateExactGpa, predictHonors } from "@bksc/core";
import { App } from "../src/index.js";
import { TranscriptTab } from "../src/views/TranscriptTab.jsx";
import { ScenarioComparison } from "../src/components/ScenarioComparison.jsx";

const EMOJI_RE = /\p{Extended_Pictographic}/u;

afterEach(() => {
  cleanup();
  localStorage.clear();
  vi.restoreAllMocks();
});

const SAMPLE_COURSES = [
  { maHocKy: "20241", maMonHoc: "CS101", tenMonHoc: "Lập trình cơ bản", soTinChi: 4, diemSo: 9.0, diemChu: "A", diemDat: "1" },
  { maHocKy: "20242", maMonHoc: "CS102", tenMonHoc: "Cấu trúc dữ liệu", soTinChi: 4, diemSo: 8.2, diemChu: "B+", diemDat: "1" },
  { maHocKy: "BL", maMonHoc: "LA1003", tenMonHoc: "Anh văn 1", soTinChi: 2, diemSo: 12, diemChu: "MT", diemDat: "1" },
];

const SAMPLE_SUMMARY = calculateExactGpa(SAMPLE_COURSES, { sotctl: "10/128" });

const SAMPLE_PROFILE = {
  mssv: "2310001",
  fullName: "NGUYỄN VĂN A",
  classCode: "MT23KHM1",
  programName: "Khoa học Máy tính",
};

const SAMPLE_BUNDLE = {
  profile: SAMPLE_PROFILE,
  ctdtSummary: { sotctl: "10/128", tbtlhe10: "8.60/10", tbtlhe4: "3.75/4.0" },
  ctdtBlocks: [],
  outsideCtdt: [],
  transcriptCourses: SAMPLE_COURSES,
  transcriptSemesters: [],
  scholarshipSemesters: [],
  currentSemesterCode: "261",
  gpaSummary: SAMPLE_SUMMARY,
  predictions: predictHonors(SAMPLE_SUMMARY),
};

function stubBlobDownload() {
  const captured = [];
  const origCreateElement = document.createElement.bind(document);
  let lastAnchor = null;

  const createObjectURL = vi.fn((blob) => {
    captured.push({ blob, anchor: null });
    return "blob:mock-url";
  });
  const revokeObjectURL = vi.fn();

  vi.stubGlobal("URL", {
    ...URL,
    createObjectURL,
    revokeObjectURL,
  });

  vi.spyOn(document, "createElement").mockImplementation((tagName, options) => {
    const el = origCreateElement(tagName, options);
    if (String(tagName).toLowerCase() === "a") {
      lastAnchor = el;
      vi.spyOn(el, "click").mockImplementation(() => {
        if (captured.length > 0) {
          captured[captured.length - 1].anchor = el;
        }
      });
    }
    return el;
  });

  return {
    captured,
    createObjectURL,
    revokeObjectURL,
    getLastAnchor: () => lastAnchor,
  };
}

async function readBlobWithBom(blob) {
  const buf =
    typeof blob.arrayBuffer === "function"
      ? await blob.arrayBuffer()
      : await new Promise((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => resolve(reader.result);
          reader.onerror = () => reject(reader.error);
          reader.readAsArrayBuffer(blob);
        });
  const bytes = new Uint8Array(buf);
  const hasUtf8BomBytes = bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf;
  const text = new TextDecoder("utf-8", { ignoreBOM: true }).decode(bytes);
  return { hasUtf8BomBytes, text };
}

describe("Export CSV & Print/PDF UI Actions", () => {
  it("downloads UTF-8 BOM CSV named bk-transcript-2310001.csv and calls window.print() in TranscriptTab", async () => {
    const dl = stubBlobDownload();
    const printSpy = vi.spyOn(window, "print").mockImplementation(() => {});

    const { container } = render(
      <TranscriptTab
        profile={SAMPLE_PROFILE}
        summary={SAMPLE_SUMMARY}
        transcriptCourses={SAMPLE_COURSES}
        ctdtBlocks={[]}
        outsideCtdt={[]}
        defaultSemester="261"
      />
    );

    expect(EMOJI_RE.test(container.textContent || "")).toBe(false);

    const exportBtn = screen.getByRole("button", { name: /Xuất CSV/i });
    const printBtn = screen.getByRole("button", { name: /In \/ PDF/i });

    fireEvent.click(exportBtn);
    expect(dl.createObjectURL).toHaveBeenCalledTimes(1);
    expect(dl.revokeObjectURL).toHaveBeenCalledWith("blob:mock-url");
    expect(dl.getLastAnchor()?.download).toBe("bk-transcript-2310001.csv");

    const { hasUtf8BomBytes, text } = await readBlobWithBom(dl.captured[0].blob);
    expect(hasUtf8BomBytes).toBe(true);
    expect(text.startsWith("\uFEFF")).toBe(true);
    expect(text).toContain("NGUYỄN VĂN A");
    expect(text).toContain("CS101,Lập trình cơ bản");
    expect(text).toContain("Tín chỉ tích lũy,10/128");

    fireEvent.click(printBtn);
    expect(printSpy).toHaveBeenCalledTimes(1);
  });

  it("downloads UTF-8 BOM CSV named bk-roadmap-2310001.csv in ScenarioComparison", async () => {
    const dl = stubBlobDownload();

    const scenarios = [
      { id: "sc_1", name: "Phương án chuẩn", mode: "roadmap", semesters: [] },
      { id: "sc_2", name: "Phương án dự phòng", mode: "flat", semesters: [] },
    ];
    const evaluatedList = [
      {
        id: "sc_1",
        name: "Phương án chuẩn",
        evaluated: {
          finalSummary: { gpa4Exact: 3.5, gpa4Round2: 3.5, exceedsRetakeLimit: false },
          endSemesterCode: "20272",
          totalMainSemestersProjected: 8,
          semestersDelta: 0,
          totalTuition: 28000000,
          hasRuleViolations: false,
        },
      },
      {
        id: "sc_2",
        name: "Phương án dự phòng",
        evaluated: {
          finalSummary: { gpa4Exact: 3.2, gpa4Round2: 3.2, exceedsRetakeLimit: false },
          endSemesterCode: null,
          totalMainSemestersProjected: 0,
          semestersDelta: 0,
          totalTuition: 0,
          hasRuleViolations: false,
        },
      },
    ];

    const { container } = render(
      <ScenarioComparison
        profile={SAMPLE_PROFILE}
        studentId="2310001"
        scenarios={scenarios}
        activeId="sc_1"
        baselineId="sc_1"
        evaluatedList={evaluatedList}
      />
    );

    expect(EMOJI_RE.test(container.textContent || "")).toBe(false);

    const exportBtn = screen.getByRole("button", { name: /Xuất CSV/i });
    fireEvent.click(exportBtn);

    expect(dl.createObjectURL).toHaveBeenCalledTimes(1);
    expect(dl.getLastAnchor()?.download).toBe("bk-roadmap-2310001.csv");

    const { hasUtf8BomBytes, text } = await readBlobWithBom(dl.captured[0].blob);
    expect(hasUtf8BomBytes).toBe(true);
    expect(text.startsWith("\uFEFF")).toBe(true);
    expect(text).toContain("MSSV,2310001");
    expect(text).toContain("Phương án chuẩn,3.5000,3.50,Giỏi,HK2 2027–2028,28000000,0,Hợp lệ");
    expect(text).toContain("Phương án dự phòng,3.2000,3.20,Giỏi,Chưa chia HK,,,Hợp lệ");
  });

  it("wires profile and summary from App to TranscriptTab and SimulatorTab export actions", async () => {
    const dl = stubBlobDownload();
    const dataSource = {
      mode: "extension",
      loadInitialData: vi.fn().mockResolvedValue(SAMPLE_BUNDLE),
      refresh: vi.fn().mockResolvedValue(SAMPLE_BUNDLE),
      fetchEarlyGrades: vi.fn().mockResolvedValue([]),
      logout: vi.fn().mockResolvedValue(undefined),
    };

    const { container } = render(<App dataSource={dataSource} />);
    await screen.findByRole("tabpanel", { name: /Tổng quan/i });

    fireEvent.click(screen.getByRole("tab", { name: /^Bảng điểm$/i }));
    const transcriptPanel = screen.getByRole("tabpanel", { name: /Bảng điểm/i });
    fireEvent.click(within(transcriptPanel).getByRole("button", { name: /Xuất CSV/i }));
    expect(dl.getLastAnchor()?.download).toBe("bk-transcript-2310001.csv");

    fireEvent.click(screen.getByRole("tab", { name: /^Thử tính điểm$/i }));
    const simPanel = screen.getByRole("tabpanel", { name: /Thử tính điểm/i });
    fireEvent.click(within(simPanel).getByRole("button", { name: /Xuất CSV/i }));
    expect(dl.getLastAnchor()?.download).toBe("bk-roadmap-2310001.csv");

    expect(EMOJI_RE.test(container.textContent || "")).toBe(false);
  });
});
