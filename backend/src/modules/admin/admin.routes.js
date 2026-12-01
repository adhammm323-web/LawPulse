/* /api/v1/admin — dashboard and user management (admin only).
     GET    /dashboard
     GET    /users            ?role&status&q&sort
     GET    /clients, /lawyers  shortcuts for /users?role=... (/lawyers also ?verificationStatus)
     GET    /users/:id
     PATCH  /users/:id/status   { status: ACTIVE|SUSPENDED, reason }
     DELETE /users/:id          soft delete + anonymise (?reason=) */
"use strict";

const { z } = require("zod");
const router = require("express").Router();
const asyncHandler = require("../../utils/asyncHandler");
const validate = require("../../middleware/validate");
const authenticate = require("../../middleware/authenticate");
const { authorize } = require("../../middleware/authorize");
const { idParams, upper } = require("../../validators/common");
const { paginationQuery } = require("../../utils/pagination");
const { ok, paginated, noContent } = require("../../utils/response");
const service = require("./admin.service");

const listQuery = paginationQuery(["createdAt", "fullName", "lastLoginAt"]).extend({
  role: upper(z.enum(["CLIENT", "LAWYER", "ADMIN"])).optional(),
  status: upper(z.enum(["ACTIVE", "SUSPENDED", "DELETED"])).optional(),
  verificationStatus: upper(z.enum(["DRAFT", "PENDING", "APPROVED", "REJECTED"])).optional(),
  q: z.string().trim().min(1).max(100).optional(),
});
const statusBody = z
  .object({
    status: upper(z.enum(["ACTIVE", "SUSPENDED"])),
    reason: z.string().trim().min(5, "Give a reason (at least 5 characters).").max(300).optional(),
  })
  .refine((b) => b.status !== "SUSPENDED" || b.reason, { message: "A reason is required to suspend an account.", path: ["reason"] });
const deleteQuery = z.object({ reason: z.string().trim().min(3).max(300).optional() });

const list = (role) => asyncHandler(async (req, res) => {
  const { items, meta } = await service.listUsers({ ...req.query, ...(role && { role }) });
  paginated(res, items, meta);
});

router.use(authenticate, authorize("ADMIN"));
router.get("/dashboard", asyncHandler(async (req, res) => ok(res, await service.dashboard())));
router.get("/users", validate({ query: listQuery }), list());
router.get("/clients", validate({ query: listQuery }), list("CLIENT"));
router.get("/lawyers", validate({ query: listQuery }), list("LAWYER"));
router.get("/users/:id", validate({ params: idParams }), asyncHandler(async (req, res) => ok(res, await service.getUser(req.params.id))));
router.patch("/users/:id/status", validate({ params: idParams, body: statusBody }), asyncHandler(async (req, res) =>
  ok(res, await service.setStatus(req, req.params.id, req.body), req.body.status === "SUSPENDED" ? "Account suspended." : "Account reactivated.")));
router.delete("/users/:id", validate({ params: idParams, query: deleteQuery }), asyncHandler(async (req, res) => {
  await service.remove(req, req.params.id, req.query);
  noContent(res);
}));

module.exports = router;
