import { panelStyles } from "@silverbulletmd/silverbullet/lib/panel_styles";
import { index, space } from "@silverbulletmd/silverbullet/syscalls";
import { initWasm, recipeObjects, renderRecipe } from "./render.ts";
import { wasmBase64 } from "./wasm.gen.ts";

const ensureParser = () => initWasm(Uint8Array.from(atob(wasmBase64), (c) => c.charCodeAt(0)));

// Called from the editor iframe via system.invokeFunction("cooklang.render", source).
export function render(source: string): string {
  ensureParser();
  return renderRecipe(source);
}

// document:index fires for every non-markdown file after the indexer has cleared that
// file's old objects, so this only has to write the new ones.
export async function indexRecipe(path: string) {
  if (!path.endsWith(".cook")) return;
  try {
    ensureParser();
    const source = new TextDecoder().decode(await space.readFile(path));
    await index.indexObjects(path, recipeObjects(path, source));
  } catch (e: any) {
    // A deleted-mid-index or unparseable file shouldn't stop the rest of the space indexing.
    console.warn(`[cooklang] not indexing ${path}:`, e?.message || e);
  }
}

export async function editor(): Promise<{ html: string }> {
  return {
    html: `<!DOCTYPE html>
<html>
<head>
${await panelStyles()}
<style>
html, body { margin: 0; height: 100%; background: var(--root-background-color); color: var(--root-color, inherit); font-family: var(--editor-font, sans-serif); }
#bar { position: sticky; top: 0; display: flex; justify-content: flex-end; padding: 0.4rem; z-index: 1; }
#bar button { padding: 0.25rem 0.75rem; border: 1px solid var(--button-border-color); background: var(--button-background-color); color: var(--button-color); border-radius: 5px; cursor: pointer; }
#wrap { display: flex; height: calc(100% - 2.6rem); }
#src { display: none; flex: 1; resize: none; border: 0; border-right: 1px solid var(--button-border-color, #ccc); padding: 1rem; font: 14px/1.5 var(--editor-font-mono, monospace); background: inherit; color: inherit; outline: none; }
body.editing #src { display: block; }
#view { flex: 1; overflow: auto; padding: 0 1.5rem 2rem; max-width: 50rem; }
h1 { margin-top: 0.2rem; }
.cook-meta { display: grid; grid-template-columns: max-content 1fr; gap: 0.15rem 1rem; opacity: 0.8; font-size: 0.9em; }
.cook-meta dt { font-weight: bold; text-transform: capitalize; }
.cook-meta dd { margin: 0; }
.cook-ingredients { columns: 2; padding-left: 1.2rem; }
.cook-qty { opacity: 0.75; }
.cook-step { display: flex; gap: 0.75rem; align-items: baseline; }
.cook-step p { margin: 0.4rem 0; line-height: 1.6; }
.cook-step-num { font-weight: bold; min-width: 1.5rem; text-align: right; opacity: 0.6; }
.cook-ing { color: var(--link-color, #d97706); font-weight: 600; }
.cook-ing small { font-weight: normal; opacity: 0.8; }
.cook-ware { font-style: italic; text-decoration: underline dotted; }
.cook-timer { color: var(--link-missing-color, #2563eb); white-space: nowrap; }
.cook-note { border-left: 3px solid var(--button-border-color, #ccc); margin: 0.5rem 0; padding-left: 0.75rem; opacity: 0.8; }
.cook-report { margin: 0.5rem 0; font-size: 0.85em; }
.cook-report pre { white-space: pre-wrap; }
.err { color: red; white-space: pre-wrap; }
</style>
</head>
<body>
<div id="bar"><button id="toggle" title="Ctrl+E">Edit</button></div>
<div id="wrap"><textarea id="src" spellcheck="false"></textarea><div id="view"></div></div>
<script>
const sb = window.silverbullet;
const src = document.getElementById("src");
const view = document.getElementById("view");
const toggle = document.getElementById("toggle");
let dirty = false, renderTimer;

async function render() {
  try {
    view.innerHTML = await sb.syscall("system.invokeFunction", "cooklang.render", src.value);
  } catch (e) {
    view.innerHTML = '<pre class="err"></pre>';
    view.firstChild.textContent = "Render failed: " + (e.message ?? e);
  }
}

function load(e) {
  clearTimeout(renderTimer);
  dirty = false;
  src.value = new TextDecoder().decode(e.detail.data);
  render();
}
// A new file always replaces the buffer; SilverBullet has already saved the old one,
// because file-changed goes out on the first keystroke (see input handler).
sb.addEventListener("file-open", load);
// A remote change to the same file must not clobber unsaved local edits.
sb.addEventListener("file-update", (e) => { if (!dirty) load(e); });

sb.addEventListener("request-save", () => {
  dirty = false;
  sb.sendMessage("file-saved", { data: new TextEncoder().encode(src.value) });
});
sb.addEventListener("focus", () => (document.body.classList.contains("editing") ? src : window).focus());

src.addEventListener("input", () => {
  // Tell SilverBullet immediately, with no debounce: a delayed file-changed could fire after
  // navigation to another file and save this buffer over it. SilverBullet batches saves itself.
  if (!dirty) { dirty = true; sb.sendMessage("file-changed"); }
  clearTimeout(renderTimer); renderTimer = setTimeout(render, 250);
});

function setEditing(on) {
  document.body.classList.toggle("editing", on);
  toggle.textContent = on ? "Done" : "Edit";
  if (on) src.focus(); else render();
}
toggle.addEventListener("click", () => setEditing(!document.body.classList.contains("editing")));
document.addEventListener("keydown", (e) => {
  if ((e.ctrlKey || e.metaKey) && e.key === "e") { e.preventDefault(); toggle.click(); }
});
</script>
</body>
</html>`,
  };
}
