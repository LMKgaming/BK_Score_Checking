function normalizeSem(semCode) {
  const raw = String(semCode || "").trim().toUpperCase();
  if (!raw) return "";
  if (/^\d{3}$/.test(raw)) return `20${raw}`;
  return raw;
}

function toScoreOrNull(val) {
  if (val === null || val === undefined || val === "") return null;
  const num = Number(val);
  return Number.isFinite(num) ? num : null;
}

function normalizeLetter(val) {
  return String(val || "").trim().toUpperCase();
}

function buildCompSig(components) {
  if (!Array.isArray(components) || components.length === 0) return "";
  const pairs = [];
  for (const comp of components) {
    if (!comp || typeof comp !== "object") continue;
    const code = String(comp.code || "").trim();
    if (!code) continue;
    const grade = comp.grade !== undefined && comp.grade !== null ? String(comp.grade).trim() : "";
    pairs.push(`${code}:${grade}`);
  }
  pairs.sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
  return pairs.join("|");
}

function scoresEqual(a, b) {
  const sa = a ?? null;
  const sb = b ?? null;
  if (sa === null && sb === null) return true;
  if (sa === null || sb === null) return false;
  return Math.abs(Number(sa) - Number(sb)) <= 1e-9;
}

export function makeGradeCourseKey(semCode, maMonHoc) {
  const sem5 = normalizeSem(semCode);
  const code = String(maMonHoc || "").trim().toUpperCase();
  if (!sem5 || !code) return "";
  return `${sem5}_${code}`;
}

export function buildGradeSnapshot(transcriptCourses = [], earlyGrades = []) {
  const snapshot = {};

  for (const c of Array.isArray(transcriptCourses) ? transcriptCourses : []) {
    if (!c || typeof c !== "object") continue;
    const key = makeGradeCourseKey(c.maHocKy, c.maMonHoc);
    if (!key) continue;
    snapshot[key] = {
      diemSo: toScoreOrNull(c.diemSo),
      diemChu: normalizeLetter(c.diemChu),
      compSig: buildCompSig(c.components),
    };
  }

  for (const eg of Array.isArray(earlyGrades) ? earlyGrades : []) {
    if (!eg || typeof eg !== "object") continue;
    const key = makeGradeCourseKey(eg.maHocKy, eg.maMonHoc);
    if (!key) continue;
    const earlyCompSig = buildCompSig(eg.components);
    const earlyScore = toScoreOrNull(eg.totalGrade);
    const earlyLetter = normalizeLetter(eg.diemChu);

    const existing = snapshot[key];
    if (existing) {
      const hasOfficialScore =
        existing.diemSo !== null ||
        (existing.diemChu !== "" && existing.diemChu !== "--");
      snapshot[key] = {
        diemSo: hasOfficialScore ? existing.diemSo : earlyScore,
        diemChu: hasOfficialScore ? existing.diemChu : earlyLetter,
        compSig: earlyCompSig || existing.compSig,
      };
    } else {
      snapshot[key] = {
        diemSo: earlyScore,
        diemChu: earlyLetter,
        compSig: earlyCompSig,
      };
    }
  }

  return snapshot;
}

export function diffGradeSnapshots(prevSnapshot, nextSnapshot) {
  if (
    !prevSnapshot ||
    typeof prevSnapshot !== "object" ||
    Array.isArray(prevSnapshot) ||
    Object.keys(prevSnapshot).length === 0
  ) {
    return { addedKeys: [], changedKeys: [], allNewKeys: [], totalNewCount: 0 };
  }

  const safeNext =
    nextSnapshot && typeof nextSnapshot === "object" && !Array.isArray(nextSnapshot)
      ? nextSnapshot
      : {};

  const addedKeys = [];
  const changedKeys = [];

  for (const [key, nextVal] of Object.entries(safeNext)) {
    if (!Object.prototype.hasOwnProperty.call(prevSnapshot, key)) {
      addedKeys.push(key);
      continue;
    }

    const prevVal = prevSnapshot[key] || {};
    const nextEntry = nextVal || {};

    const scoreChanged = !scoresEqual(prevVal.diemSo, nextEntry.diemSo);
    const letterChanged =
      normalizeLetter(prevVal.diemChu) !== normalizeLetter(nextEntry.diemChu);
    const prevComp = String(prevVal.compSig || "");
    const nextComp = String(nextEntry.compSig || "");
    const prevLetterNorm = normalizeLetter(prevVal.diemChu);
    const prevHadOfficialGrade =
      prevVal.diemSo !== null &&
      prevVal.diemSo !== undefined &&
      prevLetterNorm !== "" &&
      prevLetterNorm !== "--";
    const isFirstComponentHydration =
      prevHadOfficialGrade && !prevComp && !scoreChanged && !letterChanged;
    const compChanged = Boolean(nextComp) && nextComp !== prevComp && !isFirstComponentHydration;

    if (scoreChanged || letterChanged || compChanged) {
      changedKeys.push(key);
    }
  }

  const allNewKeys = [...addedKeys, ...changedKeys];
  return {
    addedKeys,
    changedKeys,
    allNewKeys,
    totalNewCount: allNewKeys.length,
  };
}

export function mergeSnapshotPreservingEarly(prevSnapshot, nextSnapshot) {
  const safeNext =
    nextSnapshot && typeof nextSnapshot === "object" && !Array.isArray(nextSnapshot)
      ? nextSnapshot
      : {};
  if (!prevSnapshot || typeof prevSnapshot !== "object" || Array.isArray(prevSnapshot)) {
    return { ...safeNext };
  }

  const merged = {};

  for (const [key, nextVal] of Object.entries(safeNext)) {
    const nextEntry = nextVal || {};
    const nextScore = toScoreOrNull(nextEntry.diemSo);
    const nextLetter = normalizeLetter(nextEntry.diemChu);
    const nextComp = String(nextEntry.compSig || "");

    const prevVal = prevSnapshot[key];
    if (prevVal && typeof prevVal === "object" && !Array.isArray(prevVal)) {
      const sameOfficial =
        scoresEqual(prevVal.diemSo, nextScore) &&
        normalizeLetter(prevVal.diemChu) === nextLetter;
      merged[key] = {
        diemSo: nextScore,
        diemChu: nextLetter,
        compSig: !nextComp && sameOfficial && prevVal.compSig ? String(prevVal.compSig) : nextComp,
      };
    } else {
      merged[key] = {
        diemSo: nextScore,
        diemChu: nextLetter,
        compSig: nextComp,
      };
    }
  }

  for (const [key, prevVal] of Object.entries(prevSnapshot)) {
    if (
      !Object.prototype.hasOwnProperty.call(merged, key) &&
      prevVal &&
      typeof prevVal === "object" &&
      !Array.isArray(prevVal)
    ) {
      merged[key] = {
        diemSo: toScoreOrNull(prevVal.diemSo),
        diemChu: normalizeLetter(prevVal.diemChu),
        compSig: String(prevVal.compSig || ""),
      };
    }
  }

  return merged;
}
