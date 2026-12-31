import { describe, it, expect } from "vitest";
import {
  makeGradeCourseKey,
  buildGradeSnapshot,
  diffGradeSnapshots,
  mergeSnapshotPreservingEarly,
} from "../src/index.js";

describe("gradeDiff", () => {
  it("normalizes semester and course codes in makeGradeCourseKey", () => {
    expect(makeGradeCourseKey("261", " cs101 ")).toBe("20261_CS101");
    expect(makeGradeCourseKey("20261", "CS101")).toBe("20261_CS101");
    expect(makeGradeCourseKey("BL", "la1003")).toBe("BL_LA1003");
    expect(makeGradeCourseKey("", "CS101")).toBe("");
    expect(makeGradeCourseKey("261", "")).toBe("");
  });

  it("returns silent baseline (0 changes) when prevSnapshot is null or empty", () => {
    const next = buildGradeSnapshot([
      { maHocKy: "20261", maMonHoc: "CS101", diemSo: 8.5, diemChu: "A" },
    ]);

    expect(diffGradeSnapshots(null, next)).toEqual({
      addedKeys: [],
      changedKeys: [],
      allNewKeys: [],
      totalNewCount: 0,
    });

    expect(diffGradeSnapshots({}, next)).toEqual({
      addedKeys: [],
      changedKeys: [],
      allNewKeys: [],
      totalNewCount: 0,
    });
  });

  it("detects an added course", () => {
    const prev = buildGradeSnapshot([
      { maHocKy: "20261", maMonHoc: "CS101", diemSo: 8.5, diemChu: "A" },
    ]);
    const next = buildGradeSnapshot([
      { maHocKy: "20261", maMonHoc: "CS101", diemSo: 8.5, diemChu: "A" },
      { maHocKy: "20261", maMonHoc: "CS102", diemSo: 7.5, diemChu: "B" },
    ]);

    expect(diffGradeSnapshots(prev, next)).toEqual({
      addedKeys: ["20261_CS102"],
      changedKeys: [],
      allNewKeys: ["20261_CS102"],
      totalNewCount: 1,
    });
  });

  it("detects changed diemSo and diemChu, handling null vs number cleanly", () => {
    const prev = buildGradeSnapshot([
      { maHocKy: "20261", maMonHoc: "CS101", diemSo: null, diemChu: "--" },
      { maHocKy: "20261", maMonHoc: "CS102", diemSo: 7.0, diemChu: "B" },
    ]);
    const next = buildGradeSnapshot([
      { maHocKy: "20261", maMonHoc: "CS101", diemSo: 8.0, diemChu: "B+" },
      { maHocKy: "20261", maMonHoc: "CS102", diemSo: 7.5, diemChu: "B" },
    ]);

    expect(diffGradeSnapshots(prev, next)).toEqual({
      addedKeys: [],
      changedKeys: ["20261_CS101", "20261_CS102"],
      allNewKeys: ["20261_CS101", "20261_CS102"],
      totalNewCount: 2,
    });
  });

  it("detects new or changed component score (compSig)", () => {
    const prev = buildGradeSnapshot(
      [],
      [
        {
          maHocKy: "261",
          maMonHoc: "CS301",
          totalGrade: null,
          diemChu: null,
          components: [{ code: "gk", grade: "8.0" }],
        },
      ]
    );
    const next = buildGradeSnapshot(
      [],
      [
        {
          maHocKy: "20261",
          maMonHoc: "CS301",
          totalGrade: null,
          diemChu: null,
          components: [
            { code: "thi", grade: "9.0" },
            { code: "gk", grade: "8.0" },
          ],
        },
      ]
    );

    expect(diffGradeSnapshots(prev, next)).toEqual({
      addedKeys: [],
      changedKeys: ["20261_CS301"],
      allNewKeys: ["20261_CS301"],
      totalNewCount: 1,
    });
  });

  it("returns 0 changes for identical snapshots even with 261 vs 20261 or component order differences", () => {
    const prev = buildGradeSnapshot(
      [{ maHocKy: "261", maMonHoc: "cs101", diemSo: 9.0, diemChu: "A" }],
      [
        {
          maHocKy: "261",
          maMonHoc: "CS301",
          totalGrade: 8.5,
          diemChu: "A",
          components: [
            { code: "thi", grade: "9.0" },
            { code: "gk", grade: "8.0" },
          ],
        },
      ]
    );
    const next = buildGradeSnapshot(
      [{ maHocKy: "20261", maMonHoc: "CS101", diemSo: 9.0, diemChu: "A" }],
      [
        {
          maHocKy: "20261",
          maMonHoc: "cs301",
          totalGrade: 8.5,
          diemChu: "A",
          components: [
            { code: "gk", grade: "8.0" },
            { code: "thi", grade: "9.0" },
          ],
        },
      ]
    );

    expect(diffGradeSnapshots(prev, next)).toEqual({
      addedKeys: [],
      changedKeys: [],
      allNewKeys: [],
      totalNewCount: 0,
    });
  });

  it("ignores disappearing compSig when official diemSo and diemChu did not change", () => {
    const prev = buildGradeSnapshot(
      [{ maHocKy: "20261", maMonHoc: "CS301", diemSo: 8.5, diemChu: "A" }],
      [
        {
          maHocKy: "20261",
          maMonHoc: "CS301",
          totalGrade: 8.5,
          diemChu: "A",
          components: [{ code: "thi", grade: "8.5" }],
        },
      ]
    );
    const next = buildGradeSnapshot(
      [{ maHocKy: "20261", maMonHoc: "CS301", diemSo: 8.5, diemChu: "A" }],
      []
    );

    expect(diffGradeSnapshots(prev, next)).toEqual({
      addedKeys: [],
      changedKeys: [],
      allNewKeys: [],
      totalNewCount: 0,
    });
  });

  it("merges early grade compSig with official transcript grade for the same key", () => {
    const snap = buildGradeSnapshot(
      [{ maHocKy: "20261", maMonHoc: "CS301", diemSo: 9.0, diemChu: "A" }],
      [
        {
          maHocKy: "261",
          maMonHoc: "CS301",
          totalGrade: 8.5,
          diemChu: "A",
          components: [
            { code: "thi", grade: "9.0" },
            { code: "gk", grade: "8.0" },
          ],
        },
      ]
    );

    expect(snap["20261_CS301"]).toEqual({
      diemSo: 9.0,
      diemChu: "A",
      compSig: "gk:8.0|thi:9.0",
    });

    // When official transcript row has null score, fall back to early grade totalGrade/diemChu
    const snapFallback = buildGradeSnapshot(
      [{ maHocKy: "20261", maMonHoc: "CS302", diemSo: null, diemChu: "--" }],
      [
        {
          maHocKy: "261",
          maMonHoc: "CS302",
          totalGrade: 8.0,
          diemChu: "B+",
          components: [{ code: "gk", grade: "8.0" }],
        },
      ]
    );

    expect(snapFallback["20261_CS302"]).toEqual({
      diemSo: 8.0,
      diemChu: "B+",
      compSig: "gk:8.0",
    });
  });

  it("mergeSnapshotPreservingEarly preserves compSig and early-only keys when official scores are unchanged", () => {
    const prevSnapshot = {
      "20261_CS101": { diemSo: 8.5, diemChu: "A", compSig: "gk:8.0|thi:9.0" },
      "20261_CS102": { diemSo: 7.5, diemChu: "B", compSig: "gk:7.5" },
      "20261_CS301": { diemSo: null, diemChu: "", compSig: "gk:8.0" },
    };
    const nextSnapshot = buildGradeSnapshot([
      { maHocKy: "20261", maMonHoc: "CS101", diemSo: 8.5, diemChu: "A" },
      { maHocKy: "20261", maMonHoc: "CS102", diemSo: 8.2, diemChu: "B+" },
    ]);

    expect(mergeSnapshotPreservingEarly(prevSnapshot, nextSnapshot)).toEqual({
      "20261_CS101": { diemSo: 8.5, diemChu: "A", compSig: "gk:8.0|thi:9.0" },
      "20261_CS102": { diemSo: 8.2, diemChu: "B+", compSig: "" },
      "20261_CS301": { diemSo: null, diemChu: "", compSig: "gk:8.0" },
    });
  });

  it("ignores first component hydration on already-official graded courses while still detecting new courses and score updates", () => {
    const officialBaseline = buildGradeSnapshot([
      { maHocKy: "20261", maMonHoc: "CO3017", diemSo: 8.3, diemChu: "B+" },
      { maHocKy: "20261", maMonHoc: "CO3069", diemSo: 9.1, diemChu: "A" },
      { maHocKy: "20252", maMonHoc: "CO2001", diemSo: 9.0, diemChu: "A" },
    ]);

    const afterEarly261 = buildGradeSnapshot(
      [
        { maHocKy: "20261", maMonHoc: "CO3017", diemSo: 8.3, diemChu: "B+" },
        { maHocKy: "20261", maMonHoc: "CO3069", diemSo: 9.1, diemChu: "A" },
        { maHocKy: "20252", maMonHoc: "CO2001", diemSo: 9.0, diemChu: "A" },
      ],
      [
        {
          maHocKy: "20261",
          maMonHoc: "CO3017",
          totalGrade: 8.3,
          diemChu: "B+",
          components: [{ code: "thi", grade: "8.5" }],
        },
        {
          maHocKy: "20261",
          maMonHoc: "CO3069",
          totalGrade: 9.1,
          diemChu: "A",
          components: [{ code: "thi", grade: "9.0" }],
        },
        {
          maHocKy: "20261",
          maMonHoc: "SP1037",
          totalGrade: 7.7,
          diemChu: "B",
          components: [{ code: "thi", grade: "7.0" }],
        },
      ]
    );

    expect(diffGradeSnapshots(officialBaseline, afterEarly261)).toEqual({
      addedKeys: ["20261_SP1037"],
      changedKeys: [],
      allNewKeys: ["20261_SP1037"],
      totalNewCount: 1,
    });

    const afterEarly252 = buildGradeSnapshot(
      [
        { maHocKy: "20261", maMonHoc: "CO3017", diemSo: 8.3, diemChu: "B+" },
        { maHocKy: "20261", maMonHoc: "CO3069", diemSo: 9.1, diemChu: "A" },
        { maHocKy: "20252", maMonHoc: "CO2001", diemSo: 9.0, diemChu: "A" },
      ],
      [
        {
          maHocKy: "20252",
          maMonHoc: "CO2001",
          totalGrade: 9.0,
          diemChu: "A",
          components: [{ code: "thi", grade: "9.0" }],
        },
      ]
    );
    expect(diffGradeSnapshots(officialBaseline, afterEarly252)).toEqual({
      addedKeys: [],
      changedKeys: [],
      allNewKeys: [],
      totalNewCount: 0,
    });

    // Subsequent component change after hydration IS still detected
    const afterCompChange = buildGradeSnapshot(
      [{ maHocKy: "20261", maMonHoc: "CO3017", diemSo: 8.3, diemChu: "B+" }],
      [
        {
          maHocKy: "20261",
          maMonHoc: "CO3017",
          totalGrade: 8.3,
          diemChu: "B+",
          components: [{ code: "thi", grade: "9.0" }],
        },
      ]
    );
    expect(diffGradeSnapshots(afterEarly261, afterCompChange).changedKeys).toContain(
      "20261_CO3017"
    );
  });
});
