/* Reviews.
   - A client may review a consultation only once, only if it is COMPLETED and it is their own
     consultation with that lawyer (unique consultationId in the database backs this up).
   - The lawyer's rating cache (ratingAvg, ratingCount) is recomputed from PUBLISHED reviews inside
     the same transaction, after locking the lawyer row, so concurrent reviews cannot corrupt it.
   - Public output shows the reviewer as "First L." only. */
"use strict";

const prisma = require("../../config/database");
const ApiError = require("../../utils/ApiError");
const { buildMeta } = require("../../utils/pagination");
const { audit } = require("../../services/audit");
const { notify, notifyAdmins } = require("../../services/notify");
const { lockLawyer } = require("../../services/booking");
const { PUBLIC_WHERE } = require("../lawyers/lawyer.public.service");

const SORTS = {
  newest: [{ createdAt: "desc" }, { id: "desc" }],
  highest: [{ rating: "desc" }, { createdAt: "desc" }, { id: "desc" }],
  lowest: [{ rating: "asc" }, { createdAt: "desc" }, { id: "desc" }],
};

const INCLUDE = {
  client: { select: { userId: true, user: { select: { fullName: true } } } },
  lawyer: { select: { userId: true, title: true, user: { select: { fullName: true } } } },
  consultation: { select: { id: true, issueType: true, requestedStart: true } },
};

/** "Mariam Ali Hassan" -> "Mariam H." */
function shortName(fullName = "") {
  const parts = fullName.trim().split(/\s+/).filter(Boolean);
  if (parts.length < 2) return parts[0] || "Client";
  return `${parts[0]} ${parts[parts.length - 1][0].toUpperCase()}.`;
}

function publicDto(r) {
  return {
    id: r.id,
    rating: r.rating,
    comment: r.comment,
    reviewer: shortName(r.client.user.fullName),
    lawyer: { id: r.lawyer.userId, fullName: r.lawyer.user.fullName, title: r.lawyer.title },
    reply: r.lawyerReply ? { text: r.lawyerReply, at: r.repliedAt } : null,
    createdAt: r.createdAt,
  };
}

function fullDto(r) {
  return {
    ...publicDto(r),
    status: r.status,
    client: { id: r.client.userId, fullName: r.client.user.fullName },
    consultation: { id: r.consultation.id, issueType: r.consultation.issueType, requestedStart: r.consultation.requestedStart },
    report: r.reportedAt ? { reason: r.reportReason, at: r.reportedAt } : null,
    updatedAt: r.updatedAt,
  };
}

/** Recomputes the cached rating from PUBLISHED reviews. Call inside a transaction after lockLawyer. */
async function refreshRating(tx, lawyerId) {
  const agg = await tx.review.aggregate({ where: { lawyerId, status: "PUBLISHED" }, _avg: { rating: true }, _count: { _all: true } });
  const avg = agg._avg.rating ? Math.round(agg._avg.rating * 100) / 100 : 0;
  await tx.lawyerProfile.update({ where: { userId: lawyerId }, data: { ratingAvg: avg, ratingCount: agg._count._all } });
  return { average: avg, count: agg._count._all };
}

async function summary(lawyerId) {
  const groups = await prisma.review.groupBy({ by: ["rating"], where: { lawyerId, status: "PUBLISHED" }, _count: { _all: true } });
  const distribution = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
  let count = 0;
  let sum = 0;
  for (const g of groups) {
    distribution[g.rating] = g._count._all;
    count += g._count._all;
    sum += g.rating * g._count._all;
  }
  return { average: count ? Math.round((sum / count) * 100) / 100 : 0, count, distribution };
}

// ---------------------------------------------------------------------------
// Client

