# Testar o Trela sem tocar no banco real

Precisa de Node 18+ e Java 21+ (o emulador do Firebase roda em Java).

## Abrir o app no computador

    npm install
    npm run emulador

Abra http://localhost:3000/teste/ (app), /teste/balcao e /teste/telao.
As páginas abertas em `http://` ligam sozinhas no emulador (projeto falso `demo-trela`):
contas, posts e avisos ficam só no computador e somem quando o emulador fecha.
As funções de `api/` também rodam ligadas ao emulador; notificação no celular não sai.

Pra virar equipe no emulador: crie a conta no app e grave `equipe/{uid}` pelo teste ou por
`curl -X PATCH "http://127.0.0.1:8080/v1/projects/demo-trela/databases/(default)/documents/equipe/UID" -H "Authorization: Bearer owner" -H "Content-Type: application/json" -d '{"fields":{"nome":{"stringValue":"Equipe"}}}'`.

## Rodar os testes automáticos

    npm run testar

## Qual banco cada endereço usa

| Endereço | Banco |
| --- | --- |
| http://localhost:3000/teste/ | emulador (`demo-trela`) |
| trela-telao.vercel.app/teste/ | projeto de teste, quando `FIREBASE_CONFIG_TESTE` estiver preenchido em `teste/config.js`; antes disso, o Oficial com notificações desligadas |
| trela-telao.vercel.app/ | Oficial (`trela-telao`) |

No servidor, `api/_firebase.js` escolhe a chave pelo projeto da conta de quem chama:
`FIREBASE_SERVICE_ACCOUNT` (Oficial) ou `FIREBASE_SERVICE_ACCOUNT_TESTE` (teste).
