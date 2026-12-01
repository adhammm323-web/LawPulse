/* Phase 4: lawyer verification - upload, submit, admin review, privacy, audit. */
"use strict";

const fs = require("fs");
const path = require("path");
const prisma = require("../src/config/database");
const env = require("../src/config/environment");
const { app, request, registerLawyer, registerClient, auth, FILES, loginAs } = require("./helpers");

let adminToken;
let specIds;
beforeAll(async () => {
  adminToken = await loginAs("admin@lawpulse.test", "admin");
  specIds = (await prisma.specialization.findMany({ take: 1 })).map((s) => s.id);
});
afterAll(() => prisma.$disconnect());

const uploadDoc = (token, buf, name = "card.pdf", type = "BAR_CARD") =>
  request(app).post("/api/v1/lawyers/verification-documents").set(auth(token)).field("type", type).attach("file", buf, name);

const completeProfile = (token) =>
  request(app).post("/api/v1/lawyers/profile").set(auth(token)).send({
    title: "Family Lawyer", bio: "I help families with custody, marriage contracts and inheritance.", specializationIds: specIds, consultationFee: 500,
  });

/** Registers a lawyer and takes them to PENDING. */
async function pendingLawyer() {
  const lawyer = await registerLawyer();
  await completeProfile(lawyer.token);
  await uploadDoc(lawyer.token, FILES.pdf);
  const submit = await request(app).post("/api/v1/verification/submit").set(auth(lawyer.token));
  expect(submit.status).toBe(200);
  return lawyer;
}

describe("lawyer side", () => {
  it("starts in DRAFT with an unmet checklist", async () => {
    const { token } = await registerLawyer();
    const res = await request(app).get("/api/v1/verification/status").set(auth(token));
    expect(res.status).toBe(200);
    expect(res.body.data).toMatchObject({
      status: "DRAFT", canSubmit: false, documents: [], requirements: { profileComplete: false, hasBarCard: false },
    });
  });

  it("cannot submit until the profile and bar card are there", async () => {
    const { token } = await registerLawyer();
    const res = await request(app).post("/api/v1/verification/submit").set(auth(token));
    expect(res.status).toBe(422);
    expect(res.body.errors.map((e) => e.field).sort()).toEqual(["documents", "profile"]);
  });

  it("stores an uploaded card privately with a random name", async () => {
    const { token, user } = await registerLawyer();
    const res = await uploadDoc(token, FILES.pdf, "../../../etc/My Card.pdf");
    expect(res.status).toBe(201);
    expect(res.body.data).toMatchObject({ type: "BAR_CARD", originalName: "My Card.pdf", mimeType: "application/pdf" });
    expect(res.body.data).not.toHaveProperty("storageKey");

    const row = await prisma.verificationDocument.findFirst({ where: { lawyerId: user.id } });
    expect(row.storageKey).toMatch(/^verification\/[0-9a-f]{32}\.pdf$/);
    const onDisk = path.join(env.uploadDir, row.storageKey);
    expect(fs.readFileSync(onDisk).equals(FILES.pdf)).toBe(true);
    expect(onDisk).not.toContain("public");
  });

  it("rejects a file whose content is not really a PDF/image", async () => {
    const { token } = await registerLawyer();
    const res = await uploadDoc(token, FILES.fakePdf, "card.pdf");
    expect(res.status).toBe(422);
    expect(res.body.errors[0].field).toBe("file");
  });

  it("rejects files above the size limit", async () => {
    const { token } = await registerLawyer();
    const big = Buffer.concat([FILES.pdf, Buffer.alloc(env.UPLOAD_MAX_MB * 1024 * 1024 + 1)]);
    const res = await uploadDoc(token, big);
    expect(res.status).toBe(413);
  });

  it("requires a file", async () => {
    const { token } = await registerLawyer();
    const res = await request(app).post("/api/v1/lawyers/verification-documents").set(auth(token)).field("type", "BAR_CARD");
    expect(res.status).toBe(422);
  });

  it("does not let a client upload verification documents", async () => {
    const { token } = await registerClient();
    expect((await uploadDoc(token, FILES.pdf)).status).toBe(403);
  });

  it("moves to PENDING on submit, notifies admins, and blocks double submission", async () => {
    const lawyer = await pendingLawyer();
    const status = await request(app).get("/api/v1/verification/status").set(auth(lawyer.token));
    expect(status.body.data.status).toBe("PENDING");
    const again = await request(app).post("/api/v1/verification/submit").set(auth(lawyer.token));
    expect(again.status).toBe(409);

    const admin = await prisma.user.findUnique({ where: { email: "admin@lawpulse.test" } });
    const note = await prisma.notification.findFirst({ where: { userId: admin.id, type: "VERIFICATION", body: { contains: "Test Lawyer" } } });
    expect(note).toBeTruthy();
  });
});

