/* Phase 5: cases, appointments, schedule and dashboards. */
"use strict";

const prisma = require("../src/config/database");
const { app, request, auth, registerClient, loginAs, approvedLawyer, slot, requestConsultation } = require("./helpers");

afterAll(() => prisma.$disconnect());

/** A client + approved lawyer with an accepted consultation, i.e. an open case. */
async function openCase() {
  const lawyer = await approvedLawyer();
  const client = await registerClient();
  const c = (await requestConsultation(client.token, lawyer.user.id, slot(3))).body.data;
  const accepted = await request(app).patch(`/api/v1/lawyers/consultations/${c.id}/respond`).set(auth(lawyer.token)).send({ decision: "ACCEPT" });
  return { lawyer, client, consultationId: c.id, caseId: accepted.body.data.caseId };
}

const setStatus = (token, id, status) => request(app).patch(`/api/v1/cases/${id}/status`).set(auth(token)).send({ status });
const addUpdate = (token, id, body) => request(app).post(`/api/v1/lawyers/cases/${id}/updates`).set(auth(token)).send(body);

// ---------------------------------------------------------------------------
describe("case access", () => {
  it("client (own), assigned lawyer and admin can read; others get 404", async () => {
    const { lawyer, client, caseId } = await openCase();
    const other = await registerClient();
    const otherLawyer = await approvedLawyer();
    const admin = await loginAs("admin@lawpulse.test", "admin");
    const get = (token) => request(app).get(`/api/v1/cases/${caseId}`).set(auth(token));

    expect((await get(client.token)).status).toBe(200);
    expect((await get(lawyer.token)).status).toBe(200);
    expect((await get(admin)).status).toBe(200);
    expect((await get(other.token)).status).toBe(404);
    expect((await get(otherLawyer.token)).status).toBe(404);
    expect((await request(app).get(`/api/v1/lawyers/cases/${caseId}`).set(auth(otherLawyer.token))).status).toBe(404);
  });

  it("lawyer case list is scoped and carries counts per status", async () => {
    const { lawyer, caseId } = await openCase();
    const res = await request(app).get("/api/v1/lawyers/cases").set(auth(lawyer.token));
    expect(res.body.data.map((c) => c.id)).toEqual([caseId]);
    expect(res.body.meta.counts).toEqual({ OPEN: 0, IN_PROGRESS: 1, UNDER_REVIEW: 0, CLOSED: 0 });
  });

  it("client case list shows only the client's own cases; lawyers cannot use it", async () => {
    const { lawyer, client, caseId } = await openCase();
    const other = await registerClient();
    const mine = await request(app).get("/api/v1/clients/cases").set(auth(client.token));
    expect(mine.status).toBe(200);
    expect(mine.body.data.map((c) => c.id)).toEqual([caseId]);
    expect(mine.body.data[0].lawyer.fullName).toBeTruthy();
    expect(mine.body.meta.counts.IN_PROGRESS).toBe(1);
    expect((await request(app).get("/api/v1/clients/cases").set(auth(other.token))).body.data).toEqual([]);
    expect((await request(app).get("/api/v1/clients/cases").set(auth(lawyer.token))).status).toBe(403);
  });
});

// ---------------------------------------------------------------------------
describe("case status", () => {
  it("follows the allowed transitions and closing cancels future appointments", async () => {
    const { lawyer, client, caseId } = await openCase();
    expect((await setStatus(lawyer.token, caseId, "under_review")).body.data.status).toBe("UNDER_REVIEW");
    expect((await setStatus(lawyer.token, caseId, "UNDER_REVIEW")).status).toBe(409); // same status
    expect((await setStatus(lawyer.token, caseId, "IN_PROGRESS")).status).toBe(200);
    expect((await setStatus(lawyer.token, caseId, "OPEN")).status).toBe(409); // not allowed backwards

    const closed = await setStatus(lawyer.token, caseId, "CLOSED");
    expect(closed.status).toBe(200);
    expect(closed.body.data).toMatchObject({ status: "CLOSED", dueDate: null, nextAction: "Closed" });
    expect(closed.body.data.closedAt).toBeTruthy();
    expect(await prisma.appointment.count({ where: { caseId, status: "SCHEDULED" } })).toBe(0);
    expect((await setStatus(lawyer.token, caseId, "IN_PROGRESS")).status).toBe(409); // final

    // One notification per successful change: UNDER_REVIEW, IN_PROGRESS, CLOSED (refused changes send none).
    expect(await prisma.notification.count({ where: { userId: client.user.id, title: "Case status updated" } })).toBe(3);
  });

  it("clients and other lawyers cannot change the status", async () => {
    const { client, caseId } = await openCase();
    const other = await approvedLawyer();
    expect((await setStatus(client.token, caseId, "CLOSED")).status).toBe(403);
    expect((await setStatus(other.token, caseId, "CLOSED")).status).toBe(404);
  });
});

