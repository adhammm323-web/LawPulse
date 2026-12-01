/* FAQ.
   publicRouter -> /api/v1/faqs         published entries only
   adminRouter  -> /api/v1/admin/faqs   all entries; every change is audit-logged */
"use strict";

const { z } = require("zod");
const express = require("express");
const prisma = require("../../config/database");
const ApiError = require("../../utils/ApiError");
const asyncHandler = require("../../utils/asyncHandler");
const validate = require("../../middleware/validate");
const authenticate = require("../../middleware/authenticate");
const { authorize } = require("../../middleware/authorize");
const { idParams } = require("../../validators/common");
const { audit } = require("../../services/audit");
const { ok, created, noContent } = require("../../utils/response");

const ORDER = [{ sortOrder: "asc" }, { id: "asc" }];
const publicDto = (f) => ({ id: f.id, question: f.question, answer: f.answer, category: f.category, sortOrder: f.sortOrder });
const adminDto = (f) => ({ ...publicDto(f), isPublished: f.isPublished, createdAt: f.createdAt, updatedAt: f.updatedAt });
const snapshot = (f) => ({ question: f.question, answer: f.answer, category: f.category, sortOrder: f.sortOrder, isPublished: f.isPublished });

const fields = {
  question: z.string().trim().min(5, "Question must be at least 5 characters.").max(200),
  answer: z.string().trim().min(5, "Answer must be at least 5 characters.").max(5000),
  category: z.string().trim().min(2).max(60).nullable(),
  sortOrder: z.coerce.number().int().min(0).max(10000),
  isPublished: z.boolean(),
};
const createBody = z.object({
  question: fields.question, answer: fields.answer,
  category: fields.category.optional(), sortOrder: fields.sortOrder.optional(), isPublished: fields.isPublished.optional(),
});
const updateBody = createBody.partial().refine((b) => Object.keys(b).length > 0, { message: "Send at least one field to change." });
const publicQuery = z.object({ category: z.string().trim().min(1).max(60).optional() });

// ---------- public ----------
const publicRouter = express.Router();
publicRouter.get("/", validate({ query: publicQuery }), asyncHandler(async (req, res) => {
  const rows = await prisma.faq.findMany({ where: { isPublished: true, ...(req.query.category && { category: req.query.category }) }, orderBy: ORDER });
  ok(res, rows.map(publicDto));
}));
publicRouter.get("/:id", validate({ params: idParams }), asyncHandler(async (req, res) => {
  const f = await prisma.faq.findFirst({ where: { id: req.params.id, isPublished: true } });
  if (!f) throw ApiError.notFound("FAQ not found.");
  ok(res, publicDto(f));
}));

// ---------- admin ----------
const adminRouter = express.Router();
adminRouter.use(authenticate, authorize("ADMIN"));

adminRouter.get("/", asyncHandler(async (req, res) => ok(res, (await prisma.faq.findMany({ orderBy: ORDER })).map(adminDto))));

adminRouter.post("/", validate({ body: createBody }), asyncHandler(async (req, res) => {
  const f = await prisma.$transaction(async (tx) => {
    const row = await tx.faq.create({ data: { ...req.body, createdById: req.user.id } });
    await audit(tx, req, { action: "faq.create", entityType: "Faq", entityId: row.id, after: snapshot(row) });
    return row;
  });
  created(res, adminDto(f), "FAQ created.");
}));

adminRouter.patch("/:id", validate({ params: idParams, body: updateBody }), asyncHandler(async (req, res) => {
  const f = await prisma.$transaction(async (tx) => {
    const before = await tx.faq.findUnique({ where: { id: req.params.id } });
    if (!before) throw ApiError.notFound("FAQ not found.");
    const row = await tx.faq.update({ where: { id: before.id }, data: req.body });
    await audit(tx, req, { action: "faq.update", entityType: "Faq", entityId: row.id, before: snapshot(before), after: snapshot(row) });
    return row;
  });
  ok(res, adminDto(f), "FAQ updated.");
}));

adminRouter.delete("/:id", validate({ params: idParams }), asyncHandler(async (req, res) => {
  await prisma.$transaction(async (tx) => {
    const before = await tx.faq.findUnique({ where: { id: req.params.id } });
    if (!before) throw ApiError.notFound("FAQ not found.");
    await tx.faq.delete({ where: { id: before.id } });
    await audit(tx, req, { action: "faq.delete", entityType: "Faq", entityId: before.id, before: snapshot(before) });
  });
  noContent(res);
}));

module.exports = { publicRouter, adminRouter };
