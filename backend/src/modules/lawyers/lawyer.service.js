"use strict";

const prisma = require("../../config/database");
const ApiError = require("../../utils/ApiError");
const { USER_INCLUDE, toUserDto } = require("../users/user.presenter");

const PROFILE_FIELDS = [
  "title", "bio", "consultationFee", "languages", "yearsExperience", "location", "consultationMode", "responseTime",
];

async function loadLawyer(tx, userId) {
  const user = await tx.user.findUnique({ where: { id: userId }, include: USER_INCLUDE });
  if (!user?.lawyerProfile) throw ApiError.notFound("Lawyer profile not found.");
  return user;
}

async function assertSpecializationsExist(tx, ids) {
  const found = await tx.specialization.count({ where: { id: { in: ids } } });
  if (found !== ids.length) {
    throw ApiError.validation([{ field: "body.specializationIds", message: "One or more specializations do not exist." }]);
  }
}

async function writeProfile(tx, userId, input) {
  const profileData = Object.fromEntries(PROFILE_FIELDS.filter((k) => input[k] !== undefined).map((k) => [k, input[k]]));

  if (input.specializationIds) {
    await assertSpecializationsExist(tx, input.specializationIds);
    await tx.lawyerSpecialization.deleteMany({ where: { lawyerId: userId } });
    await tx.lawyerSpecialization.createMany({
      data: input.specializationIds.map((specializationId) => ({ lawyerId: userId, specializationId })),
    });
  }

  await tx.user.update({
    where: { id: userId },
    data: {
      ...(input.fullName !== undefined && { fullName: input.fullName }),
      ...(input.phone !== undefined && { phone: input.phone }),
      ...(Object.keys(profileData).length && { lawyerProfile: { update: profileData } }),
    },
  });
  return toUserDto(await loadLawyer(tx, userId));
}

async function getProfile(userId) {
  return toUserDto(await loadLawyer(prisma, userId));
}

/** First completion of the professional profile. Afterwards use PATCH. */
async function createProfile(userId, input) {
  return prisma.$transaction(async (tx) => {
    const user = await loadLawyer(tx, userId);
    if (user.lawyerProfile.title && user.lawyerProfile.bio) {
      throw ApiError.conflict("Your profile already exists. Use PATCH /lawyers/profile to change it.");
    }
    return writeProfile(tx, userId, input);
  });
}

async function updateProfile(userId, input) {
  return prisma.$transaction(async (tx) => {
    const user = await loadLawyer(tx, userId);
    // The verified identity must stay the one the admin approved.
    if (input.fullName !== undefined && input.fullName !== user.fullName && user.lawyerProfile.verificationStatus === "APPROVED") {
      throw ApiError.conflict("Verified lawyers cannot change their name. Contact support.");
    }
    return writeProfile(tx, userId, input);
  });
}

module.exports = { getProfile, createProfile, updateProfile };
