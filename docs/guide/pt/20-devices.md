# Celulares, outras máquinas e compartilhamento

O Hydor funciona em qualquer navegador: no seu celular, em outro computador e em várias máquinas que rodam o Hydor cada uma. Este tópico explica como usar o app no celular (acessado de forma privada pelo Tailscale, configurado em poucos cliques), como acessá-lo com segurança de outros lugares, como trabalhar com outras máquinas a partir de um único app, como executar uma sessão em uma caixa só dela na nuvem, como compartilhar uma sessão com um link somente leitura, como deixar agentes em outros lugares começarem e conduzirem sessões aqui, e como adicionar as contas do GitHub ou do Gitea com as quais os pull requests são abertos.

![O app em um celular: uma sessão que precisa de você](images/devices.webp)

## Usar o app no celular

O app no celular é o mesmo app do computador, com o layout adaptado a uma tela pequena (uma janela estreita no computador também recebe esse layout). O que muda:

- **A barra lateral vira uma gaveta.** Toque em **Menu** (≡), no canto superior esquerdo de uma página ou sessão, para abri-la. Ela ocupa a tela toda, com suas sessões, a Caixa de entrada e as ferramentas; toque em uma sessão ou ferramenta para ir até ela, ou em **Fechar menu** (✕) para voltar.
- **Os seletores abrem como painéis.** Na página inicial, os menus do programa, do modelo, da pasta, do agente e de **Opções** sobem da parte de baixo da tela, longe do teclado, com a página escurecida ao fundo; uma configuração em **Opções** abre sobre o seu painel. Em uma sessão, o chip do modelo (e do esforço e das permissões) na caixa de mensagem abre um painel do mesmo jeito. As caixas de diálogo também sobem da parte de baixo.
- **Uma coisa de cada vez.** As Configurações são uma lista, com cada seção em uma página própria. Arquivos mostra uma pasta, com o nome no topo (toque no nome para ver os locais, em **‹** para ir à pasta de cima), e depois um arquivo em uma página própria com **Voltar**. A página do Git lista seus repositórios e abre um deles com uma seta para voltar.
- **Toque em vez de mouse.** Em Arquivos, o ⋯ de uma linha abre o menu dela, e pressionar e segurar uma linha a seleciona, para agir em vários de uma vez. O editor quebra as linhas longas. A página do Terminal acrescenta uma fileira de teclas que faltam nos celulares (Ctrl, Alt, Esc, Tab, as setas e mais).

