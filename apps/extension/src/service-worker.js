const CAS_LOGIN_URL =
  "https://sso.hcmut.edu.vn/cas/login?service=https%3A%2F%2Fmybk.hcmut.edu.vn%2Fapp%2Flogin%2Fcas";
const SESSION_KEY = "hidToken";

function sanitizeMssv(raw) {
  return String(raw || "").replace(/[^a-zA-Z0-9_]/g, "");
}

function sanitizeSnapshot(rawSnapshot) {
  if (!rawSnapshot || typeof rawSnapshot !== "object" || Array.isArray(rawSnapshot)) {
    return null;
  }
  const clean = {};
  for (const [key, entry] of Object.entries(rawSnapshot)) {
    if (!entry || typeof entry !== "object" || Array.isArray(entry)) continue;
    const rawScore = entry.diemSo;
    const diemSo =
      rawScore !== null &&
      rawScore !== undefined &&
      rawScore !== "" &&
      Number.isFinite(Number(rawScore))
        ? Number(rawScore)
        : null;
    const diemChu = typeof entry.diemChu === "string" ? entry.diemChu.trim().toUpperCase() : "";
    const compSig = typeof entry.compSig === "string" ? entry.compSig : "";
    clean[key] = { diemSo, diemChu, compSig };
  }
  return clean;
}

function isJwtExpired(token) {
  try {
    const parts = String(token || "").trim().split(".");
    if (parts.length !== 3) return true;
    const normalized = parts[1].replace(/-/g, "+").replace(/_/g, "/");
    const padded = normalized + "=".repeat((4 - (normalized.length % 4)) % 4);
    const payload = JSON.parse(atob(padded));
    if (typeof payload.exp !== "number") return false;
    return payload.exp <= Math.floor(Date.now() / 1000);
  } catch {
    return true;
  }
}

async function initSidePanelBehavior() {
  try {
    await chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: true });
  } catch (err) {
    console.warn("Unable to set side panel behavior:", err);
  }
}

chrome.runtime.onInstalled.addListener(async () => {
  await initSidePanelBehavior();
});

chrome.runtime.onStartup.addListener(async () => {
  await initSidePanelBehavior();
});

initSidePanelBehavior();

async function scanOpenMyBkTabsForToken() {
  const tabs = await chrome.tabs.query({ url: "https://mybk.hcmut.edu.vn/app/*" });
  for (const tab of tabs) {
    if (!tab.id) continue;
    try {
      const [{ result } = {}] = await chrome.scripting.executeScript({
        target: { tabId: tab.id },
        func: () => document.querySelector("#hid_Token")?.value?.trim() || null,
      });
      if (result && !isJwtExpired(result)) {
        await chrome.storage.session.set({
          [SESSION_KEY]: result,
          updatedAt: Date.now(),
        });
        return result;
      }
    } catch {
      // Tab may be loading or unavailable
    }
  }
  return null;
}

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  (async () => {
    try {
      if (message?.type === "MYBK_TOKEN_FOUND") {
        const token = typeof message.token === "string" ? message.token.trim() : "";
        if (token && !isJwtExpired(token)) {
          await chrome.storage.session.set({
            [SESSION_KEY]: token,
            updatedAt: Date.now(),
          });
          sendResponse({ ok: true });
          return;
        }
        sendResponse({ ok: false });
        return;
      }

      if (message?.type === "GET_MYBK_TOKEN") {
        const stored = await chrome.storage.session.get(SESSION_KEY);
        const cached = stored?.[SESSION_KEY];
        if (cached && !isJwtExpired(cached)) {
          sendResponse({ token: cached });
          return;
        }
        const scanned = await scanOpenMyBkTabsForToken();
        sendResponse({ token: scanned });
        return;
      }

      if (message?.type === "OPEN_MYBK_LOGIN") {
        await chrome.tabs.create({ url: CAS_LOGIN_URL });
        sendResponse({ ok: true });
        return;
      }

      if (message?.type === "OPEN_FULL_DASHBOARD") {
        await chrome.tabs.create({ url: chrome.runtime.getURL("dashboard.html") });
        sendResponse({ ok: true });
        return;
      }

      if (message?.type === "GET_GRADE_SNAPSHOT") {
        const mssv = sanitizeMssv(message.mssv);
        if (!mssv) {
          sendResponse({ snapshot: null });
          return;
        }
        const key = `gradeSnapshot_${mssv}`;
        const stored = await chrome.storage.local.get(key);
        sendResponse({ snapshot: stored?.[key] || null });
        return;
      }

      if (message?.type === "SAVE_GRADE_SNAPSHOT") {
        const mssv = sanitizeMssv(message.mssv);
        const snapshot = sanitizeSnapshot(message.snapshot);
        if (!mssv || !snapshot) {
          sendResponse({ ok: false });
          return;
        }
        const key = `gradeSnapshot_${mssv}`;
        await chrome.storage.local.set({ [key]: snapshot });
        sendResponse({ ok: true });
        return;
      }

      if (message?.type === "SET_BADGE_COUNT") {
        const safeCount = Math.trunc(Number(message.count) || 0);
        try {
          await chrome.action?.setBadgeText?.({
            text: safeCount > 0 ? String(Math.min(safeCount, 99)) : "",
          });
          await chrome.action?.setBadgeBackgroundColor?.({ color: "#1d4ed8" });
        } catch {}
        sendResponse({ ok: true });
        return;
      }

      if (message?.type === "CLEAR_BADGE") {
        try {
          await chrome.action?.setBadgeText?.({ text: "" });
        } catch {}
        sendResponse({ ok: true });
        return;
      }

      if (message?.type === "CLEAR_SESSION") {
        await chrome.storage.session.remove([SESSION_KEY, "updatedAt"]);
        try {
          await chrome.action?.setBadgeText?.({ text: "" });
        } catch {}
        sendResponse({ ok: true });
        return;
      }

      sendResponse({ ok: false });
    } catch (err) {
      sendResponse({ ok: false, error: err?.message || "Service worker error" });
    }
  })();
  return true;
});
