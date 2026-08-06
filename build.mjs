// Monta um HTML único e autossuficiente a partir dos Design Components.
//
// O runtime (support.js) resolve <dc-import name="Icon"> buscando o irmão
// ./Icon.dc.html via fetch — o que não funciona ao abrir o arquivo direto do
// disco (file://). Aqui o Icon.dc.html vai embutido em base64 e é registrado
// em window.__resourceBlobs, o caminho que o próprio runtime já consulta antes
// de cair no fetch. React/ReactDOM também vão inline, então o arquivo abre sem
// servidor e sem rede.
//
//   node build.mjs   ->   dist/calculadora-pediatrica.html

import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = dirname(fileURLToPath(import.meta.url));
const read = (p) => readFileSync(resolve(root, p), "utf8");

const SUPPORT_TAG = '<script src="./support.js"></script>';
const OUT = "dist/calculadora-pediatrica.html";

const source = read("src/Calculadora_Pediatrica.dc.html");
const iconSrc = read("src/Icon.dc.html");
const support = read("src/support.js");
const react = read("vendor/react.production.min.js");
const reactDom = read("vendor/react-dom.production.min.js");

if (!source.includes(SUPPORT_TAG)) {
  throw new Error(`não achei ${SUPPORT_TAG} em src/Calculadora_Pediatrica.dc.html`);
}

// Um "</script>" dentro de um <script> inline encerra a tag no parser de HTML.
const inline = (js) => js.replace(/<\/script>/gi, "<\\/script>");

const iconB64 = Buffer.from(iconSrc, "utf8").toString("base64");

const bootstrap = `
// Icon.dc.html embutido: o runtime lê daqui em vez de buscar o arquivo irmão.
(function () {
  var b64 = "${iconB64}";
  var bin = atob(b64);
  var bytes = new Uint8Array(bin.length);
  for (var i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  var src = new TextDecoder("utf-8").decode(bytes);
  // __resources precisa existir (mesmo vazio) para o runtime não tentar
  // re-buscar a própria página, o que falha em file://.
  window.__resources = {};
  window.__resourceBlobs = {
    "./Icon.dc.html": new Blob([src], { type: "text/html" })
  };
})();
`.trim();

const head = [
  "<title>Calculadora Rápida de Emergência Pediátrica — protótipo</title>",
  `<script>${inline(react)}</script>`,
  `<script>${inline(reactDom)}</script>`,
  `<script>${bootstrap}</script>`,
  `<script>${inline(support)}</script>`
].join("\n");

// Função como replacement: o bundle do React contém "$&", que numa string de
// replacement seria expandido para o próprio trecho encontrado.
const html = source.replace(SUPPORT_TAG, () => head);

mkdirSync(resolve(root, "dist"), { recursive: true });
writeFileSync(resolve(root, OUT), html);

console.log(`${OUT} — ${(Buffer.byteLength(html) / 1024).toFixed(0)} KB`);
