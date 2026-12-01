/* Phase 6: reviews, complaints, notifications, FAQ, contact form and audit log. */
"use strict";

const prisma = require("../src/config/database");
const { app, request, auth, registerClient, registerLawyer, loginAs, approvedLawyer, slot, requestConsultation } = require("./helpers");

afterAll(() => prisma.$disconnect());

let adminToken;
beforeAll(async () => { adminToken = await loginAs("admin@lawpulse.test", "admin"); });

/** A client and an approved lawyer with one COMPLETED consultation between them. */
async function completedConsultation(lawyer) {
  lawyer = lawyer || (await approvedLawyer());
  const client = await registerClient({ fullName: "Hana Tarek Fawzy" });
  const c = (await requestConsultation(client.token, lawyer.user.id, slot(5))).body.data;
  await request(app).patch(`/api/v1/lawyers/consultations/${c.id}/respond`).set(auth(lawyer.token)).send({ decision: "ACCEPT" });
  await prisma.consultation.update({ where: { id: c.id }, data: { requestedStart: new Date(Date.now() - 2 * 3600000) } });
  const done = await request(app).patch(`/api/v1/lawyers/consultations/${c.id}/complete`).set(auth(lawyer.token));
  if (done.status !== 200) throw new Error("complete failed: " + JSON.stringify(done.body));
  return { lawyer, client, consultationId: c.id };
}

const postReview = (token, lawyerId, body) => request(app).post(`/api/v1/lawyers/${lawyerId}/reviews`).set(auth(token)).send(body);

