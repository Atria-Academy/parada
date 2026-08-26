// Monta o site a partir dos Design Components. Gera duas saídas:
//
//   dist/index.html                   o site publicado (PWA: manifest, ícones, service worker)
//   dist/calculadora-pediatrica.html  arquivo único offline, abre direto do disco
//
// O runtime (support.js) resolve <dc-import name="Icon"> buscando o irmão
// ./Icon.dc.html via fetch — o que não funciona ao abrir o arquivo do disco (file://).
// Aqui o Icon.dc.html vai embutido em base64 e é registrado em window.__resourceBlobs,
// o caminho que o próprio runtime já consulta antes de cair no fetch. React/ReactDOM
// também vão inline, então as duas saídas funcionam sem servidor e sem rede.
//
//   node build.mjs

import { readFileSync, writeFileSync, mkdirSync, readdirSync, copyFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = dirname(fileURLToPath(import.meta.url));
const read = (p) => readFileSync(resolve(root, p), "utf8");

const SUPPORT_TAG = '<script src="./support.js"></script>';
const VIEWPORT_TAG = '<meta name="viewport" content="width=device-width, initial-scale=1">';

// viewport-fit=cover deixa o app pintar sob o notch; as áreas seguras são devolvidas
// pelo CSS via env(safe-area-inset-*). O zoom continua liberado de propósito.
const VIEWPORT_MOBILE =
  '<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">';

const THEME_LIGHT = "#F3F5F8"; // --phone-bg claro
const THEME_DARK = "#0B1116"; // --phone-bg escuro

const source = read("src/Calculadora_Pediatrica.dc.html");
const iconSrc = read("src/Icon.dc.html");
const support = read("src/support.js");
const swSource = read("src/sw.js");
const react = read("vendor/react.production.min.js");
const reactDom = read("vendor/react-dom.production.min.js");

// Exatamente uma ocorrência: as trocas abaixo usam String.replace, que atinge só a
// primeira. Com duas ocorrências o build passaria e a segunda ficaria para trás.
for (const [tag, name] of [[SUPPORT_TAG, "support.js"], [VIEWPORT_TAG, "viewport"]]) {
  const n = source.split(tag).length - 1;
  if (n !== 1) {
    throw new Error(
      `esperava 1 tag de ${name} em src/Calculadora_Pediatrica.dc.html, encontrei ${n}`
    );
  }
}

// Um "</script>" dentro de um <script> inline encerra a tag no parser de HTML.
const inline = (js) => js.replace(/<\/script>/gi, "<\\/script>");

const buildId = createHash("sha256")
  .update(source + iconSrc + support + react + reactDom + swSource)
  .digest("hex")
  .slice(0, 12);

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

// A barra de status do sistema fica sobre o app; a cor dela precisa acompanhar o
// tema escolhido dentro do app, que é estado do componente e não do sistema.
const themeColorSync = `
(function () {
  try {
    var LIGHT = ${JSON.stringify(THEME_LIGHT)}, DARK = ${JSON.stringify(THEME_DARK)};
    var sync = function () {
      var root = document.querySelector(".approot[data-theme]");
      if (!root) return;
      var color = root.getAttribute("data-theme") === "dark" ? DARK : LIGHT;
      var metas = document.querySelectorAll('meta[name="theme-color"]');
      for (var i = 0; i < metas.length; i++) {
        metas[i].removeAttribute("media");
        metas[i].setAttribute("content", color);
      }
    };
    new MutationObserver(sync).observe(document.documentElement, {
      subtree: true, attributes: true, attributeFilter: ["data-theme"]
    });
    if (document.readyState === "loading") {
      document.addEventListener("DOMContentLoaded", function () { setTimeout(sync, 0); });
    } else {
      setTimeout(sync, 0);
    }
  } catch (e) {}
})();
`.trim();

const swRegister = `
(function () {
  if (!("serviceWorker" in navigator)) return;
  var ok = location.protocol === "https:" || location.hostname === "localhost";
  if (!ok) return;
  window.addEventListener("load", function () {
    navigator.serviceWorker.register("/sw.js").catch(function () {});
  });
})();
`.trim();

const WEB_HEAD = `
<title>Calculadora Rápida de Emergência Pediátrica</title>
<meta name="description" content="Protótipo de apoio de cálculo pediátrico. Dados fictícios de demonstração — não use para decisão clínica.">
<meta name="robots" content="noindex, nofollow">
<meta name="color-scheme" content="light dark">
<meta name="theme-color" content="${THEME_LIGHT}" media="(prefers-color-scheme: light)">
<meta name="theme-color" content="${THEME_DARK}" media="(prefers-color-scheme: dark)">
<meta name="mobile-web-app-capable" content="yes">
<meta name="apple-mobile-web-app-capable" content="yes">
<meta name="apple-mobile-web-app-status-bar-style" content="default">
<meta name="apple-mobile-web-app-title" content="Calc. Pediátrica">
<meta name="format-detection" content="telephone=no">
<link rel="manifest" href="/manifest.webmanifest">
<link rel="apple-touch-icon" href="/apple-touch-icon.png">
<link rel="icon" href="/favicon-32.png" sizes="32x32">
<link rel="icon" href="/icon-192.png" sizes="192x192">
`.trim();

const OFFLINE_HEAD = `
<title>Calculadora Rápida de Emergência Pediátrica</title>
<meta name="color-scheme" content="light dark">
<meta name="theme-color" content="${THEME_LIGHT}" media="(prefers-color-scheme: light)">
<meta name="theme-color" content="${THEME_DARK}" media="(prefers-color-scheme: dark)">
`.trim();

function render({ web }) {
  const head = [
    web ? WEB_HEAD : OFFLINE_HEAD,
    `<script>${inline(react)}</script>`,
    `<script>${inline(reactDom)}</script>`,
    `<script>${bootstrap}</script>`,
    `<script>${themeColorSync}</script>`,
    web ? `<script>${swRegister}</script>` : "",
    `<script>${inline(support)}</script>`
  ]
    .filter(Boolean)
    .join("\n");

  // Função como replacement: o bundle do React contém "$&", que numa string de
  // replacement seria expandido para o próprio trecho encontrado.
  return source.replace(VIEWPORT_TAG, () => VIEWPORT_MOBILE).replace(SUPPORT_TAG, () => head);
}

const dist = resolve(root, "dist");
mkdirSync(dist, { recursive: true });

const site = render({ web: true });
const offline = render({ web: false });

writeFileSync(resolve(dist, "index.html"), site);
writeFileSync(resolve(dist, "calculadora-pediatrica.html"), offline);
// replaceAll, não replace: com uma única troca sobraria o marcador real se ele
// aparecesse depois de qualquer outra menção no arquivo, e o cache do service
// worker passaria a ter sempre o mesmo nome — nunca invalidando entre deploys.
const sw = swSource.replaceAll("__BUILD_ID__", buildId);
if (sw.includes("__BUILD_ID__") || !sw.includes(buildId)) {
  throw new Error("sw.js: marcador de versão não foi substituído — o cache não invalidaria entre deploys");
}
writeFileSync(resolve(dist, "sw.js"), sw);

const publicDir = resolve(root, "public");
for (const file of readdirSync(publicDir)) {
  copyFileSync(resolve(publicDir, file), resolve(dist, file));
}

const kb = (s) => (Buffer.byteLength(s) / 1024).toFixed(0);
console.log(`build ${buildId}`);
console.log(`  dist/index.html                  ${kb(site)} KB`);
console.log(`  dist/calculadora-pediatrica.html ${kb(offline)} KB`);
console.log(`  dist/sw.js + ${readdirSync(publicDir).length} arquivos de public/`);
