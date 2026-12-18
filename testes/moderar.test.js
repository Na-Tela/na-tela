// Testes da moderação de fotos (api/moderar.js) no emulador do Firebase. Nada toca o banco real.
// Rodar:  npx firebase emulators:exec --only firestore,auth --project demo-trela "node --test testes/*.test.js"
// O Google Vision é trocado por um classificador falso, então dá pra testar cada nível.
process.env.FIRESTORE_EMULATOR_HOST = process.env.FIRESTORE_EMULATOR_HOST || "127.0.0.1:8080";
const test = require("node:test");
const assert = require("node:assert");
const admin = require("firebase-admin");
const { moderar, medir, decidir } = require("../api/moderar.js");

if (!admin.apps.length) admin.initializeApp({ projectId: "demo-trela" });
const db = admin.firestore();
const FOTO = "data:image/jpeg;base64,/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAP////8=";
const niveis = (adult, violence = 1, racy = 1) => async () => ({ adult, violence, racy });
let n = 0;
async function pessoa(nome) {
  const uid = "u" + (++n) + "_" + Date.now();
  await db.doc("usuarios/" + uid).set({ nome: nome || "Ana", ultimoAcesso: admin.firestore.FieldValue.serverTimestamp() });
  return uid;
}
async function foto() { return (await db.collection("fotos").add({ data: FOTO, criado: admin.firestore.FieldValue.serverTimestamp() })).id; }

test("regra: só nudez muito provável barra; provável vai pro balcão; foto ousada só no muito provável", () => {
  assert.equal(decidir({ adult: 5, violence: 1, racy: 5 }).decisao, "barrada");
  assert.equal(decidir({ adult: 4, violence: 1, racy: 1 }).decisao, "fila");
  assert.equal(decidir({ adult: 3, violence: 3, racy: 4 }).decisao, "telao");   // foto escura/borrada costuma cair em "possível"
  assert.equal(decidir({ adult: 1, violence: 4, racy: 1 }).decisao, "fila");
  assert.equal(decidir({ adult: 1, violence: 1, racy: 5 }).decisao, "fila");
});

test("foto limpa vai direto pro telão e fica registrada pra medição", async () => {
  const uid = await pessoa(), f = await foto();
  const r = await moderar(admin, db, uid, { fotoId: f, texto: "bora", cor: "verde" }, niveis(1));
  assert.equal(r.corpo.resultado, "telao");
  const t = (await db.doc("telao/" + r.corpo.id).get()).data();
  assert.equal(t.autor, uid); assert.equal(t.nome, "Ana"); assert.equal(t.fotoId, f);
  assert.deepEqual(t.reacoes, { fogo: 0, riso: 0, amor: 0 });
  assert.equal((await db.doc("moderacoes/" + f).get()).data().decisao, "telao");
});

test("nudez provável cai na fila do balcão, marcada como do filtro", async () => {
  const uid = await pessoa(), f = await foto();
  const r = await moderar(admin, db, uid, { fotoId: f, texto: "", cor: "neon" }, niveis(4));
  assert.equal(r.corpo.resultado, "fila");
  const d = (await db.doc("fila/" + r.corpo.id).get()).data();
  assert.equal(d.filtro, true); assert.equal(d.barrada, undefined); assert.match(d.motivo, /nudez/);
});

test("nudez muito provável é barrada e pausa as fotos da pessoa", async () => {
  const uid = await pessoa(), f = await foto();
  const r = await moderar(admin, db, uid, { fotoId: f, cor: "neon" }, niveis(5));
  assert.equal(r.corpo.resultado, "barrada");
  assert.equal((await db.doc("fila/" + r.corpo.id).get()).data().barrada, true);
  await db.doc("limites/" + uid).delete();   // passa o limite de 30 s
  const r2 = await moderar(admin, db, uid, { fotoId: await foto(), cor: "neon" }, niveis(1));
  assert.equal(r2.corpo.resultado, "bloqueado");
  // a equipe apaga o cartão da foto barrada: desbloqueia
  await db.doc("fila/" + r.corpo.id).delete();
  const r3 = await moderar(admin, db, uid, { fotoId: await foto(), cor: "neon" }, niveis(1));
  assert.equal(r3.corpo.resultado, "telao");
});

