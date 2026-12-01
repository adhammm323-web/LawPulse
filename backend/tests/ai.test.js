/* Phase 8: AI (NER + search) with the demo adapter, history, failure paths, admin resources and stats. */
"use strict";

const crypto = require("crypto");
const prisma = require("../src/config/database");
const aiProvider = require("../src/services/ai");
const { app, request, auth, registerClient, registerLawyer, loginAs, FILES } = require("./helpers");

afterAll(() => prisma.$disconnect());
afterEach(() => jest.restoreAllMocks());

let adminToken;
beforeAll(async () => { adminToken = await loginAs("admin@lawpulse.test", "admin"); });

const TEXT = "On 12 March 2024 the Court of Cassation ruled in Case No. 1234/2023 under Law No. 12 of 2003, Article 147. "
  + "The client (ID 29001011234567) must pay EGP 15,000 by 2024-04-01. "
  + "قضت محكمة النقض في الدعوى رقم 55 لسنة 2020 وفقا للقانون رقم 131 لسنة 1948 بمبلغ 5000 جنيه.";

const analyze = (token, body) => request(app).post("/api/v1/ai/ner/analyze").set(auth(token)).send(body);
const search = (token, body) => request(app).post("/api/v1/ai/semantic-search").set(auth(token)).send(body);

/** Makes the adapter misbehave for one test (restored afterEach). */
const fakeAdapter = (impl) => jest.spyOn(aiProvider, "current").mockReturnValue({ name: "fake", matchType: "semantic", ...impl });

// ---------------------------------------------------------------------------
describe("NER", () => {
  it("extracts entities in English and Arabic, masks national IDs and stores no text", async () => {
    const client = await registerClient();
    const res = await analyze(client.token, { text: TEXT });
    expect(res.status).toBe(200);
    const d = res.body.data;
    expect(d.disclaimer).toMatch(/^Not legal advice/);
    expect(d.provider).toBe("demo");
    const pairs = d.entities.map((e) => `${e.type}:${e.text}`);
    expect(pairs).toEqual(expect.arrayContaining([
      "DATE:12 March 2024", "COURT:Court of Cassation", "CASE_NUMBER:Case No. 1234/2023", "LAW_REFERENCE:Law No. 12 of 2003",
      "LAW_REFERENCE:Article 147", "MONEY:EGP 15,000", "DATE:2024-04-01", "COURT:محكمة النقض", "CASE_NUMBER:الدعوى رقم 55 لسنة 2020",
      "LAW_REFERENCE:قانون رقم 131 لسنة 1948", "MONEY:5000 جنيه",
    ]));
    const id = d.entities.find((e) => e.type === "NATIONAL_ID");
    expect(id.text).toBe("290*********67");
    // Offsets point into the submitted text.
    const court = d.entities.find((e) => e.text === "Court of Cassation");
    expect(TEXT.slice(court.start, court.end)).toBe("Court of Cassation");
    expect(d.counts.LAW_REFERENCE).toBe(3);

    const row = await prisma.aiDocumentAnalysis.findUnique({ where: { id: d.id } });
    expect(row).toMatchObject({ status: "SUCCEEDED", inputChars: TEXT.length, inputSha256: crypto.createHash("sha256").update(TEXT).digest("hex") });
    expect(JSON.stringify(row)).not.toContain("29001011234567");
    expect(JSON.stringify(row)).not.toContain("must pay");
  });

  it("history is per user; links only to documents the caller can see; validates input", async () => {
    const client = await registerClient();
    const other = await registerClient();
    await analyze(client.token, { text: TEXT });
    const mine = await request(app).get("/api/v1/ai/ner/history").set(auth(client.token));
    expect(mine.body.data).toHaveLength(1);
    expect(mine.body.meta.disclaimer).toMatch(/^Not legal advice/);
    expect((await request(app).get("/api/v1/ai/ner/history").set(auth(other.token))).body.data).toHaveLength(0);

    const doc = (await request(app).post("/api/v1/documents/upload").set(auth(client.token)).attach("file", FILES.pdf, "contract.pdf")).body.data;
    expect((await analyze(client.token, { text: TEXT, documentId: doc.id })).body.data.documentId).toBe(doc.id);
    expect((await analyze(other.token, { text: TEXT, documentId: doc.id })).status).toBe(404);

    expect((await analyze(client.token, { text: "too short" })).status).toBe(422);
    expect((await analyze(client.token, { text: "x".repeat(20001) })).status).toBe(422);
    expect((await request(app).post("/api/v1/ai/ner/analyze").send({ text: TEXT })).status).toBe(401);
    const lawyer = await registerLawyer();
    expect((await analyze(lawyer.token, { text: TEXT })).status).toBe(200); // lawyers may use it too
  });

  it("a provider error answers 502 and is recorded as FAILED", async () => {
    const client = await registerClient();
    fakeAdapter({ extractEntities: async () => { throw new Error("upstream 500"); } });
    const res = await analyze(client.token, { text: TEXT });
    expect(res.status).toBe(502);
    expect(res.body.message).not.toContain("upstream");
    const row = await prisma.aiDocumentAnalysis.findFirst({ where: { userId: client.user.id }, orderBy: { id: "desc" } });
    expect(row).toMatchObject({ status: "FAILED", errorCode: "PROVIDER_ERROR", provider: "fake", entities: null });
  });
});

