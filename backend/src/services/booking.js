/* Shared booking rules for consultations and appointments.

   Double-booking protection: every write that creates or moves an appointment first takes a
   row lock on the lawyer's profile (SELECT ... FOR UPDATE) inside the transaction. Two requests
   for the same lawyer therefore run one after the other, and the overlap check is reliable. */
"use strict";

const ApiError = require("../utils/ApiError");
const { zonedParts, timeColumnToMinutes } = require("../utils/time");

async function lockLawyer(tx, lawyerId) {
  await tx.$queryRaw`SELECT userId FROM lawyer_profiles WHERE userId = ${lawyerId} FOR UPDATE`;
}

/** Throws 409 if the lawyer already has a SCHEDULED appointment overlapping [start, end). */
async function assertNoOverlap(tx, lawyerId, start, end, excludeAppointmentId) {
  const clash = await tx.appointment.findFirst({
    where: {
      lawyerId,
      status: "SCHEDULED",
      startsAt: { lt: end },
      endsAt: { gt: start },
      ...(excludeAppointmentId && { id: { not: excludeAppointmentId } }),
    },
    select: { id: true },
  });
  if (clash) throw ApiError.conflict("The lawyer already has an appointment at this time.");
}

/** True when [start, end) lies inside one of the lawyer's weekly availability windows (local time). */
function fitsAvailability(slots, start, end) {
  const s = zonedParts(start);
  const e = zonedParts(end);
  const endMinutes = e.dateKey === s.dateKey ? e.minutesOfDay : 24 * 60; // allow ending exactly at midnight
  if (e.dateKey !== s.dateKey && e.minutesOfDay !== 0) return false;
  return slots.some((slot) => {
    const slotEnd = timeColumnToMinutes(slot.endTime);
    return slot.weekday === s.weekday &&
      timeColumnToMinutes(slot.startTime) <= s.minutesOfDay &&
      (slotEnd >= 23 * 60 + 59 ? 24 * 60 : slotEnd) >= endMinutes; // 23:59:59 means "until midnight"
  });
}

function assertFuture(start, field = "startsAt") {
  if (start.getTime() <= Date.now()) {
    throw ApiError.validation([{ field: `body.${field}`, message: "The time must be in the future." }]);
  }
}

module.exports = { lockLawyer, assertNoOverlap, fitsAvailability, assertFuture };