// ---------------------------------------------------------------------------
describe("case updates", () => {
  it("hides private notes from the client and can book the next appointment", async () => {
    const { lawyer, client, caseId } = await openCase();
    expect((await addUpdate(lawyer.token, caseId, { note: "Internal: check the 2019 contract first.", visibleToClient: false })).status).toBe(201);
    const next = slot(7);
    const res = await addUpdate(lawyer.token, caseId, {
      note: "Drafted the legal notice for the supplier.", nextAction: "Send notice", nextAppointment: { startsAt: next, durationMinutes: 45 },
    });
    expect(res.status).toBe(201);
    expect(res.body.data.appointment).toMatchObject({ status: "SCHEDULED", startsAt: next });
    expect(res.body.data.case).toMatchObject({ nextAction: "Send notice" });
    expect(res.body.data.case.dueDate).toMatch(/^\d{4}-\d{2}-\d{2}$/);

    const clientView = await request(app).get(`/api/v1/cases/${caseId}`).set(auth(client.token));
    expect(clientView.body.data.updates.map((u) => u.note)).toEqual(["Drafted the legal notice for the supplier."]);
    expect(clientView.body.data.updates[0]).not.toHaveProperty("visibleToClient");
    const lawyerView = await request(app).get(`/api/v1/cases/${caseId}`).set(auth(lawyer.token));
    expect(lawyerView.body.data.updates).toHaveLength(2);
    expect(lawyerView.body.data.appointments).toHaveLength(2);
  });

  it("validates notes and times, refuses closed cases and overlapping appointments", async () => {
    const { lawyer, caseId } = await openCase();
    expect((await addUpdate(lawyer.token, caseId, { note: "short" })).status).toBe(422);
    expect((await addUpdate(lawyer.token, caseId, { note: "A valid note here.", nextAppointment: { startsAt: slot(-1) } })).status).toBe(422);

    // The consultation appointment occupies slot(3) 10:00-11:00 UTC.
    const clash = await addUpdate(lawyer.token, caseId, { note: "Another meeting please.", nextAppointment: { startsAt: slot(3, 10, 30) } });
    expect(clash.status).toBe(409);

    await setStatus(lawyer.token, caseId, "CLOSED");
    expect((await addUpdate(lawyer.token, caseId, { note: "Too late for this one." })).status).toBe(409);
  });
});

