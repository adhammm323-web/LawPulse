/* Lawyer verification.
   State machine (LawyerProfile.verificationStatus):
     DRAFT    -> PENDING   lawyer submits (profile complete + at least one BAR_CARD document)
     REJECTED -> PENDING   lawyer re-submits after fixing
     PENDING  -> APPROVED  admin
     PENDING  -> REJECTED  admin, with a reason
   Documents are private: stored outside public/, downloadable only through the admin route. */
"use strict";

const prisma = require("../../config/database");
const ApiError = require("../../utils/ApiError");
const storage = require("../../services/storage");
const { audit } = require("../../services/audit");
const { notify, notifyAdmins } = require("../../services/notify");
const { buildMeta } = require("../../utils/pagination");
const { lockLawyer } = require("../../services/booking");

const MAX_DOCUMENTS = 10;
const DOC_SELECT = { id: true, type: true, originalName: true, mimeType: true, sizeBytes: true, uploadedAt: true };

async function loadProfile(tx, lawyerId) {
  const profile = await tx.lawyerProfile.findUnique({
    where: { userId: lawyerId },
    include: { verificationDocuments: { select: DOC_SELECT, orderBy: { uploadedAt: "asc" } }, _count: { select: { specializations: true } } },
  });
  if (!profile) throw ApiError.notFound("Lawyer profile not found.");
  return profile;
}

function checklist(profile) {
  return {
    profileComplete: Boolean(profile.title && profile.bio && profile.consultationFee && profile._count.specializations > 0),
    hasBarCard: profile.verificationDocuments.some((d) => d.type === "BAR_CARD"),
  };
}

function toStatusDto(profile) {
  const requirements = checklist(profile);
  return {
    status: profile.verificationStatus,
    rejectionReason: profile.rejectionReason,
    submittedAt: profile.submittedAt,
    reviewedAt: profile.reviewedAt,
    requirements,
    canSubmit: ["DRAFT", "REJECTED"].includes(profile.verificationStatus) && requirements.profileComplete && requirements.hasBarCard,
    documents: profile.verificationDocuments,
  };
}

// ---------------------------------------------------------------------------
// Lawyer side

async function getStatus(lawyerId) {
  return toStatusDto(await loadProfile(prisma, lawyerId));
}

async function uploadDocument(lawyerId, file, { type }) {
  const profile = await loadProfile(prisma, lawyerId);
  if (profile.verificationStatus === "APPROVED") throw ApiError.conflict("Your account is already verified.");
  if (profile.verificationDocuments.length >= MAX_DOCUMENTS) {
    throw ApiError.conflict(`You can upload at most ${MAX_DOCUMENTS} verification documents.`);
  }

  const stored = await storage.save(file, storage.VERIFICATION_TYPES, "verification");
  try {
    // Re-check under a row lock: without it, parallel uploads all pass the count above and
    // the 10-document cap can be exceeded (storage exhaustion).
    return await prisma.$transaction(async (tx) => {
      await lockLawyer(tx, lawyerId);
      const count = await tx.verificationDocument.count({ where: { lawyerId } });
      if (count >= MAX_DOCUMENTS) throw ApiError.conflict(`You can upload at most ${MAX_DOCUMENTS} verification documents.`);
      return tx.verificationDocument.create({ data: { lawyerId, type, ...stored }, select: DOC_SELECT });
    });
  } catch (err) {
    await storage.remove(stored.storageKey).catch(() => {});
    throw err;
  }
}

async function submit(lawyerId) {
  return prisma.$transaction(async (tx) => {
    const profile = await loadProfile(tx, lawyerId);
    if (profile.verificationStatus === "PENDING") throw ApiError.conflict("Your documents are already waiting for review.");
    if (profile.verificationStatus === "APPROVED") throw ApiError.conflict("Your account is already verified.");

    const req = checklist(profile);
    const missing = [];
    if (!req.profileComplete) missing.push({ field: "profile", message: "Complete your profile: title, bio, consultation fee and at least one specialization." });
    if (!req.hasBarCard) missing.push({ field: "documents", message: "Upload your bar association card." });
    if (missing.length) throw ApiError.validation(missing, "Your verification request is not complete.");

    const moved = await tx.lawyerProfile.updateMany({
      where: { userId: lawyerId, verificationStatus: { in: ["DRAFT", "REJECTED"] } },
      data: { verificationStatus: "PENDING", submittedAt: new Date(), rejectionReason: null },
    });
    if (moved.count !== 1) throw ApiError.conflict("Your verification status changed. Reload and try again.");

    const user = await tx.user.findUnique({ where: { id: lawyerId }, select: { fullName: true } });
    await notifyAdmins(tx, {
      type: "VERIFICATION",
      title: "Lawyer waiting for review",
      body: `${user.fullName} submitted verification documents.`,
      link: "#admin-lawyers",
    });
    return toStatusDto(await loadProfile(tx, lawyerId));
  });
}

