/* OpenAPI paths: reviews, complaints, notifications, FAQ, contact form, audit log. */
"use strict";

const json = (schema) => ({ "application/json": { schema } });
const ref = (name) => ({ $ref: `#/components/schemas/${name}` });
const err = (desc) => ({ description: desc, content: json(ref("Error")) });
const ok = (desc, data) => ({ description: desc, content: json({ type: "object", properties: { success: { type: "boolean" }, message: { type: "string" }, data } }) });
const page = (desc, item, extraMeta) => ({
  description: desc,
  content: json({ type: "object", properties: { success: { type: "boolean" }, data: { type: "array", items: item }, meta: extraMeta ? { allOf: [ref("PaginationMeta"), { type: "object", properties: extraMeta }] } : ref("PaginationMeta") } }),
});
const secured = [{ bearerAuth: [] }];
const R = (n) => ({ $ref: `#/components/responses/${n}` });
const idParam = { name: "id", in: "path", required: true, schema: { type: "integer" } };
const q = (name, schema, description) => ({ name, in: "query", schema, description });
const pageParams = [q("page", { type: "integer", default: 1 }), q("limit", { type: "integer", default: 20, maximum: 100 })];
const body = (schema) => ({ required: true, content: json(schema) });
const str = (extra = {}) => ({ type: "string", ...extra });
const noContent = { description: "Done (no body)" };

const CATEGORIES = ["PLATFORM_ISSUE", "CONSULTATION", "PAYMENT_ESCROW", "LAWYER_SERVICE", "SUGGESTION"];
const COMPLAINT_STATUSES = ["OPEN", "IN_REVIEW", "RESOLVED", "REJECTED"];
const reviewSort = q("sort", { type: "string", enum: ["newest", "highest", "lowest"], default: "newest" });
const ratingSummary = {
  summary: { type: "object", properties: { average: { type: "number", example: 4.5 }, count: { type: "integer" }, distribution: { type: "object", example: { 1: 0, 2: 0, 3: 0, 4: 1, 5: 1 } } } },
};

const schemas = {
  Review: {
    type: "object",
    properties: {
      id: { type: "integer" }, rating: { type: "integer", minimum: 1, maximum: 5 }, comment: str({ nullable: true }),
      reviewer: str({ example: "Mariam A.", description: "First name and last initial only" }),
      lawyer: { type: "object", properties: { id: { type: "integer" }, fullName: str(), title: str() } },
      status: str({ enum: ["PUBLISHED", "HIDDEN"], description: "Not in public responses" }),
      reply: { type: "object", nullable: true, description: "The lawyer's public answer", properties: { text: str(), at: str({ format: "date-time" }) } },
      report: { type: "object", nullable: true, description: "Lawyer and admin views only: open report waiting for an admin", properties: { reason: str(), at: str({ format: "date-time" }) } },
      createdAt: str({ format: "date-time" }),
    },
  },
  Complaint: {
    type: "object",
    properties: {
      id: { type: "integer" }, ref: str({ example: "#LP-CMP-1004" }), subject: str(), category: str({ enum: CATEGORIES }), categoryLabel: str(),
      details: str(), status: str({ enum: COMPLAINT_STATUSES }), statusLabel: str(), handlerTeam: str({ nullable: true, enum: ["SUPPORT", "TECH", "PAYMENTS", "LEGAL_REVIEW"] }),
      relatedConsultationId: { type: "integer", nullable: true }, relatedPayment: { type: "object", nullable: true, properties: { id: { type: "integer" }, ref: str() } },
      resolvedAt: str({ format: "date-time", nullable: true }), createdAt: str({ format: "date-time" }),
      responses: { type: "array", description: "Detail only. `from` is \"Law Pulse Support\" for users, the admin for admins.", items: { type: "object", properties: { id: { type: "integer" }, message: str(), from: {}, createdAt: str({ format: "date-time" }) } } },
      responseCount: { type: "integer", description: "Lists only" },
      user: { type: "object", description: "Admin only" }, assignedAdmin: { type: "object", nullable: true, description: "Admin only" },
    },
  },
  Notification: {
    type: "object",
    properties: {
      id: { type: "integer" }, type: str({ enum: ["CONSULTATION", "CASE", "APPOINTMENT", "PAYMENT", "VERIFICATION", "COMPLAINT", "REVIEW", "SYSTEM", "MESSAGE"] }),
      title: str(), body: str(), link: str({ nullable: true, example: "#lawyer-cases" }), isRead: { type: "boolean" }, readAt: str({ format: "date-time", nullable: true }), createdAt: str({ format: "date-time" }),
    },
  },
  Faq: { type: "object", properties: { id: { type: "integer" }, question: str(), answer: str(), category: str({ nullable: true }), sortOrder: { type: "integer" }, isPublished: { type: "boolean", description: "Admin only" } } },
  ContactMessage: {
    type: "object",
    properties: {
      id: { type: "integer" }, fullName: str(), email: str(), message: str(), status: str({ enum: ["NEW", "READ", "ANSWERED"] }),
      user: { type: "object", nullable: true }, handledBy: { type: "object", nullable: true }, handledAt: str({ format: "date-time", nullable: true }), createdAt: str({ format: "date-time" }),
    },
  },
  AuditLog: {
    type: "object",
    properties: {
      id: { type: "integer" }, action: str({ example: "review.hide" }), entityType: str({ example: "Review" }), entityId: str(),
      before: { type: "object", nullable: true }, after: { type: "object", nullable: true },
      actor: { type: "object", nullable: true, properties: { id: { type: "integer" }, fullName: str(), role: str() } },
      ip: str({ nullable: true }), requestId: str({ nullable: true }), createdAt: str({ format: "date-time" }),
    },
  },
};