// ---------------------------------------------------------------------------
describe("reviews", () => {
  it("client reviews a completed consultation once; rating cache and lawyer notification update", async () => {
    const { lawyer, client, consultationId } = await completedConsultation();
    const res = await postReview(client.token, lawyer.user.id, { consultationId, rating: 4, comment: "Very clear advice." });
    expect(res.status).toBe(201);
    expect(res.body.data).toMatchObject({ rating: 4, reviewer: "Hana F.", status: "PUBLISHED" });

    const profile = await prisma.lawyerProfile.findUnique({ where: { userId: lawyer.user.id } });
    expect(Number(profile.ratingAvg)).toBe(4);
    expect(profile.ratingCount).toBe(1);
    expect(await prisma.notification.count({ where: { userId: lawyer.user.id, type: "REVIEW", title: "New review" } })).toBe(1);

    expect((await postReview(client.token, lawyer.user.id, { consultationId, rating: 5 })).status).toBe(409); // once only

    // A second client's review averages in.
    const second = await completedConsultation(lawyer);
    await postReview(second.client.token, lawyer.user.id, { consultationId: second.consultationId, rating: 5 });
    const list = await request(app).get(`/api/v1/lawyers/${lawyer.user.id}/reviews?sort=lowest`);
    expect(list.status).toBe(200);
    expect(list.body.data.map((r) => r.rating)).toEqual([4, 5]);
    expect(list.body.meta.summary).toEqual({ average: 4.5, count: 2, distribution: { 1: 0, 2: 0, 3: 0, 4: 1, 5: 1 } });
    expect(list.body.data[0]).not.toHaveProperty("client"); // public: short name only
  });

  it("refuses unfinished, foreign and wrong-lawyer consultations, bad ratings and non-clients", async () => {
    const lawyer = await approvedLawyer();
    const client = await registerClient();
    const pending = (await requestConsultation(client.token, lawyer.user.id, slot(6))).body.data;
    expect((await postReview(client.token, lawyer.user.id, { consultationId: pending.id, rating: 5 })).status).toBe(409);

    const { lawyer: l2, consultationId } = await completedConsultation();
    const stranger = await registerClient();
    expect((await postReview(stranger.token, l2.user.id, { consultationId, rating: 5 })).status).toBe(404);
    expect((await postReview(client.token, lawyer.user.id, { consultationId, rating: 5 })).status).toBe(404); // wrong lawyer
    expect((await postReview(client.token, lawyer.user.id, { consultationId: pending.id, rating: 6 })).status).toBe(422);
    expect((await postReview(client.token, lawyer.user.id, { consultationId: pending.id, rating: 2.5 })).status).toBe(422);
    expect((await postReview(l2.token, l2.user.id, { consultationId, rating: 5 })).status).toBe(403);
    expect((await postReview(undefined, l2.user.id, { consultationId, rating: 5 })).status).toBe(401);
  });

  it("two simultaneous reviews of one consultation: exactly one is saved", async () => {
    const { lawyer, client, consultationId } = await completedConsultation();
    const results = await Promise.all([1, 2, 3].map(() => postReview(client.token, lawyer.user.id, { consultationId, rating: 3 })));
    expect(results.map((r) => r.status).sort()).toEqual([201, 409, 409]);
    expect((await prisma.lawyerProfile.findUnique({ where: { userId: lawyer.user.id } })).ratingCount).toBe(1);
  });

  it("admin hides and republishes; the cache, the public list, the audit log and the lawyer's own list follow", async () => {
    const { lawyer, client, consultationId } = await completedConsultation();
    const review = (await postReview(client.token, lawyer.user.id, { consultationId, rating: 1, comment: "Offensive words here." })).body.data;
    const setStatus = (token, status) => request(app).patch(`/api/v1/admin/reviews/${review.id}/status`).set(auth(token)).send({ status, reason: "Abusive language" });

    expect((await setStatus(client.token, "HIDDEN")).status).toBe(403);
    expect((await setStatus(adminToken, "hidden")).body.data.status).toBe("HIDDEN");
    expect((await setStatus(adminToken, "HIDDEN")).status).toBe(409);
    expect((await prisma.lawyerProfile.findUnique({ where: { userId: lawyer.user.id } })).ratingCount).toBe(0);
    expect((await request(app).get(`/api/v1/reviews/${review.id}`)).status).toBe(404);
    expect((await request(app).get(`/api/v1/lawyers/${lawyer.user.id}/reviews`)).body.data).toHaveLength(0);
    const own = await request(app).get("/api/v1/lawyers/reviews").set(auth(lawyer.token));
    expect(own.body.data).toMatchObject([{ id: review.id, status: "HIDDEN" }]);
    expect(await prisma.auditLog.count({ where: { action: "review.hide", entityId: String(review.id) } })).toBe(1);
    expect(await prisma.notification.count({ where: { userId: client.user.id, title: "Review hidden" } })).toBe(1);

    expect((await setStatus(adminToken, "PUBLISHED")).status).toBe(200);
    expect((await request(app).get(`/api/v1/reviews/${review.id}`)).body.data).toMatchObject({ rating: 1 });
    expect(Number((await prisma.lawyerProfile.findUnique({ where: { userId: lawyer.user.id } })).ratingAvg)).toBe(1);
  });

  it("reviews of hidden lawyers are not public", async () => {
    const pendingLawyer = await registerLawyer();
    expect((await request(app).get(`/api/v1/lawyers/${pendingLawyer.user.id}/reviews`)).status).toBe(404);
  });
});

