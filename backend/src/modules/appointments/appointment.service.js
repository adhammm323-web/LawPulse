/* Appointments between a client and a lawyer.
   - Lawyers create them for their own cases or accepted consultations (clients book through
     consultation requests instead).
   - SCHEDULED -> COMPLETED | NO_SHOW  lawyer, after the start
   - SCHEDULED -> CANCELLED            either participant, before the start (DELETE)
   - Rescheduling: lawyer, SCHEDULED and not yet started; overlap-checked under the booking lock. */
"use strict";

const prisma = require("../../config/database");
const ApiError = require("../../utils/ApiError");
const { buildMeta } = require("../../utils/pagination");
const { addMinutes, addDays, startOfZonedDay } = require("../../utils/time");
const env = require("../../config/environment");
const { notify } = require("../../services/notify");
const { lockLawyer, assertNoOverlap, assertFuture } = require("../../services/booking");

const INCLUDE = {
  client: { select: { userId: true, user: { select: { fullName: true } } } },
  lawyer: { select: { userId: true, user: { select: { fullName: true } } } },
  case: { select: { id: true, title: true } },
};

function toDto(a) {
  return {
    id: a.id,
    label: a.label,
    startsAt: a.startsAt,
    endsAt: a.endsAt,
    mode: a.mode,
    status: a.status,
    cancelReason: a.cancelReason,
    caseId: a.caseId,
    caseTitle: a.case?.title ?? null,
    consultationId: a.consultationId,
    client: { id: a.client.userId, fullName: a.client.user.fullName },
    lawyer: { id: a.lawyer.userId, fullName: a.lawyer.user.fullName },
  };
}

function scopeFor(user) {
  if (user.role === "CLIENT") return { clientId: user.id };
  if (user.role === "LAWYER") return { lawyerId: user.id };
  return {}; // admin
}

async function findVisible(tx, id, user) {
  const a = await tx.appointment.findFirst({ where: { id, ...scopeFor(user) }, include: INCLUDE });
  if (!a) throw ApiError.notFound("Appointment not found.");
  return a;
}

const otherParty = (a, user) => (user.id === a.lawyer.userId ? a.client.userId : a.lawyer.userId);

// ---------------------------------------------------------------------------

async function list(user, { from, to, status, page, limit }) {
  const where = {
    ...scopeFor(user),
    ...(status && { status }),
    startsAt: { gte: from ?? (status ? undefined : new Date()), ...(to && { lt: to }) },
  };
  const [rows, total] = await prisma.$transaction([
    prisma.appointment.findMany({ where, include: INCLUDE, orderBy: [{ startsAt: "asc" }, { id: "asc" }], skip: (page - 1) * limit, take: limit }),
    prisma.appointment.count({ where }),
  ]);
  return { items: rows.map(toDto), meta: buildMeta({ page, limit }, total) };
}

async function get(user, id) {
  return toDto(await findVisible(prisma, id, user));
}

async function create(lawyer, input) {
  return prisma.$transaction(async (tx) => {
    await lockLawyer(tx, lawyer.id);

    let clientId;
    let label = input.label;
    if (input.caseId) {
      const c = await tx.case.findFirst({ where: { id: input.caseId, lawyerId: lawyer.id }, select: { clientId: true, status: true, title: true } });
      if (!c) throw ApiError.notFound("Case not found.");
      if (c.status === "CLOSED") throw ApiError.conflict("This case is closed.");
      clientId = c.clientId;
      label = label || c.title;
    } else {
      const c = await tx.consultation.findFirst({ where: { id: input.consultationId, lawyerId: lawyer.id }, select: { clientId: true, status: true } });
      if (!c) throw ApiError.notFound("Consultation not found.");
      if (c.status !== "ACCEPTED") throw ApiError.conflict("Appointments can only be added to accepted consultations.");
      clientId = c.clientId;
      label = label || "Consultation follow-up";
    }

    const start = input.startsAt;
    const end = addMinutes(start, input.durationMinutes);
    assertFuture(start);
    await assertNoOverlap(tx, lawyer.id, start, end);

    const a = await tx.appointment.create({
      data: { clientId, lawyerId: lawyer.id, caseId: input.caseId, consultationId: input.consultationId, label, startsAt: start, endsAt: end, mode: input.mode },
      include: INCLUDE,
    });
    await notify(tx, clientId, { type: "APPOINTMENT", title: "New appointment", body: `${a.lawyer.user.fullName} scheduled "${label}".`, link: "#dashboard" });
    return toDto(a);
  });
}

