import { ENDPOINTS, parseSemesterFromTitle } from "./constants.js";
import { calculateExactGpa, normalizeEarlyGrades } from "./gpa.js";
import { extractStudentId, isTokenExpired } from "./jwt.js";
import { predictHonors } from "./predictor.js";

export class MyBkApiError extends Error {
  constructor(code, message, status = 0) {
    super(message);
    this.name = "MyBkApiError";
    this.code = code;
    this.status = status;
  }
}

function assertValidToken(token) {
  if (!token || isTokenExpired(token)) {
    throw new MyBkApiError(
      "TOKEN_EXPIRED",
      "Phiên đăng nhập MyBK đã hết hạn. Vui lòng đăng nhập lại.",
      401
    );
  }
}

async function fetchJsonWithTimeout(fetchImpl, url, init, timeoutMs = 15000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  let res;
  try {
    res = await fetchImpl(url, { ...init, signal: controller.signal });
  } catch {
    throw new MyBkApiError("NETWORK_ERROR", "Không thể kết nối tới API MyBK.");
  } finally {
    clearTimeout(timer);
  }

  if (res.status === 401 || res.status === 403) {
    throw new MyBkApiError(
      "TOKEN_EXPIRED",
      "Phiên đăng nhập MyBK đã hết hạn hoặc bị từ chối.",
      res.status
    );
  }
  if (!res.ok) {
    throw new MyBkApiError(
      "UPSTREAM_ERROR",
      `API MyBK trả về lỗi HTTP ${res.status}.`,
      res.status
    );
  }

  const json = await res.json();
  return json?.data ?? null;
}

function postMyBk(fetchImpl, url, rawToken, bodyValue, timeoutMs) {
  return fetchJsonWithTimeout(
    fetchImpl,
    url,
    {
      method: "POST",
      headers: {
        Authorization: rawToken,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(bodyValue),
    },
    timeoutMs
  );
}

function sanitizeCtdtSummary(raw) {
  if (!raw || typeof raw !== "object") return {};
  return {
    masv: raw.masv || "",
    malop: raw.malop || "",
    hovaten: raw.hovaten || "",
    sotctl: raw.sotctl || "",
    tbtlhe10: raw.tbtlhe10 || "",
    tbtlhe4: raw.tbtlhe4 || "",
    capnhatcuoi: raw.capnhatcuoi || "",
    mactdt: raw.mactdt || "",
    namapdung: raw.namapdung || "",
    tenctdt: raw.tenctdt || "",
    tenctdtmorong: raw.tenctdtmorong || "",
    tenkhoa: raw.tenkhoa || "",
  };
}

function sanitizeTranscriptMeta(raw) {
  if (!raw || typeof raw !== "object") return {};
  return {
    masv: raw.masv || "",
    malop: raw.malop || "",
    hovaten: raw.hovaten || "",
    namHocHocKyTen: raw.namHocHocKyTen || "",
  };
}

function stripHtmlTags(str) {
  if (typeof str !== "string") return "";
  return str.replace(/<[^>]+>/g, "").replace(/\s+/g, " ").trim();
}

function groupCtdtBlocks(ctdtCourses) {
  const map = new Map();
  for (const row of Array.isArray(ctdtCourses) ? ctdtCourses : []) {
    const id = String(row?.khoikienthucid ?? row?.tenkhoikienthuc ?? "other");
    if (!map.has(id)) {
      map.set(id, {
        id,
        name: row?.tenkhoikienthuc || "Khối khác",
        groupType: stripHtmlTags(row?.loaikhoikienthuc),
        isRequired: String(row?.khoikienthucbatbuoc) === "1",
        requiredCredits: Number(row?.tcyeucau) || 0,
        earnedCredits: Number(row?.tcdat) || 0,
        completed: String(row?.hoanthanh) === "1",
        courses: [],
      });
    }
    const block = map.get(id);
    if (row?.mamonhoc) {
      block.courses.push({
        maMonHoc: String(row.mamonhoc).trim(),
        tenMonHoc: row.tenmonhoc || "",
        soTinChi: Number(row.sotc) || 0,
        diemSo: row.diemso ?? null,
        diemChu: row.diemchu || "--",
        passed: String(row.diemdat) === "1",
        temporaryPass: String(row.tamdat) === "1",
        ghichu: row.ghichu || null,
      });
    }
  }
  return [...map.values()];
}

function parseMyBkTimestamp(raw) {
  if (typeof raw !== "string") return null;
  const m = raw.trim().match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})(?:\s+(\d{1,2}):(\d{2})(?::(\d{2}))?)?/);
  if (!m) return null;
  const [, d, mo, y, h = "0", mi = "0", s = "0"] = m;
  const ts = Date.UTC(
    Number(y),
    Number(mo) - 1,
    Number(d),
    Number(h),
    Number(mi),
    Number(s)
  );
  return Number.isFinite(ts) ? ts : null;
}

