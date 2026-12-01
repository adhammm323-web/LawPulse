/* Shared test helpers. */
"use strict";

const request = require("supertest");
const app = require("../src/app");

let counter = 0;
const uniqueEmail = (prefix = "user") => `${prefix}.${Date.now()}.${process.pid}.${++counter}@test.example`;
const PASSWORD = "Passw0rd!x";

/** Returns "lp_refresh=<value>" from a response, or null. */
function refreshCookie(res) {
  const cookies = [].concat(res.headers["set-cookie"] || []);
  const c = cookies.find((v) => v.startsWith("lp_refresh="));
  return c ? c.split(";")[0] : null;
}

async function registerClient(overrides = {}) {
  const email = overrides.email || uniqueEmail("client");
  const res = await request(app).post("/api/v1/auth/register").send({
    role: "client", fullName: "Test Client", email, phone: "+20 100 123 4567",
    password: PASSWORD, confirmPassword: PASSWORD, ...overrides,
  });
  if (res.status !== 201) throw new Error("registerClient failed: " + JSON.stringify(res.body));
  return { res, email, password: PASSWORD, token: res.body.data.accessToken, cookie: refreshCookie(res), user: res.body.data.user };
}

async function registerLawyer(overrides = {}) {
  const email = overrides.email || uniqueEmail("lawyer");
  const res = await request(app).post("/api/v1/auth/register").send({
    role: "LAWYER", fullName: "Test Lawyer", email, phone: "+20 100 765 4321",
    barEmail: email.replace("@", ".bar@"), age: 35, password: PASSWORD, confirmPassword: PASSWORD, ...overrides,
  });
  if (res.status !== 201) throw new Error("registerLawyer failed: " + JSON.stringify(res.body));
  return { res, email, password: PASSWORD, token: res.body.data.accessToken, cookie: refreshCookie(res), user: res.body.data.user };
}

async function login(email, password, role) {
  const res = await request(app).post("/api/v1/auth/login").send({ email, password, ...(role && { role }) });
  return { res, token: res.body?.data?.accessToken, cookie: refreshCookie(res) };
}

const auth = (token) => ({ Authorization: "Bearer " + token });

// Minimal files with real "magic bytes".
const FILES = {
  pdf: Buffer.from("%PDF-1.4\n1 0 obj << /Type /Catalog >> endobj\ntrailer << /Root 1 0 R >>\n%%EOF\n"),
  png: Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(32, 1)]),
  fakePdf: Buffer.from("<script>alert(1)</script> this is not a pdf"),
};

const DEMO_PASSWORDS = {
  client: process.env.SEED_DEMO_PASSWORD_CLIENT || "client123",
  lawyer: process.env.SEED_DEMO_PASSWORD_LAWYER || "lawyer123",
  admin: process.env.SEED_DEMO_PASSWORD_ADMIN || "admin123",
};
const loginAs = async (email, kind) => (await login(email, DEMO_PASSWORDS[kind])).token;

/** A fresh APPROVED lawyer, available every day 00:00-24:00 (so any future slot is bookable). */
async function approvedLawyer(profile = {}) {
  const prisma = require("../src/config/database");
  const lawyer = await registerLawyer();
  const spec = await prisma.specialization.findFirst();
  const p = await request(app).post("/api/v1/lawyers/profile").set(auth(lawyer.token)).send({
    title: "Test Lawyer", bio: "A lawyer created by the automated tests for booking scenarios.",
    specializationIds: [spec.id], consultationFee: 500, ...profile,
  });
  if (p.status !== 201) throw new Error("profile failed: " + JSON.stringify(p.body));
  await prisma.lawyerProfile.update({ where: { userId: lawyer.user.id }, data: { verificationStatus: "APPROVED" } });
  const a = await request(app).put("/api/v1/lawyers/availability").set(auth(lawyer.token))
    .send({ slots: [0, 1, 2, 3, 4, 5, 6].map((weekday) => ({ weekday, startTime: "00:00", endTime: "24:00" })) });
  if (a.status !== 200) throw new Error("availability failed: " + JSON.stringify(a.body));
  return lawyer;
}

/** ISO instant `daysAhead` days from now at hh:mm UTC (10:00 UTC = 12:00/13:00 in Cairo). */
function slot(daysAhead, hour = 10, minute = 0) {
  const d = new Date(Date.now() + daysAhead * 86400000);
  d.setUTCHours(hour, minute, 0, 0);
  return d.toISOString();
}

const requestConsultation = (token, lawyerId, start, extra = {}) =>
  request(app).post("/api/v1/clients/consultations").set(auth(token)).send({
    lawyerId, issueType: "Contract Review", subject: "Supplier agreement review", requestedStart: start,
    description: "I need help reviewing a supplier agreement before signing.", ...extra,
  });

module.exports = {
  app, request, uniqueEmail, PASSWORD, refreshCookie, registerClient, registerLawyer, login, auth, FILES, DEMO_PASSWORDS, loginAs,
  approvedLawyer, slot, requestConsultation,
};
