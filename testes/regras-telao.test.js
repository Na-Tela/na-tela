// Testes do firestore.rules no telão (emulador do Firebase, nada toca o banco real).
// Garante que foto só entra no telão pelo servidor (api/moderar.js) ou pela equipe:
// pelo app, a pessoa só consegue postar recado.
// Rodar:  npx firebase emulators:exec --only firestore,auth --project demo-trela "node --test testes/*.test.js"
process.env.FIRESTORE_EMULATOR_HOST = process.env.FIRESTORE_EMULATOR_HOST || "127.0.0.1:8080";
const test = require("node:test");
const assert = require("node:assert");
const admin = require("firebase-admin");

if (!admin.apps.length) admin.initializeApp({ projectId: "demo-trela" });
const db = admin.firestore();
const BASE = "http://" + process.env.FIRESTORE_EMULATOR_HOST + "/v1/projects/demo-trela/databases/(default)/documents";

// Token sem assinatura: o emulador aceita e as regras enxergam como conta Google
const b64 = o => Buffer.from(JSON.stringify(o)).toString("base64url");
const token = uid => b64({ alg: "none", typ: "JWT" }) + "." + b64({
  sub: uid, user_id: uid, iat: Math.floor(Date.now() / 1000), exp: Math.floor(Date.now() / 1000) + 3600,
  aud: "demo-trela", iss: "https://securetoken.google.com/demo-trela", firebase: { sign_in_provider: "google.com" }
}) + ".";

const valor = v => typeof v === "string" ? { stringValue: v } : typeof v === "number" ? { integerValue: String(v) }
  : { mapValue: { fields: Object.fromEntries(Object.entries(v).map(([k, x]) => [k, valor(x)])) } };

// Cria um documento como a pessoa faria pelo app (criado = hora do servidor). Devolve o status HTTP.
async function criarComo(uid, caminho, dados) {
  const fields = Object.fromEntries(Object.entries(dados).map(([k, v]) => [k, valor(v)]));
  const r = await fetch(BASE.replace(/\/documents$/, "/documents:commit"), {
    method: "POST", headers: { "Content-Type": "application/json", Authorization: "Bearer " + token(uid) },
    body: JSON.stringify({ writes: [{
      update: { name: BASE.slice(BASE.indexOf("projects/")) + "/" + caminho, fields },
      currentDocument: { exists: false },
      updateTransforms: [{ fieldPath: "criado", setToServerValue: "REQUEST_TIME" }]
    }] })
  });
  return r.status;
}

let n = 0;
async function pessoa() {
  const uid = "r" + (++n) + "_" + Date.now();
  await db.doc("usuarios/" + uid).set({ nome: "Ana" });
  return uid;
}
async function foto() { return (await db.collection("fotos").add({ data: "data:image/jpeg;base64,/9j/", criado: admin.firestore.FieldValue.serverTimestamp() })).id; }
const ZERO = { fogo: 0, riso: 0, amor: 0 };
const id = () => "t" + (++n) + "_" + Date.now();

test("recado pelo app continua entrando no telão", async () => {
  const uid = await pessoa();
  assert.equal(await criarComo(uid, "telao/" + id(), { tipo: "recado", autor: uid, nome: "Ana", texto: "Boa noite galera", cor: "neon", reacoes: ZERO }), 200);
});

test("foto direto no telão pelo app é recusada", async () => {
  const uid = await pessoa();
  assert.equal(await criarComo(uid, "telao/" + id(), { tipo: "foto", autor: uid, nome: "Ana", texto: "", cor: "neon", reacoes: ZERO, fotoId: await foto() }), 403);
});

test("foto do desafio direto no telão pelo app é recusada", async () => {
  const uid = await pessoa();
  assert.equal(await criarComo(uid, "telao/" + id(), { tipo: "foto", acao: "desafio", autor: uid, nome: "Ana", texto: "", cor: "neon", reacoes: ZERO, fotoId: await foto() }), 403);
});

test("recado com foto escondida (fotoId) é recusado", async () => {
  const uid = await pessoa();
  assert.equal(await criarComo(uid, "telao/" + id(), { tipo: "recado", autor: uid, nome: "Ana", texto: "olha isso", cor: "neon", reacoes: ZERO, fotoId: await foto() }), 403);
});

test("concurso: a pessoa não cria a vaga nem a foto pelo app", async () => {
  const uid = await pessoa(), post = id(), noite = "2026-12-18";
  assert.equal(await criarComo(uid, "concorrentes/" + noite + "_" + uid, { post, noite, de: uid }), 403);
  assert.equal(await criarComo(uid, "telao/" + post, { tipo: "foto", acao: "concurso", vaga: noite + "_" + uid, autor: uid, nome: "Ana", texto: "", cor: "neon", reacoes: ZERO, fotoId: await foto() }), 403);
});

test("recado em nome de outra pessoa é recusado", async () => {
  const uid = await pessoa(), outro = await pessoa();
  assert.equal(await criarComo(uid, "telao/" + id(), { tipo: "recado", autor: outro, nome: "Ana", texto: "Boa noite galera", cor: "neon", reacoes: ZERO }), 403);
});

test("equipe ainda põe foto aprovada da fila no telão", async () => {
  const uid = await pessoa();
  await db.doc("equipe/" + uid).set({ nome: "Equipe" });
  assert.equal(await criarComo(uid, "telao/" + id(), { tipo: "foto", autor: "alguem", nome: "Bia", texto: "", cor: "neon", reacoes: ZERO, fotoId: await foto() }), 200);
});

// ---------- Filtro de texto: palavrão de desabafo passa, ofensa não ----------
const recado = (uid, texto) => criarComo(uid, "telao/" + id(), { tipo: "recado", autor: uid, nome: "Ana", texto, cor: "neon", reacoes: ZERO });

test("recado com palavrão de desabafo entra no telão", async () => {
  const uid = await pessoa();
  assert.equal(await recado(uid, "que porra de festa boa"), 200);
  assert.equal(await recado(uid, "caralho, que música"), 200);
});

test("recado com ofensa ou preconceito continua barrado", async () => {
  const uid = await pessoa();
  for (const t of ["o joão é um arrombado", "sai daqui viado", "fdp do dj", "macaco"]) assert.equal(await recado(uid, t), 403, t);
});

test("nome de perfil continua sem palavrão", async () => {
  const uid = "n" + (++n) + "_" + Date.now();
  // usuarios exige ultimoAcesso = hora do servidor; o criarComo só põe "criado", então manda os dois
  const comHora = async nome => {
    const r = await fetch(BASE.replace(/\/documents$/, "/documents:commit"), {
      method: "POST", headers: { "Content-Type": "application/json", Authorization: "Bearer " + token(uid) },
      body: JSON.stringify({ writes: [{
        update: { name: BASE.slice(BASE.indexOf("projects/")) + "/usuarios/" + uid, fields: { nome: valor(nome), cor: valor("neon") } },
        updateTransforms: [{ fieldPath: "criado", setToServerValue: "REQUEST_TIME" }, { fieldPath: "ultimoAcesso", setToServerValue: "REQUEST_TIME" }]
      }] })
    });
    return r.status;
  };
  assert.equal(await comHora("Porra Louca"), 403);
  assert.equal(await comHora("Ana Paula"), 200);
});
