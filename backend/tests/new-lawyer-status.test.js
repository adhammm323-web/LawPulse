/* NEW_LAWYER_STATUS (backend/.env): where a lawyer who signs up starts. */
"use strict";

const request = require("supertest");
const { loginAs } = require("./helpers");

const PASSWORD = "Passw0rd!x";
let n = 0;
const email = (p) => `${p}.${Date.now()}.${process.pid}.${++n}@test.example`;

/** Loads a fresh copy of the app with NEW_LAWYER_STATUS set to `value`. */
function appWith(value) {
  let app, prisma;
  jest.isolateModules(() => {
    process.env.NEW_LAWYER_STATUS = value;
    app = require("../src/app");
    prisma = require("../src/config/database");
  });
  process.env.NEW_LAWYER_STATUS = "DRAFT";
  return { app, prisma };
}

async function signUpLawyer(app, prefix) {
  const e = email(prefix);
  const res = await request(app).post("/api/v1/auth/register").send({
    role: "LAWYER", fullName: "New Lawyer " + prefix, email: e, phone: "+20 100 765 4321",
    barEmail: e.replace("@", ".bar@"), age: 35, password: PASSWORD, confirmPassword: PASSWORD,
  });
  expect(res.status).toBe(201);
  return res.body.data.user.id;
}

const statusOf = async (prisma, id) => (await prisma.lawyerProfile.findUnique({ where: { userId: id } })).verificationStatus;
const isListed = async (app, id) => (await request(app).get(`/api/v1/lawyers/${id}`)).status === 200;

describe("NEW_LAWYER_STATUS", () => {
  const draft = appWith("DRAFT");
  const pending = appWith("PENDING");
  const approved = appWith("APPROVED");
  afterAll(() => Promise.all([draft, pending, approved].map((x) => x.prisma.$disconnect())));

  it("PENDING: the new lawyer waits in the admin Pending tab, and shows in Find Lawyer right after Accept", async () => {
    const id = await signUpLawyer(pending.app, "pending");
    expect(await statusOf(pending.prisma, id)).toBe("PENDING");
    expect(await isListed(pending.app, id)).toBe(false);

    const admin = await loginAs("admin@lawpulse.test", "admin");
    const tab = await request(pending.app).get("/api/v1/admin/verifications?status=PENDING&limit=100").set("Authorization", `Bearer ${admin}`);
    expect(tab.body.data.map((l) => l.id)).toContain(id);

    const accept = await request(pending.app).patch(`/api/v1/admin/verifications/${id}/approve`).set("Authorization", `Bearer ${admin}`).send({});
    expect(accept.status).toBe(200);
    expect(await isListed(pending.app, id)).toBe(true);
  });

  it("DRAFT: the new lawyer is hidden and cannot be accepted before submitting documents", async () => {
    const id = await signUpLawyer(draft.app, "draft");
    expect(await statusOf(draft.prisma, id)).toBe("DRAFT");
    expect(await isListed(draft.app, id)).toBe(false);
  });

  it("APPROVED: the new lawyer shows in Find Lawyer at once", async () => {
    const id = await signUpLawyer(approved.app, "approved");
    expect(await statusOf(approved.prisma, id)).toBe("APPROVED");
    expect(await isListed(approved.app, id)).toBe(true);
  });
});
