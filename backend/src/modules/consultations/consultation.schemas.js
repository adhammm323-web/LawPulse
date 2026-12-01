"use strict";

const { z } = require("zod");
const { id, upper } = require("../../validators/common");

const STATUSES = ["PENDING", "ACCEPTED", "REJECTED", "CANCELLED", "COMPLETED"];

// The current frontend sends "Contract Review"; the API value is CONTRACT_REVIEW.
const issueType = z.preprocess(
  (v) => (typeof v === "string" ? v.trim().toUpperCase().replace(/\s+/g, "_") : v),
  z.enum(["CRIMINAL", "FAMILY", "BUSINESS", "CONTRACT_REVIEW"]),
);

// ISO 8601 with an explicit offset or Z, e.g. "2026-12-01T10:00:00+02:00".
const isoInstant = z
  .string()
  .datetime({ offset: true, message: "Use an ISO date-time with a time zone, e.g. 2026-12-01T10:00:00+02:00." })
  .transform((s) => new Date(s));

const createBody = z.object({
  lawyerId: id,
  issueType,
  mode: upper(z.enum(["ONLINE", "IN_PERSON"])).default("ONLINE"),
  subject: z.string().trim().min(5, "Subject must be at least 5 characters.").max(120),
  requestedStart: isoInstant,
  description: z.string().trim().min(20, "Please describe your case in at least 20 characters.").max(500),
});

const cancelBody = z.object({ reason: z.string().trim().max(300).optional() });
// A lawyer must tell the client why.
const lawyerCancelBody = z.object({ reason: z.string().trim().min(5, "Tell the client why (at least 5 characters).").max(300) });

const respondBody = z
  .object({
    decision: upper(z.enum(["ACCEPT", "REJECT"])),
    note: z.string().trim().max(500).optional(),
  });

const listQuery = z.object({
  status: upper(z.enum(STATUSES)).optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});

module.exports = { createBody, cancelBody, lawyerCancelBody, respondBody, listQuery, isoInstant };