// ---------------------------------------------------------------------------
// Admin side

async function list({ status, q, page, limit }) {
  const where = {
    ...(status !== "ALL" && { verificationStatus: status }),
    user: { status: { not: "DELETED" }, ...(q && { OR: [{ fullName: { contains: q } }, { email: { contains: q } }] }) },
  };
  const [rows, total] = await prisma.$transaction([
    prisma.lawyerProfile.findMany({
      where,
      orderBy: [{ submittedAt: "asc" }, { userId: "asc" }], // oldest request first
      skip: (page - 1) * limit,
      take: limit,
      select: {
        userId: true, barEmail: true, age: true, title: true, verificationStatus: true, submittedAt: true, reviewedAt: true,
        user: { select: { fullName: true, email: true, createdAt: true } },
        _count: { select: { verificationDocuments: true } },
      },
    }),
    prisma.lawyerProfile.count({ where }),
  ]);
  const items = rows.map((r) => ({
    id: r.userId,
    fullName: r.user.fullName,
    email: r.user.email,
    barEmail: r.barEmail,
    age: r.age,
    title: r.title,
    status: r.verificationStatus,
    registeredAt: r.user.createdAt,
    submittedAt: r.submittedAt,
    reviewedAt: r.reviewedAt,
    documentCount: r._count.verificationDocuments,
  }));
  return { items, meta: buildMeta({ page, limit }, total) };
}

async function detail(lawyerId) {
  const profile = await prisma.lawyerProfile.findUnique({
    where: { userId: lawyerId },
    include: {
      user: { select: { fullName: true, email: true, phone: true, status: true, createdAt: true } },
      reviewedBy: { select: { id: true, fullName: true } },
      specializations: { select: { specialization: { select: { id: true, name: true, slug: true } } } },
      verificationDocuments: { select: DOC_SELECT, orderBy: { uploadedAt: "asc" } },
    },
  });
  if (!profile) throw ApiError.notFound("Lawyer not found.");
  return {
    id: profile.userId,
    fullName: profile.user.fullName,
    email: profile.user.email,
    phone: profile.user.phone,
    accountStatus: profile.user.status,
    registeredAt: profile.user.createdAt,
    barEmail: profile.barEmail,
    age: profile.age,
    title: profile.title,
    bio: profile.bio,
    yearsExperience: profile.yearsExperience,
    consultationFee: profile.consultationFee === null ? null : Number(profile.consultationFee),
    currency: profile.currency,
    specializations: profile.specializations.map((s) => s.specialization),
    status: profile.verificationStatus,
    rejectionReason: profile.rejectionReason,
    submittedAt: profile.submittedAt,
    reviewedAt: profile.reviewedAt,
    reviewedBy: profile.reviewedBy,
    documents: profile.verificationDocuments,
  };
}

async function getDocumentFile(lawyerId, documentId) {
  const doc = await prisma.verificationDocument.findFirst({
    where: { id: documentId, lawyerId },
    select: { storageKey: true, originalName: true, mimeType: true },
  });
  if (!doc) throw ApiError.notFound("Document not found.");
  return doc;
}

async function decide(req, lawyerId, decision, reason) {
  const target = decision === "APPROVED" ? "approved" : "rejected";
  return prisma.$transaction(async (tx) => {
    const moved = await tx.lawyerProfile.updateMany({
      where: { userId: lawyerId, verificationStatus: "PENDING" },
      data: {
        verificationStatus: decision,
        reviewedById: req.user.id,
        reviewedAt: new Date(),
        rejectionReason: decision === "REJECTED" ? reason : null,
      },
    });
    if (moved.count !== 1) {
      const exists = await tx.lawyerProfile.findUnique({ where: { userId: lawyerId }, select: { verificationStatus: true } });
      if (!exists) throw ApiError.notFound("Lawyer not found.");
      throw ApiError.conflict(`Only pending requests can be ${target}. Current status: ${exists.verificationStatus}.`);
    }

    await audit(tx, req, {
      action: decision === "APPROVED" ? "lawyer.verification.approve" : "lawyer.verification.reject",
      entityType: "LawyerProfile",
      entityId: lawyerId,
      before: { verificationStatus: "PENDING" },
      after: { verificationStatus: decision, ...(reason && { rejectionReason: reason }) },
    });
    await notify(tx, lawyerId, decision === "APPROVED"
      ? { type: "VERIFICATION", title: "Account verified", body: "Your lawyer account was approved. Clients can now find and book you.", link: "#lawyer-dashboard" }
      : { type: "VERIFICATION", title: "Verification rejected", body: `Your verification was rejected: ${reason}`, link: "#lawyer-dashboard" });

    return { id: lawyerId, status: decision, rejectionReason: reason || null };
  });
}

module.exports = { getStatus, uploadDocument, submit, list, detail, getDocumentFile, decide };
