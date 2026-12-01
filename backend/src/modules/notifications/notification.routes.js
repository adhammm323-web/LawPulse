/* /api/v1/notifications — the logged-in user's own notifications only.
   Another user's notification id answers 404, never 403, so ids are not revealed. */
"use strict";

const { z } = require("zod");
const router = require("express").Router();
const prisma = require("../../config/database");
const ApiError = require("../../utils/ApiError");
const asyncHandler = require("../../utils/asyncHandler");
const validate = require("../../middleware/validate");
const authenticate = require("../../middleware/authenticate");
const { idParams } = require("../../validators/common");
const { buildMeta } = require("../../utils/pagination");
const { ok, paginated, noContent } = require("../../utils/response");

const listQuery = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  unread: z.enum(["true", "false"]).transform((v) => v === "true").optional(),
});

const toDto = (n) => ({ id: n.id, type: n.type, title: n.title, body: n.body, link: n.link, isRead: !!n.readAt, readAt: n.readAt, createdAt: n.createdAt });

async function findOwn(userId, id) {
  const n = await prisma.notification.findFirst({ where: { id, userId } });
  if (!n) throw ApiError.notFound("Notification not found.");
  return n;
}

router.use(authenticate);

router.get("/", validate({ query: listQuery }), asyncHandler(async (req, res) => {
  const { page, limit, unread } = req.query;
  const where = { userId: req.user.id, ...(unread === true && { readAt: null }), ...(unread === false && { readAt: { not: null } }) };
  const [rows, total, unreadCount] = await Promise.all([
    prisma.notification.findMany({ where, orderBy: [{ createdAt: "desc" }, { id: "desc" }], skip: (page - 1) * limit, take: limit }),
    prisma.notification.count({ where }),
    prisma.notification.count({ where: { userId: req.user.id, readAt: null } }),
  ]);
  paginated(res, rows.map(toDto), { ...buildMeta({ page, limit }, total), unreadCount });
}));

// Fixed path before /:id.
router.patch("/read-all", asyncHandler(async (req, res) => {
  const { count } = await prisma.notification.updateMany({ where: { userId: req.user.id, readAt: null }, data: { readAt: new Date() } });
  ok(res, { updated: count }, "All notifications marked as read.");
}));

router.get("/:id", validate({ params: idParams }), asyncHandler(async (req, res) => ok(res, toDto(await findOwn(req.user.id, req.params.id)))));

router.patch("/:id/read", validate({ params: idParams }), asyncHandler(async (req, res) => {
  const n = await findOwn(req.user.id, req.params.id);
  // Keeps the first read time if it was already read.
  const updated = n.readAt ? n : await prisma.notification.update({ where: { id: n.id }, data: { readAt: new Date() } });
  ok(res, toDto(updated), "Notification marked as read.");
}));

router.delete("/:id", validate({ params: idParams }), asyncHandler(async (req, res) => {
  const { count } = await prisma.notification.deleteMany({ where: { id: req.params.id, userId: req.user.id } });
  if (!count) throw ApiError.notFound("Notification not found.");
  noContent(res);
}));

module.exports = router;
