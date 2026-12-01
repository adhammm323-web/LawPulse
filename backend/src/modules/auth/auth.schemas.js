"use strict";

const { z } = require("zod");
const { email, password, fullName, phone, upper } = require("../../validators/common");

const confirmMatches = (passwordField) => (data, ctx) => {
  if (data[passwordField] !== data.confirmPassword) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["confirmPassword"], message: "Passwords do not match." });
  }
};

const base = {
  fullName,
  email,
  phone,
  password,
  confirmPassword: z.string(),
};

const register = z
  .discriminatedUnion("role", [
    z.object({ role: z.literal("CLIENT"), ...base }),
    z.object({
      role: z.literal("LAWYER"),
      ...base,
      barEmail: email,
      age: z.coerce.number().int().min(21, "Lawyers must be at least 21.").max(80, "Enter a valid age (21-80)."),
    }),
  ])
  .superRefine(confirmMatches("password"));

// Admin accounts are never created through the public API.
const registerBody = z.preprocess(
  (v) => (v && typeof v === "object" && typeof v.role === "string" ? { ...v, role: v.role.trim().toUpperCase() } : v),
  register,
);

const loginBody = z.object({
  email,
  password: z.string().min(1, "Password is required.").max(200),
  // Optional: the portal the user is logging into. A mismatch is treated as wrong credentials.
  role: upper(z.enum(["CLIENT", "LAWYER", "ADMIN"])).optional(),
});

const changePasswordBody = z
  .object({
    currentPassword: z.string().min(1, "Current password is required.").max(200),
    newPassword: password,
    confirmPassword: z.string(),
  })
  .superRefine(confirmMatches("newPassword"))
  .refine((d) => d.newPassword !== d.currentPassword, {
    path: ["newPassword"],
    message: "The new password must be different from the current one.",
  });

module.exports = { registerBody, loginBody, changePasswordBody };
