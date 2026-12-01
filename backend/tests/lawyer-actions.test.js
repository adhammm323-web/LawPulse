/* Lawyer cancels an accepted consultation; lawyer replies to / reports a review; admin resolves reports. */
"use strict";

const prisma = require("../src/config/database");
const { app, request, auth, registerClient, loginAs, approvedLawyer, slot, requestConsultation } = require("./helpers");

afterAll(() => prisma.$disconnect());

const api = (method, path, token) => {
  const r = request(app)[method]("/api/v1" + path);
  return token ? r.set(auth(token)) : r;
};

let admin;
beforeAll(async () => {
  admin = await loginAs("admin@lawpulse.test", "admin");
});

describe("lawyer cancels an accepted consultation", () => {
  let lawyer;
  let other;
  let client;
  let id;

  beforeAll(async () => {
    lawyer = await approvedLawyer();
    other = await approvedLawyer();
    client = await registerClient();
    const c = await requestConsultation(client.token, lawyer.user.id, slot(6, 9));
    expect(c.status).toBe(201);
    id = c.body.data.id;
  });

  it("refuses to cancel a pending request (decline it instead)", async () => {
    const res = await api("patch", `/lawyers/consultations/${id}/cancel`, lawyer.token).send({ reason: "Cannot make it" });
    expect(res.status).toBe(409);
  });

  it("requires a reason and only the assigned lawyer", async () => {
    expect((await api("patch", `/lawyers/consultations/${id}/respond`, lawyer.token).send({ decision: "ACCEPT" })).status).toBe(200);
    expect((await api("patch", `/lawyers/consultations/${id}/cancel`, lawyer.token).send({})).status).toBe(422);
    expect((await api("patch", `/lawyers/consultations/${id}/cancel`, other.token).send({ reason: "Not mine at all" })).status).toBe(404);
    expect((await api("patch", `/lawyers/consultations/${id}/cancel`, client.token).send({ reason: "Wrong portal" })).status).toBe(403);
  });

  it("cancels, closes the case, cancels the appointment, notifies the client and audits", async () => {
    const res = await api("patch", `/lawyers/consultations/${id}/cancel`, lawyer.token).send({ reason: "Court session moved to that day" });
    expect(res.status).toBe(200);
    expect(res.body.data).toMatchObject({ status: "CANCELLED", cancelReason: "Court session moved to that day" });

    const legalCase = await prisma.case.findUnique({ where: { consultationId: id } });
    expect(legalCase).toMatchObject({ status: "CLOSED", nextAction: "Cancelled by lawyer" });
    const appt = await prisma.appointment.findFirst({ where: { consultationId: id } });
    expect(appt).toMatchObject({ status: "CANCELLED", cancelReason: "Consultation cancelled by the lawyer." });
    const note = await prisma.notification.findFirst({ where: { userId: client.user.id, title: "Consultation cancelled" } });
    expect(note.body).toContain("Court session moved to that day");
    const log = await prisma.auditLog.findFirst({ where: { entityType: "Consultation", entityId: String(id), action: "consultation.cancel" } });
    expect(log).toMatchObject({ actorId: lawyer.user.id, after: { status: "CANCELLED", by: "lawyer" } });

    const mine = await api("get", `/clients/consultations/${id}`, client.token);
    expect(mine.body.data.status).toBe("CANCELLED");
    // A second cancel is a conflict.
    expect((await api("patch", `/lawyers/consultations/${id}/cancel`, lawyer.token).send({ reason: "Again please" })).status).toBe(409);
  });
});

