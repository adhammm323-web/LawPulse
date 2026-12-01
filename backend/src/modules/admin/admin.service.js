/* Admin: dashboard numbers and user management.
   Rules
   - An admin cannot suspend or delete their own account, and the last active admin cannot be removed.
   - Suspending ends every session at once (refresh tokens revoked; access tokens are refused on the
     next request because authenticate re-reads the user).
   - Delete = soft delete + anonymise: the row stays (payments, reviews, audit log keep their links)
     but name, email, phone, password and profile details are replaced. Refused while the user still
     has open consultations, open cases or money held in escrow.
   - Every change is audit-logged without copying personal data into the log. */
"use strict";

const crypto = require("crypto");
const prisma = require("../../config/database");
const ApiError = require("../../utils/ApiError");
const { buildMeta } = require("../../utils/pagination");
const { audit } = require("../../services/audit");
const { notify } = require("../../services/notify");
const { USER_INCLUDE, toUserDto } = require("../users/user.presenter");
const payments = require("../payments/payment.service");

const money = (d) => payments.money(d || 0);

// ---------------------------------------------------------------------------
// Dashboard

async function dashboard() {
  const now = new Date();
  const d7 = new Date(now - 7 * 86400000);
  const d30 = new Date(now - 30 * 86400000);
  const held = { status: "SUCCEEDED", escrowTransactions: { some: { type: "HOLD" }, none: { type: { in: ["RELEASE", "REFUND"] } } } };
  const { startOfZonedDay, addDays, zonedDateOnly, dateOnlyString } = require("../../utils/time"); // eslint-disable-line global-require
  const dayKey = (d) => dateOnlyString(zonedDateOnly(d));
  const today = startOfZonedDay(now);
  const weekStart = addDays(today, -6);
  const [signupRows, lawyersApproved, clientsActive, unassigned] = await Promise.all([
    prisma.user.findMany({ where: { createdAt: { gte: weekStart }, role: { not: "ADMIN" } }, select: { createdAt: true } }),
    prisma.lawyerProfile.count({ where: { verificationStatus: "APPROVED", user: { status: "ACTIVE" } } }),
    prisma.user.count({ where: { role: "CLIENT", status: "ACTIVE" } }),
    prisma.complaint.count({ where: { status: { in: ["OPEN", "IN_REVIEW"] }, handlerTeam: null } }),
  ]);
  const signupsByDay = Array.from({ length: 7 }, (_, i) => {
    // Noon of each local day, so a summer-time change never shifts the date.
    const key = dayKey(new Date(weekStart.getTime() + i * 86400000 + 12 * 3600000));
    return { date: key, label: new Intl.DateTimeFormat("en-US", { weekday: "short", timeZone: "UTC" }).format(new Date(key + "T12:00:00Z")), count: signupRows.filter((r) => dayKey(r.createdAt) === key).length };
  });
  const [byRole, suspended, newUsers, pendingVerifications, consultations, openCases, complaints, contactNew, paid30, heldAgg, reviews30, recent, reportedReviews] = await Promise.all([
    prisma.user.groupBy({ by: ["role"], where: { status: { not: "DELETED" } }, _count: { _all: true } }),
    prisma.user.count({ where: { status: "SUSPENDED" } }),
    prisma.user.count({ where: { createdAt: { gte: d7 }, status: { not: "DELETED" } } }),
    prisma.lawyerProfile.count({ where: { verificationStatus: "PENDING" } }),
    prisma.consultation.groupBy({ by: ["status"], _count: { _all: true } }),
    prisma.case.count({ where: { status: { not: "CLOSED" } } }),
    prisma.complaint.groupBy({ by: ["status"], _count: { _all: true } }),
    prisma.contactMessage.count({ where: { status: "NEW" } }),
    prisma.payment.aggregate({ where: { status: { in: ["SUCCEEDED", "REFUNDED"] }, succeededAt: { gte: d30 } }, _sum: { amount: true }, _count: { _all: true } }),
    prisma.payment.aggregate({ where: held, _sum: { amount: true }, _count: { _all: true } }),
    prisma.review.count({ where: { createdAt: { gte: d30 } } }),
    prisma.auditLog.findMany({ orderBy: [{ createdAt: "desc" }, { id: "desc" }], take: 8, include: { actor: { select: { id: true, fullName: true } } } }),
    prisma.review.count({ where: { reportedAt: { not: null } } }),
  ]);
  const count = (groups, key) => Object.fromEntries(groups.map((g) => [g[key], g._count._all]));
  const roles = count(byRole, "role");
  const cStatus = count(consultations, "status");
  const compl = count(complaints, "status");
  return {
    users: { clients: roles.CLIENT || 0, lawyers: roles.LAWYER || 0, admins: roles.ADMIN || 0, suspended, newLast7Days: newUsers, lawyersApproved, clientsActive },
    signupsByDay,
    pendingVerifications,
    consultations: { PENDING: 0, ACCEPTED: 0, REJECTED: 0, CANCELLED: 0, COMPLETED: 0, ...cStatus },
    openCases,
    complaints: { open: (compl.OPEN || 0) + (compl.IN_REVIEW || 0), OPEN: compl.OPEN || 0, IN_REVIEW: compl.IN_REVIEW || 0, unassigned },
    contactMessagesNew: contactNew,
    payments: {
      last30Days: { count: paid30._count._all, amount: money(paid30._sum.amount), currency: "EGP" },
      heldInEscrow: { count: heldAgg._count._all, amount: money(heldAgg._sum.amount), currency: "EGP" },
    },
    reviewsLast30Days: reviews30,
    reviewsReported: reportedReviews,
    recentActivity: recent.map((a) => ({ id: a.id, action: a.action, entityType: a.entityType, entityId: a.entityId, actor: a.actor, createdAt: a.createdAt })),
  };
}

