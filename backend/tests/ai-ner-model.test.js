/* AI_PROVIDER=ner: the backend talks to the trained NER model service (ai-service/, Python).
   A small fake service stands in for it here, so these tests need no Python. */
"use strict";

const http = require("http");
const request = require("supertest");
const { registerClient, auth } = require("./helpers");

const PDF = Buffer.from("%PDF-1.4\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF");
const TEXT = "The case was heard before Judge Michael Anderson on March 15, 2025.";

let calls = [];
let fake;
let port;

beforeAll(async () => {
  fake = http.createServer((req, res) => {
    const chunks = [];
    req.on("data", (c) => chunks.push(c));
    req.on("end", () => {
      const body = Buffer.concat(chunks);
      calls.push({ url: req.url, key: req.headers["x-ai-key"], type: req.headers["content-type"] || "" });
      res.setHeader("Content-Type", "application/json");
      if (req.url === "/predict") {
        const { text } = JSON.parse(body.toString());
        const s = text.indexOf("Michael Anderson");
        return res.end(JSON.stringify({ entities: [
          { label: "JUDGE", text: "Michael Anderson", start: s, end: s + 16 },
          { label: "NOT_A_LABEL", text: "x", start: 0, end: 1 },          // unknown label: dropped
          { label: "DATE", text: "bad offsets", start: 5, end: 99999 },    // outside the text: dropped
        ] }));
      }
      if (req.url === "/extract") {
        if (!body.includes(Buffer.from("%PDF"))) {
          res.statusCode = 400;
          return res.end(JSON.stringify({ detail: "Only PDF files" }));
        }
        const text = "IN THE CAIRO ECONOMIC COURT. Judge Sherif Abdel Rahman.";
        return res.end(JSON.stringify({ filename: "x.pdf", text, entities: [
          { label: "COURT", text: "CAIRO ECONOMIC COURT", start: 7, end: 27 },
          { label: "JUDGE", text: "Sherif Abdel Rahman", start: 35, end: 54 },
        ] }));
      }
      res.statusCode = 404;
      res.end("{}");
    });
  });
  await new Promise((r) => fake.listen(0, "127.0.0.1", r));
  port = fake.address().port;
});
afterAll(() => new Promise((r) => fake.close(r)));
beforeEach(() => { calls = []; });

/** A fresh app whose config says AI_PROVIDER=ner and points at `url`. */
function appWith(url, key) {
  let app, prisma;
  const saved = { p: process.env.AI_PROVIDER, u: process.env.AI_SERVICE_URL, k: process.env.AI_SERVICE_KEY };
  jest.isolateModules(() => {
    process.env.AI_PROVIDER = "ner";
    process.env.AI_SERVICE_URL = url;
    if (key) process.env.AI_SERVICE_KEY = key;
    else delete process.env.AI_SERVICE_KEY;
    app = require("../src/app");
    prisma = require("../src/config/database");
  });
  process.env.AI_PROVIDER = saved.p;
  if (saved.u === undefined) delete process.env.AI_SERVICE_URL; else process.env.AI_SERVICE_URL = saved.u;
  if (saved.k === undefined) delete process.env.AI_SERVICE_KEY; else process.env.AI_SERVICE_KEY = saved.k;
  return { app, prisma };
}

describe("AI_PROVIDER=ner (trained NER model service)", () => {
  let model;
  let down;
  beforeAll(() => {
    model = appWith(`http://127.0.0.1:${port}`, "test-service-key-0123456789");
    down = appWith("http://127.0.0.1:9"); // nothing listens on port 9
  });
  afterAll(() => Promise.all([model.prisma.$disconnect(), down.prisma.$disconnect()]));

  it("text: sends it to /predict with the service key and keeps only valid, known entities", async () => {
    const client = await registerClient();
    const res = await request(model.app).post("/api/v1/ai/ner/analyze").set(auth(client.token)).send({ text: TEXT });
    expect(res.status).toBe(200);
    expect(res.body.data.provider).toBe("ner-bilstm-crf");
    expect(res.body.data.entities).toEqual([{ type: "JUDGE", text: "Michael Anderson", start: TEXT.indexOf("Michael"), end: TEXT.indexOf("Michael") + 16 }]);
    expect(calls).toEqual([expect.objectContaining({ url: "/predict", key: "test-service-key-0123456789" })]);
  });

  it("PDF: forwards the file to /extract and returns the entities; the file is not stored", async () => {
    const client = await registerClient();
    const res = await request(model.app).post("/api/v1/ai/ner/analyze-file").set(auth(client.token)).attach("file", PDF, "judgment.pdf");
    expect(res.status).toBe(200);
    expect(res.body.data.filename).toBe("judgment.pdf");
    expect(res.body.data.entities.map((e) => e.type)).toEqual(["COURT", "JUDGE"]);
    expect(calls[0].url).toBe("/extract");
    expect(calls[0].type).toMatch(/multipart\/form-data/);
    const row = await model.prisma.aiDocumentAnalysis.findUnique({ where: { id: res.body.data.id } });
    expect(row.status).toBe("SUCCEEDED");
    expect(JSON.stringify(row)).not.toContain("%PDF");
  });

  it("refuses files that are not PDFs before calling the service", async () => {
    const client = await registerClient();
    const res = await request(model.app).post("/api/v1/ai/ner/analyze-file").set(auth(client.token)).attach("file", Buffer.from("hello, not a pdf"), "x.pdf");
    expect(res.status).toBe(422);
    expect(calls).toEqual([]);
  });

  it("service not running: 503, recorded as FAILED (UNAVAILABLE)", async () => {
    const client = await registerClient();
    const res = await request(down.app).post("/api/v1/ai/ner/analyze").set(auth(client.token)).send({ text: TEXT });
    expect(res.status).toBe(503);
    const last = await down.prisma.aiDocumentAnalysis.findFirst({ where: { userId: client.user.id }, orderBy: { id: "desc" } });
    expect(last).toMatchObject({ status: "FAILED", errorCode: "UNAVAILABLE" });
  });

  it("search keeps working with the keyword ranking", async () => {
    const client = await registerClient();
    const res = await request(model.app).post("/api/v1/ai/semantic-search").set(auth(client.token)).send({ query: "escrow payment" });
    expect(res.status).toBe(200);
    expect(res.body.data.provider).toBe("ner-bilstm-crf");
  });
});

describe("AI_PROVIDER=demo", () => {
  it("PDF analysis is not available without the model service (503)", async () => {
    const { app } = require("./helpers");
    const client = await registerClient();
    const res = await request(app).post("/api/v1/ai/ner/analyze-file").set(auth(client.token)).attach("file", PDF, "judgment.pdf");
    expect(res.status).toBe(503);
  });
});
