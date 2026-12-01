/* Payments and escrow routes.
   paymentRouter -> /api/v1/payments
     POST /webhook/:provider    provider only, signature-verified (no login)
     POST /                     client checkout, Idempotency-Key header required
     GET  /, /:id               own payments (client: paid by me, lawyer: paid to me)
     POST /:id/demo-confirm     client, demo provider only (never in production)
   escrowRouter  -> /api/v1/escrow
     GET  /balance              lawyer
     GET  /transactions         lawyer (own) or admin (all, ?lawyerId)
     POST /:paymentId/release   admin
     POST /:paymentId/refund    admin
   adminRouter   -> /api/v1/admin/payments  GET /, GET /:id */
"use strict";

const { z } = require("zod");
const express = require("express");
const ApiError = require("../../utils/ApiError");
const asyncHandler = require("../../utils/asyncHandler");
const validate = require("../../middleware/validate");
const authenticate = require("../../middleware/authenticate");
const { authorize } = require("../../middleware/authorize");
const { limiter } = require("../../middleware/rateLimit");
const { idParams, id, upper } = require("../../validators/common");
const { ok, created, paginated } = require("../../utils/response");
const service = require("./payment.service");

const pageQuery = {
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
};
const STATUSES = ["PENDING", "SUCCEEDED", "FAILED", "REFUNDED"];
const listQuery = z.object({ ...pageQuery, status: upper(z.enum(STATUSES)).optional() });
const adminListQuery = listQuery.extend({
  escrow: upper(z.enum(["HELD", "RELEASED", "REFUNDED"])).optional(),
  lawyerId: id.optional(),
  clientId: id.optional(),
  q: z.string().trim().min(1).max(100).optional(),
});
const txQuery = z.object({ ...pageQuery, type: upper(z.enum(["HOLD", "RELEASE", "REFUND", "PAYOUT"])).optional(), lawyerId: id.optional() });
const checkoutBody = z.object({ consultationId: id });
const keyHeader = z.string().trim().regex(/^[A-Za-z0-9_-]{8,80}$/, "Idempotency-Key must be 8-80 letters, digits, - or _.");
const demoBody = z.object({ outcome: z.enum(["succeeded", "failed"]).default("succeeded") });
const releaseBody = z.object({ note: z.string().trim().min(3).max(300).optional() });
const refundBody = z.object({ reason: z.string().trim().min(5, "Give a reason (at least 5 characters).").max(300) });
const paymentParams = z.object({ paymentId: id });

const checkoutLimiter = limiter({ windowMs: 15 * 60 * 1000, limit: 30, message: "Too many payment attempts. Please wait a moment.", keyGenerator: (req) => "u" + req.user.id });

// ---------- payments ----------
const paymentRouter = express.Router();

// Webhook first: no login, the signature is the authentication. The raw body is kept by app.js.
paymentRouter.post("/webhook/:provider", asyncHandler(async (req, res) => {
  const result = await service.handleWebhook(String(req.params.provider), req.rawBody, req.headers, req.body);
  res.status(200).json({ success: true, message: "Webhook received.", data: result });
}));

paymentRouter.use(authenticate);

paymentRouter.post("/", authorize("CLIENT"), checkoutLimiter, validate({ body: checkoutBody }), asyncHandler(async (req, res) => {
  const key = keyHeader.safeParse(req.get("idempotency-key") || "");
  if (!key.success) throw ApiError.validation([{ field: "Idempotency-Key", message: key.error.issues[0].message }], "An Idempotency-Key header is required.");
  const { payment, created: isNew, nextAction } = await service.checkout(req.user, req.body, key.data);
  const data = { ...(await service.getOwn(req.user, payment.id)), ...(nextAction !== undefined && { nextAction }) };
  if (isNew) created(res, data, "Checkout started. Complete the payment to confirm.");
  else ok(res, data, "Existing checkout returned.");
}));
paymentRouter.get("/", authorize("CLIENT", "LAWYER"), validate({ query: listQuery }), asyncHandler(async (req, res) => {
  const { items, meta } = await service.listOwn(req.user, req.query);
  paginated(res, items, meta);
}));
paymentRouter.get("/:id", authorize("CLIENT", "LAWYER"), validate({ params: idParams }), asyncHandler(async (req, res) => ok(res, await service.getOwn(req.user, req.params.id))));
paymentRouter.post("/:id/demo-confirm", authorize("CLIENT"), validate({ params: idParams, body: demoBody }), asyncHandler(async (req, res) =>
  ok(res, await service.demoConfirm(req.user, req.params.id, req.body), "Demo payment processed.")));

// ---------- escrow ----------
const escrowRouter = express.Router();
escrowRouter.use(authenticate);
escrowRouter.get("/balance", authorize("LAWYER"), asyncHandler(async (req, res) => ok(res, { balances: await service.balance(req.user.id) })));
escrowRouter.get("/transactions", authorize("LAWYER", "ADMIN"), validate({ query: txQuery }), asyncHandler(async (req, res) => {
  // Lawyers always get their own rows, whatever lawyerId they send.
  const lawyerId = req.user.role === "LAWYER" ? req.user.id : req.query.lawyerId;
  const { items, meta } = await service.transactions({ ...req.query, lawyerId });
  paginated(res, items, meta);
}));
escrowRouter.post("/:paymentId/release", authorize("ADMIN"), validate({ params: paymentParams, body: releaseBody }), asyncHandler(async (req, res) =>
  ok(res, await service.release(req, req.params.paymentId, req.body), "Escrow released to the lawyer.")));
escrowRouter.post("/:paymentId/refund", authorize("ADMIN"), validate({ params: paymentParams, body: refundBody }), asyncHandler(async (req, res) =>
  ok(res, await service.refund(req, req.params.paymentId, req.body), "Payment refunded to the client.")));

// ---------- admin ----------
const adminRouter = express.Router();
adminRouter.use(authenticate, authorize("ADMIN"));
adminRouter.get("/", validate({ query: adminListQuery }), asyncHandler(async (req, res) => {
  const { items, meta } = await service.adminList(req.query);
  paginated(res, items, meta); // meta.heldInEscrow: { count, amount }
}));
adminRouter.get("/:id", validate({ params: idParams }), asyncHandler(async (req, res) => ok(res, await service.getOwn(req.user, req.params.id))));

module.exports = { paymentRouter, escrowRouter, adminRouter };
