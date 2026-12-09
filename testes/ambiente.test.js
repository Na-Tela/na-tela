// Testes da separação Oficial × Teste (api/_firebase.js) e das funções chamadas de ponta a ponta no emulador.
// Rodar:  npm run testar
process.env.FIRESTORE_EMULATOR_HOST = process.env.FIRESTORE_EMULATOR_HOST || "127.0.0.1:8080";
process.env.FIREBASE_AUTH_EMULATOR_HOST = process.env.FIREBASE_AUTH_EMULATOR_HOST || "127.0.0.1:9099";
const test = require("node:test");
const assert = require("node:assert");
const fb = require("../api/_firebase.js");
const avisar = require("../api/avisar.js");
const dicas = require("../api/dicas.js");

const jwt = aud => "x." + Buffer.from(JSON.stringify({ aud })).toString("base64url") + ".y";

// Chama a função como o Vercel chamaria
async function chamar(fn, token, corpo) {
  let status = 0, json = null;
  const res = { status(c) { status = c; return this; }, json(o) { json = o; return this; } };
  await fn({ method: "POST", headers: { authorization: "Bearer " + token }, body: corpo }, res);
  return { status, json };
}
// Conta nova no emulador de Auth (nunca no banco real)
async function conta(email) {
  const r = await fetch("http://" + process.env.FIREBASE_AUTH_EMULATOR_HOST + "/identitytoolkit.googleapis.com/v1/accounts:signUp?key=demo", {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email, password: "segredo123", returnSecureToken: true })
  });
  const j = await r.json();
  return { uid: j.localId, token: j.idToken };
}

test("push: /teste no banco Oficial nunca manda; Oficial pelo app manda; projeto de teste e emulador mandam", () => {
  assert.equal(fb.pushLiberado({ ambiente: "oficial" }, "/teste/"), false);
  assert.equal(fb.pushLiberado({ ambiente: "oficial" }, "/"), true);
  assert.equal(fb.pushLiberado({ ambiente: "teste" }, "/teste/"), true);
  assert.equal(fb.pushLiberado({ ambiente: "emulador" }, "/teste/"), true);
});

test("token do projeto de teste vai pra chave do teste; qualquer outro vai pro Oficial", () => {
  const salvo = { emu: process.env.FIRESTORE_EMULATOR_HOST, t: process.env.FIREBASE_SERVICE_ACCOUNT_TESTE };
  delete process.env.FIRESTORE_EMULATOR_HOST;
  process.env.FIREBASE_SERVICE_ACCOUNT_TESTE = JSON.stringify({ project_id: "trela-teste" });
  try {
    assert.equal(fb.projetoDoToken(jwt("trela-teste")), "trela-teste");
    assert.equal(fb.ambienteDoToken(jwt("trela-teste")), "teste");
    assert.equal(fb.ambienteDoToken(jwt("trela-telao")), "oficial");
    assert.equal(fb.ambienteDoToken("lixo"), "oficial");
    delete process.env.FIREBASE_SERVICE_ACCOUNT_TESTE;
    assert.equal(fb.ambienteDoToken(jwt("trela-teste")), "oficial");   // sem chave do teste: o Oficial recusa o token
  } finally {
    process.env.FIRESTORE_EMULATOR_HOST = salvo.emu;
    if (salvo.t) process.env.FIREBASE_SERVICE_ACCOUNT_TESTE = salvo.t;
  }
});

test("sem chave do projeto pedido, a função responde 503 com o nome da variável que falta", async () => {
  const salvo = process.env.FIRESTORE_EMULATOR_HOST;
  delete process.env.FIRESTORE_EMULATOR_HOST;
  const t = process.env.FIREBASE_SERVICE_ACCOUNT;
  delete process.env.FIREBASE_SERVICE_ACCOUNT;
  try {
    const r = await chamar(avisar, jwt("trela-telao"), { tipo: "geral", texto: "oi", base: "/teste/" });
    assert.equal(r.status, 503); assert.match(r.json.erro, /FIREBASE_SERVICE_ACCOUNT/);
  } finally { process.env.FIRESTORE_EMULATOR_HOST = salvo; if (t) process.env.FIREBASE_SERVICE_ACCOUNT = t; }
});

test("token falso é recusado", async () => {
  const r = await chamar(avisar, "nada", { tipo: "geral", texto: "teste", base: "/teste/" });
  assert.equal(r.status, 401);
});

test("aviso geral de ponta a ponta no emulador: grava no sino de quem abriu o app e não sai push", async () => {
  const adm = fb.oficial(), db = adm.firestore();
  const eq = await conta("equipe" + Date.now() + "@teste.dev"), cli = await conta("cli" + Date.now() + "@teste.dev");
  await db.doc("equipe/" + eq.uid).set({ nome: "Equipe" });
  await db.doc("usuarios/" + cli.uid).set({ nome: "Bia", ultimoAcesso: adm.firestore.FieldValue.serverTimestamp() });
  await db.doc("tokens/" + cli.uid + "/aparelhos/aparelho-falso").set({ em: 1 });
  const r = await chamar(avisar, eq.token, { tipo: "geral", texto: "Hoje tem karaokê", base: "/teste/" });
  assert.equal(r.status, 200); assert.equal(r.json.enviados, 0);
  const sino = await db.collection("avisos/" + cli.uid + "/itens").get();
  assert.ok(sino.docs.some(d => d.data().texto === "Hoje tem karaokê"));
  // cliente comum não manda aviso geral
  const r2 = await chamar(avisar, cli.token, { tipo: "geral", texto: "spam", base: "/teste/" });
  assert.equal(r2.status, 403);
});

test("dicas no emulador respondem sem mandar push", async () => {
  const c = await conta("dica" + Date.now() + "@teste.dev");
  const r = await chamar(dicas, c.token, { base: "/teste/" });
  assert.equal(r.status, 200); assert.equal(r.json.ok, true);
});
