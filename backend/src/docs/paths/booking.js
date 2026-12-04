/* OpenAPI paths: availability, consultations, cases, appointments, schedule, dashboards. */
"use strict";

const json = (schema) => ({ "application/json": { schema } });
const ref = (name) => ({ $ref: `#/components/schemas/${name}` });
const err = (desc) => ({ description: desc, content: json(ref("Error")) });
const ok = (desc, data) => ({ description: desc, content: json({ type: "object", properties: { success: { type: "boolean" }, message: { type: "string" }, data } }) });
const page = (desc, item) => ({ description: desc, content: json({ type: "object", properties: { success: { type: "boolean" }, data: { type: "array", items: item }, meta: ref("PaginationMeta") } }) });
const secured = [{ bearerAuth: [] }];
const R = (n) => ({ $ref: `#/components/responses/${n}` });
const idParam = { name: "id", in: "path", required: true, schema: { type: "integer" } };
const q = (name, schema, description) => ({ name, in: "query", schema, description });
const pageParams = [q("page", { type: "integer", default: 1 }), q("limit", { type: "integer", default: 20, maximum: 100 })];
const body = (schema) => ({ required: true, content: json(schema) });
const iso = { type: "string", format: "date-time", example: "2026-12-01T10:00:00+02:00", description: "ISO 8601 with offset or Z" };
const person = { type: "object", properties: { id: { type: "integer" }, fullName: { type: "string" } } };

const schemas = {
  Availability: {
    type: "object",
    properties: {
      timezone: { type: "string", example: "Africa/Cairo" },
      consultationMinutes: { type: "integer", example: 60 },
      slots: { type: "array", items: { type: "object", properties: { weekday: { type: "integer", description: "0 = Sunday" }, day: { type: "string" }, startTime: { type: "string", example: "10:00" }, endTime: { type: "string", example: "16:00" } } } },
    },
  },
  Consultation: {
    type: "object",
    properties: {
      id: { type: "integer" },
      status: { type: "string", enum: ["PENDING", "ACCEPTED", "REJECTED", "CANCELLED", "COMPLETED"] },
      issueType: { type: "string", enum: ["CRIMINAL", "FAMILY", "BUSINESS", "CONTRACT_REVIEW"] }, issueLabel: { type: "string" },
      subject: { type: "string", nullable: true, description: "null only on requests made before subjects existed" },
      mode: { type: "string", enum: ["ONLINE", "IN_PERSON"] }, requestedStart: { type: "string", format: "date-time" }, requestedEnd: { type: "string", format: "date-time" },
      description: { type: "string" }, responseNote: { type: "string", nullable: true }, cancelReason: { type: "string", nullable: true },
      isExpired: { type: "boolean", description: "PENDING and the time has passed" },
      client: {
        type: "object",
        description: "email and phone are null for a lawyer until they accept the request",
        properties: { id: { type: "integer" }, fullName: { type: "string" }, city: { type: "string", nullable: true }, email: { type: "string", nullable: true }, phone: { type: "string", nullable: true } },
      },
      lawyer: { type: "object", properties: { id: { type: "integer" }, fullName: { type: "string" }, title: { type: "string" } } },
      documents: { type: "array", description: "Files attached to this consultation (download with GET /documents/{id}/download)", items: { type: "object", properties: { id: { type: "integer" }, originalName: { type: "string" }, mimeType: { type: "string" }, sizeBytes: { type: "integer" }, uploadedByClient: { type: "boolean" }, createdAt: { type: "string", format: "date-time" } } } },
      caseId: { type: "integer", nullable: true }, canReview: { type: "boolean" },
    },
  },
  Case: {
    type: "object",
    properties: {
      id: { type: "integer" }, title: { type: "string" }, status: { type: "string", enum: ["OPEN", "IN_PROGRESS", "UNDER_REVIEW", "CLOSED"] },
      nextAction: { type: "string", nullable: true }, dueDate: { type: "string", format: "date", nullable: true }, closedAt: { type: "string", format: "date-time", nullable: true },
      consultationId: { type: "integer", nullable: true }, client: person, lawyer: person,
    },
  },
  Appointment: {
    type: "object",
    properties: {
      id: { type: "integer" }, label: { type: "string" }, startsAt: { type: "string", format: "date-time" }, endsAt: { type: "string", format: "date-time" },
      mode: { type: "string" }, status: { type: "string", enum: ["SCHEDULED", "COMPLETED", "CANCELLED", "NO_SHOW"] }, cancelReason: { type: "string", nullable: true },
      caseId: { type: "integer", nullable: true }, caseTitle: { type: "string", nullable: true }, consultationId: { type: "integer", nullable: true }, client: person, lawyer: person,
    },
  },
};

