/* Dashboard summaries. Every number is computed from the caller's own rows. */
"use strict";

const { balance } = require("../payments/payment.service");

const prisma = require("../../config/database");
const { startOfZonedDay, addDays } = require("../../utils/time");
const consultations = require("../consultations/consultation.service");
const appointments = require("../appointments/appointment.service");

async function client(user) {
  const now = new Date();
  const [activeRequests, upcomingAppointments, documents, unreadNotifications, next, recent] = await Promise.all([
    prisma.consultation.count({ where: { clientId: user.id, status: { in: ["PENDING", "ACCEPTED"] } } }),
    prisma.appointment.count({ where: { clientId: user.id, status: "SCHEDULED", startsAt: { gte: now } } }),
    prisma.document.count({
      where: { deletedAt: null, OR: [{ ownerId: user.id }, { consultation: { clientId: user.id } }, { case: { clientId: user.id } }] },
    }),
    prisma.notification.count({ where: { userId: user.id, readAt: null } }),
    prisma.appointment.findFirst({
      where: { clientId: user.id, status: "SCHEDULED", startsAt: { gte: now } },
      include: appointments.INCLUDE,
      orderBy: { startsAt: "asc" },
    }),
    prisma.consultation.findMany({
      where: { clientId: user.id },
      include: consultations.INCLUDE,
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      take: 5,
    }),
  ]);
  return {
    stats: { activeRequests, upcomingAppointments, documents, unreadNotifications },
    nextAppointment: next ? appointments.toDto(next) : null,
    recentConsultations: recent.map((c) => consultations.toDto(c, user)),
  };
}

async function lawyer(user) {
  const now = new Date();
  const dayStart = startOfZonedDay(now);
  const dayEnd = addDays(dayStart, 1);
  const [profile, grouped, updatedToday, pendingRequests, newRequestsToday, todayAppointments, unreadNotifications] = await Promise.all([
    prisma.lawyerProfile.findUnique({ where: { userId: user.id }, select: { verificationStatus: true, isPremium: true, ratingAvg: true, ratingCount: true } }),
    prisma.case.groupBy({ by: ["status"], where: { lawyerId: user.id }, _count: true, orderBy: { status: "asc" } }),
    prisma.case.count({ where: { lawyerId: user.id, status: { not: "CLOSED" }, updatedAt: { gte: dayStart } } }),
    prisma.consultation.count({ where: { lawyerId: user.id, status: "PENDING", requestedStart: { gt: now } } }),
    prisma.consultation.count({ where: { lawyerId: user.id, status: "PENDING", createdAt: { gte: dayStart } } }),
    prisma.appointment.count({ where: { lawyerId: user.id, status: "SCHEDULED", startsAt: { gte: dayStart, lt: dayEnd } } }),
    prisma.notification.count({ where: { userId: user.id, readAt: null } }),
  ]);
  const caseCounts = { OPEN: 0, IN_PROGRESS: 0, UNDER_REVIEW: 0, CLOSED: 0 };
  for (const g of grouped) caseCounts[g.status] = g._count;
  return {
    verificationStatus: profile.verificationStatus,
    isPremium: profile.isPremium,
    rating: { average: Number(profile.ratingAvg), count: profile.ratingCount },
    stats: {
      activeCases: caseCounts.OPEN + caseCounts.IN_PROGRESS + caseCounts.UNDER_REVIEW,
      updatedToday,
      pendingRequests,
      newRequestsToday,
      todayAppointments,
      unreadNotifications,
    },
    caseCounts,
    escrow: (await balance(user.id))[0],
  };
}

module.exports = { client, lawyer };