const faqBody = {
  type: "object", required: ["question", "answer"],
  properties: { question: str({ minLength: 5, maxLength: 200 }), answer: str({ minLength: 5, maxLength: 5000 }), category: str({ nullable: true }), sortOrder: { type: "integer" }, isPublished: { type: "boolean" } },
};

const paths = {
  // ---------- reviews ----------
  "/lawyers/{id}/reviews": {
    get: { tags: ["Reviews"], summary: "Published reviews of an approved lawyer", parameters: [idParam, reviewSort, ...pageParams], responses: { 200: page("Reviews", ref("Review"), ratingSummary), 404: R("NotFound") } },
    post: {
      tags: ["Reviews"], summary: "Review a COMPLETED consultation (client, once per consultation)", security: secured, parameters: [idParam],
      requestBody: body({ type: "object", required: ["consultationId", "rating"], properties: { consultationId: { type: "integer" }, rating: { type: "integer", minimum: 1, maximum: 5 }, comment: str({ minLength: 3, maxLength: 1000 }) } }),
      responses: { 201: ok("Saved", ref("Review")), 403: R("Forbidden"), 404: err("Not your consultation with this lawyer"), 409: err("Not completed yet, or already reviewed"), 422: R("ValidationError") },
    },
  },
  "/lawyers/reviews": {
    get: { tags: ["Reviews"], summary: "My reviews as a lawyer (including hidden ones)", security: secured, parameters: [reviewSort, ...pageParams], responses: { 200: page("Reviews", ref("Review"), ratingSummary), 403: R("Forbidden") } },
  },
  "/clients/reviews": {
    get: {
      tags: ["Reviews"], summary: "My reviews as a client (including hidden ones, with the lawyer's reply)", security: secured,
      description: "Consultations still waiting for a review: GET /clients/consultations?status=COMPLETED (canReview = true). Submit with POST /lawyers/{id}/reviews; the lawyer is notified.",
      parameters: [reviewSort, ...pageParams], responses: { 200: page("Reviews", ref("Review")), 403: R("Forbidden") },
    },
  },
  "/lawyers/reviews/{id}/reply": {
    put: {
      tags: ["Reviews"], summary: "Add or edit my public reply to a review (lawyer)", security: secured, parameters: [idParam],
      description: "Only on reviews about you (others answer 404). The client is notified the first time.",
      requestBody: body({ type: "object", required: ["reply"], properties: { reply: str({ minLength: 3, maxLength: 1000 }) } }),
      responses: { 200: ok("Saved", ref("Review")), 403: R("Forbidden"), 404: R("NotFound"), 422: R("ValidationError") },
    },
    delete: { tags: ["Reviews"], summary: "Remove my reply", security: secured, parameters: [idParam], responses: { 204: { description: "Removed" }, 404: R("NotFound") } },
  },
  "/lawyers/reviews/{id}/report": {
    post: {
      tags: ["Reviews"], summary: "Ask admins to check a review about me (lawyer)", security: secured, parameters: [idParam],
      description: "The review stays visible until an admin hides it or dismisses the report (PATCH /admin/reviews/{id}/status). Admins are notified; audit-logged.",
      requestBody: body({ type: "object", required: ["reason"], properties: { reason: str({ minLength: 10, maxLength: 300 }) } }),
      responses: { 200: ok("Reported", { type: "object" }), 404: R("NotFound"), 409: err("Already reported or already hidden"), 422: R("ValidationError") },
    },
  },
  "/reviews/{id}": {
    get: { tags: ["Reviews"], summary: "One published review", parameters: [idParam], responses: { 200: ok("Review", ref("Review")), 404: R("NotFound") } },
  },
  "/admin/reviews": {
    get: { tags: ["Admin - support"], summary: "All reviews", security: secured, parameters: [q("status", { type: "string", enum: ["PUBLISHED", "HIDDEN"] }), q("lawyerId", { type: "integer" }), q("reported", { type: "string", enum: ["true", "false"] }, "true = only reviews with an open report"), reviewSort, ...pageParams], responses: { 200: page("Reviews", ref("Review")) } },
  },
  "/admin/reviews/{id}/status": {
    patch: {
      tags: ["Admin - support"], summary: "Hide or republish a review (recomputes the rating, audit-logged). Sending the current status of a reported review dismisses the report.", security: secured, parameters: [idParam],
      requestBody: body({ type: "object", required: ["status"], properties: { status: str({ enum: ["PUBLISHED", "HIDDEN"] }), reason: str({ maxLength: 300 }) } }),
      responses: { 200: ok("Updated", ref("Review")), 404: R("NotFound"), 409: err("Already in that status") },
    },
  },

  // ---------- complaints ----------
  "/complaints": {
    get: { tags: ["Complaints"], summary: "My complaints (client or lawyer)", security: secured, parameters: [q("status", { type: "string", enum: COMPLAINT_STATUSES }), q("category", { type: "string", enum: CATEGORIES }), q("q", { type: "string" }), ...pageParams], responses: { 200: page("Complaints", ref("Complaint")) } },
    post: {
      tags: ["Complaints"], summary: "File a complaint (10 per hour per user)", security: secured,
      description: "category also accepts the form labels, e.g. \"Payment / Escrow\". Linked consultation/payment must be the caller's own.",
      requestBody: body({ type: "object", required: ["subject", "category", "details"], properties: { subject: str({ minLength: 5, maxLength: 100 }), category: str({ enum: CATEGORIES }), details: str({ minLength: 20, maxLength: 2000 }), relatedConsultationId: { type: "integer" }, relatedPaymentId: { type: "integer" } } }),
      responses: { 201: ok("Filed", ref("Complaint")), 403: err("Admins cannot file complaints"), 404: err("Linked record not found"), 422: R("ValidationError"), 429: err("Too many complaints") },
    },
  },
  "/complaints/{id}": {
    get: { tags: ["Complaints"], summary: "One of my complaints, with replies", security: secured, parameters: [idParam], responses: { 200: ok("Complaint", ref("Complaint")), 404: R("NotFound") } },
  },
  "/admin/complaints": {
    get: { tags: ["Admin - support"], summary: "All complaints (meta.counts per status)", security: secured, parameters: [q("status", { type: "string", enum: COMPLAINT_STATUSES }), q("category", { type: "string", enum: CATEGORIES }), q("q", { type: "string", description: "Subject, ref, author name or email" }), ...pageParams], responses: { 200: page("Complaints", ref("Complaint")) } },
  },
  "/admin/complaints/{id}": {
    get: { tags: ["Admin - support"], summary: "Complaint detail", security: secured, parameters: [idParam], responses: { 200: ok("Complaint", ref("Complaint")), 404: R("NotFound") } },
  },
  "/admin/complaints/{id}/status": {
    patch: {
      tags: ["Admin - support"], summary: "Change status and/or handler team (audit-logged, author notified)", security: secured, parameters: [idParam],
      description: "OPEN → IN_REVIEW/RESOLVED/REJECTED; IN_REVIEW → RESOLVED/REJECTED; RESOLVED/REJECTED → IN_REVIEW (reopen).",
      requestBody: body({ type: "object", required: ["status"], properties: { status: str({ enum: COMPLAINT_STATUSES }), handlerTeam: str({ nullable: true, enum: ["SUPPORT", "TECH", "PAYMENTS", "LEGAL_REVIEW"] }) } }),
      responses: { 200: ok("Updated", ref("Complaint")), 404: R("NotFound"), 409: err("Move not allowed") },
    },
  },
  "/admin/complaints/{id}/response": {
    post: {
      tags: ["Admin - support"], summary: "Reply to the author (an OPEN complaint moves to IN_REVIEW)", security: secured, parameters: [idParam],
      requestBody: body({ type: "object", required: ["message"], properties: { message: str({ minLength: 5, maxLength: 2000 }) } }),
      responses: { 201: ok("Reply saved", ref("Complaint")), 404: R("NotFound") },
    },
  },

  // ---------- notifications ----------
  "/notifications": {
    get: { tags: ["Notifications"], summary: "My notifications (meta.unreadCount)", security: secured, parameters: [q("unread", { type: "string", enum: ["true", "false"] }), ...pageParams], responses: { 200: page("Notifications", ref("Notification"), { unreadCount: { type: "integer" } }), 401: R("Unauthorized") } },
  },
  "/notifications/read-all": {
    patch: { tags: ["Notifications"], summary: "Mark all as read", security: secured, responses: { 200: ok("Done", { type: "object", properties: { updated: { type: "integer" } } }) } },
  },
  "/notifications/{id}": {
    get: { tags: ["Notifications"], summary: "One notification", security: secured, parameters: [idParam], responses: { 200: ok("Notification", ref("Notification")), 404: R("NotFound") } },
    delete: { tags: ["Notifications"], summary: "Delete a notification", security: secured, parameters: [idParam], responses: { 204: noContent, 404: R("NotFound") } },
  },
  "/notifications/{id}/read": {
    patch: { tags: ["Notifications"], summary: "Mark as read", security: secured, parameters: [idParam], responses: { 200: ok("Notification", ref("Notification")), 404: R("NotFound") } },
  },

  // ---------- FAQ ----------
  "/faqs": {
    get: { tags: ["FAQ & contact"], summary: "Published FAQ entries in display order", parameters: [q("category", { type: "string" })], responses: { 200: ok("FAQ", { type: "array", items: ref("Faq") }) } },
  },
  "/faqs/{id}": {
    get: { tags: ["FAQ & contact"], summary: "One published FAQ entry", parameters: [idParam], responses: { 200: ok("FAQ", ref("Faq")), 404: R("NotFound") } },
  },
  "/admin/faqs": {
    get: { tags: ["Admin - support"], summary: "All FAQ entries, including unpublished", security: secured, responses: { 200: ok("FAQ", { type: "array", items: ref("Faq") }) } },
    post: { tags: ["Admin - support"], summary: "Create an FAQ entry (audit-logged)", security: secured, requestBody: body(faqBody), responses: { 201: ok("Created", ref("Faq")), 422: R("ValidationError") } },
  },
  "/admin/faqs/{id}": {
    patch: { tags: ["Admin - support"], summary: "Edit an FAQ entry (any subset of fields, audit-logged)", security: secured, parameters: [idParam], requestBody: body({ ...faqBody, required: [] }), responses: { 200: ok("Updated", ref("Faq")), 404: R("NotFound"), 422: R("ValidationError") } },
    delete: { tags: ["Admin - support"], summary: "Delete an FAQ entry (audit-logged)", security: secured, parameters: [idParam], responses: { 204: noContent, 404: R("NotFound") } },
  },

  // ---------- contact ----------
  "/contact": {
    post: {
      tags: ["FAQ & contact"], summary: "Send a message to the team (no login needed; 20 per hour per IP)",
      description: "If a valid Bearer token is sent the message is linked to that user; an invalid token is ignored.",
      requestBody: body({ type: "object", required: ["fullName", "email", "message"], properties: { fullName: str(), email: str({ format: "email" }), message: str({ minLength: 10, maxLength: 2000 }) } }),
      responses: { 201: ok("Received", { type: "object", properties: { id: { type: "integer" }, createdAt: str({ format: "date-time" }) } }), 422: R("ValidationError"), 429: err("Too many submissions") },
    },
  },
  "/admin/contact-messages": {
    get: { tags: ["Admin - support"], summary: "Contact inbox (meta.newCount)", security: secured, parameters: [q("status", { type: "string", enum: ["NEW", "READ", "ANSWERED"] }), q("q", { type: "string" }), ...pageParams], responses: { 200: page("Messages", ref("ContactMessage"), { newCount: { type: "integer" } }) } },
  },
  "/admin/contact-messages/{id}": {
    get: { tags: ["Admin - support"], summary: "One message", security: secured, parameters: [idParam], responses: { 200: ok("Message", ref("ContactMessage")), 404: R("NotFound") } },
    patch: { tags: ["Admin - support"], summary: "Set status (audit-logged)", security: secured, parameters: [idParam], requestBody: body({ type: "object", required: ["status"], properties: { status: str({ enum: ["NEW", "READ", "ANSWERED"] }) } }), responses: { 200: ok("Updated", ref("ContactMessage")), 404: R("NotFound"), 409: err("Already in that status") } },
  },

  // ---------- audit ----------
  "/admin/audit-logs": {
    get: {
      tags: ["Admin - support"], summary: "Audit log (read-only, newest first)", security: secured,
      parameters: [
        q("action", { type: "string" }, "\"review.hide\" exactly, or \"review\" for every review.* action"), q("entityType", { type: "string" }), q("entityId", { type: "string" }),
        q("actorId", { type: "integer" }), q("from", { type: "string", format: "date-time" }), q("to", { type: "string", format: "date-time" }),
        q("page", { type: "integer", default: 1 }), q("limit", { type: "integer", default: 50, maximum: 100 }),
      ],
      responses: { 200: page("Entries", ref("AuditLog")), 403: R("Forbidden") },
    },
  },
};

const tags = [{ name: "Reviews" }, { name: "Complaints" }, { name: "Notifications" }, { name: "FAQ & contact" }, { name: "Admin - support" }];

module.exports = { schemas, paths, tags };
