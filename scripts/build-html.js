// بيجمّع ملفات public/html/ في ملف واحد: public/index.html
// Run: npm run build:html
//
// public/html/index.html هو الهيكل الأساسي. أي سطر فيه كده:
//     <!-- @include client/home.html -->
// بيتبدل بمحتوى الملف public/html/client/home.html، وبنفس المسافة اللي قبل السطر.
// يعني بتعدل في الملفات الصغيرة اللي في public/html/، وبعدين تشغل الأمر ده.
"use strict";
const fs = require("node:fs");
const path = require("node:path");

const SRC = path.join(__dirname, "..", "public", "html");
const OUT = path.join(__dirname, "..", "public", "index.html");
const INCLUDE = /^(\s*)<!-- @include ([\w/.-]+\.html) -->$/;

/** يرجّع محتوى الملف بعد ما يبدل كل سطر @include بمحتوى الملف اللي بيشاور عليه. */
function build(file, seen = []) {
  if (seen.includes(file)) throw new Error("include loop: " + [...seen, file].join(" -> "));
  const lines = fs.readFileSync(path.join(SRC, file), "utf8").replace(/\r\n/g, "\n").replace(/\n$/, "").split("\n");
  return lines
    .map((line) => {
      const m = line.match(INCLUDE);
      if (!m) return line;
      const [, indent, child] = m;
      // نزود مسافة السطر على كل سطر في الملف (السطور الفاضية بتفضل فاضية)
      return build(child, [...seen, file])
        .split("\n")
        .map((l) => (l ? indent + l : l))
        .join("\n");
    })
    .join("\n");
}

function main() {
  const html = build("index.html") + "\n";
  if (process.argv.includes("--check")) {
    const current = fs.readFileSync(OUT, "utf8");
    if (current !== html) {
      console.error("public/index.html مش متطابق مع public/html/. شغّل: npm run build:html");
      process.exit(1);
    }
    console.log("public/index.html is up to date");
    return;
  }
  fs.writeFileSync(OUT, html);
  console.log("built public/index.html (" + html.split("\n").length + " lines)");
}

if (require.main === module) main();
module.exports = { build };
