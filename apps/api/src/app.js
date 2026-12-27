import express from "express";
import cors from "cors";
import rateLimit from "express-rate-limit";
import {
  CasAuthError,
  MyBkApiError,
  fetchEarlyGrades,
  fetchStudentBundle,
  isTokenExpired,
  loginWithCas,
} from "@bksc/core";

function parseAllowedOrigins(raw) {
  if (Array.isArray(raw)) return raw;
  if (typeof raw === "string" && raw.trim()) {
    return raw
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
  }
  return ["http://localhost:5173", "http://127.0.0.1:5173"];
}

function extractBearerToken(req) {
  const header = req.headers.authorization;
  if (typeof header !== "string") return null;
  const match = header.match(/^Bearer\s+(.+)$/i);
  return match ? match[1].trim() : null;
}

function handleDomainError(res, err) {
  if (err instanceof CasAuthError || err?.name === "CasAuthError") {
    if (err.code === "CAPTCHA_REQUIRED") {
      return res.status(403).json({ code: err.code, error: err.message });
    }
    if (err.code === "INVALID_CREDENTIALS") {
      return res.status(401).json({ code: err.code, error: err.message });
    }
    return res.status(502).json({ code: err.code, error: err.message });
  }
  if (err instanceof MyBkApiError || err?.name === "MyBkApiError") {
    if (err.code === "TOKEN_EXPIRED") {
      return res.status(401).json({ code: err.code, error: err.message });
    }
    if (err.code === "INVALID_SEMESTER") {
      return res.status(400).json({ code: err.code, error: err.message });
    }
    return res.status(502).json({ code: err.code, error: err.message });
  }
  return res.status(500).json({ error: "Đã xảy ra lỗi hệ thống." });
}

function parseTrustProxy(raw) {
  if (raw === true || raw === "true") return 1;
  if (typeof raw === "number" && Number.isFinite(raw)) return raw;
  if (typeof raw === "string") {
    const trimmed = raw.trim();
    if (/^\d+$/.test(trimmed)) return Number.parseInt(trimmed, 10);
    return trimmed;
  }
  return raw;
}

export function createApp({
  loginFn = loginWithCas,
  bundleFn = fetchStudentBundle,
  earlyGradesFn = fetchEarlyGrades,
  allowedOrigins = process.env.ALLOWED_ORIGIN,
  rateLimitMax = 10,
  trustProxy = process.env.TRUST_PROXY,
} = {}) {
  const app = express();
  app.disable("x-powered-by");

  if (
    trustProxy !== undefined &&
    trustProxy !== "" &&
    trustProxy !== false &&
    trustProxy !== "false"
  ) {
    app.set("trust proxy", parseTrustProxy(trustProxy));
  }

  const allowList = parseAllowedOrigins(allowedOrigins);
  app.use(
    cors({
      origin(origin, callback) {
        if (!origin || allowList.includes("*") || allowList.includes(origin)) {
          return callback(null, true);
        }
        return callback(null, false);
      },
      credentials: false,
      allowedHeaders: ["Content-Type", "Authorization"],
      methods: ["GET", "POST", "OPTIONS"],
    })
  );

  app.use("/api", (_req, res, next) => {
    res.setHeader("Cache-Control", "no-store");
    res.setHeader("Pragma", "no-cache");
    res.setHeader("X-Content-Type-Options", "nosniff");
    next();
  });

  app.use(express.json({ limit: "16kb" }));

  const loginLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: rateLimitMax,
    standardHeaders: true,
    legacyHeaders: false,
    message: {
      code: "RATE_LIMITED",
      error: "Bạn đã thử đăng nhập quá nhiều lần. Vui lòng thử lại sau 15 phút.",
    },
  });

  app.get("/api/health", (_req, res) => {
    res.json({ status: "ok" });
  });

  app.post("/api/auth/login", loginLimiter, async (req, res) => {
    const username = typeof req.body?.username === "string" ? req.body.username : "";
    const password = typeof req.body?.password === "string" ? req.body.password : "";
    if (!username.trim() || !password) {
      return res
        .status(400)
        .json({ code: "INVALID_INPUT", error: "Vui lòng nhập đầy đủ BKNetID và mật khẩu." });
    }

    try {
      const auth = await loginFn(username, password);
      const data = await bundleFn(auth.token);
      return res.json({
        token: auth.token,
        expiresAt: auth.expiresAt,
        data,
      });
    } catch (err) {
      return handleDomainError(res, err);
    }
  });

  app.get("/api/academic/bundle", async (req, res) => {
    const token = extractBearerToken(req);
    if (!token || isTokenExpired(token)) {
      return res
        .status(401)
        .json({ code: "TOKEN_EXPIRED", error: "Phiên đăng nhập không hợp lệ hoặc đã hết hạn." });
    }
    try {
      const data = await bundleFn(token);
      return res.json({ data });
    } catch (err) {
      return handleDomainError(res, err);
    }
  });

  app.get("/api/academic/early-grades", async (req, res) => {
    const token = extractBearerToken(req);
    if (!token || isTokenExpired(token)) {
      return res
        .status(401)
        .json({ code: "TOKEN_EXPIRED", error: "Phiên đăng nhập không hợp lệ hoặc đã hết hạn." });
    }
    const semester = String(req.query?.semester || "").trim();
    if (!/^\d{3}$/.test(semester)) {
      return res
        .status(400)
        .json({ code: "INVALID_SEMESTER", error: "Mã học kỳ phải gồm đúng 3 chữ số (vd: 261)." });
    }
    try {
      const subjects = await earlyGradesFn(token, semester);
      return res.json({ semester, subjects });
    } catch (err) {
      return handleDomainError(res, err);
    }
  });

  return app;
}
