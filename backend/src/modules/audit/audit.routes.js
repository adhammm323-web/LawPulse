/* /api/v1/admin/audit-logs — read-only. The audit log is append-only: there is no endpoint to
   change or delete entries. Rows are written by services/audit.js inside each admin action. */
"use strict";

const { z } = require("zod");
const router = require("express").Router();
const prisma = require("../../config/database");
const asyncHandler = require("../../utils/asyncHandler");
const validate = require("../../middleware/validate");
const authenticate = require("../../middleware/authenticate");
const { authorize } = require("../../middleware/authorize");
const { id } = require("../../validators/common");
const { buildMeta } = require("../../utils/pagination");
const { paginated } = require("../../utils/response");

const listQuery = z
  .object({
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(50),
    action: z.string().trim().regex(/^[a-z_]+(\.[a-z_]+)?$/, "action looks like review.hide or review").optional(),
    entityType: z.string().trim().regex(/^[A-Za-z]{2,40}$/).optional(),
    entityId: z.string().trim().max(40).optional(),
    actorId: id.optional(),
    from: z.coerce.date().optional(),
    to: z.coerce.date().optional(),
  })
  .refine((q) => !(q.from && q.to) || q.from <= q.to, { message: "from must be before to", path: ["from"] });

router.use(authenticate, authorize("ADMIN"));

router.get("/", validate({ query: listQuery }), asyncHandler(async (req, res) => {
  const { page, limit, action, entityType, entityId, actorId, from, to } = req.query;
  const where = {
    // "review" matches every review.* action; "review.hide" matches exactly.
    ...(action && (action.includes(".") ? { action } : { action: { startsWith: action + "." } })),
    ...(entityType && { entityType }),
    ...(entityId && { entityId }),
    ...(actorId && { actorId }),
    ...((from || to) && { createdAt: { ...(from && { gte: from }), ...(to && { lte: to }) } }),
  };
  const [rows, total] = await Promise.all([
    prisma.auditLog.findMany({
      where, orderBy: [{ createdAt: "desc" }, { id: "desc" }], skip: (page - 1) * limit, take: limit,
      include: { actor: { select: { id: true, fullName: true, role: true } } },
    }),
    prisma.auditLog.count({ where }),
  ]);
  paginated(res, rows.map((r) => ({
    id: r.id, action: r.action, entityType: r.entityType, entityId: r.entityId, before: r.before, after: r.after,
    actor: r.actor, ip: r.ip, requestId: r.requestId, createdAt: r.createdAt,
  })), buildMeta({ page, limit }, total));
}));

module.exports = router;
