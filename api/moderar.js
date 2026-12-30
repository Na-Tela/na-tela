// Moderação automática das fotos que vão pro telão.
// O app salva a foto em /fotos e chama POST /api/moderar com o id dela. Aqui o servidor:
//   1. confere quem mandou (conta, suspensão, limite de 30 s, bloqueio de fotos da noite);
//   2. manda a foto pro Google Cloud Vision (SafeSearch), que devolve um grau de certeza
//      de nudez, violência e "ousada" em 5 níveis;
//   3. decide: vai pro telão, cai na fila do balcão ou é barrada.
// Foto barrada bloqueia o envio de fotos da pessoa até a virada da noite (6h).
// O bloqueio é o próprio cartão da foto barrada na fila: quando a equipe libera ou apaga, desbloqueia.
//
// Precisa da FIREBASE_SERVICE_ACCOUNT no Vercel (a mesma do /api/avisar) e da Cloud Vision API
// ativada no projeto trela-telao do Google Cloud. Opcional: VISION_API_KEY, se preferir usar uma chave.
// No /teste o banco é o do projeto de teste, mas o Vision usa a chave do Oficial (só classifica a imagem).
const { autenticar, suspensa } = require("./_firebase.js");

// Liga/desliga o Cloud Vision. Desligado: foto vai direto pro telão (a legenda continua no filtro).
const FILTRO_FOTO_LIGADO = process.env.FILTRO_FOTO === "ligado";

// ---------- Regra de decisão (ajustar aqui depois de medir) ----------
// Níveis do SafeSearch: 1 muito improvável, 2 improvável, 3 possível, 4 provável, 5 muito provável
const NIVEIS = { UNKNOWN: 0, VERY_UNLIKELY: 1, UNLIKELY: 2, POSSIBLE: 3, LIKELY: 4, VERY_LIKELY: 5 };
const REGRA = {
  barrar: { adult: 5 },                      // nudez "muito provável": não aparece e bloqueia as fotos da pessoa na noite
  fila: { adult: 4, violence: 4, racy: 5 }   // vai pro balcão decidir
};
const MOTIVO = { adult: "pode ter nudez", violence: "pode ter violência", racy: "foto bem ousada" };

function decidir(n) {
  for (const k of Object.keys(REGRA.barrar)) if ((n[k] || 0) >= REGRA.barrar[k]) return { decisao: "barrada", motivo: "Barrada pelo filtro: " + MOTIVO[k] };
  for (const k of Object.keys(REGRA.fila)) if ((n[k] || 0) >= REGRA.fila[k]) return { decisao: "fila", motivo: "Filtro: " + MOTIVO[k] };
  return { decisao: "telao", motivo: "" };
}

// ---------- Google Cloud Vision ----------
async function classificarVision(adm, base64) {
  const url = "https://vision.googleapis.com/v1/images:annotate";
  const headers = { "Content-Type": "application/json" };
  let alvo = url;
  if (process.env.VISION_API_KEY) alvo += "?key=" + encodeURIComponent(process.env.VISION_API_KEY);
  else headers.Authorization = "Bearer " + (await (adm.credencialVision ? adm.credencialVision() : adm.app().options.credential).getAccessToken()).access_token;
  const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), 6000);
  try {
    const r = await fetch(alvo, {
      method: "POST", headers, signal: ctl.signal,
      body: JSON.stringify({ requests: [{ image: { content: base64 }, features: [{ type: "SAFE_SEARCH_DETECTION" }] }] })
    });
    const j = await r.json().catch(() => ({}));
    const resp = (j.responses || [])[0] || {};
    if (!r.ok || resp.error || !resp.safeSearchAnnotation) {
      const e = new Error("vision " + r.status + " " + ((j.error && j.error.message) || (resp.error && resp.error.message) || ""));
      e.vision = true; throw e;
    }
    const s = resp.safeSearchAnnotation;
    return { adult: NIVEIS[s.adult] || 0, violence: NIVEIS[s.violence] || 0, racy: NIVEIS[s.racy] || 0 };
  } finally { clearTimeout(t); }
}

// ---------- Noite (hora de Brasília, vira às 6h, igual ao app) ----------
function inicioDaNoiteMs(agora) {
  const b = new Date((agora || Date.now()) - 3 * 3600 * 1000);
  if (b.getUTCHours() < 6) b.setUTCDate(b.getUTCDate() - 1);
  return Date.parse(b.toISOString().slice(0, 10) + "T06:00:00-03:00");
}
const chaveNoite = agora => new Date(inicioDaNoiteMs(agora) - 3 * 3600 * 1000).toISOString().slice(0, 10);

