/* Phase 4: documents - upload, ownership, sharing through consultations/cases, download, delete. */
"use strict";

const fs = require("fs");
const path = require("path");
const prisma = require("../src/config/database");
const env = require("../src/config/environment");
const { app, request, registerClient, registerLawyer, auth, FILES, loginAs } = require("./helpers");

let ahmed; // client@lawpulse.test - has a case with Mona
let mona; // lawyer@lawpulse.test
let admin;
let ahmedCase;
let ahmedConsultation;
let otherConsultation; // belongs to another client

beforeAll(async () => {
  ahmed = { token: await loginAs("client@lawpulse.test", "client"), user: await prisma.user.findUnique({ where: { email: "client@lawpulse.test" } }) };
  mona = { token: await loginAs("lawyer@lawpulse.test", "lawyer"), user: await prisma.user.findUnique({ where: { email: "lawyer@lawpulse.test" } }) };
  admin = { token: await loginAs("admin@lawpulse.test", "admin") };
  ahmedCase = await prisma.case.findFirst({ where: { clientId: ahmed.user.id, lawyerId: mona.user.id } });
  ahmedConsultation = await prisma.consultation.findFirst({ where: { clientId: ahmed.user.id } });
  otherConsultation = await prisma.consultation.findFirst({ where: { clientId: { not: ahmed.user.id } } });
});
afterAll(() => prisma.$disconnect());

const upload = (token, buf, name, fields = {}) => {
  let r = request(app).post("/api/v1/documents/upload").set(auth(token));
  for (const [k, v] of Object.entries(fields)) r = r.field(k, String(v));
  return r.attach("file", buf, name);
};
const binary = (r) => r.buffer(true).parse((res, cb) => {
  const chunks = [];
  res.on("data", (c) => chunks.push(c));
  res.on("end", () => cb(null, Buffer.concat(chunks)));
});

describe("upload", () => {
  it("lets a client upload a private document", async () => {
    const client = await registerClient();
    const res = await upload(client.token, FILES.pdf, "contract.pdf", { description: "Signed contract" });
    expect(res.status).toBe(201);
    expect(res.body.data).toMatchObject({ originalName: "contract.pdf", description: "Signed contract", isOwner: true, consultationId: null });
  });

  it("rejects disallowed or disguised files", async () => {
    const client = await registerClient();
    expect((await upload(client.token, FILES.fakePdf, "x.pdf")).status).toBe(422);
    expect((await upload(client.token, Buffer.from("MZ\x90\x00 executable"), "x.exe")).status).toBe(422);
  });

  it("only attaches to the caller's own consultation or case", async () => {
    const client = await registerClient();
    const res = await upload(client.token, FILES.pdf, "x.pdf", { consultationId: otherConsultation.id });
    expect(res.status).toBe(404);
    const both = await upload(ahmed.token, FILES.pdf, "x.pdf", { consultationId: ahmedConsultation.id, caseId: ahmedCase.id });
    expect(both.status).toBe(422);
  });

  it("lets a lawyer attach to an assigned case but not to someone else's", async () => {
    const ok = await upload(mona.token, FILES.pdf, "notice.pdf", { caseId: ahmedCase.id });
    expect(ok.status).toBe(201);
    const stranger = await registerLawyer();
    expect((await upload(stranger.token, FILES.pdf, "x.pdf", { caseId: ahmedCase.id })).status).toBe(404);
  });

  it("does not let admins upload", async () => {
    expect((await upload(admin.token, FILES.pdf, "x.pdf")).status).toBe(403);
  });
});