// ---------------------------------------------------------------------------
describe("complaints", () => {
  const body = { subject: "Upload keeps failing", category: "Platform Issue", details: "The upload button spins forever when I send a PDF file." };

  it("client files a complaint (form label accepted); admins are notified; only the author can read it", async () => {
    const client = await registerClient();
    const admins = await prisma.user.count({ where: { role: "ADMIN", status: "ACTIVE" } });
    const before = await prisma.notification.count({ where: { type: "COMPLAINT", title: "New complaint" } });
    const res = await request(app).post("/api/v1/complaints").set(auth(client.token)).send(body);
    expect(res.status).toBe(201);
    expect(res.body.data).toMatchObject({ category: "PLATFORM_ISSUE", status: "OPEN", responses: [] });
    expect(res.body.data.ref).toBe("#LP-CMP-" + (1000 + res.body.data.id));
    expect(await prisma.notification.count({ where: { type: "COMPLAINT", title: "New complaint" } })).toBe(before + admins);

    const id = res.body.data.id;
    const other = await registerClient();
    expect((await request(app).get(`/api/v1/complaints/${id}`).set(auth(client.token))).status).toBe(200);
    expect((await request(app).get(`/api/v1/complaints/${id}`).set(auth(other.token))).status).toBe(404);
    expect((await request(app).get("/api/v1/complaints").set(auth(other.token))).body.data).toHaveLength(0);
    expect((await request(app).post("/api/v1/complaints").set(auth(adminToken)).send(body)).status).toBe(403);
  });

  it("lawyers can file too; linked consultations and payments must be the author's own", async () => {
    const lawyer = await registerLawyer();
    expect((await request(app).post("/api/v1/complaints").set(auth(lawyer.token)).send({ ...body, category: "suggestion" })).status).toBe(201);

    const client = await registerClient();
    const seededConsultation = await prisma.consultation.findFirst();
    const seededPayment = await prisma.payment.findFirst();
    expect((await request(app).post("/api/v1/complaints").set(auth(client.token)).send({ ...body, relatedConsultationId: seededConsultation.id })).status).toBe(404);
    expect((await request(app).post("/api/v1/complaints").set(auth(client.token)).send({ ...body, relatedPaymentId: seededPayment.id })).status).toBe(404);
    expect((await request(app).post("/api/v1/complaints").set(auth(client.token)).send({ ...body, category: "Other" })).status).toBe(422);
    expect((await request(app).post("/api/v1/complaints").set(auth(client.token)).send({ ...body, details: "too short" })).status).toBe(422);
    // Unknown fields cannot set the status (mass assignment).
    const sneaky = await request(app).post("/api/v1/complaints").set(auth(client.token)).send({ ...body, status: "RESOLVED", userId: 1 });
    expect(sneaky.body.data.status).toBe("OPEN");
    expect((await prisma.complaint.findUnique({ where: { id: sneaky.body.data.id } })).userId).toBe(client.user.id);
  });

  it("admin replies (OPEN -> IN_REVIEW), resolves, reopens; refused moves change nothing", async () => {
    const client = await registerClient();
    const { id } = (await request(app).post("/api/v1/complaints").set(auth(client.token)).send(body)).body.data;
    const status = (s, extra = {}) => request(app).patch(`/api/v1/admin/complaints/${id}/status`).set(auth(adminToken)).send({ status: s, ...extra });

    const reply = await request(app).post(`/api/v1/admin/complaints/${id}/response`).set(auth(adminToken)).send({ message: "We are checking the upload service now." });
    expect(reply.status).toBe(201);
    expect(reply.body.data).toMatchObject({ status: "IN_REVIEW", assignedAdmin: { fullName: "Nadia Kamal" } });

    expect((await status("OPEN")).status).toBe(409);
    const resolved = await status("resolved", { handlerTeam: "tech" });
    expect(resolved.body.data).toMatchObject({ status: "RESOLVED", handlerTeam: "TECH" });
    expect(resolved.body.data.resolvedAt).toBeTruthy();
    expect((await status("REJECTED")).status).toBe(409);
    const reopened = await status("IN_REVIEW");
    expect(reopened.body.data).toMatchObject({ status: "IN_REVIEW", resolvedAt: null });

    // The author sees the reply from "Law Pulse Support", not the admin's name.
    const mine = await request(app).get(`/api/v1/complaints/${id}`).set(auth(client.token));
    expect(mine.body.data.responses).toEqual([expect.objectContaining({ message: "We are checking the upload service now.", from: "Law Pulse Support" })]);
    expect(mine.body.data).not.toHaveProperty("user");

    expect(await prisma.auditLog.count({ where: { entityType: "Complaint", entityId: String(id) } })).toBe(3); // respond, resolve, reopen
    expect(await prisma.notification.count({ where: { userId: client.user.id, type: "COMPLAINT" } })).toBe(3);

    const list = await request(app).get("/api/v1/admin/complaints?status=in_review").set(auth(adminToken));
    expect(list.body.data.every((c) => c.status === "IN_REVIEW")).toBe(true);
    expect(list.body.meta.counts).toHaveProperty("OPEN");
    expect((await request(app).get("/api/v1/admin/complaints").set(auth(client.token))).status).toBe(403);
  });
});

