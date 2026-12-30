// Recebe as notificações no celular mesmo com o Na Tela fechado.
// Fica na mesma pasta do app: /sw.js no oficial, /teste/sw.js no teste.
//
// Não usa o firebase-messaging aqui de propósito. Com o app aberto, ele recebe o aviso e NÃO mostra
// notificação; o iPhone conta isso como "aviso escondido" e, depois de alguns, cancela a inscrição do aparelho.
// Quem envia continua sendo o Firebase: só a parte de mostrar é nossa. O token é pego na página (pegarToken).

// iPhone, iPad e Safari do Mac: todo aviso que chega precisa aparecer
const SAFARI = /iPhone|iPad|iPod/.test(navigator.userAgent) || (/Safari\//.test(navigator.userAgent) && !/Chrom|Android|Edg|Firefox/.test(navigator.userAgent));

self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", e => e.waitUntil(self.clients.claim()));

self.addEventListener("push", e => {
  let d = {};
  try { d = (e.data && e.data.json().data) || {}; } catch (err) { /* sem conteúdo: mostra o aviso padrão */ }
  const mostrar = () => self.registration.showNotification(d.titulo || "Na Tela", {
    body: d.texto || "Tem novidade pra ti no app.",
    icon: "icone-192.png",
    badge: "icone-192.png",
    tag: d.tag || undefined,
    renotify: !!d.tag,
    data: { url: d.url || "./" }
  });
  // O waitUntil segura o celular acordado até a notificação aparecer
  e.waitUntil(SAFARI ? mostrar() : self.clients.matchAll({ type: "window", includeUncontrolled: true })
    .then(js => js.some(j => j.visibilityState === "visible" && j.url.indexOf(self.registration.scope) === 0) ? null : mostrar()));   // Android com o app aberto: o próprio app já mostra
});

// Tocar na notificação abre (ou traz pra frente) o Na Tela
self.addEventListener("notificationclick", e => {
  e.notification.close();
  const alvo = new URL((e.notification.data && e.notification.data.url) || "./", self.location.origin).href;
  e.waitUntil(clients.matchAll({ type: "window", includeUncontrolled: true }).then(janelas => {
    for (const j of janelas) {
      if (j.url.indexOf(self.registration.scope) === 0 && "focus" in j) {
        if (j.url !== alvo && "navigate" in j) j.navigate(alvo).catch(() => {});
        return j.focus();
      }
    }
    return clients.openWindow(alvo);
  }));
});
