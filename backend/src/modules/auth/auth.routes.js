/* /api/v1/auth */
"use strict";

const router = require("express").Router();
const asyncHandler = require("../../utils/asyncHandler");
const validate = require("../../middleware/validate");
const authenticate = require("../../middleware/authenticate");
const requireCsrfHeader = require("../../middleware/csrf");
const { loginLimiter, loginIpLimiter, formLimiter } = require("../../middleware/rateLimit");
const schemas = require("./auth.schemas");
const controller = require("./auth.controller");

router.post("/register", formLimiter, validate({ body: schemas.registerBody }), asyncHandler(controller.register));
router.post("/login", loginIpLimiter, loginLimiter, validate({ body: schemas.loginBody }), asyncHandler(controller.login));
router.post("/refresh-token", requireCsrfHeader, asyncHandler(controller.refreshToken));
router.post("/logout", requireCsrfHeader, asyncHandler(controller.logout));
router.get("/me", authenticate, asyncHandler(controller.me));
router.patch(
  "/change-password",
  authenticate,
  validate({ body: schemas.changePasswordBody }),
  asyncHandler(controller.changePassword),
);

module.exports = router;
