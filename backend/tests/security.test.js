/* Regression tests for the security audit (SECURITY_AUDIT.md). One test per fixed finding. */
"use strict";

const prisma = require("../src/config/database");
const { app, request, registerLawyer, auth, FILES } = require("./helpers");

afterAll(async () => {
  await prisma.$disconnect();
});

describe("HTTP security headers", () => {
  it("SEC-03: CSP pins each CDN to the exact package folder instead of allowing the whole host", async () => {
    const res = await request(app).get("/api/v1/health");
    const csp = res.headers["content-security-policy"];
    const scriptSrc = csp.split(";").map((d) => d.trim()).find((d) => d.startsWith("script-src "));
    expect(scriptSrc).toBeDefined();
    const sources = scriptSrc.split(/\s+/).slice(1);
    expect(sources).toContain("'self'");
    expect(sources).toContain("https://unpkg.com/lucide@0.460.0/dist/umd/");
    expect(sources).toContain("https://cdn.jsdelivr.net/npm/sweetalert2@11.14.5/dist/");
    // No bare CDN host (that would allow every package on it) and nothing that allows inline code.
    expect(sources).not.toContain("https://unpkg.com");
    expect(sources).not.toContain("https://cdn.jsdelivr.net");
    expect(sources.some((s) => /unsafe-inline|unsafe-eval/.test(s))).toBe(false);
  });

  it("SEC-03: the CSP paths match the <script> tags of the web app", async () => {
    const html = require("fs").readFileSync(require("path").join(__dirname, "..", "..", "public", "html", "index.html"), "utf8");
    const cdnScripts = [...html.matchAll(/src="(https:\/\/[^"]+)"/g)].map((m) => m[1]);
    expect(cdnScripts.length).toBeGreaterThan(0);
    const csp = (await request(app).get("/api/v1/health")).headers["content-security-policy"];
    const allowed = csp.split(";").find((d) => d.trim().startsWith("script-src")).trim().split(/\s+/).slice(1);
    for (const src of cdnScripts) expect(allowed.some((a) => a.endsWith("/") && src.startsWith(a))).toBe(true);
  });

  it("SEC-05: sends a Permissions-Policy that turns off unused browser features", async () => {
    const res = await request(app).get("/api/v1/health");
    expect(res.headers["permissions-policy"]).toMatch(/camera=\(\)/);
    expect(res.headers["permissions-policy"]).toMatch(/geolocation=\(\)/);
    expect(res.headers["permissions-policy"]).toMatch(/microphone=\(\)/);
  });
});

describe("Verification documents", () => {
  it("SEC-07: parallel uploads cannot push a lawyer past the 10-document cap", async () => {
    const lawyer = await registerLawyer();
    const upload = () =>
      request(app).post("/api/v1/lawyers/verification-documents").set(auth(lawyer.token)).field("type", "OTHER").attach("file", FILES.pdf, "card.pdf");
    const results = await Promise.all(Array.from({ length: 14 }, upload));
    const statuses = results.map((r) => r.status);
    expect(statuses.filter((s) => s === 201)).toHaveLength(10);
    expect(statuses.filter((s) => s === 409)).toHaveLength(4);
    expect(await prisma.verificationDocument.count({ where: { lawyerId: lawyer.user.id } })).toBe(10);
  });
});
