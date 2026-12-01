/* OpenAPI paths: admin dashboard and user management. */
"use strict";

const json = (schema) => ({ "application/json": { schema } });
const ref = (name) => ({ $ref: `#/components/schemas/${name}` });
const err = (desc) => ({ description: desc, content: json(ref("Error")) });
const ok = (desc, data) => ({ description: desc, content: json({ type: "object", properties: { success: { type: "boolean" }, message: { type: "string" }, data } }) });
const page = (desc, item) => ({ description: desc, content: json({ type: "object", properties: { success: { type: "boolean" }, data: { type: "array", items: item }, meta: ref("PaginationMeta") } }) });
const secured = [{ bearerAuth: [] }];
const R = (n) => ({ $ref: `#/components/responses/${n}` });
const q = (name, schema, description) => ({ name, in: "query", schema, description });
const idParam = { name: "id", in: "path", required: true, schema: { type: "integer" } };
const tags = ["Admin - users"];

const listParams = [
  q("role", { type: "string", enum: ["CLIENT", "LAWYER", "ADMIN"] }),
  q("status", { type: "string", enum: ["ACTIVE", "SUSPENDED", "DELETED"] }, "Deleted accounts are only listed with status=DELETED"),
  q("verificationStatus", { type: "string", enum: ["DRAFT", "PENDING", "APPROVED", "REJECTED"] }, "Lawyers only"),
  q("q", { type: "string" }, "Name, email or phone"),
  q("sort", { type: "string", default: "createdAt:desc" }, "createdAt | fullName | lastLoginAt, with :asc or :desc"),
  q("page", { type: "integer", default: 1 }), q("limit", { type: "integer", default: 20, maximum: 100 }),
];

const schemas = {
  AdminUser: {
    type: "object",
    properties: {
      id: { type: "integer" }, fullName: { type: "string" }, email: { type: "string" }, phone: { type: "string" },
      role: { type: "string", enum: ["CLIENT", "LAWYER", "ADMIN"] }, status: { type: "string", enum: ["ACTIVE", "SUSPENDED", "DELETED"] },
      suspendReason: { type: "string", nullable: true }, lastLoginAt: { type: "string", format: "date-time", nullable: true },
      createdAt: { type: "string", format: "date-time" }, city: { type: "string", nullable: true, description: "Clients" },
      lawyer: { type: "object", description: "Lawyers: title, verificationStatus, ratingAvg, ratingCount, consultationFee, isPremium" },
    },
  },
};

const paths = {
  "/admin/dashboard": {
    get: { tags, summary: "Platform numbers: users, verifications, consultations, cases, complaints, payments, escrow, recent activity", security: secured, responses: { 200: ok("Dashboard", { type: "object" }), 403: R("Forbidden") } },
  },
  "/admin/users": { get: { tags, summary: "All users", security: secured, parameters: listParams, responses: { 200: page("Users", ref("AdminUser")) } } },
  "/admin/clients": { get: { tags, summary: "Clients (same filters as /admin/users)", security: secured, parameters: listParams, responses: { 200: page("Clients", ref("AdminUser")) } } },
  "/admin/lawyers": { get: { tags, summary: "Lawyers (same filters, plus verificationStatus)", security: secured, parameters: listParams, responses: { 200: page("Lawyers", ref("AdminUser")) } } },
  "/admin/users/{id}": {
    get: { tags, summary: "User detail with profile, counts, escrow (lawyers) and admin history", security: secured, parameters: [idParam], responses: { 200: ok("User", { type: "object" }), 404: R("NotFound") } },
    delete: {
      tags, summary: "Delete: soft delete + anonymise (audit-logged)", security: secured, parameters: [idParam, q("reason", { type: "string" })],
      description: "Name, email, phone, password and profile details are replaced; sessions, notifications, availability and the user's documents are removed from use. Payments, reviews and the audit log keep their links. Refused with 409 while the user has open consultations, open cases or money held in escrow, for your own account, and for the last active admin.",
      responses: { 204: { description: "Deleted" }, 404: R("NotFound"), 409: err("Open work, own account, or last admin") },
    },
  },
  "/admin/users/{id}/status": {
    patch: {
      tags, summary: "Suspend (reason required) or reactivate (audit-logged)", security: secured, parameters: [idParam],
      description: "Suspending revokes every session immediately.",
      requestBody: { required: true, content: json({ type: "object", required: ["status"], properties: { status: { type: "string", enum: ["ACTIVE", "SUSPENDED"] }, reason: { type: "string", minLength: 5, maxLength: 300 } } }) },
      responses: { 200: ok("Updated", { type: "object" }), 404: R("NotFound"), 409: err("Same status, own account, or last admin"), 422: R("ValidationError") },
    },
  },
};

module.exports = { schemas, paths, tags: [{ name: "Admin - users" }] };
