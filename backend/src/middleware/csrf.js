/* CSRF guard for the endpoints that are authenticated by the refresh COOKIE
   (refresh-token, logout). Bearer-token endpoints are not exposed to CSRF.

   Two layers on top of SameSite=Strict:
   1. A custom header is required. Cross-site HTML forms cannot set headers, and cross-site
      fetch() with a custom header triggers a CORS preflight that our origin allow-list rejects.
   2. If the browser sends Origin, it must be in the allow-list. */
"use strict";

const env = require("../config/environment");
const ApiError = require("../utils/ApiError");

function requireCsrfHeader(req, res, next) {
  if (!req.get("x-requested-with")) {
    return next(ApiError.forbidden("Missing X-Requested-With header."));
  }
  const origin = req.get("origin");
  if (origin && !env.CORS_ORIGINS.includes(origin)) {
    return next(ApiError.forbidden("Origin not allowed."));
  }
  next();
}

module.exports = requireCsrfHeader;
