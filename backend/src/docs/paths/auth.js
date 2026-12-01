/* OpenAPI paths: /auth, /clients/profile, /lawyers/profile */
"use strict";

const json = (schema) => ({ "application/json": { schema } });
const ref = (name) => ({ $ref: `#/components/schemas/${name}` });
const err = (desc) => ({ description: desc, content: json(ref("Error")) });
const envelope = (data) => ({
  type: "object",
  properties: { success: { type: "boolean", example: true }, message: { type: "string" }, data },
});
const sessionResponse = (desc) => ({
  description: desc + ". Also sets the `lp_refresh` HttpOnly cookie (Path=/api/v1/auth, SameSite=Strict).",
  content: json(envelope(ref("Session"))),
});
const userResponse = (desc) => ({
  description: desc,
  content: json(envelope({ type: "object", properties: { user: ref("User") } })),
});
const csrfHeader = {
  name: "X-Requested-With", in: "header", required: true, schema: { type: "string", example: "fetch" },
  description: "Required on cookie-authenticated endpoints (CSRF protection).",
};
const secured = [{ bearerAuth: [] }];

const schemas = {
  LawyerProfile: {
    type: "object",
    properties: {
      barEmail: { type: "string" }, age: { type: "integer" }, title: { type: "string", nullable: true },
      bio: { type: "string", nullable: true }, languages: { type: "string" }, yearsExperience: { type: "integer", nullable: true },
      location: { type: "string" }, consultationMode: { type: "string", enum: ["ONLINE", "IN_PERSON", "BOTH"] },
      consultationFee: { type: "number", nullable: true }, currency: { type: "string", example: "EGP" },
      responseTime: { type: "string", nullable: true }, hasPhoto: { type: "boolean" },
      verificationStatus: { type: "string", enum: ["DRAFT", "PENDING", "APPROVED", "REJECTED"] },
      rejectionReason: { type: "string", nullable: true }, ratingAvg: { type: "number" }, ratingCount: { type: "integer" },
      isPremium: { type: "boolean" },
      specializations: { type: "array", items: { type: "object", properties: { id: { type: "integer" }, name: { type: "string" }, slug: { type: "string" } } } },
    },
  },
  User: {
    type: "object",
    properties: {
      id: { type: "integer" }, fullName: { type: "string" }, email: { type: "string" }, phone: { type: "string" },
      role: { type: "string", enum: ["CLIENT", "LAWYER", "ADMIN"] }, status: { type: "string", enum: ["ACTIVE", "SUSPENDED"] },
      createdAt: { type: "string", format: "date-time" },
      profile: {
        nullable: true,
        description: "CLIENT: `{ city }`. LAWYER: LawyerProfile. ADMIN: null.",
        oneOf: [{ type: "object", properties: { city: { type: "string", nullable: true } } }, ref("LawyerProfile")],
      },
    },
  },
  Session: {
    type: "object",
    properties: {
      user: ref("User"),
      accessToken: { type: "string", description: "JWT. Send as `Authorization: Bearer <token>`." },
      accessTokenExpiresIn: { type: "string", example: "15m" },
    },
  },
  RegisterRequest: {
    type: "object",
    required: ["role", "fullName", "email", "phone", "password", "confirmPassword"],
    properties: {
      role: { type: "string", enum: ["CLIENT", "LAWYER"], description: "Case-insensitive. Admins cannot register." },
      fullName: { type: "string", example: "Mona Adel" },
      email: { type: "string", example: "mona@example.com" },
      phone: { type: "string", example: "+20 100 000 0000" },
      password: { type: "string", description: "8-72 bytes, at least one letter and one number", example: "Passw0rd!x" },
      confirmPassword: { type: "string", example: "Passw0rd!x" },
      barEmail: { type: "string", description: "LAWYER only, required" },
      age: { type: "integer", minimum: 21, maximum: 80, description: "LAWYER only, required" },
    },
  },
  LawyerProfileInput: {
    type: "object",
    properties: {
      title: { type: "string", example: "Commercial Lawyer" },
      bio: { type: "string", minLength: 30 },
      specializationIds: { type: "array", items: { type: "integer" }, minItems: 1, maxItems: 5 },
      consultationFee: { type: "number", example: 750 },
      languages: { type: "string", example: "Arabic, English" },
      yearsExperience: { type: "integer" },
      location: { type: "string" },
      consultationMode: { type: "string", enum: ["ONLINE", "IN_PERSON", "BOTH"] },
      responseTime: { type: "string", example: "Within 24 hours" },
    },
  },
};

