/* Payments and escrow.

   Money flow (amounts are DECIMAL(12,2); the API returns them as strings like "750.00"):
     1. Client starts checkout for an ACCEPTED consultation. The amount is the lawyer's fee, decided by
        the server. Payment = PENDING. An Idempotency-Key header makes retries safe.
     2. Only a signature-verified provider webhook can mark it SUCCEEDED. That writes a HOLD row in the
        escrow ledger in the same transaction. Each webhook event id is processed once.
     3. An admin then either RELEASEs the held money to the lawyer (consultation COMPLETED, no open
        complaint about the payment) or REFUNDs it to the client (payment -> REFUNDED).
   The ledger is append-only and unique on (paymentId, type), and every escrow action locks the
   payment row first, so a payment can never be both released and refunded, or either one twice. */
"use strict";

const { z } = require("zod");
const { Prisma } = require("@prisma/client");
const prisma = require("../../config/database");
const ApiError = require("../../utils/ApiError");
const { buildMeta } = require("../../utils/pagination");
const { audit } = require("../../services/audit");
const { notify, notifyAdmins } = require("../../services/notify");
const providers = require("../../services/payments");

const money = (d) => (d === null || d === undefined ? null : new Prisma.Decimal(d).toFixed(2));
const ZERO = new Prisma.Decimal(0);

const PAYMENT_INCLUDE = {
  client: { select: { userId: true, user: { select: { fullName: true } } } },
  lawyer: { select: { userId: true, title: true, user: { select: { fullName: true } } } },
  consultation: { select: { id: true, status: true, issueType: true, requestedStart: true } },
  escrowTransactions: { select: { id: true, type: true, amount: true, createdAt: true, note: true }, orderBy: { id: "asc" } },
  complaints: { where: { status: { in: ["OPEN", "IN_REVIEW"] } }, select: { id: true, ref: true } },
};

function escrowState(p) {
  const types = new Set(p.escrowTransactions.map((t) => t.type));
  if (types.has("REFUND")) return "REFUNDED";
  if (types.has("RELEASE")) return "RELEASED";
  if (types.has("HOLD")) return "HELD";
  return "NONE";
}

function toDto(p, { asAdmin = false } = {}) {
  const dto = {
    id: p.id,
    ref: p.ref,
    status: p.status,
    amount: money(p.amount),
    currency: p.currency,
    purpose: p.purpose,
    provider: p.provider,
    escrow: escrowState(p),
    failureReason: p.failureReason,
    succeededAt: p.succeededAt,
    createdAt: p.createdAt,
    consultation: p.consultation ? { id: p.consultation.id, status: p.consultation.status, issueType: p.consultation.issueType, requestedStart: p.consultation.requestedStart } : null,
    client: { id: p.client.userId, fullName: p.client.user.fullName },
    lawyer: { id: p.lawyer.userId, fullName: p.lawyer.user.fullName, title: p.lawyer.title },
  };
  if (asAdmin) {
    dto.openComplaint = p.complaints?.[0] ? { id: p.complaints[0].id, ref: p.complaints[0].ref } : null;
    dto.providerPaymentId = p.providerPaymentId;
    dto.ledger = p.escrowTransactions.map((t) => ({ id: t.id, type: t.type, amount: money(t.amount), note: t.note, createdAt: t.createdAt }));
  }
  return dto;
}

const load = (tx, id) => tx.payment.findUnique({ where: { id }, include: PAYMENT_INCLUDE });
const lockPayment = (tx, id) => tx.$queryRaw`SELECT id FROM payments WHERE id = ${id} FOR UPDATE`;

// ---------------------------------------------------------------------------
// Checkout (client)

