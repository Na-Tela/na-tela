# Trela · app da noite e telão

Três páginas:

| Página | Quem abre | Onde |
|---|---|---|
| `index.html` | A galera, pelo QR code do telão | Celular |
| `bar` | A equipe: menu com Telão e Balcão (entra uma vez só) | Celular, tablet ou PC |
| `telao` | A TV do bar (login da equipe) | Navegador da TV ou notebook ligado nela |
| `balcao` | A equipe (login da equipe) | Celular ou tablet do balcão |

## O que o app da galera faz

- **Login** com Google ou com conta do Trela (e-mail e senha, com "esqueci a senha"). Amigos, conversas e posts ficam salvos na conta.
- **Manda pro telão**: recado ou foto com legenda. Mostra a posição na fila e avisa quando está na TV.
- **Rolou hoje**: o feed da noite, com reações (🔥 😂 ❤️) e comentários. Os comentários abrem numa tela própria e dá pra **marcar** amigos e quem está no bar com @. Quem é marcado recebe aviso.
- **Galera** (💬 ao lado do logo):
  - **Amigos**: pedidos de amizade, marcações, lista de amigos com quem está online e "visto há X". Tocando num amigo, abre a conversa.
  - **No Trela agora**: quem abriu o app nas últimas 3 horas, com botão de adicionar.
