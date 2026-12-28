import React, { useMemo } from "react";
import {
  buildScenarioComparisonCsv,
  compareScenarios,
  formatSemesterLabel,
  parseStudentProgramInfo,
} from "@bksc/core";
import { IconCopy, IconDownload, IconEdit, IconPlus, IconTrash } from "./Icons.jsx";
import { downloadCsvFile } from "./downloadCsv.js";

export const MAX_SCENARIOS = 4;

const vndFormatter = new Intl.NumberFormat("vi-VN");

export function formatVnd(amount) {
  const num = Number(amount);
  if (!Number.isFinite(num)) return "0 đ";
  return `${vndFormatter.format(Math.round(num))} đ`;
}

export function getScenariosStorageKey(studentId) {
  return `bksc_simulator_scenarios_v3_${studentId || "anon"}`;
}

export function getLegacyStorageKey(studentId) {
  return `bksc_simulator_scenario_v2_${studentId || "anon"}`;
}

export function createDefaultTuitionConfig(profile = {}) {
  const info = parseStudentProgramInfo(profile);
  return {
    programType: info.programType,
    admissionYear: info.admissionYear,
    tuitionVariant: "default",
    auditCampus: "cs2",
  };
}

export function createEmptyScenario(id, name, profile = {}) {
  return {
    id,
    name,
    mode: "flat",
    plannedCourses: [],
    retakeOverrides: [],
    semesters: [],
    tuitionConfig: createDefaultTuitionConfig(profile),
  };
}

function normalizeScenario(raw, idx, profile) {
  const fallback = createEmptyScenario(
    `sc_${idx + 1}`,
    `Kịch bản ${idx + 1}`,
    profile
  );
  if (!raw || typeof raw !== "object") return fallback;
  const id = String(raw.id || fallback.id);
  const name = String(raw.name ?? fallback.name);
  const mode = raw.mode === "roadmap" ? "roadmap" : "flat";
  const plannedCourses = Array.isArray(raw.plannedCourses) ? raw.plannedCourses : [];
  const retakeOverrides = Array.isArray(raw.retakeOverrides) ? raw.retakeOverrides : [];
  const semesters = Array.isArray(raw.semesters) ? raw.semesters : [];
  const defaultCfg = createDefaultTuitionConfig(profile);
  const tuitionConfig =
    raw.tuitionConfig && typeof raw.tuitionConfig === "object"
      ? { ...defaultCfg, ...raw.tuitionConfig }
      : defaultCfg;
  return { id, name, mode, plannedCourses, retakeOverrides, semesters, tuitionConfig };
}

export function loadScenariosState(studentId, profile = {}) {
  const v3Key = getScenariosStorageKey(studentId);
  try {
    const rawV3 = localStorage.getItem(v3Key);
    if (rawV3) {
      const parsed = JSON.parse(rawV3);
      if (Array.isArray(parsed?.scenarios) && parsed.scenarios.length > 0) {
        const scenarios = parsed.scenarios
          .slice(0, MAX_SCENARIOS)
          .map((s, idx) => normalizeScenario(s, idx, profile));
        const activeId = scenarios.some((s) => s.id === parsed.activeId)
          ? parsed.activeId
          : scenarios[0].id;
        const baselineId = scenarios.some((s) => s.id === parsed.baselineId)
          ? parsed.baselineId
          : scenarios[0].id;
        return { activeId, baselineId, scenarios };
      }
    }
  } catch {}

  const first = createEmptyScenario("sc_1", "Kịch bản 1", profile);
  try {
    const rawV2 = localStorage.getItem(getLegacyStorageKey(studentId));
    if (rawV2) {
      const legacy = JSON.parse(rawV2);
      first.plannedCourses = Array.isArray(legacy?.plannedCourses)
        ? legacy.plannedCourses
        : [];
      first.retakeOverrides = Array.isArray(legacy?.retakeOverrides)
        ? legacy.retakeOverrides
        : [];
    }
  } catch {}

  return {
    activeId: first.id,
    baselineId: first.id,
    scenarios: [first],
  };
}