// ---------------------------------------------------------------------------
describe("search", () => {
  it("ranks the platform's own FAQ and enabled legal resources, and records history", async () => {
    const client = await registerClient();
    const res = await search(client.token, { query: "How does escrow payment work?" });
    expect(res.status).toBe(200);
    expect(res.body.data).toMatchObject({ provider: "demo", matchType: "keyword", disclaimer: expect.stringMatching(/^Not legal advice/) });
    expect(res.body.data.results[0]).toMatchObject({ source: "faq", title: "How does escrow work?" });
    expect(res.body.data.results[0].score).toBeGreaterThan(0);

    const law = await search(client.token, { query: "civil code" });
    expect(law.body.data.results[0]).toMatchObject({ source: "legal_resource", title: "Egyptian Civil Code" });
    // Disabled resources are not searched.
    expect((await search(client.token, { query: "commercial code" })).body.data.results.map((r) => r.title)).not.toContain("Commercial Code");
    expect((await search(client.token, { query: "zzzz qqqq" })).body.data).toMatchObject({ resultCount: 0, results: [] });

    const history = await request(app).get("/api/v1/ai/semantic-search/history").set(auth(client.token));
    expect(history.body.data.map((h) => h.query)).toEqual(["zzzz qqqq", "commercial code", "civil code", "How does escrow payment work?"]);
    expect((await request(app).get("/api/v1/ai/semantic-search/history").set(auth((await registerClient()).token))).body.data).toHaveLength(0);
    expect((await search(client.token, { query: "ab" })).status).toBe(422);
  });

  it("drops results that are not in our records, whatever the provider returns", async () => {
    const client = await registerClient();
    const faq = await prisma.faq.findFirst({ where: { isPublished: true } });
    fakeAdapter({ search: async () => ({ results: [{ source: "faq", id: 999999, score: 0.9 }, { source: "web", id: 1, score: 0.8 }, { source: "faq", id: faq.id, score: 0.5 }] }) });
    const res = await search(client.token, { query: "anything at all" });
    expect(res.body.data.results.map((r) => r.id)).toEqual([faq.id]);
    expect(res.body.data.results[0].title).toBe(faq.question);
  });
});

// ---------------------------------------------------------------------------
describe("admin", () => {
  it("manages legal resources (audited); enabling a resource makes it searchable", async () => {
    const created = await request(app).post("/api/v1/admin/legal-resources").set(auth(adminToken)).send({ name: "Personal Status Law Guide", kind: "guide", enabled: false });
    expect(created.status).toBe(201);
    expect(created.body.data).toMatchObject({ kind: "GUIDE", enabled: false });
    const client = await registerClient();
    const find = async () => (await search(client.token, { query: "personal status guide" })).body.data.results.map((r) => r.title);
    expect(await find()).not.toContain("Personal Status Law Guide");

    const id = created.body.data.id;
    expect((await request(app).patch(`/api/v1/admin/legal-resources/${id}`).set(auth(adminToken)).send({ enabled: true })).body.data.enabled).toBe(true);
    expect(await find()).toContain("Personal Status Law Guide");

    expect((await request(app).post("/api/v1/admin/legal-resources").set(auth(adminToken)).send({ name: "Bad link", kind: "LAW", sourceUrl: "javascript:alert(1)" })).status).toBe(422);
    expect((await request(app).patch(`/api/v1/admin/legal-resources/${id}`).set(auth(adminToken)).send({})).status).toBe(422);
    expect((await request(app).patch("/api/v1/admin/legal-resources/999999").set(auth(adminToken)).send({ enabled: true })).status).toBe(404);
    expect((await prisma.auditLog.findMany({ where: { entityType: "LegalResource", entityId: String(id) } })).map((a) => a.action).sort())
      .toEqual(["legal_resource.create", "legal_resource.update"]);
    expect((await request(app).get("/api/v1/admin/legal-resources").set(auth(client.token))).status).toBe(403);
  });

  it("stats count real usage and failures", async () => {
    const before = (await request(app).get("/api/v1/admin/ai/stats").set(auth(adminToken))).body.data;
    const client = await registerClient();
    await search(client.token, { query: "book a lawyer" });
    fakeAdapter({ search: async () => { throw new Error("down"); } });
    expect((await search(client.token, { query: "book a lawyer" })).status).toBe(502);
    jest.restoreAllMocks();

    const after = (await request(app).get("/api/v1/admin/ai/stats").set(auth(adminToken))).body.data;
    expect(after).toMatchObject({ provider: "demo", configured: true });
    expect(after.searches.total).toBe(before.searches.total + 2);
    expect(after.searches.failed).toBe(before.searches.failed + 1);
    expect(after.legalResources.enabled).toBeLessThanOrEqual(after.legalResources.total);
    expect((await request(app).get("/api/v1/admin/ai/stats").set(auth(client.token))).status).toBe(403);
  });
});
