/* Phase 5: availability and consultations (request, respond, cancel, complete, double-booking). */
"use strict";

const prisma = require("../src/config/database");
const { zonedParts } = require("../src/utils/time");
const {
  app, request, auth, registerClient, registerLawyer, loginAs, approvedLawyer, slot, requestConsultation,
} = require("./helpers");

afterAll(() => prisma.$disconnect());

const respond = (token, id, decision, note) =>
  request(app).patch(`/api/v1/lawyers/consultations/${id}/respond`).set(auth(token)).send({ decision, ...(note && { note }) });

// ---------------------------------------------------------------------------
describe("availability", () => {
  it("returns the seeded weekly windows in Cairo time", async () => {
    const token = await loginAs("lawyer@lawpulse.test", "lawyer");
    const res = await request(app).get("/api/v1/lawyers/availability").set(auth(token));
    expect(res.status).toBe(200);
    expect(res.body.data.timezone).toBe("Africa/Cairo");
    expect(res.body.data.slots).toHaveLength(5);
    expect(res.body.data.slots[0]).toEqual({ weekday: 0, day: "Sunday", startTime: "10:00", endTime: "16:00" });
  });

  it("replaces the week and rejects invalid windows", async () => {
    const { token } = await registerLawyer(); // pending lawyers may prepare availability
    const put = (slots) => request(app).put("/api/v1/lawyers/availability").set(auth(token)).send({ slots });

    expect((await put([{ weekday: 1, startTime: "09:00", endTime: "12:00" }, { weekday: 1, startTime: "11:00", endTime: "14:00" }])).status).toBe(422);
    expect((await put([{ weekday: 1, startTime: "09:00", endTime: "09:30" }])).status).toBe(422); // shorter than a consultation
    expect((await put([{ weekday: 9, startTime: "9am", endTime: "12:00" }])).status).toBe(422);

    const ok = await put([{ weekday: 2, startTime: "13:00", endTime: "17:00" }, { weekday: 2, startTime: "09:00", endTime: "12:00" }]);
    expect(ok.status).toBe(200);
    expect(ok.body.data.slots.map((s) => s.startTime)).toEqual(["09:00", "13:00"]);
    const cleared = await put([]);
    expect(cleared.body.data.slots).toEqual([]);
  });

  it("is lawyer-only", async () => {
    const { token } = await registerClient();
    expect((await request(app).get("/api/v1/lawyers/availability").set(auth(token))).status).toBe(403);
  });
});

// ---------------------------------------------------------------------------
describe("client: request a consultation", () => {
  it("creates a PENDING request and notifies the lawyer", async () => {
    const lawyer = await approvedLawyer();
    const client = await registerClient();
    const res = await requestConsultation(client.token, lawyer.user.id, slot(3));
    expect(res.status).toBe(201);
    expect(res.body.data).toMatchObject({
      status: "PENDING", issueType: "CONTRACT_REVIEW", mode: "ONLINE", caseId: null, canReview: false,
      client: { id: client.user.id }, lawyer: { id: lawyer.user.id },
    });
    expect(new Date(res.body.data.requestedEnd) - new Date(res.body.data.requestedStart)).toBe(60 * 60000);
    expect(await prisma.notification.count({ where: { userId: lawyer.user.id, title: "New consultation request" } })).toBe(1);
  });

  it("validates the time: not past, not within an hour, not more than 90 days ahead, needs a time zone", async () => {
    const lawyer = await approvedLawyer();
    const { token } = await registerClient();
    expect((await requestConsultation(token, lawyer.user.id, slot(-1))).status).toBe(422);
    expect((await requestConsultation(token, lawyer.user.id, new Date(Date.now() + 10 * 60000).toISOString())).status).toBe(422);
    expect((await requestConsultation(token, lawyer.user.id, slot(120))).status).toBe(422);
    expect((await requestConsultation(token, lawyer.user.id, "2030-01-01T10:00:00")).status).toBe(422); // no offset
  });

  it("rejects a time outside the lawyer's weekly availability (Mona: Sun-Thu)", async () => {
    const mona = await prisma.user.findUnique({ where: { email: "lawyer@lawpulse.test" } });
    const { token } = await registerClient();
    let friday;
    for (let d = 2; d < 10 && !friday; d++) if (zonedParts(new Date(slot(d))).weekday === 5) friday = slot(d);
    const res = await requestConsultation(token, mona.id, friday);
    expect(res.status).toBe(422);
    expect(res.body.errors[0].message).toMatch(/not available/);
  });

  it("only books approved lawyers", async () => {
    const pending = await prisma.user.findUnique({ where: { email: "omar@lawpulse.test" } });
    const { token } = await registerClient();
    expect((await requestConsultation(token, pending.id, slot(3))).status).toBe(404);
  });

  it("refuses a lawyer with no availability, a mode they do not offer, and a second pending request", async () => {
    const { token } = await registerClient();
    const noHours = await approvedLawyer();
    await request(app).put("/api/v1/lawyers/availability").set(auth(noHours.token)).send({ slots: [] });
    expect((await requestConsultation(token, noHours.user.id, slot(3))).status).toBe(409);

    const onlineOnly = await approvedLawyer({ consultationMode: "ONLINE" });
    expect((await requestConsultation(token, onlineOnly.user.id, slot(3), { mode: "in_person" })).status).toBe(422);

    expect((await requestConsultation(token, onlineOnly.user.id, slot(3))).status).toBe(201);
    expect((await requestConsultation(token, onlineOnly.user.id, slot(4))).status).toBe(409);
  });

  it("lists and shows only the client's own consultations", async () => {
    const lawyer = await approvedLawyer();
    const a = await registerClient();
    const b = await registerClient();
    const mine = (await requestConsultation(a.token, lawyer.user.id, slot(3))).body.data;

    const list = await request(app).get("/api/v1/clients/consultations").set(auth(a.token));
    expect(list.body.data.map((c) => c.id)).toEqual([mine.id]);
    expect((await request(app).get(`/api/v1/clients/consultations/${mine.id}`).set(auth(b.token))).status).toBe(404);
    expect((await request(app).patch(`/api/v1/clients/consultations/${mine.id}/cancel`).set(auth(b.token)).send({})).status).toBe(404);
  });
});

