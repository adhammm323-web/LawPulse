/* Payment provider adapters.

   Every adapter has the same shape:
     name                              string stored in payments.provider
     createCheckout(payment)        -> { providerPaymentId, nextAction }
     refund(payment, { reason })    -> { providerRefundId }
     verifyWebhook(rawBody, headers) -> true / false

   Only "demo" exists today: a local test double, refused in production by config/environment.js.
   No real provider (Paymob, Stripe, Fawry, ...) is wired in yet because none has been chosen and
   no credentials exist; with PAYMENT_PROVIDER=none, checkout and refunds answer 503. */
"use strict";

const crypto = require("crypto");
const env = require("../../config/environment");
const ApiError = require("../../utils/ApiError");

const SIGNATURE_HEADER = "x-lawpulse-signature";
const TOLERANCE_SECONDS = 300; // reject signed payloads older than 5 minutes (replay protection)

/** "t=<unix seconds>,v1=<hex HMAC-SHA256 of `${t}.${rawBody}`>" */
function sign(rawBody, secret, t = Math.floor(Date.now() / 1000)) {
  const mac = crypto.createHmac("sha256", secret).update(`${t}.${rawBody}`).digest("hex");
  return `t=${t},v1=${mac}`;
}

function verifySignature(rawBody, header, secret) {
  if (!rawBody || !header || !secret) return false;
  const parts = Object.fromEntries(String(header).split(",").map((p) => p.trim().split("=", 2)));
  const t = Number(parts.t);
  if (!Number.isInteger(t) || !/^[0-9a-f]{64}$/.test(parts.v1 || "")) return false;
  if (Math.abs(Math.floor(Date.now() / 1000) - t) > TOLERANCE_SECONDS) return false;
  const expected = crypto.createHmac("sha256", secret).update(`${t}.${rawBody}`).digest();
  return crypto.timingSafeEqual(expected, Buffer.from(parts.v1, "hex"));
}

const demo = {
  name: "demo",
  async createCheckout(payment) {
    return {
      providerPaymentId: "demo_" + crypto.randomBytes(12).toString("hex"),
      // The demo provider has no hosted page; the client confirms through a dev-only endpoint
      // that produces the same event a real provider webhook would.
      nextAction: { type: "demo_confirm", method: "POST", url: `/api/v1/payments/${payment.id}/demo-confirm` },
    };
  },
  async refund(payment) {
    return { providerRefundId: "demo_rf_" + payment.id };
  },
  verifyWebhook(rawBody, headers) {
    return verifySignature(rawBody, headers[SIGNATURE_HEADER], env.PAYMENT_WEBHOOK_SECRET);
  },
};

const ADAPTERS = { demo };

/** The configured provider for new checkouts, or 503. */
function current() {
  const adapter = ADAPTERS[env.PAYMENT_PROVIDER];
  if (!adapter) throw new ApiError(503, "Online payments are not available yet.");
  return adapter;
}

/** The adapter for an existing payment's provider (refunds), or 503. */
function forPayment(payment) {
  const adapter = ADAPTERS[payment.provider];
  if (!adapter || (adapter.name === "demo" && env.isProduction)) {
    throw new ApiError(503, `The payment provider "${payment.provider}" is not available.`);
  }
  return adapter;
}

/** The adapter receiving webhooks at /payments/webhook/:provider; only the configured one. */
function forWebhook(name) {
  return env.PAYMENT_PROVIDER === name ? ADAPTERS[name] : null;
}

module.exports = { current, forPayment, forWebhook, sign, verifySignature, SIGNATURE_HEADER };
