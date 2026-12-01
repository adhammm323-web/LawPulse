"use strict";

const router = require("express").Router();
const asyncHandler = require("../../utils/asyncHandler");
const healthService = require("./health.service");

/**
 * GET /api/v1/health
 * 200 when the API and the database answer, 503 when the database does not.
 */
router.get(
  "/",
  asyncHandler(async (req, res) => {
    const status = await healthService.check();
    res.status(status.database === "up" ? 200 : 503).json({
      success: status.database === "up",
      message: status.database === "up" ? "Service is healthy." : "Database is not reachable.",
      data: status,
      ...(status.database === "up" ? {} : { errors: [] }),
    });
  }),
);

module.exports = router;