async function create(req, lawyerId, { consultationId, rating, comment }) {
  const clientId = req.user.id;
  const review = await prisma.$transaction(async (tx) => {
    const c = await tx.consultation.findFirst({
      where: { id: consultationId, clientId, lawyerId },
      select: { id: true, status: true, review: { select: { id: true } } },
    });
    if (!c) throw ApiError.notFound("Consultation not found.");
    if (c.status !== "COMPLETED") throw ApiError.conflict("You can review a consultation only after it is completed.");
    if (c.review) throw ApiError.conflict("You have already reviewed this consultation.");

    await lockLawyer(tx, lawyerId);
    const r = await tx.review.create({ data: { consultationId, clientId, lawyerId, rating, comment: comment || null }, include: INCLUDE });
    await refreshRating(tx, lawyerId);
    await notify(tx, lawyerId, {
      type: "REVIEW", title: "New review",
      body: `${shortName(req.user.fullName)} rated you ${rating} star${rating === 1 ? "" : "s"}.`, link: "#lawyer-rating",
    });
    return r;
  });
  return fullDto(review);
}

// ---------------------------------------------------------------------------
// Public

async function listForLawyer(lawyerId, { page, limit, sort }) {
  const lawyer = await prisma.lawyerProfile.findFirst({ where: { userId: lawyerId, ...PUBLIC_WHERE }, select: { userId: true } });
  if (!lawyer) throw ApiError.notFound("Lawyer not found.");
  const where = { lawyerId, status: "PUBLISHED" };
  const [rows, total, stats] = await Promise.all([
    prisma.review.findMany({ where, include: INCLUDE, orderBy: SORTS[sort], skip: (page - 1) * limit, take: limit }),
    prisma.review.count({ where }),
    summary(lawyerId),
  ]);
  return { items: rows.map(publicDto), meta: { ...buildMeta({ page, limit }, total), summary: stats } };
}

async function getPublic(id) {
  const r = await prisma.review.findFirst({ where: { id, status: "PUBLISHED", lawyer: PUBLIC_WHERE }, include: INCLUDE });
  if (!r) throw ApiError.notFound("Review not found.");
  return publicDto(r);
}

// ---------------------------------------------------------------------------
// Lawyer (own reviews, including hidden ones so they know what was moderated)

async function listOwn(lawyerId, { page, limit, sort }) {
  const where = { lawyerId };
  const [rows, total, stats] = await Promise.all([
    prisma.review.findMany({ where, include: INCLUDE, orderBy: SORTS[sort], skip: (page - 1) * limit, take: limit }),
    prisma.review.count({ where }),
    summary(lawyerId),
  ]);
  return {
    items: rows.map((r) => ({ ...publicDto(r), status: r.status, consultationId: r.consultation.id, report: r.reportedAt ? { reason: r.reportReason, at: r.reportedAt } : null })),
    meta: { ...buildMeta({ page, limit }, total), summary: stats },
  };
}

// ---------------------------------------------------------------------------
// Client (own reviews, including hidden ones, with the lawyer's reply)

async function listForClient(clientId, { page, limit, sort }) {
  const where = { clientId };
  const [rows, total] = await Promise.all([
    prisma.review.findMany({ where, include: INCLUDE, orderBy: SORTS[sort], skip: (page - 1) * limit, take: limit }),
    prisma.review.count({ where }),
  ]);
  return {
    items: rows.map((r) => ({ ...publicDto(r), status: r.status, consultation: { id: r.consultation.id, issueType: r.consultation.issueType, requestedStart: r.consultation.requestedStart } })),
    meta: buildMeta({ page, limit }, total),
  };
}

/** The lawyer's own review, or 404 (never reveals other lawyers' reviews). */
async function findOwnReview(tx, lawyerId, id) {
  const r = await tx.review.findFirst({ where: { id, lawyerId }, select: { id: true, clientId: true, status: true, lawyerReply: true, reportedAt: true } });
  if (!r) throw ApiError.notFound("Review not found.");
  return r;
}

/** Adds or edits the lawyer's public reply. The client is told the first time. */
async function reply(req, id, { reply: text }) {
  const r = await prisma.$transaction(async (tx) => {
    const before = await findOwnReview(tx, req.user.id, id);
    await tx.review.update({ where: { id }, data: { lawyerReply: text, repliedAt: new Date() } });
    if (!before.lawyerReply) {
      await notify(tx, before.clientId, { type: "REVIEW", title: "The lawyer replied to your review", body: `${req.user.fullName} replied to your review.`, link: "#reviews" });
    }
    return tx.review.findUnique({ where: { id }, include: INCLUDE });
  });
  return { ...publicDto(r), status: r.status };
}

