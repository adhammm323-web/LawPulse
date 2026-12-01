/* Phase 4: public lawyer directory and specializations. */
"use strict";

const prisma = require("../src/config/database");
const { app, request } = require("./helpers");

afterAll(() => prisma.$disconnect());

const PRIVATE_FIELDS = ["email", "phone", "barEmail", "age", "passwordHash", "verificationDocuments", "rejectionReason"];

describe("GET /specializations", () => {
  it("lists specializations with counts of approved lawyers", async () => {
    const res = await request(app).get("/api/v1/specializations");
    expect(res.status).toBe(200);
    const employment = res.body.data.find((s) => s.slug === "employment-law");
    expect(employment).toMatchObject({ name: "Employment Law", lawyerCount: 1 }); // the pending lawyer is not counted
  });
});

describe("GET /lawyers", () => {
  // Other test files approve extra lawyers, so expectations are computed from the database.
  const publicCount = () =>
    prisma.lawyerProfile.count({ where: { verificationStatus: "APPROVED", user: { status: "ACTIVE", deletedAt: null } } });

  it("returns only approved, active lawyers with public fields and pagination meta", async () => {
    const res = await request(app).get("/api/v1/lawyers?limit=50");
    expect(res.status).toBe(200);
    expect(res.body.meta).toMatchObject({ page: 1, limit: 50, total: await publicCount() });
    expect(res.body.meta.total).toBeGreaterThanOrEqual(7);
    const names = res.body.data.map((l) => l.fullName);
    expect(names).toContain("Mona Adel");
    expect(names).not.toEqual(expect.arrayContaining(["Omar Nabil"])); // pending
    expect(names).not.toContain("Karim Mostafa"); // rejected
    expect(names).not.toContain("Nour Samir"); // draft
    for (const lawyer of res.body.data) {
      expect(lawyer.verified).toBe(true);
      for (const f of PRIVATE_FIELDS) expect(lawyer).not.toHaveProperty(f);
    }
  });

  it("paginates without gaps or duplicates, in name order", async () => {
    const total = await publicCount();
    const totalPages = Math.ceil(total / 3);
    const seen = [];
    for (let page = 1; page <= totalPages; page++) {
      const res = await request(app).get(`/api/v1/lawyers?limit=3&page=${page}&sort=name`);
      expect(res.body.meta).toMatchObject({ page, totalPages, total });
      expect(res.body.data.length).toBe(page < totalPages ? 3 : total - 3 * (totalPages - 1));
      seen.push(...res.body.data);
    }
    expect(new Set(seen.map((l) => l.id)).size).toBe(total);
    const names = seen.map((l) => l.fullName);
    expect(names).toEqual([...names].sort((a, b) => a.localeCompare(b)));
  });

  it("rejects limits above the maximum and unknown sorts", async () => {
    expect((await request(app).get("/api/v1/lawyers?limit=500")).status).toBe(422);
    expect((await request(app).get("/api/v1/lawyers?sort=password")).status).toBe(422);
  });

  it("hides an approved lawyer whose account is suspended", async () => {
    const laila = await prisma.user.findUnique({ where: { email: "laila.mansour@lawpulse.test" } });
    await prisma.user.update({ where: { id: laila.id }, data: { status: "SUSPENDED" } });
    try {
      const res = await request(app).get("/api/v1/lawyers?limit=50");
      expect(res.body.data.map((l) => l.fullName)).not.toContain("Laila Mansour");
      expect((await request(app).get(`/api/v1/lawyers/${laila.id}`)).status).toBe(404);
    } finally {
      await prisma.user.update({ where: { id: laila.id }, data: { status: "ACTIVE" } });
    }
  });
});

describe("GET /lawyers/search", () => {
  const search = (qs) => request(app).get("/api/v1/lawyers/search?" + qs);

  it("searches by name (case-insensitive)", async () => {
    const res = await search("q=mona");
    expect(res.status).toBe(200);
    expect(res.body.data.map((l) => l.fullName)).toEqual(["Mona Adel"]);
  });

  it("searches title and bio too", async () => {
    const res = await search("q=trademarks");
    expect(res.body.data.map((l) => l.fullName)).toEqual(["Rania Fouad"]);
  });

  it("filters by specialization slug or id", async () => {
    const bySlug = await search("specialization=employment-law");
    expect(bySlug.body.data.map((l) => l.fullName)).toEqual(["Laila Mansour"]);
    const spec = await prisma.specialization.findUnique({ where: { slug: "employment-law" } });
    const byId = await search("specialization=" + spec.id);
    expect(byId.body.data.map((l) => l.fullName)).toEqual(["Laila Mansour"]);
  });

  it("filters by minimum rating", async () => {
    // Other test files may add rated lawyers, so check the rule rather than a fixed list.
    const res = await search("minRating=4&limit=50");
    expect(res.body.data.length).toBeGreaterThan(0);
    expect(res.body.data.every((l) => l.ratingAvg >= 4)).toBe(true);
    expect(res.body.data.find((l) => l.fullName === "Mona Adel").ratingAvg).toBe(4.5);
    const expected = await prisma.lawyerProfile.count({ where: { verificationStatus: "APPROVED", ratingAvg: { gte: 4 }, user: { status: "ACTIVE", deletedAt: null } } });
    expect(res.body.meta.total).toBe(expected);
  });

  it("sorts by fee", async () => {
    const res = await search("sort=fee_asc&limit=50");
    const fees = res.body.data.map((l) => l.consultationFee);
    expect(fees).toEqual([...fees].sort((a, b) => a - b));
  });

  it("returns an empty page, not an error, when nothing matches", async () => {
    const res = await search("q=zzzzzz");
    expect(res.status).toBe(200);
    expect(res.body.data).toEqual([]);
    expect(res.body.meta.total).toBe(0);
  });
});

describe("GET /lawyers/:id", () => {
  it("returns an approved lawyer's public profile", async () => {
    const mona = await prisma.user.findUnique({ where: { email: "lawyer@lawpulse.test" } });
    const res = await request(app).get(`/api/v1/lawyers/${mona.id}`);
    expect(res.status).toBe(200);
    expect(res.body.data).toMatchObject({ id: mona.id, fullName: "Mona Adel", consultationFee: 750, currency: "EGP" });
    for (const f of PRIVATE_FIELDS) expect(res.body.data).not.toHaveProperty(f);
  });

  it("returns 404 for pending lawyers and for clients' ids", async () => {
    const omar = await prisma.user.findUnique({ where: { email: "omar@lawpulse.test" } });
    const client = await prisma.user.findUnique({ where: { email: "client@lawpulse.test" } });
    expect((await request(app).get(`/api/v1/lawyers/${omar.id}`)).status).toBe(404);
    expect((await request(app).get(`/api/v1/lawyers/${client.id}`)).status).toBe(404);
  });

  it("rejects a non-numeric id", async () => {
    expect((await request(app).get("/api/v1/lawyers/abc")).status).toBe(422);
  });
});