- **Foto de perfil**: toca na tua bolinha lá em cima → "Colocar foto de perfil". A foto é cortada em quadrado e diminuída no celular.
- **Instalar na tela inicial**: o app tem ícone próprio e abre em tela cheia. Um aviso no feed ensina a adicionar (some quando a pessoa fecha).
- **Perfil** de cada pessoa, com os **últimos posts** dela (separados por Hoje, Ontem e data), **Conversar** e **Desfazer amizade**.
- **Lista de conversas**: em Amigos, as conversas abertas ficam em cima e os outros amigos embaixo. O **⋯** de cada pessoa tem Apagar conversa (some da lista) e Desfazer amizade.
- **Excluir minha conta**: no teu perfil (bolinha lá em cima). Pede a senha ou o Google pra confirmar e apaga perfil, foto, amizades e posts.
- **Virada da noite às 6h**: o "Rolou hoje", o telão e o balcão mostram só o que foi postado desde as 6h da manhã. Às 6h zeram sozinhos e começa a noite nova (os posts antigos ficam guardados no banco). Pra mudar o horário: `HORA_VIRADA` no `comum.js`.
- **Aberto pra conhecer gente**: ao entrar, o app pergunta uma vez por noite "Hoje tu tá aberto pra conhecer gente?" (Sim, tô aberto / Hoje não). Quem diz sim ganha o selo escrito "Aberto pra conhecer gente" no perfil e em cima da foto no Quem tá no Trela (até às 6h), e aparece no filtro "Abertos pra conhecer gente". Dá pra ligar e desligar na chave do menu ≡.
- **Tenho interesse**: no perfil de alguém (ou em Quem tá no Trela), "Tenho interesse". A pessoa recebe o aviso "Fulano tem interesse em ti" (sino e, no Android, notificação) e vê "Tenho interesse também" no perfil de quem marcou. Se marcar de volta, aparece "Deu match!" pros dois, eles viram amigos e a conversa abre. O aviso quem grava é o servidor (`api/avisar.js`); o banco só deixa ler o interesse do outro quando é mútuo.
- **Te pago um drink**: no perfil, escolhe um item do cardápio e manda o convite. Quem recebe aceita ou recusa (recusa é discreta e bloqueia insistir na mesma noite; no máximo 3 convites esperando por pessoa). Aceito, aparece no balcão em "Te pago um drink": quem convidou paga e leva até a pessoa.
- **Cardápio**: no menu ≡ (aparece quando a equipe liga a chave "Mostrar o cardápio no app" em `/cardapio`), só pra ver, separado pelos grupos que a equipe criou, com copo de 500/700 ml e preço universitário.
- **Quem tá no Trela**: atalho na tela inicial e no menu ≡. Mostra todo mundo que abriu o app na noite (online e quem ligou o anel primeiro), uma pessoa por vez com foto grande, com o "Tenho interesse" e o "Te pago um drink" direto (o drink só aparece com o cardápio ligado em `/cardapio` e com produto).
- **Foto de perfil**: quem entra sem foto vê a janela "Insere tua foto de perfil" (Inserir foto, Tirar selfie, Ignorar por enquanto). Ignorando, volta só na noite seguinte.
- **Dicas no telão**: a cada 5 recados entra uma dica do app (Tenho interesse, anel, Encara ou Bebe, notificações; drink e cardápio só com o cardápio ligado e com produto). A lista fica em `DICAS_APP` no `comum.js`.
- **Encara ou Bebe**: no menu ≡ (`/encara`). Dá pra jogar num celular só ou montar uma mesa com os amigos do app: o convite aparece na tela deles, cada um acompanha no próprio celular e uma roleta sorteia a vez. Trava de 18+.
- **Foto da casa**: no balcão, a equipe tira (ou escolhe) uma foto da galera e manda direto pro telão, sem passar pela fila. Ela entra na frente com flash de câmera, moldura de polaroid revelando, carimbo neon "Foto do Trela" e brilhos. No app aparece no Rolou hoje como "Foto do Trela", e quem aparece pode tocar em "Apareço nessa foto e quero que tirem": o pedido chega no balcão (em Denúncias) com a miniatura e o botão "Tirar do telão".
- **Mandar item do cardápio no chat**: cada item do cardápio tem "Mandar pra um amigo". Escolhe o amigo e chega no chat um cartão "Bora pedir isso?" com nome, preço e o botão "Ver no cardápio", que abre o item destacado.
- **Reações voando no telão**: os emojis sobem balançando, com tamanhos e giros diferentes; quando a galera manda o mesmo emoji várias vezes seguidas aparece um combo (x5, x10...) e o contador da foto pulsa.
- **Baralhos temáticos no Encara ou Bebe**: Aniversário, Despedida de solteiro(a), Universitário e Firma. As cartas entram junto com os níveis marcados; as mais ousadas sempre dizem "se a pessoa topar". Na mesa online só o dono escolhe.
- **Reação nas mensagens**: no chat, toca numa mensagem e escolhe a reação (uma por pessoa; toca de novo na mesma pra tirar).
- **Foto no chat**: botão de câmera ao lado do campo de mensagem. A foto fica em `conversas/{par}/fotos`, só os dois amigos leem, e é apagada do banco quando quem recebeu fecha a foto ("Foto vista").
- **Bingo de fotos** (ação especial no balcão): cartela de 9 tarefas, cada uma cumprida com uma foto. As fotos não vão pro telão (só a equipe vê, em "Ver fotos" no balcão); o telão mostra quem fechou a cartela e quantas fotos cada um tem. A equipe pode trocar as 9 tarefas.
- **Ranking da noite** (ação especial no balcão): recado mais reagido, foto mais curtida, quem mais cantou e quem mais mandou pro telão. Aparece no telão, no app (Eventos da noite) e no balcão.
- **Termômetro da noite**: barrinha no canto do telão que sobe com recados, fotos, reações e comentários dos últimos 10 minutos.
- **Agenda do Trela**: a equipe cadastra as próximas noites em `/agenda`; no app aparece "Agenda" no menu ≡ com o botão "Me avisa". No dia (do meio-dia em diante) o servidor manda o lembrete pro sino e, no Android, pro celular. O `vercel.json` tem um agendamento diário às 13h (`/api/dicas?agenda=1`); o telão e o app aberto também disparam.
- **Aviso pra galera**: no balcão, a equipe escreve um aviso que chega pra todo mundo que abriu o app na noite (janela no app, sino e notificação). Não aparece no telão.
- **Marca "feito por Na Tela"**: o rodapé de todas as telas (app, balcão, painel, cardápio, agenda, reservas, Encara ou Bebe e telão) mostra "feito por" com o logo do Na Tela (o ponto vermelho e "na tela" entre os cantos amarelos). Ao lado aparece o Instagram @natela.app; pra trocar, edite `CONTATO_LENNON` no `config.js`.
- **Abertura do Na Tela no app**: ao abrir o app, sobre o fundo do Trela, os quatro cantos amarelos formam um quadrado com o ponto vermelho no meio; o ponto pisca como "gravando", o quadro se abre e surge "na tela". Depois o "na tela" desce e vira assinatura, o neon do Trela acende piscando dentro do quadro e os cantos correm até as bordas enquanto o app aparece. Dura uns 4 segundos, aparece uma vez por sessão e um toque pula. A mesma abertura aparece no balcão.
- **Layout do telão em três colunas + termômetro**: logo e QR code (com o "Na fila") na esquerda, o recado no meio e o termômetro da noite em pé na direita, do topo até embaixo. O tubo enche conforme recados, fotos, reações e comentários dos últimos 10 minutos; embaixo dele a palavra do nível (Aquecendo, Esquentando, Quente, Pegando fogo) e "Manda recado e reage pra esquentar". Em "Pegando fogo" fica laranja e pulsa.
- **Apagar post**: nos próprios recados e fotos (no Rolou hoje e no perfil) aparece "Apagar post". Depois de confirmar, o post sai do telão, do Rolou hoje e do perfil.
- **Foto do evento na agenda**: em `/agenda` a equipe pode escolher uma foto pra cada noite (opcional), trocar ou tirar depois. No app a foto aparece no topo do cartão do evento e abre ampliada com um toque. A imagem fica em `/fotos` e é apagada junto quando o evento sai da agenda.
- **Cor do recado**: no lugar dos três botões, um botão "Alterar cor" abre a lista com 8 cores (rosa neon, lilás, laranja, amarelo, verde, turquesa, azul e vermelho); a última escolhida fica guardada no celular. No telão, o fundo ganha a cor do recado enquanto ele está na tela (evento, dica e recado do bar ficam com o fundo normal). A lista fica em `CORES` no `comum.js` e precisa bater com `corOk` no `firestore.rules`.
- **Reservas de mesa (controle da equipe)**: em `/reservas` a equipe anota as reservas que chegam por WhatsApp, telefone ou balcão: nome, telefone, dia, horário, quantas pessoas, quantas mesas e observação, marcando "A confirmar" ou "Confirmada". A lista vem separada por dia com o total de reservas, mesas e pessoas, e dá pra confirmar, editar e apagar. Não aparece no app da galera.
- **Conversas privadas só entre amigos**. As conversas não zeram às 6h; no menu ⋯ do chat tem **Apagar conversa** (só pra mim, ou pra nós dois). Dá pra desfazer amizade, bloquear e denunciar. Mensagem com palavrão chega borrada.

