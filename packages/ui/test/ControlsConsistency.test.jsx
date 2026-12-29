// @vitest-environment jsdom
import React from "react";
import { existsSync, readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, it, expect, vi, afterEach } from "vitest";
import { render, screen, fireEvent, cleanup, within } from "@testing-library/react";
import "@testing-library/jest-dom/vitest";
import { createDemoBundle, createDemoEarlyGrades } from "@bksc/core";
import { App } from "../src/index.js";

afterEach(() => {
  cleanup();
  localStorage.clear();
});

const EMOJI_RE = /\p{Extended_Pictographic}/u;

const NON_TOOLBAR_BUTTON_CLASSES = [
  "tab-btn",
  "seg-btn",
  "chip-btn",
  "scenario-pill",
  "ctdt-block-btn",
  "chart-hitbox",
];

function assertAllControlsConsistent(root) {
  expect(EMOJI_RE.test(root.textContent || "")).toBe(false);

  const selects = [...root.querySelectorAll("select")];
  for (const sel of selects) {
    expect(sel).toHaveClass("bk-select");
  }

  const buttons = [...root.querySelectorAll("button")];
  for (const btn of buttons) {
    const isSpecialWidget = NON_TOOLBAR_BUTTON_CLASSES.some((cls) =>
      btn.classList.contains(cls)
    );
    if (isSpecialWidget) continue;
    const hasControlClass =
      btn.classList.contains("btn") || btn.classList.contains("icon-btn");
    expect(hasControlClass).toBe(true);
  }
}

