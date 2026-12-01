/* /api/v1/conversations — client <-> lawyer chat.
   A conversation exists for every client/lawyer pair that has an ACCEPTED or COMPLETED consultation;
   it is created on first use. Only the two participants can read or write it (others get 404).
     GET  /                      my conversations (other party, last message, unread count)
     GET  /:id/messages          newest first, ?before=<messageId>&limit; marks the other side's messages read
     POST /:id/messages          { body }  -> the other side gets a MESSAGE notification
     GET  /unread-count          { unread } messages waiting for me (for the Chat menu badge)
   Notifications: one unread MESSAGE notification per sender; new messages update it instead of
   piling up, and opening the conversation marks it read. */
"use strict";

const { z } = require("zod");
const router = require("express").Router();
const prisma = require("../../config/database");
const ApiError = require("../../utils/ApiError");
const asyncHandler = require("../../utils/asyncHandler");
const validate = require("../../middleware/validate");
const authenticate = require("../../middleware/authenticate");
const { authorize } = require("../../middleware/authorize");
const { limiter } = require("../../middleware/rateLimit");
const { idParams, id } = require("../../validators/common");
const { ok, created } = require("../../utils/response");

const messagesQuery = z.object({ before: id.optional(), limit: z.coerce.number().int().min(1).max(100).default(50) });
const messageBody = z.object({ body: z.string().trim().min(1, "Type a message before sending.").max(2000) });
const messageLimiter = limiter({ windowMs: 60 * 1000, limit: 60, message: "You are sending messages too fast.", keyGenerator: (req) => "u" + req.user.id });

const side = (user) => (user.role === "CLIENT" ? "clientId" : "lawyerId");

/** Creates missing conversations for pairs that have an accepted/completed consultation. */
async function ensureConversations(user) {
  const consultations = await prisma.consultation.findMany({
    where: { [side(user)]: user.id, status: { in: ["ACCEPTED", "COMPLETED"] } },
    select: { id: true, clientId: true, lawyerId: true }, orderBy: { id: "asc" },
  });
  const existing = await prisma.conversation.findMany({ where: { [side(user)]: user.id }, select: { clientId: true, lawyerId: true } });
  const have = new Set(existing.map((c) => `${c.clientId}:${c.lawyerId}`));
  const missing = new Map();
  for (const c of consultations) {
    const key = `${c.clientId}:${c.lawyerId}`;
    if (!have.has(key) && !missing.has(key)) missing.set(key, { clientId: c.clientId, lawyerId: c.lawyerId, consultationId: c.id });
  }
  // consultationId is set (first consultation of the pair) so the unique index also covers the pair.
  if (missing.size) await prisma.conversation.createMany({ data: [...missing.values()], skipDuplicates: true });
}

async function findOwn(user, conversationId) {
  const c = await prisma.conversation.findFirst({
    where: { id: conversationId, [side(user)]: user.id },
    include: {
      client: { select: { userId: true, user: { select: { fullName: true, status: true } } } },
      lawyer: { select: { userId: true, title: true, user: { select: { fullName: true, status: true } } } },
      consultation: { select: { id: true, case: { select: { id: true, title: true } } } },
    },
  });
  if (!c) throw ApiError.notFound("Conversation not found.");
  return c;
}

function conversationDto(c, user, last, unread) {
  const other = user.role === "CLIENT"
    ? { id: c.lawyer.userId, fullName: c.lawyer.user.fullName, role: "LAWYER", subtitle: c.lawyer.title || "Lawyer", active: c.lawyer.user.status === "ACTIVE" }
    : { id: c.client.userId, fullName: c.client.user.fullName, role: "CLIENT", subtitle: "Client", active: c.client.user.status === "ACTIVE" };
  return {
    id: c.id, other,
    case: c.consultation?.case ? { id: c.consultation.case.id, title: c.consultation.case.title } : null,
    lastMessage: last ? { body: last.body, at: last.createdAt, mine: last.senderId === user.id } : null,
    unreadCount: unread, updatedAt: c.updatedAt,
  };
}

const messageDto = (m, user) => ({ id: m.id, body: m.body, at: m.createdAt, mine: m.senderId === user.id, readAt: m.readAt });

