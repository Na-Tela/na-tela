// Noite dos solteiros: a pessoa responde 3 perguntas e o servidor sugere alguém do bar, com um assunto.
//   POST { acao: "ver" }                         → como está (sem mudar nada, só acha alguém se ainda não tinha)
//   POST { acao: "responder", respostas: [a,b,c] } → guarda as respostas e sugere
//   POST { acao: "outra" }                       → mostra outra pessoa
//   POST { acao: "sair" }                        → apaga as respostas; para de ser sugerida
//
// Privacidade: as respostas ficam em /solteiros/{uid}, que o firestore.rules não deixa ninguém ler pelo app.
// A outra pessoa só fica sabendo o que as duas responderam IGUAL. Só é sugerido quem também respondeu
// nesta noite e está de sinal verde. As respostas de noites passadas são apagadas.
const { autenticar, suspensa } = require("./_firebase.js");
const { inicioDaNoiteMs, noiteDe } = require("./resumo.js");

// A ordem das opções é a mesma de SOLTEIROS_PERGUNTAS, em teste/comum.js (o teste confere)
const ASSUNTOS = [
  [
    "Vocês querem conversa boa. Pergunta qual foi a melhor história que aconteceu com a pessoa num bar.",
    "Vocês querem dançar e cantar. Pergunta qual música tira a pessoa da cadeira na hora.",
    "Vocês vieram pela risada. Conta teu maior mico e pede o da pessoa em troca."
  ],
  [
    "Vocês começam pela cerveja. Pergunta qual ela pede primeiro e brinda junto.",
    "Vocês são do drink. Pede pra pessoa escolher o teu próximo.",
    "Vocês vão de sem álcool. Propõe um brinde mesmo assim."
  ],
  [
    "Vocês puxam papo de música. Pergunta qual show a pessoa veria de novo amanhã.",
    "Vocês puxam papo de viagem. Pergunta pra onde a pessoa iria se saísse agora do bar.",
    "Vocês puxam papo de série e filme. Pede uma indicação e promete dar nota.",
    "Vocês puxam papo de futebol. Pergunta o time, mas com respeito."
  ]
];
const ORDEM_ASSUNTO = [2, 0, 1];   // o papo em comum rende mais conversa que a bebida
const ASSUNTO_OPOSTOS = "Vocês responderam tudo diferente. Chega e pergunta o que a pessoa respondeu: já começa com discussão boa.";
const SUMIU_MS = 3 * 3600 * 1000;   // sem abrir o app há 3 horas: deve ter ido embora
const ms = t => (t && t.toMillis ? t.toMillis() : 0);

const valida = r => Array.isArray(r) && r.length === ASSUNTOS.length && r.every((x, i) => Number.isInteger(x) && x >= 0 && x < ASSUNTOS[i].length);
const emComum = (a, b) => ASSUNTOS.map((_, i) => i).filter(i => a[i] === b[i]);
function assuntoDe(a, b) {
  const i = ORDEM_ASSUNTO.find(x => a[x] === b[x]);
  return i === undefined ? ASSUNTO_OPOSTOS : ASSUNTOS[i][a[i]];
}
// Mesma conta do app (sinalDe): cor desta noite, ou o "aberto" antigo
function sinalVerde(p, noite) { return p.sinal ? p.sinal === "verde" && ms(p.sinalEm) >= noite : ms(p.aberto) >= noite; }

