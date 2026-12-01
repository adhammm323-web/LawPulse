/* Complaints.
   userRouter  -> /api/v1/complaints        clients and lawyers (own complaints only)
   adminRouter -> /api/v1/admin/complaints  admin */
"use strict";

const { z } = require("zod");
const express = require("express");
const asyncHandler = require("../../utils/asyncHandler");
const validate = require("../../middleware/validate");
const authenticate = require("../../middleware/authenticate");
const { authorize } = require("../../middleware/authorize");
const { limiter } = require("../../middleware/rateLimit");
const { idParams, id, upper } = require("../../validators/common");
const { ok, created, paginated } = require("../../utils/response");
const service = require("./complaint.service");

/** Accepts "PAYMENT_ESCROW", "payment_escrow" or the form label "Payment / Escrow". */
const enumLabel = (values) =>
  z.preprocess((v) => (typeof v === "string" ? v.trim().toUpperCase().replace(/[^A-Z0-9]+/g, "_").replace(/^_|_$/g, "") : v), z.enum(values));

const CATEGORIES = ["PLATFORM_ISSUE", "CONSULTATION", "PAYMENT_ESCROW", "LAWYER_SERVICE", "SUGGESTION"];
const STATUSES = ["OPEN", "IN_REVIEW", "RESOLVED", "REJECTED"];
const TEAMS = ["SUPPORT", "TECH", "PAYMENTS", "LEGAL_REVIEW"];

const createBody = z.object({
  subject: z.string().trim().min(5, "Subject must be at least 5 characters.").max(100),
  category: enumLabel(CATEGORIES),
  details: z.string().trim().min(20, "Please describe the issue in at least 20 characters.").max(2000),
  relatedConsultationId: id.optional(),
  relatedPaymentId: id.optional(),
});
const listQuery = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  status: enumLabel(STATUSES).optional(),
  category: enumLabel(CATEGORIES).optional(),
  q: z.string().trim().min(1).max(100).optional(),
});
const statusBody = z.object({
  status: enumLabel(STATUSES),
  handlerTeam: enumLabel(TEAMS).nullable().optional(),
});
const responseBody = z.object({
  message: z.string().trim().min(5, "Reply must be at least 5 characters.").max(2000),
});

// One person cannot flood the support queue.
const complaintLimiter = limiter({
  windowMs: 60 * 60 * 1000, limit: 10, message: "Too many complaints. Please try again later.",
  keyGenerator: (req) => "u" + req.user.id,
});

const get = asyncHandler(async (req, res) => ok(res, await service.get(req.user, req.params.id)));

// ---------- user ----------
const userRouter = express.Router();
userRouter.use(authenticate, authorize("CLIENT", "LAWYER"));
userRouter.post("/", complaintLimiter, validate({ body: createBody }), asyncHandler(async (req, res) =>
  created(res, await service.create(req.user, req.body), "Complaint submitted. Our team will review it.")));
userRouter.get("/", validate({ query: listQuery }), asyncHandler(async (req, res) => {
  const { items, meta } = await service.listOwn(req.user, req.query);
  paginated(res, items, meta);
}));
userRouter.get("/:id", validate({ params: idParams }), get);

// ---------- admin ----------
const adminRouter = express.Router();
adminRouter.use(authenticate, authorize("ADMIN"));
adminRouter.get("/", validate({ query: listQuery }), asyncHandler(async (req, res) => {
  const { items, meta } = await service.adminList(req.query);
  paginated(res, items, meta); // meta.counts: complaints per status
}));
adminRouter.get("/:id", validate({ params: idParams }), get);
adminRouter.patch("/:id/status", validate({ params: idParams, body: statusBody }), asyncHandler(async (req, res) =>
  ok(res, await service.changeStatus(req, req.params.id, req.body), "Complaint updated.")));
adminRouter.post("/:id/response", validate({ params: idParams, body: responseBody }), asyncHandler(async (req, res) =>
  created(res, await service.respond(req, req.params.id, req.body), "Reply sent.")));

module.exports = { userRouter, adminRouter };
