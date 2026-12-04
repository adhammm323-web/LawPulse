/* /api/v1/clients - client-only endpoints. More are added in later phases. */
"use strict";

const router = require("express").Router();
const asyncHandler = require("../../utils/asyncHandler");
const validate = require("../../middleware/validate");
const authenticate = require("../../middleware/authenticate");
const { authorize } = require("../../middleware/authorize");
const schemas = require("./client.schemas");
const controller = require("./client.controller");
const documentSchemas = require("../documents/document.schemas");
const documentController = require("../documents/document.controller");
const { uploadSingle } = require("../../middleware/upload");
const { idParams } = require("../../validators/common");
const consultationSchemas = require("../consultations/consultation.schemas");
const consultationController = require("../consultations/consultation.controller");
const caseSchemas = require("../cases/case.schemas");
const caseController = require("../cases/case.controller");
const dashboard = require("../dashboard/dashboard.service");
const { ok } = require("../../utils/response");

router.use(authenticate, authorize("CLIENT"));

router.get("/dashboard", asyncHandler(async (req, res) => ok(res, await dashboard.client(req.user))));

// Reviews the client wrote (with the lawyer's reply). Writing one: POST /lawyers/:id/reviews.
router.get("/reviews", ...require("../reviews/review.routes").handlers.listForClient);

// Consultations: only the client's own.
router.get("/consultations", validate({ query: consultationSchemas.listQuery }), asyncHandler(consultationController.listForClient));
router.post("/consultations", validate({ body: consultationSchemas.createBody }), asyncHandler(consultationController.create));
router.get("/consultations/:id", validate({ params: idParams }), asyncHandler(consultationController.get));

// Cases: only the client's own (detail with the lawyer's updates: GET /cases/:id).
router.get("/cases", validate({ query: caseSchemas.listQuery }), asyncHandler(caseController.listForClient));
router.patch(
  "/consultations/:id/cancel",
  validate({ params: idParams, body: consultationSchemas.cancelBody }),
  asyncHandler(consultationController.cancel),
);

router.get("/profile", asyncHandler(controller.getProfile));
router.patch("/profile", validate({ body: schemas.updateProfileBody }), asyncHandler(controller.updateProfile));

// Documents: own uploads + files the lawyer shared on the client's consultations/cases.
router.get("/documents", validate({ query: documentSchemas.listQuery }), asyncHandler(documentController.listForClient));
router.post(
  "/documents",
  uploadSingle,
  validate({ body: documentSchemas.uploadBody }),
  asyncHandler(documentController.upload),
);

module.exports = router;
