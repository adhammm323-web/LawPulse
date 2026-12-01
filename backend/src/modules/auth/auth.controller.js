/* HTTP layer for auth: reads the request, calls the service, sets/clears the refresh cookie. */
"use strict";

const authService = require("./auth.service");
const env = require("../../config/environment");
const { ok, created, noContent } = require("../../utils/response");
const { setRefreshCookie, clearRefreshCookie, REFRESH_COOKIE } = require("../../utils/tokens");

const meta = (req) => ({ ip: req.ip, userAgent: req.get("user-agent") });

/** Sends the session: refresh token as cookie, access token + user in the body. */
function sendSession(res, session, message, status = 200) {
  setRefreshCookie(res, session.refreshToken, session.refreshExpiresAt);
  const data = { user: session.user, accessToken: session.accessToken, accessTokenExpiresIn: env.JWT_ACCESS_TTL };
  return status === 201 ? created(res, data, message) : ok(res, data, message);
}

async function register(req, res) {
  const session = await authService.register(req.body, meta(req));
  sendSession(res, session, "Account created successfully.", 201);
}

async function login(req, res) {
  const session = await authService.login(req.body, meta(req));
  sendSession(res, session, "Logged in successfully.");
}

async function refreshToken(req, res) {
  try {
    const session = await authService.refresh(req.cookies[REFRESH_COOKIE], meta(req));
    sendSession(res, session, "Session refreshed.");
  } catch (err) {
    if (err.status === 401 || err.status === 403) clearRefreshCookie(res);
    throw err;
  }
}

async function logout(req, res) {
  await authService.logout(req.cookies[REFRESH_COOKIE]);
  clearRefreshCookie(res);
  noContent(res);
}

async function me(req, res) {
  ok(res, { user: await authService.me(req.user.id) });
}

async function changePassword(req, res) {
  const session = await authService.changePassword(req.user.id, req.body, meta(req));
  sendSession(res, session, "Password changed. Other sessions were logged out.");
}

module.exports = { register, login, refreshToken, logout, me, changePassword };
