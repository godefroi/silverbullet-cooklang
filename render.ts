// Turns Cooklang source into HTML using the official cooklang-rs parser (WASM).
// The package ships wasm-bindgen "bundler" glue (`import * as wasm from "x.wasm"`),
// which neither plug-compile nor Node load directly, so the module is instantiated
// by hand from raw bytes and handed to the glue.
import * as cl from "@cooklang/cooklang/pkg/cooklang_wasm_bg.js";

let parser: cl.Parser | undefined;

export function initWasm(bytes: Uint8Array) {
  if (parser) return;
  const module = new WebAssembly.Module(bytes);
  const instance = new WebAssembly.Instance(module, { "./cooklang_wasm_bg.js": cl as any });
  cl.__wbg_set_wasm(instance.exports);
  parser = new cl.Parser();
}

const esc = (s: unknown) =>
  String(s ?? "").replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

export function renderRecipe(source: string, scale?: number): string {
  if (!parser) throw new Error("initWasm not called");
  const r = parser.parse(source, scale ?? null);
  const { recipe } = r;
  const out: string[] = [];

  if (r.report.trim()) {
    // The report is already HTML (escaped source plus color spans).
    out.push(`<details class="cook-report"><summary>Parser warnings</summary><pre>${r.report}</pre></details>`);
  }

  // ponytail: raw frontmatter, shown as written. The interpreted metadata drops
  // nonstandard keys (category, original); switch to it if we want typed time/servings.
  const { title, ...rest } = recipe.raw_metadata.map as Record<string, unknown>;
  if (title) out.push(`<h1>${esc(title)}</h1>`);
  const shown = Object.entries(rest);
  if (shown.length) {
    out.push(`<dl class="cook-meta">${shown.map(([k, v]) =>
      `<dt>${esc(k)}</dt><dd>${esc(typeof v === "object" ? JSON.stringify(v) : v)}</dd>`).join("")}</dl>`);
  }

  const ingredients = parser.group_ingredients(r)
    .filter(({ index }) => cl.ingredient_should_be_listed(recipe.ingredients[index]));
  if (ingredients.length) {
    out.push(`<h2>Ingredients</h2><ul class="cook-ingredients">`);
    for (const { index, quantity } of ingredients) {
      const ing = recipe.ingredients[index];
      const qty = cl.grouped_quantity_is_empty(quantity) ? "" : cl.grouped_quantity_display(quantity);
      out.push(`<li><span class="cook-qty">${esc(qty)}</span> <b>${esc(cl.ingredient_display_name(ing))}</b>${ing.note ? ` <i>(${esc(ing.note)})</i>` : ""}${cl.ingredient_is_optional(ing) ? ` <small class="cook-optional">(optional)</small>` : ""}</li>`);
    }
    out.push(`</ul>`);
  }

  const cookware = recipe.cookware.filter((c) => cl.cookware_should_be_listed(c));
  if (cookware.length) {
    out.push(`<h2>Cookware</h2><ul class="cook-cookware">${cookware.map((c) =>
      `<li>${esc(cl.cookware_display_name(c))}</li>`).join("")}</ul>`);
  }

  const qty = (q: cl.Quantity | null | undefined) => (q ? cl.quantity_display(q) : "");
  for (const section of recipe.sections) {
    if (!section.content.length) continue;
    out.push(`<h2>${esc(section.name ?? "Steps")}</h2>`);
    for (const c of section.content) {
      if (c.type === "text") {
        out.push(`<blockquote class="cook-note">${esc(c.value)}</blockquote>`);
        continue;
      }
      const parts = c.value.items.map((it) => {
        switch (it.type) {
          case "text": return esc(it.value);
          case "ingredient": {
            const ing = recipe.ingredients[it.index];
            const q = qty(ing.quantity);
            return `<span class="cook-ing" title="${esc(q)}">${esc(cl.ingredient_display_name(ing))}${q ? ` <small>(${esc(q)})</small>` : ""}</span>`;
          }
          case "cookware": return `<span class="cook-ware">${esc(cl.cookware_display_name(recipe.cookware[it.index]))}</span>`;
          case "timer": {
            const t = recipe.timers[it.index];
            return `<span class="cook-timer">⏲ ${esc([t.name, qty(t.quantity)].filter(Boolean).join(" "))}</span>`;
          }
          case "inlineQuantity": return `<span class="cook-inline-qty">${esc(qty(recipe.inline_quantities[it.index]))}</span>`;
        }
      });
      out.push(`<div class="cook-step"><span class="cook-step-num">${c.value.number}</span><p>${parts.join("")}</p></div>`);
    }
  }
  return out.join("\n");
}

// Fields we set ourselves, or that SilverBullet's object index reserves; frontmatter can't override them.
const reserved = new Set(["ref", "tag", "tags", "itags", "range", "name", "page", "title", "ingredients", "requires"]);

/**
 * Index objects for one .cook file: a `recipe` (frontmatter, ingredient names, and `requires`, the
 * canonical names of its non-optional ingredients) and one
 * `ingredient` per listed ingredient, so queries can answer "which recipes use X".
 */
export function recipeObjects(path: string, source: string) {
  if (!parser) throw new Error("initWasm not called");
  const r = parser.parse(source, null);
  const { recipe } = r;
  const meta = recipe.raw_metadata.map as Record<string, unknown>;
  const title = String(meta.title ?? path.replace(/^.*\//, "").replace(/\.cook$/, ""));

  const ingredients = parser.group_ingredients(r)
    .filter(({ index }) => cl.ingredient_should_be_listed(recipe.ingredients[index]))
    .map(({ index, quantity }, i) => {
      const ing = recipe.ingredients[index];
      return {
        ref: `${path}@${i}`,
        tag: "ingredient",
        name: cl.ingredient_display_name(ing),
        canonicalName: ing.name,
        optional: cl.ingredient_is_optional(ing),
        quantity: cl.grouped_quantity_is_empty(quantity) ? "" : cl.grouped_quantity_display(quantity),
        note: ing.note ?? "",
        page: path,
        recipe: title,
      };
    });

  // Canonical, not display, names: in `@white rum|rum{}` the alias is only step text, and matching
  // on it would let any rum stand in for white rum. An ingredient that is optional in one mention
  // and required in another has an entry for each, so it ends up in the list.
  const requires = new Map<string, string>();
  for (const { optional, canonicalName } of ingredients) {
    const key = canonicalName.toLowerCase();
    if (!optional && !requires.has(key)) requires.set(key, canonicalName);
  }

  const extra = Object.fromEntries(Object.entries(meta).filter(([k]) => !reserved.has(k)));
  return [
    { ...extra, ref: path, tag: "recipe", name: path, page: path, title, ingredients: [...new Set(ingredients.map((i) => i.name))], requires: [...requires.values()] },
    ...ingredients,
  ];
}
