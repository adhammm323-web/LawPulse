/* Authentication business logic: accounts, passwords and sessions.

   Session model
   - Access token: JWT, 15 min, sent as Bearer header, kept in memory by the frontend.
   - Refresh token: random 48-byte value in an HttpOnly cookie; only its SHA-256 is stored.
   - Every refresh ROTATES the token. All rotations of one login share a familyId.
   - Reuse detection: presenting an already-rotated token (outside a short grace window for
     two tabs refreshing at once) revokes the whole family, i.e. logs that login out everywhere. */
"use strict";

const crypto = require("crypto");
const bcrypt = require("bcrypt");
const prisma = require("../../config/database");
const env = require("../../config/environment");
const ApiError = require("../../utils/ApiError");
const { signAccessToken, newRefreshToken, hashToken, refreshExpiry } = require("../../utils/tokens");
const { USER_INCLUDE, toUserDto } = require("../users/user.presenter");

const REUSE_GRACE_MS = 30 * 1000;
const INVALID_LOGIN = "Invalid email or password.";
// Compared against when the email does not exist, so both cases take the same time.
const DUMMY_HASH = bcrypt.hashSync("dummy-password-for-timing", env.BCRYPT_ROUNDS);

const hashPassword = (pw) => bcrypt.hash(pw, env.BCRYPT_ROUNDS);

/** Creates a refresh token row (in tx) and returns everything the controller needs. */
async function issueSession(tx, user, meta, familyId = crypto.randomUUID()) {
  const refreshToken = newRefreshToken();
  const expiresAt = refreshExpiry();
  const row = await tx.refreshToken.create({
    data: {
      userId: user.id,
      tokenHash: hashToken(refreshToken),
      familyId,
      expiresAt,
      userAgent: meta.userAgent?.slice(0, 255) || null,
      ip: meta.ip?.slice(0, 45) || null,
    },
  });
  return { accessToken: signAccessToken(user), refreshToken, refreshExpiresAt: expiresAt, refreshRowId: row.id };
}

function assertCanSignIn(user) {
  if (!user || user.status === "DELETED") throw ApiError.unauthorized(INVALID_LOGIN);
  if (user.status === "SUSPENDED") throw ApiError.forbidden("This account is suspended. Contact support.");
}

// ---------------------------------------------------------------------------

async function register(input, meta) {
  const passwordHash = await hashPassword(input.password);

  return prisma.$transaction(async (tx) => {
    const exists = await tx.user.findUnique({ where: { email: input.email }, select: { id: true } });
    if (exists) throw ApiError.conflict("An account with this email already exists.");
    if (input.role === "LAWYER") {
      const barTaken = await tx.lawyerProfile.findUnique({ where: { barEmail: input.barEmail }, select: { userId: true } });
      if (barTaken) throw ApiError.conflict("This bar association email is already registered.");
    }

    const user = await tx.user.create({
      data: {
        fullName: input.fullName,
        email: input.email,
        phone: input.phone,
        passwordHash,
        role: input.role,
        ...(input.role === "CLIENT"
          ? { clientProfile: { create: {} } }
          : {
              lawyerProfile: {
                create: {
                  barEmail: input.barEmail,
                  age: input.age,
                  // NEW_LAWYER_STATUS (backend/.env): DRAFT = lawyer submits documents first,
                  // PENDING = straight to the admin "Pending" tab, APPROVED = in Find Lawyer at once
                  verificationStatus: env.NEW_LAWYER_STATUS,
                  ...(env.NEW_LAWYER_STATUS === "PENDING" && { submittedAt: new Date() }),
                  ...(env.NEW_LAWYER_STATUS === "APPROVED" && { submittedAt: new Date(), reviewedAt: new Date() }),
                },
              },
            }),
      },
      include: USER_INCLUDE,
    });

    const session = await issueSession(tx, user, meta);
    return { user: toUserDto(user), ...session };
  });
}

