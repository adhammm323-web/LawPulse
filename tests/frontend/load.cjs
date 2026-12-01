// Loads a classic browser script (public/...) into the test's jsdom window and returns the names we ask for.
// The app files are plain <script> files (no import/export), so this is how tests reach their functions.
"use strict";

const fs = require("fs");
const path = require("path");

/**
 * @param {string[]} files  e.g. ["js/core.js"] (relative to public/), evaluated together in order
 * @param {string[]} names  functions / constants to return
 */
function load(files, names) {
  const src = files.map((f) => fs.readFileSync(path.join(__dirname, "..", "..", "public", f), "utf8")).join("\n;\n");
  // One indirect eval = one shared scope, like the browser loading the files one after another.
  return (0, eval)(`${src}\n;({ ${names.join(", ")} })`);
}

module.exports = { load };