// ---------------------------------------------------------------------------
// Users

function listDto(u) {
  return {
    id: u.id, fullName: u.fullName, email: u.email, phone: u.phone, role: u.role, status: u.status,
    suspendReason: u.suspendReason, lastLoginAt: u.lastLoginAt, createdAt: u.createdAt, deletedAt: u.deletedAt,
    ...(u.role === "CLIENT" && { city: u.clientProfile?.city ?? null, consultationCount: u.clientProfile?._count?.consultations ?? 0 }),
    ...(u.role === "LAWYER" && u.lawyerProfile && {
      lawyer: {
        title: u.lawyerProfile.title, verificationStatus: u.lawyerProfile.verificationStatus,
        ratingAvg: Number(u.lawyerProfile.ratingAvg), ratingCount: u.lawyerProfile.ratingCount,
        consultationFee: u.lawyerProfile.consultationFee === null ? null : Number(u.lawyerProfile.consultationFee), isPremium: u.lawyerProfile.isPremium,
      },
    }),
  };
}

async function listUsers({ page, limit, sort, role, status, q, verificationStatus }) {
  const where = {
    ...(role && { role }),
    // Deleted accounts are only listed when asked for.
    status: status || { not: "DELETED" },
    ...(q && { OR: [{ fullName: { contains: q } }, { email: { contains: q } }, { phone: { contains: q } }] }),
    ...(verificationStatus && { lawyerProfile: { verificationStatus } }),
  };
  const [field, dir] = sort.split(":");
  const [rows, total] = await Promise.all([
    prisma.user.findMany({ where, include: { clientProfile: { include: { _count: { select: { consultations: true } } } }, lawyerProfile: true }, orderBy: [{ [field]: dir }, { id: "desc" }], skip: (page - 1) * limit, take: limit }),
    prisma.user.count({ where }),
  ]);
  return { items: rows.map(listDto), meta: buildMeta({ page, limit }, total) };
}

async function getUser(id) {
  const u = await prisma.user.findUnique({ where: { id }, include: USER_INCLUDE });
  if (!u) throw ApiError.notFound("User not found.");
  const party = u.role === "CLIENT" ? { clientId: id } : { lawyerId: id };
  const stats = u.role === "ADMIN"
    ? { auditActions: await prisma.auditLog.count({ where: { actorId: id } }) }
    : Object.fromEntries(await Promise.all([
      ["consultations", prisma.consultation.count({ where: party })],
      ["openCases", prisma.case.count({ where: { ...party, status: { not: "CLOSED" } } })],
      ["payments", prisma.payment.count({ where: party })],
      ["complaints", prisma.complaint.count({ where: { userId: id } })],
      ["documents", prisma.document.count({ where: { ownerId: id, deletedAt: null } })],
    ].map(async ([k, p]) => [k, await p])));
  const history = await prisma.auditLog.findMany({
    where: { entityType: "User", entityId: String(id) }, orderBy: [{ createdAt: "desc" }, { id: "desc" }], take: 20,
    include: { actor: { select: { id: true, fullName: true } } },
  });
  return {
    ...toUserDto(u), suspendReason: u.suspendReason, lastLoginAt: u.lastLoginAt, deletedAt: u.deletedAt,
    stats, ...(u.role === "LAWYER" && { escrow: (await payments.balance(id))[0] }),
    history: history.map((a) => ({ id: a.id, action: a.action, before: a.before, after: a.after, actor: a.actor, createdAt: a.createdAt })),
  };
}

