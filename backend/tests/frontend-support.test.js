/* Phase 10 backend additions: chat, public availability, admin numbers for the pages, static web app. */
"use strict";

const prisma = require("../src/config/database");
const { app, request, auth, registerClient, loginAs, approvedLawyer, slot, requestConsultation } = require("./helpers");

afterAll(() => prisma.$disconnect());

async function acceptedPair() {
  const lawyer = await approvedLawyer();
  const client = await registerClient();
  const c = (await requestConsultation(client.token, lawyer.user.id, slot(4))).body.data;
  await request(app).patch(`/api/v1/lawyers/consultations/${c.id}/respond`).set(auth(lawyer.token)).send({ decision: "ACCEPT" });
  return { lawyer, client, consultationId: c.id };
}

describe("chat", () => {
  it("opens a conversation once a consultation is accepted; only the two sides can use it", async () => {
    const lawyer = await approvedLawyer();
    const client = await registerClient();
    const pending = (await requestConsultation(client.token, lawyer.user.id, slot(4))).body.data;
    expect((await request(app).get("/api/v1/conversations").set(auth(client.token))).body.data).toHaveLength(0); // not accepted yet

    await request(app).patch(`/api/v1/lawyers/consultations/${pending.id}/respond`).set(auth(lawyer.token)).send({ decision: "ACCEPT" });
    const list = await request(app).get("/api/v1/conversations").set(auth(client.token));
    expect(list.body.data).toHaveLength(1);
    const conv = list.body.data[0];
    expect(conv.other).toMatchObject({ id: lawyer.user.id, role: "LAWYER" });
    expect((await request(app).get("/api/v1/conversations").set(auth(client.token))).body.data).toHaveLength(1); // not duplicated

    const sent = await request(app).post(`/api/v1/conversations/${conv.id}/messages`).set(auth(client.token)).send({ body: "Hello, I uploaded the contract." });
    expect(sent.status).toBe(201);
    expect(sent.body.data).toMatchObject({ mine: true, body: "Hello, I uploaded the contract." });

    const lawyerList = await request(app).get("/api/v1/conversations").set(auth(lawyer.token));
    expect(lawyerList.body.data[0]).toMatchObject({ id: conv.id, unreadCount: 1, lastMessage: { mine: false } });
    const read = await request(app).get(`/api/v1/conversations/${conv.id}/messages`).set(auth(lawyer.token));
    expect(read.body.data.messages.map((m) => [m.body, m.mine])).toEqual([["Hello, I uploaded the contract.", false]]);
    expect((await request(app).get("/api/v1/conversations").set(auth(lawyer.token))).body.data[0].unreadCount).toBe(0);

    const stranger = await registerClient();
    expect((await request(app).get(`/api/v1/conversations/${conv.id}/messages`).set(auth(stranger.token))).status).toBe(404);
    expect((await request(app).post(`/api/v1/conversations/${conv.id}/messages`).set(auth(stranger.token)).send({ body: "hi" })).status).toBe(404);
    expect((await request(app).post(`/api/v1/conversations/${conv.id}/messages`).set(auth(client.token)).send({ body: "   " })).status).toBe(422);
    const admin = await loginAs("admin@lawpulse.test", "admin");
    expect((await request(app).get("/api/v1/conversations").set(auth(admin))).status).toBe(403);
  });
});

describe("public availability", () => {
  it("shows weekly hours of approved lawyers only", async () => {
    const mona = await prisma.user.findUnique({ where: { email: "lawyer@lawpulse.test" } });
    const res = await request(app).get(`/api/v1/lawyers/${mona.id}/availability`);
    expect(res.status).toBe(200);
    expect(res.body.data.slots.length).toBeGreaterThan(0);
    const pending = await prisma.lawyerProfile.findFirst({ where: { verificationStatus: "PENDING" } });
    expect((await request(app).get(`/api/v1/lawyers/${pending.userId}/availability`)).status).toBe(404);
  });
});

describe("admin numbers used by the pages", () => {
  it("dashboard has sign-ups per day and the counts the cards show", async () => {
    const admin = await loginAs("admin@lawpulse.test", "admin");
    await registerClient();
    const d = (await request(app).get("/api/v1/admin/dashboard").set(auth(admin))).body.data;
    expect(d.signupsByDay).toHaveLength(7);
    expect(d.signupsByDay[6].count).toBeGreaterThanOrEqual(1); // the client registered just now
    expect(d.users.lawyersApproved).toBe(await prisma.lawyerProfile.count({ where: { verificationStatus: "APPROVED", user: { status: "ACTIVE" } } }));
    expect(d.users.clientsActive).toBe(await prisma.user.count({ where: { role: "CLIENT", status: "ACTIVE" } }));
    expect(d.complaints).toHaveProperty("unassigned");

    const clients = await request(app).get("/api/v1/admin/clients?q=client@lawpulse").set(auth(admin));
    expect(clients.body.data[0].consultationCount).toBeGreaterThan(0);

    const pays = await request(app).get("/api/v1/admin/payments").set(auth(admin));
    expect(pays.body.meta.totals).toEqual(expect.objectContaining({ released: expect.any(Object), readyToRelease: expect.any(Object), inService: expect.any(Object), inDispute: expect.any(Object) }));
    // The seeded held payment has an open complaint about it.
    const seeded = pays.body.data.find((p) => p.ref === "LP-PAY-1003");
    expect(seeded.openComplaint).toBeTruthy();
  });
});

describe("web app", () => {
  it("is served from the same origin with a strict content security policy", async () => {
    const res = await request(app).get("/");
    expect(res.status).toBe(200);
    expect(res.text).toContain("<title>Law Pulse</title>");
    const csp = res.headers["content-security-policy"];
    // CDN sources are pinned to the exact package folders (SECURITY_AUDIT.md, SEC-03).
    expect(csp).toContain("script-src 'self' https://unpkg.com/lucide@0.460.0/dist/umd/ https://cdn.jsdelivr.net/npm/sweetalert2@11.14.5/dist/");
    expect(csp).toContain("script-src-attr 'none'");
    expect((await request(app).get("/api.js")).status).toBe(200);
    // the app code is split into ordered files under public/js/
    for (const f of ["core", "auth", "navigation", "directory", "forms", "client", "chat", "ai", "notifications", "lawyer", "admin", "toolbar", "main"]) {
      expect((await request(app).get(`/js/${f}.js`)).status).toBe(200);
    }
    expect(res.text).toContain('<script src="./js/main.js" defer></script>');
    // the source pieces of index.html (public/html/) are not served
    expect((await request(app).get("/html/index.html")).status).toBe(404);
    expect((await request(app).get("/html/admin/payments.html")).status).toBe(404);
    expect((await request(app).get("/../backend/.env")).status).toBe(404);
    expect((await request(app).get("/api/v1/nope")).status).toBe(404);
  });
});
