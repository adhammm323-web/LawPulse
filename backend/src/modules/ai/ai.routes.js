/* AI routes.
   aiRouter    -> /api/v1/ai                      any logged-in user (own history only)
   adminRouter -> /api/v1/admin/ai                admin usage numbers
   resourceRouter -> /api/v1/admin/legal-resources  admin list / add / edit (audit-logged) */
"use strict";

const { z } = require("zod");
const express = require("express");
const prisma = require("../../config/database");
const ApiError = require("../../utils/ApiError");
const asyncHandler = require("../../utils/asyncHandler");
const validate = require("../../middleware/validate");
const authenticate = require("../../middleware/authenticate");
const { authorize } = require("../../middleware/authorize");
const { limiter } = require("../../middleware/rateLimit");
const { idParams, id, upper } = require("../../validators/common");
const { audit } = require("../../services/audit");
const { ok, created, paginated } = require("../../utils/response");
const service = require("./ai.service");
const { uploadSingle } = require("../../middleware/upload");

const historyQuery = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(20),
});
const analyzeBody = z.object({
  text: z.string().trim().min(20, "Paste at least 20 characters of text.").max(20000, "Text must be 20,000 characters or fewer."),
  documentId: id.optional(),
});
const searchBody = z.object({
  query: z.string().trim().min(3, "Search for at least 3 characters.").max(500),
  limit: z.coerce.number().int().min(1).max(20).default(10),
});

// AI calls cost money with a real provider: 30 per 15 minutes per user.
const aiLimiter = limiter({ windowMs: 15 * 60 * 1000, limit: 30, message: "Too many AI requests. Please wait a few minutes.", keyGenerator: (req) => "u" + req.user.id });

// ---------- users ----------
const aiRouter = express.Router();
aiRouter.use(authenticate);
aiRouter.post("/ner/analyze", aiLimiter, validate({ body: analyzeBody }), asyncHandler(async (req, res) =>
  ok(res, await service.analyze(req.user, req.body), "Text analysed.")));
// A PDF (multipart field "file"): needs AI_PROVIDER=ner, which reads the PDF text in the model service.
aiRouter.post("/ner/analyze-file", aiLimiter, uploadSingle, asyncHandler(async (req, res) =>
  ok(res, await service.analyzeFile(req.user, req.file), "Document analysed.")));
aiRouter.get("/ner/history", validate({ query: historyQuery }), asyncHandler(async (req, res) => {
  const { items, meta } = await service.nerHistory(req.user, req.query);
  paginated(res, items, meta);
}));
aiRouter.post("/semantic-search", aiLimiter, validate({ body: searchBody }), asyncHandler(async (req, res) =>
  ok(res, await service.search(req.user, req.body), "Search completed.")));
aiRouter.get("/semantic-search/history", validate({ query: historyQuery }), asyncHandler(async (req, res) => {
  const { items, meta } = await service.searchHistory(req.user, req.query);
  paginated(res, items, meta);
}));

// ---------- admin: usage ----------
const adminRouter = express.Router();
adminRouter.use(authenticate, authorize("ADMIN"));
adminRouter.get("/stats", asyncHandler(async (req, res) => ok(res, await service.adminStats())));

// ---------- admin: legal resources ----------
const KINDS = ["LAW", "RULINGS", "GUIDE", "TEMPLATE"];
const resourceFields = {
  name: z.string().trim().min(3, "Name must be at least 3 characters.").max(120),
  kind: upper(z.enum(KINDS)),
  sourceUrl: z.string().trim().url("Enter a full URL (https://...).").max(500).refine((u) => /^https?:\/\//i.test(u), "Only http(s) links.").nullable(),
  enabled: z.boolean(),
};
const createBody = z.object({ name: resourceFields.name, kind: resourceFields.kind, sourceUrl: resourceFields.sourceUrl.optional(), enabled: resourceFields.enabled.optional() });
const updateBody = createBody.partial().refine((b) => Object.keys(b).length > 0, { message: "Send at least one field to change." });
const resourceDto = (r) => ({ id: r.id, name: r.name, kind: r.kind, sourceUrl: r.sourceUrl, enabled: r.enabled, createdAt: r.createdAt, updatedAt: r.updatedAt });
const snapshot = (r) => ({ name: r.name, kind: r.kind, sourceUrl: r.sourceUrl, enabled: r.enabled });

const resourceRouter = express.Router();
resourceRouter.use(authenticate, authorize("ADMIN"));
resourceRouter.get("/", asyncHandler(async (req, res) =>
  ok(res, (await prisma.legalResource.findMany({ orderBy: [{ enabled: "desc" }, { name: "asc" }] })).map(resourceDto))));
resourceRouter.post("/", validate({ body: createBody }), asyncHandler(async (req, res) => {
  const r = await prisma.$transaction(async (tx) => {
    const row = await tx.legalResource.create({ data: req.body });
    await audit(tx, req, { action: "legal_resource.create", entityType: "LegalResource", entityId: row.id, after: snapshot(row) });
    return row;
  });
  created(res, resourceDto(r), "Resource added.");
}));
resourceRouter.patch("/:id", validate({ params: idParams, body: updateBody }), asyncHandler(async (req, res) => {
  const r = await prisma.$transaction(async (tx) => {
    const before = await tx.legalResource.findUnique({ where: { id: req.params.id } });
    if (!before) throw ApiError.notFound("Resource not found.");
    const row = await tx.legalResource.update({ where: { id: before.id }, data: req.body });
    await audit(tx, req, { action: "legal_resource.update", entityType: "LegalResource", entityId: row.id, before: snapshot(before), after: snapshot(row) });
    return row;
  });
  ok(res, resourceDto(r), "Resource updated.");
}));

module.exports = { aiRouter, adminRouter, resourceRouter };
