// Renders a fixed sample, then every .cook file under an optional folder; fails on any throw or missing piece.
// Usage: node check.ts [folder]
import fs from "node:fs";
import path from "node:path";
import { initWasm, recipeObjects, renderRecipe } from "./render.ts";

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

// Index objects: frontmatter carried over, reserved keys protected, one ingredient object each.
const [rec, ...ings] = recipeObjects("Tests/Sample.cook", sample + "Top with @flour{1%tbsp}.\n");
const want = { ref: "Tests/Sample.cook", tag: "recipe", page: "Tests/Sample.cook", title: "Test <Recipe>", category: "Tests" };
for (const [k, v] of Object.entries(want)) if ((rec as any)[k] !== v) throw new Error(`recipe.${k} = ${(rec as any)[k]}, want ${v}`);
if (JSON.stringify(rec.ingredients) !== '["flour","salt"]') throw new Error(`recipe.ingredients = ${JSON.stringify(rec.ingredients)}`);
if (ings.length !== 3 || ings[0].tag !== "ingredient" || ings[0].ref !== "Tests/Sample.cook@0" || ings[0].recipe !== "Test <Recipe>" || ings[0].note !== "sifted")
  throw new Error(`ingredient objects wrong: ${JSON.stringify(ings)}`);
const [noTitle] = recipeObjects("A/Plain Bread.cook", "---\ntag: evil\nref: x\n---\nMix @flour{}.\n");
if (noTitle.title !== "Plain Bread" || noTitle.tag !== "recipe" || noTitle.ref !== "A/Plain Bread.cook") throw new Error(`fallbacks wrong: ${JSON.stringify(noTitle)}`);

// `requires` holds canonical names (not aliases), once each whatever the case, without optional ingredients.
const drink = "---\nrequires: evil\n---\nStir @white rum|rum{2%oz}, @Lime Juice{1%oz} and @lime juice{1%tsp}. Add @?orange peel{1}, @?mint{1}, then @mint{2}.\n";
const [drinkRec, ...drinkIngs] = recipeObjects("Drink.cook", drink);
if (JSON.stringify(drinkRec.requires) !== '["white rum","Lime Juice","mint"]') throw new Error(`recipe.requires = ${JSON.stringify(drinkRec.requires)}`);
const flags = drinkIngs.map((i: any) => `${i.name}/${i.canonicalName}/${i.optional}`).join();
if (flags !== "rum/white rum/false,Lime Juice/Lime Juice/false,lime juice/lime juice/false,orange peel/orange peel/true,mint/mint/true,mint/mint/false")
  throw new Error(`ingredient flags wrong: ${flags}`);
const marks = renderRecipe(drink).match(/\(optional\)/g)?.length;
if (marks !== 2) throw new Error(`expected 2 "(optional)" marks, got ${marks}`);

// The parser's warning report is inserted as HTML; source text echoed in it must be escaped.
const report = renderRecipe("Bake ~{5%<img src=x onerror=alert(1)>}.");
if (!report.includes("Parser warnings")) throw new Error(`expected a warning report\n${report}`);
if (/<img/i.test(report)) throw new Error(`report not escaped\n${report}`);

let n = 0, bare = 0;
for (const f of root ? fs.readdirSync(root, { recursive: true }) as string[] : []) {
  if (!f.endsWith(".cook")) continue;
  n++;
  const src = fs.readFileSync(path.join(root, f), "utf8");
  const out = renderRecipe(src);
  if (!out.includes("<h1>") || !out.includes("cook-step")) throw new Error(`${f}: no title or steps`);
  const [r] = recipeObjects(f, src);
  if (!r.title) throw new Error(`${f}: recipe object has no title`);
  if (!r.ingredients.length) bare++;
}
console.log(`ok: sample + ${n} files rendered and indexed (${bare} with no @ingredients)`);
