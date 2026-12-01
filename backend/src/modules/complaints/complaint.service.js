/* Complaints.
   Any logged-in client or lawyer can file one and see only their own.
   Status rules (admin only):
     OPEN      -> IN_REVIEW | RESOLVED | REJECTED
     IN_REVIEW -> RESOLVED | REJECTED
     RESOLVED  -> IN_REVIEW              (reopen)
     REJECTED  -> IN_REVIEW              (reopen)
   Answering an OPEN complaint moves it to IN_REVIEW. Every admin action is audit-logged and
   the author is notified in the same transaction. */
"use strict";

const prisma = require("../../config/database");
const ApiError = require("../../utils/ApiError");
const { buildMeta } = require("../../utils/pagination");
const { audit } = require("../../services/audit");
const { notify, notifyAdmins } = require("../../services/notify");

const TRANSITIONS = {
  OPEN: ["IN_REVIEW", "RESOLVED", "REJECTED"],
  IN_REVIEW: ["RESOLVED", "REJECTED"],
  RESOLVED: ["IN_REVIEW"],
  REJECTED: ["IN_REVIEW"],
};
const LABELS = { OPEN: "Open", IN_REVIEW: "In review", RESOLVED: "Resolved", REJECTED: "Rejected" };
const CATEGORY_LABELS = {
  PLATFORM_ISSUE: "Platform Issue", CONSULTATION: "Consultation", PAYMENT_ESCROW: "Payment / Escrow",
  LAWYER_SERVICE: "Lawyer Service", SUGGESTION: "Suggestion",
};

const INCLUDE = {
  user: { select: { id: true, fullName: true, email: true, role: true } },
  assignedAdmin: { select: { id: true, fullName: true } },
  relatedPayment: { select: { id: true, ref: true } },
  responses: { orderBy: { createdAt: "asc" }, include: { admin: { select: { id: true, fullName: true } } } },
};
const LIST_INCLUDE = { ...INCLUDE, responses: false, _count: { select: { responses: true } } };

/** asAdmin adds the author's contact details and the admins' names. */
function toDto(c, asAdmin = false) {
  const dto = {
    id: c.id,
    ref: c.ref,
    subject: c.subject,
    category: c.category,
    categoryLabel: CATEGORY_LABELS[c.category],
    details: c.details,
    status: c.status,
    statusLabel: LABELS[c.status],
    handlerTeam: c.handlerTeam,
    relatedConsultationId: c.relatedConsultationId,
    relatedPayment: c.relatedPayment ? { id: c.relatedPayment.id, ref: c.relatedPayment.ref } : null,
    resolvedAt: c.resolvedAt,
    createdAt: c.createdAt,
    updatedAt: c.updatedAt,
  };
  if (c.responses) {
    dto.responses = c.responses.map((r) => ({
      id: r.id, message: r.message, createdAt: r.createdAt,
      // Users see the team, not which admin answered.
      from: asAdmin ? { id: r.admin.id, fullName: r.admin.fullName } : "Law Pulse Support",
    }));
  } else {
    dto.responseCount = c._count?.responses ?? 0;
  }
  if (asAdmin) {
    dto.user = c.user;
    dto.assignedAdmin = c.assignedAdmin;
  }
  return dto;
}

// ---------------------------------------------------------------------------
// User

async function create(user, { subject, category, details, relatedConsultationId, relatedPaymentId }) {
  const party = user.role === "CLIENT" ? { clientId: user.id } : { lawyerId: user.id };
  // Linked records must belong to the author (404 otherwise, so ids of others are not revealed).
  if (relatedConsultationId && !(await prisma.consultation.findFirst({ where: { id: relatedConsultationId, ...party }, select: { id: true } }))) {
    throw ApiError.notFound("Consultation not found.");
  }
  if (relatedPaymentId && !(await prisma.payment.findFirst({ where: { id: relatedPaymentId, ...party }, select: { id: true } }))) {
    throw ApiError.notFound("Payment not found.");
  }

  const complaint = await prisma.$transaction(async (tx) => {
    const c = await tx.complaint.create({
      data: { userId: user.id, subject, category, details, relatedConsultationId: relatedConsultationId || null, relatedPaymentId: relatedPaymentId || null },
    });
    const ref = "#LP-CMP-" + (1000 + c.id);
    await tx.complaint.update({ where: { id: c.id }, data: { ref } });
    await notifyAdmins(tx, { type: "COMPLAINT", title: "New complaint", body: `${ref}: ${subject}`, link: "#admin-complaints" });
    return tx.complaint.findUnique({ where: { id: c.id }, include: INCLUDE });
  });
  return toDto(complaint);
}

