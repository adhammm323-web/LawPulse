/* Consultations.
   State machine:
     PENDING  -> ACCEPTED   assigned lawyer, before the requested time; opens a Case + Appointment
     PENDING  -> REJECTED   assigned lawyer
     PENDING  -> CANCELLED  client, any time before the start
     ACCEPTED -> CANCELLED  client, before the start; cancels the appointment, closes the case
     ACCEPTED -> COMPLETED  assigned lawyer, after the start; makes the consultation reviewable
   Clients only ever see their own consultations; lawyers only those addressed to them. */
"use strict";

const prisma = require("../../config/database");
const env = require("../../config/environment");
const ApiError = require("../../utils/ApiError");
const { buildMeta } = require("../../utils/pagination");
const { addMinutes, zonedDateOnly } = require("../../utils/time");
const { notify, notifyAdmins } = require("../../services/notify");
const { lockLawyer, assertNoOverlap, fitsAvailability } = require("../../services/booking");
const { PUBLIC_WHERE } = require("../lawyers/lawyer.public.service");
const { audit } = require("../../services/audit");

const ISSUE_LABELS = { CRIMINAL: "Criminal", FAMILY: "Family", BUSINESS: "Business", CONTRACT_REVIEW: "Contract review" };
const MAX_DAYS_AHEAD = 90;

const INCLUDE = {
  client: { select: { userId: true, city: true, user: { select: { fullName: true, email: true, phone: true } } } },
  lawyer: { select: { userId: true, title: true, user: { select: { fullName: true } } } },
  case: { select: { id: true, status: true } },
  review: { select: { id: true, rating: true } },
  documents: { where: { deletedAt: null }, select: { id: true, originalName: true, mimeType: true, sizeBytes: true, ownerId: true, createdAt: true }, orderBy: { id: "asc" } },
  payments: { where: { status: { in: ["PENDING", "SUCCEEDED", "REFUNDED"] } }, select: { id: true, ref: true, status: true, amount: true, currency: true }, orderBy: { id: "desc" }, take: 1 },
};

/** viewer: the user asking. A lawyer gets the client's contact details only once they accepted the request. */
function toDto(c, viewer) {
  const showContact = !viewer || viewer.role !== "LAWYER" || ["ACCEPTED", "COMPLETED"].includes(c.status);
  return {
    id: c.id,
    status: c.status,
    issueType: c.issueType,
    issueLabel: ISSUE_LABELS[c.issueType],
    subject: c.subject,
    mode: c.mode,
    requestedStart: c.requestedStart,
    requestedEnd: addMinutes(c.requestedStart, env.CONSULTATION_MINUTES),
    description: c.description,
    responseNote: c.responseNote,
    respondedAt: c.respondedAt,
    cancelReason: c.cancelReason,
    cancelledAt: c.cancelledAt,
    completedAt: c.completedAt,
    createdAt: c.createdAt,
    // A pending request whose time has passed can no longer be accepted.
    isExpired: c.status === "PENDING" && c.requestedStart <= new Date(),
    client: {
      id: c.client.userId,
      fullName: c.client.user.fullName,
      city: c.client.city,
      email: showContact ? c.client.user.email : null,
      phone: showContact ? c.client.user.phone : null,
    },
    documents: (c.documents || []).map((d) => ({ id: d.id, originalName: d.originalName, mimeType: d.mimeType, sizeBytes: d.sizeBytes, uploadedByClient: d.ownerId === c.client.userId, createdAt: d.createdAt })),
    lawyer: { id: c.lawyer.userId, fullName: c.lawyer.user.fullName, title: c.lawyer.title },
    caseId: c.case?.id ?? null,
    review: c.review ? { id: c.review.id, rating: c.review.rating } : null,
    canReview: c.status === "COMPLETED" && !c.review,
    payment: c.payments?.[0] ? { id: c.payments[0].id, ref: c.payments[0].ref, status: c.payments[0].status, amount: c.payments[0].amount.toFixed(2), currency: c.payments[0].currency } : null,
    canPay: c.status === "ACCEPTED" && !["SUCCEEDED", "REFUNDED"].includes(c.payments?.[0]?.status),
  };
}

async function list(viewer, where, { page, limit, status }) {
  const filter = { ...where, ...(status && { status }) };
  const [rows, total] = await prisma.$transaction([
    prisma.consultation.findMany({ where: filter, include: INCLUDE, orderBy: [{ createdAt: "desc" }, { id: "desc" }], skip: (page - 1) * limit, take: limit }),
    prisma.consultation.count({ where: filter }),
  ]);
  return { items: rows.map((c) => toDto(c, viewer)), meta: buildMeta({ page, limit }, total) };
}

/** Loads a consultation the user is party to, or 404. */
async function findOwn(tx, id, user) {
  const where = user.role === "CLIENT" ? { id, clientId: user.id } : { id, lawyerId: user.id };
  const c = await tx.consultation.findFirst({ where, include: INCLUDE });
  if (!c) throw ApiError.notFound("Consultation not found.");
  return c;
}

