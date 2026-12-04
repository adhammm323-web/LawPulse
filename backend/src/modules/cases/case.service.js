/* Cases. A case always belongs to one client and one assigned lawyer.
   State machine (lawyer only):
     OPEN         -> IN_PROGRESS | CLOSED
     IN_PROGRESS  -> UNDER_REVIEW | CLOSED
     UNDER_REVIEW -> IN_PROGRESS | CLOSED
     CLOSED       -> (final)
   Closing a case cancels its future appointments.
   Visibility: client (own), assigned lawyer, admin. Clients only see updates marked visibleToClient. */
"use strict";

const prisma = require("../../config/database");
const ApiError = require("../../utils/ApiError");
const { buildMeta } = require("../../utils/pagination");
const { addMinutes, zonedDateOnly, dateOnlyString } = require("../../utils/time");
const { notify } = require("../../services/notify");
const { lockLawyer, assertNoOverlap, assertFuture } = require("../../services/booking");

const TRANSITIONS = {
  OPEN: ["IN_PROGRESS", "CLOSED"],
  IN_PROGRESS: ["UNDER_REVIEW", "CLOSED"],
  UNDER_REVIEW: ["IN_PROGRESS", "CLOSED"],
  CLOSED: [],
};
const STATUS_LABELS = { OPEN: "open", IN_PROGRESS: "in progress", UNDER_REVIEW: "under review", CLOSED: "closed" };

const BASE_INCLUDE = {
  client: { select: { userId: true, user: { select: { fullName: true } } } },
  lawyer: { select: { userId: true, user: { select: { fullName: true } } } },
};

function toDto(c) {
  return {
    id: c.id,
    title: c.title,
    status: c.status,
    nextAction: c.nextAction,
    dueDate: dateOnlyString(c.dueDate),
    closedAt: c.closedAt,
    createdAt: c.createdAt,
    updatedAt: c.updatedAt,
    consultationId: c.consultationId,
    client: { id: c.client.userId, fullName: c.client.user.fullName },
    lawyer: { id: c.lawyer.userId, fullName: c.lawyer.user.fullName },
  };
}

const appointmentDto = (a) => ({ id: a.id, label: a.label, startsAt: a.startsAt, endsAt: a.endsAt, mode: a.mode, status: a.status });

/** Loads a case the user may see, or 404. */
async function findVisible(tx, id, user) {
  const where = { id };
  if (user.role === "CLIENT") where.clientId = user.id;
  if (user.role === "LAWYER") where.lawyerId = user.id;
  const c = await tx.case.findFirst({ where, include: BASE_INCLUDE });
  if (!c) throw ApiError.notFound("Case not found.");
  return c;
}

async function detail(user, id) {
  const c = await findVisible(prisma, id, user);
  const [updates, appointments] = await Promise.all([
    prisma.caseUpdate.findMany({
      where: { caseId: id, ...(user.role === "CLIENT" && { visibleToClient: true }) },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      take: 100,
      include: { author: { select: { id: true, fullName: true } } },
    }),
    prisma.appointment.findMany({ where: { caseId: id }, orderBy: { startsAt: "asc" } }),
  ]);
  return {
    ...toDto(c),
    updates: updates.map((u) => ({
      id: u.id,
      note: u.note,
      createdAt: u.createdAt,
      author: u.author,
      ...(user.role !== "CLIENT" && { visibleToClient: u.visibleToClient }),
    })),
    appointments: appointments.map(appointmentDto),
  };
}

/** Cases of one lawyer (owner = "lawyerId") or one client (owner = "clientId"), newest activity first. */
async function listFor(owner, user, { status, page, limit }) {
  const where = { [owner]: user.id, ...(status && { status }) };
  const [rows, total, grouped] = await prisma.$transaction([
    prisma.case.findMany({ where, include: BASE_INCLUDE, orderBy: [{ updatedAt: "desc" }, { id: "desc" }], skip: (page - 1) * limit, take: limit }),
    prisma.case.count({ where }),
    prisma.case.groupBy({ by: ["status"], where: { [owner]: user.id }, _count: true, orderBy: { status: "asc" } }),
  ]);
  const counts = { OPEN: 0, IN_PROGRESS: 0, UNDER_REVIEW: 0, CLOSED: 0 };
  for (const g of grouped) counts[g.status] = g._count;
  return { items: rows.map(toDto), meta: { ...buildMeta({ page, limit }, total), counts } };
}

