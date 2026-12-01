/* Case documents.
   Who can SEE a document: its owner, the client and lawyer of the consultation/case it is
   attached to, and admins. Everyone else gets 404 (we do not reveal that it exists).
   Who can DELETE: only the owner (soft delete + file removed from disk). */
"use strict";

const prisma = require("../../config/database");
const ApiError = require("../../utils/ApiError");
const storage = require("../../services/storage");
const { buildMeta } = require("../../utils/pagination");

const DOC_INCLUDE = {
  owner: { select: { id: true, fullName: true, role: true } },
  consultation: { select: { clientId: true, lawyerId: true } },
  case: { select: { clientId: true, lawyerId: true } },
};

function isParty(link, userId) {
  return Boolean(link && (link.clientId === userId || link.lawyerId === userId));
}

function canView(doc, user) {
  return user.role === "ADMIN" || doc.ownerId === user.id || isParty(doc.consultation, user.id) || isParty(doc.case, user.id);
}

function toDto(doc, user) {
  return {
    id: doc.id,
    originalName: doc.originalName,
    description: doc.description,
    mimeType: doc.mimeType,
    sizeBytes: doc.sizeBytes,
    consultationId: doc.consultationId,
    caseId: doc.caseId,
    owner: doc.owner,
    isOwner: doc.ownerId === user.id,
    createdAt: doc.createdAt,
  };
}

/** Throws 404 unless the user is the client or lawyer of the consultation/case. */
async function assertLinkAllowed(user, { consultationId, caseId }) {
  if (consultationId) {
    const c = await prisma.consultation.findUnique({ where: { id: consultationId }, select: { clientId: true, lawyerId: true } });
    if (!isParty(c, user.id)) throw ApiError.notFound("Consultation not found.");
  }
  if (caseId) {
    const c = await prisma.case.findUnique({ where: { id: caseId }, select: { clientId: true, lawyerId: true } });
    if (!isParty(c, user.id)) throw ApiError.notFound("Case not found.");
  }
}

async function upload(user, file, { consultationId, caseId, description }) {
  await assertLinkAllowed(user, { consultationId, caseId });
  const stored = await storage.save(file, storage.DOCUMENT_TYPES, "documents");
  try {
    const doc = await prisma.document.create({
      data: { ownerId: user.id, consultationId, caseId, description, ...stored },
      include: DOC_INCLUDE,
    });
    return toDto(doc, user);
  } catch (err) {
    await storage.remove(stored.storageKey).catch(() => {});
    throw err;
  }
}

async function findVisible(id, user) {
  const doc = await prisma.document.findFirst({ where: { id, deletedAt: null }, include: DOC_INCLUDE });
  if (!doc || !canView(doc, user)) throw ApiError.notFound("Document not found.");
  return doc;
}

async function get(id, user) {
  return toDto(await findVisible(id, user), user);
}

async function getFile(id, user) {
  return findVisible(id, user);
}

async function remove(id, user) {
  const doc = await findVisible(id, user);
  if (doc.ownerId !== user.id) throw ApiError.forbidden("Only the person who uploaded this document can delete it.");
  // Claim the row first so two parallel deletes cannot both run.
  const done = await prisma.document.updateMany({ where: { id, deletedAt: null }, data: { deletedAt: new Date() } });
  if (done.count !== 1) throw ApiError.notFound("Document not found.");
  try {
    await storage.remove(doc.storageKey);
  } catch (err) {
    // The row is already hidden; log so the orphaned file can be cleaned up.
    console.error("[documents] could not remove file", doc.storageKey, err.message);
  }
}

/** Client's documents: own uploads + anything shared on their consultations or cases. */
async function listForClient(user, { page, limit, consultationId, caseId }) {
  const where = {
    deletedAt: null,
    OR: [{ ownerId: user.id }, { consultation: { clientId: user.id } }, { case: { clientId: user.id } }],
    ...(consultationId && { consultationId }),
    ...(caseId && { caseId }),
  };
  const [rows, total] = await prisma.$transaction([
    prisma.document.findMany({ where, include: DOC_INCLUDE, orderBy: [{ createdAt: "desc" }, { id: "desc" }], skip: (page - 1) * limit, take: limit }),
    prisma.document.count({ where }),
  ]);
  return { items: rows.map((d) => toDto(d, user)), meta: buildMeta({ page, limit }, total) };
}

module.exports = { upload, get, getFile, remove, listForClient };
