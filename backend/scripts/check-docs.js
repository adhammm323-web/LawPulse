/* Lists API routes that exist in Express but are missing from the OpenAPI file (and the reverse).
   Run: NODE_ENV=test node scripts/check-docs.js   (exit code 1 if anything is missing) */
"use strict";

process.env.NODE_ENV = process.env.NODE_ENV || "test";
const app = require("../src/app");
const openapi = require("../src/docs/openapi");

/** "^\/api\/v1\/?(?=\/|$)" -> "/api/v1" */
function mountPath(layer) {
  if (!layer.regexp || layer.regexp.fast_slash) return "";
  return layer.regexp.source
    .replace(/^\^/, "")
    .replace(/\\\/\?\(\?=\\\/\|\$\)$/, "")
    .replace(/\\\//g, "/");
}

const routes = new Set();
(function walk(stack, prefix) {
  for (const layer of stack) {
    if (layer.route) {
      for (const method of Object.keys(layer.route.methods)) {
        routes.add(method.toUpperCase() + " " + (prefix + layer.route.path).replace(/\/$/, ""));
      }
    } else if (layer.handle && layer.handle.stack) {
      walk(layer.handle.stack, prefix + mountPath(layer));
    }
  }
})(app._router.stack, "");

const documented = new Set();
for (const [path, ops] of Object.entries(openapi.paths)) {
  for (const method of Object.keys(ops)) documented.add(method.toUpperCase() + " /api/v1" + path.replace(/\{(\w+)\}/g, ":$1"));
}

const api = [...routes].filter((r) => r.includes(" /api/v1"));
const missing = api.filter((r) => !documented.has(r));
const stale = [...documented].filter((r) => !routes.has(r));
console.log(`${api.length} API routes, ${documented.size} documented operations.`);
if (missing.length) console.log("Not documented:\n  " + missing.join("\n  "));
if (stale.length) console.log("Documented but not routed:\n  " + stale.join("\n  "));
process.exit(missing.length || stale.length ? 1 : 0);
