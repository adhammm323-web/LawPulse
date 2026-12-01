/* Phase 7: checkout, signed webhooks, escrow hold / release / refund. Uses the "demo" provider only. */
"use strict";

const prisma = require("../src/config/database");
const { sign } = require("../src/services/payments");
const { app, request, auth, registerClient, loginAs, approvedLawyer, slot, requestConsultation } = require("./helpers");

afterAll(() => prisma.$disconnect());

const SECRET = process.env.PAYMENT_WEBHOOK_SECRET;
let adminToken;
let keyN = 0;
beforeAll(async () => { adminToken = await loginAs("admin@lawpulse.test", "admin"); });

const key = () => `test-key-${process.pid}-${Date.now()}-${++keyN}`;
const checkout = (token, consultationId, k = key()) =>
  request(app).post("/api/v1/payments").set(auth(token)).set("Idempotency-Key", k).send({ consultationId });

/** Client + approved lawyer (fee 500 EGP) with an ACCEPTED consultation. */
async function accepted() {
  const lawyer = await approvedLawyer();
  const client = await registerClient();
  const c = (await requestConsultation(client.token, lawyer.user.id, slot(4))).body.data;
  await request(app).patch(`/api/v1/lawyers/consultations/${c.id}/respond`).set(auth(lawyer.token)).send({ decision: "ACCEPT" });
  return { lawyer, client, consultationId: c.id };
}

function webhook(event, { secret = SECRET, t } = {}) {
  const raw = JSON.stringify(event);
  return request(app).post("/api/v1/payments/webhook/demo")
    .set("Content-Type", "application/json").set("X-LawPulse-Signature", sign(raw, secret, t)).send(raw);
}
const succeededEvent = (p, extra = {}) => ({
  id: "evt_" + Math.random().toString(36).slice(2), type: "payment.succeeded",
  data: { providerPaymentId: p.providerPaymentId, amount: "500.00", currency: "EGP", ...extra },
});

/** Accepted consultation with a SUCCEEDED (held) payment. */
async function heldPayment() {
  const ctx = await accepted();
  const p = (await checkout(ctx.client.token, ctx.consultationId)).body.data;
  const row = await prisma.payment.findUnique({ where: { id: p.id } });
  await webhook(succeededEvent(row));
  return { ...ctx, paymentId: p.id, row };
}

async function completeConsultation(lawyer, consultationId) {
  await prisma.consultation.update({ where: { id: consultationId }, data: { requestedStart: new Date(Date.now() - 2 * 3600000) } });
  const res = await request(app).patch(`/api/v1/lawyers/consultations/${consultationId}/complete`).set(auth(lawyer.token));
  if (res.status !== 200) throw new Error("complete failed: " + JSON.stringify(res.body));
}

const release = (paymentId, token = adminToken) => request(app).post(`/api/v1/escrow/${paymentId}/release`).set(auth(token)).send({});
const refund = (paymentId, token = adminToken) => request(app).post(`/api/v1/escrow/${paymentId}/refund`).set(auth(token)).send({ reason: "Client cancelled before the meeting." });