## 1. Criar o Firebase (gratuito)

1. Entra em https://console.firebase.google.com → **Criar projeto** (pode desligar o Google Analytics).
2. **Firestore Database → Criar banco de dados** → região `southamerica-east1 (São Paulo)` → **modo de produção**.
3. Na aba **Regras** do Firestore, apaga tudo, cola o conteúdo de `firestore.rules` e clica em **Publicar**.
4. **Authentication → Começar → Método de login**, ativa:
   - **E-mail/senha**
   - **Google** (escolhe um e-mail de suporte e salva)
5. **Configurações do projeto → Seus apps → `</>` (Web)** → registra → copia o `firebaseConfig` pro `config.js`, no lugar dos `COLE_AQUI`.

> Login com Apple ficou de fora: exige o Apple Developer Program, que custa US$ 99 por ano.

## 2. Colocar no ar (Netlify, gratuito)

1. Conta em https://app.netlify.com → **Sites → Add new site → Deploy manually** → arrasta a pasta `trela-telao`.
2. No Firebase: **Authentication → Configurações → Domínios autorizados → Adicionar domínio** → coloca o endereço do Netlify (ex.: `trela-telao.netlify.app`). Sem isso, o login com Google não abre.

## 3. Criar o acesso da equipe (sem e-mail)

A equipe entra com **usuário e senha**, sem precisar de e-mail:

1. Abre `balcao.html` e clica em **Primeira vez? Criar acesso da equipe**.
2. Escolhe um usuário (ex.: `balcao`) e uma senha, e clica em **Criar acesso**.
3. A página mostra um código (UID). Clica em **Copiar**.
4. No Firebase: **Firestore → Iniciar coleção** → ID da coleção: `equipe` → ID do documento: **cola o código** → campo `nome` (string) = `Balcão` → Salvar.
5. Volta no balcão e clica em **Já liberei, conferir de novo**.

Esse mesmo usuário e senha abrem o **telão**. Pra mais alguém da equipe, cria outro usuário e repete o passo 4 dentro da coleção `equipe`.

> Esqueceu a senha? Sem e-mail não dá pra recuperar: no Firebase, **Authentication → Usuários**, apaga o usuário (ex.: `balcao@equipe.trela`), cria de novo pelo balcão e libera o novo código.

## Endereços

