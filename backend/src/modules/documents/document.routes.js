/* /api/v1/documents */
"use strict";

const router = require("express").Router();
const asyncHandler = require("../../utils/asyncHandler");
const validate = require("../../middleware/validate");
const authenticate = require("../../middleware/authenticate");
const { authorize } = require("../../middleware/authorize");
const { uploadSingle } = require("../../middleware/upload");
const { idParams } = require("../../validators/common");
const schemas = require("./document.schemas");
const controller = require("./document.controller");

router.use(authenticate);

router.post(
  "/upload",
  authorize("CLIENT", "LAWYER"),
  uploadSingle,
  validate({ body: schemas.uploadBody }),
  asyncHandler(controller.upload),
);
router.get("/:id", validate({ params: idParams }), asyncHandler(controller.get));
router.get("/:id/download", validate({ params: idParams }), asyncHandler(controller.download));
router.delete("/:id", authorize("CLIENT", "LAWYER"), validate({ params: idParams }), asyncHandler(controller.remove));

module.exports = router;
