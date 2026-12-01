/* Lawyer profile photos.
   Stored in private storage like every upload; served only through these handlers:
     POST   /lawyers/profile/photo   lawyer uploads / replaces their own photo (PNG or JPEG, max 2 MB)
     DELETE /lawyers/profile/photo   lawyer removes it
     GET    /lawyers/profile/photo   lawyer sees their own photo (any verification status)
     GET    /lawyers/:id/photo       public, only for approved + active lawyers */
"use strict";

const prisma = require("../../config/database");
const ApiError = require("../../utils/ApiError");
const storage = require("../../services/storage");
const { ok, noContent } = require("../../utils/response");
const { PUBLIC_WHERE } = require("./lawyer.public.service");

const MAX_BYTES = 2 * 1024 * 1024;
const PHOTO_TYPES = ["png", "jpg"];
const MIME = { ".png": "image/png", ".jpg": "image/jpeg" };

/** Version-stamped URL so browsers reload the image after it changes. */
function photoUrl(userId, photoKey) {
  if (!photoKey) return null;
  return `/api/v1/lawyers/${userId}/photo?v=${photoKey.slice(-12, -4)}`;
}

function sendPhoto(res, photoKey, cacheable) {
  const ext = photoKey.slice(photoKey.lastIndexOf("."));
  res.set("Content-Type", MIME[ext] || "application/octet-stream");
  // The API sets no-store by default; public photos may be cached briefly.
  res.set("Cache-Control", cacheable ? "public, max-age=300" : "private, no-store");
  res.set("Content-Disposition", "inline");
  return new Promise((resolve, reject) => {
    res.sendFile(storage.resolveKey(photoKey), { dotfiles: "deny" }, (err) => {
      if (!err) return resolve();
      if (err.code === "ENOENT" && !res.headersSent) return reject(ApiError.notFound("Photo not found."));
      return reject(err);
    });
  });
}

async function upload(req, res) {
  if (req.file && req.file.size > MAX_BYTES) {
    throw ApiError.validation([{ field: "file", message: "The photo must be 2 MB or smaller." }]);
  }
  const stored = await storage.save(req.file, PHOTO_TYPES, "photos");
  let previous;
  try {
    previous = await prisma.$transaction(async (tx) => {
      const p = await tx.lawyerProfile.findUnique({ where: { userId: req.user.id }, select: { photoKey: true } });
      if (!p) throw ApiError.notFound("Lawyer profile not found.");
      await tx.lawyerProfile.update({ where: { userId: req.user.id }, data: { photoKey: stored.storageKey } });
      return p.photoKey;
    });
  } catch (err) {
    await storage.remove(stored.storageKey).catch(() => {});
    throw err;
  }
  if (previous) await storage.remove(previous).catch(() => {});
  ok(res, { photoUrl: photoUrl(req.user.id, stored.storageKey) }, "Photo updated.");
}

async function remove(req, res) {
  const p = await prisma.lawyerProfile.findUnique({ where: { userId: req.user.id }, select: { photoKey: true } });
  if (p?.photoKey) {
    await prisma.lawyerProfile.update({ where: { userId: req.user.id }, data: { photoKey: null } });
    await storage.remove(p.photoKey).catch(() => {});
  }
  noContent(res);
}

async function getOwn(req, res) {
  const p = await prisma.lawyerProfile.findUnique({ where: { userId: req.user.id }, select: { photoKey: true } });
  if (!p?.photoKey) throw ApiError.notFound("No photo uploaded yet.");
  await sendPhoto(res, p.photoKey, false);
}

async function getPublic(req, res) {
  const p = await prisma.lawyerProfile.findFirst({ where: { AND: [PUBLIC_WHERE, { userId: req.params.id }] }, select: { photoKey: true } });
  if (!p?.photoKey) throw ApiError.notFound("Photo not found.");
  await sendPhoto(res, p.photoKey, true);
}

module.exports = { upload, remove, getOwn, getPublic, photoUrl, MAX_BYTES };
