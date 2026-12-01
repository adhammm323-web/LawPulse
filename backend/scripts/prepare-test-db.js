/* Applies migrations to the TEST database and seeds it.  npm run db:test:prepare */
"use strict";

const path = require("path");
const { execSync } = require("child_process");
require("dotenv").config({ path: path.join(__dirname, "..", ".env"), quiet: true });

const url = process.env.TEST_DATABASE_URL;
if (!url) {
  console.error("TEST_DATABASE_URL is not set in backend/.env");
  process.exit(1);
}
const env = { ...process.env, DATABASE_URL: url };
const run = (cmd) => execSync(cmd, { stdio: "inherit", env, cwd: path.join(__dirname, "..") });
run("npx prisma migrate deploy");
run("node prisma/seed.js --test");
