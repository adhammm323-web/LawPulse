/* OpenAPI paths: specializations, public lawyers, verification, documents. */
"use strict";

const json = (schema) => ({ "application/json": { schema } });
const ref = (name) => ({ $ref: `#/components/schemas/${name}` });
const err = (desc) => ({ description: desc, content: json(ref("Error")) });
const ok = (desc, data) => ({
  description: desc,
  content: json({ type: "object", properties: { success: { type: "boolean" }, message: { type: "string" }, data } }),
});
const page = (desc, item) => ({
  description: desc,
  content: json({ type: "object", properties: { success: { type: "boolean" }, message: { type: "string" }, data: { type: "array", items: item }, meta: ref("PaginationMeta") } }),
});
const secured = [{ bearerAuth: [] }];
const R = (name) => ({ $ref: `#/components/responses/${name}` });
const idParam = (name = "id", desc = "") => ({ name, in: "path", required: true, schema: { type: "integer" }, description: desc });
const q = (name, schema, description) => ({ name, in: "query", schema, description });
const fileDownload = { description: "File (Content-Disposition: attachment)", content: { "application/octet-stream": { schema: { type: "string", format: "binary" } } } };

const schemas = {
  Specialization: { type: "object", properties: { id: { type: "integer" }, name: { type: "string" }, slug: { type: "string" }, lawyerCount: { type: "integer" } } },
  PublicLawyer: {
    type: "object",
    description: "Only approved, active lawyers. Never contains email, phone, bar email, age or documents.",
    properties: {
      id: { type: "integer" }, fullName: { type: "string" }, title: { type: "string" }, bio: { type: "string" },
      languages: { type: "string" }, yearsExperience: { type: "integer", nullable: true }, location: { type: "string" },
      consultationMode: { type: "string" }, consultationFee: { type: "number" }, currency: { type: "string" },
      responseTime: { type: "string", nullable: true }, ratingAvg: { type: "number" }, ratingCount: { type: "integer" },
      isPremium: { type: "boolean" }, verified: { type: "boolean", example: true },
      photoUrl: { type: "string", nullable: true, example: "/api/v1/lawyers/3/photo?v=1a2b3c4d" },
      acceptingBookings: { type: "boolean", description: "The lawyer has published weekly hours" },
      specializations: { type: "array", items: { type: "object", properties: { id: { type: "integer" }, name: { type: "string" }, slug: { type: "string" } } } },
    },
  },
  VerificationDocument: {
    type: "object",
    properties: { id: { type: "integer" }, type: { type: "string", enum: ["BAR_CARD", "NATIONAL_ID", "OTHER"] }, originalName: { type: "string" }, mimeType: { type: "string" }, sizeBytes: { type: "integer" }, uploadedAt: { type: "string", format: "date-time" } },
  },
  VerificationStatus: {
    type: "object",
    properties: {
      status: { type: "string", enum: ["DRAFT", "PENDING", "APPROVED", "REJECTED"] },
      rejectionReason: { type: "string", nullable: true },
      submittedAt: { type: "string", format: "date-time", nullable: true },
      reviewedAt: { type: "string", format: "date-time", nullable: true },
      requirements: { type: "object", properties: { profileComplete: { type: "boolean" }, hasBarCard: { type: "boolean" } } },
      canSubmit: { type: "boolean" },
      documents: { type: "array", items: ref("VerificationDocument") },
    },
  },
  Document: {
    type: "object",
    properties: {
      id: { type: "integer" }, originalName: { type: "string" }, description: { type: "string", nullable: true },
      mimeType: { type: "string" }, sizeBytes: { type: "integer" }, consultationId: { type: "integer", nullable: true },
      caseId: { type: "integer", nullable: true }, isOwner: { type: "boolean" },
      owner: { type: "object", properties: { id: { type: "integer" }, fullName: { type: "string" }, role: { type: "string" } } },
      createdAt: { type: "string", format: "date-time" },
    },
  },
};

const searchParams = [
  q("q", { type: "string" }, "Text in name, title or bio"),
  q("specialization", { type: "string" }, "Specialization slug (e.g. employment-law) or id"),
  q("minRating", { type: "number", minimum: 0, maximum: 5 }),
  q("sort", { type: "string", enum: ["recommended", "rating", "experience", "name", "newest", "fee_asc", "fee_desc"], default: "recommended" }),
  q("page", { type: "integer", default: 1 }),
  q("limit", { type: "integer", default: 12, maximum: 50 }),
];
const searchOp = (summary) => ({
  tags: ["Lawyer directory"], summary, parameters: searchParams,
  responses: { 200: page("Approved lawyers", ref("PublicLawyer")), 422: err("Invalid query") },
});

