/* Chat notifications + unread badge, and admin deleting client / lawyer accounts. */
"use strict";

const prisma = require("../src/config/database");
const { app, request, auth, registerClient, loginAs, approvedLawyer, slot, requestConsultation } = require("./helpers");

afterAll(() => prisma.$disconnect());

const api = (method, path, token) => {
  const r = request(app)[method]("/api/v1" + path);
  return token ? r.set(auth(token)) : r;
};

/** Client + approved lawyer with an accepted consultation, and their conversation id. */
async function pair(clientName = "Chat Client") {
  const lawyer = await approvedLawyer();
  const client = await registerClient({ fullName: clientName });
  const c = await requestConsultation(client.token, lawyer.user.id, slot(5, 9));
  await api("patch", `/lawyers/consultations/${c.body.data.id}/respond`, lawyer.token).send({ decision: "ACCEPT" });
  const list = await api("get", "/conversations", client.token);
  return { lawyer, client, consultationId: c.body.data.id, conversationId: list.body.data[0].id };
}

describe("chat notifications", () => {
  let p;
  beforeAll(async () => {
    p = await pair("Nadia Client");
  });

  const send = (token, body) => api("post", `/conversations/${p.conversationId}/messages`, token).send({ body });
  const messageNotes = (userId) => prisma.notification.findMany({ where: { userId, type: "MESSAGE" }, orderBy: { id: "asc" } });

  it("notifies the lawyer when the client writes, and counts unread messages", async () => {
    expect((await send(p.client.token, "Hello, I sent the contract.")).status).toBe(201);
    const notes = await messageNotes(p.lawyer.user.id);
    expect(notes).toHaveLength(1);
    expect(notes[0]).toMatchObject({ title: "New message from Nadia Client", body: "Hello, I sent the contract.", link: "#chat", readAt: null });
    expect((await api("get", "/conversations/unread-count", p.lawyer.token)).body.data.unread).toBe(1);
    expect((await api("get", "/conversations/unread-count", p.client.token)).body.data.unread).toBe(0);
  });

  it("keeps one unread notice per sender (updated, not piled up)", async () => {
    await send(p.client.token, "Also, the deadline is Thursday.");
    const notes = await messageNotes(p.lawyer.user.id);
    expect(notes).toHaveLength(1);
    expect(notes[0].body).toBe("Also, the deadline is Thursday.");
    expect((await api("get", "/conversations/unread-count", p.lawyer.token)).body.data.unread).toBe(2);
  });

  it("opening the chat marks messages and the notice read", async () => {
    await api("get", `/conversations/${p.conversationId}/messages`, p.lawyer.token);
    expect((await api("get", "/conversations/unread-count", p.lawyer.token)).body.data.unread).toBe(0);
    const notes = await messageNotes(p.lawyer.user.id);
    expect(notes[0].readAt).not.toBeNull();
    // A later message creates a fresh notice.
    await send(p.client.token, "One more thing.");
    expect(await messageNotes(p.lawyer.user.id)).toHaveLength(2);
  });

  it("notifies the client when the lawyer answers", async () => {
    await send(p.lawyer.token, "Thanks, I will review it today.");
    const notes = await messageNotes(p.client.user.id);
    expect(notes).toHaveLength(1);
    expect(notes[0].title).toBe(`New message from ${p.lawyer.user.fullName}`);
    expect((await api("get", "/conversations/unread-count", p.client.token)).body.data.unread).toBe(1);
    const bell = await api("get", "/notifications?unread=true", p.client.token);
    expect(bell.body.data.some((n) => n.type === "MESSAGE")).toBe(true);
  });

  it("unread count is private and needs a client or lawyer", async () => {
    expect((await api("get", "/conversations/unread-count")).status).toBe(401);
    expect((await api("get", "/conversations/unread-count", await loginAs("admin@lawpulse.test", "admin"))).status).toBe(403);
    const stranger = await registerClient();
    expect((await api("get", "/conversations/unread-count", stranger.token)).body.data.unread).toBe(0);
  });
});

describe("admin deletes client and lawyer accounts", () => {
  let admin;
  beforeAll(async () => {
    admin = await loginAs("admin@lawpulse.test", "admin");
  });

  it("refuses while a consultation is open, then deletes once it is closed", async () => {
    const p = await pair();
    const blocked = await api("delete", `/admin/users/${p.lawyer.user.id}`, admin);
    expect(blocked.status).toBe(409);
    expect(blocked.body.message).toMatch(/open consultation/);

    await api("patch", `/clients/consultations/${p.consultationId}/cancel`, p.client.token).send({});
    expect((await api("delete", `/admin/users/${p.lawyer.user.id}`, admin)).status).toBe(204);
    expect((await api("delete", `/admin/users/${p.client.user.id}`, admin)).status).toBe(204);

    // Gone from the directory, the admin lists, and cannot log in.
    expect((await api("get", `/lawyers/${p.lawyer.user.id}`)).status).toBe(404);
    const approved = await api("get", "/admin/verifications?status=APPROVED&limit=100", admin);
    expect(approved.body.data.map((l) => l.id)).not.toContain(p.lawyer.user.id);
    const clients = await api("get", "/admin/clients?limit=100", admin);
    expect(clients.body.data.map((c) => c.id)).not.toContain(p.client.user.id);
    expect((await api("post", "/auth/login").send({ email: p.client.email, password: p.client.password })).status).toBe(401);
    // The email can be used again.
    expect((await registerClient({ email: p.client.email })).res.status).toBe(201);
  });

  it("only admins can delete", async () => {
    const victim = await registerClient();
    const other = await registerClient();
    expect((await api("delete", `/admin/users/${victim.user.id}`, other.token)).status).toBe(403);
    expect((await api("delete", `/admin/users/${victim.user.id}`)).status).toBe(401);
  });
});