describe("admin review", () => {
  it("lists pending requests and shows details with documents", async () => {
    const lawyer = await pendingLawyer();
    const list = await request(app).get("/api/v1/admin/verifications?status=pending&limit=100").set(auth(adminToken));
    expect(list.status).toBe(200);
    const item = list.body.data.find((l) => l.id === lawyer.user.id);
    expect(item).toMatchObject({ status: "PENDING", documentCount: 1 });

    const detail = await request(app).get(`/api/v1/admin/verifications/${lawyer.user.id}`).set(auth(adminToken));
    expect(detail.status).toBe(200);
    expect(detail.body.data.documents).toHaveLength(1);
    expect(detail.body.data.barEmail).toBeTruthy();
  });

  it("lets only admins download a verification file", async () => {
    const lawyer = await pendingLawyer();
    const detail = await request(app).get(`/api/v1/admin/verifications/${lawyer.user.id}`).set(auth(adminToken));
    const docId = detail.body.data.documents[0].id;
    const url = `/api/v1/admin/verifications/${lawyer.user.id}/documents/${docId}/file`;

    const file = await request(app).get(url).set(auth(adminToken)).buffer(true).parse((res, cb) => {
      const chunks = [];
      res.on("data", (c) => chunks.push(c));
      res.on("end", () => cb(null, Buffer.concat(chunks)));
    });
    expect(file.status).toBe(200);
    expect(file.headers["content-type"]).toBe("application/pdf");
    expect(file.headers["content-disposition"]).toMatch(/^attachment/);
    expect(file.body.equals(FILES.pdf)).toBe(true);

    expect((await request(app).get(url).set(auth(lawyer.token))).status).toBe(403);
    expect((await request(app).get(url)).status).toBe(401);
    // Wrong lawyer id for that document -> 404
    const other = await prisma.user.findUnique({ where: { email: "lawyer@lawpulse.test" } });
    expect((await request(app).get(`/api/v1/admin/verifications/${other.id}/documents/${docId}/file`).set(auth(adminToken))).status).toBe(404);
  });

  it("is not reachable by lawyers or clients", async () => {
    const lawyer = await registerLawyer();
    const client = await registerClient();
    expect((await request(app).get("/api/v1/admin/verifications").set(auth(lawyer.token))).status).toBe(403);
    expect((await request(app).get("/api/v1/admin/verifications").set(auth(client.token))).status).toBe(403);
  });

  it("approves: lawyer becomes public, audit log + notification written, cannot approve twice", async () => {
    const lawyer = await pendingLawyer();
    const id = lawyer.user.id;
    expect((await request(app).get(`/api/v1/lawyers/${id}`)).status).toBe(404);

    const res = await request(app).patch(`/api/v1/admin/verifications/${id}/approve`).set(auth(adminToken));
    expect(res.status).toBe(200);
    expect(res.body.data.status).toBe("APPROVED");

    expect((await request(app).get(`/api/v1/lawyers/${id}`)).status).toBe(200);

    const log = await prisma.auditLog.findFirst({ where: { entityType: "LawyerProfile", entityId: String(id), action: "lawyer.verification.approve" } });
    expect(log).toMatchObject({ before: { verificationStatus: "PENDING" }, after: { verificationStatus: "APPROVED" } });
    expect(log.actorId).toBeTruthy();
    expect(await prisma.notification.count({ where: { userId: id, title: "Account verified" } })).toBe(1);

    expect((await request(app).patch(`/api/v1/admin/verifications/${id}/approve`).set(auth(adminToken))).status).toBe(409);
    // An approved lawyer can no longer upload verification documents.
    expect((await uploadDoc(lawyer.token, FILES.pdf)).status).toBe(409);
  });

  it("rejects with a required reason; the lawyer can fix and re-submit", async () => {
    const lawyer = await pendingLawyer();
    const id = lawyer.user.id;
    const noReason = await request(app).patch(`/api/v1/admin/verifications/${id}/reject`).set(auth(adminToken)).send({});
    expect(noReason.status).toBe(422);

    const res = await request(app).patch(`/api/v1/admin/verifications/${id}/reject`).set(auth(adminToken))
      .send({ reason: "The card photo is blurry." });
    expect(res.status).toBe(200);

    const status = await request(app).get("/api/v1/verification/status").set(auth(lawyer.token));
    expect(status.body.data).toMatchObject({ status: "REJECTED", rejectionReason: "The card photo is blurry.", canSubmit: true });
    expect(await prisma.auditLog.count({ where: { entityId: String(id), action: "lawyer.verification.reject" } })).toBe(1);

    await uploadDoc(lawyer.token, FILES.png, "card.png");
    const resubmit = await request(app).post("/api/v1/verification/submit").set(auth(lawyer.token));
    expect(resubmit.status).toBe(200);
    expect(resubmit.body.data).toMatchObject({ status: "PENDING", rejectionReason: null });
  });

  it("cannot decide a lawyer that is not pending, or does not exist", async () => {
    const draft = await registerLawyer();
    expect((await request(app).patch(`/api/v1/admin/verifications/${draft.user.id}/approve`).set(auth(adminToken))).status).toBe(409);
    expect((await request(app).patch("/api/v1/admin/verifications/99999999/approve").set(auth(adminToken))).status).toBe(404);
  });
});
