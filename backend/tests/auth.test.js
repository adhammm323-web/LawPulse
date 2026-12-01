/* Phase 3: registration, login, tokens, refresh rotation, logout, change password, roles. */
"use strict";

const jwt = require("jsonwebtoken");
const prisma = require("../src/config/database");
const env = require("../src/config/environment");
const { hashToken } = require("../src/utils/tokens");
const {
  app, request, uniqueEmail, PASSWORD, refreshCookie, registerClient, registerLawyer, login, auth,
} = require("./helpers");

const DEMO = { client: ["client@lawpulse.test", process.env.SEED_DEMO_PASSWORD_CLIENT || "client123"] };
const refreshReq = (cookie) =>
  request(app).post("/api/v1/auth/refresh-token").set("X-Requested-With", "fetch").set("Cookie", cookie || "");

afterAll(() => prisma.$disconnect());

// ---------------------------------------------------------------------------
describe("POST /auth/register", () => {
  it("creates a client, returns an access token and sets a secure refresh cookie", async () => {
    const { res, user, email } = await registerClient();
    expect(res.status).toBe(201);
    expect(user).toMatchObject({ email, role: "CLIENT", status: "ACTIVE", fullName: "Test Client", profile: { city: null } });
    expect(typeof res.body.data.accessToken).toBe("string");
    expect(JSON.stringify(res.body)).not.toMatch(/passwordHash|refreshToken|lp_refresh/);

    const cookie = [].concat(res.headers["set-cookie"]).find((c) => c.startsWith("lp_refresh="));
    expect(cookie).toMatch(/HttpOnly/);
    expect(cookie).toMatch(/SameSite=Strict/);
    expect(cookie).toMatch(/Path=\/api\/v1\/auth/);

    const row = await prisma.user.findUnique({ where: { email } });
    expect(row.passwordHash).toMatch(/^\$2b\$/); // bcrypt, never plain text
    expect(row.passwordHash).not.toContain(PASSWORD);
  });

  it("creates a lawyer in DRAFT verification status", async () => {
    const { user } = await registerLawyer();
    expect(user.role).toBe("LAWYER");
    expect(user.profile).toMatchObject({ verificationStatus: "DRAFT", age: 35, specializations: [] });
  });

  it("stores only a hash of the refresh token", async () => {
    const { cookie, user } = await registerClient();
    const raw = cookie.split("=")[1];
    const rows = await prisma.refreshToken.findMany({ where: { userId: user.id } });
    expect(rows).toHaveLength(1);
    expect(rows[0].tokenHash).toBe(hashToken(raw));
    expect(rows[0].tokenHash).not.toBe(raw);
  });

  it.each([
    ["mismatched confirmation", { confirmPassword: "Different1" }, "body.confirmPassword"],
    ["weak password", { password: "short", confirmPassword: "short" }, "body.password"],
    ["bad email", { email: "not-an-email" }, "body.email"],
    ["admin role", { role: "admin" }, "body.role"],
  ])("rejects %s with 422", async (_label, patch, field) => {
    const res = await request(app).post("/api/v1/auth/register").send({
      role: "client", fullName: "Test Client", email: uniqueEmail(), phone: "+20 100 123 4567",
      password: PASSWORD, confirmPassword: PASSWORD, ...patch,
    });
    expect(res.status).toBe(422);
    expect(res.body.success).toBe(false);
    expect(res.body.errors.map((e) => e.field)).toContain(field);
  });

  it("requires bar email and a valid age for lawyers", async () => {
    const res = await request(app).post("/api/v1/auth/register").send({
      role: "lawyer", fullName: "Test Lawyer", email: uniqueEmail(), phone: "+20 100 123 4567",
      password: PASSWORD, confirmPassword: PASSWORD, age: 15,
    });
    expect(res.status).toBe(422);
    const fields = res.body.errors.map((e) => e.field);
    expect(fields).toEqual(expect.arrayContaining(["body.barEmail", "body.age"]));
  });

  it("returns 409 for a duplicate email (case-insensitive)", async () => {
    const { email } = await registerClient();
    const res = await request(app).post("/api/v1/auth/register").send({
      role: "client", fullName: "Someone Else", email: email.toUpperCase(), phone: "+20 100 123 4567",
      password: PASSWORD, confirmPassword: PASSWORD,
    });
    expect(res.status).toBe(409);
  });

  it("ignores attempts to set status or role-level fields (mass assignment)", async () => {
    const { user } = await registerClient({ status: "SUSPENDED", passwordHash: "x", id: 1 });
    expect(user.status).toBe("ACTIVE");
    expect(user.id).not.toBe(1);
  });
});

