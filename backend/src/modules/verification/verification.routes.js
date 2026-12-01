/* Verification routes.
   lawyerRouter -> /api/v1/verification         (lawyer, any verification status)
   adminRouter  -> /api/v1/admin/verifications  (admin only)
   The upload endpoint lives at POST /api/v1/lawyers/verification-documents (see lawyer.routes.js). */
"use strict";

const { z } = require("zod");
const express = require("express");
const asyncHandler = require("../../utils/asyncHandler");
const validate = require("../../middleware/validate");
const authenticate = require("../../middleware/authenticate");
const { authorize } = require("../../middleware/authorize");
const { idParams, id, upper } = require("../../validators/common");
const controller = require("./verification.controller");

// ---------- lawyer ----------
const lawyerRouter = express.Router();
lawyerRouter.use(authenticate, authorize("LAWYER"));
lawyerRouter.get("/status", asyncHandler(controller.getStatus));
lawyerRouter.post("/submit", asyncHandler(controller.submit));

// ---------- admin ----------
const adminRouter = express.Router();
adminRouter.use(authenticate, authorize("ADMIN"));

const listQuery = z.object({
  status: upper(z.enum(["PENDING", "APPROVED", "REJECTED", "DRAFT", "ALL"])).default("PENDING"),
  q: z.string().trim().min(1).max(100).optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});
const rejectBody = z.object({
  reason: z.string().trim().min(5, "Give the lawyer a reason (at least 5 characters).").max(300),
});

adminRouter.get("/", validate({ query: listQuery }), asyncHandler(controller.list));
adminRouter.get("/:id", validate({ params: idParams }), asyncHandler(controller.detail));
adminRouter.get(
  "/:id/documents/:docId/file",
  validate({ params: z.object({ id, docId: id }) }),
  asyncHandler(controller.downloadDocument),
);
adminRouter.patch("/:id/approve", validate({ params: idParams }), asyncHandler(controller.approve));
adminRouter.patch("/:id/reject", validate({ params: idParams, body: rejectBody }), asyncHandler(controller.reject));

module.exports = { lawyerRouter, adminRouter };