- Menu da equipe: `https://trela-telao.vercel.app/bar` → entra uma vez e escolhe Telão ou Balcão
- Galera: `https://trela-telao.vercel.app/`
- TV: `https://trela-telao.vercel.app/telao` → entra com a conta da equipe → **Ligar o telão**
- Balcão: `https://trela-telao.vercel.app/balcao`
- Cardápio (equipe): `https://trela-telao.vercel.app/cardapio` → também pelo cartão Cardápio no menu da equipe
- Jogo: `https://trela-telao.vercel.app/encara`

## Telão em qualquer TV

- **Smart TV com navegador** (Samsung, LG, TV Box, Fire TV, Android TV): abre `trela-telao.vercel.app/telao` no navegador da TV. Ela mostra um **código de 6 números**. No celular da equipe, abre `/bar` → **Conectar uma TV** → digita o código. A TV entra sozinha, sem digitar senha no controle remoto, e liga o telão em 10 segundos (ou na hora, apertando OK).
- A TV fica conectada mesmo desligando. Pra tirar o acesso, `/bar` → **Desconectar**.
- **TV sem navegador**: liga um Fire TV Stick, Chromecast com Google TV, TV Box, notebook ou celular deitado no HDMI e abre o mesmo endereço.
- O telão foi escrito com recursos que navegadores antigos de TV entendem e se ajusta a qualquer resolução (720p, 1080p, 4K).
- **Precisa ativar uma vez no Firebase**: Authentication → Método de login → **Anônimo** → ativar. É ele que a TV usa pra mostrar o código. Contas anônimas não conseguem postar, comentar nem conversar (as regras bloqueiam).

## Balcão

- **Recado do Trela**: entra na frente da fila. "Repetir durante a noite" faz ele voltar a cada 4 recados da galera.
- **Pra decidir**: o que o filtro achou suspeito (recados, legendas e comentários), com o motivo. **Mostrar** ou **Descartar**.
- **Denúncias**: quando alguém denuncia uma conversa, aparece **só a última mensagem** da pessoa denunciada. O resto da conversa continua privado. **Suspender** bloqueia a conta de postar, comentar, conversar e adicionar amigos.
- **Contas suspensas**: dá pra **Reativar**.
- **Suspender pelo post** (só no /teste por enquanto): em "No telão agora", **Suspender** tira os posts da pessoa na noite e pausa a conta de 15 minutos até as 6h. A conta volta sozinha na hora marcada (campo `ate` em `/suspensos`; precisa do `firestore.rules` publicado).
- **Resumo da noite** (só no /teste por enquanto): `/teste/resumo` mostra pessoas, posts e drinks da noite e das 7 anteriores. Quem conta é o `api/resumo.js`, que guarda só números em `/resumos/{noite}` e fecha a noite sozinho entre 5h e 6h (`vercel.json`). Pra levar pro Oficial, põe `"oficial"` em `FECHAR`.
- **Noite dos solteiros** (só no /teste por enquanto): quem está de sinal verde responde 3 perguntas e o `api/solteiros.js` sugere alguém que também respondeu, com um assunto. As respostas ficam em `/solteiros/{uid}`, que o app não consegue ler, e as de outras noites são apagadas. As opções de `SOLTEIROS_PERGUNTAS` (`comum.js`) e os `ASSUNTOS` do servidor têm que ficar na mesma ordem.
- **No telão**: tudo na rotação, com **Tirar do telão**.
- **Limite do telão**: só os **10 recados/fotos mais recentes da galera** giram na TV. Quando chega o 11º, o mais antigo sai da rotação (continua no feed do app). Os recados do Trela não contam nesse limite. Pra mudar o número: `MAX_GALERA` no `telao.html`.

## Ações especiais (eventos da noite)

No balcão, a área **Ações especiais** liga e desliga cada evento (ou todos de uma vez, pela chave "Todas as ações"):

- **Concurso de fotos**: a galera manda uma foto pra concorrer (1 por pessoa por noite) e curte as fotos. O balcão vê o ranking ao vivo; no telão as fotos passam de 4 em 4, depois o ranking. "Anunciar vencedor" faz a festa no telão e mostra o vencedor no app.
- **Desafio da noite**: desafio, regras e prêmio; a galera manda a foto e a equipe escolhe quem ganhou (festa no telão).
- **Enquete**: até 4 opções, resultado ao vivo no balcão, no app e no telão.
- **Roleta de regras**: a cada 20 min (ou o tempo escolhido) a roleta gira sozinha no telão e sorteia uma regra divertida pra noite, sem prêmio. Passa por todas antes de repetir; dá pra editar as regras e "Girar agora" no balcão.
- **Karaokê**: a galera entra na fila pelo app; quem canta toca em "Terminei" e a vez passa pro próximo. Só aparece no app, não no telão.
- **Contagem regressiva**: happy hour, show… relógio no app e no telão.