// ---------------------------------------------------------------------------
describe("checkout", () => {
  it("needs an Idempotency-Key and an ACCEPTED consultation; the server sets the amount", async () => {
    const lawyer = await approvedLawyer();
    const client = await registerClient();
    const pending = (await requestConsultation(client.token, lawyer.user.id, slot(4))).body.data;

    const noKey = await request(app).post("/api/v1/payments").set(auth(client.token)).send({ consultationId: pending.id });
    expect(noKey.status).toBe(422);
    expect((await checkout(client.token, pending.id)).status).toBe(409); // not accepted yet

    await request(app).patch(`/api/v1/lawyers/consultations/${pending.id}/respond`).set(auth(lawyer.token)).send({ decision: "ACCEPT" });
    const res = await request(app).post("/api/v1/payments").set(auth(client.token)).set("Idempotency-Key", key())
      .send({ consultationId: pending.id, amount: 1, status: "SUCCEEDED" }); // extra fields are ignored
    expect(res.status).toBe(201);
    expect(res.body.data).toMatchObject({ status: "PENDING", amount: "500.00", currency: "EGP", escrow: "NONE", provider: "demo" });
    expect(res.body.data.ref).toBe("LP-PAY-" + (1000 + res.body.data.id));
    expect(res.body.data.nextAction).toMatchObject({ type: "demo_confirm" });

    const view = await request(app).get(`/api/v1/clients/consultations/${pending.id}`).set(auth(client.token));
    expect(view.body.data).toMatchObject({ canPay: true, payment: { id: res.body.data.id, status: "PENDING" } });
  });

  it("is idempotent: same key returns the same payment, a reused key for another consultation is refused", async () => {
    const { client, consultationId } = await accepted();
    const k = key();
    const first = await checkout(client.token, consultationId, k);
    const again = await checkout(client.token, consultationId, k);
    expect(again.status).toBe(200);
    expect(again.body.data.id).toBe(first.body.data.id);
    // A new key while a checkout is still pending also returns that checkout (no second payment).
    expect((await checkout(client.token, consultationId)).body.data.id).toBe(first.body.data.id);

    const other = await accepted();
    const otherClientSameKey = await checkout(other.client.token, other.consultationId, k); // keys are per client
    expect(otherClientSameKey.status).toBe(201);
    const second = await registerClient();
    expect((await checkout(second.token, consultationId)).status).toBe(404); // not their consultation
    expect(await prisma.payment.count({ where: { consultationId } })).toBe(1);
  });

  it("simultaneous checkouts for one consultation create one payment", async () => {
    const { client, consultationId } = await accepted();
    const results = await Promise.all([1, 2, 3, 4].map(() => checkout(client.token, consultationId)));
    expect(new Set(results.map((r) => r.body.data.id)).size).toBe(1);
    expect(await prisma.payment.count({ where: { consultationId } })).toBe(1);
  });

  it("lawyers and admins cannot check out; lists are scoped to the caller", async () => {
    const { lawyer, client, consultationId } = await accepted();
    expect((await checkout(lawyer.token, consultationId)).status).toBe(403);
    expect((await checkout(adminToken, consultationId)).status).toBe(403);
    const p = (await checkout(client.token, consultationId)).body.data;

    expect((await request(app).get("/api/v1/payments").set(auth(client.token))).body.data.map((x) => x.id)).toEqual([p.id]);
    expect((await request(app).get("/api/v1/payments").set(auth(lawyer.token))).body.data.map((x) => x.id)).toEqual([p.id]);
    const stranger = await registerClient();
    expect((await request(app).get(`/api/v1/payments/${p.id}`).set(auth(stranger.token))).status).toBe(404);
    expect((await request(app).get(`/api/v1/payments/${p.id}`).set(auth(client.token))).body.data).not.toHaveProperty("providerPaymentId");
  });
});

