/* Shapes a user row for API responses. Never includes passwordHash or tokens. */
"use strict";

/** Prisma `include` that loads everything toUserDto needs. */
const USER_INCLUDE = {
  clientProfile: true,
  lawyerProfile: { include: { specializations: { include: { specialization: true } } } },
};

const num = (d) => (d === null || d === undefined ? null : Number(d));

function toLawyerProfileDto(p) {
  return {
    barEmail: p.barEmail,
    age: p.age,
    title: p.title,
    bio: p.bio,
    languages: p.languages,
    yearsExperience: p.yearsExperience,
    location: p.location,
    consultationMode: p.consultationMode,
    consultationFee: num(p.consultationFee),
    currency: p.currency,
    responseTime: p.responseTime,
    hasPhoto: Boolean(p.photoKey),
    photoUrl: p.photoKey ? `/api/v1/lawyers/profile/photo?v=${p.photoKey.slice(-12, -4)}` : null,
    verificationStatus: p.verificationStatus,
    rejectionReason: p.rejectionReason,
    submittedAt: p.submittedAt,
    reviewedAt: p.reviewedAt,
    ratingAvg: num(p.ratingAvg),
    ratingCount: p.ratingCount,
    isPremium: p.isPremium,
    premiumUntil: p.premiumUntil,
    specializations: (p.specializations || []).map(({ specialization: s }) => ({ id: s.id, name: s.name, slug: s.slug })),
  };
}

function toUserDto(user) {
  let profile = null;
  if (user.role === "CLIENT" && user.clientProfile) profile = { city: user.clientProfile.city };
  if (user.role === "LAWYER" && user.lawyerProfile) profile = toLawyerProfileDto(user.lawyerProfile);
  return {
    id: user.id,
    fullName: user.fullName,
    email: user.email,
    phone: user.phone,
    role: user.role,
    status: user.status,
    createdAt: user.createdAt,
    profile,
  };
}

module.exports = { USER_INCLUDE, toUserDto, toLawyerProfileDto };