// ---------------------------------------------------------------------------
describe("notifications", () => {
  it("lists own notifications with unread count; read, read-all and delete are owner-only", async () => {
    const client = await registerClient();
    const other = await registerClient();
    await prisma.notification.createMany({ data: [1, 2, 3].map((i) => ({ userId: client.user.id, type: "SYSTEM", title: "Note " + i, body: "Body " + i })) });
    const list = await request(app).get("/api/v1/notifications").set(auth(client.token));
    expect(list.status).toBe(200);
    expect(list.body.data).toHaveLength(3);
    expect(list.body.meta.unreadCount).toBe(3);
    const [first, second] = list.body.data;

    expect((await request(app).patch(`/api/v1/notifications/${first.id}/read`).set(auth(other.token))).status).toBe(404);
    expect((await request(app).get(`/api/v1/notifications/${first.id}`).set(auth(other.token))).status).toBe(404);
    expect((await request(app).delete(`/api/v1/notifications/${first.id}`).set(auth(other.token))).status).toBe(404);

    const read = await request(app).patch(`/api/v1/notifications/${first.id}/read`).set(auth(client.token));
    expect(read.body.data.isRead).toBe(true);
    expect((await request(app).get("/api/v1/notifications?unread=true").set(auth(client.token))).body.data).toHaveLength(2);

    expect((await request(app).delete(`/api/v1/notifications/${second.id}`).set(auth(client.token))).status).toBe(204);
    const all = await request(app).patch("/api/v1/notifications/read-all").set(auth(client.token));
    expect(all.body.data.updated).toBe(1);
    expect((await request(app).get("/api/v1/notifications").set(auth(client.token))).body.meta).toMatchObject({ total: 2, unreadCount: 0 });
    expect((await request(app).get("/api/v1/notifications")).status).toBe(401);
  });
});

// ---------------------------------------------------------------------------
describe("FAQ", () => {
  it("public sees published entries in order; admin creates, edits, unpublishes and deletes (audited)", async () => {
    const pub = await request(app).get("/api/v1/faqs");
    expect(pub.status).toBe(200);
    expect(pub.body.data[0].question).toBe("How can I book a lawyer?");

    const created = await request(app).post("/api/v1/admin/faqs").set(auth(adminToken)).send({ question: "Do you offer English consultations?", answer: "Yes, many lawyers speak English.", sortOrder: 99 });
    expect(created.status).toBe(201);
    const id = created.body.data.id;
    expect((await request(app).get(`/api/v1/faqs/${id}`)).status).toBe(200);

    expect((await request(app).patch(`/api/v1/admin/faqs/${id}`).set(auth(adminToken)).send({})).status).toBe(422);
    expect((await request(app).patch(`/api/v1/admin/faqs/${id}`).set(auth(adminToken)).send({ isPublished: false })).body.data.isPublished).toBe(false);
    expect((await request(app).get(`/api/v1/faqs/${id}`)).status).toBe(404);
    expect((await request(app).get("/api/v1/admin/faqs").set(auth(adminToken))).body.data.some((f) => f.id === id)).toBe(true);

    expect((await request(app).delete(`/api/v1/admin/faqs/${id}`).set(auth(adminToken))).status).toBe(204);
    expect((await request(app).delete(`/api/v1/admin/faqs/${id}`).set(auth(adminToken))).status).toBe(404);
    expect((await prisma.auditLog.findMany({ where: { entityType: "Faq", entityId: String(id) }, orderBy: { id: "asc" } })).map((a) => a.action))
      .toEqual(["faq.create", "faq.update", "faq.delete"]);

    const client = await registerClient();
    expect((await request(app).post("/api/v1/admin/faqs").set(auth(client.token)).send({ question: "Hello there?", answer: "Hi there." })).status).toBe(403);
  });
});

