import { fetchEarlyGrades, fetchStudentBundle } from "@bksc/core";

async function getToken() {
  const res = await chrome.runtime.sendMessage({ type: "GET_MYBK_TOKEN" });
  return res?.token || null;
}

export function createExtensionDataSource() {
  return {
    mode: "extension",

    async loadInitialData() {
      const token = await getToken();
      if (!token) return null;
      return fetchStudentBundle(token);
    },

    async refresh() {
      const token = await getToken();
      if (!token) return null;
      return fetchStudentBundle(token);
    },

    async fetchEarlyGrades(semester) {
      const token = await getToken();
      if (!token) {
        throw new Error("Phiên MyBK đã hết hạn. Vui lòng mở MyBK và đăng nhập lại.");
      }
      return fetchEarlyGrades(token, semester);
    },

    async openMyBkLogin() {
      await chrome.runtime.sendMessage({ type: "OPEN_MYBK_LOGIN" });
    },

    async openFullDashboard() {
      await chrome.runtime.sendMessage({ type: "OPEN_FULL_DASHBOARD" });
    },

    async logout() {
      await chrome.runtime.sendMessage({ type: "CLEAR_SESSION" });
    },
  };
}
