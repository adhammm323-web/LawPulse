/* Runs once before the whole test run: fresh seed data and an empty upload folder,
   so results never depend on what earlier runs left behind. */
"use strict";

const fs = require("fs");
const path = require("path");
const { execSync } = require("child_process");

module.exports = async () => {
  fs.rmSync(path.join(__dirname, "..", "uploads-test"), { recursive: true, force: true });
  execSync("node prisma/seed.js --test", { cwd: path.join(__dirname, ".."), stdio: "ignore" });
};