No app, eventos ligados aparecem na faixa "Ao vivo", no sino de notificações e no menu ≡ → Eventos da noite.
Participações, votos, curtidas e fila zeram às 6h. **Depois de atualizar o site, publique de novo o `firestore.rules`.**

A pasta `/teste` é uma cópia pra testar mudanças antes (selo amarelo "VERSÃO DE TESTE"), usando o mesmo banco.

## Notificações no celular

O app avisa no celular mesmo fechado: mensagem, pedido de amizade, convite e resposta de drink, match, curtida e menção, vez no karaokê e convite pro Encara ou Bebe. Ao entrar, o app abre uma janela explicando e com o botão **Ativar notificações** (volta toda vez que abre o app até ativar); também tem a faixa "Ativar notificações" embaixo do logo.

**Sino (dentro do app)**: curtida, marcação, convite e resposta de drink, "tem interesse em ti", match, amizade, karaokê e convite do Encara ou Bebe ficam guardados no sino até a pessoa apagar (✕ em cada um ou "Apagar todas"). Funciona em qualquer celular, inclusive iPhone. Curtida e marcação o app grava; os outros quem grava é o servidor.

Como funciona: depois de gravar algo, o app chama `POST /api/avisar` (função do Vercel em `api/avisar.js`). O servidor confere no banco quem fez o quê, escreve o texto e manda pelo Firebase Cloud Messaging. Cada aviso sai uma vez só (coleção `enviados`). O `sw.js` recebe e mostra a notificação.

**Dicas por notificação**: uma dica do app a cada 1h30 (das 18h às 4h), sempre diferente, só pra quem abriu o app na noite e ativou as notificações. O telão e o app chamam `POST /api/dicas` a cada 10 min e o servidor decide se é hora (`config/dicasPush` guarda o que já foi). Abrir `/api/dicas` no navegador mostra as dicas que já saíram na noite.

Pra ligar:
1. Firebase → Configurações do projeto → **Cloud Messaging** → Certificados push da Web → **Gerar par de chaves**. Cola a chave em `window.VAPID_KEY` no `config.js` (é pública).
2. Firebase → Configurações do projeto → **Contas de serviço** → **Gerar nova chave privada**. No Vercel: Settings → Environment Variables → `FIREBASE_SERVICE_ACCOUNT` = o conteúdo do .json (é secreta, não vai pro GitHub).
3. Publicar o `firestore.rules`.

No Android funciona no Chrome. No iPhone não tem notificação no celular (a janela e a faixa nem aparecem): lá os avisos ficam só no sino.

## Filtro

- Limpo vai direto. Cai na fila: palavrão ou ofensa (pega também `p.u.t.a`, `p0rr4`, `poooorra`), link, telefone, @ de perfil de fora do app e texto todo em maiúsculas. Marcar alguém do app com @ é liberado.
- Foto vai direto pro telão (só a legenda passa pelo filtro). A equipe tira qualquer foto com **Tirar do telão**.
- As palavras ficam no começo do `comum.js`. As principais também estão nas regras do banco (`firestore.rules`, função `suspeito`), que barram quem tentar pular o filtro da página.

## Ajustes

- Tempo de cada recado na TV: `TEMPO_POR_RECADO` em `config.js`.
- Quantas horas alguém fica em "No Trela agora": `NO_BAR_MS` em `comum.js` (padrão 3 h).
- De quantos em quantos recados repete o recado do Trela: `BAR_A_CADA` em `telao.html`.

## Limites e custos

- O plano gratuito do Firebase dá 50 mil leituras e 20 mil gravações por dia. Com muita gente no app numa noite cheia, pode apertar. Se acontecer, o plano **Blaze** cobra só o excedente (normalmente centavos por noite). Configura um alerta de orçamento.
- "No Trela agora" mostra quem **abriu o app** nas últimas horas, não necessariamente quem está fisicamente no bar.
- Nenhum filtro é perfeito; **Tirar do telão** e **Suspender** ficam sempre à mão.
