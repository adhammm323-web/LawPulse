/* authenticate: requires "Authorization: Bearer <access JWT>".
   The user row is re-read on every request, so a suspension, deletion or password change
   takes effect immediately instead of waiting for the token to expire. */
"use strict";

const prisma = require("../config/database");
const ApiError = require("../utils/ApiError");
const asyncHandler = require("../utils/asyncHandler");
const { verifyAccessToken } = require("../utils/tokens");

const authenticate = asyncHandler(async (req, res, next) => {
  const header = req.get("authorization") || "";
  const [scheme, token] = header.split(" ");
  if (scheme !== "Bearer" || !token) throw ApiError.unauthorized();

  let payload;
  try {
    payload = verifyAccessToken(token);
  } catch (err) {
    throw ApiError.unauthorized(err.name === "TokenExpiredError" ? "Access token expired." : "Invalid access token.");
  }

  const user = await prisma.user.findUnique({
    where: { id: Number(payload.sub) },
    select: { id: true, role: true, status: true, fullName: true, email: true, passwordChangedAt: true },
  });
  if (!user || user.status === "DELETED") throw ApiError.unauthorized("Invalid access token.");
  if (user.status === "SUSPENDED") throw ApiError.forbidden("This account is suspended. Contact support.");
  if (user.role !== payload.role) throw ApiError.unauthorized("Invalid access token.");
  // Tokens issued before the last password change are no longer valid.
  if (user.passwordChangedAt && payload.iat < Math.floor(user.passwordChangedAt.getTime() / 1000)) {
    throw ApiError.unauthorized("Session ended. Please log in again.");
  }

  req.user = { id: user.id, role: user.role, fullName: user.fullName, email: user.email };
  next();
});

module.exports = authenticate;
