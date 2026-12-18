// Testes do firestore.rules no bilhete secreto (emulador do Firebase, nada toca o banco real).
// Quem recebe não descobre quem mandou; só quem mandou e a equipe leem o remetente;
// até 3 por noite; uma resposta só; filtro de ofensa vale no bilhete e na resposta.
// Rodar:  npm run testar
process.env.FIRESTORE_EMULATOR_HOST = process.env.FIRESTORE_EMULATOR_HOST || "127.0.0.1:8080";
const test = require("node:test");
const assert = require("node:assert");
const admin = require("firebase-admin");

if (!admin.apps.length) admin.initializeApp({ projectId: "demo-trela" });
const db = admin.firestore();
const RAIZ = "projects/demo-trela/databases/(default)/documents";
const BASE = "http://" + process.env.FIRESTORE_EMULATOR_HOST + "/v1/" + RAIZ;

const b64 = o => Buffer.from(JSON.stringify(o)).toString("base64url");
const token = uid => b64({ alg: "none", typ: "JWT" }) + "." + b64({
  sub: uid, user_id: uid, iat: Math.floor(Date.now() / 1000), exp: Math.floor(Date.now() / 1000) + 3600,
  aud: "demo-trela", iss: "https://securetoken.google.com/demo-trela", firebase: { sign_in_provider: "google.com" }
}) + ".";
const valor = v => v === null ? { nullValue: null } : typeof v === "boolean" ? { booleanValue: v }
  : typeof v === "string" ? { stringValue: v } : typeof v === "number" ? { integerValue: String(v) }
  : { mapValue: { fields: Object.fromEntries(Object.entries(v).map(([k, x]) => [k, valor(x)])) } };
const campos = d => Object.fromEntries(Object.entries(d).map(([k, v]) => [k, valor(v)]));

// Grava vários documentos de uma vez como a pessoa faria pelo app. hora = campos que recebem a hora do servidor.
async function lote(uid, escritas) {
  const writes = escritas.map(([caminho, dados, hora = [], existe]) => ({
    update: { name: RAIZ + "/" + caminho, fields: campos(dados) },
    ...(existe === undefined ? {} : { currentDocument: { exists: existe } }),
    ...(hora.length ? { updateTransforms: hora.map(f => ({ fieldPath: f, setToServerValue: "REQUEST_TIME" })) } : {})
  }));
  const r = await fetch(BASE + ":commit", { method: "POST", headers: { "Content-Type": "application/json", Authorization: "Bearer " + token(uid) }, body: JSON.stringify({ writes }) });
  return r.status;
}
async function ler(uid, caminho) {
  const r = await fetch(BASE + "/" + caminho, { headers: { Authorization: "Bearer " + token(uid) } });
  return r.status;
}
// Mesma conta da noite que as regras fazem (vira às 6h de Brasília = 9h UTC)
function hoje() { const t = new Date(Date.now() - 9 * 3600e3); return t.getUTCFullYear() + "-" + String(t.getUTCMonth() + 1).padStart(2, "0") + "-" + String(t.getUTCDate()).padStart(2, "0"); }

let n = 0;
const id = () => "b" + (++n) + "_" + Date.now();
async function pessoa(nome = "Ana") { const uid = "p" + (++n) + "_" + Date.now(); await db.doc("usuarios/" + uid).set({ nome }); return uid; }

// Monta o lote de um bilhete. cota = número que fica gravado depois (1, 2, 3...)
function bilhete(de, para, cota, texto = "Teu sorriso iluminou o bar", bid = id(), mexer = {}) {
  const b = { para, texto, resposta: null, respondido: null, lido: false, ...(mexer.bilhete || {}) };
  const r = { de: mexer.de || de, deNome: "Bia", para: mexer.paraRem || para, paraNome: "Ana" };
  return { bid, escritas: [
    ["bilhetes/" + bid, b, ["criado"], false],
    ["remetentes/" + bid, r, ["criado"], false],
    ["cotas/" + de, { noite: mexer.noite || hoje(), n: cota }]
  ] };
}

