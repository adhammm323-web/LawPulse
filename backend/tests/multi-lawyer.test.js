/* The full multi-lawyer flow, through the real endpoints only:
   several lawyers register and get approved by an admin, a client finds them in the directory,
   books Lawyer A, and only Lawyer A sees, handles and is notified about that request.
   Also: photos, directory sorting/pagination, consultation subject, attachments, audit trail,
   admin specializations. */
"use strict";

const prisma = require("../src/config/database");
const {
  app, request, auth, registerClient, registerLawyer, loginAs, slot, FILES, uniqueEmail,
} = require("./helpers");

afterAll(() => prisma.$disconnect());

const api = (method, path, token) => {
  const r = request(app)[method]("/api/v1" + path);
  return token ? r.set(auth(token)) : r;
};

/** Register -> profile -> bar card -> submit -> admin approves -> publishes hours. */
async function onboardLawyer(adminToken, { name, years, fee, specSlug }) {
  const lawyer = await registerLawyer({ fullName: name });
  const spec = await prisma.specialization.findUnique({ where: { slug: specSlug } });
  const profile = await api("post", "/lawyers/profile", lawyer.token).send({
    title: `${name} - Attorney`, bio: `${name} handles cases for the multi-lawyer tests with care and clarity.`,
    specializationIds: [spec.id], consultationFee: fee, yearsExperience: years,
  });
  expect(profile.status).toBe(201);
  const doc = await api("post", "/lawyers/verification-documents", lawyer.token).field("type", "BAR_CARD").attach("file", FILES.pdf, "bar.pdf");
  expect(doc.status).toBe(201);
  expect((await api("post", "/verification/submit", lawyer.token)).status).toBe(200);

  // Not public before approval.
  expect((await api("get", `/lawyers/${lawyer.user.id}`)).status).toBe(404);

  const approved = await api("patch", `/admin/verifications/${lawyer.user.id}/approve`, adminToken).send({});
  expect(approved.status).toBe(200);
  const hours = await api("put", "/lawyers/availability", lawyer.token)
    .send({ slots: [0, 1, 2, 3, 4, 5, 6].map((weekday) => ({ weekday, startTime: "00:00", endTime: "24:00" })) });
  expect(hours.status).toBe(200);
  return lawyer;
}

let admin;
let lawyerA;
let lawyerB;
let client;
let consultationId;
// Names may hold letters only, so the unique run tag is the timestamp spelled with letters.
const runTag = String(Date.now()).slice(-6).replace(/\d/g, (d) => "abcdefghij"[d]);

beforeAll(async () => {
  admin = await loginAs("admin@lawpulse.test", "admin");
  lawyerA = await onboardLawyer(admin, { name: `Amira Fathy ${runTag}`, years: 14, fee: 900, specSlug: "family-law" });
  lawyerB = await onboardLawyer(admin, { name: `Bassem Nabil ${runTag}`, years: 3, fee: 300, specSlug: "family-law" });
  client = await registerClient({ fullName: "Multi Lawyer Client" });
});

