/* Reusable Zod field schemas. */
"use strict";

const { z } = require("zod");

const email = z.string().trim().toLowerCase().max(190).email("Enter a valid email address.");

// bcrypt only uses the first 72 bytes, so longer passwords are rejected instead of silently truncated.
const password = z
  .string()
  .min(8, "Password must be at least 8 characters.")
  .refine((v) => Buffer.byteLength(v, "utf8") <= 72, "Password must be 72 bytes or fewer.")
  .refine((v) => /\p{L}/u.test(v) && /\d/.test(v), "Password must contain at least one letter and one number.");

// Latin or Arabic letters, spaces, dots, apostrophes, hyphens (same rule as the frontend form).
const fullName = z
  .string()
  .trim()
  .min(3, "Full name must be at least 3 characters.")
  .max(80, "Full name must be 80 characters or fewer.")
  .regex(/^[\p{L}\s.'-]+$/u, "Full name may only contain letters, spaces, dots, apostrophes and hyphens.");

const phone = z
  .string()
  .trim()
  .regex(/^\+?[0-9][0-9\s-]{6,18}[0-9]$/, "Enter a valid phone number.");

const id = z.coerce.number().int().positive();
const idParams = z.object({ id });

/** Accepts "client" / "Client" / "CLIENT" (the current frontend sends lowercase). */
const upper = (schema) => z.preprocess((v) => (typeof v === "string" ? v.trim().toUpperCase() : v), schema);

module.exports = { email, password, fullName, phone, id, idParams, upper };