const paths = {
  "/auth/register": {
    post: {
      tags: ["Auth"], summary: "Create a client or lawyer account",
      description: "Lawyers start in verification status DRAFT. Rate-limited (20/hour per IP).",
      requestBody: { required: true, content: json(ref("RegisterRequest")) },
      responses: { 201: sessionResponse("Account created and logged in"), 409: err("Email or bar email already registered"), 422: err("Validation failed"), 429: err("Too many requests") },
    },
  },
  "/auth/login": {
    post: {
      tags: ["Auth"], summary: "Log in",
      description: "Rate-limited to 5 attempts per IP + email per 15 minutes. `role` is optional; a portal mismatch counts as wrong credentials.",
      requestBody: {
        required: true,
        content: json({ type: "object", required: ["email", "password"], properties: {
          email: { type: "string", example: "client@lawpulse.test" }, password: { type: "string", example: "client123" },
          role: { type: "string", enum: ["CLIENT", "LAWYER", "ADMIN"] },
        } }),
      },
      responses: { 200: sessionResponse("Logged in"), 401: err("Invalid email or password"), 403: err("Account suspended"), 422: err("Validation failed"), 429: err("Too many failed login attempts (5 wrong passwords per IP + email in 15 minutes; successful logins are not counted)") },
    },
  },
  "/auth/refresh-token": {
    post: {
      tags: ["Auth"], summary: "Get a new access token using the refresh cookie",
      description: "Rotates the refresh token. Re-using an old (rotated) token logs that login out everywhere.",
      parameters: [csrfHeader],
      responses: { 200: sessionResponse("New session"), 401: err("No, expired or revoked session"), 403: err("Missing CSRF header, foreign Origin, or suspended") },
    },
  },
  "/auth/logout": {
    post: {
      tags: ["Auth"], summary: "Log out (revokes the refresh token family, clears the cookie)",
      parameters: [csrfHeader],
      responses: { 204: { description: "Logged out (also when there was no session)" }, 403: err("Missing CSRF header") },
    },
  },
  "/auth/me": {
    get: {
      tags: ["Auth"], summary: "Current user", security: secured,
      responses: { 200: userResponse("Current user"), 401: { $ref: "#/components/responses/Unauthorized" } },
    },
  },
  "/auth/change-password": {
    patch: {
      tags: ["Auth"], summary: "Change password", security: secured,
      description: "Ends every other session and returns a new session for this device.",
      requestBody: { required: true, content: json({ type: "object", required: ["currentPassword", "newPassword", "confirmPassword"], properties: {
        currentPassword: { type: "string" }, newPassword: { type: "string" }, confirmPassword: { type: "string" },
      } }) },
      responses: { 200: sessionResponse("Password changed"), 401: { $ref: "#/components/responses/Unauthorized" }, 422: err("Wrong current password or invalid new password") },
    },
  },
  "/clients/profile": {
    get: {
      tags: ["Clients"], summary: "Own client profile", security: secured,
      responses: { 200: userResponse("Profile"), 401: { $ref: "#/components/responses/Unauthorized" }, 403: { $ref: "#/components/responses/Forbidden" } },
    },
    patch: {
      tags: ["Clients"], summary: "Update own client profile", security: secured,
      requestBody: { required: true, content: json({ type: "object", properties: {
        fullName: { type: "string" }, phone: { type: "string" }, city: { type: "string", nullable: true },
      } }) },
      responses: { 200: userResponse("Updated"), 403: { $ref: "#/components/responses/Forbidden" }, 422: err("Validation failed") },
    },
  },
  "/lawyers/profile": {
    get: {
      tags: ["Lawyers"], summary: "Own lawyer profile (any verification status)", security: secured,
      responses: { 200: userResponse("Profile"), 401: { $ref: "#/components/responses/Unauthorized" }, 403: { $ref: "#/components/responses/Forbidden" } },
    },
    post: {
      tags: ["Lawyers"], summary: "Complete the professional profile (first time)", security: secured,
      requestBody: { required: true, content: json({ allOf: [ref("LawyerProfileInput"), { required: ["title", "bio", "specializationIds", "consultationFee"] }] }) },
      responses: { 201: userResponse("Created"), 409: err("Profile already completed - use PATCH"), 422: err("Validation failed") },
    },
    patch: {
      tags: ["Lawyers"], summary: "Update the professional profile", security: secured,
      description: "Any subset of fields, plus `fullName` and `phone`. Approved lawyers cannot change their name.",
      requestBody: { required: true, content: json({ allOf: [ref("LawyerProfileInput"), { type: "object", properties: { fullName: { type: "string" }, phone: { type: "string" } } }] }) },
      responses: { 200: userResponse("Updated"), 409: err("Approved lawyer tried to change name"), 422: err("Validation failed") },
    },
  },
};

module.exports = { schemas, paths, tags: [{ name: "Auth" }, { name: "Clients" }, { name: "Lawyers" }] };