/** Title that identifies "messages from this person" for the recipient. */
const messageTitle = (senderName) => `New message from ${senderName}`.slice(0, 120);

router.use(authenticate, authorize("CLIENT", "LAWYER"));

router.get("/unread-count", asyncHandler(async (req, res) => {
  const unread = await prisma.message.count({
    where: { senderId: { not: req.user.id }, readAt: null, conversation: { [side(req.user)]: req.user.id } },
  });
  ok(res, { unread });
}));

router.get("/", asyncHandler(async (req, res) => {
  await ensureConversations(req.user);
  const rows = await prisma.conversation.findMany({
    where: { [side(req.user)]: req.user.id },
    include: {
      client: { select: { userId: true, user: { select: { fullName: true, status: true } } } },
      lawyer: { select: { userId: true, title: true, user: { select: { fullName: true, status: true } } } },
      consultation: { select: { id: true, case: { select: { id: true, title: true } } } },
      messages: { orderBy: { id: "desc" }, take: 1 },
    },
    orderBy: [{ updatedAt: "desc" }, { id: "desc" }],
    take: 100,
  });
  const unread = await prisma.message.groupBy({
    by: ["conversationId"], where: { conversationId: { in: rows.map((r) => r.id) }, senderId: { not: req.user.id }, readAt: null }, _count: { _all: true },
  });
  const unreadBy = Object.fromEntries(unread.map((u) => [u.conversationId, u._count._all]));
  ok(res, rows.map((c) => conversationDto(c, req.user, c.messages[0], unreadBy[c.id] || 0)));
}));

router.get("/:id/messages", validate({ params: idParams, query: messagesQuery }), asyncHandler(async (req, res) => {
  const c = await findOwn(req.user, req.params.id);
  const rows = await prisma.message.findMany({
    where: { conversationId: c.id, ...(req.query.before && { id: { lt: req.query.before } }) },
    orderBy: { id: "desc" }, take: req.query.limit,
  });
  const now = new Date();
  await prisma.message.updateMany({ where: { conversationId: c.id, senderId: { not: req.user.id }, readAt: null }, data: { readAt: now } });
  // Reading the chat also clears its notification.
  const otherName = req.user.role === "CLIENT" ? c.lawyer.user.fullName : c.client.user.fullName;
  await prisma.notification.updateMany({ where: { userId: req.user.id, type: "MESSAGE", title: messageTitle(otherName), readAt: null }, data: { readAt: now } });
  ok(res, { conversation: conversationDto(c, req.user, rows[0], 0), messages: rows.reverse().map((m) => messageDto(m, req.user)), hasMore: rows.length === req.query.limit });
}));

router.post("/:id/messages", messageLimiter, validate({ params: idParams, body: messageBody }), asyncHandler(async (req, res) => {
  const c = await findOwn(req.user, req.params.id);
  const otherActive = req.user.role === "CLIENT" ? c.lawyer.user.status === "ACTIVE" : c.client.user.status === "ACTIVE";
  if (!otherActive) throw ApiError.conflict("This person's account is not active, so messages cannot be delivered.");
  const m = await prisma.$transaction(async (tx) => {
    const row = await tx.message.create({ data: { conversationId: c.id, senderId: req.user.id, body: req.body.body } });
    await tx.conversation.update({ where: { id: c.id }, data: { updatedAt: new Date() } });

    // Notify the other side. One unread notice per sender: update it rather than adding another.
    const recipientId = req.user.role === "CLIENT" ? c.lawyer.userId : c.client.userId;
    const title = messageTitle(req.user.fullName);
    const preview = req.body.body.length > 140 ? req.body.body.slice(0, 137) + "..." : req.body.body;
    const pending = await tx.notification.findFirst({ where: { userId: recipientId, type: "MESSAGE", title, readAt: null }, select: { id: true } });
    if (pending) {
      await tx.notification.update({ where: { id: pending.id }, data: { body: preview, createdAt: new Date() } });
    } else {
      await tx.notification.create({ data: { userId: recipientId, type: "MESSAGE", title, body: preview, link: "#chat" } });
    }
    return row;
  });
  created(res, messageDto(m, req.user), "Message sent.");
}));

module.exports = router;
