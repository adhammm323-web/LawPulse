/* Access tokens (short-lived JWT, sent as a Bearer header) and
   refresh tokens (random opaque value in an HttpOnly cookie, stored only as a SHA-256 hash). */
"use strict";

const crypto = require("crypto");
const jwt = require("jsonwebtoken");
const env = require("../config/environment");

const JWT_OPTIONS = { algorithm: "HS256", issuer: "law-pulse", audience: "law-pulse-web" };

function signAccessToken(user) {
  return jwt.sign({ role: user.role }, env.JWT_ACCESS_SECRET, {
    ...JWT_OPTIONS,
    subject: String(user.id),
    jwtid: crypto.randomUUID(), // unique per token, even when two are signed in the same second
    expiresIn: env.JWT_ACCESS_TTL,
  });
}

/** Returns the decoded payload or throws (TokenExpiredError / JsonWebTokenError). */
function verifyAccessToken(token) {
  return jwt.verify(token, env.JWT_ACCESS_SECRET, {
    algorithms: [JWT_OPTIONS.algorithm],
    issuer: JWT_OPTIONS.issuer,
    audience: JWT_OPTIONS.audience,
  });
}

const newRefreshToken = () => crypto.randomBytes(48).toString("base64url");
const hashToken = (token) => crypto.createHash("sha256").update(token).digest("hex");
const refreshExpiry = () => new Date(Date.now() + env.REFRESH_TOKEN_TTL_DAYS * 86400000);

// ---------- refresh cookie ----------
const REFRESH_COOKIE = "lp_refresh";
const REFRESH_COOKIE_PATH = "/api/v1/auth"; // the browser sends it only to auth endpoints

function refreshCookieOptions() {
  return {
    httpOnly: true, // not readable from JavaScript
    secure: env.isProduction, // HTTPS only in production
    sameSite: "strict", // never sent on cross-site requests (CSRF)
    path: REFRESH_COOKIE_PATH,
  };
}

function setRefreshCookie(res, token, expiresAt) {
  res.cookie(REFRESH_COOKIE, token, { ...refreshCookieOptions(), expires: expiresAt });
}

function clearRefreshCookie(res) {
  res.clearCookie(REFRESH_COOKIE, refreshCookieOptions());
}

module.exports = {
  signAccessToken,
  verifyAccessToken,
  newRefreshToken,
  hashToken,
  refreshExpiry,
  setRefreshCookie,
  clearRefreshCookie,
  REFRESH_COOKIE,
  REFRESH_COOKIE_PATH,
};
