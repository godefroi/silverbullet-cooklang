// plug-compile bundles one .js file, so the parser's .wasm goes in as a base64 string.
import fs from "node:fs";
const bytes = fs.readFileSync(new URL("./node_modules/@cooklang/cooklang/pkg/cooklang_wasm_bg.wasm", import.meta.url));
fs.writeFileSync(new URL("./wasm.gen.ts", import.meta.url), `export const wasmBase64 = "${bytes.toString("base64")}";\n`);
