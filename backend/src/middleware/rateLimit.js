/* Rate limiters. All answer with the standard error envelope and status 429. */
"use strict";

const rateLimit = require("express-rate-limit");
const env = require("../config/environment");

function limiter({ windowMs, limit, message, keyGenerator, countOnlyRejected = false }) {
  return rateLimit({
    windowMs,
    limit,
    // Login: only wrong credentials (4xx) count. Successful logins and server errors
    // (e.g. the database being down) must not lock a real user out.
    ...(countOnlyRejected && {
      skipSuccessfulRequests: true,
      requestWasSuccessful: (req, res) => res.statusCode < 400 || res.statusCode >= 500,
    }),
    standardHeaders: "draft-7",
    legacyHeaders: false,
    // Off in tests (many logins per second), except in the test that checks the limits themselves.
    skip: () => env.isTest && process.env.RATE_LIMIT_IN_TESTS !== "1",
    keyGenerator,
    handler: (req, res) => res.status(429).json({ success: false, message, errors: [] }),
  });
}

// Whole API: generous, stops scripted floods.
const apiLimiter = limiter({
  windowMs: 15 * 60 * 1000,
  limit: 1000,
  message: "Too many requests. Please slow down.",
});

/** The email exactly as validation will see it (trimmed + lower-cased), so " Victim@x.com " and
    "victim@x.com" share one counter. Without this, padding the email with spaces gave an attacker a
    fresh 5-attempt budget for the same account on every request. Non-strings share one bucket. */
function loginEmailKey(body) {
  const value = body?.email;
  return typeof value === "string" ? value.trim().toLowerCase() : "<invalid>";
}

// Login, layer 1: per IP + email, so one attacker cannot brute-force one account
// and one shared IP does not lock out everybody.
const loginLimiter = limiter({
  windowMs: 15 * 60 * 1000,
  limit: 5,
  message: "Too many failed login attempts. Please try again in 15 minutes.",
  countOnlyRejected: true,
  keyGenerator: (req) => `${rateLimit.ipKeyGenerator(req.ip)}|${loginEmailKey(req.body)}`,
});

// Login, layer 2: failed logins per IP across ALL emails (stops password spraying: one password
// tried against many accounts). High enough for an office or campus behind one NAT.
const loginIpLimiter = limiter({
  windowMs: 15 * 60 * 1000,
  limit: 30,
  message: "Too many failed login attempts from this network. Please try again in 15 minutes.",
  countOnlyRejected: true,
  keyGenerator: (req) => rateLimit.ipKeyGenerator(req.ip),
});

// Public forms (contact, register).
const formLimiter = limiter({
  windowMs: 60 * 60 * 1000,
  limit: 20,
  message: "Too many submissions. Please try again later.",
});

module.exports = { apiLimiter, loginLimiter, loginIpLimiter, formLimiter, limiter, loginEmailKey };
