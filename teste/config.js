// Qual banco o /teste usa. Pode ficar público: quem protege os dados são as regras do firestore.rules.
//
// 1. Aberto em http:// (servidor local, ver testes/LEIA.md): emulador do Firebase, projeto falso demo-trela.
//    Nada sai do computador e nada toca o banco real.
// 2. Com o FIREBASE_CONFIG_TESTE preenchido: o projeto Firebase só do /teste.
// 3. Sem ele: cai no banco Oficial (como era antes). Nesse caso o servidor desliga as notificações
//    vindas do /teste, pra nenhum cliente real receber push de teste.

// Projeto Firebase do /teste (Console do Firebase → Configurações do projeto → Seus apps → Web).
window.FIREBASE_CONFIG_TESTE = {
  apiKey: "AIzaSyBFddcO5aS_eGKJheYEyK_ukekQ-aTp868",
  authDomain: "na-tela-teste.firebaseapp.com",
  projectId: "na-tela-teste",
  storageBucket: "na-tela-teste.firebasestorage.app",
  messagingSenderId: "121091933692",
  appId: "1:121091933692:web:069ce3b6ff199c22ae1e79",
  measurementId: "G-ENX140ZW1Q"
};
// Chave pública de push do projeto de teste (Cloud Messaging → Certificados push da Web). Vazia = sem notificação.
window.VAPID_KEY_TESTE = "";

const FIREBASE_CONFIG_OFICIAL = {
  apiKey: "AIzaSyAvj6HhY-J-KHCh_pqleea2TXdOAV6mWwU",
  authDomain: "trela-telao.firebaseapp.com",
  projectId: "trela-telao",
  storageBucket: "trela-telao.firebasestorage.app",
  messagingSenderId: "636208420289",
  appId: "1:636208420289:web:096741a3af7af8ad108b40",
  measurementId: "G-NHLFG7GTED"
};
const VAPID_KEY_OFICIAL = "BIh3VPifqcbnrCarsqcnMbQNF740GnGt0n9v2nQFcFt6lNlCjnSeHptk03AYBxpunoAqWhvD8RIJPyfkgQeTq0U";

if (self.location.protocol === "http:") {
  window.BANCO = "emulador";
  window.USAR_EMULADOR = true;
  window.FIREBASE_CONFIG = { apiKey: "demo-chave", authDomain: self.location.hostname, projectId: "demo-trela", appId: "demo-app" };
  window.VAPID_KEY = "";
} else if (window.FIREBASE_CONFIG_TESTE) {
  window.BANCO = "teste";
  window.FIREBASE_CONFIG = window.FIREBASE_CONFIG_TESTE;
  window.VAPID_KEY = window.VAPID_KEY_TESTE;
} else {
  window.BANCO = "oficial";
  window.FIREBASE_CONFIG = FIREBASE_CONFIG_OFICIAL;
  window.VAPID_KEY = VAPID_KEY_OFICIAL;
}

// Marca "feito por Na Tela" no rodapé das telas (app, balcão, menu da equipe e telão).
// Cada contato vira um botão. No telão aparece só o primeiro (sem link).
// Lista vazia = rodapé mostra só "feito por Na Tela". Outro contato entra assim:
// { texto: "WhatsApp (00) 00000-0000", link: "https://wa.me/5500000000000" }
window.CONTATO_LENNON = [{ texto: "@natela.app", link: "https://www.instagram.com/natela.app/" }];

// Quanto tempo cada recado fica no telão (em segundos)
window.TEMPO_POR_RECADO = 8;
