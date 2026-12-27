export function normalizeBkNetId(input) {
  if (typeof input !== "string") return "";
  return input
    .trim()
    .toLowerCase()
    .replace(/@hcmut\.edu\.vn$/i, "");
}

function decodeBase64Url(segment) {
  if (typeof segment !== "string" || !segment) {
    throw new Error("Invalid base64url segment");
  }
  const normalized = segment.replace(/-/g, "+").replace(/_/g, "/");
  const padding = (4 - (normalized.length % 4)) % 4;
  const padded = normalized + "=".repeat(padding);
  const binary = globalThis.atob(padded);
  const bytes = Uint8Array.from(binary, (c) => c.charCodeAt(0));
  return new TextDecoder("utf-8").decode(bytes);
}

export function decodeJwtPayload(token) {
  if (typeof token !== "string") {
    throw new Error("Token must be a string");
  }
  const trimmed = token.trim();
  const parts = trimmed.split(".");
  if (parts.length !== 3 || !parts[1]) {
    throw new Error("Invalid JWT format");
  }
  const jsonText = decodeBase64Url(parts[1]);
  const payload = JSON.parse(jsonText);
  if (!payload || typeof payload !== "object") {
    throw new Error("Invalid JWT payload");
  }
  return payload;
}

export function extractStudentId(token) {
  const payload = decodeJwtPayload(token);
  const sub = payload.sub;
  if (sub === undefined || sub === null || String(sub).trim() === "") {
    throw new Error("JWT missing student ID (sub)");
  }
  return String(sub).trim();
}

export function isTokenExpired(token, nowSec = Math.floor(Date.now() / 1000)) {
  try {
    const payload = decodeJwtPayload(token);
    if (typeof payload.exp !== "number") return false;
    return payload.exp <= nowSec;
  } catch {
    return true;
  }
}
