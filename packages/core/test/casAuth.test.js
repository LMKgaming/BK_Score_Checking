import { describe, it, expect } from "vitest";
import { loginWithCas, CasAuthError } from "../src/casAuth.js";

function makeJwt(payload) {
  const h = Buffer.from(JSON.stringify({ alg: "HS256" })).toString("base64url");
  const p = Buffer.from(JSON.stringify(payload)).toString("base64url");
  return `${h}.${p}.sig`;
}

function makeRes(body, { status = 200, headers = {} } = {}) {
  const map = new Map(Object.entries(headers).map(([k, v]) => [k.toLowerCase(), v]));
  return {
    status,
    ok: status >= 200 && status < 300,
    headers: {
      get(key) {
        const val = map.get(key.toLowerCase());
        if (Array.isArray(val)) return val.join(", ");
        return val ?? null;
      },
      getSetCookie() {
        const val = map.get("set-cookie");
        if (!val) return [];
        return Array.isArray(val) ? val : [val];
      },
    },
    async text() {
      return body;
    },
  };
}

describe("loginWithCas", () => {
  it("completes multi-hop HTTP CAS login preserving cookies and normalizes email", async () => {
    const fakeToken = makeJwt({ sub: "2310001", exp: 1900000000 });
    const calls = [];

    const fetchImpl = async (url, init = {}) => {
      calls.push({ url, method: init.method || "GET", body: init.body, cookie: init.headers?.Cookie });
      if (calls.length === 1) {
        return makeRes(
          `<form action="/cas/login;jsessionid=ABC?service=https%3A%2F%2Fmybk.hcmut.edu.vn%2Fapp%2Flogin%2Fcas">
            <input type="hidden" name="lt" value="LT-123" />
            <input type="hidden" name="execution" value="e1s1" />
          </form>`,
          { status: 200, headers: { "set-cookie": ["JSESSIONID=ABC; Path=/cas"] } }
        );
      }
      if (calls.length === 2) {
        expect(init.body).toContain("username=student.demo");
        expect(init.headers?.Cookie).toContain("JSESSIONID=ABC");
        return makeRes("", {
          status: 302,
          headers: { location: "https://mybk.hcmut.edu.vn/app/login/cas?ticket=ST-999" },
        });
      }
      if (calls.length === 3) {
        return makeRes("", {
          status: 302,
          headers: {
            location: "http://mybk.hcmut.edu.vn/app/",
            "set-cookie": ["MYBK_SID=S1; Path=/", "MYBK_LANG=vi; Path=/"],
          },
        });
      }
      if (calls.length === 4) {
        expect(init.headers?.Cookie).toContain("MYBK_SID=S1");
        expect(init.headers?.Cookie).toContain("MYBK_LANG=vi");
        return makeRes("", {
          status: 301,
          headers: { location: "https://mybk.hcmut.edu.vn/app/" },
        });
      }
      return makeRes(`<input type="hidden" id="hid_Token" value="${fakeToken}" />`, { status: 200 });
    };

    const result = await loginWithCas("  Student.Demo@HCMUT.edu.vn ", "secret-pass", { fetchImpl });
    expect(result.token).toBe(fakeToken);
    expect(result.mssv).toBe("2310001");
    expect(result.expiresAt).toBe(1900000000);
  });

  it("throws INVALID_CREDENTIALS when CAS returns HTTP 200 with error message", async () => {
    let step = 0;
    const fetchImpl = async () => {
      step += 1;
      if (step === 1) {
        return makeRes(
          `<form action="/cas/login"><input name="lt" value="LT-1" /><input name="execution" value="e1s1" /></form>`,
          { status: 200 }
        );
      }
      return makeRes(`<div id="msg" class="errors">Invalid credentials.</div>`, { status: 200 });
    };

    await expect(loginWithCas("student.demo", "wrong-secret", { fetchImpl })).rejects.toSatisfy(
      (err) =>
        err instanceof CasAuthError &&
        err.code === "INVALID_CREDENTIALS" &&
        !err.message.includes("wrong-secret")
    );
  });

  it("throws CAPTCHA_REQUIRED when CAS page contains CAPTCHA markup", async () => {
    const fetchImpl = async () =>
      makeRes(`<div class="g-recaptcha"></div><input name="lt" value="LT-1" />`, { status: 200 });

    await expect(loginWithCas("student.demo", "secret", { fetchImpl })).rejects.toSatisfy(
      (err) => err instanceof CasAuthError && err.code === "CAPTCHA_REQUIRED"
    );
  });

  it("wraps network error without leaking password", async () => {
    const fetchImpl = async () => {
      throw new Error("socket hang up");
    };
    await expect(loginWithCas("student.demo", "super-secret-pw", { fetchImpl })).rejects.toSatisfy(
      (err) =>
        err instanceof CasAuthError &&
        err.code === "NETWORK_ERROR" &&
        !err.message.includes("super-secret-pw")
    );
  });
});
