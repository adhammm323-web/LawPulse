"use strict";

const { z } = require("zod");
const { id, upper } = require("../../validators/common");
const { isoInstant } = require("../consultations/consultation.schemas");

const STATUSES = ["SCHEDULED", "COMPLETED", "CANCELLED", "NO_SHOW"];
const duration = z.coerce.number().int().min(15).max(240);
const mode = upper(z.enum(["ONLINE", "IN_PERSON"]));
const label = z.string().trim().min(2).max(120);

const createBody = z
  .object({
    caseId: id.optional(),
    consultationId: id.optional(),
    startsAt: isoInstant,
    durationMinutes: duration.default(60),
    mode: mode.default("ONLINE"),
    label: label.optional(),
  })
  .refine((d) => Boolean(d.caseId) !== Boolean(d.consultationId), {
    path: ["caseId"],
    message: "Give exactly one of caseId or consultationId.",
  });

const updateBody = z
  .object({
    startsAt: isoInstant.optional(),
    durationMinutes: duration.optional(),
    mode: mode.optional(),
    label: label.optional(),
    status: upper(z.enum(["COMPLETED", "NO_SHOW"])).optional(),
  })
  .refine((d) => Object.keys(d).length > 0, { message: "Send at least one field to update." })
  .refine((d) => !(d.status && Object.keys(d).length > 1), {
    path: ["status"],
    message: "Change the status on its own, without other fields.",
  });

const cancelQuery = z.object({ reason: z.string().trim().max(300).optional() });

const listQuery = z.object({
  from: isoInstant.optional(),
  to: isoInstant.optional(),
  status: upper(z.enum(STATUSES)).optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});

const scheduleQuery = z.object({ days: z.coerce.number().int().min(1).max(60).default(7) });

module.exports = { createBody, updateBody, cancelQuery, listQuery, scheduleQuery };
