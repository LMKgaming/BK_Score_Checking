import { describe, it, expect } from "vitest";
import {
  normalizeBkNetId,
  decodeJwtPayload,
  extractStudentId,
  isTokenExpired,
} from "../src/jwt.js";

function makeToken(payloadObj) {
  const header = Buffer.from(JSON.stringify({ alg: "HS256", typ: "JWT" })).toString("base64url");
  const payload = Buffer.from(JSON.stringify(payloadObj)).toString("base64url");
  return `${header}.${payload}.signature`;
}

describe("jwt helpers", () => {
  it("normalizes BKNetID by trimming, lowercasing, and stripping @hcmut.edu.vn", () => {
    expect(normalizeBkNetId("  Nguyen.VanA@HCMUT.edu.vn  ")).toBe("nguyen.vana");
    expect(normalizeBkNetId("student.demo")).toBe("student.demo");
    expect(normalizeBkNetId("  ")).toBe("");
    expect(normalizeBkNetId(null)).toBe("");
  });

  it("decodes base64url JWT payload with hyphens and underscores", () => {
    const token = makeToken({ sub: "2310001", note: "a+b/c>d?e", exp: 1800000000 });
    const payload = decodeJwtPayload(token);
    expect(payload.sub).toBe("2310001");
    expect(payload.note).toBe("a+b/c>d?e");
    expect(payload.exp).toBe(1800000000);
  });

  it("throws on malformed JWT tokens", () => {
    expect(() => decodeJwtPayload("")).toThrow();
    expect(() => decodeJwtPayload("not-a-jwt")).toThrow();
    expect(() => decodeJwtPayload("a.!!!.c")).toThrow();
  });

  it("extracts studentId from sub claim", () => {
    const token = makeToken({ sub: "2310001", exp: 1800000000 });
    expect(extractStudentId(token)).toBe("2310001");
    expect(() => extractStudentId(makeToken({ iat: 100 }))).toThrow();
  });

  it("checks token expiration with buffer", () => {
    const token = makeToken({ sub: "2310001", exp: 1000 });
    expect(isTokenExpired(token, 999)).toBe(false);
    expect(isTokenExpired(token, 1000)).toBe(true);
    expect(isTokenExpired(token, 1200)).toBe(true);
    expect(isTokenExpired("invalid", 500)).toBe(true);
  });
});