// ---------------------------------------------------------------------------
describe("appointments", () => {
  it("lawyer creates one for an own case; others cannot", async () => {
    const { lawyer, client, caseId } = await openCase();
    const other = await approvedLawyer();
    const body = { caseId, startsAt: slot(8), durationMinutes: 30, mode: "in_person", label: "Sign documents" };

    const res = await request(app).post("/api/v1/appointments").set(auth(lawyer.token)).send(body);
    expect(res.status).toBe(201);
    expect(res.body.data).toMatchObject({ label: "Sign documents", mode: "IN_PERSON", client: { id: client.user.id } });

    expect((await request(app).post("/api/v1/appointments").set(auth(other.token)).send(body)).status).toBe(404);
    expect((await request(app).post("/api/v1/appointments").set(auth(client.token)).send(body)).status).toBe(403);
    expect((await request(app).post("/api/v1/appointments").set(auth(lawyer.token)).send(body)).status).toBe(409); // same time again
    expect((await request(app).post("/api/v1/appointments").set(auth(lawyer.token)).send({ startsAt: slot(9) })).status).toBe(422);
  });

  it("each side lists only its own appointments", async () => {
    const one = await openCase();
    const two = await openCase();
    const clientList = await request(app).get("/api/v1/appointments").set(auth(one.client.token));
    expect(clientList.status).toBe(200);
    expect(clientList.body.data.every((a) => a.client.id === one.client.user.id)).toBe(true);
    expect(clientList.body.data).toHaveLength(1);
    const appt = clientList.body.data[0];
    expect((await request(app).get(`/api/v1/appointments/${appt.id}`).set(auth(two.client.token))).status).toBe(404);
    expect((await request(app).get(`/api/v1/appointments/${appt.id}`).set(auth(two.lawyer.token))).status).toBe(404);
  });

  it("lawyer reschedules (overlap-checked) and can only mark the outcome after the start", async () => {
    const { lawyer, caseId } = await openCase();
    const a = (await request(app).post("/api/v1/appointments").set(auth(lawyer.token)).send({ caseId, startsAt: slot(10) })).body.data;
    const patch = (body) => request(app).patch(`/api/v1/appointments/${a.id}`).set(auth(lawyer.token)).send(body);

    expect((await patch({ status: "COMPLETED" })).status).toBe(409); // not started
    expect((await patch({ startsAt: slot(3, 10, 15) })).status).toBe(409); // overlaps the consultation
    const moved = await patch({ startsAt: slot(11), durationMinutes: 90 });
    expect(moved.status).toBe(200);
    expect(new Date(moved.body.data.endsAt) - new Date(moved.body.data.startsAt)).toBe(90 * 60000);
    expect((await patch({ status: "COMPLETED", label: "x y" })).status).toBe(422);
  });

  it("either participant cancels with DELETE; strangers get 404", async () => {
    const { lawyer, client, caseId } = await openCase();
    const a = (await request(app).post("/api/v1/appointments").set(auth(lawyer.token)).send({ caseId, startsAt: slot(12) })).body.data;
    const stranger = await registerClient();
    expect((await request(app).delete(`/api/v1/appointments/${a.id}`).set(auth(stranger.token))).status).toBe(404);

    const res = await request(app).delete(`/api/v1/appointments/${a.id}?reason=Travelling`).set(auth(client.token));
    expect(res.status).toBe(204);
    const row = await prisma.appointment.findUnique({ where: { id: a.id } });
    expect(row).toMatchObject({ status: "CANCELLED", cancelReason: "Travelling" });
    expect(await prisma.notification.count({ where: { userId: lawyer.user.id, title: "Appointment cancelled" } })).toBe(1);
    expect((await request(app).delete(`/api/v1/appointments/${a.id}`).set(auth(client.token))).status).toBe(409);
  });
});

// ---------------------------------------------------------------------------
describe("schedule and dashboards", () => {
  it("lawyer schedule lists upcoming appointments", async () => {
    const { lawyer } = await openCase();
    const res = await request(app).get("/api/v1/lawyers/schedule?days=7").set(auth(lawyer.token));
    expect(res.status).toBe(200);
    expect(res.body.data.timezone).toBe("Africa/Cairo");
    expect(res.body.data.upcoming).toHaveLength(1);
    expect((await request(app).get("/api/v1/lawyers/schedule?days=100").set(auth(lawyer.token))).status).toBe(422);
  });

  it("client dashboard counts only the client's own data", async () => {
    const { client } = await openCase();
    const res = await request(app).get("/api/v1/clients/dashboard").set(auth(client.token));
    expect(res.status).toBe(200);
    expect(res.body.data.stats).toMatchObject({ activeRequests: 1, upcomingAppointments: 1, documents: 0 });
    expect(res.body.data.nextAppointment).toBeTruthy();
    expect(res.body.data.recentConsultations).toHaveLength(1);
  });

  it("lawyer dashboard shows real rating, cases and requests", async () => {
    const mona = await loginAs("lawyer@lawpulse.test", "lawyer");
    const res = await request(app).get("/api/v1/lawyers/dashboard").set(auth(mona));
    expect(res.status).toBe(200);
    expect(res.body.data).toMatchObject({ verificationStatus: "APPROVED", rating: { average: 4.5, count: 2 } });
    expect(res.body.data.caseCounts.IN_PROGRESS).toBeGreaterThanOrEqual(1);

    const { lawyer } = await openCase();
    const fresh = await request(app).get("/api/v1/lawyers/dashboard").set(auth(lawyer.token));
    expect(fresh.body.data.stats).toMatchObject({ activeCases: 1, pendingRequests: 0 });
  });
});