// ---------------------------------------------------------------------------
describe("lawyer: respond", () => {
  it("accepting creates a case and an appointment, and notifies the client", async () => {
    const lawyer = await approvedLawyer();
    const client = await registerClient();
    const c = (await requestConsultation(client.token, lawyer.user.id, slot(4))).body.data;

    const res = await respond(lawyer.token, c.id, "accept", "See you then.");
    expect(res.status).toBe(200);
    expect(res.body.data).toMatchObject({ status: "ACCEPTED", responseNote: "See you then." });
    expect(res.body.data.caseId).toBeTruthy();

    const legalCase = await prisma.case.findUnique({ where: { id: res.body.data.caseId } });
    expect(legalCase).toMatchObject({ status: "IN_PROGRESS", clientId: client.user.id, lawyerId: lawyer.user.id });
    const appt = await prisma.appointment.findFirst({ where: { consultationId: c.id } });
    expect(appt).toMatchObject({ status: "SCHEDULED", caseId: legalCase.id });
    expect(appt.startsAt.toISOString()).toBe(c.requestedStart);
    expect(await prisma.notification.count({ where: { userId: client.user.id, title: "Consultation accepted" } })).toBe(1);

    expect((await respond(lawyer.token, c.id, "accept")).status).toBe(409);
  });

  it("rejecting records the note", async () => {
    const lawyer = await approvedLawyer();
    const client = await registerClient();
    const c = (await requestConsultation(client.token, lawyer.user.id, slot(4))).body.data;
    const res = await respond(lawyer.token, c.id, "REJECT", "I am fully booked.");
    expect(res.body.data).toMatchObject({ status: "REJECTED", responseNote: "I am fully booked.", caseId: null });
  });

  it("other lawyers cannot see or answer the request; pending lawyers have no access", async () => {
    const lawyer = await approvedLawyer();
    const other = await approvedLawyer();
    const pending = await registerLawyer();
    const client = await registerClient();
    const c = (await requestConsultation(client.token, lawyer.user.id, slot(4))).body.data;

    expect((await request(app).get(`/api/v1/lawyers/consultations/${c.id}`).set(auth(other.token))).status).toBe(404);
    expect((await respond(other.token, c.id, "ACCEPT")).status).toBe(404);
    const otherList = await request(app).get("/api/v1/lawyers/consultations").set(auth(other.token));
    expect(otherList.body.data).toEqual([]);
    expect((await request(app).get("/api/v1/lawyers/consultations").set(auth(pending.token))).status).toBe(403);
    expect((await request(app).get("/api/v1/lawyers/consultations").set(auth(client.token))).status).toBe(403);
  });

  it("prevents double-booking: a second request for the same time cannot be accepted", async () => {
    const lawyer = await approvedLawyer();
    const a = await registerClient();
    const b = await registerClient();
    const time = slot(5);
    const ca = (await requestConsultation(a.token, lawyer.user.id, time)).body.data;
    const cb = (await requestConsultation(b.token, lawyer.user.id, time)).body.data;
    expect((await respond(lawyer.token, ca.id, "ACCEPT")).status).toBe(200);
    expect((await respond(lawyer.token, cb.id, "ACCEPT")).status).toBe(409);
    // And a new request for a booked time is refused straight away.
    const c = await registerClient();
    expect((await requestConsultation(c.token, lawyer.user.id, time)).status).toBe(409);
  });

  it("prevents double-booking even when both accepts arrive at the same moment", async () => {
    const lawyer = await approvedLawyer();
    const time = slot(6, 11, 30);
    const ids = [];
    for (let i = 0; i < 3; i++) {
      const client = await registerClient();
      ids.push((await requestConsultation(client.token, lawyer.user.id, time)).body.data.id);
    }
    const results = await Promise.all(ids.map((id) => respond(lawyer.token, id, "ACCEPT")));
    expect(results.map((r) => r.status).sort()).toEqual([200, 409, 409]);
    expect(await prisma.appointment.count({ where: { lawyerId: lawyer.user.id, status: "SCHEDULED" } })).toBe(1);
  });

  it("cannot accept a request whose time has passed", async () => {
    const lawyer = await approvedLawyer();
    const client = await registerClient();
    const c = (await requestConsultation(client.token, lawyer.user.id, slot(3))).body.data;
    await prisma.consultation.update({ where: { id: c.id }, data: { requestedStart: new Date(Date.now() - 3600000) } });
    const res = await respond(lawyer.token, c.id, "ACCEPT");
    expect(res.status).toBe(409);
    const view = await request(app).get(`/api/v1/lawyers/consultations/${c.id}`).set(auth(lawyer.token));
    expect(view.body.data.isExpired).toBe(true);
  });
});