// ---------------------------------------------------------------------------
describe("webhook", () => {
  it("rejects missing, wrong, tampered and stale signatures without changing anything", async () => {
    const { client, consultationId } = await accepted();
    const p = (await checkout(client.token, consultationId)).body.data;
    const row = await prisma.payment.findUnique({ where: { id: p.id } });
    const event = succeededEvent(row);

    expect((await request(app).post("/api/v1/payments/webhook/demo").send(event)).status).toBe(400);
    expect((await webhook(event, { secret: "x".repeat(40) })).status).toBe(400);
    expect((await webhook(event, { t: Math.floor(Date.now() / 1000) - 3600 })).status).toBe(400);
    const raw = JSON.stringify(event);
    const tampered = await request(app).post("/api/v1/payments/webhook/demo").set("Content-Type", "application/json")
      .set("X-LawPulse-Signature", sign(raw, SECRET)).send(raw.replace("500.00", "5.00"));
    expect(tampered.status).toBe(400);
    expect((await request(app).post("/api/v1/payments/webhook/stripe").send(event)).status).toBe(404); // not configured

    expect((await prisma.payment.findUnique({ where: { id: p.id } })).status).toBe("PENDING");
    expect(await prisma.escrowTransaction.count({ where: { paymentId: p.id } })).toBe(0);
  });

  it("a verified success holds the money once, even when the event is delivered again", async () => {
    const { lawyer, client, consultationId } = await accepted();
    const p = (await checkout(client.token, consultationId)).body.data;
    const row = await prisma.payment.findUnique({ where: { id: p.id } });
    const event = succeededEvent(row);

    const first = await webhook(event);
    expect(first.status).toBe(200);
    expect(first.body.data).toMatchObject({ result: "succeeded" });
    const redelivered = await Promise.all([webhook(event), webhook(event)]);
    expect(redelivered.map((r) => r.body.data.result)).toEqual(["duplicate", "duplicate"]);
    // A different event for the same payment is ignored (already succeeded).
    expect((await webhook(succeededEvent(row))).body.data.result).toBe("ignored");

    expect((await prisma.payment.findUnique({ where: { id: p.id } })).status).toBe("SUCCEEDED");
    expect(await prisma.escrowTransaction.count({ where: { paymentId: p.id, type: "HOLD" } })).toBe(1);
    expect(await prisma.notification.count({ where: { userId: lawyer.user.id, title: "Payment held in escrow" } })).toBe(1);
    const view = await request(app).get(`/api/v1/clients/consultations/${consultationId}`).set(auth(client.token));
    expect(view.body.data).toMatchObject({ canPay: false, payment: { status: "SUCCEEDED" } });
    expect((await checkout(client.token, consultationId)).status).toBe(409); // already paid
  });

  it("a wrong amount fails the payment; a failure event marks it failed and allows a new checkout", async () => {
    const one = await accepted();
    const p1 = (await checkout(one.client.token, one.consultationId)).body.data;
    const r1 = await prisma.payment.findUnique({ where: { id: p1.id } });
    expect((await webhook(succeededEvent(r1, { amount: "5.00" }))).body.data.result).toBe("rejected");
    expect(await prisma.payment.findUnique({ where: { id: p1.id } })).toMatchObject({ status: "FAILED" });
    expect(await prisma.escrowTransaction.count({ where: { paymentId: p1.id } })).toBe(0);

    const two = await accepted();
    const p2 = (await checkout(two.client.token, two.consultationId)).body.data;
    const r2 = await prisma.payment.findUnique({ where: { id: p2.id } });
    expect((await webhook({ id: "evt_f_" + p2.id, type: "payment.failed", data: { providerPaymentId: r2.providerPaymentId, failureReason: "Insufficient funds" } })).body.data.result).toBe("failed");
    expect(await prisma.payment.findUnique({ where: { id: p2.id } })).toMatchObject({ status: "FAILED", failureReason: "Insufficient funds" });
    const retry = await checkout(two.client.token, two.consultationId);
    expect(retry.status).toBe(201);
    expect(retry.body.data.id).not.toBe(p2.id);
  });

  it("demo-confirm goes through the same event path and is owner-only", async () => {
    const { client, consultationId } = await accepted();
    const p = (await checkout(client.token, consultationId)).body.data;
    const stranger = await registerClient();
    expect((await request(app).post(`/api/v1/payments/${p.id}/demo-confirm`).set(auth(stranger.token)).send({})).status).toBe(404);
    const res = await request(app).post(`/api/v1/payments/${p.id}/demo-confirm`).set(auth(client.token)).send({});
    expect(res.body.data).toMatchObject({ status: "SUCCEEDED", escrow: "HELD" });
    expect(await prisma.webhookEvent.count({ where: { provider: "demo", eventId: { startsWith: `evt_demo_${p.id}_` } } })).toBe(1);
    expect((await request(app).post(`/api/v1/payments/${p.id}/demo-confirm`).set(auth(client.token)).send({})).status).toBe(409);
  });
});