async function login({ email, password, role }, meta) {
  const user = await prisma.user.findUnique({ where: { email }, include: USER_INCLUDE });
  const passwordOk = await bcrypt.compare(password, user ? user.passwordHash : DUMMY_HASH);
  if (!user || !passwordOk || (role && role !== user.role)) throw ApiError.unauthorized(INVALID_LOGIN);
  assertCanSignIn(user);

  return prisma.$transaction(async (tx) => {
    await tx.user.update({ where: { id: user.id }, data: { lastLoginAt: new Date() } });
    const session = await issueSession(tx, user, meta);
    return { user: toUserDto(user), ...session };
  });
}

async function refresh(rawToken, meta) {
  if (!rawToken) throw ApiError.unauthorized("No active session.");
  const now = new Date();
  const token = await prisma.refreshToken.findUnique({
    where: { tokenHash: hashToken(rawToken) },
    include: { user: { include: USER_INCLUDE } },
  });
  if (!token) throw ApiError.unauthorized("No active session.");

  if (token.revokedAt) {
    const justRotated = token.replacedById && now - token.revokedAt < REUSE_GRACE_MS;
    if (!justRotated) {
      // A stolen or replayed token: end every session of this login.
      await prisma.refreshToken.updateMany({ where: { familyId: token.familyId, revokedAt: null }, data: { revokedAt: now } });
      throw ApiError.unauthorized("Session ended. Please log in again.");
    }
    throw ApiError.unauthorized("Session was refreshed by another tab. Retry with the new cookie.");
  }
  if (token.expiresAt <= now) throw ApiError.unauthorized("Session expired. Please log in again.");
  assertCanSignIn(token.user);

  return prisma.$transaction(async (tx) => {
    // Claim the token atomically so two parallel refreshes cannot both rotate it.
    const claimed = await tx.refreshToken.updateMany({ where: { id: token.id, revokedAt: null }, data: { revokedAt: now } });
    if (claimed.count !== 1) throw ApiError.unauthorized("Session was refreshed by another tab. Retry with the new cookie.");

    const session = await issueSession(tx, token.user, meta, token.familyId);
    await tx.refreshToken.update({ where: { id: token.id }, data: { replacedById: session.refreshRowId } });
    return { user: toUserDto(token.user), ...session };
  });
}

/** Revokes the whole family of the presented refresh token. Always succeeds. */
async function logout(rawToken) {
  if (!rawToken) return;
  const token = await prisma.refreshToken.findUnique({ where: { tokenHash: hashToken(rawToken) }, select: { familyId: true } });
  if (!token) return;
  await prisma.refreshToken.updateMany({ where: { familyId: token.familyId, revokedAt: null }, data: { revokedAt: new Date() } });
}

async function me(userId) {
  const user = await prisma.user.findUnique({ where: { id: userId }, include: USER_INCLUDE });
  if (!user) throw ApiError.unauthorized();
  return toUserDto(user);
}

/** Changes the password, ends every other session, and starts a fresh one for this device. */
async function changePassword(userId, { currentPassword, newPassword }, meta) {
  const user = await prisma.user.findUnique({ where: { id: userId }, include: USER_INCLUDE });
  if (!user) throw ApiError.unauthorized();
  if (!(await bcrypt.compare(currentPassword, user.passwordHash))) {
    throw ApiError.validation([{ field: "body.currentPassword", message: "Current password is incorrect." }]);
  }
  const passwordHash = await hashPassword(newPassword);

  return prisma.$transaction(async (tx) => {
    const now = new Date();
    await tx.user.update({ where: { id: userId }, data: { passwordHash, passwordChangedAt: now } });
    await tx.refreshToken.updateMany({ where: { userId, revokedAt: null }, data: { revokedAt: now } });
    const session = await issueSession(tx, user, meta);
    return { user: toUserDto(user), ...session };
  });
}

module.exports = { register, login, refresh, logout, me, changePassword, hashPassword };
