/* Phase 9: admin dashboard and user management. */
"use strict";

const prisma = require("../src/config/database");
const { app, request, auth, registerClient, registerLawyer, login, loginAs, approvedLawyer, slot, requestConsultation, PASSWORD, refreshCookie } = require("./helpers");

afterAll(() => prisma.$disconnect());

let adminToken;
let admin;
beforeAll(async () => {
  adminToken = await loginAs("admin@lawpulse.test", "admin");
  admin = await prisma.user.findUnique({ where: { email: "admin@lawpulse.test" } });
});

const setStatus = (id, body, token = adminToken) => request(app).patch(`/api/v1/admin/users/${id}/status`).set(auth(token)).send(body);
const del = (id, token = adminToken) => request(app).delete(`/api/v1/admin/users/${id}?reason=Requested%20by%20user`).set(auth(token));

describe("dashboard and lists", () => {
  it("dashboard numbers come from the database", async () => {
    const res = await request(app).get("/api/v1/admin/dashboard").set(auth(adminToken));
    expect(res.status).toBe(200);
    const d = res.body.data;
    expect(d.users.lawyers).toBe(await prisma.user.count({ where: { role: "LAWYER", status: { not: "DELETED" } } }));
    expect(d.pendingVerifications).toBe(await prisma.lawyerProfile.count({ where: { verificationStatus: "PENDING" } }));
    expect(d.contactMessagesNew).toBe(await prisma.contactMessage.count({ where: { status: "NEW" } }));
    expect(d.payments.heldInEscrow.amount).toMatch(/^\d+\.\d{2}$/);
    expect(Array.isArray(d.recentActivity)).toBe(true);
    const client = await registerClient();
    expect((await request(app).get("/api/v1/admin/dashboard").set(auth(client.token))).status).toBe(403);
    expect((await request(app).get("/api/v1/admin/dashboard")).status).toBe(401);
  });

  it("lists users by role, status, verification and search; never exposes password hashes", async () => {
    const lawyers = await request(app).get("/api/v1/admin/lawyers?verificationStatus=pending").set(auth(adminToken));
    expect(lawyers.status).toBe(200);
    expect(lawyers.body.data.length).toBeGreaterThan(0);
    expect(lawyers.body.data.every((u) => u.role === "LAWYER" && u.lawyer.verificationStatus === "PENDING")).toBe(true);

    const found = await request(app).get("/api/v1/admin/users?q=client@lawpulse").set(auth(adminToken));
    expect(found.body.data.map((u) => u.email)).toEqual(["client@lawpulse.test"]);
    expect(JSON.stringify(found.body)).not.toMatch(/passwordHash|\$2[aby]\$/);

    const clients = await request(app).get("/api/v1/admin/clients?sort=fullName:asc&limit=100").set(auth(adminToken));
    const names = clients.body.data.map((u) => u.fullName);
    expect(names).toEqual([...names].sort((a, b) => a.localeCompare(b, "en", { sensitivity: "base" })));
    expect((await request(app).get("/api/v1/admin/users?sort=passwordHash:asc").set(auth(adminToken))).status).toBe(422);

    const detail = await request(app).get(`/api/v1/admin/users/${found.body.data[0].id}`).set(auth(adminToken));
    expect(detail.body.data.stats).toHaveProperty("consultations");
    expect((await request(app).get("/api/v1/admin/users/999999").set(auth(adminToken))).status).toBe(404);
  });
});

