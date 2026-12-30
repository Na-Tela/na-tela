// Suspensão com prazo (firestore.rules e servidor) e resumo da noite (api/resumo.js), no emulador.
process.env.FIRESTORE_EMULATOR_HOST = process.env.FIRESTORE_EMULATOR_HOST || "127.0.0.1:8080";
process.env.FIREBASE_AUTH_EMULATOR_HOST = process.env.FIREBASE_AUTH_EMULATOR_HOST || "127.0.0.1:9099";
const test = require("node:test");
const assert = require("node:assert");
const admin = require("firebase-admin");
const fb = require("../api/_firebase.js");
const resumo = require("../api/resumo.js");
const adm = fb.oficial(), db = adm.firestore();
const TS = admin.firestore.Timestamp, agoraS = admin.firestore.FieldValue.serverTimestamp;
const RAIZ = "projects/demo-trela/databases/(default)/documents";

async function conta(p) {
  const r = await fetch("http://" + process.env.FIREBASE_AUTH_EMULATOR_HOST + "/identitytoolkit.googleapis.com/v1/accounts:signUp?key=demo", {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email: p + Date.now() + Math.random().toString(36).slice(2) + "@teste.dev", password: "segredo123", returnSecureToken: true })
  });
  const j = await r.json(); return { uid: j.localId, token: j.idToken };
}
async function recado(c) {
  const s = v => ({ stringValue: v }), z = { integerValue: "0" };
  const r = await fetch("http://" + process.env.FIRESTORE_EMULATOR_HOST + "/v1/" + RAIZ + ":commit", {
    method: "POST", headers: { "Content-Type": "application/json", Authorization: "Bearer " + c.token },
    body: JSON.stringify({ writes: [{ update: { name: RAIZ + "/telao/s" + Date.now() + Math.random().toString(36).slice(2),
      fields: { tipo: s("recado"), autor: s(c.uid), nome: s("Ana"), texto: s("Boa noite"), cor: s("neon"), reacoes: { mapValue: { fields: { fogo: z, riso: z, amor: z } } } } },
      updateTransforms: [{ fieldPath: "criado", setToServerValue: "REQUEST_TIME" }] }] })
  });
  return r.status;
}
async function chamar(req) {
  let status = 0, json = null;
  await resumo(Object.assign({ headers: {}, query: {} }, req), { status(c) { status = c; return this; }, json(o) { json = o; return this; } });
  return { status, json };
}

test("suspensão com prazo barra até a hora marcada e depois libera; sem prazo barra sempre", async () => {
  const c = await conta("susp"), ref = db.doc("suspensos/" + c.uid);
  assert.equal(await recado(c), 200);
  await ref.set({ nome: "Ana", criado: agoraS(), ate: TS.fromMillis(Date.now() + 60000) });
  assert.equal(await recado(c), 403);
  assert.equal(fb.suspensa(await ref.get()), true);
  await ref.set({ nome: "Ana", criado: agoraS(), ate: TS.fromMillis(Date.now() - 1000) });
  assert.equal(await recado(c), 200);
  assert.equal(fb.suspensa(await ref.get()), false);
  await ref.set({ nome: "Ana", criado: agoraS() });
  assert.equal(await recado(c), 403);
  assert.equal(fb.suspensa(await ref.get()), true);
});

test("noite do resumo vira às 6h de Brasília", () => {
  assert.equal(resumo.noiteDe(Date.parse("2026-12-31T05:30:00-03:00")), "2026-12-30");
  assert.equal(resumo.noiteDe(Date.parse("2026-12-31T06:00:00-03:00")), "2026-12-31");
});

test("resumo: só a equipe vê, conta a noite, guarda e reaproveita por 5 minutos", async () => {
  const eq = await conta("eq"), cli = await conta("cli"), noite = resumo.noiteDe(Date.now());
  await db.doc("equipe/" + eq.uid).set({ nome: "Equipe" });
  assert.equal((await chamar({ method: "POST", headers: { authorization: "Bearer " + cli.token } })).status, 403);
  await db.doc("resumos/" + noite).delete();
  const antes = await resumo.resumir(adm, db);
  await db.doc("usuarios/" + cli.uid).set({ nome: "Bia", criado: agoraS(), ultimoAcesso: agoraS() });
  await db.collection("telao").add({ tipo: "recado", criado: agoraS() });
  await db.collection("telao").add({ tipo: "recado", criado: TS.fromMillis(resumo.inicioDaNoiteMs(Date.now()) - 1000) });   // noite passada: não conta
  await db.collection("drinks").add({ status: "entregue", preco: 2500, criado: agoraS() });
  await db.collection("drinks").add({ status: "recusado", preco: 9900, criado: agoraS() });
  assert.equal((await resumo.resumir(adm, db)).posts, antes.posts);   // ainda dentro dos 5 minutos
  await db.doc("resumos/" + noite).delete();
  await db.doc("resumos/2020-01-01").set({ noite: "2020-01-01", pessoas: 3 });
  const r = await chamar({ method: "POST", headers: { authorization: "Bearer " + eq.token } });
  assert.equal(r.status, 200);
  const h = r.json.hoje;
  assert.equal(h.pessoas, antes.pessoas + 1); assert.equal(h.posts, antes.posts + 1);
  assert.equal(h.drinks, antes.drinks + 1); assert.equal(h.drinksValor, antes.drinksValor + 2500); assert.equal(h.drinksOferecidos, antes.drinksOferecidos + 2);
  assert.ok(r.json.anteriores.some(x => x.noite === "2020-01-01")); assert.ok(!r.json.anteriores.some(x => x.noite === noite));
  assert.equal((await db.doc("resumos/" + noite).get()).data().posts, h.posts);
});

test("fechamento agendado guarda a noite sem devolver números", async () => {
  const noite = resumo.noiteDe(Date.now()); await db.doc("resumos/" + noite).delete();
  const r = await chamar({ method: "GET", query: { fechar: "1" } });
  assert.deepEqual(r.json, { ok: true, feitos: ["oficial"] });
  assert.ok((await db.doc("resumos/" + noite).get()).exists);
});