const statusFilter = (values) => q("status", { type: "string", enum: values });
const CONSULTATION_STATUSES = ["PENDING", "ACCEPTED", "REJECTED", "CANCELLED", "COMPLETED"];

const paths = {
  "/lawyers/availability": {
    get: { tags: ["Lawyer work"], summary: "Own weekly availability", security: secured, responses: { 200: ok("Availability", ref("Availability")) } },
    put: {
      tags: ["Lawyer work"], summary: "Replace the whole week", security: secured,
      description: "Times are local (APP_TIMEZONE). Windows on the same day may not overlap and must be at least one consultation long. Use \"24:00\" for midnight.",
      requestBody: body({ type: "object", required: ["slots"], properties: { slots: { type: "array", maxItems: 28, items: { type: "object", properties: { weekday: { type: "integer", minimum: 0, maximum: 6 }, startTime: { type: "string" }, endTime: { type: "string" } } } } } }),
      responses: { 200: ok("Saved", ref("Availability")), 422: err("Invalid windows") },
    },
  },
  "/lawyers/dashboard": {
    get: { tags: ["Lawyer work"], summary: "Dashboard numbers (any lawyer)", security: secured, responses: { 200: ok("Dashboard", { type: "object" }) } },
  },
  "/lawyers/consultations": {
    get: { tags: ["Lawyer work"], summary: "Requests addressed to me (approved lawyers)", security: secured, parameters: [statusFilter(CONSULTATION_STATUSES), ...pageParams], responses: { 200: page("Consultations", ref("Consultation")), 403: err("Not a lawyer or not approved") } },
  },
  "/lawyers/consultations/{id}": {
    get: { tags: ["Lawyer work"], summary: "One of my consultations", security: secured, parameters: [idParam], responses: { 200: ok("Consultation", ref("Consultation")), 404: R("NotFound") } },
  },
  "/lawyers/consultations/{id}/respond": {
    patch: {
      tags: ["Lawyer work"], summary: "Accept or reject a PENDING request", security: secured, parameters: [idParam],
      description: "ACCEPT (before the requested time) creates a case (IN_PROGRESS) and an appointment; refused with 409 if the time is already booked.",
      requestBody: body({ type: "object", required: ["decision"], properties: { decision: { type: "string", enum: ["ACCEPT", "REJECT"] }, note: { type: "string", maxLength: 500 } } }),
      responses: { 200: ok("Updated", ref("Consultation")), 404: R("NotFound"), 409: err("Already handled, time passed, or double booking") },
    },
  },
  "/lawyers/consultations/{id}/cancel": {
    patch: {
      tags: ["Lawyer work"], summary: "Cancel an ACCEPTED consultation before it starts (reason required)", security: secured, parameters: [idParam],
      description: "Closes the case, cancels the appointment, notifies the client, and tells admins if it was paid (refunds are decided by an admin). Pending requests are declined with /respond instead. Audit-logged.",
      requestBody: body({ type: "object", required: ["reason"], properties: { reason: { type: "string", minLength: 5, maxLength: 300 } } }),
      responses: { 200: ok("Cancelled", ref("Consultation")), 404: err("Not your consultation"), 409: err("Not accepted, or already started"), 422: err("Missing reason") },
    },
  },
  "/lawyers/consultations/{id}/complete": {
    patch: { tags: ["Lawyer work"], summary: "Mark an ACCEPTED consultation as COMPLETED (after it started)", security: secured, parameters: [idParam], responses: { 200: ok("Completed", ref("Consultation")), 409: err("Not accepted or not started") } },
  },
  "/lawyers/cases": {
    get: { tags: ["Lawyer work"], summary: "My cases (meta.counts has totals per status)", security: secured, parameters: [statusFilter(["OPEN", "IN_PROGRESS", "UNDER_REVIEW", "CLOSED"]), ...pageParams], responses: { 200: page("Cases", ref("Case")) } },
  },
  "/lawyers/cases/{id}": {
    get: { tags: ["Lawyer work"], summary: "Case detail with updates and appointments", security: secured, parameters: [idParam], responses: { 200: ok("Case", ref("Case")), 404: R("NotFound") } },
  },
  "/lawyers/cases/{id}/updates": {
    post: {
      tags: ["Lawyer work"], summary: "Add a case note; optionally book the next appointment", security: secured, parameters: [idParam],
      requestBody: body({
        type: "object", required: ["note"],
        properties: {
          note: { type: "string", minLength: 10, maxLength: 1000 }, visibleToClient: { type: "boolean", default: true }, nextAction: { type: "string" },
          nextAppointment: { type: "object", properties: { startsAt: iso, durationMinutes: { type: "integer", default: 60 }, mode: { type: "string", enum: ["ONLINE", "IN_PERSON"] }, label: { type: "string" } } },
        },
      }),
      responses: { 201: ok("Saved", { type: "object" }), 409: err("Case closed or time already booked"), 422: err("Validation failed") },
    },
  },
  "/lawyers/schedule": {
    get: { tags: ["Lawyer work"], summary: "Today's and upcoming SCHEDULED appointments", security: secured, parameters: [q("days", { type: "integer", default: 7, maximum: 60 })], responses: { 200: ok("Schedule", { type: "object", properties: { timezone: { type: "string" }, today: { type: "array", items: ref("Appointment") }, upcoming: { type: "array", items: ref("Appointment") } } }) } },
  },
  "/clients/dashboard": {
    get: { tags: ["Clients"], summary: "Dashboard numbers, next appointment, recent consultations", security: secured, responses: { 200: ok("Dashboard", { type: "object" }) } },
  },
  "/clients/cases": {
    get: { tags: ["Clients"], summary: "My cases (meta.counts has totals per status). Detail with the lawyer's updates: GET /cases/{id}", security: secured, parameters: [statusFilter(["OPEN", "IN_PROGRESS", "UNDER_REVIEW", "CLOSED"]), ...pageParams], responses: { 200: page("Cases", ref("Case")) } },
  },
  "/clients/consultations": {
    get: { tags: ["Clients"], summary: "My consultations", security: secured, parameters: [statusFilter(CONSULTATION_STATUSES), ...pageParams], responses: { 200: page("Consultations", ref("Consultation")) } },
    post: {
      tags: ["Clients"], summary: "Request a consultation", security: secured,
      description: "The client is taken from the access token, never from the body. The lawyer must be approved, active and available at that time (weekly availability, no other appointment). At least 1 hour and at most 90 days ahead. One PENDING request per lawyer. Only that lawyer is notified. Attach files afterwards with POST /clients/documents (consultationId).",
      requestBody: body({
        type: "object", required: ["lawyerId", "issueType", "subject", "requestedStart", "description"],
        properties: {
          lawyerId: { type: "integer" }, issueType: { type: "string", enum: ["CRIMINAL", "FAMILY", "BUSINESS", "CONTRACT_REVIEW"], description: "\"Contract Review\" is also accepted" },
          subject: { type: "string", minLength: 5, maxLength: 120, example: "Supplier agreement review" },
          mode: { type: "string", enum: ["ONLINE", "IN_PERSON"], default: "ONLINE" }, requestedStart: iso, description: { type: "string", minLength: 20, maxLength: 500 },
        },
      }),
      responses: { 201: ok("Created", ref("Consultation")), 404: err("Lawyer not found / not approved"), 409: err("Duplicate request, no availability, or time booked"), 422: err("Invalid time, mode or fields") },
    },
  },
  "/clients/consultations/{id}": {
    get: { tags: ["Clients"], summary: "One of my consultations", security: secured, parameters: [idParam], responses: { 200: ok("Consultation", ref("Consultation")), 404: R("NotFound") } },
  },
  "/clients/consultations/{id}/cancel": {
    patch: {
      tags: ["Clients"], summary: "Cancel a PENDING or ACCEPTED consultation before it starts", security: secured, parameters: [idParam],
      description: "Also cancels its appointment and closes its case.",
      requestBody: { content: json({ type: "object", properties: { reason: { type: "string", maxLength: 300 } } }) },
      responses: { 200: ok("Cancelled", ref("Consultation")), 404: R("NotFound"), 409: err("Wrong status or already started") },
    },
  },
  "/cases/{id}": {
    get: { tags: ["Cases & appointments"], summary: "Case detail (client: own, lawyer: assigned, admin). Clients see only public updates.", security: secured, parameters: [idParam], responses: { 200: ok("Case", ref("Case")), 404: R("NotFound") } },
  },
  "/cases/{id}/status": {
    patch: {
      tags: ["Cases & appointments"], summary: "Change case status (assigned lawyer)", security: secured, parameters: [idParam],
      description: "OPEN → IN_PROGRESS|CLOSED; IN_PROGRESS → UNDER_REVIEW|CLOSED; UNDER_REVIEW → IN_PROGRESS|CLOSED; CLOSED is final. Closing cancels future appointments.",
      requestBody: body({ type: "object", required: ["status"], properties: { status: { type: "string", enum: ["OPEN", "IN_PROGRESS", "UNDER_REVIEW", "CLOSED"] } } }),
      responses: { 200: ok("Updated", ref("Case")), 403: R("Forbidden"), 404: R("NotFound"), 409: err("Transition not allowed") },
    },
  },
  "/appointments": {
    get: { tags: ["Cases & appointments"], summary: "My appointments (default: upcoming)", security: secured, parameters: [q("from", iso), q("to", iso), statusFilter(["SCHEDULED", "COMPLETED", "CANCELLED", "NO_SHOW"]), ...pageParams], responses: { 200: page("Appointments", ref("Appointment")) } },
    post: {
      tags: ["Cases & appointments"], summary: "Schedule an appointment (approved lawyer)", security: secured,
      requestBody: body({ type: "object", required: ["startsAt"], properties: { caseId: { type: "integer" }, consultationId: { type: "integer" }, startsAt: iso, durationMinutes: { type: "integer", default: 60 }, mode: { type: "string" }, label: { type: "string" } }, description: "Exactly one of caseId / consultationId" }),
      responses: { 201: ok("Created", ref("Appointment")), 403: R("Forbidden"), 404: R("NotFound"), 409: err("Overlap or closed case"), 422: err("Validation failed") },
    },
  },
  "/appointments/{id}": {
    get: { tags: ["Cases & appointments"], summary: "One appointment (participant or admin)", security: secured, parameters: [idParam], responses: { 200: ok("Appointment", ref("Appointment")), 404: R("NotFound") } },
    patch: {
      tags: ["Cases & appointments"], summary: "Reschedule, or mark COMPLETED / NO_SHOW after the start (lawyer)", security: secured, parameters: [idParam],
      requestBody: body({ type: "object", properties: { startsAt: iso, durationMinutes: { type: "integer" }, mode: { type: "string" }, label: { type: "string" }, status: { type: "string", enum: ["COMPLETED", "NO_SHOW"] } } }),
      responses: { 200: ok("Updated", ref("Appointment")), 409: err("Wrong status, overlap, or timing"), 422: err("Validation failed") },
    },
    delete: { tags: ["Cases & appointments"], summary: "Cancel (participant, before the start)", security: secured, parameters: [idParam, q("reason", { type: "string" })], responses: { 204: { description: "Cancelled" }, 404: R("NotFound"), 409: err("Already started or not scheduled") } },
  },
};

module.exports = { schemas, paths, tags: [{ name: "Lawyer work" }, { name: "Cases & appointments" }] };
