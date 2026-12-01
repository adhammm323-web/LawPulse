/* Phase 3: client and lawyer profile management. */
"use strict";

const prisma = require("../src/config/database");
const { app, request, registerClient, registerLawyer, login, auth } = require("./helpers");

afterAll(() => prisma.$disconnect());

describe("client profile", () => {
  it("reads and updates the own profile", async () => {
    const { token, email } = await registerClient();
    const get = await request(app).get("/api/v1/clients/profile").set(auth(token));
    expect(get.status).toBe(200);
    expect(get.body.data.user.email).toBe(email);

    const patch = await request(app).patch("/api/v1/clients/profile").set(auth(token))
      .send({ fullName: "Updated Name", city: "Alexandria" });
    expect(patch.status).toBe(200);
    expect(patch.body.data.user).toMatchObject({ fullName: "Updated Name", profile: { city: "Alexandria" } });
  });

  it("cannot change email, role or status through the profile", async () => {
    const { token, email } = await registerClient();
    const res = await request(app).patch("/api/v1/clients/profile").set(auth(token))
      .send({ city: "Giza", email: "hijack@example.com", role: "ADMIN", status: "ACTIVE" });
    expect(res.status).toBe(200);
    expect(res.body.data.user).toMatchObject({ email, role: "CLIENT" });
  });

  it("rejects an empty update and invalid values", async () => {
    const { token } = await registerClient();
    expect((await request(app).patch("/api/v1/clients/profile").set(auth(token)).send({})).status).toBe(422);
    expect((await request(app).patch("/api/v1/clients/profile").set(auth(token)).send({ phone: "abc" })).status).toBe(422);
  });

  it("requires login", async () => {
    expect((await request(app).get("/api/v1/clients/profile")).status).toBe(401);
  });
});

describe("lawyer profile", () => {
  let specIds;
  beforeAll(async () => {
    specIds = (await prisma.specialization.findMany({ take: 2, orderBy: { id: "asc" } })).map((s) => s.id);
  });

  const completeProfile = () => ({
    title: "Commercial Lawyer",
    bio: "I help small businesses with contracts, disputes and company formation.",
    specializationIds: specIds,
    consultationFee: 650.5,
    consultationMode: "online",
  });

  it("lets a new (DRAFT) lawyer create the professional profile once", async () => {
    const { token } = await registerLawyer();
    const res = await request(app).post("/api/v1/lawyers/profile").set(auth(token)).send(completeProfile());
    expect(res.status).toBe(201);
    expect(res.body.data.user.profile).toMatchObject({
      title: "Commercial Lawyer", consultationFee: 650.5, consultationMode: "ONLINE", verificationStatus: "DRAFT",
    });
    expect(res.body.data.user.profile.specializations.map((s) => s.id).sort()).toEqual([...specIds].sort());

    const again = await request(app).post("/api/v1/lawyers/profile").set(auth(token)).send(completeProfile());
    expect(again.status).toBe(409);
  });

  it("validates required fields and unknown specializations", async () => {
    const { token } = await registerLawyer();
    const missing = await request(app).post("/api/v1/lawyers/profile").set(auth(token)).send({ title: "X" });
    expect(missing.status).toBe(422);

    const unknown = await request(app).post("/api/v1/lawyers/profile").set(auth(token))
      .send({ ...completeProfile(), specializationIds: [999999] });
    expect(unknown.status).toBe(422);
    expect(unknown.body.errors[0].field).toBe("body.specializationIds");
  });

  it("updates part of the profile and replaces specializations", async () => {
    const { token } = await registerLawyer();
    await request(app).post("/api/v1/lawyers/profile").set(auth(token)).send(completeProfile());
    const res = await request(app).patch("/api/v1/lawyers/profile").set(auth(token))
      .send({ responseTime: "Within 2 hours", specializationIds: [specIds[0]] });
    expect(res.status).toBe(200);
    expect(res.body.data.user.profile.responseTime).toBe("Within 2 hours");
    expect(res.body.data.user.profile.specializations).toHaveLength(1);
  });

  it("cannot change verification status, rating or bar email through the profile", async () => {
    const { token } = await registerLawyer();
    const res = await request(app).patch("/api/v1/lawyers/profile").set(auth(token))
      .send({ title: "Lawyer", verificationStatus: "APPROVED", ratingAvg: 5, barEmail: "x@bar.example", isPremium: true });
    expect(res.status).toBe(200);
    expect(res.body.data.user.profile).toMatchObject({ verificationStatus: "DRAFT", ratingAvg: 0, isPremium: false });
    expect(res.body.data.user.profile.barEmail).not.toBe("x@bar.example");
  });

  it("does not let an APPROVED lawyer change the verified name", async () => {
    const { token } = await login("lawyer@lawpulse.test", process.env.SEED_DEMO_PASSWORD_LAWYER || "lawyer123");
    const res = await request(app).patch("/api/v1/lawyers/profile").set(auth(token)).send({ fullName: "Someone Else" });
    expect(res.status).toBe(409);
  });
});
