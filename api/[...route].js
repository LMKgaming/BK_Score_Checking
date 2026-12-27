import { createApp } from "../apps/api/src/app.js";

function buildAllowedOrigins() {
  const origins = new Set();

  if (typeof process.env.ALLOWED_ORIGIN === "string" && process.env.ALLOWED_ORIGIN.trim()) {
    for (const part of process.env.ALLOWED_ORIGIN.split(",")) {
      const trimmed = part.trim();
      if (trimmed) origins.add(trimmed);
    }
  }

  for (const rawHost of [
    process.env.VERCEL_URL,
    process.env.VERCEL_BRANCH_URL,
    process.env.VERCEL_PROJECT_PRODUCTION_URL,
  ]) {
    if (typeof rawHost === "string" && rawHost.trim()) {
      const cleanHost = rawHost.trim().replace(/^https?:\/\//i, "").replace(/\/+$/, "");
      if (cleanHost) origins.add(`https://${cleanHost}`);
    }
  }

  return origins.size > 0 ? [...origins] : undefined;
}

const parsedRateLimit = Number.parseInt(process.env.RATE_LIMIT_MAX || "10", 10);

export default createApp({
  allowedOrigins: buildAllowedOrigins(),
  rateLimitMax: Number.isFinite(parsedRateLimit) ? parsedRateLimit : 10,
  trustProxy: 1,
});