describe("multi-lawyer consultation flow", () => {
  it("lists every approved lawyer in the directory, and never pending ones", async () => {
    const pending = await registerLawyer({ fullName: `Pending Person ${runTag}` });
    const res = await api("get", `/lawyers/search?q=${runTag}&limit=50`, client.token);
    expect(res.status).toBe(200);
    const ids = res.body.data.map((l) => l.id);
    expect(ids).toEqual(expect.arrayContaining([lawyerA.user.id, lawyerB.user.id]));
    expect(ids).not.toContain(pending.user.id);
    const a = res.body.data.find((l) => l.id === lawyerA.user.id);
    expect(a).toMatchObject({ fullName: `Amira Fathy ${runTag}`, yearsExperience: 14, consultationFee: 900, acceptingBookings: true, photoUrl: null, verified: true });
    expect(a).not.toHaveProperty("email");
  });

  it("stores the request with the client from the token and Lawyer A", async () => {
    const res = await api("post", "/clients/consultations", client.token).send({
      lawyerId: lawyerA.user.id,
      clientId: lawyerB.user.id, // ignored: the client always comes from the token
      issueType: "FAMILY",
      subject: "Custody schedule after divorce",
      requestedStart: slot(4, 9),
      description: "I need advice on changing the custody schedule agreed after my divorce.",
    });
    expect(res.status).toBe(201);
    consultationId = res.body.data.id;
    const row = await prisma.consultation.findUnique({ where: { id: consultationId } });
    expect(row).toMatchObject({ clientId: client.user.id, lawyerId: lawyerA.user.id, status: "PENDING", subject: "Custody schedule after divorce" });
  });

  it("notifies only Lawyer A about the new request", async () => {
    const forA = await prisma.notification.findMany({ where: { userId: lawyerA.user.id, title: "New consultation request" } });
    const forB = await prisma.notification.findMany({ where: { userId: lawyerB.user.id, title: "New consultation request" } });
    expect(forA).toHaveLength(1);
    expect(forA[0].body).toContain("Custody schedule after divorce");
    expect(forB).toHaveLength(0);
  });

  it("shows the request in Lawyer A's dashboard without the client's contact details yet", async () => {
    const list = await api("get", "/lawyers/consultations?status=PENDING", lawyerA.token);
    expect(list.status).toBe(200);
    const item = list.body.data.find((c) => c.id === consultationId);
    expect(item).toBeDefined();
    expect(item.client).toMatchObject({ id: client.user.id, fullName: "Multi Lawyer Client", email: null, phone: null });
    const dash = await api("get", "/lawyers/dashboard", lawyerA.token);
    expect(dash.body.data.stats.pendingRequests).toBe(1);
  });

  it("hides the request from Lawyer B completely", async () => {
    const list = await api("get", "/lawyers/consultations", lawyerB.token);
    expect(list.body.data.map((c) => c.id)).not.toContain(consultationId);
    expect((await api("get", `/lawyers/consultations/${consultationId}`, lawyerB.token)).status).toBe(404);
    expect((await api("patch", `/lawyers/consultations/${consultationId}/respond`, lawyerB.token).send({ decision: "ACCEPT" })).status).toBe(404);
    expect((await api("patch", `/lawyers/consultations/${consultationId}/complete`, lawyerB.token)).status).toBe(404);
    const dash = await api("get", "/lawyers/dashboard", lawyerB.token);
    expect(dash.body.data.stats.pendingRequests).toBe(0);
  });

  it("lets the client attach a document that only the two parties can open", async () => {
    const up = await api("post", "/clients/documents", client.token).field("consultationId", String(consultationId)).attach("file", FILES.pdf, "custody.pdf");
    expect(up.status).toBe(201);
    const docId = up.body.data.id;
    const asA = await api("get", `/lawyers/consultations/${consultationId}`, lawyerA.token);
    expect(asA.body.data.documents).toEqual([expect.objectContaining({ id: docId, originalName: "custody.pdf", uploadedByClient: true })]);
    expect((await api("get", `/documents/${docId}/download`, lawyerA.token)).status).toBe(200);
    expect((await api("get", `/documents/${docId}/download`, lawyerB.token)).status).toBe(404);
    // Another client cannot attach files to this consultation.
    const other = await registerClient();
    const sneaky = await api("post", "/clients/documents", other.token).field("consultationId", String(consultationId)).attach("file", FILES.pdf, "x.pdf");
    expect(sneaky.status).toBe(404);
  });

  it("refuses a second pending request to the same lawyer", async () => {
    const dup = await api("post", "/clients/consultations", client.token).send({
      lawyerId: lawyerA.user.id, issueType: "FAMILY", subject: "Second try at the same", requestedStart: slot(5, 9),
      description: "Trying to send a second pending request to the same lawyer.",
    });
    expect(dup.status).toBe(409);
  });

  it("Lawyer A accepts; the client sees ACCEPTED and gets notified; contact details are now shared", async () => {
    const res = await api("patch", `/lawyers/consultations/${consultationId}/respond`, lawyerA.token).send({ decision: "ACCEPT" });
    expect(res.status).toBe(200);
    expect(res.body.data.status).toBe("ACCEPTED");
    expect(res.body.data.client.email).toBe(client.email);

    const mine = await api("get", "/clients/consultations", client.token);
    expect(mine.body.data.find((c) => c.id === consultationId)).toMatchObject({ status: "ACCEPTED", lawyer: { id: lawyerA.user.id } });
    const note = await prisma.notification.findFirst({ where: { userId: client.user.id, title: "Consultation accepted" } });
    expect(note).not.toBeNull();
    expect(await prisma.notification.count({ where: { userId: lawyerB.user.id, type: "CONSULTATION" } })).toBe(0);

    // The case opened with the subject as its title.
    const legalCase = await prisma.case.findUnique({ where: { consultationId } });
    expect(legalCase).toMatchObject({ lawyerId: lawyerA.user.id, clientId: client.user.id, title: "Custody schedule after divorce" });
  });

  it("rejects invalid transitions", async () => {
    expect((await api("patch", `/lawyers/consultations/${consultationId}/respond`, lawyerA.token).send({ decision: "REJECT" })).status).toBe(409);
    expect((await api("patch", `/lawyers/consultations/${consultationId}/complete`, lawyerA.token)).status).toBe(409); // not started yet
  });

  it("records every status change in the audit log", async () => {
    const rows = await prisma.auditLog.findMany({ where: { entityType: "Consultation", entityId: String(consultationId) }, orderBy: { id: "asc" } });
    expect(rows.map((r) => r.action)).toEqual(["consultation.create", "consultation.accept"]);
    expect(rows[0].actorId).toBe(client.user.id);
    expect(rows[1]).toMatchObject({ actorId: lawyerA.user.id, before: { status: "PENDING" }, after: { status: "ACCEPTED" } });
  });

  it("client cancels; Lawyer A is notified and the audit log has it", async () => {
    const res = await api("patch", `/clients/consultations/${consultationId}/cancel`, client.token).send({ reason: "Settled privately" });
    expect(res.status).toBe(200);
    expect(res.body.data.status).toBe("CANCELLED");
    expect(await prisma.notification.count({ where: { userId: lawyerA.user.id, title: "Consultation cancelled" } })).toBe(1);
    const last = await prisma.auditLog.findFirst({ where: { entityType: "Consultation", entityId: String(consultationId) }, orderBy: { id: "desc" } });
    expect(last).toMatchObject({ action: "consultation.cancel", after: { status: "CANCELLED", reason: "Settled privately" } });
  });

  it("validates the request body", async () => {
    const res = await api("post", "/clients/consultations", client.token).send({
      lawyerId: lawyerB.user.id, issueType: "FAMILY", subject: "abc", requestedStart: slot(3, 9), description: "short",
    });
    expect(res.status).toBe(422);
    const fields = res.body.errors.map((e) => e.field);
    expect(fields).toEqual(expect.arrayContaining(["body.subject", "body.description"]));
    // Missing subject
    const missing = await api("post", "/clients/consultations", client.token).send({
      lawyerId: lawyerB.user.id, issueType: "FAMILY", requestedStart: slot(3, 9), description: "A long enough description of the legal issue here.",
    });
    expect(missing.status).toBe(422);
  });

  it("lawyers and admins cannot create consultations", async () => {
    const body = { lawyerId: lawyerB.user.id, issueType: "FAMILY", subject: "Lawyer booking a lawyer", requestedStart: slot(3, 9), description: "A lawyer should not be able to book through the client endpoint." };
    expect((await api("post", "/clients/consultations", lawyerA.token).send(body)).status).toBe(403);
    expect((await api("post", "/clients/consultations", admin).send(body)).status).toBe(403);
    expect((await api("post", "/clients/consultations").send(body)).status).toBe(401);
  });

  it("a suspended lawyer disappears from the directory and cannot be booked", async () => {
    const suspend = await api("patch", `/admin/users/${lawyerB.user.id}/status`, admin).send({ status: "SUSPENDED", reason: "Test suspension of lawyer B" });
    expect(suspend.status).toBe(200);
    const res = await api("get", `/lawyers/search?q=${runTag}&limit=50`, client.token);
    expect(res.body.data.map((l) => l.id)).not.toContain(lawyerB.user.id);
    expect((await api("get", `/lawyers/${lawyerB.user.id}`)).status).toBe(404);
    const book = await api("post", "/clients/consultations", client.token).send({
      lawyerId: lawyerB.user.id, issueType: "FAMILY", subject: "Booking a suspended lawyer", requestedStart: slot(3, 9),
      description: "This lawyer is suspended so the booking must be refused.",
    });
    expect(book.status).toBe(404);
    expect((await api("patch", `/admin/users/${lawyerB.user.id}/status`, admin).send({ status: "ACTIVE" })).status).toBe(200);
  });
});