async function checkout(user, { consultationId }, idempotencyKey) {
  const provider = providers.current();

  // Same key again: return what the first request created (or refuse if it was for something else).
  const replay = await prisma.payment.findUnique({ where: { clientId_idempotencyKey: { clientId: user.id, idempotencyKey } }, include: PAYMENT_INCLUDE });
  if (replay) {
    if (replay.consultationId !== consultationId) throw new ApiError(422, "This Idempotency-Key was already used for a different payment.");
    return { payment: replay, created: false };
  }

  let payment;
  try {
    payment = await prisma.$transaction(async (tx) => {
      // Serialises checkouts for the same consultation (two tabs, double clicks).
      const locked = await tx.$queryRaw`SELECT id FROM consultations WHERE id = ${consultationId} AND clientId = ${user.id} FOR UPDATE`;
      if (!locked.length) throw ApiError.notFound("Consultation not found.");
      const c = await tx.consultation.findUnique({
        where: { id: consultationId },
        select: { id: true, status: true, lawyerId: true, lawyer: { select: { consultationFee: true, currency: true } } },
      });
      if (c.status !== "ACCEPTED") throw ApiError.conflict("You can pay once the lawyer has accepted the consultation.");
      if (!c.lawyer.consultationFee) throw ApiError.conflict("This lawyer has not set a consultation fee yet.");

      const existing = await tx.payment.findFirst({
        where: { consultationId, status: { in: ["PENDING", "SUCCEEDED"] } },
        include: PAYMENT_INCLUDE, orderBy: { id: "desc" },
      });
      if (existing?.status === "SUCCEEDED") throw ApiError.conflict("This consultation is already paid.");
      if (existing) return { reused: existing };

      const row = await tx.payment.create({
        data: {
          ref: "TMP-" + idempotencyKey.slice(0, 20) + Date.now().toString(36).slice(-5),
          clientId: user.id, lawyerId: c.lawyerId, consultationId, purpose: "CONSULTATION",
          amount: c.lawyer.consultationFee, currency: c.lawyer.currency, provider: provider.name, idempotencyKey,
        },
      });
      return tx.payment.update({ where: { id: row.id }, data: { ref: "LP-PAY-" + (1000 + row.id) } });
    });
  } catch (err) {
    // Two requests with the same key at the same moment: the loser returns the winner's payment.
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002") {
      const winner = await prisma.payment.findUnique({ where: { clientId_idempotencyKey: { clientId: user.id, idempotencyKey } }, include: PAYMENT_INCLUDE });
      if (winner && winner.consultationId === consultationId) return { payment: winner, created: false };
    }
    throw err;
  }
  if (payment.reused) return { payment: payment.reused, created: false, nextAction: nextActionFor(payment.reused) };

  // The provider call happens outside the database transaction.
  try {
    const { providerPaymentId, nextAction } = await provider.createCheckout(payment);
    await prisma.payment.update({ where: { id: payment.id }, data: { providerPaymentId } });
    return { payment: await load(prisma, payment.id), created: true, nextAction };
  } catch (err) {
    await prisma.payment.update({ where: { id: payment.id }, data: { status: "FAILED", failureReason: "Could not start checkout with the provider." } });
    if (err instanceof ApiError) throw err;
    throw new ApiError(502, "The payment provider did not respond. Please try again.");
  }
}

function nextActionFor(p) {
  return p.status === "PENDING" && p.provider === "demo"
    ? { type: "demo_confirm", method: "POST", url: `/api/v1/payments/${p.id}/demo-confirm` }
    : null;
}

// ---------------------------------------------------------------------------
// Webhook (provider -> us). The ONLY way a payment becomes SUCCEEDED.

const eventSchema = z.object({
  id: z.string().min(1).max(120),
  type: z.string().min(1).max(80),
  data: z.object({
    providerPaymentId: z.string().min(1).max(120),
    amount: z.union([z.string(), z.number()]).optional(),
    currency: z.string().length(3).optional(),
    failureReason: z.string().max(300).optional(),
  }).passthrough(),
});

async function handleWebhook(providerName, rawBody, headers, body) {
  const adapter = providers.forWebhook(providerName);
  if (!adapter) throw ApiError.notFound();
  if (!adapter.verifyWebhook(rawBody, headers)) throw ApiError.badRequest("Invalid webhook signature.");
  const parsed = eventSchema.safeParse(body);
  if (!parsed.success) throw ApiError.badRequest("Invalid webhook payload.");
  return processEvent(adapter.name, parsed.data);
}

async function processEvent(providerName, event) {
  try {
    return await prisma.$transaction(async (tx) => {
      // Unique (provider, eventId): a redelivered event fails here and is answered as a duplicate.
      const stored = await tx.webhookEvent.create({ data: { provider: providerName, eventId: event.id, type: event.type, payload: event } });
      const result = await applyEvent(tx, providerName, event);
      await tx.webhookEvent.update({ where: { id: stored.id }, data: { processedAt: new Date() } });
      return result;
    });
  } catch (err) {
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002") return { result: "duplicate" };
    throw err;
  }
}

