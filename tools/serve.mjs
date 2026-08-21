// Servidor estático mínimo para conferir dist/ localmente, inclusive do celular.
// Sem dependências.  node tools/serve.mjs [porta]

import { createServer } from "node:http";
import { readFileSync, existsSync } from "node:fs";
import { extname, join, normalize, resolve } from "node:path";
import { networkInterfaces } from "node:os";

const DIST = resolve(import.meta.dirname, "..", "dist");
const PORT = Number(process.argv[2] || 3000);

const TYPES = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".webmanifest": "application/manifest+json; charset=utf-8",
  ".png": "image/png",
  ".svg": "image/svg+xml"
};

createServer((req, res) => {
  const requested = decodeURIComponent((req.url || "/").split("?")[0]);
  const path = requested === "/" ? "/index.html" : requested;
  // normalize + prefixo impedem que "../" escape de dist/
  const file = join(DIST, normalize(path));
  if (!file.startsWith(DIST) || !existsSync(file)) {
    res.writeHead(404, { "content-type": "text/plain; charset=utf-8" });
    res.end("não encontrado");
    return;
  }
  const type = TYPES[extname(file)] || "application/octet-stream";
  // O service worker e o HTML não podem ficar presos em cache durante o teste.
  const cache = /\.(png|svg)$/.test(file) ? "public, max-age=3600" : "no-cache";
  res.writeHead(200, { "content-type": type, "cache-control": cache });
  res.end(readFileSync(file));
}).listen(PORT, "0.0.0.0", () => {
  console.log(`  local:  http://localhost:${PORT}`);
  for (const list of Object.values(networkInterfaces())) {
    for (const nic of list ?? []) {
      if (nic.family === "IPv4" && !nic.internal) {
        console.log(`  rede:   http://${nic.address}:${PORT}   (abra no celular)`);
      }
    }
  }
  console.log("\n  atenção: o service worker só registra em https ou localhost.");
});
