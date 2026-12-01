/* Contact form.
   publicRouter -> /api/v1/contact                  POST, no login needed, rate-limited per IP
   adminRouter  -> /api/v1/admin/contact-messages   inbox; status changes are audit-logged
   If a valid access token is sent, the message is linked to that user. Admins are not notified
   per message (that would let anonymous visitors flood their notifications); the inbox and
   admin dashboard show the NEW count instead. */
"use strict";

const { z } = require("zod");
const express = require("express");
const prisma = require("../../config/database");
const ApiError = require("../../utils/ApiError");
const asyncHandler = require("../../utils/asyncHandler");
const validate = require("../../middleware/validate");
const authenticate = require("../../middleware/authenticate");
const optionalAuthenticate = require("../../middleware/optionalAuthenticate");
const { authorize } = require("../../middleware/authorize");
const { formLimiter } = require("../../middleware/rateLimit");
const { idParams, email, fullName, upper } = require("../../validators/common");
const { buildMeta } = require("../../utils/pagination");
const { audit } = require("../../services/audit");
const { ok, created, paginated } = require("../../utils/response");

const STATUSES = ["NEW", "READ", "ANSWERED"];
const createBody = z.object({
  fullName,
  email,
  message: z.string().trim().min(10, "Message must be at least 10 characters.").max(2000),
});
const listQuery = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  status: upper(z.enum(STATUSES)).optional(),
  q: z.string().trim().min(1).max(100).optional(),
});
const statusBody = z.object({ status: upper(z.enum(STATUSES)) });

const toDto = (m) => ({
  id: m.id, fullName: m.fullName, email: m.email, message: m.message, status: m.status,
  user: m.user ? { id: m.user.id, fullName: m.user.fullName, role: m.user.role } : null,
  handledBy: m.handledBy ? { id: m.handledBy.id, fullName: m.handledBy.fullName } : null,
  handledAt: m.handledAt, createdAt: m.createdAt,
});
const INCLUDE = { user: { select: { id: true, fullName: true, role: true } }, handledBy: { select: { id: true, fullName: true } } };

// ---------- public ----------
const publicRouter = express.Router();
publicRouter.post("/", formLimiter, optionalAuthenticate, validate({ body: createBody }), asyncHandler(async (req, res) => {
  const m = await prisma.contactMessage.create({ data: { ...req.body, userId: req.user?.id ?? null } });
  created(res, { id: m.id, createdAt: m.createdAt }, "Thank you. We received your message and will reply by email.");
}));

// ---------- admin ----------
const adminRouter = express.Router();
adminRouter.use(authenticate, authorize("ADMIN"));

adminRouter.get("/", validate({ query: listQuery }), asyncHandler(async (req, res) => {
  const { page, limit, status, q } = req.query;
  const where = {
    ...(status && { status }),
    ...(q && { OR: [{ fullName: { contains: q } }, { email: { contains: q } }, { message: { contains: q } }] }),
  };
  const [rows, total, newCount] = await Promise.all([
    prisma.contactMessage.findMany({ where, include: INCLUDE, orderBy: [{ createdAt: "desc" }, { id: "desc" }], skip: (page - 1) * limit, take: limit }),
    prisma.contactMessage.count({ where }),
    prisma.contactMessage.count({ where: { status: "NEW" } }),
  ]);
  paginated(res, rows.map(toDto), { ...buildMeta({ page, limit }, total), newCount });
}));

adminRouter.get("/:id", validate({ params: idParams }), asyncHandler(async (req, res) => {
  const m = await prisma.contactMessage.findUnique({ where: { id: req.params.id }, include: INCLUDE });
  if (!m) throw ApiError.notFound("Message not found.");
  ok(res, toDto(m));
}));

adminRouter.patch("/:id", validate({ params: idParams, body: statusBody }), asyncHandler(async (req, res) => {
  const m = await prisma.$transaction(async (tx) => {
    const before = await tx.contactMessage.findUnique({ where: { id: req.params.id } });
    if (!before) throw ApiError.notFound("Message not found.");
    if (before.status === req.body.status) throw ApiError.conflict(`The message is already ${req.body.status.toLowerCase()}.`);
    const isNew = req.body.status === "NEW";
    const row = await tx.contactMessage.update({
      where: { id: before.id },
      data: { status: req.body.status, handledById: isNew ? null : req.user.id, handledAt: isNew ? null : new Date() },
      include: INCLUDE,
    });
    await audit(tx, req, { action: "contact.status", entityType: "ContactMessage", entityId: before.id, before: { status: before.status }, after: { status: row.status } });
    return row;
  });
  ok(res, toDto(m), "Message updated.");
}));

module.exports = { publicRouter, adminRouter };
