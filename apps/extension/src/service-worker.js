const CAS_LOGIN_URL =
  "https://sso.hcmut.edu.vn/cas/login?service=https%3A%2F%2Fmybk.hcmut.edu.vn%2Fapp%2Flogin%2Fcas";
const SESSION_KEY = "hidToken";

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

      if (message?.type === "CLEAR_SESSION") {
        await chrome.storage.session.remove([SESSION_KEY, "updatedAt"]);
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
