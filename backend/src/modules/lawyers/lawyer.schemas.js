"use strict";

const { z } = require("zod");
const { fullName, phone, id, upper } = require("../../validators/common");

const professional = {
  title: z.string().trim().min(2).max(120),
  bio: z.string().trim().min(30, "Bio must be at least 30 characters.").max(3000),
  specializationIds: z
    .array(id)
    .min(1, "Choose at least one specialization.")
    .max(5, "Choose at most 5 specializations.")
    .transform((ids) => [...new Set(ids)]),
  consultationFee: z.coerce.number().positive().max(1000000).multipleOf(0.01, "Use at most 2 decimals."),
  languages: z.string().trim().min(2).max(120),
  yearsExperience: z.coerce.number().int().min(0).max(60),
  location: z.string().trim().min(2).max(120),
  consultationMode: upper(z.enum(["ONLINE", "IN_PERSON", "BOTH"])),
  responseTime: z.string().trim().min(2).max(60),
};

// POST: first completion of the professional profile - core fields required.
const createProfileBody = z.object({
  title: professional.title,
  bio: professional.bio,
  specializationIds: professional.specializationIds,
  consultationFee: professional.consultationFee,
  languages: professional.languages.optional(),
  yearsExperience: professional.yearsExperience.optional(),
  location: professional.location.optional(),
  consultationMode: professional.consultationMode.optional(),
  responseTime: professional.responseTime.optional(),
});

// PATCH: any subset, plus name / phone.
const updateProfileBody = z
  .object({
    fullName: fullName.optional(),
    phone: phone.optional(),
    ...Object.fromEntries(Object.entries(professional).map(([k, s]) => [k, s.optional()])),
  })
  .refine((d) => Object.keys(d).length > 0, { message: "Send at least one field to update." });

// GET /lawyers and /lawyers/search
const searchQuery = z.object({
  q: z.string().trim().min(1).max(100).optional(),
  // slug ("employment-law") or numeric id
  specialization: z
    .string()
    .trim()
    .min(1)
    .max(80)
    .transform((v) => (/^\d+$/.test(v) ? Number(v) : v.toLowerCase()))
    .optional(),
  minRating: z.coerce.number().min(0).max(5).optional(),
  sort: z.enum(["recommended", "rating", "experience", "name", "newest", "fee_asc", "fee_desc"]).default("recommended"),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(12),
});

const verificationUploadBody = z.object({
  type: upper(z.enum(["BAR_CARD", "NATIONAL_ID", "OTHER"])).default("BAR_CARD"),
});

module.exports = { createProfileBody, updateProfileBody, searchQuery, verificationUploadBody };
