/* /api/v1/cases - shared case routes (client: own, lawyer: assigned, admin: all). */
"use strict";

const router = require("express").Router();
const asyncHandler = require("../../utils/asyncHandler");
const validate = require("../../middleware/validate");
const authenticate = require("../../middleware/authenticate");
const { authorize, requireApprovedLawyer } = require("../../middleware/authorize");
const { idParams } = require("../../validators/common");
const schemas = require("./case.schemas");
const controller = require("./case.controller");

router.use(authenticate);

router.get("/:id", validate({ params: idParams }), asyncHandler(controller.detail));
router.patch(
  "/:id/status",
  authorize("LAWYER"),
  requireApprovedLawyer,
  validate({ params: idParams, body: schemas.statusBody }),
  asyncHandler(controller.changeStatus),
);

module.exports = router;
