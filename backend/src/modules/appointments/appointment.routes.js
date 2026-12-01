/* /api/v1/appointments
   GET    /            own appointments (client or lawyer; admin sees all). Default: upcoming.
   POST   /            approved lawyer, for own case or accepted consultation
   GET    /:id         participant or admin
   PATCH  /:id         approved lawyer: reschedule, or mark COMPLETED / NO_SHOW
   DELETE /:id         participant: cancel (soft; ?reason=...) */
"use strict";

const router = require("express").Router();
const asyncHandler = require("../../utils/asyncHandler");
const validate = require("../../middleware/validate");
const authenticate = require("../../middleware/authenticate");
const { authorize, requireApprovedLawyer } = require("../../middleware/authorize");
const { idParams } = require("../../validators/common");
const schemas = require("./appointment.schemas");
const controller = require("./appointment.controller");

const approvedLawyer = [authorize("LAWYER"), requireApprovedLawyer];

router.use(authenticate);

router.get("/", validate({ query: schemas.listQuery }), asyncHandler(controller.list));
router.post("/", approvedLawyer, validate({ body: schemas.createBody }), asyncHandler(controller.create));
router.get("/:id", validate({ params: idParams }), asyncHandler(controller.get));
router.patch("/:id", approvedLawyer, validate({ params: idParams, body: schemas.updateBody }), asyncHandler(controller.update));
router.delete(
  "/:id",
  authorize("CLIENT", "LAWYER"),
  validate({ params: idParams, query: schemas.cancelQuery }),
  asyncHandler(controller.cancel),
);

module.exports = router;