async function changeStatus(lawyer, id, { status }) {
  return prisma.$transaction(async (tx) => {
    const c = await findVisible(tx, id, lawyer);
    if (c.status === status) throw ApiError.conflict(`The case is already ${STATUS_LABELS[status]}.`);
    if (!TRANSITIONS[c.status].includes(status)) {
      throw ApiError.conflict(`A case that is ${STATUS_LABELS[c.status]} cannot be moved to ${STATUS_LABELS[status]}.`);
    }
    const closing = status === "CLOSED";
    const moved = await tx.case.updateMany({
      where: { id, status: c.status },
      data: { status, ...(closing && { closedAt: new Date(), nextAction: "Closed", dueDate: null }) },
    });
    if (moved.count !== 1) throw ApiError.conflict("This case was changed by someone else. Reload and try again.");

    if (closing) {
      await tx.appointment.updateMany({
        where: { caseId: id, status: "SCHEDULED", startsAt: { gt: new Date() } },
        data: { status: "CANCELLED", cancelReason: "Case closed." },
      });
    }
    await notify(tx, c.client.userId, {
      type: "CASE",
      title: "Case status updated",
      body: `Your case "${c.title}" is now ${STATUS_LABELS[status]}.`,
      link: "#dashboard",
    });
    return toDto(await findVisible(tx, id, lawyer));
  });
}

/** Adds a note to the case and optionally books the next appointment. */
async function addUpdate(lawyer, id, { note, visibleToClient, nextAction, nextAppointment }) {
  return prisma.$transaction(async (tx) => {
    await lockLawyer(tx, lawyer.id);
    const c = await findVisible(tx, id, lawyer);
    if (c.status === "CLOSED") throw ApiError.conflict("This case is closed.");

    const update = await tx.caseUpdate.create({ data: { caseId: id, authorId: lawyer.id, note, visibleToClient } });

    let appointment = null;
    if (nextAppointment) {
      const start = nextAppointment.startsAt;
      const end = addMinutes(start, nextAppointment.durationMinutes);
      assertFuture(start, "nextAppointment.startsAt");
      await assertNoOverlap(tx, lawyer.id, start, end);
      appointment = await tx.appointment.create({
        data: {
          clientId: c.client.userId, lawyerId: lawyer.id, caseId: id,
          label: nextAppointment.label || c.title, startsAt: start, endsAt: end, mode: nextAppointment.mode,
        },
      });
    }

    await tx.case.update({
      where: { id },
      data: {
        ...(c.status === "OPEN" && { status: "IN_PROGRESS" }),
        ...(nextAction && { nextAction }),
        ...(appointment && { dueDate: zonedDateOnly(appointment.startsAt) }),
        updatedAt: new Date(),
      },
    });

    if (visibleToClient || appointment) {
      await notify(tx, c.client.userId, {
        type: appointment ? "APPOINTMENT" : "CASE",
        title: appointment ? "New appointment" : "Case update",
        body: appointment
          ? `${c.lawyer.user.fullName} scheduled "${appointment.label}".`
          : `${c.lawyer.user.fullName} added an update to "${c.title}".`,
        link: "#dashboard",
      });
    }

    return {
      update: { id: update.id, note: update.note, visibleToClient: update.visibleToClient, createdAt: update.createdAt },
      appointment: appointment && appointmentDto(appointment),
      case: toDto(await findVisible(tx, id, lawyer)),
    };
  });
}

const listForLawyer = (lawyer, query) => listFor("lawyerId", lawyer, query);
const listForClient = (client, query) => listFor("clientId", client, query);

module.exports = { listForLawyer, listForClient, detail, changeStatus, addUpdate, toDto, TRANSITIONS };