async function applyEvent(tx, providerName, event) {
  const found = await tx.payment.findFirst({ where: { provider: providerName, providerPaymentId: event.data.providerPaymentId }, select: { id: true } });
  if (!found) return { result: "ignored", reason: "unknown payment" };
  await lockPayment(tx, found.id);
  const p = await load(tx, found.id);
  if (p.status !== "PENDING") return { result: "ignored", reason: `payment already ${p.status.toLowerCase()}` };

  if (event.type === "payment.succeeded") {
    let sameAmount = false;
    try {
      sameAmount = event.data.amount !== undefined && new Prisma.Decimal(event.data.amount).equals(p.amount) && (event.data.currency || "").toUpperCase() === p.currency;
    } catch { sameAmount = false; }
    if (!sameAmount) {
      await tx.payment.update({ where: { id: p.id }, data: { status: "FAILED", failureReason: "Amount or currency did not match the checkout." } });
      await notifyAdmins(tx, { type: "PAYMENT", title: "Payment amount mismatch", body: `${p.ref}: the provider confirmed a different amount. Please check it.`, link: "#admin-payments" });
      return { result: "rejected", reason: "amount mismatch" };
    }
    await tx.payment.update({ where: { id: p.id }, data: { status: "SUCCEEDED", succeededAt: new Date() } });
    await tx.escrowTransaction.create({ data: { lawyerId: p.lawyerId, paymentId: p.id, type: "HOLD", amount: p.amount, currency: p.currency, note: "Payment received and held in escrow." } });
    await notify(tx, p.clientId, { type: "PAYMENT", title: "Payment received", body: `We received ${money(p.amount)} ${p.currency} (${p.ref}). It is held safely until the service is complete.`, link: "#dashboard" });
    await notify(tx, p.lawyerId, { type: "PAYMENT", title: "Payment held in escrow", body: `${p.client.user.fullName} paid ${money(p.amount)} ${p.currency} (${p.ref}).`, link: "#lawyer-escrow" });
    return { result: "succeeded", paymentId: p.id };
  }
  if (event.type === "payment.failed") {
    await tx.payment.update({ where: { id: p.id }, data: { status: "FAILED", failureReason: (event.data.failureReason || "Declined by the provider.").slice(0, 300) } });
    await notify(tx, p.clientId, { type: "PAYMENT", title: "Payment failed", body: `Your payment ${p.ref} did not go through. You can try again.`, link: "#dashboard" });
    return { result: "failed", paymentId: p.id };
  }
  return { result: "ignored", reason: "event type not handled" };
}

/** Dev/test only: the demo provider "confirms" a payment through the same event path as a real webhook. */
async function demoConfirm(user, id, { outcome }) {
  const p = await prisma.payment.findFirst({ where: { id, clientId: user.id } });
  if (!p) throw ApiError.notFound("Payment not found.");
  if (p.provider !== "demo" || !providers.forWebhook("demo")) throw ApiError.notFound();
  if (p.status !== "PENDING") throw ApiError.conflict(`This payment is already ${p.status.toLowerCase()}.`);
  await processEvent("demo", {
    id: `evt_demo_${p.id}_${Date.now()}`,
    type: outcome === "failed" ? "payment.failed" : "payment.succeeded",
    data: { providerPaymentId: p.providerPaymentId, amount: money(p.amount), currency: p.currency, ...(outcome === "failed" && { failureReason: "Card declined (demo)." }) },
  });
  return toDto(await load(prisma, id));
}

// ---------------------------------------------------------------------------
// Reading

async function listOwn(user, { page, limit, status }) {
  const where = { ...(user.role === "CLIENT" ? { clientId: user.id } : { lawyerId: user.id }), ...(status && { status }) };
  const [rows, total] = await Promise.all([
    prisma.payment.findMany({ where, include: PAYMENT_INCLUDE, orderBy: [{ createdAt: "desc" }, { id: "desc" }], skip: (page - 1) * limit, take: limit }),
    prisma.payment.count({ where }),
  ]);
  return { items: rows.map((p) => toDto(p)), meta: buildMeta({ page, limit }, total) };
}

