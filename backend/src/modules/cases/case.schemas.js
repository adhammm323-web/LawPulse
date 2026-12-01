"use strict";

const { z } = require("zod");
const { upper } = require("../../validators/common");
const { isoInstant } = require("../consultations/consultation.schemas");

const STATUSES = ["OPEN", "IN_PROGRESS", "UNDER_REVIEW", "CLOSED"];

const statusBody = z.object({ status: upper(z.enum(STATUSES)) });

const updateBody = z.object({
  note: z.string().trim().min(10, "Case notes must be at least 10 characters.").max(1000),
  visibleToClient: z.boolean().default(true),
  nextAction: z.string().trim().min(2).max(120).optional(),
  nextAppointment: z
    .object({
      startsAt: isoInstant,
      durationMinutes: z.coerce.number().int().min(15).max(240).default(60),
      mode: upper(z.enum(["ONLINE", "IN_PERSON"])).default("ONLINE"),
      label: z.string().trim().min(2).max(120).optional(),
    })
    .optional(),
});

const listQuery = z.object({
  status: upper(z.enum(STATUSES)).optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});

module.exports = { statusBody, updateBody, listQuery };
