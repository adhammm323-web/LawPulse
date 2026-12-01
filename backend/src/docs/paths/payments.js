/* OpenAPI paths: payments, webhook, escrow. */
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
const paymentIdParam = { name: "paymentId", in: "path", required: true, schema: { type: "integer" } };
const q = (name, schema, description) => ({ name, in: "query", schema, description });
const pageParams = [q("page", { type: "integer", default: 1 }), q("limit", { type: "integer", default: 20, maximum: 100 })];
const body = (schema) => ({ required: true, content: json(schema) });
const str = (extra = {}) => ({ type: "string", ...extra });
const amount = str({ example: "750.00", description: "Decimal as a string" });
const STATUSES = ["PENDING", "SUCCEEDED", "FAILED", "REFUNDED"];

const schemas = {
  Payment: {
    type: "object",
    properties: {
      id: { type: "integer" }, ref: str({ example: "LP-PAY-1004" }), status: str({ enum: STATUSES }), amount, currency: str({ example: "EGP" }),
      purpose: str({ enum: ["CONSULTATION", "SUBSCRIPTION"] }), provider: str({ example: "demo" }),
      escrow: str({ enum: ["NONE", "HELD", "RELEASED", "REFUNDED"] }), failureReason: str({ nullable: true }),
      succeededAt: str({ format: "date-time", nullable: true }), createdAt: str({ format: "date-time" }),
      consultation: { type: "object", nullable: true }, client: { type: "object" }, lawyer: { type: "object" },
      nextAction: { type: "object", nullable: true, description: "What the client does next (demo: POST to the demo-confirm url)" },
      providerPaymentId: str({ description: "Admin only" }), ledger: { type: "array", description: "Admin only", items: { type: "object" } },
    },
  },
  EscrowBalance: {
    type: "object",
    properties: { currency: str(), held: amount, available: amount, released: amount, refunded: amount, paidOut: amount },
  },
  EscrowTransaction: {
    type: "object",
    properties: {
      id: { type: "integer" }, type: str({ enum: ["HOLD", "RELEASE", "REFUND", "PAYOUT"] }), amount, currency: str(), note: str({ nullable: true }), createdAt: str({ format: "date-time" }),
      payment: { type: "object", nullable: true, properties: { id: { type: "integer" }, ref: str(), consultationId: { type: "integer" }, client: str() } },
      lawyer: { type: "object", properties: { id: { type: "integer" }, fullName: str() } },
    },
  },
};