async function list(where, { page, limit, status, category, q }, asAdmin) {
  const filter = {
    ...where,
    ...(status && { status }),
    ...(category && { category }),
    ...(q && { OR: [{ subject: { contains: q } }, { ref: { contains: q } }, ...(asAdmin ? [{ user: { fullName: { contains: q } } }, { user: { email: { contains: q } } }] : [])] }),
  };
  const [rows, total] = await Promise.all([
    prisma.complaint.findMany({ where: filter, include: LIST_INCLUDE, orderBy: [{ createdAt: "desc" }, { id: "desc" }], skip: (page - 1) * limit, take: limit }),
    prisma.complaint.count({ where: filter }),
  ]);
  const meta = buildMeta({ page, limit }, total);
  if (asAdmin) {
    const groups = await prisma.complaint.groupBy({ by: ["status"], _count: { _all: true } });
    meta.counts = Object.fromEntries(Object.keys(LABELS).map((s) => [s, groups.find((g) => g.status === s)?._count._all || 0]));
  }
  return { items: rows.map((c) => toDto(c, asAdmin)), meta };
}

const listOwn = (user, query) => list({ userId: user.id }, query, false);
const adminList = (query) => list({}, query, true);

async function get(user, id) {
  const where = user.role === "ADMIN" ? { id } : { id, userId: user.id };
  const c = await prisma.complaint.findFirst({ where, include: INCLUDE });
  if (!c) throw ApiError.notFound("Complaint not found.");
  return toDto(c, user.role === "ADMIN");
}

// ---------------------------------------------------------------------------
// Admin

function statusData(req, current, next) {
  return {
    status: next,
    resolvedAt: ["RESOLVED", "REJECTED"].includes(next) ? new Date() : null,
    ...(next === "IN_REVIEW" && !current.assignedAdminId && { assignedAdminId: req.user.id }),
  };
}

async function changeStatus(req, id, { status, handlerTeam }) {
  const complaint = await prisma.$transaction(async (tx) => {
    const c = await tx.complaint.findUnique({ where: { id } });
    if (!c) throw ApiError.notFound("Complaint not found.");
    const teamChanged = handlerTeam !== undefined && handlerTeam !== c.handlerTeam;
    if (status === c.status && !teamChanged) throw ApiError.conflict(`The complaint is already ${LABELS[c.status].toLowerCase()}.`);
    if (status !== c.status && !TRANSITIONS[c.status].includes(status)) {
      throw ApiError.conflict(`A ${LABELS[c.status].toLowerCase()} complaint cannot be moved to ${LABELS[status].toLowerCase()}.`);
    }

    const data = { ...(status !== c.status && statusData(req, c, status)), ...(teamChanged && { handlerTeam }) };
    const done = await tx.complaint.updateMany({ where: { id, status: c.status }, data });
    if (done.count !== 1) throw ApiError.conflict("This complaint was changed by someone else. Reload and try again.");

    await audit(tx, req, {
      action: "complaint.status", entityType: "Complaint", entityId: id,
      before: { status: c.status, handlerTeam: c.handlerTeam }, after: { status, handlerTeam: teamChanged ? handlerTeam : c.handlerTeam },
    });
    if (status !== c.status) {
      await notify(tx, c.userId, { type: "COMPLAINT", title: "Complaint updated", body: `Your complaint ${c.ref} is now ${LABELS[status].toLowerCase()}.`, link: "#complaints" });
    }
    return tx.complaint.findUnique({ where: { id }, include: INCLUDE });
  });
  return toDto(complaint, true);
}

async function respond(req, id, { message }) {
  const complaint = await prisma.$transaction(async (tx) => {
    const c = await tx.complaint.findUnique({ where: { id } });
    if (!c) throw ApiError.notFound("Complaint not found.");
    const response = await tx.complaintResponse.create({ data: { complaintId: id, adminId: req.user.id, message } });
    if (c.status === "OPEN") {
      await tx.complaint.updateMany({ where: { id, status: "OPEN" }, data: statusData(req, c, "IN_REVIEW") });
    } else {
      await tx.complaint.update({ where: { id }, data: { updatedAt: new Date() } });
    }
    await audit(tx, req, {
      action: "complaint.respond", entityType: "Complaint", entityId: id,
      before: { status: c.status }, after: { status: c.status === "OPEN" ? "IN_REVIEW" : c.status, responseId: response.id },
    });
    await notify(tx, c.userId, { type: "COMPLAINT", title: "Reply to your complaint", body: `Support replied to ${c.ref}.`, link: "#complaints" });
    return tx.complaint.findUnique({ where: { id }, include: INCLUDE });
  });
  return toDto(complaint, true);
}

module.exports = { create, listOwn, adminList, get, changeStatus, respond, TRANSITIONS };
