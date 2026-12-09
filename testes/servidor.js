// Servidor local pra testar o Trela inteiro no computador, sem tocar no banco real:
// serve as páginas (como o Vercel, com cleanUrls) e roda as funções de api/ ligadas ao emulador.
// Rodar (ver testes/LEIA.md):  npm run emulador   → abre http://localhost:3000/teste/
const http = require("http");
const fs = require("fs");
const path = require("path");

if (!process.env.FIRESTORE_EMULATOR_HOST) {
  console.error("Sem emulador. Rode pelo  npm run emulador  (ele liga o emulador e este servidor juntos).");
  process.exit(1);
}
const RAIZ = path.join(__dirname, "..");
const PORTA = Number(process.env.PORTA || 3000);
const TIPOS = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8", ".json": "application/json", ".webmanifest": "application/manifest+json", ".png": "image/png", ".svg": "image/svg+xml", ".ico": "image/x-icon" };
const REESCRITAS = { "/app": "/index.html", "/teste/app": "/teste/index.html" };

function arquivo(caminho) {
  const tentativas = [caminho, caminho + ".html", path.join(caminho, "index.html")];
  for (const t of tentativas) {
    const abs = path.join(RAIZ, t);
    if (!abs.startsWith(RAIZ) || abs.includes(path.sep + "node_modules")) return null;
    try { if (fs.statSync(abs).isFile()) return abs; } catch (e) { /* tenta o próximo */ }
  }
  return null;
}

async function api(nome, req, res, url) {
  const abs = path.join(RAIZ, "api", nome + ".js");
  if (nome.startsWith("_") || !fs.existsSync(abs)) { res.writeHead(404); return res.end("não existe"); }
  let corpo = "";
  for await (const parte of req) corpo += parte;
  try { req.body = corpo ? JSON.parse(corpo) : {}; } catch (e) { req.body = corpo; }
  req.query = Object.fromEntries(url.searchParams);
  const resp = {
    statusCode: 200,
    status(c) { this.statusCode = c; return this; },
    json(o) { res.writeHead(this.statusCode, { "Content-Type": "application/json" }); res.end(JSON.stringify(o)); return this; }
  };
  try { await require(abs)(req, resp); }
  catch (e) { console.error("[" + nome + "]", e); res.writeHead(500); res.end("erro"); }
}

http.createServer(async (req, res) => {
  const url = new URL(req.url, "http://localhost");
  let p = decodeURIComponent(url.pathname);
  const m = p.match(/^\/api\/([\w-]+)$/);
  if (m) return api(m[1], req, res, url);
  p = REESCRITAS[p] || p;
  const abs = arquivo(p);
  if (!abs) { res.writeHead(404, { "Content-Type": "text/html; charset=utf-8" }); return fs.createReadStream(path.join(RAIZ, "404.html")).pipe(res); }
  const cab = { "Content-Type": TIPOS[path.extname(abs)] || "application/octet-stream", "Cache-Control": "no-cache" };
  if (p === "/teste/sw.js") cab["Service-Worker-Allowed"] = "/teste";
  res.writeHead(200, cab);
  fs.createReadStream(abs).pipe(res);
}).listen(PORTA, () => {
  console.log("Trela local: http://localhost:" + PORTA + "/teste/  (banco: emulador " + process.env.FIRESTORE_EMULATOR_HOST + ")");
  console.log("Balcão: http://localhost:" + PORTA + "/teste/balcao   Telão: http://localhost:" + PORTA + "/teste/telao");
});