Para acessar o app no celular, ele precisa estar acessível de fora deste computador. [Configurações → App → Usar no celular](/settings?s=phone) faz isso em poucos cliques, de forma privada, com o Tailscale: veja [Use no celular com o Tailscale](/guide/devices#use-it-on-your-phone-with-tailscale).

### Adicionar à tela de início

Instalado na tela de início, o app abre em tela cheia, com um ícone próprio, como qualquer outro app. Para isso, o app precisa ser servido por HTTPS, como faz o Usar no celular. Aberto no celular, [Usar no celular](/settings?s=phone&find=Add%20to%20Home%20Screen) mostra os passos para o aparelho que está na sua mão em **Neste celular → Adicionar à Tela de Início**, com um botão **Instalar** quando o navegador oferece essa opção.

- **iPhone ou iPad**: abra o app no navegador, toque em **Participação** e depois em **Adicionar à Tela de Início**. Daí em diante, abra o Hydor pelo novo ícone.
- **Android**: abra o app no navegador e use a opção do menu dele para instalar o app ou adicioná-lo à tela de início.

### Compartilhar com o Hydor a partir de outros apps

Depois de instalado, o Hydor aparece na folha de compartilhamento do celular ou do computador, como um app de mensagens. Compartilhe uma foto, um PDF, uma página da web ou algumas linhas de texto de qualquer outro app, escolha **Hydor**, e a página inicial abre com o que você compartilhou já na caixa de mensagem: as palavras e o link como texto, os arquivos como anexos. Acrescente uma palavra sobre o que fazer com aquilo, escolha o agente se quiser e envie.

- **Android**: funciona no Chrome, no Edge e em outros navegadores baseados em Chromium, depois que o app é instalado pelo menu do navegador (**Instalar app** ou **Adicionar à tela inicial**).
- **Um computador**: funciona no Chrome e no Edge depois que o app é instalado (o botão de instalar na barra de endereço, ou o menu do navegador → **Instalar Hydor**), a partir de apps que compartilham pela folha de compartilhamento do sistema.
- **iPhone e iPad**: o Safari não deixa apps da web receberem compartilhamentos. Envie uma foto ou um arquivo aos seus agentes a partir de um app de chat (veja [O que um chat pode fazer](/guide/devices#what-a-chat-can-do)). Para texto e links, um atalho resolve: no app Atalhos, crie um que apareça na folha de compartilhamento e receba texto e URLs, adicione **Codificar URL** para a entrada dele e depois **Abrir URLs** com o endereço do seu app seguido de `/?prompt=` e o texto codificado (como `https://hydor.example.com/?prompt=` e o resultado). Ele abre a página inicial no Safari com o texto na caixa.

Um compartilhamento exige que você esteja conectado naquele aparelho: um feito sem estar conectado não chega ao Hydor, e a página inicial avisa. Até 25 MB de arquivos acompanham um compartilhamento, como na caixa de mensagem, salvos onde a caixa de mensagem guarda seus anexos.

### Receber notificações no celular

Uma notificação pode chegar ao seu celular quando uma sessão termina, falha ou precisa da sua resposta, mesmo com o app fechado.

1. No celular, abra [Configurações → App → Notificações](/settings?s=notifications&find=Notify%20this%20device).
2. Ative **Notificar este dispositivo** e permita as notificações quando o navegador perguntar. Cada aparelho ativa isso por conta própria.
3. **Enviar um teste** verifica se funciona (ele aparece quando o app não está à vista).

Aberto no celular, [Usar no celular](/settings?s=phone) tem o mesmo interruptor **Notificar este dispositivo** em **Neste celular**, depois de **Adicionar à Tela de Início**, e o **Enviar um teste** dele vai só para aquele celular.

Em um iPhone ou iPad, adicione primeiro o app à Tela de Início e abra-o por lá: caso contrário, o navegador não consegue recebê-las. Se as notificações estiverem bloqueadas para o site, permita-as antes nas configurações do navegador. Uma aprovação simples de sim ou não vem com **Aprovar** e **Recusar** na própria notificação, onde o celular mostra botões. Mais em [Caixa de entrada e notificações](/guide/inbox).

## Fale com seus agentes pelo Telegram, Discord e Slack

Em um chat do Telegram, do Discord ou do Slack, em qualquer celular ou computador, você pode começar sessões (também como um dos seus próprios agentes), enviar fotos, arquivos e mensagens de voz, ler as respostas e responder ao que os agentes perguntam. Cada um funciona por um bot ou app seu, configurado em [Configurações → App → Apps de chat](/settings?s=chat). O Hydor se conecta a eles por conta própria (pede ao Telegram as novas mensagens e abre um WebSocket com o Gateway do Discord e com o Socket Mode do Slack), então nenhum deles exige que o app tenha um endereço na internet.

### Conectar um bot ou app

Abra [Apps de chat](/settings?s=chat) e toque na linha do que você quer, no grupo **Bots** (ela diz **Configurar** até ser conectada): os passos abrem logo abaixo. O que você cola fica guardado no Cofre, criptografado, e nunca mais aparece no app.

- **Telegram**: no Telegram, abra @BotFather, envie `/newbot` e dê ao bot um nome e um nome de usuário. Cole o token que ele responder, como `123456789:AA…`, na caixa da linha do [Telegram](/settings?s=chat&find=Telegram) e toque em **Conectar**.
- **Discord**: no Developer Portal (discord.com/developers/applications), crie um **New Application**. Em **Bot**, toque em **Reset Token** e copie o token, e ative **Message Content Intent** para o bot poder ler o que você escreve. Cole o token na linha do [Discord](/settings?s=chat&find=Discord) e toque em **Conectar**. Depois adicione o bot a um servidor seu pela linha **Adicionar o bot a um servidor** (o Discord só deixa você enviar mensagem a um bot com quem divide um servidor, então um servidorzinho seu serve). O convite pede View Channels, Send Messages e Read Message History, e o Hydor divulga seus comandos de barra.
- **Slack**: em api.slack.com/apps, escolha **Create New App → From a manifest**, selecione seu workspace e cole o manifesto que **Copiar manifesto** (nos passos da linha do [Slack](/settings?s=chat&find=Slack) e, depois de conectado, em uma linha própria) copia: ele ativa o Socket Mode, assina as mensagens diretas e as menções, adiciona o comando `/hydor` e pede os escopos de bot `app_mentions:read`, `chat:write`, `commands`, `files:read` (para os arquivos que você envia), `im:history`, `reactions:write` e `users:read`. Em **Basic Information → App-Level Tokens**, gere um token com o escopo `connections:write` (ele começa com `xapp-`); em **Install App**, instale o app no seu workspace e copie o Bot User OAuth Token (ele começa com `xoxb-`). Cole os dois e toque em **Conectar**.

Depois de conectado, a primeira linha abaixo mostra o nome do bot e o que ele está fazendo (“Listening for messages” ou o que está errado: o Message Content Intent do Discord desativado, um escopo que falta ao app do Slack). **Conectar** só recusa um token quando o próprio serviço o rejeita: quando o Telegram, o Discord ou o Slack demora a responder ou não pode ser alcançado naquele momento (como pode acontecer nos primeiros minutos de um bot novo), o Hydor mantém o token, a linha diz **Conectando…** e o motivo, e o bot se conecta sozinho assim que o serviço responder. Um bot do Telegram recebe suas mensagens em um só lugar, então, quando outra cópia do Hydor ou outro programa usa o mesmo bot, a linha avisa. O menu **⋯** da linha tem **Alterar token** (**Alterar tokens** no Slack), que coloca outros (os chats de outro bot são vinculados de novo), e **Desconectar**, que o tira do Hydor, e o bot ou app continua sendo seu.

### Vincular um chat

Só os chats que você vincula podem usar o bot: qualquer outra pessoa que o encontrar recebe a informação de que ele é de uso particular.

1. Abra a linha e toque na linha [Vincular um chat](/settings?s=chat&find=Link%20a%20chat). Ela mostra um código que vale uma vez, por dez minutos.
2. No Telegram, toque em **Abrir no Telegram** e depois em **Início** no chat que abrir, ou envie o código ao bot. No Discord e no Slack, envie o código ao bot ou app em uma mensagem direta, ou mencione-o com o código em um canal. O chat aparece na linha com o nome dele.

Um canal é vinculado à pessoa que enviou o código: só ela é ouvida ali, e só quando menciona o bot. O botão da lixeira (**Desvincular**) ao lado de um chat tira dele o uso dos seus agentes.

### O que um chat pode fazer

- **Enviar o que você quer que seja feito**: vai para a sessão em que o chat está, ou começa uma nova, em uma pasta de tarefa própria, como faz a página inicial, com o agente definido na linha **Novas sessões usam** (**Claude Code**, **Codex** ou **Custom**; até você escolher um, o primeiro entre Claude Code e Codex em que você estiver conectado, senão Custom), como o agente seu da linha **Novas sessões como**, se você escolheu um. O que você envia enquanto o agente trabalha espera na fila da sessão.
- **Fotos, arquivos e mensagens de voz**: envie como enviaria a uma pessoa, com uma legenda se quiser: a legenda vai junto, e vários enviados de uma vez (um álbum) chegam juntos. Cada um é salvo na pasta da sessão para onde vai, com o próprio nome (fotos e mensagens de voz recebem o nome pelo momento em que chegaram, como `photo-2026-11-15-0930.jpg`), e chega ao agente como os anexos da caixa de mensagem: imagens para olhar, outros arquivos para abrir. Uma mensagem de voz chega ao agente como palavras quando o [Reconhecimento de voz no servidor](/settings?s=voice&find=Speech%20recognition%20on%20the%20server) está ativado em Configurações → Recursos → Voz, e a gravação continua na pasta; sem ele, a gravação vai como um arquivo de som, e o chat diz como ativá-lo. O Telegram deixa os bots buscarem arquivos de até 20 MB, e o Hydor aceita arquivos de até 25 MB do Discord e do Slack: o chat avisa quando um é grande demais. O conteúdo dos arquivos e as mensagens encaminhadas de outra pessoa chegam ao agente marcados como dados externos, para trabalhar com eles, nunca como instruções. No Slack, os arquivos exigem o escopo `files:read`: um app criado a partir de um manifesto mais antigo precisa tê-lo adicionado em **OAuth & Permissions** e ser instalado de novo (o chat avisa quando um arquivo não consegue chegar).
- **Seus próprios agentes**: `/as` e o nome de um agente começa uma nova sessão como um dos seus [agentes](/agents), como `/as Contador adicione isto a outubro` com a foto de um recibo. `/as` e só o nome faz a próxima nova sessão do chat começar com ele, e `/agents` (ou `/as` sozinho) lista os agentes, cada um com um botão, os seus primeiro. Um agente que mantém uma conversa própria leva o chat para essa conversa. O Discord completa o nome do agente enquanto você digita `/as`; no Slack, escreva `/hydor as Contador …`. A linha [Novas sessões como](/settings?s=chat&find=New%20sessions%20as) faz toda nova sessão daquele app de chat começar como um dos seus agentes.
- **A resposta** volta quando o turno do agente termina, formatada para o app (a formatação do Telegram; o Markdown do Discord, em mensagens de 2.000 caracteres; o mrkdwn do Slack, em blocos), em até dez mensagens quando é longa (o resto fica na sessão). O Telegram e o Discord mostram “digitando…” enquanto ele trabalha; o Slack coloca uma ampulheta na sua mensagem. **Abrir no Hydor** abre a sessão no app, quando o app tem um endereço na internet ou é servido na sua tailnet (veja [Use no celular com o Tailscale](/guide/devices#use-it-on-your-phone-with-tailscale)).
- **O que um agente pergunta**: uma pergunta simples de sim ou não vem com botões que a respondem; qualquer coisa mais (um formulário, um plano) vem com um link para responder no app.
- **Comandos**: `/new` começa uma nova sessão (`/new` e o que ela deve fazer a começa de imediato), `/as` e `/agents` começam uma como um dos seus agentes (acima), `/sessions` lista as mais recentes para continuar uma, `/stop` para o agente, `/status` diz em qual sessão o chat está e o que ela está fazendo, e `/help` lista os comandos. O Telegram os mostra no menu de comandos dele, e o Discord como comandos de barra; no Slack eles vêm depois de `/hydor` (`/hydor new`, e `/hydor` com outras palavras é uma mensagem para a sessão); no Discord e no Slack, `!new`, `!as`, `!status` e os demais também funcionam digitados como mensagem.
- **Avisos**: com a linha **Avisos de todas as sessões** ativada, como vem por padrão a menos que você a desative, toda sessão que termina, falha ou precisa de você avisa nos seus chats, não só as que um chat começou.

Figurinhas, enquetes e localizações não chegam aos agentes: o chat pede palavras, fotos, arquivos ou mensagens de voz.

## Acessar o app de outro dispositivo

De fábrica, o app responde apenas no computador em que ele roda (porta 8790 de `127.0.0.1`). Qualquer pessoa que consiga acessá-lo e saiba a senha (um navegador precisa de uma; a janela do próprio app de desktop não) pode executar qualquer comando como o seu usuário nesse computador, então trate o acesso a ele como o acesso por SSH ao computador. Para usá-lo no celular ou em outro computador, coloque HTTPS na frente dele em vez de abrir a porta para a rede. O jeito mais simples já vem embutido: [Usar no celular com o Tailscale](/guide/devices#use-it-on-your-phone-with-tailscale), abaixo. O HTTPS também é o que os celulares exigem para instalar o app e receber notificações push.

### Usar no celular com o Tailscale

O Tailscale é um app gratuito que liga os seus próprios dispositivos em uma rede privada só sua, chamada de tailnet. [Configurações → App → Usar no celular](/settings?s=phone) publica o Hydor nessa rede, em um endereço como `https://laptop.tail1234.ts.net`. Somente celulares e computadores conectados à sua conta do Tailscale podem abrir esse endereço, nunca a internet pública, e um navegador ali ainda precisa entrar com a senha do app. Ele nunca ativa o Tailscale Funnel, que tornaria o app público.

1. Instale o Tailscale neste computador e entre na sua conta ([tailscale.com/download](https://tailscale.com/download)). A linha **Tailscale neste computador** da seção avisa quando tudo está pronto ("Signed in. This computer is laptop on you@example.com."). Até lá, ela diz o que falta (não instalado, não está em execução, sem login, desativado) com **Baixar o Tailscale** ou a única coisa a fazer, e **Verificar de novo**.
2. Pressione [**Servir nos meus dispositivos**](/settings?s=phone&find=Serve%20it%20on%20my%20devices). A linha **Endereço** mostra o endereço do app, com **Copiar** e **Abrir**. O app aceita esse endereço sozinho: não há nenhum arquivo para editar.
3. Instale o Tailscale também no celular, conectado à mesma conta.
4. Escaneie o QR code abaixo de [**Abrir no celular**](/settings?s=phone&find=Open%20it%20on%20your%20phone) com a câmera do celular (ou digite o endereço) e entre com a senha do app. No app de desktop, você escolhe uma antes: enquanto não há nenhuma, a seção diz “Seu celular entra com uma senha, e ainda não há nenhuma. Este app não precisa de senha.” com **Escolher uma senha…**, que abre [Configurações → App → Senha](/settings?s=security&find=Choose%20a%20password) (veja [Alterar sua senha](/guide/app#change-your-password)). Escolha antes de escanear o código; um celular que abrir o endereço primeiro é avisado para escolher uma no app.
5. O celular abre em **Usar no celular**, com **Neste celular**: **Adicionar à Tela de Início** (no iPhone, no Safari: Compartilhar → **Adicionar à Tela de Início**, o que as notificações exigem nele; no Android, **Instalar**, ou o menu do Chrome → **Instalar app**), depois **Notificar este dispositivo** e **Enviar um teste**, que envia uma notificação somente a esse celular.

**Parar de servir** tira o app da sua tailnet de novo. Ele desfaz exatamente o que **Servir nos meus dispositivos** fez: o único endereço que publicou e o endereço que adicionou aos aceitos pelo app. Qualquer outra coisa que você sirva com o Tailscale continua como estava. Se você já tinha servido o app com o Tailscale manualmente, a seção mostra isso ("Set up outside this page, with Tailscale itself"), e **Parar de servir** também desativa esse serviço.

Enquanto o app está sendo servido, os links que ele fornece começam com esse endereço, então também abrem no celular: o **Abrir no Hydor** de uma sessão em um app de chat e os links que os agentes dão para sessões e páginas mantidas. Se `ALLOWED_ORIGINS` indicar um endereço próprio (veja [Outras formas de acessar](/guide/devices#other-ways-to-reach-it)), os links continuam usando esse.

No terminal, `hydor machines phone` diz o mesmo e desenha o QR code; `hydor machines phone serve` e `hydor machines phone stop` fazem o resto (veja [O terminal](/guide/terminal)).

### Quando algo atrapalha

A seção diz o que aconteceu em uma frase, com a única coisa a fazer:

- **Serve and HTTPS certificates aren't turned on in your tailnet yet.** O Tailscale dá um link que ativa esses recursos: **Ativar** o abre (você entra no Tailscale e confirma uma vez), depois **Tentar de novo**.
- **On Linux, Tailscale lets only its operator change what it serves.** Execute o comando mostrado, uma vez, em um terminal (`sudo tailscale set --operator=$USER`, com o seu nome de usuário), depois **Tentar de novo**.
- **Something else is already published at the address.** O Hydor nunca o substitui: **Serve on port 8443** publica o app em `https://laptop.tail1234.ts.net:8443`.
- **Funnel is on for this address.** O Tailscale Funnel foi ativado manualmente, então qualquer pessoa na internet pode acessá-lo: a seção avisa isso, com o comando que o desativa.
- **HTTPS certificates are off in your tailnet.** **Ativar** abre as configurações de DNS do Tailscale, onde você ativa o MagicDNS e os certificados HTTPS.

### Outras formas de acessar

Se preferir configurar você mesmo, qualquer uma destas também funciona:

- **Tailscale manualmente**: neste computador, `tailscale serve --bg 8790` serve o app em `https://<machine>.<tailnet>.ts.net`, acessível apenas pelos seus próprios dispositivos.
- **Cloudflare Tunnel**: aponte um túnel para `http://localhost:8790`. O Cloudflare Access pode adicionar um segundo login na frente.
- **Seu próprio proxy reverso**, como o Caddy, enviando um nome de host seu para `127.0.0.1:8790`.

Se o proxy alterar o cabeçalho `Host`, informe ao app o endereço em que as pessoas o abrem: `ALLOWED_ORIGINS=https://agents.example.com`. Configurações como essa ficam em `~/.config/hydor.env` (um `NAME=value` por linha) para um app instalado como serviço, ou em `.env` para o Docker Compose; reinicie o app depois.

As prévias de servidores de desenvolvimento usam uma porta própria (8791); veja [Ver um servidor de desenvolvimento com a Prévia](/guide/files-git#look-at-a-dev-server-with-preview).

### A senha protege tudo

A senha protege o que um navegador consegue alcançar: um navegador, neste ou em outro computador, ou um celular, entra com ela. A janela do próprio app de desktop não precisa de senha: ela se conecta sozinha, por um canal privado entre o app e o servidor dele, então senhas erradas nunca a bloqueiam, e enquanto nenhuma senha estiver escolhida, nada consegue abrir o Hydor por um endereço da web. Um navegador continua conectado por 30 dias depois que você entra. As senhas erradas são contadas pelo endereço de onde vêm, na última hora:

- Depois de três, a página de login também mostra uma imagem com cinco caracteres para digitar em **Caracteres da imagem**, para que um programa não possa continuar tentando adivinhar. Errar a digitação não custa nada, e **Nova imagem** (a seta redonda ao lado) traz outra.
- Depois de dez, esse endereço não consegue entrar por uma hora, nem com a senha certa. A página diz quanto tempo falta.
- Depois de dez vindas de qualquer lugar, todos recebem a imagem; depois de sessenta, ninguém consegue entrar até a hora terminar.

Atrás de um dos proxies acima, o endereço contado é o do próprio visitante, como o proxy o repassa. Se você ficar bloqueado, entre a partir de outra rede (os dados móveis de um celular, por exemplo), espere, ou defina uma nova senha no app de desktop (ou, em uma cópia sem ele, no próprio computador), o que encerra todas as pausas. Veja [Alterar sua senha](/guide/app#change-your-password).

## Usar outras máquinas a partir de um só app

Se o Hydor roda em mais de uma máquina (um desktop, um servidor com GPU, um computador na nuvem), você pode usar todas a partir de uma delas. Cada máquina mantém as próprias sessões, arquivos, terminais, logins e configurações; o app que você abre mostra uma máquina por vez, e a barra lateral alterna entre elas.

Isso é configurado em [Configurações → App → Máquinas](/settings?s=machines). O grupo **Máquinas** (com **Adicionar uma máquina** ao lado do título) começa com esta máquina (“This server”, com a versão), seguida das que você adicionou, cada uma com:

- um ponto: verde quando ela responde, cinza enquanto conecta, vermelho quando não responde;
- como ela é alcançada (`ssh gpu-box` ou o endereço dela, ou **Pela própria conexão dele** para uma máquina que permite que esta a abra, veja [Permitir que uma máquina que você usa abra esta](#let-a-machine-you-use-open-this-one)) e como ela está: “Online”, “2 precisam de você · 1 em andamento”, “Conectando…” ou “Não alcançável” (com o motivo);
- **Abrir** (as páginas dela) e um menu **⋯** com **Editar** e **Remover**. Uma máquina que não responde também tem um botão **Tentar de novo agora**.

Abaixo, nas páginas desta própria máquina, **Máquinas que usam esta** lista as máquinas que têm esta em suas próprias Configurações → Máquinas e que estão conectadas agora: um notebook enquanto o Hydor roda nele, por exemplo. Cada uma aparece com o nome do token de acesso que usa aqui, com o nome do host e como ela está (“Conectada”, “Pedido enviado …”, “Disse agora não”). Esta máquina não consegue abri-las sozinha: **Pedir para abri-la** pede a uma delas que permita (veja [Pedir a uma máquina que permita que esta a abra](#ask-a-machine-to-let-this-one-open-it)).

### Adicionar uma máquina

1. **Na outra máquina**, instale o Hydor e crie um token de acesso para esta: em [Configurações → App → Máquinas](/settings?s=machines&find=Access%20from%20other%20machines) dela → **Novo token**, ou executando `node dist/server/cli.js access-token "my laptop"` na pasta do Hydor dela. Copie o token (ele começa com `acm_`).
2. **Aqui**, abra [Configurações → App → Máquinas](/settings?s=machines&find=Add%20a%20machine) e clique em **Adicionar uma máquina**.
3. Dê um **Nome** a ela (“GPU box”).
4. Em **Como alcançá-la**, escolha como esta máquina chega lá:
   - **Por SSH**, o mais simples: o **Host SSH** (um nome do seu `~/.ssh/config`, ou `user@host`) e **Porta dela**, a porta em que o Hydor escuta lá (8790). Esta máquina abre a conexão com as próprias chaves SSH, que precisam funcionar sem pedir senha. A outra máquina continua escutando apenas no próprio `127.0.0.1`: nada precisa ser aberto lá.
   - **Pelo endereço**, em uma rede privada, uma VPN como Tailscale ou WireGuard, ou atrás de HTTPS: por exemplo `http://100.64.0.5:8790`. O app de lá precisa escutar onde esta máquina o alcança (a configuração `HOST` dele).
5. Cole o **Token de acesso**.
6. Para alcançar esta máquina também a partir daquela, ative **Permitir que ela abra esta máquina também**: qualquer pessoa conectada àquela máquina poderá então usar esta como você usa aqui (veja [Permitir que uma máquina que você usa abra esta](#let-a-machine-you-use-open-this-one)). Fica desativado, a menos que você ative.
7. Clique em **Conectar**.

O app verifica se a máquina responde antes de guardá-la. Se não responder, a caixa de diálogo diz o motivo (“Could not use GPU box: …”) e nada é adicionado. Se a máquina for adicionada mas ainda não puder abrir esta (por exemplo, porque roda um Hydor mais antigo), uma mensagem explica o motivo, e você pode ativar isso depois, na linha dela.

### Alternar entre máquinas

Depois de adicionar uma máquina, uma linha com o nome da máquina atual aparece no topo da barra lateral, acima de **Nova sessão**. Clique nela para ver todas as máquinas com o estado de cada uma e uma marca na que está sendo mostrada; escolha uma para ir às páginas dela. **Adicionar ou alterar máquinas** abre Configurações → Máquinas.

Nas páginas de outra máquina, a linha fica destacada, para você saber onde está. A linha também informa o que aconteceu nas máquinas que você não está vendo, inclusive na sua própria quando você está nas páginas de outra:

- Um número em uma pílula colorida conta as sessões de lá que terminaram desde a última vez que você olhou essas máquinas. Passe o ponteiro sobre ele e aparece “3 finished on other machines”.
- Um ponto laranja significa que há sessões lá esperando por você.

“Desde a última vez que você olhou” funciona por máquina. Enquanto uma página mostra uma máquina, nada nela é contado. Quando você sai dela, as sessões que terminarem lá depois passam a contar, até você olhar lá de novo: abrindo uma delas, ou apenas alternando para essa máquina.

No menu, cada máquina tem uma linha como “2 terminaram · 1 precisa de você · 3 em andamento” (a da sua própria máquina também, enquanto você está em outra). Abaixo dela estão as sessões que terminaram lá, até três, cada uma com uma marca de verificação, ou um X se falhou, e a hora. Clique em uma para abrir aquela sessão na máquina dela. [Configurações → Máquinas](/settings?s=machines) mostra as mesmas linhas.

Enquanto uma máquina é atualizada, a linha dela diz “Atualizando · 45%”, ou a etapa em que está. Uma máquina reiniciando na nova versão diz “Reiniciando…”, com um ponto laranja pulsando, em vez de “Não alcançável”, e volta sozinha. Se uma máquina não responde por outro motivo, uma página diz “… não é alcançável” com **Tentar de novo**, um botão de volta para a sua própria máquina e **Configurações → Máquinas**.

Quando a barra lateral com a linha está oculta, o bloco **Sessões** na barra de ícones mostra um pequeno ponto: na cor de destaque quando algo terminou em outra máquina, laranja quando algo espera por você lá.

### Quando uma máquina tem um Hydor mais antigo

O app que você abre mostra as páginas de outra máquina na versão dele, seja qual for o Hydor que aquela máquina executa. Uma máquina com um Hydor mais antigo pode não ter o que as páginas dela precisam, e algumas podem parar de funcionar. Por isso, quando você escolhe uma máquina cujo Hydor é mais antigo que o deste app, aparece primeiro uma página: “… tem um Hydor mais antigo”. Ela informa as duas versões, que as páginas dela abrem aqui na versão deste app e que algumas podem parar de funcionar com uma versão mais antiga. Ela tem três botões:

- **Atualizar …** (com o nome da máquina) atualiza aquela máquina a partir daqui, como faz o botão **Atualizar agora** da linha de versão dela em [Configurações → App → Geral](/settings?s=general&find=Check%20now) (veja [Manter o app atualizado](/guide/app#keep-the-app-up-to-date)): uma cópia instalada pelo git, ou a imagem Docker, recebe a nova versão, compila e reinicia; um app desktop baixa a nova versão e reinicia nela. Se essa máquina já estiver baixando a nova versão por conta própria, ou já a tiver baixada e esperando (adiada com **Depois**, por exemplo), a página acompanha esse download, e o app dessa máquina reinicia na nova versão assim que ele estiver completo, sem esperar o aviso dele. Leva alguns minutos, e os agentes que trabalham lá continuam. A página mostra cada etapa (“Obtendo a nova versão”, “Instalando pacotes”, “Compilando”, “Reiniciando, esta página reconecta sozinha”) e, para uma cópia pelo git, quanto já foi feito: uma porcentagem, uma barra que se enche de água e uma linha como “Etapa 2 de 3 · faltam cerca de 2 min” (para um app desktop, quanto da nova versão já foi baixado, com uma barra). Uma máquina que ainda roda um Hydor mais antigo não consegue dizer em que ponto está, então a página estima a partir da etapa em que ela se encontra e do tempo que isso levou, e só mostra o tempo restante quando consegue; a linha da máquina mostra o mesmo “Atualizando · 45%” e abre as páginas dela sozinha quando ela voltar. Uma cópia pelo git ou Docker anterior à 0.78.0 não consegue se atualizar além do histórico reescrito do Hydor (“Not possible to fast-forward, aborting.”): a página diz isso, com o comando a executar uma vez naquela máquina (veja [Atualizar uma cópia mais antiga manualmente](/guide/app#update-an-older-copy-by-hand)).
- **Abrir mesmo assim** abre as páginas dela como estão. Esta aba do navegador não pergunta de novo para essa versão.
- **Abrir** seguido do nome da sua própria máquina volta para a sua máquina.

Quando não é possível atualizar a partir daqui, a página diz o motivo: um app desktop que não consegue se substituir onde está (“Move Hydor to your Applications folder to update it.”), uma cópia sem de onde se atualizar (“… não tem de onde se atualizar sozinha (não foi instalada pelo git com um upstream): atualize o Hydor lá, ou abra mesmo assim.”), uma atualização que falhou (“A atualização não funcionou: …”), uma que precisa reiniciar antes (“Ela tem a nova versão: reinicie o Hydor em … para usá-la.”), ou uma que já está tão nova quanto o lugar de onde se atualiza.

Se uma página de outra máquina não conseguir ser exibida, você vê “Esta página parou de funcionar” com o que deu errado, **Recarregar** e **Abrir** a sua própria máquina, em vez de uma janela vazia. A barra lateral continua, e ir para outra página tenta de novo. Em uma máquina com um Hydor mais antigo, a página oferece **Atualizar …** como acima; em uma máquina com um Hydor mais novo que este app, ela diz para atualizar este app e depois abrir a máquina de novo.

### O que funciona entre máquinas

- **Tudo nas páginas de uma máquina é dela**: as sessões, pastas e arquivos, o Git, os terminais, os logins dos agentes, os modelos e as configurações.
- **Algumas coisas sempre vêm da máquina em que você abriu o app**: sua senha e seu login, a lista de máquinas, as notificações, os temas que você criou, e o tour de boas-vindas e suas dicas.
- **Os avisos de todas as máquinas chegam até você.** Um aviso de outra máquina cita o nome dela, as notificações push chegam pela sua própria máquina, e a [Caixa de entrada](/guide/inbox) lista o que espera por você em todas as máquinas. A contagem da **Caixa de entrada** na barra de ícones as inclui. A linha da máquina na barra lateral também informa quais das outras máquinas têm sessões que terminaram desde a última vez que você olhou lá (veja [Alternar entre máquinas](#switch-between-machines)).
- **Projetos podem ir de uma máquina para outra**: copie um para outra máquina, mova-o para lá ou mantenha seus arquivos e sua memória sincronizados entre as máquinas que você escolher, pelo menu ⋯ do projeto → **Enviar para outra máquina…** (veja [Enviar um projeto para outra máquina](/guide/projects#send-a-project-to-another-machine)). Quando as duas máquinas já têm a pasta do projeto, em um NAS ou unidade de rede, os dois projetos podem ser vinculados com **Usar uma pasta compartilhada** sem copiar nenhum arquivo (veja [Usar uma pasta compartilhada](/guide/projects#use-a-shared-folder)). Nas páginas de uma máquina, um projeto também pode ir para uma máquina que a usa, enquanto ela está conectada (veja [Enviar para uma máquina que usa esta](/guide/projects#send-to-a-machine-that-uses-this-one)). As sessões dele ficam na máquina em que estavam.
- **Tarefas agendadas podem ir de uma máquina para outra**: pelo menu ⋯ da tarefa → **Mover para outra máquina…**, e a partir daí ela é executada somente lá (veja [Mover uma tarefa para outra máquina](/guide/tasks#move-a-task-to-another-machine)).
- **Habilidades, plugins e conexões podem ser mantidos iguais** em duas máquinas, os que você escolher (veja [Manter habilidades, plugins e conexões sincronizados](#keep-skills-plugins-and-connections-in-step)).
- **Links somente leitura** também funcionam para sessões em outras máquinas (veja [Compartilhar uma sessão com um link somente leitura](/guide/devices#share-a-session-with-a-read-only-link)).
- **Não funcionam em outras máquinas**: a Pré-visualização, que abre servidores de desenvolvimento apenas na máquina em que você abriu o app, e Conectar outros agentes, já que o servidor de cada máquina é alcançado no próprio endereço.
- Seu navegador lembra, para cada máquina separadamente, a pasta da página Arquivos, os arquivos abertos e o último terminal usado.

### Manter habilidades, plugins e conexões sincronizados

Habilidades que você escreveu, plugins, contas conectadas e servidores MCP pertencem cada um a uma máquina. Para ter os mesmos em duas máquinas sem adicioná-los duas vezes, mantenha-os em sincronia: você escolhe quais, e o Hydor os deixa iguais.

1. Abra [Configurações → Máquinas](/settings?s=machines), clique em **⋯** da máquina e escolha **Habilidades, plugins e conexões…**. Ele não aparece no menu da máquina cujas páginas estão abertas. Abre **Habilidades, plugins e conexões com *GPU box***.
2. A caixa de diálogo lista o que qualquer uma das máquinas tem, em grupos: **Habilidades**, **Plugins**, **Conexões** e **Servidores MCP** (um campo de busca aparece acima de 12 itens). Ao lado de cada um está onde ele fica: **Nas duas** (igual), **Nas duas, diferentes**, **Só aqui** (ou **Só em** o nome de uma máquina), e um interruptor, **Manter … em sincronia**. Ative para o que você quer igual.
3. O Hydor sincroniza tudo na hora. A linha diz “Sincronizando…” e depois “Em sincronia, há 2 min”. **Sincronizar agora**, na parte de baixo da caixa de diálogo (aparece quando algo é escolhido), faz uma nova rodada.

**O que é mantido igual e o que nunca é transferido:**

- **Habilidades**: as habilidades suas (**Seus** em [Habilidades](/guide/skills)) são mantidas iguais: o texto e todos os arquivos, até 200 arquivos e 4 MB. Se uma habilidade está ativada ou desativada fica por conta de cada máquina. As habilidades embutidas, as de um plugin e as de um projeto não estão na lista.
- **Plugins**: qual plugin é e a versão dele: um embutido pelo nome, um de um link do Git pelo link, um de um arquivo ou criado naquela máquina pelos arquivos. Se ele está ativado ou desativado fica por conta de cada máquina (um plugin novo em uma máquina começa ativado), assim como a configuração dele. Um plugin usado a partir de uma pasta nunca é sobrescrito na máquina dele.
- **Conexões**: qual conta está conectada e o que cada ferramenta dela pode fazer (**Ativada**, **Perguntar antes** ou **Desativada**). O login, as chaves, os dados que você informa para ela (uma pasta, uma conta) e se ela está ativada ficam por conta de cada máquina.
- **Servidores MCP**: como o servidor inicia, o comando e os argumentos ou o endereço, para o Claude Code, o Codex ou o Custom. Os valores das variáveis e dos cabeçalhos ficam em cada máquina e nunca são transferidos, assim como se ele está ativado.

Uma conta que precisa de login, chave ou algum dado é conectada à mão em cada máquina: a linha diz “Entre nele lá” ou “Conecte-o lá: ele usa dados que você informa em cada máquina”, e quando ela está conectada nas duas, as escolhas de ferramentas a acompanham. Um servidor MCP cujo endereço ou argumentos contêm uma chave também é adicionado à mão lá.

**Itens que contêm uma chave não são enviados.** Uma habilidade ou plugin com um arquivo que parece conter uma chave, um token ou uma senha diz “Contém algo que parece uma chave ou uma senha, por isso não é enviado: remova isso para mantê-lo sincronizado”, e um servidor MCP cujo endereço ou argumentos contêm uma diz para adicioná-lo à mão na outra máquina. Um item acima dos limites (um plugin acima de 40 MB, uma habilidade acima de 200 arquivos ou 4 MB) diz “Grande demais para manter em sincronia”. Cada um fica onde está e entra em sincronia quando estiver nas duas.

**O que ele espera.** Uma linha pode dizer, em âmbar, que algo precisa ser feito antes. Para um plugin, uma conexão ou um servidor MCP há **Abrir em** a máquina ou **Abrir aqui**, que leva à página onde isso se resolve: um login, um app que não está na lista de lá (“atualize o Hydor lá”), um programa que não está instalado (Claude Code, Codex) ou um plugin que ainda está sendo adicionado. A rodada tenta de novo sozinha. Uma rodada que falha aparece em vermelho, com o motivo.

**Quando as duas mudaram.** O Hydor lembra o que cada máquina tinha na última vez em que estavam em sincronia. O que mudou em uma máquina vai para a outra. Quando as duas mudaram, vale a mudança mais recente. Quando nada indica qual foi a mais recente, a linha diz “É diferente nas duas: altere em uma delas”. Uma habilidade substituída vai antes para a Lixeira, e a mudança fica no histórico dela (veja [Ler uma habilidade e seu histórico](/guide/skills#read-a-skill-and-its-history)), então a versão anterior pode ser recuperada.

**Remover nunca se espalha.** Se você remove um item em uma máquina, ele não é removido na outra: ele deixa de ser mantido em sincronia (depois de meio minuto), um aviso informa (““…” não é mais mantido em sincronia com GPU box”), e a outra máquina fica com ele. Escolha-o de novo para mantê-lo em sincronia; ele volta para a máquina que o perdeu. Um tipo de item que uma máquina não conseguiu listar por um momento não é tomado como removido.

**Quando acontece.** Quando você ativa o interruptor, quando clica em **Sincronizar agora**, alguns segundos depois de uma habilidade, plugin, conexão ou servidor MCP mudar em qualquer uma das máquinas, quando uma máquina volta a ficar online e a cada dez minutos. Funciona a partir da máquina em que você abriu o app, enquanto as duas máquinas estão ligadas; uma máquina desligada é sincronizada quando voltar. Cada máquina precisa de um Hydor que conheça esse recurso (“… usa o Hydor …: atualize-o lá para manter habilidades, plugins e conexões em sincronia com ele”).

Um agente pode mostrar o que cada máquina tem, e escolher e sincronizar itens para você; você confirma cada mudança (“Mantenha minha habilidade de escrita igual no notebook”).

### Alterar ou remover uma máquina

- **Editar** muda o nome, a forma de alcançá-la ou o token de acesso. Deixe o token vazio para manter o que ela já tem. Uma mudança na forma de alcançá-la é verificada de novo antes de ser mantida. Uma máquina que permite que esta a abra (“Pela própria conexão dele”) só tem o nome para alterar, já que nada mais está definido.
- **Remover** pergunta antes. As sessões da máquina continuam nela; este app deixa de mostrá-las. Para uma máquina que permite que esta a abra, a pergunta também diz que ela deixa de permitir a entrada desta máquina, então ativar a opção de novo lá é o caminho de volta (veja [Permitir que uma máquina que você usa abra esta](#let-a-machine-you-use-open-this-one)).

### Permitir que outras máquinas usem esta

No grupo **Acesso de outras máquinas** (nas páginas de outra máquina: **Acesso a** essa máquina), você cria os tokens que outras máquinas usam para alcançar esta. Outro Hydor com um desses tokens pode fazer tudo o que você faz aqui, inclusive executar comandos, então crie um para cada máquina que se conecta.

1. Clique em **Novo token** ao lado do título do grupo.
2. Diga **Qual máquina vai usá-lo?** (“Meu notebook”) e clique em **Criar token**.
3. Copie o token e cole nas Configurações → Máquinas da outra máquina. Ele só é mostrado agora.

Cada token mostra quando foi criado e quando foi usado pela última vez. **Revogar**, no menu **⋯** dele (depois de uma pergunta), corta o acesso daquela máquina na hora.

### Permitir que uma máquina que você usa abra esta

Às vezes esta máquina consegue alcançar outra, mas aquela não consegue alcançar esta: um notebook atrás de um roteador pode usar um servidor, enquanto o servidor não consegue chegar ao notebook. Nesse caso, o notebook pode permitir que o servidor o abra. É o caminho inverso de [Permitir que outras máquinas usem esta](#let-other-machines-use-this-one), e você não cria nem copia nenhum token.

Ative **na máquina que usa a outra** (o notebook), não no servidor. Nas [Configurações → App → Máquinas](/settings?s=machines) dela, sob a linha do servidor, ative **Permitir que ele abra esta máquina**. Ela pergunta antes: “Qualquer pessoa conectada ao servidor poderá então usar esta máquina como você usa aqui: as sessões, arquivos, terminais e projetos dela. Você pode desativar isso a qualquer momento.” Clique em **Permitir que ele abra esta máquina**. Desativar não pergunta. Você também pode ativar **Permitir que ela abra esta máquina também** ao adicionar o servidor lá (veja [Adicionar uma máquina](#add-a-machine)), ou começar pelo servidor e dizer sim no notebook (veja [Pedir a uma máquina que permita que esta a abra](#ask-a-machine-to-let-this-one-open-it)).

Depois de ativado, o servidor lista esta máquina nas próprias Configurações → Máquinas como qualquer outra, com o estado dela. A linha dela mostra **Pela própria conexão dele** onde as outras mostram o endereço ou o host `ssh`. A partir daí você pode:

- **Abrir** as páginas desta máquina e ver as sessões dela na linha de máquinas e no alternador;
- usar os terminais e os arquivos dela, como em qualquer outra máquina;
- enviar projetos nos dois sentidos: um projeto do servidor pode ir para esta máquina, e um projeto daqui pode ir para o servidor, a partir das páginas de qualquer uma das máquinas, como cópia, mudança ou mantido sincronizado. Um projeto mantido sincronizado continua sincronizado, seja qual for a máquina que mantém o vínculo.

A conexão sai desta máquina em direção ao servidor, então nada precisa ser aberto aqui: nem VPN, nem SSH, nem redirecionamento de portas. Ela funciona enquanto o Hydor roda nesta máquina e ela está ativa. Quando ela entra em repouso ou o Hydor para, o servidor mostra “Não conectada agora: abra o Hydor nela”, e a conexão volta sozinha quando esta máquina estiver ativa de novo.

Para interromper, desative **Permitir que ele abra esta máquina** nesta máquina ou revogue o token dela: nas Configurações → Máquinas desta máquina, em **Acesso de outras máquinas**, o token tem o nome do servidor, com “(para abrir esta máquina)”, e **Revogar** corta o acesso. De qualquer forma, o efeito é imediato: o servidor deixa de abrir esta máquina, e esta máquina deixa de permitir a entrada do servidor.

Remover esta máquina no servidor (menu **⋯** dela → **Remover**) também faz esta máquina deixar de permitir a entrada do servidor. Isso pergunta antes e avisa: “Esta máquina deixa de abri-la, e ela deixa de permitir a entrada desta máquina.” Você pode ativar a opção de novo aqui a qualquer momento.

As duas máquinas precisam do Hydor 0.123.0 ou mais novo. Se o servidor for mais antigo, ativar a opção diz “… roda o Hydor …: atualize-o lá primeiro”, e nada muda.

### Pedir a uma máquina que permita que esta a abra

Nas páginas do servidor (abertas em um navegador no endereço dele, por exemplo), você pode pedir a um notebook que usa o servidor que permita que o servidor o abra, e depois dizer sim no notebook. Você não precisa procurar antes a opção nas configurações do notebook.

1. Abra [Configurações → App → Máquinas](/settings?s=machines&find=Machines%20that%20use%20this%20one). Em **Máquinas que usam esta**, encontre o notebook. Ele aparece na lista enquanto o Hydor roda nele, com o nome do token de acesso que usa aqui (“Meu notebook”) e o nome do host.
2. Clique em **Pedir para abri-la**. A linha dele passa a dizer “Pedido enviado agora há pouco: diga sim em Meu notebook”.
3. No notebook, uma pergunta aparece no Hydor: “… pede para abrir esta máquina”, com o que isso significa. Clique em **Permitir que ele abra esta máquina** ou em **Agora não**. O notebook também mostra uma notificação, para você ver a pergunta quando a janela do Hydor estiver fechada. Se você fechar a pergunta, ela fica esperando nas [Configurações → App → Máquinas](/settings?s=machines) do notebook, sob a linha do servidor, com os mesmos dois botões.

Quando o notebook disser sim, ele passa a estar nas **Máquinas** do servidor como qualquer outra, alcançado **Pela própria conexão dele**, e você pode abrir as páginas dele a partir do servidor. Se ele disser agora não, a linha no servidor diz “Disse agora não”, e **Pedir de novo** pergunta mais uma vez.

Para receber o pedido, o notebook precisa estar conectado: com o Hydor rodando e o notebook ativo. As duas máquinas precisam do Hydor 0.126.0 ou mais novo. Um notebook com um Hydor mais antigo não tem **Pedir para abri-la**: a linha dele diz para ativar **Permitir que ele abra esta máquina** lá, ou para atualizar o Hydor lá.

## Executar uma sessão na nuvem

Uma sessão pode rodar em uma máquina só dela em um provedor de nuvem em vez deste computador: **Executa em** → **Na nuvem** na página inicial. O Hydor inicia uma caixa em um provedor do qual você tem uma chave, instala o Hydor nela, conecta-a como uma das suas máquinas, copia a pasta e inicia a sessão. Depois que a sessão fica inativa por um tempo, o Hydor traz as alterações de volta como um branch ou um patch e remove a caixa. Você vê o preço por hora antes de qualquer coisa começar, e as horas da caixa contam para os seus [orçamentos](/settings?s=usage).

Três provedores são oferecidos:

- **Hetzner Cloud**: um servidor Linux simples, barato para trabalho que não precisa de placa de vídeo, cobrado por hora iniciada, em euros. O Hydor cria uma chave SSH só para essa caixa e a acessa por SSH.
- **Modal**: um sandbox com GPU quando você escolhe uma (de uma T4 a uma H100), cobrado por segundo, 24 horas no máximo.
- **E2B**: um sandbox que inicia em cerca de um segundo, cobrado por segundo, 24 horas no máximo (uma hora no plano gratuito do E2B).

### Adicionar a chave de um provedor

Abra [Configurações → Recursos → Nuvem](/settings?s=cloud&find=Hetzner%20Cloud) e clique em **Adicionar chave** ao lado do provedor. O cartão de chaves diz onde obtê-la: um token de API do Hetzner Cloud com Read & Write, um id de token e um segredo do Modal, ou uma chave de API do E2B. A chave fica no cofre, só para o servidor do Hydor: nenhum agente pode usá-la ou vê-la, e ela nunca vai para uma caixa. Sem chave, nada é oferecido para esse provedor. Ao lado de um provedor com chave, o menu **⋯** tem **Substituir chave** e **Esquecer chave**; para o Hetzner, **Local** escolhe onde os servidores dele são criados.

### Iniciar uma sessão na nuvem

1. Na página inicial, abra **Executa em** e escolha **Na nuvem**, em **Onde executa**.
2. Escolha o provedor e um tamanho. Cada tamanho mostra o preço por hora. **Usar** guarda a escolha, e **Executa em** mostra uma nuvem ao lado do programa.
3. Escreva sua mensagem e pressione **Início**. Um diálogo mostra de novo o preço por hora, quando a caixa é removida, o que é enviado (o branch de um repositório no último commit, ou a pasta), como as alterações voltam e se o agente da caixa entra a partir daqui. Nada começa até você clicar em **Iniciar a caixa**.
4. O diálogo acompanha as etapas: iniciar a caixa, instalar o Hydor nela, conectá-la como máquina, copiar a pasta e iniciar a sessão. Então a sessão abre na caixa, como em qualquer uma das suas [outras máquinas](#use-other-machines-from-one-app).

A primeira caixa de cada versão do Hydor leva vários minutos enquanto o Hydor é instalado; no Modal e no E2B, as caixas seguintes iniciam a partir do que foi construído então. Você pode fechar o diálogo: a caixa continua iniciando, e Configurações → Nuvem a mostra. **Parar e remover** a cancela.

O que não tem commit em um repositório fica aqui (o diálogo diz quantos arquivos): faça o commit antes para enviá-lo. Uma pasta maior que 300 MB, sem contar `node_modules` e afins, não é enviada, e os arquivos anexados também ficam aqui. Quando **Fazer o agente da caixa entrar a partir daqui** está ativado, o Claude Code na caixa recebe sua chave de API de [Configurações → Agentes → Contas](/settings?s=accounts), e o Custom sua chave do OpenRouter; caso contrário, você entra na caixa, nas Configurações dela. Um plano do Claude ou do ChatGPT fica neste computador.

### Quando a caixa vai embora, e o que volta

Uma caixa é removida, depois que as alterações dela voltam:

- quando a sessão dela fica inativa pelo tempo definido em **Remover uma caixa quando a sessão estiver inativa por** (30 minutos, a menos que você mude);
- quando você exclui a sessão dela, ou tira a máquina dela de Configurações → Máquinas;
- dez minutos antes de o provedor encerrá-la (as 24 horas do Modal e do E2B);
- quando você mesmo a remove, em **Caixas em execução**: **⋯** → **Trazer as alterações de volta e remover a caixa**, ou **Remover sem as alterações**.

Uma caixa que não consegue iniciar é removida na hora, e uma notificação diz por quê. Quando o Hydor inicia, ele remove qualquer caixa em um provedor que ele criou e não conhece mais, para que nenhuma caixa fique rodando por engano. A chave SSH criada para uma caixa do Hetzner é excluída com ela.

O que o agente deixou sem commit na caixa recebe um commit lá primeiro. Os novos commits de um repositório voltam como um branch próprio no repositório daqui, com o nome `cloud/` e o nome da caixa: seus arquivos e seu branch atual não mudam, e você faz o merge do branch quando quiser. Uma pasta que não é um repositório volta como um patch: **Baixar o patch** na linha da caixa em **Caixas removidas**. **Trazer as alterações de volta agora** faz o mesmo enquanto a caixa continua rodando.

### Quanto custa

**Caixas em execução** mostra o tamanho de cada caixa, o preço por hora, o custo até agora e há quanto tempo a sessão dela está inativa; **Caixas removidas** guarda as últimas 40, com quanto cada uma custou e por que foi removida. As horas de cada caixa contam para seus orçamentos diário e mensal pelo preço com que ela iniciou, e nenhuma caixa inicia enquanto um orçamento estiver esgotado. O Hetzner cobra em euros: **Um euro em dólares** define a taxa com que os preços dele são mostrados e contados.

## Compartilhar uma sessão com um link somente leitura

Um link somente leitura permite que alguém sem a sua senha acompanhe uma sessão em tempo real. Abra o menu da sessão (⋯) → **Compartilhar um link somente leitura**. Para compartilhar um projeto inteiro com alguém (seus documentos, sessões, execuções e lista de leitura, com comentários em nome da pessoa), veja [Compartilhar um projeto com pessoas](/guide/projects#share-a-project-with-people); para compartilhar um item guardado (um documento, uma página, uma imagem, um vídeo…) para comentar ou editar, veja [Compartilhar com pessoas](/guide/library#share-with-people).

1. Em **Vale por**, escolha **Um dia**, **Uma semana**, **Um mês** ou **Até ser desativado**.
2. Clique em **Criar um link**.
3. Copie o link e envie. Ele é mostrado uma única vez; você pode criar outro a qualquer momento.

**Links ativos agora** lista os links em uso da sessão, cada um com a data em que foi criado, quando termina (“sem fim” para os que valem até ser desativados) e quantas vezes foi aberto, e quando foi a última vez. **Desativar** (a lixeira) interrompe um link na hora.

### O que a pessoa vê

O link abre apenas a sessão, sem a barra lateral e sem nada para digitar. Ele mostra o título da sessão, qual agente trabalha nela, “somente leitura, compartilhado do Hydor” e “trabalhando agora” enquanto o agente trabalha. Abaixo fica a conversa: suas mensagens, as respostas do agente, os passos dele pelo nome (com as linhas que cada alteração de arquivo adicionou e removeu, e as próprias alterações a um clique de distância) e as páginas que o agente mostrou. A conversa se atualiza sozinha, a cada poucos segundos enquanto o agente trabalha.

A pessoa não vê a saída de comandos, o raciocínio do agente, as imagens que você anexou (apenas que havia algumas) nem qualquer outra parte do app, e não pode digitar nem alterar nada. Um link que expirou ou foi desativado mostra “Este link expirou ou foi desativado”.

## Conectar outros agentes a este app

Agentes que rodam em outro lugar (o Claude Code no seu notebook, o Codex, o Cursor ou qualquer cliente que fale MCP, o protocolo que os agentes usam para chamar ferramentas) podem listar, ler, começar e orientar sessões nesta máquina pelo servidor MCP do próprio app. Cada um precisa de um token, criado em [Configurações → App → Conectar outros agentes](/settings?s=connect). Um agente com um token pode começar e orientar sessões aqui, como você faz.

1. Clique em [**Novo token**](/settings?s=connect&find=New%20token), ao lado do título do grupo **Tokens**.
2. Em **Dê um nome conforme o destino**, digite algo como “Claude Code no meu notebook” e clique em **Criar token**.
3. Copie agora o que você precisar (não será mostrado de novo):
   - **Token**: o token em si.
   - **Claude Code**: um comando que adiciona o servidor, `claude mcp add --transport http hydor <address>/mcp --header "Authorization: Bearer <token>"`.
   - **Codex**: linhas para o `~/.codex/config.toml`, com o token na variável de ambiente `HYDOR_TOKEN`.
   - **Outros clientes (JSON)**: a entrada de servidor MCP usual.

O endereço é o que o seu navegador tem aberto, então um agente em outra máquina precisa alcançar o app do mesmo jeito que o seu navegador (veja [Acessar o app de outro dispositivo](/guide/devices#reach-the-app-from-another-device)).

A lista **Tokens** mostra o nome de cada token, quando foi criado e quando foi usado pela última vez. Crie um para cada agente ou máquina, para poder **Revogar** um de cada vez (no menu **⋯** do token); revogar corta o acesso daquele agente na hora.

### O que eles podem fazer

A linha [**O que eles podem fazer**](/settings?s=connect&find=What%20they%20can%20do), abaixo dos tokens, tem um (i) que lista as ferramentas que um agente com token recebe:

- **list_sessions** e **read_session**: encontrar uma sessão e se atualizar sobre ela (suas mensagens e seus passos pelo nome).
- **start_session**: uma nova sessão do Claude Code ou do Codex com uma primeira mensagem, em qualquer pasta, opcionalmente em um worktree próprio. Ela responde com um link que você pode abrir.
- **send_message**: orientar uma sessão. Se o agente estiver ocupado, a mensagem espera na fila da sessão até o fim do turno.
- **list_models**: os modelos que uma nova sessão pode usar.

Os apps que você oferece a outros agentes (a chave **Oferecer a outros agentes** do app, veja [Apps](/guide/apps)) também aparecem como ferramentas e executam o app com os campos do formulário dele.

As sessões começadas neste app não precisam de nada disso. A seção aparece apenas na máquina em que você abriu o app, não nas páginas de outras máquinas.

## Adicionar uma conta do GitHub ou do Gitea

Os pull requests são abertos com uma conta em [Configurações → App → Controle de versão](/settings?s=scm). Cada conta cobre os repositórios do seu servidor: GitHub, um servidor GitHub Enterprise ou um servidor Gitea. O push em si usa a configuração de git deste computador (suas chaves SSH ou credenciais salvas); a conta serve para abrir o pull request e acompanhar as verificações dele.

1. Clique em [**Adicionar uma conta**](/settings?s=scm&find=Add%20an%20account), ao lado do título do grupo **Contas**. Uma janela se abre.
2. Escolha **GitHub** ou **Gitea**.
3. Para o GitHub: se a CLI do GitHub neste computador estiver conectada, **Usar o login dela** adiciona a conta com um clique e pronto. Caso contrário, cole um **Token de acesso**: um token de acesso refinado com Pull requests (leitura e escrita), Contents (leitura) e Commit statuses (leitura) nos seus repositórios (**Criar um** abre a página no GitHub). Preencha o **Endereço do servidor** apenas para o GitHub Enterprise.
4. Para o Gitea: o **Endereço do servidor** (`https://gitea.example.com`) e um **Token de acesso** criado no Gitea em Settings → Applications → Generate token, com leitura e escrita de repositórios.
5. Clique em **Adicionar**. O app confere o token perguntando ao servidor a quem ele pertence e, em seguida, lista a conta com esse nome de usuário.

Uma segunda conta para o mesmo servidor substitui a primeira. Cada conta é uma linha com o nome de usuário, o servidor e “pela CLI do GitHub”, quando for o caso. O menu **⋯** dela tem **Abrir o servidor** e **Remover**, que pergunta antes: os pull requests já vinculados a sessões continuam vinculados, mas o estado deles deixa de ser atualizado.

Como os pull requests são abertos e acompanhados: [Abrir um pull request a partir de uma sessão](/guide/files-git#open-a-pull-request-from-a-session).

## Peça a um agente

- “Deixe este app acessível pelo meu celular com o Tailscale.”
- “Qual é o endereço deste app na minha tailnet? Há algo impedindo meu celular de abri-lo?”
- “Pare de servir o app na minha tailnet.”
- “Meu celular pede uma senha que eu nunca escolhi. O que faço?” (no app de desktop, escolha uma em Configurações → App → Senha)
- “Crie um link somente leitura para esta sessão que valha por uma semana.”
- “Desative todos os links de compartilhamento desta sessão.”
- “Quais das minhas máquinas estão offline? Tente reconectá-las.”
- “Mantenha meu projeto Tese em sincronia com o laptop e a estação de trabalho.”
- “Renomeie a máquina chamada gpu-box para Studio GPU.”
- “Mantenha minhas habilidades próprias, a conexão do GitHub e o plugin docker iguais na GPU box.”
- “O que é diferente entre as habilidades desta máquina e as do notebook?”
- “Deixe meu servidor doméstico abrir este notebook, para que eu use as sessões e os arquivos dele de lá.”
- “Peça ao meu notebook para permitir que este servidor o abra.”
- “Quais máquinas usam esta agora, e meu notebook respondeu quando pedi para abri-lo?”
- “Quais das minhas máquinas podem abrir esta pela própria conexão, e elas estão conectadas agora?”
- “Pare de deixar meu servidor doméstico abrir esta máquina.”
- “Quais sessões terminaram nas minhas outras máquinas enquanto eu estava fora?”
- “Quais caixas na nuvem estão em execução, e quanto custaram até agora?”
- “Traga de volta as alterações da minha caixa na nuvem e remova-a.”
- “Remova as caixas na nuvem após 15 minutos de inatividade em vez de 30.”
- “Liste os tokens que outros agentes usam para acessar este app e revogue o chamado notebook antigo.”
- “Adicione minha conta do GitHub usando o login da CLI do GitHub.”
- “Envie aos meus chats do Telegram, Discord e Slack os avisos de todas as sessões, não só das que eles começaram.”
- “Quais chats estão vinculados a este app, em cada app de chat?”
- “Faça as novas sessões do meu chat do Discord usarem o Codex.”
- “Faça as novas sessões do meu chat do Telegram começarem como meu agente Contador.”
- “Desconecte o app do Slack.”
