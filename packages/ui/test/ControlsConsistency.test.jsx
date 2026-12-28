// @vitest-environment jsdom
import React from "react";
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
});
