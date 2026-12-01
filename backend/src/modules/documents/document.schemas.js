"use strict";

const { z } = require("zod");
const { id } = require("../../validators/common");

// multipart/form-data fields arrive as strings; empty strings mean "not set".
const optionalId = z.preprocess((v) => (v === "" || v === undefined || v === null ? undefined : v), id.optional());

const uploadBody = z
  .object({
    consultationId: optionalId,
    caseId: optionalId,
    description: z.preprocess((v) => (v === "" ? undefined : v), z.string().trim().max(200).optional()),
  })
  .refine((d) => !(d.consultationId && d.caseId), {
    path: ["caseId"],
    message: "Attach the document to a consultation or a case, not both.",
  });

const listQuery = z.object({
  consultationId: optionalId,
  caseId: optionalId,
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});

module.exports = { uploadBody, listQuery };