describe("directory sorting and pagination", () => {
  it("sorts by experience and fee", async () => {
    const byExp = await api("get", `/lawyers/search?q=${runTag}&sort=experience`);
    expect(byExp.body.data.map((l) => l.id)).toEqual([lawyerA.user.id, lawyerB.user.id]);
    const cheap = await api("get", `/lawyers/search?q=${runTag}&sort=fee_asc`);
    expect(cheap.body.data.map((l) => l.id)).toEqual([lawyerB.user.id, lawyerA.user.id]);
    const exp = await api("get", "/lawyers/search?sort=experience&limit=50");
    const years = exp.body.data.map((l) => l.yearsExperience).filter((y) => y !== null);
    expect(years).toEqual([...years].sort((a, b) => b - a));
  });

  it("paginates with meta", async () => {
    const p1 = await api("get", `/lawyers/search?q=${runTag}&sort=experience&limit=1&page=1`);
    const p2 = await api("get", `/lawyers/search?q=${runTag}&sort=experience&limit=1&page=2`);
    expect(p1.body.meta).toMatchObject({ page: 1, limit: 1, total: 2, totalPages: 2 });
    expect(p1.body.data[0].id).toBe(lawyerA.user.id);
    expect(p2.body.data[0].id).toBe(lawyerB.user.id);
    expect((await api("get", "/lawyers/search?sort=cheapest")).status).toBe(422);
  });
});