async function assertCanManage(tx, req, target) {
  if (!target || target.status === "DELETED") throw ApiError.notFound("User not found.");
  if (target.id === req.user.id) throw ApiError.conflict("You cannot change your own account here.");
  if (target.role === "ADMIN" && target.status === "ACTIVE") {
    const admins = await tx.user.count({ where: { role: "ADMIN", status: "ACTIVE" } });
    if (admins <= 1) throw ApiError.conflict("The last active admin cannot be suspended or deleted.");
  }
}

const revokeSessions = (tx, userId) => tx.refreshToken.updateMany({ where: { userId, revokedAt: null }, data: { revokedAt: new Date() } });

async function setStatus(req, id, { status, reason }) {
  await prisma.$transaction(async (tx) => {
    const target = await tx.user.findUnique({ where: { id } });
    await assertCanManage(tx, req, target);
    if (target.status === status) throw ApiError.conflict(`The account is already ${status.toLowerCase()}.`);

    const done = await tx.user.updateMany({
      where: { id, status: target.status },
      data: { status, suspendReason: status === "SUSPENDED" ? reason : null },
    });
    if (done.count !== 1) throw ApiError.conflict("This account was changed by someone else. Reload and try again.");
    if (status === "SUSPENDED") await revokeSessions(tx, id);
    else await notify(tx, id, { type: "SYSTEM", title: "Account reactivated", body: "Your account is active again. Welcome back.", link: null });

    await audit(tx, req, {
      action: status === "SUSPENDED" ? "user.suspend" : "user.reactivate", entityType: "User", entityId: id,
      before: { status: target.status, role: target.role }, after: { status, reason: status === "SUSPENDED" ? reason : null },
    });
  });
  return getUser(id);
}

async function remove(req, id, { reason }) {
  await prisma.$transaction(async (tx) => {
    const target = await tx.user.findUnique({ where: { id } });
    await assertCanManage(tx, req, target);

    if (target.role !== "ADMIN") {
      const party = target.role === "CLIENT" ? { clientId: id } : { lawyerId: id };
      const [openConsultations, openCases, heldPayments] = await Promise.all([
        tx.consultation.count({ where: { ...party, status: { in: ["PENDING", "ACCEPTED"] } } }),
        tx.case.count({ where: { ...party, status: { not: "CLOSED" } } }),
        tx.payment.count({ where: { ...party, status: "SUCCEEDED", escrowTransactions: { some: { type: "HOLD" }, none: { type: { in: ["RELEASE", "REFUND"] } } } } }),
      ]);
      const blockers = [
        openConsultations && `${openConsultations} open consultation(s)`,
        openCases && `${openCases} open case(s)`,
        heldPayments && `${heldPayments} payment(s) held in escrow`,
      ].filter(Boolean);
      if (blockers.length) throw ApiError.conflict(`This account still has ${blockers.join(", ")}. Close them first.`);
    }

    const now = new Date();
    const placeholder = `deleted-${id}@deleted.invalid`;
    await tx.user.update({
      where: { id },
      data: {
        status: "DELETED", deletedAt: now, fullName: "Deleted user", email: placeholder, phone: "0000000000",
        passwordHash: "!deleted!" + crypto.randomBytes(24).toString("hex"), // matches no password
        suspendReason: null, passwordChangedAt: now,
      },
    });
    if (target.role === "CLIENT") await tx.clientProfile.updateMany({ where: { userId: id }, data: { city: null } });
    if (target.role === "LAWYER") {
      await tx.lawyerProfile.update({
        where: { userId: id },
        data: { barEmail: `deleted-${id}@bar.deleted.invalid`, title: null, bio: null, responseTime: null, photoKey: null, isPremium: false, premiumUntil: null },
      });
      await tx.lawyerAvailability.deleteMany({ where: { lawyerId: id } });
    }
    await revokeSessions(tx, id);
    await tx.notification.deleteMany({ where: { userId: id } });
    await tx.document.updateMany({ where: { ownerId: id, deletedAt: null }, data: { deletedAt: now } });
    await audit(tx, req, { action: "user.delete", entityType: "User", entityId: id, before: { status: target.status, role: target.role }, after: { status: "DELETED", reason: reason || null } });
  });
}

module.exports = { dashboard, listUsers, getUser, setStatus, remove };
