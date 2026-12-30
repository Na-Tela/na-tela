// Resumo da noite pro dono do bar: só números, sem nome nem texto de ninguém.
//   POST (equipe)  → conta a noite de agora, guarda em /resumos/{noite} e devolve com as noites anteriores.
//   GET ?fechar=1  → o Vercel chama às 5h (vercel.json) pra guardar a noite antes de virar às 6h.
//
// Por que guardar: "quantas pessoas" vem do último acesso, que muda quando a pessoa abre o app de novo
// na noite seguinte. Sem guardar antes das 6h, esse número se perde.
// Custo: usa contagem do banco (1 leitura a cada 1.000 itens) e só refaz a conta depois de 5 minutos.
const { autenticar, embrulhar, appDe, noEmulador } = require("./_firebase.js");

const VALE_MS = 5 * 60 * 1000;
const ANTERIORES = 7;
// Ambientes que o agendamento das 5h fecha. Quando o resumo for pro Oficial, põe "oficial" aqui.
const FECHAR = ["teste"];

// Noite em hora de Brasília, vira às 6h (igual ao app)
function inicioDaNoiteMs(agora) {
  const b = new Date(agora - 3 * 3600 * 1000);
  if (b.getUTCHours() < 6) b.setUTCDate(b.getUTCDate() - 1);
  return Date.parse(b.toISOString().slice(0, 10) + "T06:00:00-03:00");
}
const noiteDe = agora => new Date(inicioDaNoiteMs(agora) - 3 * 3600 * 1000).toISOString().slice(0, 10);
const ms = t => (t && t.toMillis ? t.toMillis() : 0);
const ACOES = ["concurso", "desafio", "enquete", "bingo", "roleta", "karaoke"];

async function contarNoite(adm, db, agora) {
  const desde = adm.firestore.Timestamp.fromMillis(inicioDaNoiteMs(agora)), noite = noiteDe(agora);
  const n = async q => (await q.count().get()).data().count;
  const daNoite = (c, campo) => db.collection(c).where(campo || "criado", ">=", desde);
  const [pessoas, novas, posts, fotos, curtidas, matches, bilhetes, cartelas, drinks, karaoke, cfg, geral] = await Promise.all([
    n(daNoite("usuarios", "ultimoAcesso")), n(daNoite("usuarios")), n(daNoite("telao")), n(daNoite("moderacoes")),
    n(daNoite("curtidas")), n(daNoite("matches")), n(daNoite("bilhetes")), n(db.collection("bingos").where("noite", "==", noite)),
    daNoite("drinks").select("status", "preco").get(), daNoite("karaoke").select("status").get(),
    db.doc("config/acoes").get(), db.doc("config/geral").get()
  ]);
  const entregues = drinks.docs.map(d => d.data()).filter(d => d.status === "entregue");
  const A = cfg.exists ? cfg.data() : {}, enq = A.enquete || {};
  const votos = enq.id && ms(enq.desde) >= desde.toMillis() ? await n(db.collection("enquetes/" + enq.id + "/votos")) : 0;
  // Ação usada = ligada nesta noite. Sortear uma polêmica também mexe no horário da enquete, então ela só conta ligada ou com voto.
  const acoes = ACOES.filter(k => A[k] && ms(A[k].desde) >= desde.toMillis() && (k !== "enquete" || A[k].ativo || votos));
  return {
    noite, nome: String((geral.exists && geral.data().noite) || "").slice(0, 28),
    pessoas, novas, posts, fotos, curtidas, matches, bilhetes, cartelas, votos,
    drinksOferecidos: drinks.size, drinks: entregues.length, drinksValor: entregues.reduce((t, d) => t + (d.preco || 0), 0),
    musicas: karaoke.docs.filter(d => d.data().status !== "fila").length, acoes
  };
}

// Devolve o resumo da noite; se a última conta tem menos de 5 minutos, reaproveita
async function resumir(adm, db, agora) {
  agora = agora || Date.now();
  const ref = db.doc("resumos/" + noiteDe(agora)), s = await ref.get();
  if (s.exists && agora - (s.data().em || 0) < VALE_MS) return s.data();
  const r = { ...(await contarNoite(adm, db, agora)), em: agora };
  await ref.set(r);
  return r;
}

module.exports = async (req, res) => {
  if (req.method === "GET") {
    if (!(req.query && req.query.fechar)) return res.status(200).json({ servidor: "ok" });
    // Endereço aberto (como o da agenda): não devolve número nenhum e o limite de 5 minutos segura o gasto
    const feitos = [];
    for (const amb of noEmulador() ? ["oficial"] : FECHAR) {
      try { const adm = embrulhar(appDe(amb), amb); await resumir(adm, adm.firestore()); feitos.push(amb); }
      catch (e) { console.error("[resumo] " + amb, e && e.message); }
    }
    return res.status(200).json({ ok: true, feitos });
  }
  if (req.method !== "POST") return res.status(405).json({ erro: "use POST" });
  let adm, uid;
  try { const r = await autenticar(req); adm = r.adm; uid = r.dec.uid; }
  catch (e) { return res.status(e.status || 500).json({ erro: e.status ? e.message : "falhou" }); }
  try {
    const db = adm.firestore();
    if (!(await db.doc("equipe/" + uid).get()).exists) return res.status(403).json({ erro: "só a equipe" });
    const hoje = await resumir(adm, db);
    const ant = await db.collection("resumos").orderBy("noite", "desc").limit(ANTERIORES + 1).get();
    return res.status(200).json({ hoje, anteriores: ant.docs.map(d => d.data()).filter(r => r.noite !== hoje.noite).slice(0, ANTERIORES) });
  } catch (e) {
    console.error("[resumo]", e);
    return res.status(500).json({ erro: "falhou" });
  }
};
module.exports.resumir = resumir;
module.exports.inicioDaNoiteMs = inicioDaNoiteMs;
module.exports.noiteDe = noiteDe;