describe("UI Controls Consistency", () => {
  it("renders 'Xem thử với dữ liệu mẫu' with class btn (not btn-quiet) on both web and extension LoginView", async () => {
    for (const mode of ["web", "extension"]) {
      const dataSource = {
        mode,
        loadInitialData: vi.fn().mockResolvedValue(null),
        login: vi.fn(),
        openMyBkLogin: vi.fn(),
        refresh: vi.fn(),
        fetchEarlyGrades: vi.fn(),
      };

      const { container } = render(<App dataSource={dataSource} />);
      const demoBtn = await screen.findByRole("button", {
        name: /Xem thử với dữ liệu mẫu/i,
      });

      expect(demoBtn).toHaveClass("btn");
      expect(demoBtn).not.toHaveClass("btn-quiet");
      if (mode === "extension") {
        expect(container.querySelector('input[type="password"]')).toBeNull();
      }
      assertAllControlsConsistent(container);
      cleanup();
    }
  });

  it("enforces bk-select on all selects, btn/icon-btn on all action buttons, and zero emojis across all 3 tabs and subviews", async () => {
    const bundle = createDemoBundle();
    const dataSource = {
      mode: "extension",
      loadInitialData: vi.fn().mockResolvedValue(bundle),
      refresh: vi.fn().mockResolvedValue(bundle),
      fetchEarlyGrades: vi.fn().mockResolvedValue(createDemoEarlyGrades()),
      logout: vi.fn().mockResolvedValue(undefined),
    };

    const { container } = render(<App dataSource={dataSource} />);
    await screen.findByRole("tabpanel", { name: /Tổng quan/i });

    expect(screen.getAllByRole("tab")).toHaveLength(3);
    assertAllControlsConsistent(container);

    // Tab 2: Thử tính điểm -> Danh sách môn (flat)
    fireEvent.click(screen.getByRole("tab", { name: /^Thử tính điểm$/i }));
    const simPanel = screen.getByRole("tabpanel", { name: /Thử tính điểm/i });
    fireEvent.click(within(simPanel).getByRole("button", { name: /^Thêm môn$/i }));
    assertAllControlsConsistent(container);

    // Verify planned-course delete button uses compact icon-btn-sm
    const plannedDelBtn = within(simPanel).getByRole("button", { name: /^Xóa môn$/i });
    expect(plannedDelBtn).toHaveClass("icon-btn", "icon-btn-sm", "icon-btn-danger");

    // Tab 2 -> Lộ trình học kỳ (roadmap)
    fireEvent.click(within(simPanel).getByRole("button", { name: /^Lộ trình học kỳ$/i }));
    fireEvent.click(
      within(simPanel).getByRole("button", { name: /Tự chia lộ trình theo quy chế/i })
    );
    assertAllControlsConsistent(container);

    // Verify roadmap semester & course delete buttons use compact icon-btn-sm
    const semDeleteButtons = [
      ...simPanel.querySelectorAll(".sem-card-head .icon-btn-danger"),
      ...simPanel.querySelectorAll(".sem-course-controls .icon-btn-danger"),
    ];
    expect(semDeleteButtons.length).toBeGreaterThan(0);
    for (const delBtn of semDeleteButtons) {
      expect(delBtn).toHaveClass("icon-btn", "icon-btn-sm", "icon-btn-danger");
    }

    // Tab 2 -> Tối ưu cải thiện (optimizer)
    fireEvent.click(within(simPanel).getByRole("button", { name: /^Tối ưu cải thiện$/i }));
    fireEvent.click(within(simPanel).getByRole("button", { name: /Gợi ý tổ hợp tối ưu/i }));
    assertAllControlsConsistent(container);

    // Tab 3: Bảng điểm -> Theo học kỳ
    fireEvent.click(screen.getByRole("tab", { name: /^Bảng điểm$/i }));
    const transcriptPanel = screen.getByRole("tabpanel", { name: /Bảng điểm/i });
    expect(transcriptPanel.querySelector("details")).toBeNull();
    assertAllControlsConsistent(container);

    // Tab 3 -> Chương trình học
    fireEvent.click(
      within(transcriptPanel).getByRole("button", { name: /^Chương trình học$/i })
    );
    expect(transcriptPanel.querySelector("details")).toBeNull();
    assertAllControlsConsistent(container);

    // Tab 3 -> Ngoài khung
    fireEvent.click(within(transcriptPanel).getByRole("button", { name: /^Ngoài khung/i }));
    expect(transcriptPanel.querySelector("details")).toBeNull();
    assertAllControlsConsistent(container);
  });

  it("styles non-sr-only checkboxes cleanly in tokens.css while preserving MilestonesCard sr-only toggles", async () => {
    const tokensCssPath = import.meta.url.startsWith("file:")
      ? resolve(dirname(fileURLToPath(import.meta.url)), "../src/styles/tokens.css")
      : [
          resolve(process.cwd(), "packages/ui/src/styles/tokens.css"),
          resolve(process.cwd(), "src/styles/tokens.css"),
        ].find((p) => existsSync(p));
    if (!tokensCssPath) throw new Error("tokens.css not found");
    const tokensCss = readFileSync(tokensCssPath, "utf8");
    expect(tokensCss).toContain("--checkbox-border");
    expect(tokensCss).toContain('input[type="checkbox"]:not(.sr-only)');
    expect(tokensCss).toContain("appearance: none;");
    expect(tokensCss).toContain('input[type="checkbox"]:not(.sr-only):checked');
    expect(tokensCss).toContain('input[type="checkbox"]:not(.sr-only):focus-visible');
    expect(tokensCss).toContain('.roadmap-check:hover input[type="checkbox"]');
    expect(tokensCss).toContain('.sem-flag-check:hover input[type="checkbox"]');
    expect(tokensCss).toContain("prefers-reduced-motion: reduce");
    expect(tokensCss).toContain(".sr-only {");

    const bundle = createDemoBundle();
    const dataSource = {
      mode: "extension",
      loadInitialData: vi.fn().mockResolvedValue(bundle),
      refresh: vi.fn().mockResolvedValue(bundle),
      fetchEarlyGrades: vi.fn().mockResolvedValue(createDemoEarlyGrades()),
      logout: vi.fn().mockResolvedValue(undefined),
    };

    render(<App dataSource={dataSource} />);
    const overviewPanel = await screen.findByRole("tabpanel", { name: /Tổng quan/i });
    const srOnlyCheckboxes = [...overviewPanel.querySelectorAll('input[type="checkbox"].sr-only')];
    expect(srOnlyCheckboxes.length).toBeGreaterThan(0);
    for (const cb of srOnlyCheckboxes) {
      expect(cb.closest(".milestone-tile-toggle")?.querySelector(".milestone-toggle-box")).not.toBeNull();
    }
  });

  it("keeps Simulator retake checkboxes and RoadmapPanel checkboxes accessible and interactive", async () => {
    const bundle = createDemoBundle();
    const dataSource = {
      mode: "extension",
      loadInitialData: vi.fn().mockResolvedValue(bundle),
      refresh: vi.fn().mockResolvedValue(bundle),
      fetchEarlyGrades: vi.fn().mockResolvedValue(createDemoEarlyGrades()),
      logout: vi.fn().mockResolvedValue(undefined),
    };

    render(<App dataSource={dataSource} />);
    await screen.findByRole("tabpanel", { name: /Tổng quan/i });

    fireEvent.click(screen.getByRole("tab", { name: /^Thử tính điểm$/i }));
    const simPanel = screen.getByRole("tabpanel", { name: /Thử tính điểm/i });

    // Retake table checkboxes
    const retakeLabels = [...simPanel.querySelectorAll("label.retake-pick-label")];
    expect(retakeLabels.length).toBeGreaterThan(0);
    const firstRetakeLabel = retakeLabels[0];
    const firstCheckbox = within(firstRetakeLabel).getByRole("checkbox");
    const firstCourseCode = firstRetakeLabel.querySelector("strong")?.textContent?.trim();
    expect(firstCourseCode).toBeTruthy();

    expect(firstCheckbox).not.toBeChecked();
    fireEvent.click(firstCheckbox);
    expect(firstCheckbox).toBeChecked();

    const targetSelect = within(simPanel).getByRole("combobox", {
      name: new RegExp(`^Điểm mục tiêu ${firstCourseCode}$`),
    });
    expect(targetSelect).toHaveClass("bk-select");

    fireEvent.click(firstCheckbox);
    expect(firstCheckbox).not.toBeChecked();

    // RoadmapPanel checkboxes: Thêm HK hè + Dự thính / Thực tập / Tốt nghiệp
    fireEvent.click(within(simPanel).getByRole("button", { name: /^Lộ trình học kỳ$/i }));
    const summerCheckbox = within(simPanel).getByRole("checkbox", { name: /Thêm HK hè/i });
    expect(summerCheckbox).not.toBeChecked();
    fireEvent.click(summerCheckbox);
    expect(summerCheckbox).toBeChecked();

    fireEvent.click(
      within(simPanel).getByRole("button", { name: /Tự chia lộ trình theo quy chế/i })
    );

    const auditChecks = within(simPanel).getAllByRole("checkbox", { name: /^Dự thính$/i });
    const internChecks = within(simPanel).getAllByRole("checkbox", { name: /^Thực tập$/i });
    const gradChecks = within(simPanel).getAllByRole("checkbox", { name: /^Tốt nghiệp$/i });
    expect(auditChecks.length).toBeGreaterThan(0);
    expect(internChecks.length).toBeGreaterThan(0);
    expect(gradChecks.length).toBeGreaterThan(0);

    expect(auditChecks[0]).not.toBeChecked();
    fireEvent.click(auditChecks[0]);
    expect(auditChecks[0]).toBeChecked();
  });

  it("unifies horizontal scrollbar tokens, fallbacks, and .major-gpa-chips edge fades in tokens.css", () => {
    const tokensCssPath = import.meta.url.startsWith("file:")
      ? resolve(dirname(fileURLToPath(import.meta.url)), "../src/styles/tokens.css")
      : [
          resolve(process.cwd(), "packages/ui/src/styles/tokens.css"),
          resolve(process.cwd(), "src/styles/tokens.css"),
        ].find((p) => existsSync(p));
    if (!tokensCssPath) throw new Error("tokens.css not found");
    const tokensCss = readFileSync(tokensCssPath, "utf8");

    expect(tokensCss).toContain("--scrollbar-thumb-light: #64748b;");
    expect(tokensCss).toContain("--scrollbar-thumb-dark: #5e7391;");
    expect(tokensCss).toContain("--scrollbar-track: transparent;");

    for (const selector of [
      ".major-gpa-chips",
      ".chart-box",
      ".scenario-compare-wrap",
      ".ctdt-block-list",
      ".milestone-ref-table-wrap",
    ]) {
      const escaped = selector.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      const blockMatch = tokensCss.match(new RegExp(`^${escaped}\\s*\\{([^}]*)\\}`, "m"));
      expect(blockMatch, `Missing CSS rule block for ${selector}`).not.toBeNull();
      expect(blockMatch[1]).toContain("scrollbar-width: thin;");
      expect(blockMatch[1]).toContain("scrollbar-color: var(--scrollbar-thumb) var(--scrollbar-track);");
    }

    const chipsBlock = tokensCss.match(/^\.major-gpa-chips\s*\{([^}]*)\}/m);
    expect(chipsBlock?.[1]).toContain("padding-block: 4px 6px;");

    const supportsBlocks = [
      ...tokensCss.matchAll(
        /@supports not \(scrollbar-color:\s*auto\)\s*\{([\s\S]*?\n)\}/g
      ),
    ];
    expect(supportsBlocks).toHaveLength(1);
    const supportsIndex = supportsBlocks[0].index ?? -1;
    for (const selector of [
      ".major-gpa-chips",
      ".ctdt-block-list",
      ".chart-box",
      ".scenario-compare-wrap",
      ".milestone-ref-table-wrap",
    ]) {
      const escaped = selector.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      const ruleMatch = tokensCss.match(new RegExp(`^${escaped}\\s*\\{`, "m"));
      expect(ruleMatch?.index ?? -1).toBeGreaterThan(-1);
      expect(supportsIndex).toBeGreaterThan(ruleMatch.index);
    }

    const fallbackBody = supportsBlocks[0][1];
    expect(fallbackBody).toContain("scrollbar-width: auto;");
    for (const selector of [
      "html",
      ".table-wrapper",
      ".ctdt-detail-panel .table-wrapper",
      ".major-gpa-chips",
      ".ctdt-block-list",
      ".sim-course-list",
      ".chart-box",
      ".scenario-compare-wrap",
      ".milestone-ref-table-wrap",
    ]) {
      expect(fallbackBody).toContain(`${selector}::-webkit-scrollbar`);
      expect(fallbackBody).toContain(`${selector}::-webkit-scrollbar-thumb`);
      expect(fallbackBody).toContain(`${selector}::-webkit-scrollbar-track`);
    }

    expect(tokensCss).toContain("@property --fade-start");
    expect(tokensCss).toContain("@property --fade-end");
    expect(tokensCss).toContain("@supports (animation-timeline: scroll())");
    expect(tokensCss).toContain("animation-timeline: scroll(self inline);");
    expect(tokensCss).toContain("scroll-padding-inline: 1.75rem;");
  });
});
