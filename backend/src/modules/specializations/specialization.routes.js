/* /api/v1/specializations - public list used by the Find Lawyer filters. */
"use strict";

const router = require("express").Router();
const prisma = require("../../config/database");
const asyncHandler = require("../../utils/asyncHandler");
const { ok } = require("../../utils/response");

router.get(
  "/",
  asyncHandler(async (req, res) => {
    const rows = await prisma.specialization.findMany({
      orderBy: { name: "asc" },
      select: {
        id: true,
        name: true,
        slug: true,
        _count: {
          select: { lawyers: { where: { lawyer: { verificationStatus: "APPROVED", user: { status: "ACTIVE" } } } } },
        },
      },
    });
    ok(res, rows.map(({ _count, ...s }) => ({ ...s, lawyerCount: _count.lawyers })));
  }),
);

module.exports = router;
