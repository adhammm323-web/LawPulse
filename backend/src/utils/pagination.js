/* Shared pagination/sorting query schema and helpers.
   Usage in a route:  validate({ query: paginationQuery(["createdAt","name"]) })
   then in a service: const { skip, take, orderBy } = toPrisma(req.query) */
"use strict";

const { z } = require("zod");

const MAX_LIMIT = 100;

function paginationQuery(sortableFields = ["createdAt"], defaultSort = "createdAt:desc") {
  return z.object({
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(MAX_LIMIT).default(20),
    sort: z
      .string()
      .regex(/^[A-Za-z]+:(asc|desc)$/, "sort must look like field:asc or field:desc")
      .refine((v) => sortableFields.includes(v.split(":")[0]), {
        message: "Sorting is allowed on: " + sortableFields.join(", "),
      })
      .default(defaultSort),
  });
}

function toPrisma({ page, limit, sort }) {
  const [field, direction] = sort.split(":");
  return { skip: (page - 1) * limit, take: limit, orderBy: { [field]: direction } };
}

function buildMeta({ page, limit }, total) {
  return { page, limit, total, totalPages: Math.max(1, Math.ceil(total / limit)) };
}

module.exports = { paginationQuery, toPrisma, buildMeta, MAX_LIMIT };
