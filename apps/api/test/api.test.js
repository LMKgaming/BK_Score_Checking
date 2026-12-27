import http from "node:http";
import { describe, it, expect, afterEach } from "vitest";
import { createApp } from "../src/app.js";
import { CasAuthError, MyBkApiError } from "@bksc/core";
import healthHandler from "../../../api/health.js";
import loginHandler from "../../../api/auth/login.js";
import bundleHandler from "../../../api/academic/bundle.js";
import earlyGradesHandler from "../../../api/academic/early-grades.js";

function makeJwt(payload) {
  const h = Buffer.from(JSON.stringify({ alg: "HS256" })).toString("base64url");
  const p = Buffer.from(JSON.stringify(payload)).toString("base64url");
  return `${h}.${p}.sig`;
}

let servers = [];
async function startTestServer(options = {}) {
  const app = createApp(options);
  const server = await new Promise((resolve) => {
    const s = app.listen(0, "127.0.0.1", () => resolve(s));
  });
  servers.push(server);
  const addr = server.address();
  return `http://127.0.0.1:${addr.port}`;
}

afterEach(async () => {
  await Promise.all(
    servers.map(
      (s) =>
        new Promise((resolve) => {
          s.close(() => resolve());
        })
    )
  );
  servers = [];
});

describe("apps/api stateless proxy", () => {
  const validToken = makeJwt({ sub: "2310001", exp: Math.floor(Date.now() / 1000) + 3600 });
  const expiredToken = makeJwt({ sub: "2310001", exp: 100 });
  const fakeBundle = {
    profile: { mssv: "2310001", fullName: "NGUYEN VAN A" },
    gpaSummary: { gpa4Exact: 3.5 },
  };

  it("returns ok on /api/health with no-store header", async () => {
    const base = await startTestServer();
    const res = await fetch(`${base}/api/health`);
    expect(res.status).toBe(200);
    expect(res.headers.get("cache-control")).toContain("no-store");
    expect(await res.json()).toEqual({ status: "ok" });
  });

  it("logs in via CAS, returns token and bundle, never caches response", async () => {
    const base = await startTestServer({
      loginFn: async (u, p) => {
        expect(u).toBe("student.demo");
        expect(p).toBe("pw123");
        return { token: validToken, mssv: "2310001", expiresAt: 1900000000 };
      },
      bundleFn: async (t) => {
        expect(t).toBe(validToken);
        return fakeBundle;
      },
    });

    const res = await fetch(`${base}/api/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ username: "student.demo", password: "pw123" }),
    });
    expect(res.status).toBe(200);
    expect(res.headers.get("cache-control")).toContain("no-store");
    const json = await res.json();
    expect(json.token).toBe(validToken);
    expect(json.data.profile.mssv).toBe("2310001");
  });

  it("maps invalid credentials to 401 and CAPTCHA to 403", async () => {
    const base401 = await startTestServer({
      loginFn: async () => {
        throw new CasAuthError("INVALID_CREDENTIALS", "Sai tài khoản hoặc mật khẩu.");
      },
    });
    const r401 = await fetch(`${base401}/api/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ username: "a", password: "b" }),
    });
    expect(r401.status).toBe(401);

    const base403 = await startTestServer({
      loginFn: async () => {
        throw new CasAuthError("CAPTCHA_REQUIRED", "Yêu cầu CAPTCHA.");
      },
    });
    const r403 = await fetch(`${base403}/api/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ username: "a", password: "b" }),
    });
    expect(r403.status).toBe(403);
  });

  it("handles cross-module CasAuthError objects by name without returning 500", async () => {
    const base = await startTestServer({
      loginFn: async () => {
        const err = new Error("Sai BKNetID hoặc mật khẩu.");
        err.name = "CasAuthError";
        err.code = "INVALID_CREDENTIALS";
        throw err;
      },
    });
    const res = await fetch(`${base}/api/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ username: "a", password: "b" }),
    });
    expect(res.status).toBe(401);
  });

  it("enforces rate limiting on /api/auth/login with 429", async () => {
    const base = await startTestServer({
      rateLimitMax: 2,
      loginFn: async () => ({ token: validToken, mssv: "2310001", expiresAt: 1900000000 }),
      bundleFn: async () => fakeBundle,
    });
    for (let i = 0; i < 2; i++) {
      const r = await fetch(`${base}/api/auth/login`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username: "a", password: "b" }),
      });
      expect(r.status).toBe(200);
    }
    const blocked = await fetch(`${base}/api/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ username: "a", password: "b" }),
    });
    expect(blocked.status).toBe(429);
  });

  it("rejects missing/expired Bearer token on /api/academic/bundle with 401", async () => {
    const base = await startTestServer({
      bundleFn: async () => fakeBundle,
    });
    expect((await fetch(`${base}/api/academic/bundle`)).status).toBe(401);
    expect(
      (
        await fetch(`${base}/api/academic/bundle`, {
          headers: { Authorization: `Bearer ${expiredToken}` },
        })
      ).status
    ).toBe(401);

    const ok = await fetch(`${base}/api/academic/bundle`, {
      headers: { Authorization: `Bearer ${validToken}` },
    });
    expect(ok.status).toBe(200);
  });

  it("validates semester query on /api/academic/early-grades", async () => {
    const base = await startTestServer({
      earlyGradesFn: async (_t, sem) => [{ maMonHoc: "CS101", maHocKy: `20${sem}` }],
    });
    const bad1 = await fetch(`${base}/api/academic/early-grades`, {
      headers: { Authorization: `Bearer ${validToken}` },
    });
    expect(bad1.status).toBe(400);

    const bad2 = await fetch(`${base}/api/academic/early-grades?semester=20261`, {
      headers: { Authorization: `Bearer ${validToken}` },
    });
    expect(bad2.status).toBe(400);

    const good = await fetch(`${base}/api/academic/early-grades?semester=261`, {
      headers: { Authorization: `Bearer ${validToken}` },
    });
    expect(good.status).toBe(200);
    const json = await good.json();
    expect(json.semester).toBe("261");
    expect(json.subjects).toHaveLength(1);
  });

  it("propagates TOKEN_EXPIRED from upstream MyBkApiError as 401", async () => {
    const base = await startTestServer({
      bundleFn: async () => {
        throw new MyBkApiError("TOKEN_EXPIRED", "Expired", 401);
      },
    });
    const res = await fetch(`${base}/api/academic/bundle`, {
      headers: { Authorization: `Bearer ${validToken}` },
    });
    expect(res.status).toBe(401);
  });

  it("isolates /api/auth/login rate limits per X-Forwarded-For IP when trustProxy is enabled", async () => {
    const base = await startTestServer({
      rateLimitMax: 2,
      trustProxy: 1,
      loginFn: async () => ({ token: validToken, mssv: "2310001", expiresAt: 1900000000 }),
      bundleFn: async () => fakeBundle,
    });
    const postFrom = (ip) =>
      fetch(`${base}/api/auth/login`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-Forwarded-For": ip,
        },
        body: JSON.stringify({ username: "a", password: "b" }),
      });

    expect((await postFrom("203.0.113.10")).status).toBe(200);
    expect((await postFrom("203.0.113.10")).status).toBe(200);
    expect((await postFrom("203.0.113.10")).status).toBe(429);
    expect((await postFrom("203.0.113.11")).status).toBe(200);
  });

  it("serves all literal Vercel serverless route handlers without 404", async () => {
    const startHandler = async (handler) => {
      const server = await new Promise((resolve) => {
        const s = http.createServer(handler);
        s.listen(0, "127.0.0.1", () => resolve(s));
      });
      servers.push(server);
      return `http://127.0.0.1:${server.address().port}`;
    };

    const healthRes = await fetch(`${await startHandler(healthHandler)}/api/health`);
    expect(healthRes.status).toBe(200);
    expect(healthRes.headers.get("cache-control")).toContain("no-store");
    expect(await healthRes.json()).toEqual({ status: "ok" });

    const loginRes = await fetch(`${await startHandler(loginHandler)}/api/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ username: "", password: "" }),
    });
    expect(loginRes.status).toBe(400);
    expect((await loginRes.json()).code).toBe("INVALID_INPUT");

    const bundleRes = await fetch(`${await startHandler(bundleHandler)}/api/academic/bundle`);
    expect(bundleRes.status).toBe(401);
    expect((await bundleRes.json()).code).toBe("TOKEN_EXPIRED");

    const earlyRes = await fetch(
      `${await startHandler(earlyGradesHandler)}/api/academic/early-grades?semester=261`
    );
    expect(earlyRes.status).toBe(401);
    expect((await earlyRes.json()).code).toBe("TOKEN_EXPIRED");
  });
});