async function sugerir(db, uid, eu, noite, agora) {
  const desde = inicioDaNoiteMs(agora);
  const [q, b1, b2, am] = await Promise.all([
    db.collection("solteiros").where("noite", "==", noite).limit(300).get(),
    db.collection("bloqueios").where("de", "==", uid).get(), db.collection("bloqueios").where("alvo", "==", uid).get(),
    db.collection("amizades").where("membros", "array-contains", uid).get()
  ]);
  const bloqueio = new Set(b1.docs.map(d => d.data().alvo).concat(b2.docs.map(d => d.data().de)));
  const amigos = new Set(am.docs.filter(d => d.data().status === "aceita").map(d => d.data().membros.find(m => m !== uid)));
  const serve = new Map();   // só quem está na lista desta noite
  q.docs.forEach(d => { if (d.id !== uid && !bloqueio.has(d.id) && valida(d.data().respostas)) serve.set(d.id, d.data()); });

  // Quem já está na tela continua, enquanto seguir valendo (mesmo que já tenha virado match)
  const vistos = eu.vistos || [];
  const fila = [...serve.keys()].filter(id => id !== eu.atual && !amigos.has(id) && !vistos.includes(id)).map(id => ({
    id, n: emComum(eu.respostas, serve.get(id).respostas).length * 2 + (serve.get(id).atual === uid ? 3 : 0), sorte: Math.random()
  })).sort((a, b) => b.n - a.n || a.sorte - b.sorte).map(x => x.id);
  if (eu.atual && serve.has(eu.atual)) fila.unshift(eu.atual);

  for (let i = 0; i < fila.length; i += 10) {
    const ids = fila.slice(i, i + 10);
    const docs = await db.getAll(...ids.map(id => db.doc("usuarios/" + id)), ...ids.map(id => db.doc("suspensos/" + id)));
    const achou = ids.findIndex((id, j) => {
      const p = docs[j].exists && docs[j].data();
      return p && sinalVerde(p, desde) && agora - ms(p.ultimoAcesso) < SUMIU_MS && !suspensa(docs[j + ids.length], agora);
    });
    if (achou >= 0) {
      const id = ids[achou], r = serve.get(id).respostas;
      return { id, nome: String(docs[achou].data().nome || "Alguém").slice(0, 40), comum: emComum(eu.respostas, r), assunto: assuntoDe(eu.respostas, r) };
    }
  }
  return null;
}

async function atender(adm, uid, pedido, agora) {
  agora = agora || Date.now();
  const db = adm.firestore(), noite = noiteDe(agora), desde = inicioDaNoiteMs(agora), ref = db.doc("solteiros/" + uid);
  const acao = pedido && pedido.acao;
  if (!["ver", "responder", "outra", "sair"].includes(acao)) return [400, { erro: "pedido inválido" }];
  if (acao === "sair") { await ref.delete(); return [200, { respostas: null, sugestao: null }]; }
  if (acao === "responder" && !valida(pedido.respostas)) return [400, { erro: "respostas inválidas" }];

  const [cfg, perfil, susp, meu] = await db.getAll(db.doc("config/acoes"), db.doc("usuarios/" + uid), db.doc("suspensos/" + uid), ref);
  const ev = (cfg.exists && cfg.data().solteiros) || {};
  if (!ev.ativo || ms(ev.desde) < desde) return [409, { erro: "desligado" }];
  if (!perfil.exists || suspensa(susp, agora)) return [403, { erro: "conta sem acesso" }];
  let eu = meu.exists && meu.data().noite === noite ? meu.data() : null;
  if (acao !== "responder" && !eu) return [200, { respostas: null, sugestao: null }];
  if (!sinalVerde(perfil.data(), desde)) return [409, { erro: "sinal" }];

  if (acao === "responder") {
    eu = { noite, respostas: pedido.respostas, vistos: (eu && eu.vistos) || [], atual: null };
    // aproveita pra apagar o que sobrou de outras noites
    const velhas = await db.collection("solteiros").where("noite", "<", noite).limit(100).get();
    if (!velhas.empty) { const l = db.batch(); velhas.docs.forEach(d => { if (d.id !== uid) l.delete(d.ref); }); await l.commit(); }
  }
  // viu todo mundo e pediu de novo: começa do zero
  if (acao === "outra" && !eu.atual) eu = { ...eu, vistos: [] };
  else if (acao === "outra") eu = { ...eu, vistos: eu.vistos.concat(eu.atual).slice(-300), atual: null };
  const sugestao = await sugerir(db, uid, eu, noite, agora);
  const atual = sugestao ? sugestao.id : null;
  if (acao !== "ver" || atual !== eu.atual) await ref.set({ ...eu, atual });
  return [200, { respostas: eu.respostas, sugestao, vistos: eu.vistos.length }];
}

module.exports = async (req, res) => {
  if (req.method === "GET") return res.status(200).json({ servidor: "ok" });
  if (req.method !== "POST") return res.status(405).json({ erro: "use POST" });
  try {
    const { adm, dec } = await autenticar(req);
    const [status, corpo] = await atender(adm, dec.uid, req.body || {});
    return res.status(status).json(corpo);
  } catch (e) {
    if (!e.status) console.error("[solteiros]", e && e.message);
    return res.status(e.status || 500).json({ erro: e.status ? e.message : "não deu agora" });
  }
};
Object.assign(module.exports, { atender, ASSUNTOS, ASSUNTO_OPOSTOS });
