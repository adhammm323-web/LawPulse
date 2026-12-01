/* Weekly availability windows of a lawyer, in APP_TIMEZONE local time.
   PUT replaces the whole week in one transaction. */
"use strict";

const { z } = require("zod");
const prisma = require("../../config/database");
const env = require("../../config/environment");
const { hhmmToMinutes, minutesToHhmm, timeColumnToMinutes, minutesToTimeColumn } = require("../../utils/time");

const DAY_NAMES = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const hhmm = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Use 24-hour HH:MM.");

const putBody = z
  .object({
    slots: z
      .array(z.object({ weekday: z.coerce.number().int().min(0).max(6), startTime: hhmm, endTime: hhmm.or(z.literal("24:00")) }))
      .max(28, "At most 28 time windows."),
  })
  .superRefine(({ slots }, ctx) => {
    slots.forEach((s, i) => {
      if (hhmmToMinutes(s.endTime) - hhmmToMinutes(s.startTime) < env.CONSULTATION_MINUTES) {
        ctx.addIssue({ code: "custom", path: ["slots", i, "endTime"], message: `Each window must be at least ${env.CONSULTATION_MINUTES} minutes long.` });
      }
    });
    // No overlapping windows on the same day.
    const sorted = slots.map((s, i) => ({ ...s, i })).sort((a, b) => a.weekday - b.weekday || hhmmToMinutes(a.startTime) - hhmmToMinutes(b.startTime));
    for (let k = 1; k < sorted.length; k++) {
      const prev = sorted[k - 1];
      const cur = sorted[k];
      if (prev.weekday === cur.weekday && hhmmToMinutes(cur.startTime) < hhmmToMinutes(prev.endTime)) {
        ctx.addIssue({ code: "custom", path: ["slots", cur.i], message: `Overlaps another window on ${DAY_NAMES[cur.weekday]}.` });
      }
    }
  });

function toDto(rows) {
  return {
    timezone: env.APP_TIMEZONE,
    consultationMinutes: env.CONSULTATION_MINUTES,
    slots: rows
      .map((r) => ({
        weekday: r.weekday,
        day: DAY_NAMES[r.weekday],
        startTime: minutesToHhmm(timeColumnToMinutes(r.startTime)),
        // 23:59:59 is how a window ending at midnight is stored
        endTime: timeColumnToMinutes(r.endTime) >= 23 * 60 + 59 ? "24:00" : minutesToHhmm(timeColumnToMinutes(r.endTime)),
      }))
      .sort((a, b) => a.weekday - b.weekday || a.startTime.localeCompare(b.startTime)),
  };
}

async function get(lawyerId) {
  return toDto(await prisma.lawyerAvailability.findMany({ where: { lawyerId } }));
}

const toColumn = (s) => (s === "24:00" ? new Date(Date.UTC(1970, 0, 1, 23, 59, 59)) : minutesToTimeColumn(hhmmToMinutes(s)));

async function replace(lawyerId, { slots }) {
  return prisma.$transaction(async (tx) => {
    await tx.lawyerAvailability.deleteMany({ where: { lawyerId } });
    if (slots.length) {
      await tx.lawyerAvailability.createMany({
        data: slots.map((s) => ({ lawyerId, weekday: s.weekday, startTime: toColumn(s.startTime), endTime: toColumn(s.endTime) })),
      });
    }
    return toDto(await tx.lawyerAvailability.findMany({ where: { lawyerId } }));
  });
}

module.exports = { get, replace, putBody, DAY_NAMES };
