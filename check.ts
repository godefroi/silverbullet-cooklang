// Renders a fixed sample, then every .cook file under an optional folder; fails on any throw or missing piece.
// Usage: node check.ts [folder]
import fs from "node:fs";
import path from "node:path";
import { initWasm, renderRecipe } from "./render.ts";

const root = process.argv[2];
initWasm(fs.readFileSync(new URL("./node_modules/@cooklang/cooklang/pkg/cooklang_wasm_bg.wasm", import.meta.url)));

// Fixed sample covering frontmatter, sections, notes, ingredient notes, timers, escaping.
const sample = `---
title: Test <Recipe>
category: Tests
---
== Part A ==
> A note & such

Mix @flour{2%cups}(sifted) in a #bowl{} for ~{5%minutes}.

== Part B ==
Add @salt{}.
`;
const html = renderRecipe(sample);
for (const want of ["<h1>Test &#60;Recipe&#62;</h1>", "<dt>category</dt><dd>Tests</dd>", "<h2>Part A</h2>", "<h2>Part B</h2>",
  "A note &#38; such", "<b>flour</b>", "<i>(sifted)</i>", "cook-ware\">bowl", "⏲ 5 min"]) {
  if (!html.includes(want)) throw new Error(`sample render missing ${want}\n${html}`);
}

// The parser's warning report is inserted as HTML; source text echoed in it must be escaped.
const report = renderRecipe("Bake ~{5%<img src=x onerror=alert(1)>}.");
if (!report.includes("Parser warnings")) throw new Error(`expected a warning report\n${report}`);
if (/<img/i.test(report)) throw new Error(`report not escaped\n${report}`);

let n = 0;
for (const f of root ? fs.readdirSync(root, { recursive: true }) as string[] : []) {
  if (!f.endsWith(".cook")) continue;
  n++;
  const out = renderRecipe(fs.readFileSync(path.join(root, f), "utf8"));
  if (!out.includes("<h1>") || !out.includes("cook-step")) throw new Error(`${f}: no title or steps`);
}
console.log(`ok: sample + ${n} files rendered`);
