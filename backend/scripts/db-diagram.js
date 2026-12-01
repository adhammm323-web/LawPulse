/* Draws the LIVE database structure (tables, keys, relations, row counts) as an HTML page.
   Everything is read from MySQL's information_schema, so it always matches the real database.

   Usage (from backend/, MySQL running):
     npm run db:diagram          -> docs/database-diagram.html (open it in a browser)
   Reads DATABASE_URL from backend/.env (the development database). Read-only: changes nothing. */
"use strict";

process.env.NODE_ENV = process.env.NODE_ENV || "development";
const fs = require("fs");
const path = require("path");
const prisma = require("../src/config/database");

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);

async function main() {
  const [{ db }] = await prisma.$queryRaw`SELECT DATABASE() AS db`;
  const tables = await prisma.$queryRaw`
    SELECT TABLE_NAME AS name FROM information_schema.TABLES
    WHERE TABLE_SCHEMA = DATABASE() AND TABLE_TYPE = 'BASE TABLE' AND TABLE_NAME <> '_prisma_migrations'
    ORDER BY TABLE_NAME`;
  const columns = await prisma.$queryRaw`
    SELECT TABLE_NAME AS t, COLUMN_NAME AS c, COLUMN_TYPE AS type, IS_NULLABLE AS nullable, COLUMN_KEY AS k
    FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() ORDER BY TABLE_NAME, ORDINAL_POSITION`;
  const fks = await prisma.$queryRaw`
    SELECT k.TABLE_NAME AS t, k.COLUMN_NAME AS c, k.REFERENCED_TABLE_NAME AS rt, k.REFERENCED_COLUMN_NAME AS rc, r.DELETE_RULE AS onDelete
    FROM information_schema.KEY_COLUMN_USAGE k
    JOIN information_schema.REFERENTIAL_CONSTRAINTS r ON r.CONSTRAINT_NAME = k.CONSTRAINT_NAME AND r.CONSTRAINT_SCHEMA = k.TABLE_SCHEMA
    WHERE k.TABLE_SCHEMA = DATABASE() AND k.REFERENCED_TABLE_NAME IS NOT NULL
    ORDER BY k.TABLE_NAME, k.COLUMN_NAME`;
  // Single-column unique indexes -> one-to-one relations.
  const uniques = await prisma.$queryRaw`
    SELECT TABLE_NAME AS t, COLUMN_NAME AS c FROM information_schema.STATISTICS s
    WHERE TABLE_SCHEMA = DATABASE() AND NON_UNIQUE = 0
      AND (SELECT COUNT(*) FROM information_schema.STATISTICS s2 WHERE s2.TABLE_SCHEMA = s.TABLE_SCHEMA AND s2.TABLE_NAME = s.TABLE_NAME AND s2.INDEX_NAME = s.INDEX_NAME) = 1`;
  const unique = new Set(uniques.map((u) => `${u.t}.${u.c}`));

  const counts = {};
  for (const { name } of tables) {
    const [{ n }] = await prisma.$queryRawUnsafe(`SELECT COUNT(*) AS n FROM \`${name.replace(/`/g, "")}\``);
    counts[name] = Number(n);
  }

  const fkSet = new Set(fks.map((f) => `${f.t}.${f.c}`));
  const colsBy = {};
  for (const col of columns) (colsBy[col.t] ||= []).push(col);

  // ---------- Mermaid ER diagram (keys only, so it stays readable) ----------
  const mType = (t) => t.replace(/\(.*$/, "").replace(/[^a-z]/gi, "") || "col";
  const lines = ["erDiagram"];
  for (const { name } of tables) {
    const keyCols = (colsBy[name] || []).filter((c) => c.k === "PRI" || fkSet.has(`${name}.${c.c}`));
    lines.push(`  ${name} {`);
    for (const c of keyCols) {
      const marks = [c.k === "PRI" && "PK", fkSet.has(`${name}.${c.c}`) && "FK"].filter(Boolean).join(",");
      lines.push(`    ${mType(c.type)} ${c.c} ${marks}`);
    }
    lines.push("  }");
  }
  for (const f of fks) {
    const col = (colsBy[f.t] || []).find((c) => c.c === f.c);
    const optional = col && col.nullable === "YES";
    const oneToOne = unique.has(`${f.t}.${f.c}`) || (col && col.k === "PRI" && (colsBy[f.t] || []).filter((c) => c.k === "PRI").length === 1);
    const left = optional ? "|o" : "||";
    const right = oneToOne ? "o|" : "o{";
    lines.push(`  ${f.rt} ${left}--${right} ${f.t} : "${f.c}"`);
  }

  // ---------- HTML ----------
  const relRows = fks.map((f) => {
    const col = (colsBy[f.t] || []).find((c) => c.c === f.c);
    const kind = unique.has(`${f.t}.${f.c}`) || (col && col.k === "PRI") ? "one-to-one" : "one-to-many";
    return `<tr><td>${esc(f.t)}.<b>${esc(f.c)}</b></td><td>→</td><td>${esc(f.rt)}.${esc(f.rc)}</td><td>${kind}${col && col.nullable === "YES" ? " (optional)" : ""}</td><td>${esc(f.onDelete)}</td></tr>`;
  }).join("\n");
  const tableBlocks = tables.map(({ name }) => {
    const rows = (colsBy[name] || []).map((c) => {
      const fk = fks.find((f) => f.t === name && f.c === c.c);
      const key = [c.k === "PRI" && "PK", fk && `FK → ${fk.rt}`, unique.has(`${name}.${c.c}`) && c.k !== "PRI" && "UNIQUE"].filter(Boolean).join(", ");
      return `<tr><td>${esc(c.c)}</td><td>${esc(c.type)}</td><td>${c.nullable === "YES" ? "yes" : ""}</td><td>${esc(key)}</td></tr>`;
    }).join("");
    return `<details><summary><b>${esc(name)}</b> <span class="muted">${counts[name]} row(s)</span></summary><table><tr><th>Column</th><th>Type</th><th>Null</th><th>Key</th></tr>${rows}</table></details>`;
  }).join("\n");

  const html = `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><title>Law Pulse database - ${esc(db)}</title>
<meta name="viewport" content="width=device-width, initial-scale=1">
<style>
  body { font-family: system-ui, Segoe UI, Arial, sans-serif; margin: 0; background: #f4f1ea; color: #1b1b1b; }
  header { background: #0a0a0a; color: #fff; padding: 22px 32px; }
  header h1 { margin: 0; font-size: 24px; } header p { margin: 6px 0 0; color: #c59b27; }
  main { padding: 24px 32px; }
  section { background: #fff; border-radius: 14px; padding: 20px 24px; margin-bottom: 20px; box-shadow: 0 1px 3px rgba(0,0,0,.06); }
  h2 { margin-top: 0; font-size: 19px; }
  .diagram { overflow: auto; max-height: 80vh; } .diagram svg { max-width: none !important; }
  .zoom { margin-bottom: 10px; font-size: 14px; } .zoom button { margin-left: 6px; padding: 5px 12px; border: 1px solid #c99b18; background: #fff; border-radius: 8px; cursor: pointer; }
  table { border-collapse: collapse; width: 100%; font-size: 14px; }
  th, td { text-align: left; padding: 6px 10px; border-bottom: 1px solid #eee; } th { background: #faf7f0; }
  details { border-bottom: 1px solid #eee; padding: 8px 0; } summary { cursor: pointer; }
  .muted { color: #777; font-size: 13px; margin-left: 6px; }
  .stats { display: flex; gap: 24px; flex-wrap: wrap; } .stats b { font-size: 26px; color: #98751d; display: block; }
  input { padding: 8px 12px; border: 1px solid #ddd; border-radius: 8px; width: 260px; margin-bottom: 10px; }
</style></head>
<body>
<header><h1>Law Pulse database: ${esc(db)}</h1><p>Read live from MySQL information_schema on ${new Date().toLocaleString("en-GB")}</p></header>
<main>
<section class="stats"><div><b>${tables.length}</b>tables</div><div><b>${fks.length}</b>relations (foreign keys)</div><div><b>${Object.values(counts).reduce((a, b) => a + b, 0)}</b>rows in total</div></section>
<section><h2>Relationship diagram</h2><p class="muted">Keys only (PK = primary key, FK = foreign key). ||--o{ = one-to-many, ||--o| = one-to-one, |o = optional. Scroll sideways to see all of it.</p>
<div class="zoom">Zoom <button data-z="fit">Fit to page</button><button data-z="0.6">60%</button><button data-z="1">100%</button><button data-z="1.5">150%</button></div>
<div class="diagram"><pre class="mermaid">
${lines.join("\n")}
</pre></div></section>
<section><h2>All relations</h2><input id="q" placeholder="Filter, e.g. consultations" oninput="for (const r of document.querySelectorAll('#rels tr:not(:first-child)')) r.style.display = r.textContent.toLowerCase().includes(this.value.toLowerCase()) ? '' : 'none'">
<table id="rels"><tr><th>Column</th><th></th><th>Points to</th><th>Type</th><th>On delete</th></tr>
${relRows}
</table></section>
<section><h2>Tables and columns</h2>${tableBlocks}</section>
</main>
<script type="module">
  import mermaid from "https://cdn.jsdelivr.net/npm/mermaid@11/dist/mermaid.esm.min.mjs";
  mermaid.initialize({ startOnLoad: false, theme: "neutral", er: { useMaxWidth: false }, maxTextSize: 200000 });
  await mermaid.run();
  const svg = document.querySelector(".diagram svg");
  const full = svg.getBoundingClientRect().width;
  const zoom = (z) => { svg.style.width = z === "fit" ? "100%" : full * Number(z) + "px"; svg.style.height = "auto"; };
  document.querySelectorAll("[data-z]").forEach((b) => b.addEventListener("click", () => zoom(b.dataset.z)));
  zoom("fit");
</script>
</body></html>
`;
  const out = path.join(__dirname, "..", "docs", "database-diagram.html");
  fs.mkdirSync(path.dirname(out), { recursive: true });
  fs.writeFileSync(out, html);
  console.log(`${tables.length} tables, ${fks.length} relations -> ${path.relative(process.cwd(), out)}`);
}

main()
  .catch((err) => {
    console.error("Failed:", err.message);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