// Mesma segunda barreira do firestore.rules, pra legenda (palavrão de desabafo passa; ofensa não)
const suspeito = t => /\b(fdp|vsf|tnc|buceta|arromb\w*|desgra\w*|vagabund\w*|viado|bicha|corno|cuzao|piroca|vadia|piranha|macaco|retardad\w*|otario|nazista)\b/i.test(t)
  || /(https?:\/\/|www[.]|[.]com\b)/i.test(t) || /[0-9]{8}/.test(t);
const CORES = ["neon", "lilas", "laranja", "amarelo", "verde", "turquesa", "azul", "vermelho"];
const ms = t => (t && t.toMillis ? t.toMillis() : 0);

// Já tem foto barrada nesta noite? (então as fotos estão bloqueadas até as 6h)
async function bloqueadoHoje(db, uid, agora) {
  const s = await db.collection("fila").where("autor", "==", uid).where("barrada", "==", true).get();
  const desde = inicioDaNoiteMs(agora);
  return s.docs.some(d => ms(d.data().criado) >= desde);
}

// O coração: decide o destino de uma foto. classificar(base64) -> { adult, violence, racy }
async function moderar(adm, db, uid, pedido, classificar, agora) {
  agora = agora || Date.now();
  const FV = adm.firestore.FieldValue;
  const fotoId = String(pedido.fotoId || "");
  const texto = String(pedido.texto || "").trim();
  const cor = CORES.includes(pedido.cor) ? pedido.cor : "neon";
  const acao = ["desafio", "concurso"].includes(pedido.acao) ? pedido.acao : "";
  if (!fotoId || fotoId.includes("/") || texto.length > 80) return { status: 400, corpo: { erro: "pedido inválido" } };

  const [susp, perfil, foto] = await Promise.all([db.doc("suspensos/" + uid).get(), db.doc("usuarios/" + uid).get(), db.doc("fotos/" + fotoId).get()]);
  if (suspensa(susp, agora)) return { status: 403, corpo: { erro: "conta suspensa" } };
  const nome = perfil.exists ? String(perfil.data().nome || "").slice(0, 20) : "";
  if (!nome) return { status: 403, corpo: { erro: "perfil não encontrado" } };
  const dados = foto.exists ? foto.data() : null;
  if (!dados || typeof dados.data !== "string" || !dados.data.startsWith("data:image/jpeg;base64,")) return { status: 404, corpo: { erro: "foto não encontrada" } };
  if (agora - ms(dados.criado) > 10 * 60 * 1000) return { status: 400, corpo: { erro: "foto antiga" } };

  if (await bloqueadoHoje(db, uid, agora)) return { status: 200, corpo: { resultado: "bloqueado" } };

  const noite = chaveNoite(agora), vaga = acao === "concurso" ? noite + "_" + uid : "";
  if (vaga && (await db.doc("concorrentes/" + vaga).get()).exists) return { status: 409, corpo: { erro: "já tem foto concorrendo nesta noite" } };

  // Limite de uma foto a cada 25 s por pessoa (o app pede 30)
  const lim = db.doc("limites/" + uid);
  const livre = await db.runTransaction(async tx => {
    const l = await tx.get(lim);
    if (l.exists && agora - (l.data().foto || 0) < 25000) return false;
    tx.set(lim, { foto: agora }, { merge: true });
    return true;
  });
  if (!livre) return { status: 429, corpo: { erro: "espera uns segundos" } };

  // Classifica (se o filtro falhar, a foto vai pro balcão: nunca direto pra TV sem checagem)
  let niveis = null, d;
  const t0 = Date.now();
  // Filtro de foto DESLIGADO (19/12, pedido do lennon): o Cloud Vision pede cobrança ativa no Google
  // e, sem ela, toda foto caía na fila do balcão. Foto vai direto pro telão; a legenda continua no filtro.
  if (!FILTRO_FOTO_LIGADO) d = { decisao: "telao", motivo: "" };
  else try { niveis = await classificar(dados.data.slice("data:image/jpeg;base64,".length)); d = decidir(niveis); }
  catch (e) { console.error("[moderar] filtro falhou", e && e.message); d = { decisao: "fila", motivo: "Filtro automático fora do ar" }; }
  let legenda = "";
  if (d.decisao === "telao" && texto && suspeito(texto)) { d = { decisao: "fila", motivo: "Legenda suspeita" }; legenda = "sim"; }

  const base = { tipo: "foto", autor: uid, nome, texto, cor, criado: FV.serverTimestamp(), fotoId };
  if (acao) base.acao = acao;
  const lote = db.batch();
  const telaoRef = db.collection("telao").doc();
  let id;
  if (d.decisao === "telao") {
    lote.set(telaoRef, { ...base, ...(vaga ? { vaga } : {}), reacoes: { fogo: 0, riso: 0, amor: 0 } });
    if (vaga) lote.create(db.doc("concorrentes/" + vaga), { post: telaoRef.id, noite, de: uid, criado: FV.serverTimestamp() });
    id = telaoRef.id;
  } else {
    const filaRef = db.collection("fila").doc();
    const item = { ...base, motivo: d.motivo, filtro: true };
    if (d.decisao === "barrada") item.barrada = true;
    // Concurso na fila: a vaga já fica guardada apontando pro post que a equipe vai criar ao aprovar
    else if (vaga) { item.vaga = vaga; item.telaoId = telaoRef.id; lote.create(db.doc("concorrentes/" + vaga), { post: telaoRef.id, noite, de: uid, criado: FV.serverTimestamp() }); }
    lote.set(filaRef, item);
    id = filaRef.id;
  }
  // Registro pra medir e ajustar a regra depois (só o servidor lê)
  lote.set(db.doc("moderacoes/" + fotoId), { autor: uid, niveis, decisao: d.decisao, motivo: d.motivo, legenda, ms: Date.now() - t0, criado: FV.serverTimestamp() });
  try { await lote.commit(); }
  catch (e) { if (vaga) return { status: 409, corpo: { erro: "já tem foto concorrendo nesta noite" } }; throw e; }
  return { status: 200, corpo: { resultado: d.decisao, id } };
}