async function getOwn(user, id) {
  const where = user.role === "ADMIN" ? { id } : user.role === "CLIENT" ? { id, clientId: user.id } : { id, lawyerId: user.id };
  const p = await prisma.payment.findFirst({ where, include: PAYMENT_INCLUDE });
  if (!p) throw ApiError.notFound("Payment not found.");
  return { ...toDto(p, { asAdmin: user.role === "ADMIN" }), nextAction: user.role === "CLIENT" ? nextActionFor(p) : null };
}

async function adminList({ page, limit, status, escrow, lawyerId, clientId, q }) {
  const ledger = {
    HELD: { escrowTransactions: { some: { type: "HOLD" }, none: { type: { in: ["RELEASE", "REFUND"] } } } },
    RELEASED: { escrowTransactions: { some: { type: "RELEASE" } } },
    REFUNDED: { escrowTransactions: { some: { type: "REFUND" } } },
  };
  const where = {
    ...(status && { status }), ...(escrow && ledger[escrow]), ...(lawyerId && { lawyerId }), ...(clientId && { clientId }),
    ...(q && { OR: [{ ref: { contains: q } }, { client: { user: { fullName: { contains: q } } } }, { lawyer: { user: { fullName: { contains: q } } } }] }),
  };
  const openComplaint = { complaints: { some: { status: { in: ["OPEN", "IN_REVIEW"] } } } };
  const sum = (w) => prisma.payment.aggregate({ where: w, _sum: { amount: true }, _count: { _all: true } });
  const [rows, total, held, released, ready, inService, disputed] = await Promise.all([
    prisma.payment.findMany({ where, include: PAYMENT_INCLUDE, orderBy: [{ createdAt: "desc" }, { id: "desc" }], skip: (page - 1) * limit, take: limit }),
    prisma.payment.count({ where }),
    sum(ledger.HELD),
    sum(ledger.RELEASED),
    sum({ AND: [ledger.HELD, { consultation: { status: "COMPLETED" } }, { NOT: openComplaint }] }),
    sum({ AND: [ledger.HELD, { consultation: { status: { not: "COMPLETED" } } }, { NOT: openComplaint }] }),
    sum({ AND: [ledger.HELD, openComplaint] }),
  ]);
  const t = (a) => ({ count: a._count._all, amount: money(a._sum.amount || ZERO) });
  return {
    items: rows.map((p) => toDto(p, { asAdmin: true })),
    meta: {
      ...buildMeta({ page, limit }, total),
      heldInEscrow: t(held),
      totals: { released: t(released), readyToRelease: t(ready), inService: t(inService), inDispute: t(disputed) },
    },
  };
}

// ---------------------------------------------------------------------------
// Escrow

async function balance(lawyerId) {
  const groups = await prisma.escrowTransaction.groupBy({ by: ["currency", "type"], where: { lawyerId }, _sum: { amount: true } });
  const byCurrency = {};
  for (const g of groups) {
    byCurrency[g.currency] = byCurrency[g.currency] || { HOLD: ZERO, RELEASE: ZERO, REFUND: ZERO, PAYOUT: ZERO };
    byCurrency[g.currency][g.type] = g._sum.amount || ZERO;
  }
  if (!Object.keys(byCurrency).length) byCurrency.EGP = { HOLD: ZERO, RELEASE: ZERO, REFUND: ZERO, PAYOUT: ZERO };
  return Object.entries(byCurrency).map(([currency, s]) => ({
    currency,
    held: money(s.HOLD.minus(s.RELEASE).minus(s.REFUND)), // waiting for release or refund
    available: money(s.RELEASE.minus(s.PAYOUT)), // released, not yet paid out
    released: money(s.RELEASE),
    refunded: money(s.REFUND),
    paidOut: money(s.PAYOUT),
  }));
}

