/* Brute-force protection on login: 5 attempts per IP + email per 15 minutes. */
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

it("returns 429 after 5 failed logins for the same email, but not for another email", async () => {
  const target = uniqueEmail("victim");
  const attempt = (email) => request(app).post("/api/v1/auth/login").send({ email, password: "WrongPass9" });

  for (let i = 0; i < 5; i++) expect((await attempt(target)).status).toBe(401);

  const blocked = await attempt(target);
  expect(blocked.status).toBe(429);
  expect(blocked.body).toMatchObject({ success: false, message: expect.stringMatching(/too many failed login attempts/i) });
  expect(blocked.headers["ratelimit-policy"] || blocked.headers.ratelimit).toBeDefined();

  // A different account from the same IP is not locked out.
  expect((await attempt(uniqueEmail("other"))).status).toBe(401);
});

it("SEC-01: padding or re-casing the email does not give a fresh attempt budget for the same account", async () => {
  const target = uniqueEmail("padded");
  const variants = [target, " " + target, target + " ", target.toUpperCase(), "\t" + target + "  "];
  const attempt = (email) => request(app).post("/api/v1/auth/login").send({ email, password: "WrongPass9" });

  for (const email of variants) expect((await attempt(email)).status).toBe(401);
  const blocked = await attempt("  " + target.toUpperCase() + " ");
  expect(blocked.status).toBe(429);
  expect(blocked.body.message).toMatch(/too many failed login attempts/i);
});

it("does not count successful logins, so a real user is never locked out", async () => {
  const user = await registerClient();
  const login = () => request(app).post("/api/v1/auth/login").send({ email: user.email, password: user.password });
  for (let i = 0; i < 7; i++) expect((await login()).status).toBe(200);
  // Wrong passwords still count after that.
  const wrong = () => request(app).post("/api/v1/auth/login").send({ email: user.email, password: "WrongPass9" });
  for (let i = 0; i < 5; i++) expect((await wrong()).status).toBe(401);
  expect((await wrong()).status).toBe(429);
});
