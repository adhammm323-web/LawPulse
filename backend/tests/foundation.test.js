/* Phase 2 foundation tests: health, error envelope, validation, security headers, CORS. */
"use strict";

const express = require("express");
const request = require("supertest");
const { z } = require("zod");

const app = require("../src/app");
const prisma = require("../src/config/database");
const validate = require("../src/middleware/validate");
const errorHandler = require("../src/middleware/errorHandler");
const ApiError = require("../src/utils/ApiError");
const { paginationQuery } = require("../src/utils/pagination");

afterAll(() => prisma.$disconnect());

describe("GET /api/v1/health", () => {
  it("reports API and database up", async () => {
    const res = await request(app).get("/api/v1/health");
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ success: true, data: { api: "up", database: "up" } });
    expect(res.headers["cache-control"]).toBe("no-store");
    expect(res.headers["x-request-id"]).toMatch(/^[0-9a-f-]{36}$/);
  });

  it("is running against the test database", async () => {
    const [{ db }] = await prisma.$queryRaw`SELECT DATABASE() AS db`;
    expect(db).toBe("law_pulse_v2_test");
  });
});

describe("error envelope", () => {
  it("returns JSON 404 for unknown endpoints", async () => {
    const res = await request(app).get("/api/v1/does-not-exist");
    expect(res.status).toBe(404);
    expect(res.body).toEqual({ success: false, message: "Endpoint not found.", errors: [] });
  });

  it("returns 400 for malformed JSON", async () => {
    const res = await request(app)
      .post("/api/v1/health")
      .set("Content-Type", "application/json")
      .send("{ not json");
    expect(res.status).toBe(400);
    expect(res.body).toMatchObject({ success: false, message: "Invalid JSON body." });
  });

  it("returns 413 for oversized bodies", async () => {
    const res = await request(app)
      .post("/api/v1/health")
      .set("Content-Type", "application/json")
      .send(JSON.stringify({ x: "a".repeat(200 * 1024) }));
    expect(res.status).toBe(413);
    expect(res.body.success).toBe(false);
  });
});

describe("security headers and CORS", () => {
  it("sets Helmet headers and hides X-Powered-By", async () => {
    const res = await request(app).get("/api/v1/health");
    expect(res.headers["x-powered-by"]).toBeUndefined();
    expect(res.headers["x-content-type-options"]).toBe("nosniff");
    expect(res.headers["content-security-policy"]).toBeDefined();
  });

  it("allows a configured origin with credentials", async () => {
    const res = await request(app).get("/api/v1/health").set("Origin", "http://localhost:4000");
    expect(res.headers["access-control-allow-origin"]).toBe("http://localhost:4000");
    expect(res.headers["access-control-allow-credentials"]).toBe("true");
  });

  it("does not allow an unknown origin", async () => {
    const res = await request(app).get("/api/v1/health").set("Origin", "https://evil.example");
    expect(res.headers["access-control-allow-origin"]).toBeUndefined();
  });
});

describe("validate middleware", () => {
  // A tiny app that uses the real middleware, so the behaviour is tested without a real module.
  const testApp = express();
  testApp.use(express.json());
  testApp.post(
    "/items/:id",
    validate({
      params: z.object({ id: z.coerce.number().int().positive() }),
      body: z.object({ name: z.string().min(3) }),
      query: paginationQuery(["createdAt", "name"]),
    }),
    (req, res) => res.json({ params: req.params, body: req.body, query: req.query }),
  );
  testApp.get("/boom", () => {
    throw ApiError.conflict("Already handled.");
  });
  testApp.get("/crash", () => {
    throw new Error("secret internal detail");
  });
  testApp.use(errorHandler);

  it("coerces types and strips unknown body keys (mass assignment)", async () => {
    const res = await request(testApp).post("/items/7?page=2").send({ name: "Mona", role: "ADMIN" });
    expect(res.status).toBe(200);
    expect(res.body.params).toEqual({ id: 7 });
    expect(res.body.body).toEqual({ name: "Mona" });
    expect(res.body.query).toEqual({ page: 2, limit: 20, sort: "createdAt:desc" });
  });

  it("returns 422 with field errors", async () => {
    const res = await request(testApp).post("/items/abc?limit=500&sort=password:asc").send({ name: "x" });
    expect(res.status).toBe(422);
    expect(res.body.success).toBe(false);
    const fields = res.body.errors.map((e) => e.field).sort();
    expect(fields).toEqual(["body.name", "params.id", "query.limit", "query.sort"]);
  });

  it("passes ApiError status and message through", async () => {
    const res = await request(testApp).get("/boom");
    expect(res.status).toBe(409);
    expect(res.body).toEqual({ success: false, message: "Already handled.", errors: [] });
  });

  it("hides unexpected errors behind a generic 500", async () => {
    const spy = jest.spyOn(console, "error").mockImplementation(() => {});
    const res = await request(testApp).get("/crash");
    spy.mockRestore();
    expect(res.status).toBe(500);
    expect(res.body.message).toBe("Something went wrong. Please try again.");
  });
});

describe("database constraints", () => {
  it("rejects a review rating outside 1-5 (CHECK constraint)", async () => {
    const review = await prisma.review.findFirst();
    await expect(
      prisma.review.update({ where: { id: review.id }, data: { rating: 9 } }),
    ).rejects.toThrow();
  });

  it("rejects a second review for the same consultation (unique)", async () => {
    const review = await prisma.review.findFirst();
    await expect(
      prisma.review.create({
        data: { consultationId: review.consultationId, clientId: review.clientId, lawyerId: review.lawyerId, rating: 3 },
      }),
    ).rejects.toMatchObject({ code: "P2002" });
  });

  it("rejects a second RELEASE for the same payment (ledger unique)", async () => {
    const tx = await prisma.escrowTransaction.findFirst({ where: { type: "RELEASE" } });
    await expect(
      prisma.escrowTransaction.create({
        data: { lawyerId: tx.lawyerId, paymentId: tx.paymentId, type: "RELEASE", amount: tx.amount },
      }),
    ).rejects.toMatchObject({ code: "P2002" });
  });

  it("seeds 7 approved demo lawyers plus pending, rejected and draft ones", async () => {
    const seeded = await prisma.lawyerProfile.groupBy({
      by: ["verificationStatus"],
      where: { user: { email: { endsWith: "@lawpulse.test" } } },
      _count: true,
    });
    const byStatus = Object.fromEntries(seeded.map((g) => [g.verificationStatus, g._count]));
    expect(byStatus).toEqual({ APPROVED: 7, PENDING: 3, REJECTED: 1, DRAFT: 1 });
  });
});
