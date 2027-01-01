// Noite dos solteiros (api/solteiros.js), no emulador: quem pode ser sugerido, o que vaza e o que não vaza.
process.env.FIRESTORE_EMULATOR_HOST = process.env.FIRESTORE_EMULATOR_HOST || "127.0.0.1:8080";
process.env.FIREBASE_AUTH_EMULATOR_HOST = process.env.FIREBASE_AUTH_EMULATOR_HOST || "127.0.0.1:9099";
const test = require("node:test");
const assert = require("node:assert");
const fs = require("fs");
const path = require("path");
const vm = require("vm");
const admin = require("firebase-admin");
const fb = require("../api/_firebase.js");
const { atender, ASSUNTOS, ASSUNTO_OPOSTOS } = require("../api/solteiros.js");
const { noiteDe } = require("../api/resumo.js");
const adm = fb.oficial(), db = adm.firestore(), TS = admin.firestore.Timestamp;
let n = 0;

async function pessoa(nome, dados) {
  const id = "sol" + Date.now() + "_" + (++n);
  await db.doc("usuarios/" + id).set({ nome, cor: "#fff", criado: TS.now(), ultimoAcesso: TS.now(), sinal: "verde", sinalEm: TS.now(), ...dados });
  return id;
}
const pede = async (uid, acao, respostas) => { const [status, corpo] = await atender(adm, uid, { acao, respostas }); return { status, ...corpo }; };
const responde = (uid, r) => pede(uid, "responder", r);
async function zerar(ligado) {
  const s = await db.collection("solteiros").get(); await Promise.all(s.docs.map(d => d.ref.delete()));
  await db.doc("config/acoes").set({ solteiros: { ativo: ligado !== false, desde: TS.now() } }, { merge: true });
}
test.after(() => db.doc("config/acoes").set({ solteiros: { ativo: false } }, { merge: true }));

test("perguntas do app e assuntos do servidor têm as mesmas opções", () => {
  const fonte = fs.readFileSync(path.join(__dirname, "../teste/comum.js"), "utf8");
  const perguntas = vm.runInNewContext(fonte.match(/var SOLTEIROS_PERGUNTAS = (\[[\s\S]*?\n\]);/)[1]);
  assert.deepEqual(Array.from(perguntas, p => p.ops.length), ASSUNTOS.map(a => a.length));
});

test("sugere quem mais combina e só conta o que é igual", async () => {
  await zerar();
  const ana = await pessoa("Ana"), bia = await pessoa("Bia"), caio = await pessoa("Caio");
  assert.equal((await responde(caio, [1, 1, 3])).sugestao, null, "sozinho na lista");
  await responde(bia, [0, 2, 1]);
  const r = await responde(ana, [0, 0, 1]);
  assert.equal(r.sugestao.id, bia);
  assert.deepEqual(r.sugestao.comum, [0, 2]);
  assert.equal(r.sugestao.assunto, ASSUNTOS[2][1]);
  assert.deepEqual(Object.keys(r.sugestao).sort(), ["assunto", "comum", "id", "nome"], "não manda as respostas da outra pessoa");
  assert.equal((await pede(ana, "ver")).sugestao.id, bia, "não troca sozinha");
  const o = await pede(ana, "outra");
  assert.equal(o.sugestao.id, caio);
  assert.equal(o.sugestao.assunto, ASSUNTO_OPOSTOS);
  assert.equal((await pede(ana, "outra")).sugestao, null, "viu todo mundo");
  assert.ok((await pede(ana, "outra")).sugestao, "começa de novo");
});

