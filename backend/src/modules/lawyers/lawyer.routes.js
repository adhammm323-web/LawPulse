/* /api/v1/lawyers
   Order matters: fixed paths (/profile, /search, /verification-documents) are registered
   BEFORE /:id, and :id must be numeric. */
"use strict";

const router = require("express").Router();
const asyncHandler = require("../../utils/asyncHandler");
const validate = require("../../middleware/validate");
const authenticate = require("../../middleware/authenticate");
const { authorize, requireApprovedLawyer } = require("../../middleware/authorize");
const { uploadSingle } = require("../../middleware/upload");
const { idParams } = require("../../validators/common");
const { ok } = require("../../utils/response");
const schemas = require("./lawyer.schemas");
const controller = require("./lawyer.controller");
const verificationController = require("../verification/verification.controller");
const availability = require("../availability/availability.service");
const dashboard = require("../dashboard/dashboard.service");
const consultationSchemas = require("../consultations/consultation.schemas");
const consultationController = require("../consultations/consultation.controller");
const caseSchemas = require("../cases/case.schemas");
const caseController = require("../cases/case.controller");
const appointmentSchemas = require("../appointments/appointment.schemas");
const appointmentController = require("../appointments/appointment.controller");
const reviews = require("../reviews/review.routes").handlers;
const photo = require("./lawyer.photo");

const lawyerOnly = [authenticate, authorize("LAWYER")];

// ---------- own profile (lawyer, any verification status) ----------
router.get("/profile", lawyerOnly, asyncHandler(controller.getProfile));
router.post("/profile", lawyerOnly, validate({ body: schemas.createProfileBody }), asyncHandler(controller.createProfile));
router.patch("/profile", lawyerOnly, validate({ body: schemas.updateProfileBody }), asyncHandler(controller.updateProfile));

// ---------- profile photo (stored privately, served through the API) ----------
router.get("/profile/photo", lawyerOnly, asyncHandler(photo.getOwn));
router.post("/profile/photo", lawyerOnly, uploadSingle, asyncHandler(photo.upload));
router.delete("/profile/photo", lawyerOnly, asyncHandler(photo.remove));

// ---------- verification documents (private) ----------
router.post(
  "/verification-documents",
  lawyerOnly,
  uploadSingle,
  validate({ body: schemas.verificationUploadBody }),
  asyncHandler(verificationController.uploadDocument),
);

// ---------- availability (any lawyer, so it can be prepared before approval) ----------
router.get("/availability", lawyerOnly, asyncHandler(async (req, res) => ok(res, await availability.get(req.user.id))));
router.put(
  "/availability",
  lawyerOnly,
  validate({ body: availability.putBody }),
  asyncHandler(async (req, res) => ok(res, await availability.replace(req.user.id, req.body), "Availability saved.")),
);

// ---------- dashboard (any lawyer: shows the verification status too) ----------
router.get("/dashboard", lawyerOnly, asyncHandler(async (req, res) => ok(res, await dashboard.lawyer(req.user))));

// ---------- own reviews (any lawyer) ----------
router.get("/reviews", lawyerOnly, ...reviews.listOwn);
router.put("/reviews/:id/reply", lawyerOnly, ...reviews.reply);
router.delete("/reviews/:id/reply", lawyerOnly, ...reviews.removeReply);
router.post("/reviews/:id/report", lawyerOnly, ...reviews.report);

// ---------- work: approved lawyers only, and only their own records ----------
const approved = [...lawyerOnly, requireApprovedLawyer];
router.get("/consultations", approved, validate({ query: consultationSchemas.listQuery }), asyncHandler(consultationController.listForLawyer));
router.get("/consultations/:id", approved, validate({ params: idParams }), asyncHandler(consultationController.get));
router.patch(
  "/consultations/:id/respond",
  approved,
  validate({ params: idParams, body: consultationSchemas.respondBody }),
  asyncHandler(consultationController.respond),
);
router.patch(
  "/consultations/:id/cancel",
  approved,
  validate({ params: idParams, body: consultationSchemas.lawyerCancelBody }),
  asyncHandler(consultationController.cancel),
);
router.patch("/consultations/:id/complete", approved, validate({ params: idParams }), asyncHandler(consultationController.complete));

router.get("/cases", approved, validate({ query: caseSchemas.listQuery }), asyncHandler(caseController.listForLawyer));
router.get("/cases/:id", approved, validate({ params: idParams }), asyncHandler(caseController.detail));
router.post("/cases/:id/updates", approved, validate({ params: idParams, body: caseSchemas.updateBody }), asyncHandler(caseController.addUpdate));

router.get("/schedule", approved, validate({ query: appointmentSchemas.scheduleQuery }), asyncHandler(appointmentController.schedule));

// ---------- public directory ----------
router.get("/", validate({ query: schemas.searchQuery }), asyncHandler(controller.search));
router.get("/search", validate({ query: schemas.searchQuery }), asyncHandler(controller.search));
router.get("/:id", validate({ params: idParams }), asyncHandler(controller.getPublic));
router.get("/:id/reviews", ...reviews.listForLawyer);
router.get("/:id/photo", validate({ params: idParams }), asyncHandler(photo.getPublic));
// Public weekly hours of an approved lawyer (used by the booking form).
router.get("/:id/availability", validate({ params: idParams }), asyncHandler(async (req, res) => {
  const prisma = require("../../config/database");
  const { PUBLIC_WHERE } = require("./lawyer.public.service");
  const found = await prisma.lawyerProfile.findFirst({ where: { userId: req.params.id, ...PUBLIC_WHERE }, select: { userId: true } });
  if (!found) throw require("../../utils/ApiError").notFound("Lawyer not found.");
  ok(res, await availability.get(req.params.id));
}));
router.post("/:id/reviews", authenticate, authorize("CLIENT"), ...reviews.create);

module.exports = router;
