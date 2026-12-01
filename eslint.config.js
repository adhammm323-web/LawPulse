// ESLint for the web app (public/). Run: npm run lint
// The files in public/js/ are classic <script> files loaded in order, so they share one global scope.
// Instead of listing every shared name by hand, we read the top-level declarations of each file.
"use strict";

const fs = require("fs");
const path = require("path");
const js = require("@eslint/js");
const globals = require("globals");

const JS_DIR = path.join(__dirname, "public", "js");
const shared = {};
for (const file of [path.join(__dirname, "public", "api.js"), ...fs.readdirSync(JS_DIR).map((f) => path.join(JS_DIR, f))]) {
  const src = fs.readFileSync(file, "utf8");
  for (const m of src.matchAll(/^(?:async\s+)?function\s+([\w$]+)|^(?:const|let|var|class)\s+([\w$]+)/gm)) {
    shared[m[1] || m[2]] = "writable";
  }
}

module.exports = [
  { ignores: ["backend/**", "node_modules/**", "backup/**", "database-export/**"] },
  js.configs.recommended,
  {
    files: ["public/**/*.js"],
    languageOptions: {
      ecmaVersion: 2023,
      sourceType: "script",
      globals: { ...globals.browser, ...shared, lucide: "readonly", Swal: "readonly" },
    },
    rules: {
      // Top-level names are used from other files, so only check unused names inside functions.
      "no-unused-vars": ["warn", { vars: "local", args: "after-used", caughtErrors: "none" }],
      // Shared names are declared once; redeclaring them in another file would break the page.
      "no-redeclare": ["error", { builtinGlobals: false }],
      eqeqeq: ["error", "smart"],
      "no-var": "error",
      "prefer-const": "warn",
    },
  },
  {
    files: ["tests/**/*.cjs", "scripts/**/*.js", "eslint.config.js", "vitest.config.js"],
    languageOptions: { ecmaVersion: 2023, sourceType: "commonjs", globals: { ...globals.node } },
  },
  {
    files: ["tests/**/*.mjs"],
    languageOptions: { ecmaVersion: 2023, sourceType: "module", globals: { ...globals.node, ...globals.browser } },
  },
];
