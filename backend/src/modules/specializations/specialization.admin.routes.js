/* /api/v1/admin/specializations - admins manage the practice areas lawyers can pick.
   Every change is audit-logged. A specialization still used by any lawyer cannot be deleted
   (rename it instead), so no lawyer silently loses a practice area. */
"use strict";

const { z } = require("zod");
const router = require("express").Router();
const prisma = require("../../config/database");
const ApiError = require("../../utils/ApiError");
const asyncHandler = require("../../utils/asyncHandler");
const validate = require("../../middleware/validate");
const authenticate = require("../../middleware/authenticate");
const { authorize } = require("../../middleware/authorize");
const { idParams } = require("../../validators/common");
const { audit } = require("../../services/audit");
const { ok, created, noContent } = require("../../utils/response");

const slugify = (name) => name.toLowerCase().normalize("NFKD").replace(/[^\p{L}\p{N}]+/gu, "-").replace(/^-+|-+$/g, "").slice(0, 80);

const name = z.string().trim().min(2, "Name must be at least 2 characters.").max(80);
const slug = z.string().trim().toLowerCase().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, "Use lowercase letters, numbers and dashes.").max(80);
const createBody = z.object({ name, slug: slug.optional() });
const updateBody = z.object({ name: name.optional(), slug: slug.optional() }).refine((b) => b.name || b.slug, { message: "Send a name or a slug." });

const dto = (s) => ({ id: s.id, name: s.name, slug: s.slug, lawyerCount: s._count?.lawyers ?? 0, createdAt: s.createdAt });
const withCount = { _count: { select: { lawyers: true } } };

/** Unique name / slug: the DB constraint decides; turn its error into a clear 409. */
function duplicate(err) {
  if (err?.code === "P2002") return ApiError.conflict("A specialization with this name or slug already exists.");
  return err;
}

router.use(authenticate, authorize("ADMIN"));

router.get("/", asyncHandler(async (req, res) => {
  const rows = await prisma.specialization.findMany({ orderBy: { name: "asc" }, include: withCount });
  ok(res, rows.map(dto));
}));

router.post("/", validate({ body: createBody }), asyncHandler(async (req, res) => {
  const data = { name: req.body.name, slug: req.body.slug || slugify(req.body.name) };
  if (!data.slug) throw ApiError.validation([{ field: "body.slug", message: "Add a slug (latin letters, numbers and dashes)." }]);
  try {
    const row = await prisma.$transaction(async (tx) => {
      const r = await tx.specialization.create({ data, include: withCount });
      await audit(tx, req, { action: "specialization.create", entityType: "Specialization", entityId: r.id, after: data });
      return r;
    });
    created(res, dto(row), "Specialization added.");
  } catch (err) {
    throw duplicate(err);
  }
}));

router.patch("/:id", validate({ params: idParams, body: updateBody }), asyncHandler(async (req, res) => {
  try {
    const row = await prisma.$transaction(async (tx) => {
      const before = await tx.specialization.findUnique({ where: { id: req.params.id } });
      if (!before) throw ApiError.notFound("Specialization not found.");
      const r = await tx.specialization.update({ where: { id: before.id }, data: req.body, include: withCount });
      await audit(tx, req, { action: "specialization.update", entityType: "Specialization", entityId: r.id, before: { name: before.name, slug: before.slug }, after: { name: r.name, slug: r.slug } });
      return r;
    });
    ok(res, dto(row), "Specialization updated.");
  } catch (err) {
    throw duplicate(err);
  }
}));

router.delete("/:id", validate({ params: idParams }), asyncHandler(async (req, res) => {
  await prisma.$transaction(async (tx) => {
    const before = await tx.specialization.findUnique({ where: { id: req.params.id }, include: withCount });
    if (!before) throw ApiError.notFound("Specialization not found.");
    if (before._count.lawyers > 0) throw ApiError.conflict(`${before._count.lawyers} lawyer(s) still use this specialization. Rename it instead.`);
    await tx.specialization.delete({ where: { id: before.id } });
    await audit(tx, req, { action: "specialization.delete", entityType: "Specialization", entityId: before.id, before: { name: before.name, slug: before.slug } });
  });
  noContent(res);
}));

module.exports = router;