describe("access control (no IDOR)", () => {
  let privateDoc;
  let sharedDoc;
  beforeAll(async () => {
    privateDoc = (await upload(ahmed.token, FILES.png, "id-photo.png")).body.data;
    sharedDoc = (await upload(ahmed.token, FILES.pdf, "evidence.pdf", { caseId: ahmedCase.id })).body.data;
  });

  it("owner can read metadata and download the exact bytes", async () => {
    expect((await request(app).get(`/api/v1/documents/${privateDoc.id}`).set(auth(ahmed.token))).status).toBe(200);
    const file = await binary(request(app).get(`/api/v1/documents/${privateDoc.id}/download`).set(auth(ahmed.token)));
    expect(file.status).toBe(200);
    expect(file.headers["content-type"]).toBe("image/png");
    expect(file.headers["content-disposition"]).toMatch(/attachment; filename="id-photo.png"/);
    expect(file.headers["x-content-type-options"]).toBe("nosniff");
    expect(file.body.equals(FILES.png)).toBe(true);
  });

  it("another client gets 404 for both metadata and file", async () => {
    const other = await registerClient();
    expect((await request(app).get(`/api/v1/documents/${privateDoc.id}`).set(auth(other.token))).status).toBe(404);
    expect((await request(app).get(`/api/v1/documents/${privateDoc.id}/download`).set(auth(other.token))).status).toBe(404);
    expect((await request(app).get(`/api/v1/documents/${sharedDoc.id}`).set(auth(other.token))).status).toBe(404);
  });

  it("the assigned lawyer sees case documents but not the client's private ones", async () => {
    expect((await request(app).get(`/api/v1/documents/${sharedDoc.id}`).set(auth(mona.token))).status).toBe(200);
    expect((await request(app).get(`/api/v1/documents/${privateDoc.id}`).set(auth(mona.token))).status).toBe(404);
  });

  it("an unrelated lawyer sees nothing", async () => {
    const stranger = await registerLawyer();
    expect((await request(app).get(`/api/v1/documents/${sharedDoc.id}`).set(auth(stranger.token))).status).toBe(404);
  });

  it("admins can read any document", async () => {
    expect((await request(app).get(`/api/v1/documents/${privateDoc.id}`).set(auth(admin.token))).status).toBe(200);
  });

  it("requires login", async () => {
    expect((await request(app).get(`/api/v1/documents/${privateDoc.id}`)).status).toBe(401);
  });

  it("uploaded files are not reachable as static URLs", async () => {
    const row = await prisma.document.findUnique({ where: { id: privateDoc.id } });
    expect((await request(app).get("/" + row.storageKey)).status).toBe(404);
    expect((await request(app).get("/uploads/" + row.storageKey)).status).toBe(404);
  });
});

describe("client document list", () => {
  it("shows own uploads and documents the lawyer shared on the client's case", async () => {
    const shared = (await upload(mona.token, FILES.pdf, "lawyer-notes.pdf", { caseId: ahmedCase.id })).body.data;
    const res = await request(app).get("/api/v1/clients/documents?limit=100").set(auth(ahmed.token));
    expect(res.status).toBe(200);
    const item = res.body.data.find((d) => d.id === shared.id);
    expect(item).toMatchObject({ isOwner: false, owner: { fullName: "Mona Adel", role: "LAWYER" } });
    expect(res.body.meta.total).toBeGreaterThan(0);
  });

  it("can also upload through POST /clients/documents", async () => {
    const client = await registerClient();
    const res = await request(app).post("/api/v1/clients/documents").set(auth(client.token)).attach("file", FILES.pdf, "a.pdf");
    expect(res.status).toBe(201);
    const list = await request(app).get("/api/v1/clients/documents").set(auth(client.token));
    expect(list.body.data.map((d) => d.id)).toEqual([res.body.data.id]);
  });
});

describe("delete", () => {
  it("owner deletes: row hidden and file removed from disk", async () => {
    const client = await registerClient();
    const doc = (await upload(client.token, FILES.pdf, "old.pdf")).body.data;
    const row = await prisma.document.findUnique({ where: { id: doc.id } });
    const onDisk = path.join(env.uploadDir, row.storageKey);
    expect(fs.existsSync(onDisk)).toBe(true);

    expect((await request(app).delete(`/api/v1/documents/${doc.id}`).set(auth(client.token))).status).toBe(204);
    expect((await request(app).get(`/api/v1/documents/${doc.id}`).set(auth(client.token))).status).toBe(404);
    expect(fs.existsSync(onDisk)).toBe(false);
    expect((await prisma.document.findUnique({ where: { id: doc.id } })).deletedAt).not.toBeNull();
    expect((await request(app).delete(`/api/v1/documents/${doc.id}`).set(auth(client.token))).status).toBe(404);
  });

  it("the lawyer on the case can see but not delete the client's file", async () => {
    const doc = (await upload(ahmed.token, FILES.pdf, "keep.pdf", { caseId: ahmedCase.id })).body.data;
    expect((await request(app).delete(`/api/v1/documents/${doc.id}`).set(auth(mona.token))).status).toBe(403);
  });

  it("another client cannot delete (404, not 403)", async () => {
    const doc = (await upload(ahmed.token, FILES.pdf, "mine.pdf")).body.data;
    const other = await registerClient();
    expect((await request(app).delete(`/api/v1/documents/${doc.id}`).set(auth(other.token))).status).toBe(404);
  });
});