async function removeReply(req, id) {
  await findOwnReview(prisma, req.user.id, id);
  await prisma.review.update({ where: { id }, data: { lawyerReply: null, repliedAt: null } });
}

/** Asks admins to check a review. The review stays visible until an admin decides. */
async function report(req, id, { reason }) {
  return prisma.$transaction(async (tx) => {
    const before = await findOwnReview(tx, req.user.id, id);
    if (before.status === "HIDDEN") throw ApiError.conflict("This review is already hidden.");
    const done = await tx.review.updateMany({ where: { id, reportedAt: null }, data: { reportedAt: new Date(), reportReason: reason } });
    if (done.count !== 1) throw ApiError.conflict("You already reported this review. An admin will check it.");
    await audit(tx, req, { action: "review.report", entityType: "Review", entityId: id, after: { reason } });
    await notifyAdmins(tx, { type: "REVIEW", title: "Review reported", body: `${req.user.fullName} reported a review: ${reason}`.slice(0, 500), link: "#admin-reviews" });
    return { id, reportedAt: new Date(), reason };
  });
}

// ---------------------------------------------------------------------------
// Admin

async function adminList({ page, limit, sort, status, lawyerId, reported }) {
  const where = { ...(status && { status }), ...(lawyerId && { lawyerId }), ...(reported && { reportedAt: { not: null } }) };
  const [rows, total] = await Promise.all([
    prisma.review.findMany({ where, include: INCLUDE, orderBy: SORTS[sort], skip: (page - 1) * limit, take: limit }),
    prisma.review.count({ where }),
  ]);
  return { items: rows.map(fullDto), meta: buildMeta({ page, limit }, total) };
}

async function setStatus(req, id, { status, reason }) {
  const review = await prisma.$transaction(async (tx) => {
    const before = await tx.review.findUnique({ where: { id }, select: { id: true, status: true, lawyerId: true, clientId: true, reportedAt: true } });
    if (!before) throw ApiError.notFound("Review not found.");
    if (before.status === status && !before.reportedAt) throw ApiError.conflict(`The review is already ${status.toLowerCase()}.`);

    if (before.status === status) {
      // Report dismissed: the review stays as it is.
      await tx.review.update({ where: { id }, data: { reportedAt: null, reportReason: null } });
      await audit(tx, req, { action: "review.report_dismiss", entityType: "Review", entityId: id, before: { status, reported: true }, after: { status, reported: false, reason: reason || null } });
      await notify(tx, before.lawyerId, { type: "REVIEW", title: "Review report closed", body: `The moderation team kept the review${reason ? `: ${reason}` : "."}`.slice(0, 500), link: "#lawyer-rating" });
      return tx.review.findUnique({ where: { id }, include: INCLUDE });
    }

    await lockLawyer(tx, before.lawyerId);
    const done = await tx.review.updateMany({ where: { id, status: before.status }, data: { status, reportedAt: null, reportReason: null } });
    if (done.count !== 1) throw ApiError.conflict("This review was changed by someone else. Reload and try again.");
    const rating = await refreshRating(tx, before.lawyerId);
    await audit(tx, req, {
      action: status === "HIDDEN" ? "review.hide" : "review.publish", entityType: "Review", entityId: id,
      before: { status: before.status }, after: { status, reason: reason || null, lawyerRating: rating },
    });
    if (status === "HIDDEN") {
      await notify(tx, before.clientId, {
        type: "REVIEW", title: "Review hidden",
        body: `Your review was hidden by the moderation team${reason ? `: ${reason}` : "."}`.slice(0, 500), link: "#reviews",
      });
      if (before.reportedAt) {
        await notify(tx, before.lawyerId, { type: "REVIEW", title: "Reported review hidden", body: "The moderation team hid the review you reported.", link: "#lawyer-rating" });
      }
    }
    return tx.review.findUnique({ where: { id }, include: INCLUDE });
  });
  return fullDto(review);
}

module.exports = { create, listForLawyer, getPublic, listOwn, listForClient, reply, removeReply, report, adminList, setStatus, refreshRating, shortName };