async function transactions({ lawyerId, type, page, limit }) {
  const where = { ...(lawyerId && { lawyerId }), ...(type && { type }) };
  const [rows, total] = await Promise.all([
    prisma.escrowTransaction.findMany({
      where, orderBy: [{ createdAt: "desc" }, { id: "desc" }], skip: (page - 1) * limit, take: limit,
      include: {
        payment: { select: { id: true, ref: true, consultationId: true, client: { select: { user: { select: { fullName: true } } } } } },
        lawyer: { select: { userId: true, user: { select: { fullName: true } } } },
      },
    }),
    prisma.escrowTransaction.count({ where }),
  ]);
  return {
    items: rows.map((t) => ({
      id: t.id, type: t.type, amount: money(t.amount), currency: t.currency, note: t.note, createdAt: t.createdAt,
      payment: t.payment ? { id: t.payment.id, ref: t.payment.ref, consultationId: t.payment.consultationId, client: t.payment.client.user.fullName } : null,
      lawyer: { id: t.lawyer.userId, fullName: t.lawyer.user.fullName },
    })),
    meta: buildMeta({ page, limit }, total),
  };
}

/** Locks the payment and checks it is SUCCEEDED, held, and not yet released or refunded. */
async function lockHeld(tx, paymentId) {
  await lockPayment(tx, paymentId);
  const p = await load(tx, paymentId);
  if (!p) throw ApiError.notFound("Payment not found.");
  const state = escrowState(p);
  if (p.status !== "SUCCEEDED" || state === "NONE") throw ApiError.conflict("Only a successful payment held in escrow can be released or refunded.");
  if (state !== "HELD") throw ApiError.conflict(`This payment was already ${state.toLowerCase()}.`);
  return p;
}

async function release(req, paymentId, { note }) {
  const p = await prisma.$transaction(async (tx) => {
    const p = await lockHeld(tx, paymentId);
    if (p.consultation && p.consultation.status !== "COMPLETED") {
      throw ApiError.conflict("Money can be released only after the consultation is completed.");
    }
    const openComplaint = await tx.complaint.findFirst({ where: { relatedPaymentId: p.id, status: { in: ["OPEN", "IN_REVIEW"] } }, select: { ref: true } });
    if (openComplaint) throw ApiError.conflict(`Complaint ${openComplaint.ref} about this payment is still open. Resolve it first.`);

    await tx.escrowTransaction.create({ data: { lawyerId: p.lawyerId, paymentId: p.id, type: "RELEASE", amount: p.amount, currency: p.currency, createdById: req.user.id, note: note || "Released by admin." } });
    await audit(tx, req, { action: "escrow.release", entityType: "Payment", entityId: p.id, before: { escrow: "HELD" }, after: { escrow: "RELEASED", amount: money(p.amount), currency: p.currency, note: note || null } });
    await notify(tx, p.lawyerId, { type: "PAYMENT", title: "Escrow released", body: `${money(p.amount)} ${p.currency} from ${p.ref} is now available to you.`, link: "#lawyer-escrow" });
    return load(tx, p.id);
  });
  return toDto(p, { asAdmin: true });
}

async function refund(req, paymentId, { reason }) {
  const p = await prisma.$transaction(async (tx) => {
    const p = await lockHeld(tx, paymentId);
    // Provider call while the row is locked, so a release cannot slip in between.
    // Real providers accept an idempotency key for refunds; the adapter should pass "refund-<paymentId>".
    const adapter = providers.forPayment(p);
    await adapter.refund(p, { reason });

    await tx.escrowTransaction.create({ data: { lawyerId: p.lawyerId, paymentId: p.id, type: "REFUND", amount: p.amount, currency: p.currency, createdById: req.user.id, note: reason } });
    await tx.payment.update({ where: { id: p.id }, data: { status: "REFUNDED" } });
    await audit(tx, req, { action: "escrow.refund", entityType: "Payment", entityId: p.id, before: { status: "SUCCEEDED", escrow: "HELD" }, after: { status: "REFUNDED", escrow: "REFUNDED", amount: money(p.amount), currency: p.currency, reason } });
    await notify(tx, p.clientId, { type: "PAYMENT", title: "Payment refunded", body: `${money(p.amount)} ${p.currency} from ${p.ref} is being refunded to you.`, link: "#dashboard" });
    await notify(tx, p.lawyerId, { type: "PAYMENT", title: "Escrow refunded", body: `${p.ref} was refunded to the client: ${reason}`.slice(0, 500), link: "#lawyer-escrow" });
    return load(tx, p.id);
  }, { timeout: 15000 });
  return toDto(p, { asAdmin: true });
}

module.exports = { checkout, handleWebhook, processEvent, demoConfirm, listOwn, getOwn, adminList, balance, transactions, release, refund, money };