/** Moves status only if it is still `from` (guards against two people acting at once). */
async function transition(tx, id, from, data) {
  const done = await tx.consultation.updateMany({ where: { id, status: { in: [].concat(from) } }, data });
  if (done.count !== 1) throw ApiError.conflict("This consultation was changed by someone else. Reload and try again.");
}

/** Every status change is written to the audit log in the same transaction. */
function record(tx, req, id, action, from, to, extra) {
  return audit(tx, req, { action: `consultation.${action}`, entityType: "Consultation", entityId: id, before: from ? { status: from } : null, after: { status: to, ...extra } });
}

// ---------------------------------------------------------------------------
// Client

async function create(client, input, req = {}) {
  const start = input.requestedStart;
  const end = addMinutes(start, env.CONSULTATION_MINUTES);
  if (start.getTime() < Date.now() + 60 * 60000) {
    throw ApiError.validation([{ field: "body.requestedStart", message: "Choose a time at least one hour from now." }]);
  }
  if (start.getTime() > Date.now() + MAX_DAYS_AHEAD * 86400000) {
    throw ApiError.validation([{ field: "body.requestedStart", message: `You can book at most ${MAX_DAYS_AHEAD} days ahead.` }]);
  }

  return prisma.$transaction(async (tx) => {
    const lawyer = await tx.lawyerProfile.findFirst({
      where: { AND: [PUBLIC_WHERE, { userId: input.lawyerId }] },
      select: { userId: true, consultationMode: true, availability: true, user: { select: { fullName: true } } },
    });
    if (!lawyer) throw ApiError.notFound("Lawyer not found.");
    if (lawyer.consultationMode !== "BOTH" && lawyer.consultationMode !== input.mode) {
      throw ApiError.validation([{ field: "body.mode", message: `This lawyer only offers ${lawyer.consultationMode.toLowerCase().replace("_", "-")} consultations.` }]);
    }
    if (!lawyer.availability.length) throw ApiError.conflict("This lawyer is not accepting bookings yet.");
    if (!fitsAvailability(lawyer.availability, start, end)) {
      throw ApiError.validation([{ field: "body.requestedStart", message: "The lawyer is not available at this time. Check their weekly availability." }]);
    }

    await lockLawyer(tx, lawyer.userId);
    const duplicate = await tx.consultation.findFirst({
      where: { clientId: client.id, lawyerId: lawyer.userId, status: "PENDING" },
      select: { id: true },
    });
    if (duplicate) throw ApiError.conflict("You already have a pending request with this lawyer.");
    await assertNoOverlap(tx, lawyer.userId, start, end);

    const created = await tx.consultation.create({
      data: {
        clientId: client.id,
        lawyerId: lawyer.userId,
        issueType: input.issueType,
        subject: input.subject,
        mode: input.mode,
        requestedStart: start,
        description: input.description,
      },
      include: INCLUDE,
    });
    await record(tx, req, created.id, "create", null, "PENDING", { lawyerId: lawyer.userId });
    await notify(tx, lawyer.userId, {
      type: "CONSULTATION",
      title: "New consultation request",
      body: `${client.fullName} requested a ${ISSUE_LABELS[input.issueType].toLowerCase()} consultation: ${input.subject}`,
      link: "#lawyer-dashboard",
    });
    return toDto(created, client);
  });
}

/** Cancels a consultation.
    Client: PENDING or ACCEPTED, before the start, reason optional.
    Lawyer: ACCEPTED only (a pending request is declined instead), before the start, reason required. */
async function cancel(user, id, { reason }, req = {}) {
  const byLawyer = user.role === "LAWYER";
  const who = byLawyer ? "lawyer" : "client";
  return prisma.$transaction(async (tx) => {
    if (byLawyer) await lockLawyer(tx, user.id);
    const c = await findOwn(tx, id, user);
    const allowed = byLawyer ? ["ACCEPTED"] : ["PENDING", "ACCEPTED"];
    if (byLawyer && c.status === "PENDING") throw ApiError.conflict("Decline a pending request instead of cancelling it.");
    if (!allowed.includes(c.status)) throw ApiError.conflict(`A ${c.status.toLowerCase()} consultation cannot be cancelled.`);
    if (c.requestedStart <= new Date()) throw ApiError.conflict("The consultation has already started and can no longer be cancelled.");

    const now = new Date();
    await transition(tx, id, allowed, { status: "CANCELLED", cancelledAt: now, cancelReason: reason || null });
    await record(tx, req, id, "cancel", c.status, "CANCELLED", { by: who, reason: reason || null });
    await tx.appointment.updateMany({
      where: { consultationId: id, status: "SCHEDULED" },
      data: { status: "CANCELLED", cancelReason: `Consultation cancelled by the ${who}.` },
    });
    if (c.case && c.case.status !== "CLOSED") {
      await tx.case.update({ where: { id: c.case.id }, data: { status: "CLOSED", closedAt: now, nextAction: `Cancelled by ${who}`, dueDate: null } });
    }
    const [otherId, actorName, link] = byLawyer
      ? [c.client.userId, c.lawyer.user.fullName, "#dashboard"]
      : [c.lawyer.userId, c.client.user.fullName, "#lawyer-dashboard"];
    await notify(tx, otherId, {
      type: "CONSULTATION",
      title: "Consultation cancelled",
      body: `${actorName} cancelled the consultation${reason ? `: ${reason}` : "."}`,
      link,
    });
    // Refunds are decided by an admin (no automatic refund rule yet).
    const paid = c.payments?.[0];
    if (paid?.status === "SUCCEEDED") {
      await notifyAdmins(tx, { type: "PAYMENT", title: "Refund may be due", body: `${paid.ref}: the ${who} cancelled a paid consultation.`, link: "#admin-payments" });
    }
    return toDto(await findOwn(tx, id, user), user);
  });
}