export function saveScenariosState(studentId, state) {
  localStorage.setItem(getScenariosStorageKey(studentId), JSON.stringify(state));
}

function formatGraduationDelta(delta) {
  if (!delta) return "Đúng hạn";
  if (delta < 0) return `Sớm ${Math.abs(delta)} HK`;
  return `Trễ ${delta} HK`;
}

function renderStatusPill(row) {
  if (row.exceedsRetakeLimit) {
    return <span className="pill pill-danger">Vượt 5% học lại</span>;
  }
  if (row.hasRuleViolations) {
    return <span className="pill pill-warn">Lưu ý quy chế</span>;
  }
  return <span className="pill pill-success">Hợp lệ</span>;
}

export function ScenarioComparison({
  profile,
  studentId,
  scenarios = [],
  activeId,
  baselineId,
  evaluatedList = [],
  onSelectScenario,
  onCreateScenario,
  onDuplicateScenario,
  onRenameScenario,
  onDeleteScenario,
  onChangeBaseline,
  extraActions = null,
}) {
  const activeScenario =
    scenarios.find((s) => s.id === activeId) || scenarios[0] || null;

  const comparisonRows = useMemo(
    () => compareScenarios(evaluatedList, baselineId),
    [evaluatedList, baselineId]
  );

  const baselineRow = comparisonRows.find((r) => r.isBaseline) || comparisonRows[0] || null;
  const baselineHasRoadmap = Boolean(baselineRow?.endSemesterCode);
  const canAdd = scenarios.length < MAX_SCENARIOS;
  const canDelete = scenarios.length > 1;

  return (
    <section className="panel stack scenario-panel" aria-label="Quản lý kịch bản">
      <div className="row-between scenario-header">
        <div className="row" style={{ gap: "0.45rem" }}>
          <h2 className="scenario-title">Kịch bản</h2>
          <span className="count-pill mono">
            {scenarios.length}/{MAX_SCENARIOS}
          </span>
        </div>

        <div className="row scenario-header-actions">
          <button
            type="button"
            className="btn btn-sm"
            aria-label="+ Tạo kịch bản"
            disabled={!canAdd}
            onClick={onCreateScenario}
          >
            <IconPlus size={14} />
            Tạo kịch bản
          </button>
          <button
            type="button"
            className="btn btn-sm"
            disabled={!canAdd || !activeScenario}
            onClick={onDuplicateScenario}
          >
            <IconCopy size={14} />
            Nhân bản
          </button>
          <button
            type="button"
            className="btn btn-sm btn-quiet btn-danger-text"
            disabled={!canDelete || !activeScenario}
            onClick={onDeleteScenario}
          >
            <IconTrash size={14} />
            Xóa kịch bản
          </button>
          <button
            type="button"
            className="btn btn-sm btn-quiet"
            onClick={() => {
              const id =
                studentId && studentId !== "anon"
                  ? studentId
                  : profile?.mssv || studentId || "student";
              downloadCsvFile(
                `bk-roadmap-${id}.csv`,
                buildScenarioComparisonCsv({ profile, comparisons: comparisonRows })
              );
            }}
          >
            <IconDownload size={14} />
            Xuất CSV
          </button>
          {extraActions}
        </div>
      </div>

      <div className="scenario-switcher-row">
        <div className="scenario-pills" role="group" aria-label="Danh sách kịch bản">
          {scenarios.map((s) => {
            const isActive = s.id === activeId;
            return (
              <button
                key={s.id}
                type="button"
                className={`scenario-pill ${isActive ? "is-active" : ""}`}
                aria-pressed={isActive}
                onClick={() => onSelectScenario?.(s.id)}
              >
                {s.name || "Kịch bản"}
              </button>
            );
          })}
        </div>

        {activeScenario && (
          <label className="scenario-rename">
            <IconEdit size={13} className="muted" />
            <input
              type="text"
              className="input input-sm"
              aria-label="Tên kịch bản đang chọn"
              value={activeScenario.name}
              placeholder="Đặt tên kịch bản"
              onChange={(e) => onRenameScenario?.(activeScenario.id, e.target.value)}
            />
          </label>
        )}
      </div>

      <div
        className="scenario-compare-wrap"
        role="region"
        aria-label="So sánh kịch bản"
      >
        <div className="row-between scenario-compare-head">
          <span className="muted" style={{ fontSize: "0.78rem", fontWeight: 600 }}>
            So sánh song song
          </span>
          <label className="row scenario-baseline-label" style={{ gap: "0.35rem", flexWrap: "nowrap" }}>
            <span className="muted">Gốc</span>
            <select
              className="bk-select bk-select-sm"
              aria-label="Kịch bản gốc"
              value={baselineId}
              onChange={(e) => onChangeBaseline?.(e.target.value)}
            >
              {scenarios.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name || "Kịch bản"}
                </option>
              ))}
            </select>
          </label>
        </div>

        <table className="scenario-table">
          <thead>
            <tr>
              <th scope="col">Kịch bản</th>
              <th scope="col">GPA hệ 4</th>
              <th scope="col">Xếp loại</th>
              <th scope="col">Mốc ra trường</th>
              <th scope="col">Học phí ước tính</th>
              <th scope="col">Quy chế</th>
            </tr>
          </thead>
          <tbody>
            {comparisonRows.map((row) => {
              const deltaGpaSign = row.deltaGpa4 >= 0 ? "+" : "";
              const deltaTuitionSign = row.deltaTuition >= 0 ? "+" : "";
              const hasRoadmap = Boolean(row.endSemesterCode);
              const showTuitionDelta =
                !row.isBaseline && hasRoadmap && baselineHasRoadmap && row.deltaTuition !== 0;
              return (
                <tr
                  key={row.id}
                  className={row.id === activeId ? "is-active-row" : undefined}
                >
                  <th scope="row" data-label="Kịch bản">
                    <div className="row" style={{ gap: "0.35rem" }}>
                      <strong>{row.name || "Kịch bản"}</strong>
                      {row.isBaseline && <span className="pill pill-info">Gốc</span>}
                    </div>
                  </th>
                  <td data-label="GPA hệ 4">
                    <div className="scenario-cell-stack">
                      <span className="mono">
                        <strong>{row.gpa4Exact.toFixed(4)}</strong>{" "}
                        <span className="muted">· Xét TN: {row.gpa4Round2.toFixed(2)}</span>
                      </span>
                      {!row.isBaseline && Math.abs(row.deltaGpa4) > 0 && (
                        <span
                          className={`mono scenario-delta ${
                            row.deltaGpa4 > 0 ? "is-pos" : "is-neg"
                          }`}
                        >
                          {deltaGpaSign}
                          {row.deltaGpa4.toFixed(4)}
                        </span>
                      )}
                    </div>
                  </td>
                  <td data-label="Xếp loại">{row.standing}</td>
                  <td data-label="Mốc ra trường">
                    {hasRoadmap ? (
                      <div className="scenario-cell-stack">
                        <span className="mono">
                          {formatSemesterLabel(row.endSemesterCode)}
                        </span>
                        <span className="muted" style={{ fontSize: "0.75rem" }}>
                          {formatGraduationDelta(row.semestersDelta)}
                        </span>
                      </div>
                    ) : (
                      <span className="muted">Chưa chia HK</span>
                    )}
                  </td>
                  <td data-label="Học phí ước tính">
                    {hasRoadmap ? (
                      <div className="scenario-cell-stack">
                        <span className="mono">{formatVnd(row.totalTuition)}</span>
                        {showTuitionDelta && (
                          <span
                            className={`mono scenario-delta ${
                              row.deltaTuition < 0 ? "is-pos" : "is-neg"
                            }`}
                          >
                            {deltaTuitionSign}
                            {formatVnd(row.deltaTuition)}
                          </span>
                        )}
                      </div>
                    ) : (
                      <span className="muted">—</span>
                    )}
                  </td>
                  <td data-label="Quy chế">{renderStatusPill(row)}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </section>
  );
}