describe("lawyer profile photos", () => {
  it("uploads, serves publicly only for approved lawyers, and replaces", async () => {
    const up = await api("post", "/lawyers/profile/photo", lawyerA.token).attach("file", FILES.png, "me.png");
    expect(up.status).toBe(200);
    expect(up.body.data.photoUrl).toMatch(new RegExp(`^/api/v1/lawyers/${lawyerA.user.id}/photo\\?v=`));

    const pub = await api("get", `/lawyers/${lawyerA.user.id}/photo`);
    expect(pub.status).toBe(200);
    expect(pub.headers["content-type"]).toBe("image/png");
    const card = await api("get", `/lawyers/${lawyerA.user.id}`);
    expect(card.body.data.photoUrl).toBe(up.body.data.photoUrl);

    const first = await prisma.lawyerProfile.findUnique({ where: { userId: lawyerA.user.id } });
    const again = await api("post", "/lawyers/profile/photo", lawyerA.token).attach("file", FILES.png, "me2.png");
    expect(again.status).toBe(200);
    const second = await prisma.lawyerProfile.findUnique({ where: { userId: lawyerA.user.id } });
    expect(second.photoKey).not.toBe(first.photoKey);
  });

  it("keeps a pending lawyer's photo private", async () => {
    const pending = await registerLawyer();
    expect((await api("post", "/lawyers/profile/photo", pending.token).attach("file", FILES.png, "p.png")).status).toBe(200);
    expect((await api("get", `/lawyers/${pending.user.id}/photo`)).status).toBe(404);
    expect((await api("get", "/lawyers/profile/photo", pending.token)).status).toBe(200);
  });

  it("rejects non-images, big files and other roles", async () => {
    expect((await api("post", "/lawyers/profile/photo", lawyerA.token).attach("file", FILES.pdf, "x.pdf")).status).toBe(422);
    expect((await api("post", "/lawyers/profile/photo", lawyerA.token).attach("file", FILES.fakePdf, "x.png")).status).toBe(422);
    const big = Buffer.concat([FILES.png, Buffer.alloc(2 * 1024 * 1024 + 10, 1)]);
    expect((await api("post", "/lawyers/profile/photo", lawyerA.token).attach("file", big, "big.png")).status).toBe(422);
    expect((await api("post", "/lawyers/profile/photo", client.token).attach("file", FILES.png, "c.png")).status).toBe(403);
  });

  it("removes the photo", async () => {
    expect((await api("delete", "/lawyers/profile/photo", lawyerA.token)).status).toBe(204);
    expect((await api("get", `/lawyers/${lawyerA.user.id}/photo`)).status).toBe(404);
    expect((await api("get", `/lawyers/${lawyerA.user.id}`)).body.data.photoUrl).toBeNull();
  });
});

describe("admin specializations", () => {
  const name = `Maritime Law ${runTag}`;
  let id;

  it("creates (audit-logged) and rejects duplicates", async () => {
    const res = await api("post", "/admin/specializations", admin).send({ name });
    expect(res.status).toBe(201);
    expect(res.body.data).toMatchObject({ name, slug: `maritime-law-${runTag.toLowerCase()}`, lawyerCount: 0 });
    id = res.body.data.id;
    expect((await api("post", "/admin/specializations", admin).send({ name })).status).toBe(409);
    expect(await prisma.auditLog.count({ where: { action: "specialization.create", entityId: String(id) } })).toBe(1);
    const pub = await api("get", "/specializations");
    expect(pub.body.data.map((s) => s.id)).toContain(id);
  });

  it("renames, and refuses to delete one that lawyers use", async () => {
    expect((await api("patch", `/admin/specializations/${id}`, admin).send({ name: name + " & Shipping" })).status).toBe(200);
    const used = await prisma.lawyerSpecialization.findFirst();
    expect((await api("delete", `/admin/specializations/${used.specializationId}`, admin)).status).toBe(409);
    expect((await api("delete", `/admin/specializations/${id}`, admin)).status).toBe(204);
    expect((await api("delete", `/admin/specializations/${id}`, admin)).status).toBe(404);
  });

  it("is admin-only", async () => {
    expect((await api("post", "/admin/specializations", lawyerA.token).send({ name: "Hacker law" })).status).toBe(403);
    expect((await api("get", "/admin/specializations", client.token)).status).toBe(403);
    expect((await api("get", "/admin/specializations")).status).toBe(401);
  });
});

void uniqueEmail;