test("não sugere bloqueio, amigo, suspenso, sem sinal verde ou quem já foi embora", async () => {
  await zerar();
  const eu = await pessoa("Eu"), r = [0, 0, 0], h = k => TS.fromMillis(Date.now() - k * 3600e3);
  const fora = {
    bloqueei: await pessoa("A"), meBloqueou: await pessoa("B"), amigo: await pessoa("C"), suspenso: await pessoa("D"),
    amarelo: await pessoa("E"), ontem: await pessoa("F"), sumiu: await pessoa("G")
  };
  for (const id of Object.values(fora)) await responde(id, r);
  await db.doc("bloqueios/" + eu + "_" + fora.bloqueei).set({ de: eu, alvo: fora.bloqueei });
  await db.doc("bloqueios/" + fora.meBloqueou + "_" + eu).set({ de: fora.meBloqueou, alvo: eu });
  await db.doc("amizades/" + eu + "_" + fora.amigo).set({ membros: [eu, fora.amigo], status: "aceita" });
  await db.doc("suspensos/" + fora.suspenso).set({ nome: "D" });
  await db.doc("usuarios/" + fora.amarelo).update({ sinal: "amarelo" });
  await db.doc("usuarios/" + fora.ontem).update({ sinalEm: h(30) });
  await db.doc("usuarios/" + fora.sumiu).update({ ultimoAcesso: h(4) });
  assert.equal((await responde(eu, r)).sugestao, null);
  const boa = await pessoa("Boa"); await responde(boa, [1, 1, 1]);
  assert.equal((await pede(eu, "ver")).sugestao.id, boa);
  await pede(boa, "sair");
  assert.equal((await pede(eu, "ver")).sugestao, null, "saiu da lista");
});

test("só funciona com o evento ligado, sinal verde, respostas válidas e conta ativa", async () => {
  await zerar();
  const a = await pessoa("A"), semSinal = await pessoa("B", { sinal: null }), susp = await pessoa("C");
  await db.doc("suspensos/" + susp).set({ nome: "C" });
  assert.equal((await responde(semSinal, [0, 0, 0])).erro, "sinal");
  assert.equal((await responde(susp, [0, 0, 0])).status, 403);
  for (const ruim of [null, [0, 0], [0, 0, 9], ["0", 0, 0], [0, 0, 0, 0]]) assert.equal((await responde(a, ruim)).status, 400);
  await zerar(false);
  assert.equal((await responde(a, [0, 0, 0])).erro, "desligado");
});

test("respostas de outra noite não valem e são apagadas", async () => {
  await zerar();
  const a = await pessoa("A"), b = await pessoa("B");
  await db.doc("solteiros/" + b).set({ noite: "2020-01-01", respostas: [0, 0, 0], vistos: [], atual: null });
  assert.equal((await pede(b, "ver")).respostas, null);
  assert.equal((await responde(a, [0, 0, 0])).sugestao, null);
  assert.equal((await db.doc("solteiros/" + b).get()).exists, false);
  assert.equal((await db.doc("solteiros/" + a).get()).data().noite, noiteDe(Date.now()));
});

test("ninguém lê nem escreve as respostas direto no banco; sem login a função recusa", async () => {
  const r = await fetch("http://" + process.env.FIREBASE_AUTH_EMULATOR_HOST + "/identitytoolkit.googleapis.com/v1/accounts:signUp?key=demo", {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email: "sol" + Date.now() + "@teste.dev", password: "segredo123", returnSecureToken: true }) });
  const c = await r.json(), url = "http://" + process.env.FIRESTORE_EMULATOR_HOST + "/v1/projects/demo-trela/databases/(default)/documents/solteiros";
  await db.doc("equipe/" + c.localId).set({ nome: "Equipe" });
  const h = { Authorization: "Bearer " + c.idToken, "Content-Type": "application/json" };
  assert.equal((await fetch(url, { headers: h })).status, 403);
  assert.equal((await fetch(url + "/" + c.localId, { method: "PATCH", headers: h, body: JSON.stringify({ fields: {} }) })).status, 403);
  let status = 0; await require("../api/solteiros.js")({ method: "POST", headers: {}, body: { acao: "ver" } }, { status(s) { status = s; return this; }, json() { return this; } });
  assert.equal(status, 401);
});
