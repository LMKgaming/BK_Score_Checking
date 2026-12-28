import { describe, it, expect } from "vitest";
import {
  fetchStudentBundle,
  fetchEarlyGrades,
  fetchSocialWorkDays,
  MyBkApiError,
} from "../src/mybkClient.js";

function makeJwt(payload) {
  const h = Buffer.from(JSON.stringify({ alg: "HS256" })).toString("base64url");
  const p = Buffer.from(JSON.stringify(payload)).toString("base64url");
  return `${h}.${p}.sig`;
}

function jsonRes(data, status = 200) {
  return {
    status,
    ok: status >= 200 && status < 300,
    async json() {
      return { code: "200", msg: "ok", data };
    },
    async text() {
      return JSON.stringify({ code: "200", msg: "ok", data });
    },
  };
}

describe("mybkClient", () => {
  const token = makeJwt({ sub: "2310001", exp: Math.floor(Date.now() / 1000) + 3600 });

  it("sends raw JWT Authorization header, groups ctdtBlocks, and strips PII", async () => {
    const seen = [];
    const fetchImpl = async (url, init = {}) => {
      seen.push({ url, auth: init.headers?.Authorization, body: init.body });
      if (url.includes("thong-tin-mo-ta-ctdt")) {
        return jsonRes({
          masv: "2310001",
          malop: "MT23DEMO",
          hovaten: "NGUYEN VAN A",
          sotctl: "8/16",
          tbtlhe10: "8.50/10",
          tbtlhe4: "3.5/4.0",
          mactdt: "DH_TEST",
          tenctdt: "Khoa học Máy tính",
          tenkhoa: "Khoa KH&KT Máy tính",
          capnhatcuoi: "01/12/2026 10:00",
          soCccd: "000000000000",
          phoneNumber: "0900000000",
          dateOfBirth: "01/01/2005",
          address: "Hidden",
          personalEmail: "secret@gmail.com",
        });
      }
      if (url.includes("danh-sach-mon-hoc-ctdt")) {
        return jsonRes([
          {
            khoikienthucid: 1,
            tenkhoikienthuc: "Cơ sở ngành",
            loaikhoikienthuc: "<b>Bắt buộc</b>",
            tcyeucau: 8,
            tcdat: 4,
            hoanthanh: "0",
            khoikienthucbatbuoc: "1",
            mamonhoc: "CS101",
            tenmonhoc: "Lập trình",
            sotc: 4,
            diemso: 9.0,
            diemchu: "A",
            diemdat: "1",
          },
          {
            khoikienthucid: 1,
            tenkhoikienthuc: "Cơ sở ngành",
            loaikhoikienthuc: "<b>Bắt buộc</b>",
            tcyeucau: 8,
            tcdat: 4,
            hoanthanh: "0",
            khoikienthucbatbuoc: "1",
            mamonhoc: "CS102",
            tenmonhoc: "Hệ điều hành",
            sotc: 4,
            diemso: null,
            diemchu: "--",
            diemdat: "0",
          },
        ]);
      }
      if (url.includes("danh-sach-mon-hoc-ngoai-")) {
        return jsonRes([]);
      }
      if (url.includes("BANGDIEM_MONHOC")) {
        return jsonRes([
          { maHocKy: "20231", maMonHoc: "CS101", tenMonHoc: "Lập trình", soTinChi: 4, diemSo: 9.0, diemChu: "A", diemDat: "1" },
          { maHocKy: "20232", maMonHoc: "CS103", tenMonHoc: "Mạng", soTinChi: 4, diemSo: 7.5, diemChu: "B", diemDat: "1" },
        ]);
      }
      if (url.includes("BANGDIEM_HOCKY")) {
        return jsonRes([{ maNamHocHocKy: "20231", soTCTLHocKy: 4, diemTBTLHocKy: "4.0", soTCTLChung: "4", diemTBTLChung: "4.0" }]);
      }
      if (url.includes("BANGDIEM_HOCBONG_HOCKY")) {
        // Simulate partial endpoint failure
        return { status: 500, ok: false, async text() { return "fail"; } };
      }
      if (url.includes("thong-tin-mo-ta-bang-diem")) {
        return jsonRes({
          masv: "2310001",
          malop: "MT23DEMO",
          hovaten: "NGUYEN VAN A",
          namHocHocKyTen: "Năm học 2026 - 2027 / Học kỳ 1",
        });
      }
      if (url.includes("subject-grade/detail")) {
        return jsonRes([]);
      }
      if (url.includes("social-workdays/by-student-code")) {
        return jsonRes({
          studentCode: "2310001",
          fullName: "NGUYEN VAN A",
          numOfSocialWorkDays: 12.5,
          participationActivities: [
            { id: 1, name: "Hoat dong A", isCanceled: false },
            { id: 2, name: "Hoat dong B", isCanceled: true },
            { id: 3, name: "Hoat dong C", isCanceled: false },
          ],
        });
      }
      return jsonRes([]);
    };

    const bundle = await fetchStudentBundle(token, { fetchImpl });

    // Raw JWT without Bearer prefix
    for (const req of seen) {
      expect(req.auth).toBe(token);
      expect(req.auth.startsWith("Bearer ")).toBe(false);
    }
    expect(seen.find((r) => r.url.includes("thong-tin-mo-ta-ctdt")).body).toBe(JSON.stringify("MYSEF"));
    expect(seen.find((r) => r.url.includes("BANGDIEM_MONHOC")).body).toBe(JSON.stringify("2310001"));
    expect(seen.some((r) => r.url.includes("social-workdays/by-student-code/2310001"))).toBe(true);

    // PII stripped
    const rawStr = JSON.stringify(bundle);
    expect(rawStr).not.toContain("000000000000");
    expect(rawStr).not.toContain("0900000000");
    expect(rawStr).not.toContain("secret@gmail.com");
    expect(rawStr).not.toContain("01/01/2005");
    expect(rawStr).not.toContain("studentCode");
    expect(rawStr).not.toContain("participationActivities");

    // Partial failure handled cleanly
    expect(bundle.scholarshipSemesters).toEqual([]);
    expect(bundle.socialWork).toEqual({ totalDays: 12.5, activityCount: 2 });
    expect(bundle.currentSemesterCode).toBe("261");
    expect(bundle.ctdtBlocks).toHaveLength(1);
    expect(bundle.ctdtBlocks[0].courses).toHaveLength(2);
    expect(bundle.gpaSummary.gradedCredits).toBe(8);
    expect(bundle.gpaSummary.gpa4Exact).toBeCloseTo(3.5, 4);
  });

  it("fetchStudentBundle degrades gracefully to socialWork: null when CTXH endpoint fails", async () => {
    const fetchImpl = async (url) => {
      if (url.includes("social-workdays/by-student-code")) {
        return { status: 500, ok: false, async text() { return "server error"; } };
      }
      if (url.includes("thong-tin-mo-ta-ctdt")) {
        return jsonRes({ masv: "2310001", sotctl: "4/128" });
      }
      if (url.includes("BANGDIEM_MONHOC")) {
        return jsonRes([
          { maHocKy: "20231", maMonHoc: "CS101", tenMonHoc: "Lap trinh", soTinChi: 4, diemSo: 9.0, diemChu: "A", diemDat: "1" },
        ]);
      }
      if (url.includes("thong-tin-mo-ta-bang-diem")) {
        return jsonRes({ masv: "2310001", namHocHocKyTen: "Năm học 2026 - 2027 / Học kỳ 1" });
      }
      return jsonRes([]);
    };

    const bundle = await fetchStudentBundle(token, { fetchImpl });
    expect(bundle.socialWork).toBeNull();
    expect(bundle.gpaSummary.gradedCredits).toBe(4);
  });

  it("fetchSocialWorkDays sanitizes valid responses, returns null for invalid days, and rejects expired tokens", async () => {
    const validFetch = async (url, init = {}) => {
      expect(url).toContain("social-workdays/by-student-code/2310001");
      expect(init.method).toBe("GET");
      expect(init.headers?.Authorization).toBe(token);
      expect(init.headers?.Accept).toBe("application/json");
      return jsonRes({
        studentCode: "2310001",
        fullName: "NGUYEN VAN A",
        numOfSocialWorkDays: "14.256",
        participationActivities: [
          { isCanceled: false },
          { isCanceled: true },
          {},
        ],
      });
    };
    const res = await fetchSocialWorkDays(token, { fetchImpl: validFetch });
    expect(res).toEqual({ totalDays: 14.26, activityCount: 2 });
    expect(Object.keys(res)).toEqual(["totalDays", "activityCount"]);

    for (const badDays of [null, undefined, "", true, false, -1, Number.NaN, "abc"]) {
      const badRes = await fetchSocialWorkDays(token, {
        fetchImpl: async () => jsonRes({ numOfSocialWorkDays: badDays }),
      });
      expect(badRes).toBeNull();
    }

    const expired = makeJwt({ sub: "2310001", exp: 100 });
    await expect(
      fetchSocialWorkDays(expired, { fetchImpl: async () => jsonRes({}) })
    ).rejects.toSatisfy(
      (err) => err instanceof MyBkApiError && err.code === "TOKEN_EXPIRED"
    );
  });

  it("fetchEarlyGrades returns normalized array and handles empty list", async () => {
    const fetchImpl = async (url) => {
      expect(url).toContain("studentId=2310001");
      expect(url).toContain("semesterYear=20261");
      return jsonRes([]);
    };
    const res = await fetchEarlyGrades(token, "261", { fetchImpl });
    expect(res).toEqual([]);
  });

  it("rejects expired token immediately with TOKEN_EXPIRED", async () => {
    const expired = makeJwt({ sub: "2310001", exp: 100 });
    await expect(fetchEarlyGrades(expired, "261", { fetchImpl: async () => jsonRes([]) })).rejects.toSatisfy(
      (err) => err instanceof MyBkApiError && err.code === "TOKEN_EXPIRED"
    );
  });
});
