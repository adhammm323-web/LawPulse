"use strict";

const prisma = require("../../config/database");
const ApiError = require("../../utils/ApiError");
const { USER_INCLUDE, toUserDto } = require("../users/user.presenter");

async function getProfile(userId) {
  const user = await prisma.user.findUnique({ where: { id: userId }, include: USER_INCLUDE });
  if (!user?.clientProfile) throw ApiError.notFound("Client profile not found.");
  return toUserDto(user);
}

/** Only fullName, phone and city can change here; email and role are never taken from the body. */
async function updateProfile(userId, { fullName, phone, city }) {
  const user = await prisma.user.update({
    where: { id: userId },
    data: {
      ...(fullName !== undefined && { fullName }),
      ...(phone !== undefined && { phone }),
      ...(city !== undefined && { clientProfile: { update: { city } } }),
    },
    include: USER_INCLUDE,
  });
  return toUserDto(user);
}

module.exports = { getProfile, updateProfile };