describe("review replies and reports", () => {
  let lawyer;
  let other;
  let client;
  let reviewId;

  beforeAll(async () => {
    lawyer = await approvedLawyer();
    other = await approvedLawyer();
    client = await registerClient({ fullName: "Review Writer" });
    // A completed consultation (completion needs a past start, so it is set up directly).
    const c = await prisma.consultation.create({
      data: { clientId: client.user.id, lawyerId: lawyer.user.id, issueType: "FAMILY", subject: "Past consultation", requestedStart: new Date(Date.now() - 86400000), description: "A completed consultation used for review tests.", status: "COMPLETED", completedAt: new Date() },
    });
    const r = await api("post", `/lawyers/${lawyer.user.id}/reviews`, client.token).send({ consultationId: c.id, rating: 2, comment: "Late and unprepared." });
    expect(r.status).toBe(201);
    reviewId = r.body.data.id;
  });

  it("lets the lawyer reply once, edit it, and shows it publicly", async () => {
    const first = await api("put", `/lawyers/reviews/${reviewId}/reply`, lawyer.token).send({ reply: "Sorry for the delay, the court ran late." });
    expect(first.status).toBe(200);
    expect(first.body.data.reply.text).toBe("Sorry for the delay, the court ran late.");
    await api("put", `/lawyers/reviews/${reviewId}/reply`, lawyer.token).send({ reply: "Sorry again, the court session ran over." });
    expect(await prisma.notification.count({ where: { userId: client.user.id, title: "The lawyer replied to your review" } })).toBe(1);

    const pub = await api("get", `/lawyers/${lawyer.user.id}/reviews`);
    expect(pub.body.data[0].reply.text).toBe("Sorry again, the court session ran over.");
    expect(pub.body.data[0]).not.toHaveProperty("report");
  });

  it("blocks other lawyers, clients and bad input", async () => {
    expect((await api("put", `/lawyers/reviews/${reviewId}/reply`, other.token).send({ reply: "Not my review" })).status).toBe(404);
    expect((await api("post", `/lawyers/reviews/${reviewId}/report`, other.token).send({ reason: "Trying to report others" })).status).toBe(404);
    expect((await api("put", `/lawyers/reviews/${reviewId}/reply`, client.token).send({ reply: "Client replying" })).status).toBe(403);
    expect((await api("put", `/lawyers/reviews/${reviewId}/reply`, lawyer.token).send({ reply: "" })).status).toBe(422);
    expect((await api("post", `/lawyers/reviews/${reviewId}/report`, lawyer.token).send({ reason: "short" })).status).toBe(422);
  });

  it("reports once, notifies admins, and shows up in the admin queue and badge", async () => {
    const res = await api("post", `/lawyers/reviews/${reviewId}/report`, lawyer.token).send({ reason: "This client never attended the session." });
    expect(res.status).toBe(200);
    expect((await api("post", `/lawyers/reviews/${reviewId}/report`, lawyer.token).send({ reason: "Reporting it a second time" })).status).toBe(409);
    expect(await prisma.notification.count({ where: { title: "Review reported", user: { role: "ADMIN" } } })).toBeGreaterThan(0);

    const queue = await api("get", "/admin/reviews?reported=true&limit=100", admin);
    const item = queue.body.data.find((r) => r.id === reviewId);
    expect(item.report.reason).toBe("This client never attended the session.");
    expect(queue.body.data.every((r) => r.report)).toBe(true);
    const dash = await api("get", "/admin/dashboard", admin);
    expect(dash.body.data.reviewsReported).toBeGreaterThanOrEqual(1);
  });

  it("admin keeps the review: report closed, lawyer told, audit-logged", async () => {
    const res = await api("patch", `/admin/reviews/${reviewId}/status`, admin).send({ status: "PUBLISHED", reason: "Within the rules" });
    expect(res.status).toBe(200);
    expect(res.body.data).toMatchObject({ status: "PUBLISHED", report: null });
    expect(await prisma.notification.count({ where: { userId: lawyer.user.id, title: "Review report closed" } })).toBe(1);
    expect(await prisma.auditLog.count({ where: { action: "review.report_dismiss", entityId: String(reviewId) } })).toBe(1);
    // Nothing to dismiss any more: back to the normal "already published" conflict.
    expect((await api("patch", `/admin/reviews/${reviewId}/status`, admin).send({ status: "PUBLISHED" })).status).toBe(409);
  });

  it("a second report then hide: rating recalculated, both sides told", async () => {
    expect((await api("post", `/lawyers/reviews/${reviewId}/report`, lawyer.token).send({ reason: "New evidence about the client's claim." })).status).toBe(200);
    const res = await api("patch", `/admin/reviews/${reviewId}/status`, admin).send({ status: "HIDDEN", reason: "Unverified claim" });
    expect(res.status).toBe(200);
    expect(res.body.data.report).toBeNull();
    const profile = await prisma.lawyerProfile.findUnique({ where: { userId: lawyer.user.id } });
    expect(profile.ratingCount).toBe(0);
    expect(await prisma.notification.count({ where: { userId: lawyer.user.id, title: "Reported review hidden" } })).toBe(1);
    // Hidden reviews cannot be reported again.
    expect((await api("post", `/lawyers/reviews/${reviewId}/report`, lawyer.token).send({ reason: "Reporting a hidden review" })).status).toBe(409);
  });

  it("removes the reply", async () => {
    expect((await api("delete", `/lawyers/reviews/${reviewId}/reply`, lawyer.token)).status).toBe(204);
    const own = await api("get", "/lawyers/reviews", lawyer.token);
    expect(own.body.data.find((r) => r.id === reviewId).reply).toBeNull();
  });
});

describe("client reviews page", () => {
  it("lists the client's own reviews with the lawyer's reply, and the lawyer is notified", async () => {
    const lawyer = await approvedLawyer();
    const client = await registerClient({ fullName: "Page Reviewer" });
    const other = await registerClient();
    const c = await prisma.consultation.create({
      data: { clientId: client.user.id, lawyerId: lawyer.user.id, issueType: "BUSINESS", subject: "Done consultation", requestedStart: new Date(Date.now() - 86400000), description: "A completed consultation used for the client reviews page.", status: "COMPLETED", completedAt: new Date() },
    });
    // Before reviewing: the consultation is waiting for a review.
    const waiting = await api("get", "/clients/consultations?status=COMPLETED", client.token);
    expect(waiting.body.data.find((x) => x.id === c.id).canReview).toBe(true);

    const r = await api("post", `/lawyers/${lawyer.user.id}/reviews`, client.token).send({ consultationId: c.id, rating: 5, comment: "Very helpful and clear." });
    expect(r.status).toBe(201);
    expect(await prisma.notification.count({ where: { userId: lawyer.user.id, title: "New review" } })).toBe(1);
    await api("put", `/lawyers/reviews/${r.body.data.id}/reply`, lawyer.token).send({ reply: "Thank you for the kind words." });
    const note = await prisma.notification.findFirst({ where: { userId: client.user.id, title: "The lawyer replied to your review" } });
    expect(note.link).toBe("#reviews");

    const mine = await api("get", "/clients/reviews", client.token);
    expect(mine.status).toBe(200);
    expect(mine.body.data).toEqual([expect.objectContaining({ id: r.body.data.id, rating: 5, status: "PUBLISHED", reply: expect.objectContaining({ text: "Thank you for the kind words." }), lawyer: expect.objectContaining({ id: lawyer.user.id }) })]);
    expect((await api("get", "/clients/reviews", other.token)).body.data).toEqual([]);
    expect((await api("get", "/clients/reviews", lawyer.token)).status).toBe(403);
  });
});