function pickLatestUpdateTimestamp(ctdtUpdated, transcriptSemesters) {
  let bestRaw = typeof ctdtUpdated === "string" ? ctdtUpdated.trim() : "";
  let bestTs = parseMyBkTimestamp(bestRaw);

  for (const sem of Array.isArray(transcriptSemesters) ? transcriptSemesters : []) {
    const candidate = typeof sem?.capNhatCuoi === "string" ? sem.capNhatCuoi.trim() : "";
    if (!candidate) continue;
    const ts = parseMyBkTimestamp(candidate);
    if (ts !== null && (bestTs === null || ts > bestTs)) {
      bestTs = ts;
      bestRaw = candidate;
    } else if (!bestRaw) {
      bestRaw = candidate;
    }
  }
  return bestRaw;
}

function pickSettledValue(result, fallback) {
  return result.status === "fulfilled" && result.value !== null && result.value !== undefined
    ? result.value
    : fallback;
}

/**
 * Strips all PII fields from the MyBK CTXH API response and returns only
 * `{ totalDays, activityCount }`, or `null` if the payload is invalid.
 */
export function sanitizeSocialWork(raw) {
  if (!raw || typeof raw !== "object") return null;
  const rawDays = raw.numOfSocialWorkDays;
  if (
    rawDays === null ||
    rawDays === undefined ||
    typeof rawDays === "boolean" ||
    typeof rawDays === "object" ||
    (typeof rawDays === "string" && rawDays.trim() === "")
  ) {
    return null;
  }
  const totalDays = Number(rawDays);
  if (!Number.isFinite(totalDays) || totalDays < 0) return null;

  const activityCount = Array.isArray(raw.participationActivities)
    ? raw.participationActivities.filter((a) => !a?.isCanceled).length
    : 0;

  return {
    totalDays: Math.round(totalDays * 100) / 100,
    activityCount,
  };
}

export async function fetchSocialWorkDays(
  token,
  { fetchImpl = fetch, timeoutMs = 15000 } = {}
) {
  assertValidToken(token);
  const rawToken = token.trim();
  const mssv = extractStudentId(rawToken);
  const url = `${ENDPOINTS.socialWorkDays}/${encodeURIComponent(mssv)}`;

  const data = await fetchJsonWithTimeout(
    fetchImpl,
    url,
    {
      method: "GET",
      headers: {
        Authorization: rawToken,
        Accept: "application/json",
      },
    },
    timeoutMs
  );

  return sanitizeSocialWork(data);
}

export async function fetchEarlyGrades(
  token,
  semester,
  { fetchImpl = fetch, timeoutMs = 15000 } = {}
) {
  assertValidToken(token);
  const rawToken = token.trim();
  const sem = String(semester || "").trim();
  if (!/^\d{3}$/.test(sem)) {
    throw new MyBkApiError("INVALID_SEMESTER", "Mã học kỳ phải gồm 3 chữ số (ví dụ: 261).", 400);
  }
  const mssv = extractStudentId(rawToken);
  const url = `${ENDPOINTS.earlyGradeDetail}?studentId=${encodeURIComponent(mssv)}&semesterYear=20${sem}`;

  const data = await fetchJsonWithTimeout(
    fetchImpl,
    url,
    {
      method: "GET",
      headers: { Authorization: rawToken },
    },
    timeoutMs
  );

  return normalizeEarlyGrades(Array.isArray(data) ? data : [], sem);
}

