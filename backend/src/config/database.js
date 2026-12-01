/* Single shared Prisma client. */
"use strict";

const { PrismaClient } = require("@prisma/client");
const env = require("./environment");

const prisma = new PrismaClient({
  // Tests trigger constraint errors on purpose; logging them there is just noise.
  log: env.isTest ? [] : env.isProduction ? ["error"] : ["warn", "error"],
});

module.exports = prisma;