test("manda bilhete, quem recebe lê sem ver o remetente; quem mandou e a equipe veem", async () => {
  const de = await pessoa("Bia"), para = await pessoa(), outro = await pessoa("Caio"), eq = await pessoa("Equipe");
  await db.doc("equipe/" + eq).set({ nome: "balcão" });
  const { bid, escritas } = bilhete(de, para, 1);
  assert.equal(await lote(de, escritas), 200);
  assert.equal(await ler(para, "bilhetes/" + bid), 200);
  assert.equal(await ler(para, "remetentes/" + bid), 403);
  assert.equal(await ler(de, "remetentes/" + bid), 200);
  assert.equal(await ler(de, "bilhetes/" + bid), 200);
  assert.equal(await ler(outro, "bilhetes/" + bid), 403);
  assert.equal(await ler(outro, "remetentes/" + bid), 403);
  assert.equal(await ler(eq, "remetentes/" + bid), 200);
});

test("bilhete sem o remetente guardado à parte é recusado", async () => {
  const de = await pessoa(), para = await pessoa();
  const { escritas } = bilhete(de, para, 1);
  assert.equal(await lote(de, [escritas[0], escritas[2]]), 403);
});

test("não dá pra pôr o bilhete no nome de outra pessoa", async () => {
  const de = await pessoa(), para = await pessoa(), outro = await pessoa();
  assert.equal(await lote(de, bilhete(de, para, 1, undefined, undefined, { de: outro }).escritas), 403);
});

test("no máximo 3 por noite, e a cota não volta pra trás", async () => {
  const de = await pessoa(), para = await pessoa();
  for (let i = 1; i <= 3; i++) assert.equal(await lote(de, bilhete(de, para, i).escritas), 200, "bilhete " + i);
  assert.equal(await lote(de, bilhete(de, para, 4).escritas), 403);
  assert.equal(await lote(de, bilhete(de, para, 1).escritas), 403);
  assert.equal(await lote(de, bilhete(de, para, 1, undefined, undefined, { noite: "2020-01-01" }).escritas), 403);
});

test("filtro: ofensa e telefone barrados; elogio ousado e palavrão de desabafo passam", async () => {
  const de = await pessoa(), para = await pessoa();
  assert.equal(await lote(de, bilhete(de, para, 1, "sua vadia").escritas), 403);
  assert.equal(await lote(de, bilhete(de, para, 1, "me liga 51999998888").escritas), 403);
  assert.equal(await lote(de, bilhete(de, para, 1, "porra, que noite boa").escritas), 200);
  assert.equal(await lote(de, bilhete(de, para, 2, "Tu é gostosa demais").escritas), 200);
});

test("não manda pra si mesmo nem pra quem bloqueou", async () => {
  const de = await pessoa(), para = await pessoa();
  assert.equal(await lote(de, bilhete(de, de, 1).escritas), 403);
  await db.doc("bloqueios/" + para + "_" + de).set({ de: para, alvo: de });
  assert.equal(await lote(de, bilhete(de, para, 1).escritas), 403);
});

test("quem recebe abre e responde uma vez só; ninguém mais mexe", async () => {
  const de = await pessoa(), para = await pessoa(), outro = await pessoa();
  const { bid, escritas } = bilhete(de, para, 1);
  assert.equal(await lote(de, escritas), 200);
  const caminho = "bilhetes/" + bid;
  const atual = async () => (await db.doc(caminho).get()).data();
  const gravar = async (uid, mudanca, hora = []) => {
    const d = { ...(await atual()), ...mudanca }; const criado = d.criado; delete d.criado;
    const w = { update: { name: RAIZ + "/" + caminho, fields: { ...campos(d), criado: { timestampValue: criado.toDate().toISOString() } } },
      ...(hora.length ? { updateTransforms: hora.map(f => ({ fieldPath: f, setToServerValue: "REQUEST_TIME" })) } : {}) };
    const r = await fetch(BASE + ":commit", { method: "POST", headers: { "Content-Type": "application/json", Authorization: "Bearer " + token(uid) }, body: JSON.stringify({ writes: [w] }) });
    return r.status;
  };
  assert.equal(await gravar(de, { lido: true }), 403);
  assert.equal(await gravar(outro, { lido: true }), 403);
  assert.equal(await gravar(para, { lido: true }), 200);
  assert.equal(await gravar(para, { texto: "trocado" }), 403);
  assert.equal(await gravar(para, { resposta: "seu otario" }, ["respondido"]), 403);
  assert.equal(await gravar(para, { resposta: "Me encontra no balcão às 23h" }, ["respondido"]), 200);
  assert.equal(await gravar(para, { resposta: "Mudei de ideia" }, ["respondido"]), 403);
});
