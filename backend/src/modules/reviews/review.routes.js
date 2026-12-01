/* Reviews.
   publicRouter -> /api/v1/reviews        GET /:id
   adminRouter  -> /api/v1/admin/reviews  GET /, PATCH /:id/status
   The lawyer-scoped routes live in lawyer.routes.js:
     POST /lawyers/:id/reviews (client), GET /lawyers/:id/reviews (public), GET /lawyers/reviews (lawyer). */
"use strict";

const { z } = require("zod");
const express = require("express");
const asyncHandler = require("../../utils/asyncHandler");
const validate = require("../../middleware/validate");
const authenticate = require("../../middleware/authenticate");
const { authorize } = require("../../middleware/authorize");
const { idParams, id, upper } = require("../../validators/common");
const { ok, created, paginated, noContent } = require("../../utils/response");
const service = require("./review.service");

const listQuery = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(10),
  sort: z.enum(["newest", "highest", "lowest"]).default("newest"),
});
const createBody = z.object({
  consultationId: id,
  rating: z.coerce.number().int("Rating must be a whole number.").min(1, "Rating must be 1 to 5.").max(5, "Rating must be 1 to 5."),
  comment: z.string().trim().min(3, "Comment must be at least 3 characters.").max(1000).optional(),
});
const adminListQuery = listQuery.extend({
  limit: z.coerce.number().int().min(1).max(100).default(20),
  status: upper(z.enum(["PUBLISHED", "HIDDEN"])).optional(),
  lawyerId: id.optional(),
  reported: z.enum(["true", "false"]).transform((v) => v === "true").optional(),
});
const replyBody = z.object({ reply: z.string().trim().min(3, "Reply must be at least 3 characters.").max(1000) });
const reportBody = z.object({ reason: z.string().trim().min(10, "Explain the problem in at least 10 characters.").max(300) });
const statusBody = z.object({
  status: upper(z.enum(["PUBLISHED", "HIDDEN"])),
  reason: z.string().trim().min(3).max(300).optional(),
});

// Handlers used by lawyer.routes.js
const handlers = {
  create: [
    validate({ params: idParams, body: createBody }),
    asyncHandler(async (req, res) => created(res, await service.create(req, req.params.id, req.body), "Thank you for your review.")),
  ],
  listForLawyer: [
    validate({ params: idParams, query: listQuery }),
    asyncHandler(async (req, res) => {
      const { items, meta } = await service.listForLawyer(req.params.id, req.query);
      paginated(res, items, meta);
    }),
  ],
  reply: [
    validate({ params: idParams, body: replyBody }),
    asyncHandler(async (req, res) => ok(res, await service.reply(req, req.params.id, req.body), "Reply saved.")),
  ],
  removeReply: [
    validate({ params: idParams }),
    asyncHandler(async (req, res) => {
      await service.removeReply(req, req.params.id);
      noContent(res);
    }),
  ],
  report: [
    validate({ params: idParams, body: reportBody }),
    asyncHandler(async (req, res) => ok(res, await service.report(req, req.params.id, req.body), "Review reported. An admin will check it.")),
  ],
  listForClient: [
    validate({ query: listQuery }),
    asyncHandler(async (req, res) => {
      const { items, meta } = await service.listForClient(req.user.id, req.query);
      paginated(res, items, meta);
    }),
  ],
  listOwn: [
    validate({ query: listQuery }),
    asyncHandler(async (req, res) => {
      const { items, meta } = await service.listOwn(req.user.id, req.query);
      paginated(res, items, meta);
    }),
  ],
};

const publicRouter = express.Router();
publicRouter.get("/:id", validate({ params: idParams }), asyncHandler(async (req, res) => ok(res, await service.getPublic(req.params.id))));

const adminRouter = express.Router();
adminRouter.use(authenticate, authorize("ADMIN"));
adminRouter.get("/", validate({ query: adminListQuery }), asyncHandler(async (req, res) => {
  const { items, meta } = await service.adminList(req.query);
  paginated(res, items, meta);
}));
adminRouter.patch("/:id/status", validate({ params: idParams, body: statusBody }), asyncHandler(async (req, res) =>
  ok(res, await service.setStatus(req, req.params.id, req.body), "Review status updated.")));

module.exports = { handlers, publicRouter, adminRouter };
