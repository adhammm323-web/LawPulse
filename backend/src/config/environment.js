/* Loads and validates environment variables once, at startup.
   The app refuses to start with a missing or weak setting instead of failing later. */
"use strict";

const path = require("path");
require("dotenv").config({ path: path.join(__dirname, "..", "..", ".env"), quiet: true });
const { z } = require("zod");

const schema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  PORT: z.coerce.number().int().positive().default(4000),
  DATABASE_URL: z.string().startsWith("mysql://", "DATABASE_URL must be a mysql:// URL"),
  JWT_ACCESS_SECRET: z.string().min(32, "JWT_ACCESS_SECRET must be at least 32 characters"),
  JWT_ACCESS_TTL: z.string().default("15m"),
  REFRESH_TOKEN_TTL_DAYS: z.coerce.number().int().min(1).max(90).default(7),
  REFRESH_COOKIE_SECRET: z.string().min(32, "REFRESH_COOKIE_SECRET must be at least 32 characters"),
  BCRYPT_ROUNDS: z.coerce.number().int().min(10).max(15).default(12),
  CORS_ORIGINS: z
    .string()
    .default("")
    .transform((v) => v.split(",").map((s) => s.trim()).filter(Boolean)),
  UPLOAD_DIR: z.string().default("uploads"),
  UPLOAD_MAX_MB: z.coerce.number().positive().max(50).default(10),
  // Lawyer availability hours and "today" are in this time zone (IANA name).
  APP_TIMEZONE: z
    .string()
    .default("Africa/Cairo")
    .refine((tz) => {
      try {
        new Intl.DateTimeFormat("en-US", { timeZone: tz });
        return true;
      } catch {
        return false;
      }
    }, "APP_TIMEZONE must be a valid IANA time zone, e.g. Africa/Cairo"),
  CONSULTATION_MINUTES: z.coerce.number().int().min(15).max(240).default(60),
  // Payments. "none" = payments switched off (checkout answers 503). "demo" = local test provider,
  // refused in production. A real provider (Paymob, Stripe, ...) is added as another adapter once chosen.
  PAYMENT_PROVIDER: z.enum(["none", "demo"]).default("none"),
  PAYMENT_WEBHOOK_SECRET: z.string().min(32, "PAYMENT_WEBHOOK_SECRET must be at least 32 characters").optional(),
  // AI (NER + semantic search). "none" = off (endpoints answer 503). "demo" = local rule-based
  // extraction and keyword search over FAQ + legal resources; refused in production.
  // "ner" = the team's trained legal NER model, served by the Python service in ai-service/
  // (text and PDF analysis); search still uses the keyword ranking.
  AI_PROVIDER: z.enum(["none", "demo", "ner"]).default("none"),
  AI_TIMEOUT_MS: z.coerce.number().int().min(1000).max(120000).default(15000),
  // Fixed, server-side address of the NER service (never taken from a request, so no SSRF).
  AI_SERVICE_URL: z.string().url("AI_SERVICE_URL must be a URL, e.g. http://127.0.0.1:8000").default("http://127.0.0.1:8000"),
  // Optional shared secret sent as X-AI-Key; set the same value as AI_SERVICE_KEY for the Python service.
  AI_SERVICE_KEY: z.string().min(16, "AI_SERVICE_KEY must be at least 16 characters").optional(),
  // Where a lawyer who signs up starts:
  //   DRAFT    = full flow: the lawyer completes the profile + uploads the bar card + submits, then an admin approves.
  //   PENDING  = goes straight to the admin "Pending" tab; once the admin clicks Accept the lawyer shows in Find Lawyer.
  //   APPROVED = shows in Find Lawyer at once, no admin review (local demos only).
  NEW_LAWYER_STATUS: z.preprocess((v) => (typeof v === "string" ? v.trim().toUpperCase() : v), z.enum(["DRAFT", "PENDING", "APPROVED"])).default("DRAFT"),
}).superRefine((v, ctx) => {
  if (v.PAYMENT_PROVIDER !== "none" && !v.PAYMENT_WEBHOOK_SECRET) {
    ctx.addIssue({ code: "custom", path: ["PAYMENT_WEBHOOK_SECRET"], message: "required when PAYMENT_PROVIDER is set" });
  }
  if (v.NODE_ENV === "production" && v.PAYMENT_PROVIDER === "demo") {
    ctx.addIssue({ code: "custom", path: ["PAYMENT_PROVIDER"], message: "the demo provider cannot be used in production" });
  }
  if (v.NODE_ENV === "production" && v.NEW_LAWYER_STATUS === "APPROVED") {
    ctx.addIssue({ code: "custom", path: ["NEW_LAWYER_STATUS"], message: "lawyers cannot skip admin review in production" });
  }
  if (v.NODE_ENV === "production" && v.AI_PROVIDER === "demo") {
    ctx.addIssue({ code: "custom", path: ["AI_PROVIDER"], message: "the demo AI provider cannot be used in production" });
  }
});

// Tests run against their own database.
if (process.env.NODE_ENV === "test" && process.env.TEST_DATABASE_URL) {
  process.env.DATABASE_URL = process.env.TEST_DATABASE_URL;
}

const parsed = schema.safeParse(process.env);
if (!parsed.success) {
  const lines = parsed.error.issues.map((i) => `  - ${i.path.join(".")}: ${i.message}`);
  // eslint-disable-next-line no-console
  console.error("Invalid environment configuration:\n" + lines.join("\n"));
  process.exit(1);
}

const env = Object.freeze({
  ...parsed.data,
  isProduction: parsed.data.NODE_ENV === "production",
  isTest: parsed.data.NODE_ENV === "test",
  uploadDir: path.resolve(__dirname, "..", "..", parsed.data.UPLOAD_DIR),
});

module.exports = env;
