// Keeps index.html, public/css/ and public/js/ in sync. Run: npm run test:web
import { describe, it, expect } from "vitest";
import fs from "node:fs";
import path from "node:path";

const PUB = path.join(import.meta.dirname, "..", "..", "public");
const html = fs.readFileSync(path.join(PUB, "index.html"), "utf8");
const jsFiles = fs.readdirSync(path.join(PUB, "js"));
const js = jsFiles.map((f) => fs.readFileSync(path.join(PUB, "js", f), "utf8")).join("\n");
const ids = new Set([...html.matchAll(/\bid="([\w-]+)"/g)].map((m) => m[1]));

describe("index.html <-> JavaScript", () => {
  it("every element id used by the JavaScript exists in index.html", () => {
    const used = new Set();
    for (const re of [/\$\("#([\w-]+)/g, /getElementById\("([\w-]+)"\)/g, /setText\("([\w-]+)"/g, /setCount\("([\w-]+)"/g]) {
      for (const m of js.matchAll(re)) used.add(m[1]);
    }
    // ids that the JavaScript creates itself (modals built at runtime), e.g. field("pwCurrent", ...) or { id: "specName" }
    const created = new Set([...js.matchAll(/\bid: "([\w-]+)"|field\("([\w-]+)"/g)].map((m) => m[1] || m[2]));
    const missing = [...used].filter((id) => !ids.has(id) && !created.has(id));
    expect(used.size).toBeGreaterThan(100);
    expect(missing).toEqual([]);
  });

  it("every <template> the code clones exists", () => {
    const templates = new Set([...js.matchAll(/(?:clone|cloneEl)\("([\w-]+)"\)/g)].map((m) => m[1]));
    expect([...templates].filter((t) => !ids.has(t))).toEqual([]);
  });

  it("every page the router can open has a <section class=page-view>", () => {
    const pages = new Set([...js.matchAll(/pages: \[([^\]]+)\]/g)].flatMap((m) => [...m[1].matchAll(/"([\w-]+)"/g)].map((x) => x[1])));
    expect(pages.size).toBeGreaterThan(20);
    for (const p of pages) expect(html).toMatch(new RegExp(`<section class="page-view" id="${p}"`));
  });

  it("ids are unique", () => {
    const all = [...html.matchAll(/\bid="([\w-]+)"/g)].map((m) => m[1]);
    expect(all.filter((id, i) => all.indexOf(id) !== i)).toEqual([]);
  });
});

describe("files linked from index.html", () => {
  it("links every CSS file in public/css/, in numeric order", () => {
    const linked = [...html.matchAll(/href="\.\/css\/([\w.-]+\.css)"/g)].map((m) => m[1]);
    const onDisk = fs.readdirSync(path.join(PUB, "css")).sort();
    expect(linked).toEqual(onDisk);
  });

  it("loads every JS file once, core.js first and main.js last", () => {
    const linked = [...html.matchAll(/src="\.\/js\/([\w-]+\.js)"/g)].map((m) => m[1]);
    expect([...linked].sort()).toEqual([...jsFiles].sort());
    expect(linked[0]).toBe("core.js");
    expect(linked.at(-1)).toBe("main.js");
    expect(html.indexOf("./api.js")).toBeLessThan(html.indexOf("./js/core.js"));
  });

  it("has no inline event handlers (the security policy blocks them)", () => {
    expect(html).not.toMatch(/\son[a-z]+="/);
  });
});

describe("html/ source files", () => {
  it("public/index.html is the up-to-date build of html/ (run: npm run build:html)", async () => {
    const { createRequire } = await import("node:module");
    const { build } = createRequire(import.meta.url)("../../scripts/build-html.js");
    expect(build("index.html") + "\n").toBe(html);
  });
});