describe("suspend and reactivate", () => {
  it("suspension needs a reason, ends sessions at once, and is audited; reactivation restores access", async () => {
    const client = await registerClient();
    expect((await setStatus(client.user.id, { status: "SUSPENDED" })).status).toBe(422);

    const res = await setStatus(client.user.id, { status: "suspended", reason: "Abusive messages to lawyers" });
    expect(res.status).toBe(200);
    expect(res.body.data).toMatchObject({ status: "SUSPENDED", suspendReason: "Abusive messages to lawyers" });
    expect((await request(app).get("/api/v1/auth/me").set(auth(client.token))).status).toBe(403); // old access token
    const refresh = await request(app).post("/api/v1/auth/refresh-token").set("Cookie", client.cookie).set("X-Requested-With", "XMLHttpRequest");
    expect(refresh.status).not.toBe(200);
    expect((await login(client.email, PASSWORD)).res.status).toBe(403);
    expect((await setStatus(client.user.id, { status: "SUSPENDED", reason: "Again and again" })).status).toBe(409);

    expect((await setStatus(client.user.id, { status: "ACTIVE" })).body.data.status).toBe("ACTIVE");
    expect((await login(client.email, PASSWORD)).res.status).toBe(200);
    expect((await prisma.auditLog.findMany({ where: { entityType: "User", entityId: String(client.user.id) }, orderBy: { id: "asc" } })).map((a) => a.action))
      .toEqual(["user.suspend", "user.reactivate"]);
  });

  it("an admin cannot suspend or delete themselves, and non-admins cannot use it", async () => {
    expect((await setStatus(admin.id, { status: "SUSPENDED", reason: "Testing myself" })).status).toBe(409);
    expect((await del(admin.id)).status).toBe(409);
    const lawyer = await registerLawyer();
    const client = await registerClient();
    expect((await setStatus(client.user.id, { status: "SUSPENDED", reason: "Not allowed here" }, lawyer.token)).status).toBe(403);
    expect((await prisma.user.findUnique({ where: { id: client.user.id } })).status).toBe("ACTIVE");
  });
});

describe("delete", () => {
  it("anonymises the account but keeps its records; the email can be registered again", async () => {
    const client = await registerClient({ fullName: "Karim Nabil Saad" });
    const res = await del(client.user.id);
    expect(res.status).toBe(204);
    const row = await prisma.user.findUnique({ where: { id: client.user.id } });
    expect(row).toMatchObject({ status: "DELETED", fullName: "Deleted user", email: `deleted-${client.user.id}@deleted.invalid`, phone: "0000000000" });
    expect(row.deletedAt).toBeTruthy();
    expect((await request(app).get("/api/v1/auth/me").set(auth(client.token))).status).toBe(401);
    expect((await login(client.email, PASSWORD)).res.status).toBe(401);
    expect(await prisma.refreshToken.count({ where: { userId: client.user.id, revokedAt: null } })).toBe(0);

    expect((await del(client.user.id)).status).toBe(404); // already deleted
    expect((await request(app).get("/api/v1/admin/users?status=deleted&q=deleted-" + client.user.id).set(auth(adminToken))).body.data).toHaveLength(1);
    expect((await request(app).get("/api/v1/admin/users?q=deleted-" + client.user.id).set(auth(adminToken))).body.data).toHaveLength(0);
    const again = await request(app).post("/api/v1/auth/register").send({ role: "client", fullName: "Karim Nabil Saad", email: client.email, phone: "+20 100 123 4567", password: PASSWORD, confirmPassword: PASSWORD });
    expect(again.status).toBe(201);
    const audit = await prisma.auditLog.findFirst({ where: { action: "user.delete", entityId: String(client.user.id) } });
    expect(JSON.stringify(audit)).not.toContain(client.email);
  });

  it("refuses while consultations are open; a deleted lawyer leaves the directory", async () => {
    const lawyer = await approvedLawyer();
    const client = await registerClient();
    await requestConsultation(client.token, lawyer.user.id, slot(4));
    const blocked = await del(client.user.id);
    expect(blocked.status).toBe(409);
    expect(blocked.body.message).toMatch(/open consultation/);
    expect((await del(lawyer.user.id)).status).toBe(409);

    const free = await approvedLawyer();
    expect((await request(app).get(`/api/v1/lawyers/${free.user.id}`)).status).toBe(200);
    expect((await del(free.user.id)).status).toBe(204);
    expect((await request(app).get(`/api/v1/lawyers/${free.user.id}`)).status).toBe(404);
    expect(await prisma.lawyerAvailability.count({ where: { lawyerId: free.user.id } })).toBe(0);
    expect((await prisma.lawyerProfile.findUnique({ where: { userId: free.user.id } })).bio).toBeNull();
  });
});