const uploadBody = (extra, desc) => ({
  required: true,
  content: { "multipart/form-data": { schema: { type: "object", required: ["file"], properties: { file: { type: "string", format: "binary", description: desc }, ...extra } } } },
});

const paths = {
  "/specializations": {
    get: { tags: ["Lawyer directory"], summary: "All specializations (for filters)", responses: { 200: ok("List", { type: "array", items: ref("Specialization") }) } },
  },
  "/lawyers": { get: searchOp("List approved lawyers") },
  "/lawyers/search": { get: searchOp("Search approved lawyers (same filters as /lawyers)") },
  "/lawyers/{id}": {
    get: {
      tags: ["Lawyer directory"], summary: "Public profile of an approved lawyer", parameters: [idParam()],
      responses: { 200: ok("Lawyer", ref("PublicLawyer")), 404: err("Not found or not approved"), 422: err("Invalid id") },
    },
  },
  "/lawyers/{id}/photo": {
    get: {
      tags: ["Lawyer directory"], summary: "Profile photo of an approved lawyer (inline image)", parameters: [idParam()],
      responses: { 200: { description: "PNG or JPEG", content: { "image/png": { schema: { type: "string", format: "binary" } }, "image/jpeg": { schema: { type: "string", format: "binary" } } } }, 404: err("No photo, or lawyer not approved") },
    },
  },
  "/lawyers/profile/photo": {
    get: {
      tags: ["Lawyers"], summary: "Own profile photo (any verification status)", security: secured,
      responses: { 200: { description: "PNG or JPEG", content: { "image/png": { schema: { type: "string", format: "binary" } } } }, 403: R("Forbidden"), 404: err("No photo yet") },
    },
    post: {
      tags: ["Lawyers"], summary: "Upload or replace own profile photo", security: secured,
      description: "PNG or JPEG checked by content, max 2 MB. Stored privately; the public copy is served by GET /lawyers/{id}/photo once approved.",
      requestBody: uploadBody({}, "PNG or JPEG, max 2 MB"),
      responses: { 200: ok("Saved", { type: "object", properties: { photoUrl: { type: "string" } } }), 403: R("Forbidden"), 413: err("File too large"), 422: err("Missing file or type not allowed") },
    },
    delete: { tags: ["Lawyers"], summary: "Remove own profile photo", security: secured, responses: { 204: { description: "Removed" }, 403: R("Forbidden") } },
  },
  "/admin/specializations": {
    get: { tags: ["Admin - users"], summary: "All specializations with how many lawyers use each", security: secured, responses: { 200: ok("List", { type: "array", items: ref("Specialization") }), 403: R("Forbidden") } },
    post: {
      tags: ["Admin - users"], summary: "Add a specialization (audit-logged)", security: secured,
      requestBody: { required: true, content: json({ type: "object", required: ["name"], properties: { name: { type: "string", minLength: 2, maxLength: 80 }, slug: { type: "string", description: "Optional; made from the name" } } }) },
      responses: { 201: ok("Created", ref("Specialization")), 403: R("Forbidden"), 409: err("Name or slug already exists"), 422: err("Invalid fields") },
    },
  },
  "/admin/specializations/{id}": {
    patch: {
      tags: ["Admin - users"], summary: "Rename a specialization (audit-logged)", security: secured, parameters: [idParam()],
      requestBody: { required: true, content: json({ type: "object", properties: { name: { type: "string" }, slug: { type: "string" } } }) },
      responses: { 200: ok("Updated", ref("Specialization")), 404: R("NotFound"), 409: err("Name or slug already exists") },
    },
    delete: { tags: ["Admin - users"], summary: "Delete an unused specialization (audit-logged)", security: secured, parameters: [idParam()], responses: { 204: { description: "Deleted" }, 404: R("NotFound"), 409: err("Still used by lawyers") } },
  },
  "/lawyers/verification-documents": {
    post: {
      tags: ["Verification"], summary: "Upload a verification document (private)", security: secured,
      description: "Lawyer in DRAFT, PENDING or REJECTED status. PDF, PNG or JPG checked by content, max 10 MB, at most 10 documents.",
      requestBody: uploadBody({ type: { type: "string", enum: ["BAR_CARD", "NATIONAL_ID", "OTHER"], default: "BAR_CARD" } }, "PDF, PNG or JPG"),
      responses: { 201: ok("Uploaded", ref("VerificationDocument")), 403: R("Forbidden"), 409: err("Already approved or too many documents"), 413: err("File too large"), 422: err("Missing file or type not allowed") },
    },
  },
  "/verification/status": {
    get: { tags: ["Verification"], summary: "Own verification status and checklist", security: secured, responses: { 200: ok("Status", ref("VerificationStatus")), 403: R("Forbidden") } },
  },
  "/verification/submit": {
    post: {
      tags: ["Verification"], summary: "Send for admin review (DRAFT/REJECTED -> PENDING)", security: secured,
      description: "Requires a complete profile (title, bio, fee, at least one specialization) and a BAR_CARD document. Notifies admins.",
      responses: { 200: ok("Now PENDING", ref("VerificationStatus")), 409: err("Already pending or approved"), 422: err("Checklist not met") },
    },
  },
  "/admin/verifications": {
    get: {
      tags: ["Admin - verification"], summary: "Lawyers by verification status (oldest request first)", security: secured,
      parameters: [q("status", { type: "string", enum: ["PENDING", "APPROVED", "REJECTED", "DRAFT", "ALL"], default: "PENDING" }), q("q", { type: "string" }, "Name or email"), q("page", { type: "integer" }), q("limit", { type: "integer", maximum: 100 })],
      responses: { 200: page("Lawyers", { type: "object" }), 403: R("Forbidden") },
    },
  },
  "/admin/verifications/{id}": {
    get: { tags: ["Admin - verification"], summary: "Lawyer verification detail with document list", security: secured, parameters: [idParam("id", "Lawyer user id")], responses: { 200: ok("Detail", { type: "object" }), 404: R("NotFound") } },
  },
  "/admin/verifications/{id}/documents/{docId}/file": {
    get: { tags: ["Admin - verification"], summary: "Download a private verification document", security: secured, parameters: [idParam("id", "Lawyer user id"), idParam("docId")], responses: { 200: fileDownload, 404: R("NotFound") } },
  },
  "/admin/verifications/{id}/approve": {
    patch: { tags: ["Admin - verification"], summary: "Approve (PENDING -> APPROVED). Audit-logged, lawyer notified.", security: secured, parameters: [idParam()], responses: { 200: ok("Approved", { type: "object" }), 404: R("NotFound"), 409: err("Not pending") } },
  },
  "/admin/verifications/{id}/reject": {
    patch: {
      tags: ["Admin - verification"], summary: "Reject with a reason (PENDING -> REJECTED). Audit-logged, lawyer notified.", security: secured, parameters: [idParam()],
      requestBody: { required: true, content: json({ type: "object", required: ["reason"], properties: { reason: { type: "string", minLength: 5, maxLength: 300 } } }) },
      responses: { 200: ok("Rejected", { type: "object" }), 404: R("NotFound"), 409: err("Not pending"), 422: err("Reason missing") },
    },
  },
  "/documents/upload": {
    post: {
      tags: ["Documents"], summary: "Upload a document (client or lawyer)", security: secured,
      description: "Optionally attach to ONE consultation or case you are part of; the other party can then see it. PDF, PNG, JPG or DOCX, max 10 MB.",
      requestBody: uploadBody({ consultationId: { type: "integer" }, caseId: { type: "integer" }, description: { type: "string", maxLength: 200 } }, "PDF, PNG, JPG or DOCX"),
      responses: { 201: ok("Uploaded", ref("Document")), 403: R("Forbidden"), 404: err("Consultation/case not found or not yours"), 413: err("Too large"), 422: err("Invalid file or fields") },
    },
  },
  "/documents/{id}": {
    get: { tags: ["Documents"], summary: "Document metadata", security: secured, parameters: [idParam()], responses: { 200: ok("Document", ref("Document")), 404: R("NotFound") } },
    delete: { tags: ["Documents"], summary: "Delete own document (file is removed)", security: secured, parameters: [idParam()], responses: { 204: { description: "Deleted" }, 403: err("You can see it but did not upload it"), 404: R("NotFound") } },
  },
  "/documents/{id}/download": {
    get: { tags: ["Documents"], summary: "Download the file", security: secured, parameters: [idParam()], responses: { 200: fileDownload, 404: R("NotFound") } },
  },
  "/clients/documents": {
    get: {
      tags: ["Clients"], summary: "Own documents + files shared on own consultations/cases", security: secured,
      parameters: [q("consultationId", { type: "integer" }), q("caseId", { type: "integer" }), q("page", { type: "integer" }), q("limit", { type: "integer", maximum: 100 })],
      responses: { 200: page("Documents", ref("Document")) },
    },
    post: {
      tags: ["Clients"], summary: "Upload a document (same as POST /documents/upload)", security: secured,
      requestBody: uploadBody({ consultationId: { type: "integer" }, caseId: { type: "integer" }, description: { type: "string" } }, "PDF, PNG, JPG or DOCX"),
      responses: { 201: ok("Uploaded", ref("Document")) },
    },
  },
};

module.exports = {
  schemas,
  paths,
  tags: [{ name: "Lawyer directory" }, { name: "Verification" }, { name: "Documents" }, { name: "Admin - verification" }],
};