// ---------------------------------------------------------------------------
// Lawyer

async function respond(lawyer, id, { decision, note }, req = {}) {
  return prisma.$transaction(async (tx) => {
    await lockLawyer(tx, lawyer.id);
    const c = await findOwn(tx, id, lawyer);
    if (c.status !== "PENDING") throw ApiError.conflict("This request was already handled.");
    const now = new Date();

    if (decision === "REJECT") {
      await transition(tx, id, "PENDING", { status: "REJECTED", respondedAt: now, responseNote: note || null });
      await record(tx, req, id, "reject", "PENDING", "REJECTED");
      await notify(tx, c.client.userId, {
        type: "CONSULTATION",
        title: "Consultation declined",
        body: `${c.lawyer.user.fullName} could not take your request${note ? `: ${note}` : "."}`,
        link: "#dashboard",
      });
      return toDto(await findOwn(tx, id, lawyer), lawyer);
    }

    if (c.requestedStart <= now) throw ApiError.conflict("The requested time has passed. Ask the client to send a new request.");
    const end = addMinutes(c.requestedStart, env.CONSULTATION_MINUTES);
    await assertNoOverlap(tx, lawyer.id, c.requestedStart, end);

    await transition(tx, id, "PENDING", { status: "ACCEPTED", respondedAt: now, responseNote: note || null });
    await record(tx, req, id, "accept", "PENDING", "ACCEPTED");
    const title = c.subject || `${ISSUE_LABELS[c.issueType]} consultation`;
    const legalCase = await tx.case.create({
      data: {
        consultationId: id,
        clientId: c.client.userId,
        lawyerId: lawyer.id,
        title,
        status: "IN_PROGRESS",
        nextAction: "Consultation",
        dueDate: zonedDateOnly(c.requestedStart),
      },
    });
    await tx.appointment.create({
      data: {
        clientId: c.client.userId,
        lawyerId: lawyer.id,
        caseId: legalCase.id,
        consultationId: id,
        label: title,
        startsAt: c.requestedStart,
        endsAt: end,
        mode: c.mode,
      },
    });
    await notify(tx, c.client.userId, {
      type: "CONSULTATION",
      title: "Consultation accepted",
      body: `${c.lawyer.user.fullName} accepted your request.`,
      link: "#dashboard",
    });
    return toDto(await findOwn(tx, id, lawyer), lawyer);
  });
}

async function complete(lawyer, id, req = {}) {
  return prisma.$transaction(async (tx) => {
    const c = await findOwn(tx, id, lawyer);
    if (c.status !== "ACCEPTED") throw ApiError.conflict("Only accepted consultations can be completed.");
    if (c.requestedStart > new Date()) throw ApiError.conflict("A consultation can be completed only after it has started.");

    await transition(tx, id, "ACCEPTED", { status: "COMPLETED", completedAt: new Date() });
    await record(tx, req, id, "complete", "ACCEPTED", "COMPLETED");
    await tx.appointment.updateMany({ where: { consultationId: id, status: "SCHEDULED" }, data: { status: "COMPLETED" } });
    await notify(tx, c.client.userId, {
      type: "REVIEW",
      title: "How was your consultation?",
      body: `Your consultation with ${c.lawyer.user.fullName} is complete. You can now leave a review.`,
      link: "#reviews",
    });
    return toDto(await findOwn(tx, id, lawyer), lawyer);
  });
}

// ---------------------------------------------------------------------------

module.exports = {
  listForClient: (user, query) => list(user, { clientId: user.id }, query),
  listForLawyer: (user, query) => list(user, { lawyerId: user.id }, query),
  get: async (user, id) => toDto(await findOwn(prisma, id, user), user),
  create,
  cancel,
  respond,
  complete,
  toDto,
  INCLUDE,
  ISSUE_LABELS,
};
