/* Public lawyer directory. Only APPROVED lawyers whose account is ACTIVE are ever returned,
   and only public fields (no email, phone, bar email, age or documents). */
"use strict";

const prisma = require("../../config/database");
const ApiError = require("../../utils/ApiError");
const { buildMeta } = require("../../utils/pagination");

const PUBLIC_WHERE = { verificationStatus: "APPROVED", user: { status: "ACTIVE", deletedAt: null } };

const PUBLIC_SELECT = {
  userId: true,
  title: true,
  bio: true,
  languages: true,
  yearsExperience: true,
  location: true,
  consultationMode: true,
  consultationFee: true,
  currency: true,
  responseTime: true,
  ratingAvg: true,
  ratingCount: true,
  isPremium: true,
  photoKey: true,
  user: { select: { fullName: true } },
  _count: { select: { availability: true } },
  specializations: { select: { specialization: { select: { id: true, name: true, slug: true } } } },
};

const SORTS = {
  recommended: [{ isPremium: "desc" }, { ratingAvg: "desc" }, { ratingCount: "desc" }, { userId: "asc" }],
  rating: [{ ratingAvg: "desc" }, { ratingCount: "desc" }, { userId: "asc" }],
  experience: [{ yearsExperience: "desc" }, { ratingAvg: "desc" }, { userId: "asc" }],
  name: [{ user: { fullName: "asc" } }, { userId: "asc" }],
  newest: [{ reviewedAt: "desc" }, { userId: "desc" }],
  fee_asc: [{ consultationFee: "asc" }, { userId: "asc" }],
  fee_desc: [{ consultationFee: "desc" }, { userId: "asc" }],
};

function toPublicLawyer(p) {
  return {
    id: p.userId,
    fullName: p.user.fullName,
    title: p.title,
    bio: p.bio,
    languages: p.languages,
    yearsExperience: p.yearsExperience,
    location: p.location,
    consultationMode: p.consultationMode,
    consultationFee: p.consultationFee === null ? null : Number(p.consultationFee),
    currency: p.currency,
    responseTime: p.responseTime,
    ratingAvg: Number(p.ratingAvg),
    ratingCount: p.ratingCount,
    isPremium: p.isPremium,
    verified: true,
    photoUrl: p.photoKey ? `/api/v1/lawyers/${p.userId}/photo?v=${p.photoKey.slice(-12, -4)}` : null,
    // Bookable only when the lawyer has published weekly hours.
    acceptingBookings: p._count.availability > 0,
    specializations: p.specializations.map((s) => s.specialization),
  };
}

function buildWhere({ q, specialization, minRating }) {
  const and = [PUBLIC_WHERE];
  if (q) {
    and.push({ OR: [{ user: { fullName: { contains: q } } }, { title: { contains: q } }, { bio: { contains: q } }] });
  }
  if (specialization !== undefined) {
    const spec = typeof specialization === "number" ? { id: specialization } : { slug: specialization };
    and.push({ specializations: { some: { specialization: spec } } });
  }
  if (minRating !== undefined) and.push({ ratingAvg: { gte: minRating } });
  return { AND: and };
}

async function search(query) {
  const where = buildWhere(query);
  const [rows, total] = await prisma.$transaction([
    prisma.lawyerProfile.findMany({
      where,
      select: PUBLIC_SELECT,
      orderBy: SORTS[query.sort],
      skip: (query.page - 1) * query.limit,
      take: query.limit,
    }),
    prisma.lawyerProfile.count({ where }),
  ]);
  return { items: rows.map(toPublicLawyer), meta: buildMeta(query, total) };
}

async function getById(id) {
  const row = await prisma.lawyerProfile.findFirst({ where: { AND: [PUBLIC_WHERE, { userId: id }] }, select: PUBLIC_SELECT });
  if (!row) throw ApiError.notFound("Lawyer not found.");
  return toPublicLawyer(row);
}

module.exports = { search, getById, SORTS, PUBLIC_WHERE };
