// Escolhe em qual projeto Firebase cada pedido roda: Oficial ou Teste.
// (Arquivo com "_" na frente: o Vercel não transforma em função, só serve de biblioteca.)
//
// O /teste usa um projeto Firebase só dele. A conta de quem chama diz de qual projeto ela é
// (campo "aud" do token), e aqui a gente pega a chave certa:
//   FIREBASE_SERVICE_ACCOUNT        → Oficial (trela-telao)
//   FIREBASE_SERVICE_ACCOUNT_TESTE  → Teste
// Com o emulador ligado (FIRESTORE_EMULATOR_HOST), tudo roda no projeto falso demo-trela.
//
// Regra de segurança: notificação no celular só sai do Oficial quando o pedido vem do app Oficial
// (base "/"). Pedido do /teste usando o banco Oficial não manda push nem grava no sino de ninguém.
const admin = require("firebase-admin");

const NOME_APP = { oficial: "[DEFAULT]", teste: "teste" };
const VAR_CHAVE = { oficial: "FIREBASE_SERVICE_ACCOUNT", teste: "FIREBASE_SERVICE_ACCOUNT_TESTE" };

function noEmulador() { return !!process.env.FIRESTORE_EMULATOR_HOST; }

function erro(status, msg) { const e = new Error(msg); e.status = status; return e; }

function conta(ambiente) {
  const t = process.env[VAR_CHAVE[ambiente]];
  if (!t) return null;
  try { return JSON.parse(t); } catch (e) { throw erro(500, "chave " + VAR_CHAVE[ambiente] + " inválida"); }
}

// O app do firebase-admin de um ambiente (cria na primeira vez)
function appDe(ambiente) {
  if (noEmulador()) ambiente = "oficial";   // no emulador só existe um projeto
  const nome = NOME_APP[ambiente];
  const ja = admin.apps.find(a => a && a.name === nome);
  if (ja) return ja;
  if (noEmulador()) return admin.initializeApp({ projectId: process.env.GCLOUD_PROJECT || "demo-trela" });
  const c = conta(ambiente);
  if (!c) throw erro(503, "falta a chave " + VAR_CHAVE[ambiente] + " no Vercel");
  return admin.initializeApp({ credential: admin.credential.cert(c) }, nome);
}

// Mesmo jeito de usar do "admin" que as funções já usavam (adm.firestore(), adm.firestore.FieldValue...),
// mas preso ao projeto certo.
function embrulhar(app, ambiente) {
  const firestore = () => app.firestore();
  firestore.FieldValue = admin.firestore.FieldValue;
  firestore.Timestamp = admin.firestore.Timestamp;
  const emu = noEmulador();
  return {
    ambiente: emu ? "emulador" : ambiente,
    app: () => app,
    firestore,
    auth: () => app.auth(),
    // No emulador não existe envio de push: finge que mandou pra zero aparelhos (o sino continua funcionando)
    messaging: () => emu
      ? { sendEachForMulticast: async ({ tokens }) => ({ successCount: 0, failureCount: tokens.length, responses: tokens.map(() => ({ success: false })) }) }
      : app.messaging(),
    // O Google Vision sempre usa a chave do Oficial quando ela existe (só classifica a imagem, não toca em banco)
    credencialVision: () => {
      try { return (ambiente === "teste" && conta("oficial")) ? appDe("oficial").options.credential : app.options.credential; }
      catch (e) { return app.options.credential; }
    }
  };
}

// De qual projeto é o token (sem confiar ainda: quem confere de verdade é o verifyIdToken logo depois)
function projetoDoToken(token) {
  try {
    const meio = String(token).split(".")[1];
    return JSON.parse(Buffer.from(meio.replace(/-/g, "+").replace(/_/g, "/"), "base64").toString("utf8")).aud || "";
  } catch (e) { return ""; }
}

function ambienteDoToken(token) {
  if (noEmulador()) return "oficial";
  const aud = projetoDoToken(token);
  let teste = null;
  try { teste = conta("teste"); } catch (e) { /* chave do teste inválida: cai no Oficial, que vai recusar o token */ }
  if (teste && aud && aud === teste.project_id) return "teste";
  return "oficial";
}

// Confere quem está chamando. Devolve { adm, dec } ou lança erro com .status
async function autenticar(req) {
  const token = String(req.headers.authorization || "").replace(/^Bearer\s+/i, "");
  const ambiente = ambienteDoToken(token);
  const adm = embrulhar(appDe(ambiente), ambiente);
  let dec;
  try { dec = await adm.auth().verifyIdToken(token); }
  catch (e) { throw erro(401, "não autenticado"); }
  return { adm, dec };
}

// Pode mandar notificação (e gravar no sino dos outros) a partir deste pedido?
// Bloqueia só o caso perigoso: página do /teste usando o banco Oficial.
function pushLiberado(adm, base) {
  if (adm.ambiente === "oficial") return base === "/";
  return true;   // teste e emulador: só existem aparelhos de teste
}

// Conta suspensa pela equipe? Com prazo ("ate"), vale só até a hora marcada (igual ao firestore.rules)
function suspensa(doc, agora) {
  if (!doc.exists) return false;
  const ate = doc.data().ate;
  return !(ate && ate.toMillis) || ate.toMillis() > (agora || Date.now());
}

// Pra o cron e o GET de status, que não têm conta de quem chama: sempre o Oficial
function oficial() { return embrulhar(appDe("oficial"), "oficial"); }

module.exports = { suspensa, autenticar, pushLiberado, oficial, projetoDoToken, ambienteDoToken, embrulhar, appDe, noEmulador };