// ---------------------------------------------------------------------------
describe("cancel and complete", () => {
  it("client cancels an accepted consultation: appointment cancelled, case closed, lawyer notified", async () => {
    const lawyer = await approvedLawyer();
    const client = await registerClient();
    const c = (await requestConsultation(client.token, lawyer.user.id, slot(4))).body.data;
    const accepted = (await respond(lawyer.token, c.id, "ACCEPT")).body.data;

    const res = await request(app).patch(`/api/v1/clients/consultations/${c.id}/cancel`).set(auth(client.token)).send({ reason: "Settled privately." });
    expect(res.status).toBe(200);
    expect(res.body.data).toMatchObject({ status: "CANCELLED", cancelReason: "Settled privately." });
    expect((await prisma.appointment.findFirst({ where: { consultationId: c.id } })).status).toBe("CANCELLED");
    expect((await prisma.case.findUnique({ where: { id: accepted.caseId } })).status).toBe("CLOSED");
    expect(await prisma.notification.count({ where: { userId: lawyer.user.id, title: "Consultation cancelled" } })).toBe(1);

    expect((await request(app).patch(`/api/v1/clients/consultations/${c.id}/cancel`).set(auth(client.token)).send({})).status).toBe(409);
  });

  it("lawyer completes only after the start; then the client may review", async () => {
    const lawyer = await approvedLawyer();
    const client = await registerClient();
    const c = (await requestConsultation(client.token, lawyer.user.id, slot(4))).body.data;
    await respond(lawyer.token, c.id, "ACCEPT");
    const complete = () => request(app).patch(`/api/v1/lawyers/consultations/${c.id}/complete`).set(auth(lawyer.token));

    expect((await complete()).status).toBe(409); // not started yet

    // Move the consultation into the past (as if the meeting happened).
    const past = new Date(Date.now() - 2 * 3600000);
    await prisma.consultation.update({ where: { id: c.id }, data: { requestedStart: past } });
    const res = await complete();
    expect(res.status).toBe(200);
    expect(res.body.data).toMatchObject({ status: "COMPLETED", canReview: true });
    expect((await prisma.appointment.findFirst({ where: { consultationId: c.id } })).status).toBe("COMPLETED");

    // A completed consultation cannot be cancelled any more.
    expect((await request(app).patch(`/api/v1/clients/consultations/${c.id}/cancel`).set(auth(client.token)).send({})).status).toBe(409);
  });

  it("only accepted consultations can be completed", async () => {
    const lawyer = await approvedLawyer();
    const client = await registerClient();
    const c = (await requestConsultation(client.token, lawyer.user.id, slot(4))).body.data;
    expect((await request(app).patch(`/api/v1/lawyers/consultations/${c.id}/complete`).set(auth(lawyer.token))).status).toBe(409);
  });
});
