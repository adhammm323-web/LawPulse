"use strict";

const prisma = require("../../config/database");

async function check() {
  const started = Date.now();
  let database = "up";
  try {
    await prisma.$queryRaw`SELECT 1`;
  } catch {
    database = "down";
  }
  return {
    api: "up",
    database,
    dbLatencyMs: Date.now() - started,
    uptimeSeconds: Math.round(process.uptime()),
    timestamp: new Date().toISOString(),
  };
}

module.exports = { check };