// ---------------------------------------------------------------------------
describe("contact form", () => {
  const msg = { fullName: "Laila Samir", email: "laila@example.com", message: "Do you have lawyers in Alexandria?" };

  it("works without login, links the user when logged in, and ignores a bad token", async () => {
    const anon = await request(app).post("/api/v1/contact").send(msg);
    expect(anon.status).toBe(201);
    expect(Object.keys(anon.body.data).sort()).toEqual(["createdAt", "id"]);
    expect((await prisma.contactMessage.findUnique({ where: { id: anon.body.data.id } })).userId).toBeNull();

    const client = await registerClient();
    const linked = await request(app).post("/api/v1/contact").set(auth(client.token)).send(msg);
    expect((await prisma.contactMessage.findUnique({ where: { id: linked.body.data.id } })).userId).toBe(client.user.id);

    expect((await request(app).post("/api/v1/contact").set(auth("not-a-token")).send(msg)).status).toBe(201);
    expect((await request(app).post("/api/v1/contact").send({ ...msg, email: "nope" })).status).toBe(422);
    expect((await request(app).post("/api/v1/contact").send({ ...msg, message: "hi" })).status).toBe(422);
  });

  it("admin inbox filters by status and marks messages answered (audited)", async () => {
    const { id } = (await request(app).post("/api/v1/contact").send(msg)).body.data;
    const inbox = await request(app).get("/api/v1/admin/contact-messages?status=new").set(auth(adminToken));
    expect(inbox.status).toBe(200);
    expect(inbox.body.data.every((m) => m.status === "NEW")).toBe(true);
    expect(inbox.body.meta.newCount).toBeGreaterThanOrEqual(1);

    const answered = await request(app).patch(`/api/v1/admin/contact-messages/${id}`).set(auth(adminToken)).send({ status: "answered" });
    expect(answered.body.data).toMatchObject({ status: "ANSWERED", handledBy: { fullName: "Nadia Kamal" } });
    expect((await request(app).patch(`/api/v1/admin/contact-messages/${id}`).set(auth(adminToken)).send({ status: "ANSWERED" })).status).toBe(409);
    expect(await prisma.auditLog.count({ where: { action: "contact.status", entityId: String(id) } })).toBe(1);

    const client = await registerClient();
    expect((await request(app).get("/api/v1/admin/contact-messages").set(auth(client.token))).status).toBe(403);
  });
});

// ---------------------------------------------------------------------------
describe("audit log", () => {
  it("admin filters by action prefix, entity and date; others are refused", async () => {
    const res = await request(app).get("/api/v1/admin/audit-logs?action=faq").set(auth(adminToken));
    expect(res.status).toBe(200);
    expect(res.body.data.length).toBeGreaterThan(0);
    expect(res.body.data.every((a) => a.action.startsWith("faq."))).toBe(true);
    expect(res.body.data[0].actor).toMatchObject({ fullName: "Nadia Kamal", role: "ADMIN" });

    const seeded = await request(app).get("/api/v1/admin/audit-logs?action=lawyer.approve&entityType=LawyerProfile").set(auth(adminToken));
    expect(seeded.body.data.length).toBeGreaterThanOrEqual(1);
    const future = await request(app).get("/api/v1/admin/audit-logs?from=2999-01-01").set(auth(adminToken));
    expect(future.body.data).toHaveLength(0);
    expect((await request(app).get("/api/v1/admin/audit-logs?from=2026-02-01&to=2026-01-01").set(auth(adminToken))).status).toBe(422);
    expect((await request(app).get("/api/v1/admin/audit-logs?action=DROP%20TABLE").set(auth(adminToken))).status).toBe(422);

    const lawyer = await loginAs("lawyer@lawpulse.test", "lawyer");
    expect((await request(app).get("/api/v1/admin/audit-logs").set(auth(lawyer))).status).toBe(403);
  });
});