// ---------------------------------------------------------------------------
describe("POST /auth/login", () => {
  it("logs in a seeded client", async () => {
    const { res, token, cookie } = await login(...DEMO.client, "client");
    expect(res.status).toBe(200);
    expect(res.body.data.user).toMatchObject({ email: DEMO.client[0], role: "CLIENT", fullName: "Ahmed Hassan" });
    expect(token).toBeTruthy();
    expect(cookie).toBeTruthy();
  });

  it("gives the same 401 message for a wrong password and an unknown email", async () => {
    const wrong = await login(DEMO.client[0], "WrongPass9");
    const unknown = await login(uniqueEmail(), "WrongPass9");
    expect(wrong.res.status).toBe(401);
    expect(unknown.res.status).toBe(401);
    expect(wrong.res.body.message).toBe(unknown.res.body.message);
  });

  it("rejects logging into the wrong portal", async () => {
    const { res } = await login(...DEMO.client, "lawyer");
    expect(res.status).toBe(401);
  });

  it("returns 403 for a suspended account", async () => {
    const { res } = await login("youssef@lawpulse.test", DEMO.client[1]);
    expect(res.status).toBe(403);
    expect(res.body.message).toMatch(/suspended/i);
  });

  it("lets a pending lawyer log in (to finish onboarding)", async () => {
    const { res } = await login("omar@lawpulse.test", process.env.SEED_DEMO_PASSWORD_LAWYER || "lawyer123", "lawyer");
    expect(res.status).toBe(200);
    expect(res.body.data.user.profile.verificationStatus).toBe("PENDING");
  });
});

// ---------------------------------------------------------------------------
describe("GET /auth/me and access tokens", () => {
  it("returns the current user with a valid token", async () => {
    const { token, email } = await registerClient();
    const res = await request(app).get("/api/v1/auth/me").set(auth(token));
    expect(res.status).toBe(200);
    expect(res.body.data.user.email).toBe(email);
  });

  it.each([
    ["no header", {}],
    ["malformed header", { Authorization: "Token abc" }],
    ["garbage token", { Authorization: "Bearer abc.def.ghi" }],
  ])("returns 401 with %s", async (_label, headers) => {
    const res = await request(app).get("/api/v1/auth/me").set(headers);
    expect(res.status).toBe(401);
  });

  it("returns 401 for an expired token", async () => {
    const { user } = await registerClient();
    const expired = jwt.sign({ role: "CLIENT" }, env.JWT_ACCESS_SECRET, {
      subject: String(user.id), issuer: "law-pulse", audience: "law-pulse-web", expiresIn: -10,
    });
    const res = await request(app).get("/api/v1/auth/me").set(auth(expired));
    expect(res.status).toBe(401);
    expect(res.body.message).toBe("Access token expired.");
  });

  it("returns 401 for a token signed with another secret", async () => {
    const { user } = await registerClient();
    const forged = jwt.sign({ role: "ADMIN" }, "x".repeat(40), {
      subject: String(user.id), issuer: "law-pulse", audience: "law-pulse-web", expiresIn: "5m",
    });
    expect((await request(app).get("/api/v1/auth/me").set(auth(forged))).status).toBe(401);
  });

  it("rejects an 'alg: none' token", async () => {
    const { user } = await registerClient();
    const none = jwt.sign({ role: "ADMIN", sub: String(user.id), iss: "law-pulse", aud: "law-pulse-web" }, "", { algorithm: "none" });
    expect((await request(app).get("/api/v1/auth/me").set(auth(none))).status).toBe(401);
  });

  it("stops working as soon as the user is suspended", async () => {
    const { token, user } = await registerClient();
    await prisma.user.update({ where: { id: user.id }, data: { status: "SUSPENDED" } });
    const res = await request(app).get("/api/v1/auth/me").set(auth(token));
    expect(res.status).toBe(403);
  });
});