export async function fetchStudentBundle(
  token,
  { fetchImpl = fetch, earlySemester, timeoutMs = 15000 } = {}
) {
  assertValidToken(token);
  const rawToken = token.trim();
  const mssv = extractStudentId(rawToken);

  const [
    ctdtSummaryRes,
    ctdtCoursesRes,
    outsideCtdtRes,
    transcriptCoursesRes,
    transcriptSemestersRes,
    scholarshipSemestersRes,
    transcriptMetaRes,
    socialWorkRes,
  ] = await Promise.allSettled([
    postMyBk(fetchImpl, ENDPOINTS.ctdtSummary, rawToken, "MYSEF", timeoutMs),
    postMyBk(fetchImpl, ENDPOINTS.ctdtCourses, rawToken, mssv, timeoutMs),
    postMyBk(fetchImpl, ENDPOINTS.outsideCtdt, rawToken, mssv, timeoutMs),
    postMyBk(fetchImpl, ENDPOINTS.transcriptCourses, rawToken, mssv, timeoutMs),
    postMyBk(fetchImpl, ENDPOINTS.transcriptSemesters, rawToken, mssv, timeoutMs),
    postMyBk(fetchImpl, ENDPOINTS.scholarshipSemesters, rawToken, mssv, timeoutMs),
    postMyBk(fetchImpl, ENDPOINTS.transcriptMeta, rawToken, "MYSEF", timeoutMs),
    fetchJsonWithTimeout(
      fetchImpl,
      `${ENDPOINTS.socialWorkDays}/${encodeURIComponent(mssv)}`,
      {
        method: "GET",
        headers: {
          Authorization: rawToken,
          Accept: "application/json",
        },
      },
      timeoutMs
    ),
  ]);

  if (
    ctdtSummaryRes.status === "rejected" &&
    transcriptCoursesRes.status === "rejected"
  ) {
    const err = transcriptCoursesRes.reason;
    if (err instanceof MyBkApiError) throw err;
    throw new MyBkApiError("UPSTREAM_ERROR", "Không thể tải dữ liệu bảng điểm từ MyBK.");
  }

  const ctdtSummary = sanitizeCtdtSummary(pickSettledValue(ctdtSummaryRes, {}));
  const ctdtCoursesRaw = pickSettledValue(ctdtCoursesRes, []);
  const outsideCtdt = pickSettledValue(outsideCtdtRes, []);
  const transcriptCourses = pickSettledValue(transcriptCoursesRes, []);
  const transcriptSemesters = pickSettledValue(transcriptSemestersRes, []);
  const scholarshipSemesters = pickSettledValue(scholarshipSemestersRes, []);
  const transcriptMeta = sanitizeTranscriptMeta(pickSettledValue(transcriptMetaRes, {}));
  const socialWork = sanitizeSocialWork(pickSettledValue(socialWorkRes, null));

  const ctdtBlocks = groupCtdtBlocks(ctdtCoursesRaw);
  const currentSemesterCode =
    (earlySemester && /^\d{3}$/.test(String(earlySemester)) ? String(earlySemester) : null) ||
    parseSemesterFromTitle(transcriptMeta.namHocHocKyTen) ||
    "261";

  const gpaSummary = calculateExactGpa(transcriptCourses, ctdtSummary, { ctdtBlocks });
  const predictions = predictHonors(gpaSummary);

  const profile = {
    mssv: ctdtSummary.masv || transcriptMeta.masv || mssv,
    fullName: ctdtSummary.hovaten || transcriptMeta.hovaten || "",
    classCode: ctdtSummary.malop || transcriptMeta.malop || "",
    faculty: ctdtSummary.tenkhoa || "",
    programCode: ctdtSummary.mactdt || "",
    programName: ctdtSummary.tenctdt || "",
    applyYear: ctdtSummary.namapdung || "",
    currentSemesterTitle: transcriptMeta.namHocHocKyTen || "",
    lastUpdated: pickLatestUpdateTimestamp(ctdtSummary.capnhatcuoi, transcriptSemesters),
  };

  return {
    profile,
    ctdtSummary,
    ctdtBlocks,
    outsideCtdt: Array.isArray(outsideCtdt)
      ? outsideCtdt.map((c) => ({
          maMonHoc: String(c?.maMonHoc || "").trim(),
          tenMonHoc: c?.tenMonHoc || "",
          soTinChi: Number(c?.soTinChi) || 0,
          diemSo: c?.diemSo ?? null,
          diemChu: c?.diemChu || "--",
          ghiChu: c?.ghiChu || null,
        }))
      : [],
    transcriptCourses: Array.isArray(transcriptCourses) ? transcriptCourses : [],
    transcriptSemesters: Array.isArray(transcriptSemesters) ? transcriptSemesters : [],
    scholarshipSemesters: Array.isArray(scholarshipSemesters) ? scholarshipSemesters : [],
    currentSemesterCode,
    gpaSummary,
    predictions,
    socialWork,
    fetchedAt: new Date().toISOString(),
  };
}
