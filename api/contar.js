// Conta bilhetes secretos por noite, só números (sem texto e sem nome de ninguém).
// GET /api/contar?chave=...&desde=2026-12-19
//   chave: precisa bater com a env CONTAR_CHAVE no Vercel (sem ela, a função não responde).
//   desde: dia (hora de Brasília) a partir do qual contar. Padrão: 7 dias atrás.
// Sempre lê o banco Oficial. Só lê, não grava nada.
const { oficial } = require("./_firebase.js");

// Noite do bilhete: vira às 6h de Brasília (9h UTC), igual à cota nas regras
function noiteDe(ms) {
  const d = new Date(ms - 9 * 3600 * 1000);
  return d.toISOString().slice(0, 10);
}

module.exports = async (req, res) => {
  const chave = process.env.CONTAR_CHAVE;
  const q = req.query || {};
  if (!chave || String(q.chave || "") !== chave) return res.status(404).json({ erro: "não encontrado" });

  const desdeTxt = /^\d{4}-\d{2}-\d{2}$/.test(String(q.desde || "")) ? q.desde : null;
  const desdeMs = desdeTxt ? Date.parse(desdeTxt + "T09:00:00Z") : Date.now() - 7 * 86400 * 1000;

  try {
    const adm = oficial();
    const db = adm.firestore();
    const ts = adm.firestore.Timestamp.fromMillis(desdeMs);
    const [rem, bil] = await Promise.all([
      db.collection("remetentes").where("criado", ">=", ts).get(),
      db.collection("bilhetes").where("criado", ">=", ts).get()
    ]);

    const noites = {};
    const linha = n => (noites[n] = noites[n] || { enviados: 0, respondidos: 0, lidos: 0, _de: new Set(), _para: new Set() });

    bil.forEach(doc => {
      const b = doc.data(), ms = b.criado && b.criado.toMillis ? b.criado.toMillis() : null;
      if (ms == null) return;
      const l = linha(noiteDe(ms));
      l.enviados++;
      if (b.resposta != null) l.respondidos++;
      if (b.lido) l.lidos++;
      if (b.para) l._para.add(b.para);
    });
    // Quem mandou fica em /remetentes; bilhete apagado pela equipe ainda conta aqui
    let apagados = 0;
    const ids = new Set(bil.docs.map(d => d.id));
    rem.forEach(doc => {
      const r = doc.data(), ms = r.criado && r.criado.toMillis ? r.criado.toMillis() : null;
      if (ms == null) return;
      const l = linha(noiteDe(ms));
      if (r.de) l._de.add(r.de);
      if (!ids.has(doc.id)) { apagados++; l.enviados++; l.apagados = (l.apagados || 0) + 1; }
    });

    // Totais do período sem contar a mesma pessoa duas vezes
    const de = new Set(), para = new Set();
    Object.values(noites).forEach(l => { l._de.forEach(u => de.add(u)); l._para.forEach(u => para.add(u)); });
    const todas = new Set([...de, ...para]);
    const saida = {};
    Object.keys(noites).sort().forEach(n => {
      const l = noites[n];
      saida[n] = { enviados: l.enviados, respondidos: l.respondidos, lidos: l.lidos, apagados: l.apagados || 0, pessoasQueMandaram: l._de.size, pessoasQueReceberam: l._para.size };
    });
    res.setHeader("Cache-Control", "no-store");
    return res.status(200).json({ desde: new Date(desdeMs).toISOString(), total: Object.values(saida).reduce((s, l) => s + l.enviados, 0), apagados,
      pessoasDiferentes: todas.size, pessoasQueMandaram: de.size, pessoasQueReceberam: para.size,
      mandaramEReceberam: [...de].filter(u => para.has(u)).length, noites: saida });
  } catch (e) {
    return res.status(e.status || 500).json({ erro: String(e.message || e) });
  }
};
