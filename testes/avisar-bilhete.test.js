// Aviso de bilhete no celular (emulador): vai pra pessoa certa, uma vez só, e nunca diz quem mandou.
const test = require("node:test");
const assert = require("node:assert");
const { appDe, embrulhar } = require("../api/_firebase.js");
const { montarAvisos, enviar } = require("../api/avisar.js");

const real = embrulhar(appDe("oficial"), "oficial"), db = real.firestore();
const mandados = [];
const adm = { firestore: real.firestore, messaging: () => ({ sendEachForMulticast: async m => { mandados.push(m); return { successCount: m.tokens.length, responses: m.tokens.map(() => ({ success: true })) }; } }) };
let n = 0; const novo = p => p + Date.now() + "_" + (++n);

async function cena(resposta) {
  const ana = novo("ana"), bia = novo("bia"), id = novo("b");
  await db.doc("bilhetes/" + id).set({ para: bia, texto: "Texto secreto", resposta: resposta || null, lido: !!resposta });
  await db.doc("remetentes/" + id).set({ de: ana, deNome: "Ana Souza", para: bia, paraNome: "Bia" });
  await db.doc("tokens/" + ana + "/aparelhos/tk-" + ana).set({ aparelho: "x" });
  await db.doc("tokens/" + bia + "/aparelhos/tk-" + bia).set({ aparelho: "x" });
  return { ana, bia, id };
}

test("bilhete: avisa quem recebe, uma vez, sem nome, texto nem id de quem mandou", async () => {
  const { ana, bia, id } = await cena(), pedido = { tipo: "bilhete", id };
  const [a] = await montarAvisos(db, ana, pedido);
  assert.equal(a.para, bia);
  mandados.length = 0;
  assert.equal(await enviar(adm, db, ana, a, "/teste/", pedido), 1);
  assert.equal(await enviar(adm, db, ana, a, "/teste/", pedido), 0, "não repete");
  assert.deepEqual(mandados[0].tokens, ["tk-" + bia]);
  const tudo = JSON.stringify(mandados[0]);
  for (const segredo of [ana, "Ana", "Texto secreto"]) assert.ok(!tudo.includes(segredo), "vazou " + segredo);
  assert.ok((await db.collection("avisos/" + bia + "/itens").get()).empty, "nada no sino com o id de quem mandou");
});

test("bilhete: outra pessoa não consegue disparar o aviso", async () => {
  const { bia, id } = await cena();
  assert.deepEqual(await montarAvisos(db, bia, { tipo: "bilhete", id }), []);
  assert.deepEqual(await montarAvisos(db, "intruso", { tipo: "bilhete", id }), []);
});

test("resposta: só quem respondeu dispara, e avisa quem mandou o bilhete", async () => {
  const semResposta = await cena();
  assert.deepEqual(await montarAvisos(db, semResposta.bia, { tipo: "bilheteResposta", id: semResposta.id }), []);
  const { ana, bia, id } = await cena("Oi!");
  assert.deepEqual(await montarAvisos(db, "intruso", { tipo: "bilheteResposta", id }), []);
  const [a] = await montarAvisos(db, bia, { tipo: "bilheteResposta", id });
  assert.equal(a.para, ana);
  assert.ok(!JSON.stringify([a.titulo, a.texto]).includes("Oi!"));
});

test("bloqueio: quem bloqueou não recebe aviso de bilhete", async () => {
  const { ana, bia, id } = await cena(), pedido = { tipo: "bilhete", id };
  await db.doc("bloqueios/" + bia + "_" + ana).set({ de: bia, alvo: ana });
  const [a] = await montarAvisos(db, ana, pedido);
  assert.equal(await enviar(adm, db, ana, a, "/teste/", pedido), 0);
});