test("se o filtro cair, a foto vai pro balcão (nunca direto pra TV)", async () => {
  const uid = await pessoa(), f = await foto();
  const r = await moderar(admin, db, uid, { fotoId: f, cor: "neon" }, async () => { throw new Error("vision fora"); });
  assert.equal(r.corpo.resultado, "fila");
  assert.match((await db.doc("fila/" + r.corpo.id).get()).data().motivo, /fora do ar/);
});

test("uma foto a cada 25 s por pessoa", async () => {
  const uid = await pessoa();
  assert.equal((await moderar(admin, db, uid, { fotoId: await foto(), cor: "neon" }, niveis(1))).corpo.resultado, "telao");
  assert.equal((await moderar(admin, db, uid, { fotoId: await foto(), cor: "neon" }, niveis(1))).status, 429);
});

test("legenda com ofensa vai pro balcão mesmo com foto limpa", async () => {
  const uid = await pessoa();
  const r = await moderar(admin, db, uid, { fotoId: await foto(), texto: "olha o arrombado ali", cor: "neon" }, niveis(1));
  assert.equal(r.corpo.resultado, "fila");
});

test("legenda com palavrão de desabafo passa direto", async () => {
  const uid = await pessoa();
  await new Promise(r => setTimeout(r, 10));
  const r = await moderar(admin, db, uid, { fotoId: await foto(), texto: "que porra de festa boa", cor: "neon" }, niveis(1));
  assert.equal(r.corpo.resultado, "telao");
});

test("conta suspensa não manda", async () => {
  const uid = await pessoa();
  await db.doc("suspensos/" + uid).set({ nome: "Ana" });
  assert.equal((await moderar(admin, db, uid, { fotoId: await foto(), cor: "neon" }, niveis(1))).status, 403);
});

test("concurso: entra com a vaga; a segunda foto da noite é recusada", async () => {
  const uid = await pessoa();
  const r = await moderar(admin, db, uid, { fotoId: await foto(), cor: "neon", acao: "concurso" }, niveis(1));
  assert.equal(r.corpo.resultado, "telao");
  const t = (await db.doc("telao/" + r.corpo.id).get()).data();
  assert.equal(t.acao, "concurso");
  assert.equal((await db.doc("concorrentes/" + t.vaga).get()).data().post, r.corpo.id);
  await db.doc("limites/" + uid).delete();
  assert.equal((await moderar(admin, db, uid, { fotoId: await foto(), cor: "neon", acao: "concurso" }, niveis(1))).status, 409);
});

test("concurso na fila: a vaga já aponta pro post que a equipe cria ao aprovar", async () => {
  const uid = await pessoa();
  const r = await moderar(admin, db, uid, { fotoId: await foto(), cor: "neon", acao: "concurso" }, niveis(4));
  const d = (await db.doc("fila/" + r.corpo.id).get()).data();
  assert.ok(d.telaoId && d.vaga);
  assert.equal((await db.doc("concorrentes/" + d.vaga).get()).data().post, d.telaoId);
});

test("medir: só a equipe, e conta quantas fotos já aceitas o filtro teria segurado", async () => {
  const uid = await pessoa();
  assert.equal((await medir(admin, db, uid, {}, niveis(1))).status, 403);
  await db.doc("equipe/" + uid).set({ nome: "Equipe" });
  let i = 0;
  const r = await medir(admin, db, uid, { quantas: 10 }, async () => ({ adult: (i++ % 5 === 0) ? 4 : 1, violence: 1, racy: 1 }));
  assert.equal(r.status, 200);
  assert.ok(r.corpo.total > 0);
  assert.equal(r.corpo.fila + r.corpo.telao + r.corpo.barrada + r.corpo.erros, r.corpo.total);
  assert.equal(r.corpo.seguradas.length, r.corpo.fila + r.corpo.barrada);
});