async function update(lawyer, id, input) {
  return prisma.$transaction(async (tx) => {
    await lockLawyer(tx, lawyer.id);
    const a = await findVisible(tx, id, lawyer);
    if (a.status !== "SCHEDULED") throw ApiError.conflict(`This appointment is already ${a.status.toLowerCase().replace("_", "-")}.`);
    const now = new Date();

    if (input.status) {
      if (a.startsAt > now) throw ApiError.conflict("You can mark an appointment only after it has started.");
      await tx.appointment.update({ where: { id }, data: { status: input.status } });
      return toDto(await findVisible(tx, id, lawyer));
    }

    const rescheduling = input.startsAt || input.durationMinutes;
    if (rescheduling && a.startsAt <= now) throw ApiError.conflict("An appointment that has started cannot be moved.");
    const start = input.startsAt ?? a.startsAt;
    const end = addMinutes(start, input.durationMinutes ?? Math.round((a.endsAt - a.startsAt) / 60000));
    if (rescheduling) {
      assertFuture(start);
      await assertNoOverlap(tx, lawyer.id, start, end, id);
    }
    await tx.appointment.update({
      where: { id },
      data: { startsAt: start, endsAt: end, ...(input.mode && { mode: input.mode }), ...(input.label && { label: input.label }) },
    });
    if (rescheduling) {
      await notify(tx, a.client.userId, { type: "APPOINTMENT", title: "Appointment moved", body: `"${a.label}" was rescheduled by ${a.lawyer.user.fullName}.`, link: "#dashboard" });
    }
    return toDto(await findVisible(tx, id, lawyer));
  });
}

async function cancel(user, id, reason) {
  return prisma.$transaction(async (tx) => {
    const a = await findVisible(tx, id, user);
    if (user.role === "ADMIN") throw ApiError.forbidden();
    if (a.status !== "SCHEDULED") throw ApiError.conflict(`This appointment is already ${a.status.toLowerCase().replace("_", "-")}.`);
    if (a.startsAt <= new Date()) throw ApiError.conflict("An appointment that has started cannot be cancelled.");

    const done = await tx.appointment.updateMany({
      where: { id, status: "SCHEDULED" },
      data: { status: "CANCELLED", cancelReason: reason || `Cancelled by the ${user.role.toLowerCase()}.` },
    });
    if (done.count !== 1) throw ApiError.conflict("This appointment was changed by someone else.");
    await notify(tx, otherParty(a, user), {
      type: "APPOINTMENT",
      title: "Appointment cancelled",
      body: `"${a.label}" on ${a.startsAt.toISOString().slice(0, 10)} was cancelled${reason ? `: ${reason}` : "."}`,
      link: user.role === "CLIENT" ? "#lawyer-schedule" : "#dashboard",
    });
  });
}

/** Lawyer schedule: today's appointments (local day) and the next `days` days. */
async function schedule(lawyer, { days }) {
  const now = new Date();
  const dayStart = startOfZonedDay(now);
  const fetch = (from, to) =>
    prisma.appointment.findMany({
      where: { lawyerId: lawyer.id, status: "SCHEDULED", startsAt: { gte: from, lt: to } },
      include: INCLUDE,
      orderBy: { startsAt: "asc" },
      take: 200,
    });
  const [today, upcoming] = await Promise.all([fetch(dayStart, addDays(dayStart, 1)), fetch(now, addDays(now, days))]);
  return { timezone: env.APP_TIMEZONE, today: today.map(toDto), upcoming: upcoming.map(toDto) };
}

module.exports = { list, get, create, update, cancel, schedule, toDto, INCLUDE };