// Equipe: roda o filtro nas últimas fotos que já passaram pelo telão e diz quantas ele teria segurado.
// Como essas fotos foram aceitas pela casa, o que o filtro segura aqui é (quase sempre) falso positivo.
async function medir(adm, db, uid, pedido, classificar) {
  if (!(await db.doc("equipe/" + uid).get()).exists) return { status: 403, corpo: { erro: "só a equipe" } };
  const quantas = Math.min(300, Math.max(1, parseInt(pedido.quantas, 10) || 100));
  const posts = await db.collection("telao").orderBy("criado", "desc").limit(1500).get();
  const vistos = new Set(), alvo = [];
  for (const p of posts.docs) { const f = p.data().fotoId; if (f && !vistos.has(f) && !f.startsWith("demo")) { vistos.add(f); alvo.push({ post: p.id, fotoId: f }); } if (alvo.length >= quantas) break; }
  const cont = { total: 0, telao: 0, fila: 0, barrada: 0, erros: 0 }, seguradas = [];
  for (let i = 0; i < alvo.length; i += 8) {
    await Promise.all(alvo.slice(i, i + 8).map(async a => {
      const s = await db.doc("fotos/" + a.fotoId).get();
      const data = s.exists && s.data().data;
      if (typeof data !== "string" || !data.startsWith("data:image/jpeg;base64,")) return;
      cont.total++;
      try {
        const n = await classificar(data.slice(23)), d = decidir(n);
        cont[d.decisao]++;
        if (d.decisao !== "telao") seguradas.push({ ...a, decisao: d.decisao, motivo: d.motivo, niveis: n });
      } catch (e) { cont.erros++; }
    }));
  }
  const pct = x => cont.total ? Math.round((x / cont.total) * 1000) / 10 : 0;
  return { status: 200, corpo: { ...cont, pctFila: pct(cont.fila), pctBarrada: pct(cont.barrada), seguradas } };
}

module.exports = async (req, res) => {
  if (req.method === "GET") return res.status(200).json({ servidor: "ok", chavePrivadaNoVercel: !!process.env.FIREBASE_SERVICE_ACCOUNT, chaveVision: !!process.env.VISION_API_KEY });
  if (req.method !== "POST") return res.status(405).json({ erro: "use POST" });
  let adm, uid;
  try {
    const r = await autenticar(req);
    if (r.dec.firebase && r.dec.firebase.sign_in_provider === "anonymous") return res.status(403).json({ erro: "conta da TV não posta" });
    adm = r.adm; uid = r.dec.uid;
  } catch (e) { return res.status(e.status || 500).json({ erro: e.status ? e.message : "falhou" }); }
  let pedido = req.body || {};
  if (typeof pedido === "string") { try { pedido = JSON.parse(pedido); } catch (e) { pedido = {}; } }
  try {
    const db = adm.firestore(), classificar = b64 => classificarVision(adm, b64);
    const r = pedido.modo === "medir" ? await medir(adm, db, uid, pedido, classificar) : await moderar(adm, db, uid, pedido, classificar);
    return res.status(r.status).json(r.corpo);
  } catch (e) {
    console.error("[moderar]", e);
    return res.status(500).json({ erro: "falhou" });
  }
};
module.exports.moderar = moderar;
module.exports.medir = medir;
module.exports.decidir = decidir;
module.exports.REGRA = REGRA;
