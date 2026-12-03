/* Password spraying: failed logins from one IP are capped across ALL emails (30 per 15 minutes).
   Own file, so its per-IP counter starts at zero (each Jest file loads a fresh app). */
"use strict";

const prisma = require("../src/config/database");
const { app, request, uniqueEmail, registerClient } = require("./helpers");

beforeAll(() => {
  process.env.RATE_LIMIT_IN_TESTS = "1";
});
afterAll(async () => {
  delete process.env.RATE_LIMIT_IN_TESTS;
  await prisma.$disconnect();
});

it("SEC-02: returns 429 after 30 failed logins from one IP, even when every email is different", async () => {
  // Successful logins never count toward the limit.
  const real = await registerClient();
  for (let i = 0; i < 3; i++) {
    expect((await request(app).post("/api/v1/auth/login").send({ email: real.email, password: real.password })).status).toBe(200);
  }

  const spray = () => request(app).post("/api/v1/auth/login").send({ email: uniqueEmail("spray"), password: "Spring2026" });
  for (let i = 0; i < 30; i++) expect((await spray()).status).toBe(401);

  const blocked = await spray();
  expect(blocked.status).toBe(429);
  expect(blocked.body).toMatchObject({ success: false, message: expect.stringMatching(/from this network/i) });
});
