import { isTokenExpired } from "@bksc/core";

const SESSION_KEY = "bksc_session_v1";
const GRADE_SNAPSHOT_PREFIX = "bksc_grade_snapshot_v1_";
const API_BASE = (import.meta.env.VITE_API_BASE_URL || "").replace(/\/$/, "");

function sanitizeMssv(raw) {
  return String(raw || "").replace(/[^a-zA-Z0-9_]/g, "");
}

function readSession() {
  try {
    const raw = sessionStorage.getItem(SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed?.token || isTokenExpired(parsed.token)) {
      sessionStorage.removeItem(SESSION_KEY);
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

function saveSession(token, expiresAt) {
  try {
    sessionStorage.setItem(SESSION_KEY, JSON.stringify({ token, expiresAt }));
  } catch {}
}

function clearSession() {
  try {
    sessionStorage.removeItem(SESSION_KEY);
  } catch {}
}

async function parseJsonResponse(res) {
  const json = await res.json().catch(() => ({}));
  if (!res.ok) {
    if (res.status === 401) clearSession();
    throw new Error(json?.error || `Yêu cầu thất bại (HTTP ${res.status}).`);
  }
  return json;
}

export function createWebDataSource() {
  return {
    mode: "web",

    async loadInitialData() {
      const session = readSession();
      if (!session) return null;
      const res = await fetch(`${API_BASE}/api/academic/bundle`, {
        headers: { Authorization: `Bearer ${session.token}` },
      });
      if (res.status === 401) {
        clearSession();
        return null;
      }
      const json = await parseJsonResponse(res);
      return json.data || null;
    },

    async login(username, password) {
      const res = await fetch(`${API_BASE}/api/auth/login`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username, password }),
      });
      const json = await parseJsonResponse(res);
      if (json.token) {
        saveSession(json.token, json.expiresAt);
      }
      return json.data;
    },

    async refresh() {
      const session = readSession();
      if (!session) {
        throw new Error("Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.");
      }
      const res = await fetch(`${API_BASE}/api/academic/bundle`, {
        headers: { Authorization: `Bearer ${session.token}` },
      });
      const json = await parseJsonResponse(res);
      return json.data;
    },

    async fetchEarlyGrades(semester) {
      const session = readSession();
      if (!session) {
        throw new Error("Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.");
      }
      const res = await fetch(
        `${API_BASE}/api/academic/early-grades?semester=${encodeURIComponent(semester)}`,
        {
          headers: { Authorization: `Bearer ${session.token}` },
        }
      );
      const json = await parseJsonResponse(res);
      return Array.isArray(json.subjects) ? json.subjects : [];
    },

    async logout() {
      clearSession();
    },

    async getGradeSnapshot(mssv) {
      try {
        const id = sanitizeMssv(mssv);
        if (!id) return null;
        const raw = localStorage.getItem(`${GRADE_SNAPSHOT_PREFIX}${id}`);
        if (!raw) return null;
        const parsed = JSON.parse(raw);
        return parsed && typeof parsed === "object" && !Array.isArray(parsed) ? parsed : null;
      } catch {
        return null;
      }
    },

    async saveGradeSnapshot(mssv, snapshot) {
      try {
        const id = sanitizeMssv(mssv);
        if (!id || !snapshot || typeof snapshot !== "object" || Array.isArray(snapshot)) return;
        localStorage.setItem(`${GRADE_SNAPSHOT_PREFIX}${id}`, JSON.stringify(snapshot));
      } catch {}
    },
  };
}