const paths = {
  "/payments": {
    post: {
      tags: ["Payments & escrow"], summary: "Start checkout for an ACCEPTED consultation (client)", security: secured,
      description: "The amount is the lawyer's fee, set by the server. Send a unique `Idempotency-Key` per attempt; repeating it returns the same payment (200). "
        + "While a checkout is PENDING, a new one for the same consultation returns it. Answers 503 when no payment provider is configured.",
      parameters: [{ name: "Idempotency-Key", in: "header", required: true, schema: str({ pattern: "^[A-Za-z0-9_-]{8,80}$" }) }],
      requestBody: body({ type: "object", required: ["consultationId"], properties: { consultationId: { type: "integer" } } }),
      responses: {
        201: ok("Checkout created", ref("Payment")), 200: ok("Existing checkout returned", ref("Payment")), 403: R("Forbidden"), 404: R("NotFound"),
        409: err("Not accepted, no fee, or already paid"), 422: err("Missing/invalid Idempotency-Key or key reused for another consultation"), 503: err("Payments not configured"),
      },
    },
    get: { tags: ["Payments & escrow"], summary: "My payments (client: paid by me; lawyer: paid to me)", security: secured, parameters: [q("status", { type: "string", enum: STATUSES }), ...pageParams], responses: { 200: page("Payments", ref("Payment")) } },
  },
  "/payments/{id}": {
    get: { tags: ["Payments & escrow"], summary: "One of my payments", security: secured, parameters: [idParam], responses: { 200: ok("Payment", ref("Payment")), 404: R("NotFound") } },
  },
  "/payments/{id}/demo-confirm": {
    post: {
      tags: ["Payments & escrow"], summary: "Demo provider only: simulate the provider's result (never in production)", security: secured, parameters: [idParam],
      requestBody: { content: json({ type: "object", properties: { outcome: str({ enum: ["succeeded", "failed"], default: "succeeded" }) } }) },
      responses: { 200: ok("Processed", ref("Payment")), 404: R("NotFound"), 409: err("Not pending") },
    },
  },
  "/payments/webhook/{provider}": {
    post: {
      tags: ["Payments & escrow"], summary: "Provider webhook (signature-verified; the only way a payment succeeds)",
      description: "Header `X-LawPulse-Signature: t=<unix>,v1=<hex HMAC-SHA256 of \"<t>.<raw body>\" with PAYMENT_WEBHOOK_SECRET>`; older than 5 minutes is refused. "
        + "Each event id is processed once (redeliveries answer `duplicate`). Events: `payment.succeeded` (amount and currency must match), `payment.failed`.",
      parameters: [{ name: "provider", in: "path", required: true, schema: str({ enum: ["demo"] }) }, { name: "X-LawPulse-Signature", in: "header", required: true, schema: str() }],
      requestBody: body({ type: "object", required: ["id", "type", "data"], properties: { id: str(), type: str({ enum: ["payment.succeeded", "payment.failed"] }), data: { type: "object", properties: { providerPaymentId: str(), amount, currency: str(), failureReason: str() } } } }),
      responses: { 200: ok("Handled", { type: "object", properties: { result: str({ enum: ["succeeded", "failed", "rejected", "ignored", "duplicate"] }) } }), 400: err("Bad signature or payload"), 404: err("Provider not configured") },
    },
  },
  "/escrow/balance": {
    get: { tags: ["Payments & escrow"], summary: "My escrow balance (lawyer)", security: secured, responses: { 200: ok("Balance", { type: "object", properties: { balances: { type: "array", items: ref("EscrowBalance") } } }), 403: R("Forbidden") } },
  },
  "/escrow/transactions": {
    get: {
      tags: ["Payments & escrow"], summary: "Escrow ledger (lawyer: own rows only; admin: all, ?lawyerId)", security: secured,
      parameters: [q("type", { type: "string", enum: ["HOLD", "RELEASE", "REFUND", "PAYOUT"] }), q("lawyerId", { type: "integer" }, "Admin only; ignored for lawyers"), ...pageParams],
      responses: { 200: page("Ledger", ref("EscrowTransaction")) },
    },
  },
  "/escrow/{paymentId}/release": {
    post: {
      tags: ["Admin - payments"], summary: "Release held money to the lawyer (audit-logged)", security: secured, parameters: [paymentIdParam],
      description: "Needs a SUCCEEDED payment still HELD, a COMPLETED consultation, and no OPEN/IN_REVIEW complaint linked to the payment.",
      requestBody: { content: json({ type: "object", properties: { note: str({ maxLength: 300 }) } }) },
      responses: { 200: ok("Released", ref("Payment")), 403: R("Forbidden"), 404: R("NotFound"), 409: err("Not held, already released/refunded, not completed, or open complaint") },
    },
  },
  "/escrow/{paymentId}/refund": {
    post: {
      tags: ["Admin - payments"], summary: "Refund held money to the client (audit-logged)", security: secured, parameters: [paymentIdParam],
      requestBody: body({ type: "object", required: ["reason"], properties: { reason: str({ minLength: 5, maxLength: 300 }) } }),
      responses: { 200: ok("Refunded", ref("Payment")), 404: R("NotFound"), 409: err("Not held or already released/refunded"), 503: err("Provider not available") },
    },
  },
  "/admin/payments": {
    get: {
      tags: ["Admin - payments"], summary: "All payments (meta.heldInEscrow)", security: secured,
      parameters: [q("status", { type: "string", enum: STATUSES }), q("escrow", { type: "string", enum: ["HELD", "RELEASED", "REFUNDED"] }), q("lawyerId", { type: "integer" }), q("clientId", { type: "integer" }), q("q", { type: "string", description: "Ref, client or lawyer name" }), ...pageParams],
      responses: { 200: page("Payments", ref("Payment"), { heldInEscrow: { type: "object", properties: { count: { type: "integer" }, amount } } }) },
    },
  },
  "/admin/payments/{id}": {
    get: { tags: ["Admin - payments"], summary: "Payment with its escrow ledger", security: secured, parameters: [idParam], responses: { 200: ok("Payment", ref("Payment")), 404: R("NotFound") } },
  },
};

module.exports = { schemas, paths, tags: [{ name: "Payments & escrow" }, { name: "Admin - payments" }] };