// ---------------------------------------------------------------------------
describe("escrow", () => {
  it("release needs a completed consultation and no open complaint; then the lawyer's balance moves", async () => {
    const { lawyer, client, consultationId, paymentId } = await heldPayment();
    expect((await release(paymentId, lawyer.token)).status).toBe(403);
    expect((await release(paymentId)).status).toBe(409); // not completed

    await completeConsultation(lawyer, consultationId);
    const complaint = (await request(app).post("/api/v1/complaints").set(auth(client.token)).send({
      subject: "Question about payment", category: "PAYMENT_ESCROW", details: "I want to understand the escrow release timing.", relatedPaymentId: paymentId,
    })).body.data;
    const blocked = await release(paymentId);
    expect(blocked.status).toBe(409);
    expect(blocked.body.message).toContain(complaint.ref);
    await request(app).patch(`/api/v1/admin/complaints/${complaint.id}/status`).set(auth(adminToken)).send({ status: "RESOLVED" });

    const before = (await request(app).get("/api/v1/escrow/balance").set(auth(lawyer.token))).body.data.balances[0];
    expect(before).toMatchObject({ currency: "EGP", held: "500.00", available: "0.00" });
    const res = await release(paymentId);
    expect(res.status).toBe(200);
    expect(res.body.data).toMatchObject({ escrow: "RELEASED", status: "SUCCEEDED" });
    const after = (await request(app).get("/api/v1/escrow/balance").set(auth(lawyer.token))).body.data.balances[0];
    expect(after).toMatchObject({ held: "0.00", available: "500.00", released: "500.00" });

    expect((await release(paymentId)).status).toBe(409);
    expect((await refund(paymentId)).status).toBe(409);
    expect(await prisma.auditLog.count({ where: { action: "escrow.release", entityId: String(paymentId) } })).toBe(1);
    const dash = await request(app).get("/api/v1/lawyers/dashboard").set(auth(lawyer.token));
    expect(dash.body.data.escrow).toMatchObject({ available: "500.00" });
  });

  it("refund returns held money to the client and closes the payment", async () => {
    const { lawyer, client, paymentId } = await heldPayment();
    expect((await request(app).post(`/api/v1/escrow/${paymentId}/refund`).set(auth(adminToken)).send({})).status).toBe(422); // reason required
    const res = await refund(paymentId);
    expect(res.status).toBe(200);
    expect(res.body.data).toMatchObject({ status: "REFUNDED", escrow: "REFUNDED" });
    expect((await request(app).get("/api/v1/escrow/balance").set(auth(lawyer.token))).body.data.balances[0]).toMatchObject({ held: "0.00", available: "0.00", refunded: "500.00" });
    expect((await refund(paymentId)).status).toBe(409);
    expect(await prisma.notification.count({ where: { userId: client.user.id, title: "Payment refunded" } })).toBe(1);
    expect(await prisma.auditLog.count({ where: { action: "escrow.refund", entityId: String(paymentId) } })).toBe(1);
  });

  it("release and refund at the same moment: exactly one wins", async () => {
    const { lawyer, consultationId, paymentId } = await heldPayment();
    await completeConsultation(lawyer, consultationId);
    const results = await Promise.all([release(paymentId), refund(paymentId), release(paymentId), refund(paymentId)]);
    expect(results.filter((r) => r.status === 200)).toHaveLength(1);
    expect(results.filter((r) => r.status === 409)).toHaveLength(3);
    expect(await prisma.escrowTransaction.count({ where: { paymentId, type: { in: ["RELEASE", "REFUND"] } } })).toBe(1);
  });

  it("refunds and releases need a successful held payment", async () => {
    const { client, consultationId } = await accepted();
    const p = (await checkout(client.token, consultationId)).body.data; // still PENDING
    expect((await refund(p.id)).status).toBe(409);
    expect((await release(999999)).status).toBe(404);
  });

  it("lawyers see only their own ledger; admins filter payments by escrow state", async () => {
    const { lawyer, paymentId } = await heldPayment();
    const other = await heldPayment();
    const own = await request(app).get(`/api/v1/escrow/transactions?lawyerId=${other.lawyer.user.id}`).set(auth(lawyer.token));
    expect(own.body.data.every((t) => t.lawyer.id === lawyer.user.id)).toBe(true);
    expect(own.body.data.map((t) => t.payment.id)).toEqual([paymentId]);

    const all = await request(app).get(`/api/v1/escrow/transactions?lawyerId=${other.lawyer.user.id}`).set(auth(adminToken));
    expect(all.body.data.map((t) => t.payment.id)).toEqual([other.paymentId]);
    const held = await request(app).get("/api/v1/admin/payments?escrow=held&limit=100").set(auth(adminToken));
    expect(held.body.data.every((p) => p.escrow === "HELD")).toBe(true);
    expect(held.body.data.some((p) => p.id === paymentId)).toBe(true);
    expect(Number(held.body.meta.heldInEscrow.amount)).toBeGreaterThanOrEqual(1000);
    const detail = await request(app).get(`/api/v1/admin/payments/${paymentId}`).set(auth(adminToken));
    expect(detail.body.data.ledger.map((t) => t.type)).toEqual(["HOLD"]);
    expect((await request(app).get("/api/v1/admin/payments").set(auth(lawyer.token))).status).toBe(403);
    expect((await request(app).get("/api/v1/escrow/balance").set(auth(adminToken))).status).toBe(403);
  });

  it("cancelling a paid consultation tells the admins a refund may be due", async () => {
    const { client, consultationId } = await heldPayment();
    const before = await prisma.notification.count({ where: { title: "Refund may be due" } });
    expect((await request(app).patch(`/api/v1/clients/consultations/${consultationId}/cancel`).set(auth(client.token)).send({ reason: "Plans changed" })).status).toBe(200);
    const admins = await prisma.user.count({ where: { role: "ADMIN", status: "ACTIVE" } });
    expect(await prisma.notification.count({ where: { title: "Refund may be due" } })).toBe(before + admins);
  });
});
