import { CAS_LOGIN_URL } from "./constants.js";
import { decodeJwtPayload, extractStudentId, normalizeBkNetId } from "./jwt.js";

export class CasAuthError extends Error {
  constructor(code, message) {
    super(message);
    this.name = "CasAuthError";
    this.code = code;
  }
}

const CAPTCHA_PATTERN =
  /(g-recaptcha|h-captcha|cf-turnstile|iframe[^>]*captcha|id=["']captcha["']|name=["']captcha["'])/i;

function getSetCookies(headers) {
  if (!headers) return [];
  if (typeof headers.getSetCookie === "function") {
    return headers.getSetCookie();
  }
  const single = typeof headers.get === "function" ? headers.get("set-cookie") : null;
  return single ? [single] : [];
}

function mergeCookies(jar, headers) {
  for (const raw of getSetCookies(headers)) {
    const pair = String(raw).split(";")[0];
    const eqIdx = pair.indexOf("=");
    if (eqIdx > 0) {
      jar.set(pair.slice(0, eqIdx).trim(), pair.slice(eqIdx + 1).trim());
    }
  }
}

function serializeCookies(jar) {
  return [...jar.entries()].map(([k, v]) => `${k}=${v}`).join("; ");
}

function extractInputValue(html, name) {
  const r1 = new RegExp(`name=["']${name}["'][^>]*value=["']([^"']*)["']`, "i");
  const r2 = new RegExp(`value=["']([^"']*)["'][^>]*name=["']${name}["']`, "i");
  return html.match(r1)?.[1] ?? html.match(r2)?.[1] ?? "";
}

function extractHidToken(html) {
  return (
    html.match(/id=["']hid_Token["'][^>]*value=["']([^"']+)["']/i)?.[1] ??
    html.match(/value=["']([^"']+)["'][^>]*id=["']hid_Token["']/i)?.[1] ??
    null
  );
}

function extractCasErrorMessage(html) {
  const match =
    html.match(/id=["']msg["'][^>]*>([\s\S]*?)<\/div>/i) ||
    html.match(/class=["'][^"']*errors[^"']*["'][^>]*>([\s\S]*?)<\/div>/i);
  if (!match) return "";
  return match[1].replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
}

async function fetchWithTimeout(fetchImpl, url, init, timeoutMs) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetchImpl(url, { ...init, signal: controller.signal });
  } catch (err) {
    if (err?.name === "AbortError") {
      throw new CasAuthError("NETWORK_ERROR", "Kết nối tới hệ thống xác thực HCMUT bị quá thời gian.");
    }
    throw new CasAuthError("NETWORK_ERROR", "Không thể kết nối tới hệ thống xác thực HCMUT.");
  } finally {
    clearTimeout(timer);
  }
}

export async function loginWithCas(
  username,
  password,
  { fetchImpl = fetch, timeoutMs = 15000 } = {}
) {
  const normalizedUser = normalizeBkNetId(username);
  if (!normalizedUser || typeof password !== "string" || password.length === 0) {
    throw new CasAuthError("INVALID_CREDENTIALS", "Vui lòng nhập đầy đủ BKNetID và mật khẩu.");
  }

  const casCookies = new Map();
  const r1 = await fetchWithTimeout(
    fetchImpl,
    CAS_LOGIN_URL,
    { redirect: "manual" },
    timeoutMs
  );
  mergeCookies(casCookies, r1.headers);
  const html1 = await r1.text();

  if (CAPTCHA_PATTERN.test(html1)) {
    throw new CasAuthError(
      "CAPTCHA_REQUIRED",
      "Trang đăng nhập CAS đang yêu cầu xác thực CAPTCHA. Vui lòng dùng tiện ích trình duyệt hoặc đăng nhập trực tiếp trên MyBK."
    );
  }

  const lt = extractInputValue(html1, "lt");
  const execution = extractInputValue(html1, "execution") || "e1s1";
  const formAction = html1.match(/<form[^>]*action=["']([^"']+)["']/i)?.[1];
  if (!lt) {
    throw new CasAuthError(
      "UPSTREAM_ERROR",
      "Không đọc được biểu mẫu đăng nhập từ CAS. Giao diện trường có thể đã thay đổi."
    );
  }

  const postUrl = formAction
    ? new URL(formAction.replace(/&amp;/g, "&"), CAS_LOGIN_URL).toString()
    : CAS_LOGIN_URL;

  const formBody = new URLSearchParams({
    username: normalizedUser,
    password,
    lt,
    execution,
    _eventId: "submit",
    submit: "Login",
  }).toString();

  const postHeaders = {
    "Content-Type": "application/x-www-form-urlencoded",
  };
  const casCookieHeader = serializeCookies(casCookies);
  if (casCookieHeader) {
    postHeaders.Cookie = casCookieHeader;
  }

  const r2 = await fetchWithTimeout(
    fetchImpl,
    postUrl,
    {
      method: "POST",
      headers: postHeaders,
      body: formBody,
      redirect: "manual",
    },
    timeoutMs
  );

  const location = r2.headers?.get("location");
  if (r2.status < 300 || r2.status >= 400 || !location) {
    const errHtml = await r2.text();
    if (CAPTCHA_PATTERN.test(errHtml)) {
      throw new CasAuthError(
        "CAPTCHA_REQUIRED",
        "Trang đăng nhập CAS đang yêu cầu xác thực CAPTCHA."
      );
    }
    const serverMsg = extractCasErrorMessage(errHtml);
    throw new CasAuthError(
      "INVALID_CREDENTIALS",
      serverMsg
        ? "BKNetID hoặc mật khẩu không chính xác."
        : "Đăng nhập CAS không thành công. Vui lòng kiểm tra lại tài khoản."
    );
  }

  const mybkCookies = new Map();
  let nextUrl = new URL(location, postUrl).toString();
  let finalHtml = "";

  for (let hop = 0; hop < 8 && nextUrl; hop += 1) {
    const headers = {};
    const cookieHeader = serializeCookies(mybkCookies);
    if (cookieHeader) {
      headers.Cookie = cookieHeader;
    }

    const res = await fetchWithTimeout(
      fetchImpl,
      nextUrl,
      { headers, redirect: "manual" },
      timeoutMs
    );
    mergeCookies(mybkCookies, res.headers);

    const nextLoc = res.headers?.get("location");
    if (res.status >= 300 && res.status < 400 && nextLoc) {
      nextUrl = new URL(nextLoc, nextUrl).toString();
    } else {
      finalHtml = await res.text();
      nextUrl = null;
    }
  }

  const token = extractHidToken(finalHtml);
  if (!token) {
    throw new CasAuthError(
      "UPSTREAM_ERROR",
      "Đăng nhập CAS thành công nhưng không tìm thấy phiên #hid_Token từ MyBK."
    );
  }

  const mssv = extractStudentId(token);
  const payload = decodeJwtPayload(token);

  return {
    token,
    mssv,
    expiresAt: typeof payload.exp === "number" ? payload.exp : null,
  };
}