// ---------------------------------------------------------------------------
describe("POST /auth/refresh-token", () => {
  it("requires the CSRF header", async () => {
    const { cookie } = await registerClient();
    const res = await request(app).post("/api/v1/auth/refresh-token").set("Cookie", cookie);
    expect(res.status).toBe(403);
  });

  it("rejects a foreign Origin", async () => {
    const { cookie } = await registerClient();
    const res = await refreshReq(cookie).set("Origin", "https://evil.example");
    expect(res.status).toBe(403);
  });

  it("returns 401 without a cookie", async () => {
    expect((await refreshReq()).status).toBe(401);
  });

  it("rotates the refresh token and issues a working access token", async () => {
    const { cookie } = await registerClient();
    const res = await refreshReq(cookie);
    expect(res.status).toBe(200);
    const next = refreshCookie(res);
    expect(next).toBeTruthy();
    expect(next).not.toBe(cookie);
    const me = await request(app).get("/api/v1/auth/me").set(auth(res.body.data.accessToken));
    expect(me.status).toBe(200);
  });

  it("detects reuse of an old token and revokes the whole session family", async () => {
    const { cookie: first, user } = await registerClient();
    const second = refreshCookie(await refreshReq(first));

    // Pretend the first token was rotated long ago (outside the two-tab grace window).
    await prisma.refreshToken.updateMany({
      where: { userId: user.id, tokenHash: hashToken(first.split("=")[1]) },
      data: { revokedAt: new Date(Date.now() - 60 * 1000) },
    });

    const replay = await refreshReq(first);
    expect(replay.status).toBe(401);
    // The legitimate newer token is now dead too.
    expect((await refreshReq(second)).status).toBe(401);
    const active = await prisma.refreshToken.count({ where: { userId: user.id, revokedAt: null } });
    expect(active).toBe(0);
  });

  it("does not kill the session when two tabs refresh at the same moment", async () => {
    const { cookie: first } = await registerClient();
    const second = refreshCookie(await refreshReq(first));
    const raceLoser = await refreshReq(first); // within the grace window
    expect(raceLoser.status).toBe(401);
    expect((await refreshReq(second)).status).toBe(200);
  });

  it("returns 401 for an expired refresh token", async () => {
    const { cookie, user } = await registerClient();
    await prisma.refreshToken.updateMany({ where: { userId: user.id }, data: { expiresAt: new Date(Date.now() - 1000) } });
    expect((await refreshReq(cookie)).status).toBe(401);
  });
});

// ---------------------------------------------------------------------------
describe("POST /auth/logout", () => {
  it("revokes the session and clears the cookie", async () => {
    const { cookie } = await registerClient();
    const res = await request(app).post("/api/v1/auth/logout").set("X-Requested-With", "fetch").set("Cookie", cookie);
    expect(res.status).toBe(204);
    expect([].concat(res.headers["set-cookie"]).join()).toMatch(/lp_refresh=;/);
    expect((await refreshReq(cookie)).status).toBe(401);
  });

  it("succeeds even without a session (idempotent)", async () => {
    const res = await request(app).post("/api/v1/auth/logout").set("X-Requested-With", "fetch");
    expect(res.status).toBe(204);
  });
});

// ---------------------------------------------------------------------------
describe("PATCH /auth/change-password", () => {
  it("rejects a wrong current password", async () => {
    const { token } = await registerClient();
    const res = await request(app).patch("/api/v1/auth/change-password").set(auth(token))
      .send({ currentPassword: "WrongPass1", newPassword: "NewPassw0rd", confirmPassword: "NewPassw0rd" });
    expect(res.status).toBe(422);
    expect(res.body.errors[0].field).toBe("body.currentPassword");
  });

  it("changes the password and ends all older sessions", async () => {
    const { token: oldAccess, cookie: oldRefresh, email } = await registerClient();
    // Make sure the new token's iat is in a later second than the old one.
    await new Promise((r) => setTimeout(r, 1100));

    const res = await request(app).patch("/api/v1/auth/change-password").set(auth(oldAccess))
      .send({ currentPassword: PASSWORD, newPassword: "NewPassw0rd", confirmPassword: "NewPassw0rd" });
    expect(res.status).toBe(200);

    expect((await request(app).get("/api/v1/auth/me").set(auth(oldAccess))).status).toBe(401);
    expect((await refreshReq(oldRefresh)).status).toBe(401);
    expect((await request(app).get("/api/v1/auth/me").set(auth(res.body.data.accessToken))).status).toBe(200);

    expect((await login(email, PASSWORD)).res.status).toBe(401);
    expect((await login(email, "NewPassw0rd")).res.status).toBe(200);
  });
});

// ---------------------------------------------------------------------------
describe("role-based access", () => {
  it("blocks a client from lawyer routes and a lawyer from client routes", async () => {
    const client = await registerClient();
    const lawyer = await registerLawyer();
    expect((await request(app).get("/api/v1/lawyers/profile").set(auth(client.token))).status).toBe(403);
    expect((await request(app).get("/api/v1/clients/profile").set(auth(lawyer.token))).status).toBe(403);
  });

  it("blocks an admin token from client-only routes", async () => {
    const admin = await login("admin@lawpulse.test", process.env.SEED_DEMO_PASSWORD_ADMIN || "admin123", "admin");
    expect(admin.res.status).toBe(200);
    expect(admin.res.body.data.user.fullName).toBe("Nadia Kamal");
    expect((await request(app).get("/api/v1/clients/profile").set(auth(admin.token))).status).toBe(403);
  });

  it("rejects a token whose role claim no longer matches the user", async () => {
    const { user } = await registerClient();
    const forgedRole = jwt.sign({ role: "ADMIN" }, env.JWT_ACCESS_SECRET, {
      subject: String(user.id), issuer: "law-pulse", audience: "law-pulse-web", expiresIn: "5m",
    });
    expect((await request(app).get("/api/v1/auth/me").set(auth(forgedRole))).status).toBe(401);
  });
});
