/* Phase 8: AI configuration paths that need a differently configured app:
   AI_PROVIDER=none -> 503 and nothing recorded; a provider that hangs -> 504 after AI_TIMEOUT_MS. */
"use strict";

const { auth, registerClient } = require("./helpers");

/** Loads a fresh copy of the app with extra environment variables. */
function appWith(vars) {
  const saved = {};
  for (const [k, v] of Object.entries(vars)) { saved[k] = process.env[k]; process.env[k] = v; }
  let loaded;
  jest.isolateModules(() => {
    loaded = { app: require("../src/app"), prisma: require("../src/config/database"), ai: require("../src/services/ai") };
  });
  for (const [k, v] of Object.entries(saved)) { if (v === undefined) delete process.env[k]; else process.env[k] = v; }
  return loaded;
}

const request = require("supertest");
const TEXT = "Under Law No. 12 of 2003 the Court of Cassation decided on 12 March 2024.";
const opened = [];
afterAll(async () => {
  await require("../src/config/database").$disconnect();
  await Promise.all(opened.map((p) => p.$disconnect()));
});

it("AI_PROVIDER=none: every AI call answers 503 and nothing is recorded", async () => {
  const { app, prisma } = appWith({ AI_PROVIDER: "none" });
  opened.push(prisma);
  const client = await registerClient();
  const ner = await request(app).post("/api/v1/ai/ner/analyze").set(auth(client.token)).send({ text: TEXT });
  expect(ner.status).toBe(503);
  expect(ner.body).toMatchObject({ success: false, message: "AI service is not configured." });
  expect((await request(app).post("/api/v1/ai/semantic-search").set(auth(client.token)).send({ query: "escrow" })).status).toBe(503);
  expect(await prisma.aiDocumentAnalysis.count({ where: { userId: client.user.id } })).toBe(0);
  expect(await prisma.aiSearchHistory.count({ where: { userId: client.user.id } })).toBe(0);
  // History still works (empty), so the page can load.
  expect((await request(app).get("/api/v1/ai/ner/history").set(auth(client.token))).status).toBe(200);
});

it("a provider that does not answer in time gives 504 and a TIMEOUT record", async () => {
  const { app, prisma, ai } = appWith({ AI_TIMEOUT_MS: "1000" });
  opened.push(prisma);
  jest.spyOn(ai, "current").mockReturnValue({ name: "slow", matchType: "semantic", search: () => new Promise(() => {}) });
  const client = await registerClient();
  const started = Date.now();
  const res = await request(app).post("/api/v1/ai/semantic-search").set(auth(client.token)).send({ query: "escrow release" });
  expect(res.status).toBe(504);
  expect(Date.now() - started).toBeLessThan(5000);
  expect(await prisma.aiSearchHistory.findFirst({ where: { userId: client.user.id } })).toMatchObject({ status: "FAILED", errorCode: "TIMEOUT", provider: "slow" });
});
