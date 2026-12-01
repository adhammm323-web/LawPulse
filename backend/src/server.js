/* Entry point: starts the HTTP server and shuts down cleanly. */
"use strict";

const env = require("./config/environment");
const app = require("./app");
const prisma = require("./config/database");

const server = app.listen(env.PORT, async () => {
  console.log(`Law Pulse API listening on http://localhost:${env.PORT}  (docs: /api/docs)`);
  try {
    await prisma.$queryRaw`SELECT 1`;
    console.log("MySQL connected.");
  } catch (err) {
    console.error("MySQL NOT reachable - check DATABASE_URL in backend/.env:", err.message);
  }
});

function shutdown(signal) {
  console.log(`${signal} received, shutting down...`);
  server.close(async () => {
    await prisma.$disconnect().catch(() => {});
    process.exit(0);
  });
  // Force exit if connections hang.
  setTimeout(() => process.exit(1), 10000).unref();
}
process.on("SIGINT", () => shutdown("SIGINT"));
process.on("SIGTERM", () => shutdown("SIGTERM"));
process.on("unhandledRejection", (err) => {
  console.error("[unhandledRejection]", err);
});
