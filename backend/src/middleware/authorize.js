/* Role-based authorization. Use after authenticate:
     router.get("/x", authenticate, authorize("ADMIN"), handler)
   requireApprovedLawyer additionally blocks lawyers whose verification is not APPROVED
   (they can still log in, edit their profile and upload documents). */
"use strict";

const prisma = require("../config/database");
const ApiError = require("../utils/ApiError");
const asyncHandler = require("../utils/asyncHandler");

function authorize(...roles) {
  return (req, res, next) => {
    if (!req.user) return next(ApiError.unauthorized());
    if (!roles.includes(req.user.role)) return next(ApiError.forbidden());
    next();
  };
}

const requireApprovedLawyer = asyncHandler(async (req, res, next) => {
  if (req.user?.role !== "LAWYER") throw ApiError.forbidden();
  const profile = await prisma.lawyerProfile.findUnique({
    where: { userId: req.user.id },
    select: { verificationStatus: true },
  });
  if (profile?.verificationStatus !== "APPROVED") {
    throw ApiError.forbidden("Your lawyer account must be approved by an admin first.");
  }
  next();
});

module.exports = { authorize, requireApprovedLawyer };
