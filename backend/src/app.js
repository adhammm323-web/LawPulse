/* Express application: security middleware, /api/v1 routes, API docs, errors.
   Exported without listening so tests can use it with supertest. */
"use strict";

const crypto = require("crypto");
const path = require("path");
const express = require("express");
const helmet = require("helmet");
const cors = require("cors");
const morgan = require("morgan");
const cookieParser = require("cookie-parser");
const swaggerUi = require("swagger-ui-express");

const env = require("./config/environment");
const openapi = require("./docs/openapi");
const { apiLimiter } = require("./middleware/rateLimit");
const notFound = require("./middleware/notFound");
const errorHandler = require("./middleware/errorHandler");
const routes = require("./routes");

const app = express();

app.disable("x-powered-by");
// Behind one reverse proxy in production (needed for correct client IPs in rate limiting).
app.set("trust proxy", env.isProduction ? 1 : false);

// ---------- request id + logging ----------
app.use((req, res, next) => {
  req.id = crypto.randomUUID();
  res.set("X-Request-Id", req.id);
  next();
});
if (!env.isTest) {
  morgan.token("id", (req) => req.id);
  // Path only: query strings can carry personal data (search terms, ?reason=...), which must not reach the logs.
  morgan.token("path", (req) => req.originalUrl.split("?")[0]);
  app.use(morgan(env.isProduction ? ":id :remote-addr :method :path :status :response-time ms" : "dev"));
}

// ---------- security ----------
// The web app (../public) uses two CDN libraries (Lucide icons, SweetAlert2); everything else is same-origin.
// Each CDN source is pinned to the exact package version folder, not the whole host: allowing all of
// unpkg.com / cdn.jsdelivr.net would let an injected <script> load ANY npm package and bypass the CSP.
// Keep these in sync with the <script> tags in public/html/index.html.
const CDN_SCRIPTS = [
  "https://unpkg.com/lucide@0.460.0/dist/umd/",
  "https://cdn.jsdelivr.net/npm/sweetalert2@11.14.5/dist/",
];
app.use(
  helmet({
    contentSecurityPolicy: {
      directives: {
        "script-src": ["'self'", ...CDN_SCRIPTS],
        "img-src": ["'self'", "data:", "blob:"],
        "connect-src": ["'self'"],
      },
    },
  }),
);
// Browser features the app never uses are switched off for the page and any frame.
app.use((req, res, next) => {
  res.set("Permissions-Policy", "camera=(), microphone=(), geolocation=(), payment=(), usb=()");
  next();
});
app.use(
  cors({
    origin(origin, callback) {
      // Same-origin requests and non-browser clients (curl, Postman) send no Origin.
      if (!origin || env.CORS_ORIGINS.includes(origin)) return callback(null, true);
      return callback(null, false);
    },
    credentials: true,
    methods: ["GET", "POST", "PUT", "PATCH", "DELETE"],
    allowedHeaders: ["Content-Type", "Authorization", "Idempotency-Key", "X-Requested-With"],
    exposedHeaders: ["X-Request-Id"],
    maxAge: 600,
  }),
);

// ---------- parsing ----------
app.use(express.json({
  limit: "100kb",
  // Payment webhooks are verified against the exact bytes the provider signed.
  verify: (req, res, buf) => {
    if (req.originalUrl.startsWith("/api/v1/payments/webhook/")) req.rawBody = buf.toString("utf8");
  },
}));
app.use(express.urlencoded({ extended: false, limit: "100kb" }));
app.use(cookieParser(env.REFRESH_COOKIE_SECRET));

// ---------- API ----------
app.use("/api/v1", apiLimiter, (req, res, next) => {
  res.set("Cache-Control", "no-store");
  next();
});
app.use("/api/v1", routes);

// ---------- docs ----------
app.get("/api/docs.json", (req, res) => res.json(openapi));
app.use("/api/docs", swaggerUi.serve, swaggerUi.setup(openapi, { customSiteTitle: "Law Pulse API" }));

// ---------- web app (same origin as the API, so the refresh cookie stays SameSite=Strict) ----------
// public/html/ holds the source pieces of index.html (npm run build:html); they are not served.
app.use("/html", notFound);
app.use(express.static(path.resolve(__dirname, "..", "..", "public"), { index: "index.html", maxAge: env.isProduction ? "1h" : 0 }));

// ---------- errors ----------
app.use(notFound);
app.use(errorHandler);

module.exports = app;
