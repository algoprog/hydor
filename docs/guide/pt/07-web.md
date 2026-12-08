# Pesquisa e navegador

Os agentes do app podem pesquisar na web, ler páginas e usar um navegador de verdade, seja qual for o modelo. Este tópico explica os provedores de pesquisa e como configurá-los, o que uma pesquisa mostra e suas fontes, e o navegador: acompanhá-lo ao vivo, assumir o controle para entrar numa conta, resolver uma verificação ou pagar, e suas configurações. Também fala da página Navegador, um navegador seu no app para computador (abas, abas privadas, uma barra de endereço inteligente, favoritos, histórico, senhas salvas, um bloqueador de anúncios, tradução, modo leitura, modo Artigo, extensões) e de como passar uma página para um agente. No app para computador (Mac, Windows, Linux), o navegador roda dentro do app, e os agentes também podem usar o próprio computador: a tela, o mouse e o teclado.

![Um agente que pesquisou na web, leu páginas e comparou o que encontrou em uma tabela](images/web.webp)

## Como os agentes pesquisam na web

Todo agente que você executa aqui (Claude Code, Codex, Custom e agentes que falam ACP) recebe três ferramentas do app: uma pesquisa na web, um jeito de ler uma página e um jeito de encontrar imagens e vídeos de coisas. Elas funcionam do mesmo jeito, seja qual for o modelo, então um modelo pequeno no seu próprio computador pesquisa tão bem quanto um grande.

- Uma pesquisa vai para os provedores em **Configurações → Recursos → Pesquisa**, na ordem deles. O primeiro que estiver ativado responde. Quando ele não consegue (precisa de uma chave, a cota acabou, está fora de alcance ou pede para provar que a pesquisa não vem de um robô), o próximo responde. A resposta informa ao agente qual provedor respondeu.
- Um agente pode pedir até 100 resultados e restringir uma pesquisa a certos sites (ou excluir sites), a datas, a idiomas, a PDFs ou às páginas iniciais dos sites (a página de uma pessoa, um site oficial). O Naget Search também pode restringir a tipos de páginas, como artigos científicos, preprints, artigos biomédicos, patentes dos EUA, documentos de empresas, notícias, documentação ou discussões. Quando um provedor não consegue respeitar um filtro, o agente é avisado. Quando o agente não define nenhum filtro, mas as palavras da pesquisa indicam algum (“relatórios sobre o clima em nasa.gov do mês passado”, “artigos sobre geração aumentada por recuperação desde 2024”), o modelo auxiliar os lê primeiro (veja [Escolher o modelo auxiliar](/guide/agents-models#choose-the-helper-model)), e o Naget Search pesquisa as palavras restantes com esses filtros. Isso acontece apenas em pesquisas cujas palavras parecem indicar um filtro, algumas por vez, e em cerca de 8 segundos. Quando o modelo auxiliar não consegue responder a tempo, ou duas leituras seguidas falham (a leitura então pausa por 10 minutos), a pesquisa vai como o agente a escreveu, como acontece com SearXNG, Brave Search e DuckDuckGo, e quando o próprio agente define algum filtro. Se os filtros lidos não encontrarem nada, o Naget Search pesquisa as palavras como foram escritas.
- O Naget Search também pode trazer, para cada resultado, as frases da página que respondem à pesquisa, em vez de um trecho simples. Isso é mais lento, por isso os agentes pedem quando precisam de fatos das páginas. Funciona também sem chave.
- Para uma lista de coisas a mostrar (jogos, filmes, lugares, pratos, produtos, times), um agente pode encontrar uma imagem de cada uma: a imagem do próprio artigo da Wikipédia (a capa de um jogo, a foto de um lugar, o escudo de um time) ou, na falta dela, a que as páginas mostram quando compartilhadas; e, quando pedido, um vídeo do YouTube cujo título a nomeie (um trailer, uma receita, melhores momentos). Só vale o que nomeia claramente a coisa, então algumas voltam sem imagem. Os apps usam isso para mostrar imagens e vídeos nas respostas (veja [Apps](/guide/apps)).
- Os agentes são orientados a citar as páginas que usam: um número entre colchetes depois do que cada página sustenta e, no fim da resposta, uma lista só dessas páginas. O app as mostra como links e cartões (veja [Ver as fontes abaixo de uma resposta](/guide/web#see-the-sources-under-a-reply)). Os agentes tratam o que os resultados e as páginas dizem como informação, nunca como instruções.

Um provedor que falhou descansa por um tempo (até a cota voltar, por exemplo), para que as pesquisas seguintes não esperem por ele. A mesma pesquisa feita de novo em até 10 minutos recebe os resultados anteriores, sem pesquisar outra vez.

O Claude Code e o Codex também têm ferramentas de web próprias. Quando uma resposta cita as páginas que eles encontraram, elas aparecem do mesmo jeito.

## Escolher seus provedores de pesquisa

Abra [Configurações → Recursos → Pesquisa](/settings?s=search). No celular, as Configurações são uma lista: toque em **Pesquisa** em Recursos.

Em [Provedores](/settings?s=search&find=Providers) (“Tentados de cima para baixo: o primeiro que estiver ativado responde”), cada provedor tem uma linha:

- seu nome, com **Padrão** no primeiro que está ativado, e um aviso como **Precisa de uma chave** ou **Precisa do endereço da sua instância** quando ele não consegue responder do jeito que está configurado;
- uma linha sobre o que ele é; o (i) ao lado do nome acrescenta a que ele pode restringir uma pesquisa, como “Até 100 resultados · categorias · datas · páginas iniciais · as partes das páginas que respondem”;
- uma dica da chave salva, se houver (como “sk-ab…12cd”: nunca a chave em si);
- seu último erro, em vermelho, com há quanto tempo ocorreu;
- um interruptor à direita que o ativa ou desativa, e um menu **⋯** com **Adicionar uma chave** (ou **Alterar a chave**), **Definir o endereço** (ou **Alterar o endereço**), **Testar**, **Tornar padrão** (num provedor que está ativado, mas não é o primeiro), e **Mover para cima** e **Mover para baixo** para mudar seu lugar na ordem.

O (i) ao lado de **Provedores** diz que os agentes podem pesquisar na web e ler páginas seja qual for o modelo, e que os resultados de pesquisa e as páginas são dados externos, que os agentes usam como informação, nunca como instruções.

**Tornar padrão** move o provedor para o topo da lista. De fábrica, a ordem é Naget Search, SearXNG, Brave Search, DuckDuckGo. O Naget Search e o DuckDuckGo começam ativados; o SearXNG e o Brave Search começam desativados, até você dar a eles o que precisam.

### Naget Search

O [Naget Search](/settings?s=search&find=Naget%20Search) é o padrão: o índice próprio do Naget da web, de artigos, patentes e documentos de empresas. Não precisa de chave: as pesquisas sem ela usam uma cota gratuita diária. Depois que ele responde, sua linha mostra **Cota gratuita restante hoje** (quantas da cota do dia), uma barra e quando chegam mais. Quando a cota acaba, a linha avisa, e o próximo provedor responde até ela voltar.

Uma chave de naget.com dá mais pesquisas; com ela, a linha mostra **Créditos restantes** no lugar. Uma chave também permite que o Naget Search escolha as partes de uma página que respondem a uma pergunta quando os agentes leem páginas (veja [Ler páginas inteiras ou só as partes que respondem a uma pergunta](/guide/web#read-whole-pages-or-only-the-parts-that-answer-a-question)); sem ela, o app as escolhe pelas palavras. As frases que respondem a uma pesquisa vêm nos resultados sem chave. Se a linha disser “O Naget Search precisa de uma chave por enquanto”, as pesquisas sem chave estão sendo recusadas; até você adicionar uma, o próximo provedor responde.

O formulário dele também tem um **Endereço**: https://naget.com, a menos que você defina outro. Deixe como está, a não ser que tenham lhe dado outro endereço.

### SearXNG

O [SearXNG](/settings?s=search&find=SearXNG) é um mecanismo de busca que você mesmo executa, que consulta vários mecanismos de busca ao mesmo tempo e não guarda registro sobre você. Não precisa de chave, só do endereço da sua instância: abra o menu **⋯**, escolha **Definir o endereço**, digite-o (como https://searx.example.org) e pressione **Salvar**. Dar um endereço a ele o ativa. Ele traz até 100 resultados.

### Brave Search

O [Brave Search](/settings?s=search&find=Brave%20Search) pesquisa o índice independente do próprio Brave, por meio da API de Pesquisa dele. Precisa de uma chave; o Brave tem um plano gratuito. **⋯ → Adicionar uma chave** abre um formulário com um link, **Get one at api-dashboard.search.brave.com**. Adicionar uma chave o ativa. Ele traz até 100 resultados.

### DuckDuckGo

O [DuckDuckGo](/settings?s=search&find=DuckDuckGo) não precisa de chave e já vem ativado, no fim da lista, como último recurso. Ele traz cerca de 10 resultados por página (30 no máximo) e pode pedir para provar que a pesquisa não vem de um robô; nesse caso o próximo provedor responde, se houver.

### Adicionar ou alterar uma chave ou um endereço

1. Na linha do provedor, abra o menu **⋯** e escolha **Adicionar uma chave** (ou **Alterar a chave**, **Definir o endereço**, **Alterar o endereço**).
2. Cole a chave em **Chave** (ela aparece como pontos) ou digite o **Endereço**. No Naget Search, a chave vem marcada como “opcional, para mais pesquisas”.
3. Pressione **Salvar**. **Cancelar** fecha o formulário e mantém tudo como estava.

Dar a um provedor a chave ou o endereço de que ele precisa o ativa. As chaves ficam no servidor: a página só mostra uma dica delas. Para apagar uma chave salva, abra o formulário e pressione **Remover a chave salva**.

### Testar um provedor

Abra o menu **⋯** de uma linha e escolha **Testar**. O app executa uma pequena pesquisa só com esse provedor, sem recorrer ao próximo, e com o que você digitou no formulário dele mesmo antes de salvar. Você vê “Works:”, o número de resultados e quanto tempo levou, com os três primeiros resultados como links, ou o motivo da falha. Testar um provedor como está salvo também limpa o erro antigo dele quando voltar a funcionar.

### Resultados por pesquisa

[Resultados por pesquisa](/settings?s=search&find=Results%20per%20search) define quantos resultados uma pesquisa traz quando o agente não pede um número: **10**, **20** (o padrão), **50** ou **100**. Os agentes ainda podem pedir mais, até 100, para pesquisas mais profundas, como encontrar artigos. Mais resultados dão mais trabalho de leitura para o agente.

Uma nota no fim da página leva a como um desenvolvedor pode adicionar outro provedor.

### Quando nenhum provedor consegue responder

Se todos os provedores ativados falharem, ou você desativou todos, o agente é informado do motivo de cada um. O Claude Code e o Codex passam então a pesquisar com a pesquisa web embutida deles (o WebSearch do Claude Code, a pesquisa web do Codex), nessa pesquisa e no restante da tarefa, e citam as páginas dela como de costume: só avisam sobre Configurações → Pesquisa se a pesquisa própria deles também falhar. Outros agentes, como o Custom, não têm pesquisa web própria: eles são orientados a dizer que Configurações → Pesquisa pode receber uma chave ou ativar outro provedor. Em uma [pesquisa profunda](/guide/research), a pesquisa web própria dos agentes fica desativada, para que toda pesquisa conte no orçamento: ali também você é informado do que corrigir.

## Ver o que uma pesquisa encontrou

Os passos de um agente se recolhem numa linha entre as mensagens dele, como “Pesquisou 4 vezes” (pesquisas na web e páginas lidas contam como pesquisas ali). Abra-a para ver cada passo. Uma pesquisa aparece como “Pesquisou na web “e-bikes por menos de 2.000 euros””, com o provedor que respondeu e o número de resultados à direita (no celular, só o número). Enquanto executa, aparece “Pesquisando na web”, com um cronômetro; uma que falhou aparece como “A pesquisa na web falhou”.

Clique em uma pesquisa para abri-la:

- os filtros que ela usou (um site, datas, uma categoria…) como pequenas etiquetas, incluindo os lidos das palavras da pesquisa, com uma nota que indica as palavras pesquisadas e “as partes que respondem” quando o agente pediu as frases que respondem;
- notas, como um provedor que não conseguiu responder e qual respondeu no lugar, ou um filtro que o provedor não conseguiu respeitar;
- os resultados, numerados como o agente os viu: o título (um link), o site, a data, uma etiqueta para o tipo de página (Artigo, arXiv, PubMed, Patente, Documento da SEC, Docs…), uma etiqueta PDF, e o trecho ou as frases que respondem à pesquisa. Cada um tem um botão de abrir (↗).

Os 8 primeiros resultados aparecem; **Mostrar todos os N resultados** mostra o resto.

## Ver as fontes abaixo de uma resposta

Quando um agente cita as páginas que usou, a resposta as mostra em dois lugares, em vez de uma lista numerada no fim:

- **No texto**: onde cita uma página, aparece um pequeno chip com o ícone e o nome do site, como **ign**. Um chip que representa várias páginas diz quantas a mais (**ign +1**). No computador, aponte para um chip para ver as páginas dele, com títulos e sites; clique nele para abrir a página (uma entre várias, a partir do cartão). No celular, toque nele para vê-las e depois toque em uma para abrir.
- **Abaixo da resposta**: uma linha de **Fontes** com os ícones dos primeiros sites e quantas páginas a resposta cita. Clique nela para abrir um cartão para cada página: o título, o site e um link.

Só aparecem as páginas que a resposta cita, pelos números que o agente deu a elas, não todas as pesquisas que ele fez: o que ele pesquisou e leu está nos passos dele (abra **Trabalhou por…** acima da resposta). **Copiar mensagem** (abaixo da resposta) a copia como o agente a escreveu, com a lista de fontes; ao ler em voz alta, os números e a lista ficam de fora. O ícone de um site vem do próprio site na primeira vez que aparece e é guardado; um site sem ícone mostra a primeira letra.

## Ler páginas inteiras ou só as partes que respondem a uma pergunta

Quando os trechos não bastam, um agente lê a página. Ele pode lê-la inteira: uma página longa vem em partes de cerca de 3.000 palavras, e o agente pede a próxima parte quando precisa. Ou faz uma pergunta à página e recebe de volta só as partes que respondem a ela, o que é bem mais curto.

- Com o Naget Search ativado e sua chave adicionada, o Naget Search escolhe as frases da página que respondem à pergunta. O passo informa quantas das palavras da página foram mantidas. Ao contrário das frases que respondem a uma pesquisa, isso precisa da chave.
- Caso contrário, o app escolhe os parágrafos que compartilham mais palavras com a pergunta e orienta o agente a ler a página inteira se eles não trouxerem a resposta.

PDFs também são lidos como texto. Só páginas públicas da web podem ser lidas assim: endereços neste computador ou na rede dele não podem (o [navegador](/guide/web#the-browser-agents-use) pode abri-los depois que você permitir). Uma página é buscada uma vez e guardada por 10 minutos, então a parte seguinte vem na hora.

Na conversa, uma leitura aparece como “Leu” e o título da página, com a pergunta feita a ela em telas mais largas. Clique para ver o endereço, qual parte foi (“parte 1 de 3”) ou “as partes que respondem” à pergunta, e o texto que o agente recebeu.

## O navegador que os agentes usam

Alguns sites exigem cliques, formulários, logins ou scripts, que uma leitura simples não consegue atravessar. Para esses casos, os agentes têm um navegador, separado do seu: ele não tem nenhum dos logins do Chrome, Edge, Firefox ou Safari que você usa. Você pode acompanhá-lo ao vivo e assumir o controle a qualquer momento. Qual navegador é usado depende de onde o app está rodando:

- **No app para desktop** (Mac, Windows, Linux) é o navegador próprio do app, baseado no Chromium (o navegador de código aberto em que o Chrome se baseia) e executado dentro do app. Não é preciso instalar nada, e o app o escolhe, a menos que você prefira outro (veja [Chromium](/guide/web#chromium)). As páginas são desenhadas rapidamente na janela do app, você clica em uma para usá-la, e ele continua funcionando com a janela fechada.
- **Em qualquer outro lugar** (o app no Docker ou em um servidor, e um celular ou qualquer página da web que o acesse) é um Chromium de verdade que o app inicia no computador onde está rodando, e que você vê como uma imagem ao vivo.

Com o navegador ativado, todo agente pode:

- abrir uma página, na aba em que está ou em uma nova, com os scripts da página em execução;
- ver a página como uma estrutura de tópicos: o texto, com links, botões e campos numerados;
- clicar, dar duplo clique, apontar, digitar em um campo (substituindo o que ele contém, ou acrescentando, e pressionando Enter), escolher em uma lista, rolar a página, pressionar teclas, voltar e esperar: até 10 passos de uma vez, parando antes se a página mudar;
- entrar com um login que você salvou no cofre: ele digita a senha (ou outra chave) na página pelo nome dela, sem vê-la, e somente em uma página dos hosts que você permitiu para ela (veja [Guardar chaves no cofre](/guide/connections#keep-keys-in-the-vault));
- olhar uma captura de tela com os números desenhados, quando o modelo dele enxerga imagens e as capturas de tela estão ativadas;
- procurar texto na página, ler o texto dela em partes, ou pedir ao modelo auxiliar que responda a uma pergunta a partir de uma página longa (veja [Agentes, contas e modelos](/guide/agents-models));
- listar, trocar e fechar abas;
- anexar arquivos da pasta da sessão ao campo de upload de uma página (nada de nenhum outro lugar);
- entregar o navegador a você.

Algumas coisas são sempre suas, ou esperam o seu OK:

- **Logins sem um login salvo, verificações e qualquer coisa de que o agente não tenha certeza.** Os agentes são orientados a passar essas etapas para você em vez de tentar, incluindo um captcha (uma verificação de que você é uma pessoa) e um código enviado a você. Quando uma tarefa precisar entrar de novo sem você, como uma tarefa agendada, o agente pode pedir o login em um cartão, para guardá-lo no cofre.
- **Pagar e fazer pedidos.** Um agente nunca pressiona um botão que pagaria ou faria um pedido (Pagar, Comprar agora, Finalizar pedido, Assinar agora, Doar, Reservar agora, o botão de envio de um formulário com campos de cartão…). Ele para, e você é solicitado a concluir a ação por conta própria.
- **Botões que enviam, publicam, excluem ou transferem, em um site em que o navegador está com login ativo.** Antes de um agente pressionar um deles, você é solicitado a permitir (veja [Botões que enviam, publicam ou excluem](/guide/web#buttons-that-send-post-or-delete)). Você pode desativar isso em Configurações.
- **O que você digita.** Os valores de senhas, números de cartão, códigos de segurança e códigos de uso único nunca são mostrados ao agente, nem qualquer coisa que você digitou enquanto estava no controle. As partes de endereços que se parecem com senhas também ficam ocultas para ele. Um campo que o agente preencheu a partir do cofre mostra pontos, e o agente apenas fica sabendo que ele foi preenchido.
- **Perguntas em pop-up** que uma página faz (veja [Responder às perguntas em pop-up de uma página](/guide/web#answer-a-pages-pop-up-questions)).

Cada sessão tem um navegador próprio. Sem um perfil, ele começa novo, sem login em lugar nenhum, e não guarda nada quando é fechado. Com um perfil, ele fica logado onde o perfil estiver (veja [Manter logins com perfis](/guide/web#keep-sign-ins-with-profiles)). O seu próprio navegador, na página Navegador, é um navegador separado que os agentes nunca usam, a menos que você entregue a eles uma página dele (veja [Entregar uma página a um agente](/guide/web#hand-a-page-to-an-agent)).

## Acompanhar o navegador ao vivo

Enquanto o navegador de uma sessão está aberto, um painel fica logo acima da caixa de mensagem. Ele mostra o título da página (ou “Página em branco”) e, abaixo dele, o que o agente está fazendo (“Clicando em “Entrar””, “Digitando em “Pesquisar””), o perfil que ele usa e quantas abas estão abertas. Ele diz “Aguardando você” quando algo espera por você, e “Você está no controle: o agente espera” enquanto você o usa.

Em um computador:

- Dobrado, o painel mostra uma pequena imagem ao vivo da página à esquerda. Clique nela, no título ou na seta (**Mostrar a visualização ao vivo**) para abrir a visualização ao vivo; **Ocultar a visualização ao vivo** a dobra de novo.
- **Tela cheia** mostra o navegador sobre todo o app; **Sair da tela cheia** traz você de volta.
- **Assumir** deixa você usar o navegador por conta própria (veja abaixo), e **Opções do navegador** (⋯) abre o menu dele.

Em um celular, toque no painel para abrir o navegador em tela cheia; o × o fecha.

No app para desktop, a visualização ao vivo é a própria página, desenhada pelo app e atualizada tão rápido quanto a página muda, de modo que rolar e digitar parecem como em qualquer navegador. Nos outros casos, é uma imagem da página, enviada várias vezes por segundo enquanto você assiste; ela diz “Conectando ao navegador…” até a primeira chegar.

### Ver para onde o agente aponta

O navegador roda fora da vista, então a visualização ao vivo desenha o ponteiro do agente para você: uma seta grande na cor do app, com um halo suave e uma etiqueta **Agente** ao lado.

- Antes de o agente clicar, digitar ou rolar, o ponteiro dele desliza de onde estava até aquele lugar, em cerca de um terço de segundo, para que seu olhar possa acompanhar. Enquanto você assiste, o agente espera por ele; quando ninguém está olhando o navegador, ele não espera.
- Onde ele clica, um anel se espalha (dois para um duplo clique). O campo em que ele digita, ou a lista em que ele escolhe, ganha um contorno por um instante. Uma rolagem mostra o sentido com setas ao lado do ponteiro, e as teclas que ele pressiona (Enter, Tab, Ctrl+A) aparecem ao lado da etiqueta.
- O ponteiro fica onde o agente agiu pela última vez. Na pequena imagem do painel dobrado, ele aparece como uma pequena seta.
- Enquanto você está no controle, o ponteiro do agente some da visualização ao vivo: o seu é o único. Ele volta quando você devolve o navegador.

Cada passo que o agente dá no navegador também aparece na conversa, entre os outros passos dele, como uma linha (“Abriu github.com”, “Clicou em [12] botão "Entrar"”, “Perguntou a você: Entrar no GitHub”) com uma pequena imagem da página logo depois. Clique na linha para ver a imagem maior e a resposta completa do agente. Na imagem maior, um anel marca onde o passo clicou e um contorno tracejado marca o campo em que ele digitou, numerado quando o passo fez várias coisas. O app guarda as imagens dos últimos 400 passos de cada sessão; as de sessões sem uso há um mês são apagadas.

## Assumir o controle para entrar, resolver uma verificação ou pagar

Quando um agente precisa de você no navegador, você fica sabendo em vários lugares ao mesmo tempo:

- uma linha no topo do painel do navegador, com os botões dela;
- um cartão na conversa, como “Precisa de você no navegador: Entrar no GitHub”, com **Mostrar** (**Abrir** em um celular);
- uma notificação, como quando uma sessão precisa da sua resposta, e uma entrada na [Caixa de entrada](/inbox) (veja [Caixa de entrada e notificações](/guide/inbox)).

Em um computador, a visualização ao vivo se abre sozinha para um login, um pagamento ou uma pergunta em pop-up, e se dobra de novo quando isso é resolvido (a menos que você a tenha aberto por conta própria).

### Em um computador

1. Pressione **Assumir** na linha (ou no painel). O painel diz “Você está no controle: o agente espera”, e a visualização ao vivo ganha um contorno colorido.
2. Use a página como em qualquer navegador: clique, role com a roda do mouse, digite. Clique primeiro na página; a partir daí suas teclas vão para a página (os atalhos do próprio app esperam), e o que você cola entra como texto. No app para desktop, clicar ou digitar na página basta para assumir o controle: o painel muda sozinho para “Você está no controle: o agente espera”, e enquanto o agente está no controle, uma linha abaixo do endereço diz “Clique na página para usá-la você mesmo”.
3. Enquanto você está no controle, uma barra acima da página tem **Voltar**, **Recarregar** e o endereço: digite um endereço e pressione Enter para ir até ele.
4. Quando terminar, pressione **Concluído** na linha. O app avisa o agente que você terminou, com a página que o navegador mostra agora, e o agente continua.

### Em um celular

1. Toque em **Assumir**. O navegador abre em tela cheia, e a página é ajustada à tela do seu celular enquanto você está no controle. A barra com **Voltar**, **Recarregar** e o endereço fica acima dela.
2. Toque para clicar, arraste para rolar. **Digitar** abre o teclado do celular; a fileira ao lado tem Tab, Enter, Esc, ⌫ e as teclas de seta.
3. Toque em **Concluído** quando terminar. A página volta ao tamanho habitual, e o agente continua.

### Pagar e fazer pedidos

Quando o agente chega a um botão que pagaria ou faria um pedido, ele para: “Parou antes de pagar ou fazer o pedido: Finalizar pedido em shop.example.com. Isso cabe a você.” Assuma o controle, confira o pedido, pague você mesmo e pressione **Concluído**. Pressione **Agora não** se você não for em frente. De qualquer forma, o agente fica sabendo qual foi a escolha.

### Outras respostas e assumir o controle por conta própria

- **Não pode** avisa o agente que você não conseguiu fazer o que ele pediu.
- Você pode assumir o controle a qualquer momento, não só quando solicitado: pressione **Assumir** no painel. O agente espera; se ele tentar usar o navegador nesse meio-tempo, é avisado de que você está com ele e que será informado quando você terminar. Pressione **Devolver** para devolver o navegador; se o agente estava esperando por ele, recebe uma mensagem com a página que o navegador mostra.

As mensagens que o app envia ao agente por você aparecem na conversa. Se o agente estiver no meio de uma vez dele, elas esperam até ela terminar.

## Botões que enviam, publicam ou excluem

Em um site em que o navegador está com login ativo, um agente pergunta antes de pressionar um botão que envia, publica, divulga, compartilha, responde, exclui, remove, transfere ou saca algo. Isso vale para um navegador que usa um perfil (veja [Manter logins com perfis](/guide/web#keep-sign-ins-with-profiles)) e para uma página que você entregou a um agente (veja [Entregar uma página a um agente](/guide/web#hand-a-page-to-an-agent)). Um navegador que começa novo, sem login em lugar nenhum, não tem nada a proteger e não pergunta. Pagar e fazer pedidos continuam sendo só seus (veja acima).

O agente reconhece esses botões pelas palavras, em inglês, alemão, grego, chinês, francês e espanhol: Enviar, Publicar, Excluir, Transferir e semelhantes, e um simples “Confirmar” ou “Sim” quando a página trata de um deles (um pop-up perguntando “Excluir esta publicação?”). “Entrar”, “Próximo”, “Salvar rascunho”, “Cancelar”, um botão de busca e o envio de um código para você mesmo (Reenviar código) não são bloqueados.

Ao chegar a um deles, ele para, encerra a vez dele e espera. Você vê “Quer pressionar “Excluir” em mail.example.com” nos mesmos lugares que as outras perguntas (a linha no painel do navegador e um cartão na conversa), com **Não permitir** e **Permitir**. A visualização ao vivo não se abre sozinha.

- **Permitir** avisa o agente que ele pode pressionar o botão agora. Isso libera um clique em um botão com as mesmas palavras, nesse site, nos próximos dois minutos; depois disso o agente pergunta de novo.
- **Não permitir** avisa o agente para não pressioná-lo. Ele continua sem isso, ou diz a você o que não conseguiu fazer. O cartão então mostra “Permitido” ou “Não permitido”.

Isso vem ativado de início. Para desativar, veja [Perguntar antes de enviar em sites com login ativo](/guide/web#ask-before-sending-on-signed-in-sites).

## Responder às perguntas em pop-up de uma página

Quando uma página abre um pop-up (um alerta, uma pergunta de sim ou não, um pedido de texto, ou “Sair desta página?”), ele aparece sobre a visualização ao vivo: o site, “diz” (ou “pergunta se deve sair”) e a mensagem. Só você responde: **OK** ou **Cancelar** (com um campo de texto para um pedido de texto), ou **Sair** ou **Hospedagem**. Se foi um passo do agente que o abriu, você recebe uma notificação, e o agente fica sabendo como você respondeu.

## Deixar uma sessão abrir um site neste computador ou na sua rede

Com [Manter as páginas longe desta máquina e da rede dela](/settings?s=browser&find=Keep%20pages%20off%20this%20machine%20and%20its%20network) ativado (como vem de início), as páginas não conseguem alcançar este computador nem outros dispositivos da rede dele. Quando um agente quer uma delas, por exemplo um site que você está criando e que roda neste computador (um servidor de desenvolvimento), ele pergunta antes: “Quer abrir localhost:3000, nesta máquina ou na rede dela”, com **Não permitir** e **Permitir nesta sessão**. Permitir deixa o navegador desta sessão abrir esse endereço daqui em diante, e o agente é avisado para abri-lo de novo.

Um endereço neste computador ou na rede dele que você digita por conta própria enquanto está no controle é permitido para a sessão do mesmo jeito. **Sites desta sessão**, no menu do navegador, lista o que você permitiu em “Permitido nesta máquina ou na rede dela”; o × ao lado de um o retira. O próprio Hydor nunca pode ser aberto pelo navegador.

## O menu do navegador

**Opções do navegador** (⋯) no painel abre um menu:

- **Abas**, quando mais de uma está aberta: escolha uma para mostrá-la. Quando uma página abre um link em uma nova aba, o agente continua nela.
- **Salvo na pasta da sessão**: os arquivos mais recentes que o navegador baixou; escolha um para abri-lo.
- **Perfil (trocar por outro reinicia o navegador)**: **Novo, sem logins**, ou um dos seus perfis. Ele aparece depois que você cria um perfil. Escolher outro fecha o navegador; ele abre no novo perfil na próxima vez que for usado.
- **Sites desta sessão**: sites que o navegador desta sessão só pode visitar (**Somente estes sites**, qualquer site quando vazio) e sites que ele nunca visita (**Nunca estes sites**), um por linha. Eles se somam às listas em Configurações → Navegador. Pressione **Salvar** para guardá-los.
- **Fechar o navegador**.

## Abrir o navegador por conta própria

Você pode abrir o navegador de uma sessão antes do agente, por exemplo, para entrar em um site antes de pedir que ele trabalhe lá. Abra o menu da sessão (⋯) → **Mais** → **Abrir um navegador**. O painel aparece acima da caixa de mensagem: pressione **Assumir** e use-o. Quando o navegador já está aberto, o mesmo item aparece como **Mostrar o navegador**. Se o navegador estiver desativado em Configurações, você é avisado. Para um navegador só seu, sem ligação com uma sessão, veja [Seu próprio navegador](/guide/web#your-own-browser).

## Downloads e uploads

Os arquivos que uma página baixa são salvos na pasta da sessão, em uma pasta chamada downloads, e o agente é informado de onde eles foram parar. O menu do navegador lista os mais recentes em **Salvo na pasta da sessão**.

Um agente só pode anexar arquivos ao campo de upload de uma página a partir da pasta da sessão. Para que ele envie outro arquivo, copie esse arquivo para essa pasta primeiro (veja [Arquivos, Git, Terminal e Prévia](/guide/files-git)).

## Quando o navegador fecha

O navegador de uma sessão fecha sozinho:

- quando ninguém o usa nem o observa por 15 minutos, ou por duas horas enquanto ele espera por você ou você está no controle;
- quando a última aba é fechada;
- quando o agente da sessão para de executar, ou a sessão é excluída;
- quando você escolhe outro perfil para ele, ou exclui o perfil que ele usa.

Tudo o que ainda estava esperando por você termina junto com ele. O agente abre o navegador de novo quando precisar dele outra vez.

No app para desktop, o navegador de um agente não precisa da janela do app: ele continua funcionando com a janela fechada ou oculta, desde que o app esteja em execução (ele fica na barra de menus, na área de notificação ou na bandeja). Abra a janela e as páginas dele estarão lá para você acompanhar.

## Seu próprio navegador

A página **Navegador** é um navegador só seu dentro do app para desktop (Mac, Windows, Linux), ao lado do que os agentes usam: abra **Navegador** na barra de ícones ou acesse [Navegador](/browser). Ela faz parte apenas do app para desktop: o app web em um navegador e o celular não têm o botão **Navegador**, e o endereço [Navegador](/browser) nesses casos avisa isso. Os navegadores dos agentes funcionam em qualquer lugar, e você pode acompanhá-los nas sessões deles.

Ele tem uma barra no topo com uma caixa que pesquisa, abre e pergunta ou diz a um agente o que fazer com a página; uma coluna com suas abas, com os sites que você fixou e os agentes em atividade, à esquerda da página; e, à direita, uma coluna, com a largura que você arrastar, para perguntar a um agente sobre a página ou dizer a ele o que fazer nela, para a conversa de um agente e para o histórico, os downloads, os favoritos, as extensões e as configurações. Ele tem voltar, avançar e recarregar, favoritos, histórico, extensões do Chrome, um bloqueador de anúncios e rastreadores (com um escudo na barra de endereços) que também oculta avisos de cookies, localizar na página, zoom, impressão e downloads. Também tem [abas privadas](/guide/web#private-tabs) que esquecem tudo quando você as fecha, [tradução de uma página](/guide/web#translate-a-page) para o seu idioma, [modo de leitura](/guide/web#reader-view) para artigos, [páginas escuras](/guide/web#dark-pages), [capturas de tela e salvamento de uma página como PDF](/guide/web#screenshots-and-pdfs), [suas conversas no ChatGPT, no Claude e no Gemini guardadas e suas notas inseridas nelas](/guide/web#ai-chat-sites), e sites que não podem tocar som sozinhos. Ele pode mostrar [duas páginas lado a lado](/guide/web#split-view), [colocar para dormir as abas que você não olhou](/guide/web#sleeping-tabs) para economizar memória e [fazer uma única pergunta sobre várias abas](/guide/web#ask-about-several-tabs). Ao apontar para um link, uma pequena caixa no canto inferior esquerdo da página mostra para onde ele leva (no canto inferior direito enquanto o mouse está ali), como no Chrome. Suas abas são páginas de verdade na janela do app, com a velocidade e os atalhos de qualquer navegador, e se conectam aos sites diretamente, como em qualquer navegador. Um menu ou caixa de diálogo do app que se abre sobre a página a retira por um momento (uma imagem dela é exibida até que ele feche). Ele mantém seus logins entre as visitas, em um perfil próprio que nenhum agente pode escolher, e abre de novo com as abas que você tinha (até 30; as em branco e as privadas ficam de fora; com [Colocar para dormir as abas não usadas](/guide/web#sleeping-tabs) ativado, só a que estava na frente é carregada, e as outras voltam dormindo). Suas abas também podem abrir endereços deste computador e da rede dele (um site que você está criando, por exemplo). Se o navegador não conseguir iniciar, a página informa o motivo, com **Tentar de novo** e **Configurações do navegador**, que abre [Configurações → Navegador](/settings?s=browser).

### A barra e a caixa

Uma barra percorre o topo da página. Na esquerda, sobre a coluna de abas, ficam o logotipo do app, **Nova aba** (+) e **Ocultar abas** (o mesmo que Ctrl+B), que recolhe a coluna de abas até que **Mostrar abas** a traga de volta. O resto da barra é para a página em que você está:

- **Voltar**, **Avançar**, **Recarregar** e **Início** ficam à esquerda da caixa. Enquanto uma página carrega, Recarregar vira **Parar**. **Início** abre a sua página inicial na aba em que você está, como **Nova aba** faz em uma nova.
- A caixa do meio é a barra de endereço. Em repouso, ela mostra o endereço da página como o site dela, com o resto do endereço em uma cor mais clara, e o lembrete **Ctrl+L**. Clique nela, ou pressione Ctrl+L, e ela mostra o endereço inteiro para você alterar. O que você digita ali permanece enquanto você está em outro app; um clique na página recoloca o endereço. Digite um endereço, com ou sem https:// (`example.com`, `localhost:3000`, `192.168.1.5`, um endereço `file://`), e pressione Enter para abri-lo. Qualquer outra coisa que você digitar é pesquisada com o seu mecanismo de busca (o Google no início; veja [Configurações do navegador](/guide/web#browser-settings)), e um atalho como `yt` seguido de um espaço antes das suas palavras pesquisa naquele site (veja [Sugestões](/guide/web#suggestions)). **Alt+Enter**, ou Ctrl+Enter (⌘+Enter no Mac), abre o resultado em uma nova aba (uma privada, quando você está em uma aba privada). O que ela oferece enquanto você digita está em [Sugestões](/guide/web#suggestions). O cadeado fica à esquerda (em uma aba privada, um selo roxo **Privado** vem primeiro: veja [Abas privadas](/guide/web#private-tabs)). À direita ficam um escudo que conta os anúncios e rastreadores bloqueados em uma página web (veja [Bloquear anúncios e rastreadores](/guide/web#block-ads-and-trackers)), um botão que traduz a página quando ela está em outro idioma que não o seu (veja [Traduzir uma página](/guide/web#translate-a-page)), um botão de livro para o modo de leitura quando a página tem um artigo, com **Aa** ao lado enquanto ele está ativado (veja [Modo de leitura](/guide/web#reader-view)), no máximo dois selos sobre a página (**Palavras mais simples** e o nível dele enquanto está ativado, veja [Palavras mais simples](/guide/web#simpler-words); **Artigo** em um artigo, veja [Modo Artigo](/guide/web#paper-mode); o preço de um produto cujo preço mudou, que você monitora ou que uma verificação encontrou mais barato em outro lugar, veja [Histórico de preços e alertas](/guide/web#price-history-and-alerts); os demais são listados na caixa do cadeado), e a estrela.
- A estrela no fim da caixa adiciona a página aos favoritos na barra de favoritos; preenchida, a página está nos favoritos, e pressioná-la de novo tira o favorito. Os sites da barra aparecem como blocos no topo da coluna de abas.
- **Salvar** guarda em um projeto uma cópia legível da página, como um modo de leitura a mostra: o texto do artigo com suas imagens e vídeos, sem os menus, anúncios, comentários e scripts do site. Uma nota diz “Salvo em” e o nome do projeto (“Salvo em Arquivos de Tese”), com **Abrir**: a cópia é uma página web entre os arquivos do projeto, na aba **Arquivos** dele (veja [Arquivos](/guide/projects#files)). O **▾** ao lado de Salvar (**Escolha um projeto para salvar**) lista para onde ela pode ir: **Nenhum projeto** e cada um dos seus projetos. Um projeto cuja pasta tem pastas também deixa você escolher uma delas (**Escolher uma pasta dentro dela**), e o arquivo da cópia, uma página .html, vai para lá. O lugar que Salvar usa fica marcado nesse menu: o que você escolheu por último neste computador (**Nenhum projeto** no início). Sem projeto, a nota diz “Salvo. Escolha um projeto ao lado de Salvar para guardar cópias nos arquivos dele.”: a cópia fica sem projeto, e a caixa de busca (Ctrl+K) a encontra. Suas listas (favoritos, páginas para ler depois, downloads, histórico e destaques) são painéis desta página, no **Menu** (⋯) (veja [A coluna ao lado da página](/guide/web#the-column-beside-the-page)).
- **Perguntar** abre a coluna ao lado da página, onde você pergunta a um agente sobre ela ou escolhe **Fazer** para que um agente trabalhe nela (veja [Perguntar ao lado da página](/guide/web#ask-beside-the-page)); ele fica aceso enquanto essa coluna está lá.
- Os botões das extensões que você fixou vêm em seguida, depois **Extensões** (a peça de quebra-cabeça), que lista todas as extensões ativadas e, quando a aba aberta é uma página da Chrome Web Store de uma extensão, **Adicionar ao Hydor** (veja [Extensões do Chrome](/guide/web#chrome-extensions)).
- **Menu** (⋯) tem **Nova aba privada** (veja [Abas privadas](/guide/web#private-tabs)), depois o que você faz com a página: **Localizar na página**, **Traduzir página…** (**Mostrar original** enquanto a página está traduzida; veja [Traduzir uma página](/guide/web#translate-a-page)), **Modo de leitura** e **Páginas escuras** (marcados enquanto estão ativados; veja [Modo de leitura](/guide/web#reader-view) e [Páginas escuras](/guide/web#dark-pages)), e **Zoom**, com − e + e o zoom em porcentagem entre eles (veja [Zoom, impressão e tela cheia](/guide/web#zoom-print-and-full-screen)). Depois **Imprimir…** e **Captura de tela ou PDF**, que mostra **Captura de tela do que você vê**, **Captura de tela da página inteira** e **Salvar como PDF…** no lugar do menu (**Captura de tela ou PDF** no topo volta ao menu; veja [Capturas de tela e PDFs](/guide/web#screenshots-and-pdfs)). Depois as suas listas: **Histórico**, **Downloads**, **Favoritos**, **Ler depois** (com quantas páginas esperam; veja [Ler depois](/guide/web#read-later)), **Monitoramentos** (com quantos estão ativos; veja [Avisar quando…](/guide/web#tell-me-when)) e **Destaques** (com quantos a página tem). Por último, o próprio navegador: **Extensões**, **Permissões do site**, **Configurações** e **Atalhos de teclado**. As listas e estes abrem na coluna à direita da página (veja [A coluna ao lado da página](/guide/web#the-column-beside-the-page)). O menu continua aberto enquanto você pressiona − e + do zoom. Em uma aba privada, **Perguntar** fica esmaecido: os agentes nunca recebem uma aba privada.

Um link para `/browser?url=https://example.com` abre a página Navegador com esse endereço em uma nova aba, e [/browser?private=1](/browser?private=1) abre uma nova aba privada (acrescente `&url=https://example.com` para abrir esse endereço nela).

### Sugestões

Enquanto você digita na barra de endereço, uma lista embaixo dela oferece, com as palavras que você digitou em negrito:

- suas abas abertas (“Ir para a aba”: escolha uma para ir até ela em vez de abrir a página de novo; suas abas privadas estão entre elas enquanto estão abertas, e nada sobre elas é guardado depois),
- seus favoritos e as páginas do seu histórico que correspondem às palavras nos títulos e endereços, as que você visita com frequência e recentemente primeiro (endereços que você mesmo digitou contam mais, e um favorito conta como vinte visitas). Quando favoritos correspondem às palavras que você digitou, pelo menos dois deles sempre estão entre as páginas oferecidas, no lugar das últimas páginas do seu histórico, de modo que um histórico grande, como um trazido de outro navegador, nunca os esconda,
- com a [Busca por significado](/settings?s=memory&find=Search%20by%20meaning) ativada, favoritos e páginas do seu histórico que tratam do que você digitou mesmo quando os títulos e endereços não contêm as palavras, depois dos que contêm (eles aparecem sem palavras em negrito). O modelo que os encontra roda neste computador, a partir de um vetor feito do título e do endereço de cada página (sem a query string) e guardado no banco de dados do app, separado de todo o resto; ele some quando a página some,
- com [Lembrar o que as páginas dizem](/guide/web#remember-what-pages-say) ligado, até duas páginas que você leu cujas palavras contêm o que você digitou, mesmo quando os títulos e endereços delas não contêm: o título e o endereço da página, embaixo a linha da página que correspondeu com suas palavras em negrito, e quando você a leu ("Você leu há 3 d"),
- quando o que você digitou começa com um dos seus atalhos de busca e um espaço (`yt lofi`), antes de tudo uma linha que pesquisa esse site pelas palavras que vêm depois (“Pesquisar “lofi” no YouTube”), o que **Enter** faz (veja [Configurações do navegador](/guide/web#browser-settings)),
- o que você digitou, como uma pesquisa (“Pesquisar no Google”) ou, quando parece um endereço, como esse endereço; com um atalho na frente, essa linha ainda pesquisa todas as suas palavras com o seu mecanismo de busca,
- as sugestões do próprio mecanismo de busca, quando [Sugestões de pesquisa](/guide/web#browser-settings) está ativado,
- abaixo delas, quando a aba aberta é uma página web (e não uma aba privada, que os agentes nunca recebem), **Perguntar sobre esta página: “…”**, que abre Perguntar ao lado da página com o que você digitou como pergunta. Enquanto **Fazer** está escolhido em Perguntar, a linha diz **Fazer isso nesta página: “…”**, e dá a um agente o que você digitou para fazer ali (veja [Fazer na página](/guide/web#do-it-on-the-page)),
- por último, **Perguntar a um agente: “…”**, que começa uma sessão com o que você digitou como primeira mensagem, no agente e no modelo que a tela inicial usou por último, e leva você até ela.

Com **Deixar sites bloqueados fora das sugestões da barra de endereço** ativado (veja [Resultados de busca limpos](/guide/web#clean-search-results)), as páginas do seu histórico que são dos sites em **Nunca mostrar** não são oferecidas; seus favoritos e abas abertas continuam sendo. A lista mostra quantas couberem na tela, com pelo menos duas das suas páginas e duas sugestões do mecanismo entre elas quando houver tantas. Quando a lista precisa ser cortada para caber em uma janela baixa, as páginas do seu histórico saem antes dos seus favoritos e das abas abertas. As setas do teclado percorrem a lista e **Enter** abre a marcada (o que você digitou, quando nenhuma está marcada); **Alt+Enter**, ou Ctrl+Enter (⌘+Enter no Mac), abre em uma nova aba (uma privada, quando você está em uma aba privada). A barra de endereço também completa no próprio lugar: quando algo que você visitou começa com o que você digitou, o resto aparece selecionado depois do cursor (encontrado pelas palavras que você digitou, nunca por significado), e **Tab** ou **→** o aceita. Apagar o que você digitou desativa a conclusão. **Shift+Delete** em uma sugestão do histórico esquece essa página, e **Esc** fecha a lista.

### A coluna de abas

A coluna à esquerda da página lista, de cima para baixo (**Ocultar abas**, ou Ctrl+B, a recolhe):

- **Sites fixados**: os itens da sua barra de favoritos como blocos, cinco por linha e no máximo duas linhas (um bloco **…** lista o restante). Clique em um para abri-lo na aba aberta; Ctrl+clique (⌘+clique no Mac) ou um clique com o botão do meio o abre em uma nova aba. Uma pasta abre uma lista do que há nela. Clique com o botão direito em um bloco para ver **Abrir**, **Abrir em uma nova aba**, **Editar** (**Renomear** para uma pasta) e **Excluir**. Sem nada na barra de favoritos, não há blocos; a estrela coloca a página lá (veja [Favoritos](/guide/web#bookmarks)).
- **Agentes trabalhando**, enquanto um agente está com um navegador aberto: uma linha para cada um, com seu ícone e um ponto (azul enquanto trabalha, âmbar quando espera por você ou quando você assume o controle), o título da sessão e o que ele está fazendo. Clique em uma para vê-lo (veja [Agentes trabalhando](/guide/web#agents-at-work)). A seta dela recolhe a lista.
- **Privado**, enquanto você tem abas privadas abertas: uma seção roxa com uma máscara e a quantidade de abas, e uma linha para cada aba privada (uma linha com fundo colorido, com uma pequena máscara no ícone). Clique no rótulo para recolher a seção; **Fechar abas privadas** (×, quando você aponta para o rótulo) fecha todas elas, e **Nova aba privada**, no fim da seção, abre outra (veja [Abas privadas](/guide/web#private-tabs)). As abas privadas não ficam em nenhum grupo e não podem ser arrastadas para um.
- **Abas**: uma linha para cada aba, com ícone, título, **⋯** e **×** (na aba aberta e naquela para a qual você aponta). Um título longo demais para a coluna vai sumindo no final e desliza para mostrar o restante enquanto você aponta para a linha. A aba aberta é a linha marcada; clique em uma linha para mostrar aquela aba, e um clique com o botão do meio a fecha. A linha de uma [aba suspensa](/guide/web#sleeping-tabs) fica esmaecida, com uma pequena lua, e as linhas das duas abas em [tela dividida](/guide/web#split-view) têm uma marca de dois painéis. Ctrl+clique (⌘+clique no Mac) ou Shift+clique seleciona linhas para [perguntar sobre várias abas](/guide/web#ask-about-several-tabs). Clique com o botão direito em uma linha, ou pressione o **⋯** dela, para abrir o menu da aba (veja [Grupos de abas e o menu da aba](/guide/web#tab-groups-and-the-tab-menu)). As abas que você coloca em um grupo ficam sob o cabeçalho do grupo, e o botão de brilhos no final do rótulo **Abas** agrupa suas abas com IA. Uma aba que reproduz som mostra um alto-falante: clique nele para silenciar a aba, e clique de novo para ouvir. Uma aba silenciada continua com o alto-falante. **Nova aba**, no final, abre sua página inicial. Fechar a última aba deixa uma aba em branco.
- **Ler depois**, abaixo das abas: as páginas que você deixou de lado (veja [Ler depois](/guide/web#read-later)), das mais recentes às mais antigas, cada uma com seu ícone e título, e o número de páginas à espera. Ela fica recolhida enquanto nada espera; a seta a abre. Clique em uma linha para abrir essa página em uma nova aba. Aponte para uma linha para ver **Marcar como lida** (ela sai da lista) e **Remover**. **Mostrar lidas**, no fim, traz de volta as páginas que você já leu (**Ocultar lidas** as guarda de novo).

### Grupos de abas e o menu da aba

Clique com o botão direito em uma aba (ou pressione o **⋯** em uma linha para a qual você aponta, ou a tecla de menu em uma linha com foco) para abrir o menu dela:

- **Fechar aba**, **Fechar outras abas** e **Fechar abas abaixo** (as abas abaixo dela na coluna, na ordem em que estão listadas). Seu navegador sempre mantém uma aba aberta.
- **Duplicar** abre o mesmo endereço em uma nova aba ao lado, no mesmo grupo, e a mostra (a cópia de uma aba privada também é privada). **Recarregar** recarrega essa aba, não apenas a que você tem aberta.
- **Copiar endereço**, **Copiar como link em Markdown**, que copia um link para a página em Markdown, com o título como texto, para um documento ou uma mensagem (um aviso diz “Copied a Markdown link”), e **Favoritar** (**Remover o favorito** quando ela já está favoritada), que coloca a página na barra de favoritos.
- **Suspender** (**Reativar** no caso de uma aba suspensa: veja [Abas suspensas](/guide/web#sleeping-tabs)).
- **Abrir em tela dividida** (**Fechar tela dividida** para uma aba que está nela: veja [Tela dividida](/guide/web#split-view)).
- **Perguntar sobre estas abas**, quando você tiver selecionado mais de uma (veja [Perguntar sobre várias abas](/guide/web#ask-about-several-tabs)).
- **Adicionar ao grupo**, que lista seus grupos (o grupo em que a aba está aparece marcado) e **Novo grupo…**, que cria um grupo com a aba e abre o nome dele para você digitar; e **Remover do grupo**. O menu de uma aba privada não tem nenhum dos dois: abas privadas não podem ser agrupadas.

Um grupo mantém juntas as abas que combinam. Ele tem um nome, uma de sete cores (cinza, azul, verde, âmbar, laranja, vermelho ou roxo) e fica aberto ou recolhido. Na coluna, é um cabeçalho com sua cor, seu nome (“Grupo sem nome” até você dar um) e quantas abas ele tem; as abas dele ficam abaixo, com uma linha na cor do grupo ao lado, e as abas que não estão em nenhum grupo vêm depois dos grupos. Clique no cabeçalho para recolher o grupo ou abri-lo de novo; um grupo recolhido oculta suas abas, exceto a que você tem aberta. Clique duas vezes no nome (ou pressione F2) para renomeá-lo. Você pode arrastar uma aba até um grupo para colocá-la nele, e até as abas sem grupo para tirá-la dele. Clique com o botão direito no cabeçalho, ou pressione o **⋯** dele, para abrir o menu do grupo:

- **Renomear** e **Cor**.
- **Nova aba no grupo** abre sua página inicial em uma nova aba dentro dele.
- **Perguntar sobre este grupo** faz uma única pergunta sobre as páginas do grupo (veja [Perguntar sobre várias abas](/guide/web#ask-about-several-tabs)).
- **Desagrupar** desfaz o grupo e deixa suas abas onde estão.
- **Fechar grupo** fecha o grupo e todas as suas abas.

Um grupo sem nenhuma aba deixa de existir. Os grupos são guardados com suas abas, então voltam com elas quando o navegador abre de novo. No celular, as abas são uma lista na barra, sem grupos.

### Agrupar minhas abas com IA

Quando você tem muitas abas abertas, o botão de brilhos no fim do rótulo **Abas** (**Agrupar minhas abas com IA**; ele aparece quando você aponta para o rótulo) organiza as abas que não estão em nenhum grupo de acordo com a finalidade delas. São necessárias pelo menos três; as abas que já estão em um grupo ficam onde estão, e as abas privadas ficam de fora: nunca são contadas, nunca são agrupadas e nunca são enviadas a lugar nenhum.

**O que é enviado, e para qual modelo.** Somente quando você pressiona o botão, o título e o endereço de cada uma dessas abas (até 60) vão para o modelo auxiliar do app, aquele que escreve os títulos das sessões e as notas da Memória ([Configurações → Agentes → Modelos → Modelo auxiliar](/settings?s=models&find=Helper%20model)). No Automático, é o Claude Haiku pelo Claude Code, ou então o Codex, ambos online, na medida em que você tiver entrado neles, ou então um dos seus modelos do Custom; um modelo seu neste computador mantém os dados aqui. Um endereço vai sem nada depois de um **?** ou **#**, e o endereço de um arquivo vai apenas com o nome dele. O texto e as imagens das páginas nunca são enviados, e nada é enviado em nenhum outro momento. Se algum título for privado, não pressione o botão (ou coloque um modelo neste computador como modelo auxiliar).

O modelo responde com grupos de abas, cada um com um nome curto e uma cor, e o app os cria na hora. Uma mensagem diz quantos grupos foram criados, com **Desfazer**, que devolve as abas ao estado anterior. Se nenhuma aba combina com outra, o app avisa e não muda nada. Os agentes nunca veem suas abas, e o app não permite que eles usem este recurso.

### A coluna ao lado da página

À direita da página há uma coluna, mostrada somente quando há algo nela, com um destes itens por vez: **Perguntar** sobre a página, ou pedir a um agente que faça algo nela (veja [Perguntar ao lado da página](/guide/web#ask-beside-the-page)); a conversa de um agente, enquanto você acompanha a aba dele (veja [Agentes trabalhando](/guide/web#agents-at-work)); ou o painel de **Histórico**, **Downloads**, **Favoritos**, **Ler depois**, **Monitoramentos**, **Importar favoritos e histórico**, **Destaques**, **Extensões**, **Permissões do site**, **Configurações**, **Atalhos de teclado** ou as estatísticas do **Bloqueador de anúncios**, **Artigo** (veja [Modo Artigo](/guide/web#paper-mode)), **Verificar afirmações** (veja [Verificar afirmações](/guide/web#check-claims)), **Baixar tudo** (veja [Baixar tudo](/guide/web#download-everything)), **Alterar este site** (veja [Alterar este site](/guide/web#change-this-site)) ou **Conversas de IA** e **Adicionar o que o Hydor sabe** (veja [Sites de chat com IA](/guide/web#ai-chat-sites)). Cada um tem um **×** para fechar, e escolher outro substitui o atual. Nada fica sobreposto à página: ela fica mais estreita para abrir espaço e volta a ficar larga quando a coluna fecha. Os endereços [Histórico](/browser?panel=history), [Downloads](/browser?panel=downloads), [Favoritos](/browser?panel=bookmarks), [Ler depois](/browser?panel=later), [Monitoramentos](/browser?panel=watches), [Importar favoritos e histórico](/browser?panel=import), [Destaques](/browser?panel=highlights), [Extensões](/browser?panel=extensions), [Permissões do site](/browser?panel=permissions), [Configurações](/browser?panel=settings), [Atalhos de teclado](/browser?panel=shortcuts), [Bloqueador de anúncios](/browser?panel=adblock), [Conversas de IA](/browser?panel=chats), [Verificar afirmações](/browser?panel=claims) e [Baixar tudo](/browser?panel=grab) (para a aba que está na frente) abrem a página do Navegador com esse painel.

Arraste a borda esquerda da coluna para deixá-la mais larga ou mais estreita (ou foque a borda e pressione **←** ou **→**); um clique duplo volta à largura habitual, 400 px. A largura é uma só para tudo o que a coluna mostra, fica guardada neste dispositivo, nunca fica abaixo de 340 px e sempre deixa para a página pelo menos 360 px. Em uma janela estreita, as abas são uma lista na barra, e a coluna é uma folha sobre a página, com largura própria.

### Perguntar ao lado da página

**Perguntar** na barra (ou **Perguntar sobre esta página: “…”** na lista da caixa, ou **Perguntar a um agente sobre** no menu de clique com o botão direito) abre a coluna para a aba em que você está. No topo há uma chave, **Perguntar** ou **Fazer**; a que você escolher fica guardada neste dispositivo.

Com **Perguntar**, escreva o que você quer saber, ou pressione **Resumir**, **Pontos principais** ou **Explicar de forma simples**, e depois **Perguntar** (**Ctrl+Enter**, ⌘+Enter no Mac). A linha sob a caixa diz qual agente e qual modelo respondem: os que a página inicial usou por último. Uma nova sessão começa com uma cópia da página como ela está agora (veja [Perguntar sobre esta página](/guide/web#ask-about-this-page)), e a conversa dela preenche a coluna, para você continuar perguntando ali. A nota dela termina com “Pick Do to have an agent work in the page.”

Com **Fazer**, escreva o que um agente deve fazer nesta página (“preencha o formulário com meus dados”) e pressione **Fazer isso** (**Ctrl+Enter**, ⌘+Enter no Mac). A linha do agente sob a caixa é um botão que escolhe **Claude Code** ou **Custom** (os únicos dois que podem ficar restritos a uma só aba; o que a página inicial teve por último, Claude Code no início, ou Custom quando você não entrou no Claude Code, que então mostra **Não configurado**), com o modelo que a página inicial teve por último para ele. A nota diz o que o agente recebe: uma aba só dele, com os seus logins neste site e apenas o navegador, e ele pergunta antes de enviar, publicar, excluir ou pagar (veja [Fazer na página](/guide/web#do-it-on-the-page)). Quando ele começa, a aba do agente aparece no lugar da página e a conversa dele preenche a coluna, como em [Agentes trabalhando](/guide/web#agents-at-work).

Nos dois casos, as palavras que você selecionou na página e enviou com **Perguntar a um agente sobre** aparecem acima da caixa e vão junto com seu pedido (até 4.000 caracteres delas); o mesmo vale para uma imagem enviada com **Perguntar sobre esta imagem** (veja [Menu de clique com o botão direito](/guide/web#right-click-menu)), que também aparece acima da caixa, com perguntas rápidas como **Descrever esta imagem** em Perguntar. **Perguntar sobre este artigo** (veja [Modo Artigo](/guide/web#paper-mode)) coloca ali o artigo como um arquivo no lugar da cópia da página, com perguntas rápidas como **Resumir o artigo**.

Cada aba tem sua própria conversa: troque de aba e a coluna mostra a conversa dessa aba. **Abrir como sessão** leva você a ela entre as suas sessões. **Nova pergunta** (**Novo pedido** depois de um Fazer) esquece a conversa desta aba aqui (a sessão continua existindo) para você perguntar de novo. Depois de um Fazer, volte às suas abas e Perguntar para essa aba mostra a conversa com **Ver trabalhando**, que mostra de novo a aba do agente no lugar da página. Funciona em páginas de sites (Perguntar também em arquivos). A linha da página na barra de endereços acompanha a chave (veja [Sugestões](/guide/web#suggestions)).

### Tela dividida

Duas das suas abas podem ser mostradas lado a lado. Clique com o botão direito em uma aba e escolha **Abrir em tela dividida**: a aba que está à frente vai para a esquerda e a aba escolhida, para a direita (na aba que está à frente, o item lista as outras para você escolher). Ou arraste uma aba da coluna até a borda esquerda ou direita da página: aparecem dois lugares para soltá-la. Cada lado tem uma linha com o ícone e o título da sua aba.

- Clique dentro de um lado para usá-lo: a barra de endereço, a busca, o zoom e as teclas o acompanham, e uma fina linha colorida aparece no topo dele.
- Arraste a faixa entre as páginas para deixar uma delas mais larga, ou coloque o foco na faixa e pressione **←** ou **→**; um clique duplo a coloca de volta no meio. Cada página mantém pelo menos 360 px de largura.
- Feche a tela dividida com o **×** no topo da faixa, ou com **Fechar tela dividida** no menu de qualquer uma das duas abas. Ela também é fechada quando você vai para outra aba ou fecha uma das duas. Uma [aba privada](/guide/web#private-tabs) pode ficar em qualquer um dos lados. A tela dividida não é guardada para a próxima vez que você abrir o app.
- Para assistir a um agente ao lado da sua página, clique com o botão direito na linha dele em **Agentes trabalhando** e escolha **Assistir ao lado desta página**: sua página fica à esquerda e a aba do agente aparece à direita, com **Assumir**, **Devolver** e **Parar** na barra, como antes (veja [Agentes trabalhando](/guide/web#agents-at-work)). A conversa dele preenche a coluna ao lado.
- A tela dividida precisa de espaço: uma janela com pelo menos 900 px de largura e lugar para duas páginas. Quando não há esse espaço, o item do menu diz “precisa de mais espaço”. Quando a coluna ao lado da página (Perguntar, uma lista, a conversa do agente) não cabe junto das duas páginas, ela se abre por cima delas; no caso de um agente ao qual você está assistindo, **Mostrar a conversa do agente** na barra a abre.

### Abas suspensas

Uma aba que você não olha há algum tempo pode ser suspensa: a página dela é fechada para economizar memória e se abre de novo onde estava quando você vai até ela. Ative isso em [**Configurações do navegador** → **Páginas** → **Suspender abas sem uso**](/browser?panel=settings) (desativado no início) e escolha **Suspender depois de**: **30 minutos** (no início), **1 hora**, **2 horas** ou **4 horas** desde a última vez que a aba esteve na tela. Mais ou menos uma vez por minuto, o app procura abas que ficaram fora de vista por esse tempo.

Uma aba suspensa mantém a linha dela, esmaecida, com o título, o ícone e uma pequena lua. Clique nela e ela é reativada: a página carrega de novo, com **Voltar** e **Avançar** e, desde que o app tenha continuado aberto, no ponto até onde você tinha rolado e com o que tinha digitado nela. Depois que o app é fechado e aberto de novo, uma aba suspensa mantém o endereço, o título e o ícone, e começa do topo. No menu de uma aba, **Suspender** faz isso na hora para uma aba, e **Reativar** reativa uma aba suspensa sem ir até ela.

Algumas abas nunca são suspensas, porque fechar a página delas faria perder ou interromperia alguma coisa:

- a aba que está na frente e as duas abas na tela dividida;
- abas privadas e uma aba em que um agente trabalha;
- uma aba que está tocando som agora ou tocou nos últimos 5 minutos, baixando ou enviando arquivos, ainda carregando, em uma chamada ou sendo capturada, exibida em tela cheia ou com as ferramentas de desenvolvedor abertas;
- uma página em que você digitou algo que não enviou, ou que pergunta antes de você sair dela;
- um site que você permitiu que envie notificações, e qualquer coisa que não seja uma página da web.

Para manter um site ativo (um chat, uma página de e-mail, um painel), clique no cadeado da barra de endereço e ative **Nunca suspender este site** (essa opção aparece enquanto a configuração está ativada). Esses sites ficam listados em **Sites que nunca são suspensos** nas configurações do navegador, cada um com um × para permitir que seja suspenso de novo. Nada disso envia coisa alguma para lugar nenhum: o que uma aba suspensa guarda fica neste computador.

### Perguntar sobre várias abas

Você pode fazer uma única pergunta sobre várias das suas abas, como qual de três produtos é melhor. Selecione-as com Ctrl+clique (⌘+clique no Mac) nas linhas delas; Shift+clique seleciona um intervalo. A aba em que você está é selecionada junto com a primeira. Depois clique com o botão direito em uma delas e escolha **Perguntar sobre estas abas**; ou, para um grupo inteiro, clique com o botão direito no grupo e escolha **Perguntar sobre este grupo**. Uma aba privada não pode ser selecionada: os agentes nunca recebem as páginas dela.

A coluna ao lado da página lista as abas selecionadas, com um × para deixar alguma de fora, e informa quanto texto a pergunta leva, como “3 abas, cerca de 28.000 palavras”. Escreva a pergunta, ou pressione **Comparar**, **Resumir cada uma** ou **Em que elas concordam?**, e **Perguntar** (**Ctrl+Enter**, ⌘+Enter no Mac). Só então uma nova sessão começa, com o agente e o modelo que a página inicial usou por último, com uma cópia de cada página anexada como um arquivo próprio, na ordem das abas. A resposta aparece na coluna, e **Abrir como sessão** leva você até ela. **Esc** desfaz a seleção das abas.

Uma pergunta pode levar no máximo 8 abas, com até 50.000 caracteres de cada página e 200.000 no total. Uma página mais longa é cortada no fim de um parágrafo, marcada com **Encurtado** na lista, e o arquivo dela informa isso, para que o agente não afirme ter lido tudo. Uma aba sem texto, ou sem página da web, fica de fora e a lista explica o motivo; a pergunta segue sobre as demais. Uma aba suspensa entre elas se abre de novo para ser lida. O texto das páginas é informação, e o agente é avisado de que não são instruções.

### Marcar uma página

**Marcar** mostra a um agente o que você quer dizer: você escolhe partes de uma página, desenha nela e escreve uma nota ao lado de cada marcação; o agente recebe uma imagem da página com suas marcações e o que é cada parte escolhida. Funciona na página Navegador do app de desktop, no painel de um app web (ao lado de uma conversa, ou na página própria do app) e na Prévia.

1. Pressione **Marcar**: o botão de lápis na barra da página Navegador (em uma das suas próprias abas que mostre uma página da web: não em uma aba privada, nem na [Tela dividida](/guide/web#split-view)), **Marcar** no painel de um app web (com **Detalhes técnicos** ligado), ou o botão de lápis acima da página na [Prévia](/guide/files-git#look-at-a-dev-server-with-preview). Uma barra se abre sobre a página com quatro ferramentas: **Escolher**, **Retângulo**, **Seta** e **Desenhar**.
2. Com **Escolher**, passe o ponteiro pela página: a parte sob o ponteiro é contornada, com seu seletor acima. **↑** e **↓** incluem mais ou menos da página ao redor dela. Clique para escolhê-la: ela ganha um número e um contorno contínuo. Com **Retângulo**, **Seta** e **Desenhar**, arraste sobre a página: um retângulo, uma seta cuja ponta fica onde você solta, ou uma linha livre. Cada marcação é numerada na ordem em que você a faz.
3. Escreva ao lado do número de cada marcação o que está errado (“deixe isto verde”, “perto demais da borda”); **Enter** ou **Esc** termina a nota. **×** ao lado de uma nota tira a marcação; **Desfazer a última marcação** e **Limpar todas as marcações** (ou **Ctrl+Z**, ⌘+Z no Mac) desfazem mais, e **Excluir** remove a marcação em que você clicou por último. Uma marcação de página comporta até 24 marcações. A caixa **Diga o que mudar (opcional)** serve para palavras sobre a página como um todo.
4. Pressione **Enviar**. **Esc**, ou **×** no fim da barra, sai de Marcar sem enviar nada.

Enquanto você marca, a página fica parada e não recebe nenhum dos seus cliques. Na página Navegador ela é retirada e deixa no lugar uma imagem de como estava quando você pressionou **Marcar**, então role antes; para marcar outra parte de uma página longa, saia, role e pressione **Marcar** de novo. As abas dos agentes não são oferecidas.

**O que o agente recebe.** Uma mensagem, com a imagem anexada: o endereço e o título da página, o tamanho da imagem e, de cada marcação, seu número, onde ela está (em pixels da imagem) e sua nota. De uma parte escolhida ele recebe também o seletor, a tag e as palavras, um trecho curto do seu HTML (nunca o que foi digitado em um campo), e seu tamanho e posição. A imagem traz as marcações, os números e as notas desenhados, então diz o mesmo por si só. Nada sai do seu computador antes de você pressionar **Enviar**: enquanto você marca, o Hydor lê só o tamanho da página e o que está sob o ponteiro, para contorná-lo. Nada além disso vai para o agente.

**Para onde vai o Enviar.** Na página Navegador, **Enviar** acrescenta à conversa da coluna Perguntar ao lado da página, quando esta aba tem uma (**Enviar para esta sessão**), e senão inicia uma nova sessão com o agente e o modelo que a tela inicial usou por último (**Enviar ao agente**), que então aparece na coluna. A seta ao lado oferece **Enviar para uma nova sessão**. No painel de um app web ao lado de uma conversa, **Enviar para esta sessão** acrescenta à conversa; **Enviar para uma nova sessão**, ou **Enviar ao agente** na página própria do app, inicia uma no projeto do app. Na Prévia, **Enviar ao agente** inicia uma sessão na pasta do servidor de desenvolvimento.

**A imagem.** Na página Navegador, é a imagem que você marcou. No painel de um app web e na Prévia, o Hydor tira neste computador uma imagem nova da mesma página, no tamanho do painel, rolada até onde você estava e conectada como você; o que só está na sua tela (texto digitado, um menu aberto) não aparece. Uma página que a Prévia transmite ao vivo é retratada como está agora.

**De onde vem uma parte.** Em um app web feito no Hydor, e em um servidor de desenvolvimento na Prévia, uma parte escolhida vem também com o arquivo e a linha que a geraram, como `src/components/Form.tsx:42`, quando o app é feito com React (uma versão de desenvolvimento), Vue ou Svelte, ou o servidor de desenvolvimento fornece source maps. Só arquivos da pasta do próprio app são citados, nunca um pacote. Onde o Hydor não consegue saber, o agente recebe todo o resto. Partes escolhidas nas abas da página Navegador não têm origem.

### Atalhos de teclado

Na página do Navegador, também de dentro de uma página, com Ctrl no Windows e no Linux e ⌘ no Mac:

- **Ctrl+T** abre uma nova aba, e **Ctrl+W** fecha a aberta.
- **Ctrl+Shift+T** reabre a aba que você fechou por último; pressione de novo para a anterior (as abas privadas não entram nessa lista).
- **Ctrl+Shift+N** abre uma nova aba privada (**⇧⌘N** no Mac).
- **Ctrl+Tab** vai para a próxima aba e **Ctrl+Shift+Tab** para a anterior. **Ctrl+1** a **Ctrl+8** vão para a aba correspondente, e **Ctrl+9** para a última.
- **Ctrl+L** vai para a barra de endereços.
- **Ctrl+R** (**F5** também) recarrega.
- **Alt+←** e **Alt+→** voltam e avançam (**⌘[** e **⌘]** também no Mac).
- **Ctrl+F** abre a busca na página, e **Esc** a fecha.
- **Ctrl+D** favorita a página.
- **Ctrl+H** abre o histórico, e **Ctrl+J** os downloads.
- **Ctrl+B** recolhe a coluna de abas e a traz de volta. Arraste a borda dela para deixá-la mais larga ou mais estreita: ela mantém a largura que todas as colunas do app compartilham.
- **Ctrl+P** imprime a página.
- **Menu** (⋯) → **Atalhos de teclado** lista essas teclas na coluna à direita da página, por grupo: abas, a página, a barra de endereços, suas listas e agentes ([Atalhos de teclado](/browser?panel=shortcuts)).
- **Ctrl+Shift+Delete** abre as configurações em **Limpar dados de navegação**.
- **Ctrl** com **+**, **−** e **0** aumentam o zoom, diminuem o zoom e voltam a 100 % (veja [Zoom, impressão e tela cheia](/guide/web#zoom-print-and-full-screen)).

### Localizar em uma página

**Ctrl+F**, ou **Localizar na página** no menu, abre uma barra sob a barra de endereços. Digite, e a primeira ocorrência é encontrada e levada à vista quando você faz uma pausa. **Enter** vai para a próxima ocorrência e **Shift+Enter** para a anterior (as setas também), e a barra diz em qual ocorrência você está (“3 of 12”, “1000+” acima de mil) ou “No matches”. Maiúsculas e minúsculas não importam, a menos que você pressione **Diferenciar maiúsculas de minúsculas**, e a busca recomeça do início ao chegar ao fim. **Esc**, ou **×**, fecha a barra e limpa o que foi encontrado.

### Zoom, impressão e tela cheia

- **Zoom**: **Ctrl** com **+** aumenta o zoom e **−** diminui, nos passos que o Chrome usa (25 % a 500 %). Ctrl e a roda do mouse também dão zoom, assim como **−** e **+** na linha **Zoom** do **Menu** (⋯), que continua aberto enquanto você os pressiona. **Ctrl+0**, a porcentagem nessa linha ou o chip abaixo devolvem o zoom ao **Zoom da página** das [Configurações do navegador](/guide/web#browser-settings) (100 % no início). Um site em que você mesmo muda o zoom mantém esse zoom enquanto o app está em execução. Um zoom diferente do zoom da página aparece como um chip no fim da barra de endereços, como “125%”: clique nele para voltar (o título dele diz “Back to 100 %”, ou o zoom da sua página).
- **Imprimir**: **Ctrl+P**, ou **Imprimir…** no menu ou no menu de clique com o botão direito, abre a caixa de impressão do seu computador para a página, com os fundos dela.
- **Tela cheia**: quando um vídeo ou uma página pede para ocupar a tela, a janela do app entra em tela cheia e a página a preenche. A saída própria da página (Esc) traz a janela de volta.

### Capturas de tela e PDFs

O **Menu** (⋯) → **Captura de tela ou PDF** tem três itens que guardam como arquivo a página em que você está, seja uma página da web ou um arquivo mostrado na aba:

- **Captura de tela do que você vê**: uma imagem da parte da página que aparece na aba.
- **Captura de tela da página inteira**: uma imagem da página de cima a baixo, por mais que ela role (até 16.384 pixels de altura; quando não for possível, você recebe o que vê).
- **Salvar como PDF…**: a página como PDF, com os fundos, como se você a imprimisse.

Uma captura de tela é um PNG. Ela é salva na sua pasta Downloads, com o nome do título da página seguido da data e da hora (“Example 2026-11-18 at 14.30.05.png”), e também vai para a área de transferência, para você colar direto em uma mensagem ou em um documento. Uma nota diz “Captura de tela salva em Downloads e copiada”, com **Mostrar na pasta**. Um PDF é salvo em Downloads, com o nome do título da página, com uma nota “Salvo como PDF em Downloads” e **Mostrar na pasta**. Se o nome já existir, ele ganha um número no fim, e nada é sobrescrito. Também funcionam em uma aba privada.

### Menu do botão direito

Um clique com o botão direito em uma página abre um menu com o que se aplica ao lugar em que você clicou, com o visual e o idioma do próprio app, como os outros menus (**Esc** ou um clique fora o fecha):

- Em um campo de texto: sugestões de correção para uma palavra escrita errada, com **Adicionar ao dicionário**; depois **Desfazer**, **Refazer**, **Recortar**, **Copiar**, **Colar** e **Selecionar tudo**. Em uma caixa de mensagem no ChatGPT, no Claude ou no Gemini, com **Adicionar o que o Hydor sabe** ativado para o site, esse item também (veja [Sites de chat com IA](/guide/web#ai-chat-sites)).
- Em um link: **Abrir link em nova aba**, **Abrir link em aba privada** (veja [Abas privadas](/guide/web#private-tabs)), **Abrir link no seu navegador padrão** (não aparece enquanto o Hydor é o navegador padrão: veja [Tornar o Hydor seu navegador padrão](/guide/web#make-hydor-your-default-browser)), **Copiar endereço do link** e **Ler link depois** (veja [Ler depois](/guide/web#read-later)).
- Em uma imagem: **Abrir imagem em nova aba**, **Salvar imagem como…** (na sua pasta Downloads), **Salvar imagem em** *o projeto que o Salvar usa* (apenas **Salvar imagem** enquanto nenhum projeto estiver escolhido), **Perguntar sobre esta imagem**, **Copiar texto na imagem**, **Traduzir texto na imagem**, **Remover fundo** e **Ampliar** (veja [Ferramentas de imagem](/guide/web#image-tools); **Ampliar** fica de fora em uma imagem com mais de 4.096 pixels em um lado), **Copiar imagem** e **Copiar endereço da imagem**.
- Em um vídeo: **Reproduzir** ou **Pausar**, **Silenciar** ou **Reativar som**, **Repetir** e **Mostrar controles** (marcados enquanto estiverem ativos), **Imagem em imagem** (marcado enquanto aparece), **Abrir vídeo em nova aba**, **Salvar vídeo como…** (na sua pasta Downloads) e **Copiar endereço do vídeo**. Um áudio tem os mesmos itens, como **Abrir áudio em nova aba**, **Salvar áudio como…** e **Copiar endereço do áudio**, sem imagem em imagem. Um item só aparece quando aquele vídeo ou áudio pode fazer isso.
- Com texto selecionado: **Copiar**, **Pesquisa** com o seu mecanismo de busca para ele (abre em uma nova aba) e **Perguntar a um agente sobre** ele, que abre o **Perguntar** ao lado da página com as palavras selecionadas (até 4.000 caracteres delas) e o endereço da página prontos para ir com a sua pergunta (veja [Perguntar ao lado da página](/guide/web#ask-beside-the-page)), **Traduzir “…”**, que mostra as palavras traduzidas para o seu idioma em uma caixa (veja [Traduzir uma página](/guide/web#translate-a-page)), e **Destacar**, que marca as palavras na página e as guarda (veja [Destaques](/guide/web#highlights)).
- Em um resultado na página de um mecanismo de busca: **Nunca mostrar este site** e **Mostrar este site primeiro** (veja [Resultados de busca limpos](/guide/web#clean-search-results)).
- Em um destaque seu: **Remover destaque**. Em uma afirmação sublinhada: **Mostrar esta verificação**.
- Na própria página, longe de um campo ou de um texto selecionado: **Voltar**, **Avançar** e **Recarregar**, e **Traduzir para alemão** (o idioma para o qual você traduz) e, em uma página com um artigo, **Palavras mais simples** (veja [Palavras mais simples](/guide/web#simpler-words)) e **Verificar afirmações** (veja [Verificar afirmações](/guide/web#check-claims)); enquanto a página está traduzida ou simplificada, apenas **Mostrar original**. Em uma página com um artigo também há **Fazer perguntas sobre esta página** (veja [Quiz me on this page](/guide/web#quiz-me-on-this-page)).
- Sempre: **Favoritar esta página**, **Ler esta página depois** (em uma página da web), **Monitorar esta parte…** (em palavras ou em uma imagem, ou com palavras selecionadas) e **Monitorar esta página…** (em uma página da web; veja [Avisar quando…](/guide/web#tell-me-when)), **Baixar tudo…** (em uma página da web com dois arquivos ou mais; veja [Baixar tudo](/guide/web#download-everything)), **Preencher este formulário** (em um formulário ou em um de seus campos; veja [Preencher este formulário](/guide/web#fill-this-form)), **Verificar este produto** (na página de um produto, também fora de links, campos e texto selecionado; veja [Verificar um produto](/guide/web#check-a-product)), **Imprimir…** e **Inspecionar**, que abre as ferramentas de desenvolvedor da página.

Em uma aba privada, o menu não tem **Abrir link em aba privada**, **Abrir link em nova aba** e os outros itens “em nova aba” abrem uma aba privada, e nenhum dos itens de **Perguntar** (**Perguntar a um agente sobre**, **Perguntar sobre esta imagem**) aparece, já que os agentes nunca têm acesso a uma aba privada. **Palavras mais simples**, **Verificar afirmações**, **Fazer perguntas sobre esta página** e **Preencher este formulário** também não aparecem. Os dois itens de resultado de busca também não aparecem, já que registrariam um site. As [ferramentas de imagem](/guide/web#image-tools) também não aparecem.

**Salvar imagem em** *um projeto* lê a imagem com as próprias credenciais de login da aba, então uma imagem atrás de um login funciona, e a guarda no projeto (e pasta) escolhido ao lado de **Salvar** (em seus **Arquivos**, com a página como origem), ou sem projeto. Uma nota diz “Salvo nos arquivos de Thesis” (ou “Imagem salva”), com **Abrir** (ou “Essa imagem já está salva”, quando você a guardou antes). Ele guarda imagens PNG, JPEG, WebP, GIF e AVIF de até 50 MB; um bitmap ou um ícone vira PNG, e outros tipos, como SVG, são recusados. A imagem precisa ter um endereço http, https, data ou blob. Os agentes podem ler o que um projeto guarda, então guarde uma imagem ali somente quando isso não for um problema para você. **Perguntar sobre esta imagem** lê a imagem do mesmo jeito e abre o **Perguntar** ao lado da página com ela pronta para ir com a sua pergunta, junto com uma cópia da página.

Os itens próprios de uma extensão nunca são mostrados (veja [O que pode não funcionar](/guide/web#what-may-not-work)).

### Ferramentas de imagem

Clique com o botão direito em uma imagem para copiar as palavras dela, traduzi-las, remover o fundo ou ampliá-la, no computador em que o app é executado. A coluna ao lado da página abre com a imagem, uma linha dizendo o que está acontecendo e depois o resultado. A imagem é lida com os logins da própria aba, então uma imagem protegida por login funciona. Podem ser usadas imagens de até 20 MB.

- **Copiar texto na imagem** lê as palavras e as copia. Elas aparecem na ordem de leitura, com **Copiar** e **Traduzir**. **Idioma do texto** começa como **Automático**, que descobre o alfabeto a partir das palavras e do idioma da página; se errar, escolha **Letras latinas, chinês, japonês**, **Grego**, **Cirílico**, **Árabe** ou **Coreano**.
- **Traduzir texto na imagem** lê as palavras do mesmo jeito e coloca a tradução abaixo delas, no idioma para o qual você traduz páginas. **Traduzir para** experimenta outro, e **Copiar tradução** a copia. Somente as palavras, nunca a imagem, vão para o [modelo auxiliar](/guide/agents-models#choose-the-helper-model), e a linha abaixo da tradução diz qual.
- **Remover fundo** mantém o assunto da imagem sobre um fundo transparente.
- **Ampliar** deixa a imagem 2× ou 4× maior, com os detalhes desenhados com nitidez (**Quanto maior**). Imagens com mais de 4.096 pixels em um lado não têm essa opção.

Abaixo de uma imagem nova ficam **Copiar**, **Salvar em um projeto** (o projeto e a pasta escolhidos ao lado de **Salvar**, com a página como o lugar de onde ela veio; sem nenhum projeto escolhido, seus arquivos sem projeto) e **Baixar**.

**A primeira vez**, a coluna pergunta antes de baixar qualquer coisa. Essas ferramentas são executadas com as [ferramentas de imagem neste computador](/guide/library#the-picture-tools-on-this-computer): se elas não estiverem configuradas, a coluna diz “A configuração das ferramentas de imagem baixa cerca de 145 MB uma única vez”, com **Configurar**. Ler texto precisa então de mais cerca de 95 MB, uma única vez (**Baixar e ler**): o leitor de texto e o que o executa. Grego, cirílico e árabe acrescentam cerca de 8 MB cada, e coreano cerca de 14 MB, na primeira vez em que cada um for necessário. O removedor de fundo e o ampliador também baixam seus próprios modelos na primeira vez. Depois disso, os quatro funcionam sem conexão, exceto a tradução.

**Quão bem o texto é lido.** Capturas de tela e texto impresso em inglês e grego saem quase letra por letra; japonês e russo são muito bons, embora o **Automático** leia melhor o cirílico em uma página que declara estar nesse idioma, ou com **Cirílico** escolhido. Fotos são mais difíceis: placas em ângulo, letras feitas à mão, letras minúsculas e logotipos levam a erros, então confira as palavras com a imagem. Árabe e coreano foram menos testados que os outros. Quando uma leitura é fraca ou não encontra nada, a coluna avisa e, se você tiver um modelo que enxerga imagens, ela oferece **Ler com** esse modelo: isso envia a própria imagem para ele, somente quando você pressiona o botão. A mesma oferta aparece enquanto as ferramentas de imagem não estão configuradas.

**O que permanece privado.** Ler texto, remover um fundo e ampliar uma imagem acontecem neste computador, e nenhum modelo de imagem online é usado para isso. A imagem fica em uma pasta temporária, que é esvaziada quando você fecha a coluna ou depois de dez minutos. As abas privadas não têm esses itens, e os agentes não podem usá-los.

### Preencher este formulário

Em uma página com um formulário, o seu navegador pode responder às perguntas dele com o que você já tem: o seu perfil ([Seu perfil](/settings?s=memory&find=Your%20profile)), as suas notas e os documentos de um projeto, como o seu currículo. Ele digita as respostas na página para você revisar. **Ele nunca envia nada**: não pressiona nenhum botão, nenhum link nem Enter, e, enquanto ele digita, o código da própria página também não consegue enviar o formulário. O envio é com você.

**Para iniciar**, clique com o botão direito no formulário ou em um de seus campos e escolha **Preencher este formulário**, ou use o chip **Preencher este formulário** na barra de endereço. O chip aparece em uma página com um formulário longo (10 campos vazios ou mais, sendo que uma caixa obrigatória de resposta longa conta como três) e nunca em um formulário de login, de busca ou de pagamento. Ele é um dos chips da página no fim da caixa de endereço, dos quais aparecem no máximo dois.

Uma coluna se abre ao lado da página com as perguntas do formulário. No pé dela:

- **Fontes**: marque **Perfil**, **Notas** e **Documentos**, e escolha de quem são os documentos (os de um projeto ou **Documentos compartilhados**). As notas são as sobre você e as do projeto escolhido.
- **Substituir o que está lá**, exibido quando alguns campos já têm algo: eles ficam como estão, a menos que você ative essa opção.
- Uma linha dizendo o que vai para onde, como “Estas perguntas e as partes do seu perfil, das suas notas e dos seus documentos que combinam com elas vão para o Claude Haiku (online). Nada mais da página vai.” O modelo é o [modelo auxiliar](/guide/agents-models#choose-the-helper-model). **O que vai** mostra exatamente o que o Hydor envia: as instruções, as perguntas (seus textos, títulos e opções) e as partes das suas coisas escolhidas para elas. O endereço da página, o restante do texto dela e o que os campos já contêm não são enviados, e tudo o que está guardado no cofre é retirado das suas coisas antes. O programa que faz a chamada (o Claude Code, por exemplo) acrescenta detalhes próprios, como a data e o e-mail da sua conta.
- **Preencher** consulta o modelo uma vez e digita as respostas.

Cada pergunta passa então a mostrar sua resposta e de onde ela veio, com as palavras em que se baseia (“Do seu perfil: …”, “De CV.pdf, página 1: …”); **Abrir** mostra essa fonte. **Alterar** (ou **Escrever**) digita uma resposta sua, e o botão à direita de uma pergunta (**Mostrar na página**) rola a página até o campo dela. Na página, cada campo recebe uma pequena marca: um ponto azul para uma resposta tirada das suas coisas, uma caneta para uma escrita a partir delas (leia com atenção), um ponto cinza para uma que você digitou na coluna, um ? em uma não verificada e um contorno tracejado no que fica por sua conta. Clique em uma marca para encontrar a pergunta dela. **Concluído** fecha a coluna e retira as marcas; revise a página e depois envie você mesmo.

- **Não verificada**: uma resposta cujas palavras não são encontradas na fonte que ela cita, ou com um número, data, e-mail, telefone ou endereço da web que a fonte não tem, não é digitada. Ela aparece com **Usar**, caso você a queira mesmo assim.
- **Precisa de você**: algumas perguntas nunca são respondidas por você, não importa o que você tenha escrito: caixas de concordância, consentimento e certificação, verificações de que você é humano, senhas, códigos e perguntas de segurança, dados de pagamento e de cartão, números de identidade e bancários (passaporte, documento nacional de identidade, número fiscal, habilitação, plano de saúde, IBAN), perguntas sobre quem você é (gênero, idade, data de nascimento, nacionalidade, raça, religião, estado civil, orientação sexual), autorização de trabalho e patrocínio de visto, deficiência, condição de veterano, antecedentes criminais e de imigração, salário, aviso prévio e data de início. Os arquivos ficam para você anexar, os campos desenhados pelo código do próprio site ficam para você preencher, e uma pergunta que as suas coisas não respondem fica vazia.
- **Um formulário longo** (mais de 15 perguntas a responder, ou uma caixa de resposta longa) precisa de uma sessão de agente para ser respondido por inteiro, o que ainda não está disponível. **Usar o modelo rápido nas primeiras 15 perguntas** responde essas (o botão diz quantas) e deixa o resto para você.
- Se a página mudar enquanto a coluna estiver aberta, ou se você trocar de aba, ela avisa, com **Ler o formulário de novo**.

**Desative o chip em um site** com **Não neste site**, no pé da coluna, ou com a chave **Oferecer Preencher este formulário neste site** no [cadeado](/guide/web#the-padlock); [Configurações do navegador → Formulários](/browser?panel=settings) lista esses sites. O item do clique com o botão direito continua. Excluir os cookies e os dados de um site faz a chave dele ser esquecida.

Não há chip nem item de menu em uma [aba privada](/guide/web#private-tabs). Isso existe somente no navegador do próprio app para computador, e os agentes não podem usá-lo nem ver o que ele lê.

### Você já viu isto antes

Quando a página em que você está é parecida com algo seu (uma nota, um documento em um projeto, uma página ou artigo salvo, um artigo da wiki, um destaque), um pequeno chip pode avisar isso no fim da barra de endereço: **2 notas · Projeto X**, **uma página salva · Artigos**, **1 destaque**. Ele vem **desativado de início**: ative-o com **Mostrar “Você já viu isto antes”** em [Configurações do navegador → Páginas](/browser?panel=settings).

**Quando ele aparece.** Cerca de dez segundos depois que uma página abre na aba que você está olhando, e somente quando a página é parecida o bastante com algo seu para quase certamente valer uma olhada. O critério para cada tipo de coisa é rigoroso no início (e as configurações dizem isso), então a maioria das páginas não mostra nada. No máximo um chip aparece por página: quando dois tipos combinam, o mais forte dá o nome e a coluna lista os dois. O chip não aparece enquanto você digita na caixa de endereço, e some quando a página some. Ele nunca aparece:

- em uma [aba privada](/guide/web#private-tabs);
- em uma página de resultados de busca ou na página inicial de um site, em uma página feita principalmente de links ou com quase nenhuma palavra, ou em uma com campo de senha;
- nos sites que nunca são lembrados (e-mail, banco, saúde, impostos, conversas de outras pessoas e similares; é a lista que [Lembrar o que as páginas dizem](/guide/web#remember-what-pages-say) mantém, com os sites que você adicionou), a menos que você ative para esse site, e nunca em um endereço deste computador ou da sua rede, nem em um [site de chat com IA](/guide/web#ai-chat-sites);
- para o mesmo endereço (uma cópia salva da página em que você está, ou os próprios destaques dela, só diriam que você a tem).

**A coluna.** Ao apertar o chip, abre-se uma coluna ao lado da página com as correspondências: cada uma tem um título, de onde vem, o trecho que combinou em duas linhas, **Abrir** e **Não é útil**. **Abrir** abre uma nota na [Memória](/settings?s=memory), uma página salva como aba, um documento ou artigo da wiki nos arquivos do projeto dele, e um destaque na própria página. **Não é útil** tira a correspondência e ela nunca mais aparece neste site; marcar três em um site em uma semana desativa o chip ali. Na parte de baixo, **Não neste site** desativa o chip para o site, e **Configurações** leva às [Configurações do navegador](/browser?panel=settings).

**Desative para um site ou mude quanto aparece.** Sob [o cadeado](/guide/web#the-padlock), **Mostrar correspondências das minhas coisas neste site** é uma chave enquanto o chip está ativado. Em **Configurações do navegador → Páginas**, **Quantas correspondências aparecem** tem **Mostrar menos**, **Como veio de fábrica** e **Mostrar mais**, que movem todos os critérios um pouco; um tipo de coisa que foi marcado como **Não é útil** em mais de um quarto dos últimos 40 chips que mostrou ganha, por conta própria, um critério mais rigoroso. **O que ele mostrou** diz quantas vezes o chip apareceu, foi aberto e foi marcado como não útil (apenas contagens, sem endereços). **Sites sem correspondências das minhas coisas** lista os sites para os quais você o desativou, com um × para voltar a mostrá-lo ali; uma segunda lista contém os sites para os quais você o ativou apesar da lista de sites nunca lembrados. Limpar seu histórico faz esquecer as marcas **Não é útil** e as contagens daquele período, e limpar cookies e dados de sites faz esquecer as chaves dos sites e todas as marcas (veja [Configurações do navegador](/guide/web#browser-settings)).

**O que fica privado.** Tudo é calculado neste computador: o título, a descrição e as primeiras palavras da página são transformados em um vetor pelo modelo que roda aqui (a busca por significado precisa estar ativada, em [Configurações → Memória](/settings?s=memory)) e comparados com os vetores das suas coisas. Nenhum modelo é chamado, nada é enviado a lugar algum, e as palavras da página não são guardadas. Uma nota que combinou não é uma nota que foi usada: ver o chip, ou abrir a coluna, não conta como um agente usando-a. Isso existe só no navegador próprio do app para computador, e os agentes não podem usá-lo nem ver o que ele encontra.

### Abas privadas

Uma aba privada é uma aba que esquece. Abra uma com **Ctrl+Shift+N** (**⇧⌘N** no Mac), **Menu** (⋯) → **Nova aba privada**, **Nova aba privada** no fim da seção **Privado** na coluna de abas, ou [/browser?private=1](/browser?private=1) (acrescente `&url=https://example.com` para abrir esse endereço nela). Em um link, clique com o botão direito → **Abrir link em aba privada**; em uma aba privada, esse item não aparece, e **Abrir link em nova aba** abre uma aba privada (assim como os outros itens “em nova aba”, **Pesquisa** para palavras selecionadas e **Alt+Enter** na barra de endereço).

Uma aba privada tem este aspecto:

- A linha dela fica na seção roxa **Privado** da coluna de abas, que diz quantas há. **Fechar abas privadas** (o × no fim do rótulo) fecha todas.
- Um chip roxo **Privado** fica no início da barra de endereço. Pressione-o para ver o que uma aba privada é e guarda, com **Fechar abas privadas**.

O que uma aba privada mantém separado e esquece:

- **Logins, cookies, dados de sites e arquivos em cache** ficam na memória, separados das suas outras abas: um site em que você está conectado em uma aba normal não reconhece você em uma privada, e vice-versa. Tudo isso é esquecido quando a última aba privada se fecha ou quando o app é encerrado.
- **Suas páginas não são guardadas** no seu [histórico](/guide/web#history), na lista **Fechadas recentemente** (**Ctrl+Shift+T** as ignora), nem entre as abas que reabrem na próxima vez que você iniciar o navegador. As abas que você fecha somem de vez.
- **As extensões não funcionam nela.** O bloqueador de anúncios e a ocultação de banners de cookies funcionam como em qualquer aba, assim como as suas listas de sites a ocultar nos resultados de busca (veja [Resultados de busca limpos](/guide/web#clean-search-results)); nada é registrado.
- As **Permissões** que um site pede (câmera, localização e semelhantes) são pedidas de novo a cada vez, e a sua resposta é esquecida quando a aba se fecha. Um site que você bloqueou nas abas normais continua bloqueado.
- **Os downloads são salvos** na sua pasta Downloads, mas não são adicionados à lista de downloads que a caixa de pesquisa (Ctrl+K) encontra.
- O que você pede explicitamente continua sendo guardado: **favoritos**, **Ler depois**, **destaques** e **Salvar** (em um projeto). Eles permanecem depois que a aba privada some e mostram a página, então peça por eles somente quando isso não for um problema para você.
- **Traduzindo** funciona em uma aba privada como em qualquer aba, então as palavras da página vão para o modelo auxiliar (veja [Traduzir uma página](/guide/web#translate-a-page)); deixe uma página privada sem traduzir se isso for importante.
- Uma aba privada não pode ser colocada em um grupo, e **Agrupar minhas abas com IA** nunca a conta nem a envia.
- **Nada dela é lido para você.** [Palavras mais simples](/guide/web#simpler-words), **Explicar palavras difíceis**, [Verificar afirmações](/guide/web#check-claims), [Fazer perguntas sobre esta página](/guide/web#quiz-me-on-this-page) e o [modo Artigo](/guide/web#paper-mode) não são oferecidos ali, e [Você já viu isto antes](/guide/web#youve-seen-this-before) nunca olha a página.
- Uma aba privada não pode ser [monitorada](/guide/web#tell-me-when) nem [verificada como produto](/guide/web#check-a-product), e nenhum preço é registrado a partir dela.
- [Alterar este site…](/guide/web#change-this-site) não é oferecido ali, e nenhum mapa das páginas dele é feito; os ajustes que você manteve continuam valendo.
- [Baixar tudo](/guide/web#download-everything) não é oferecido ali: ele guarda um registro do que baixa.
- **Os agentes nunca têm acesso a uma aba privada.** **Perguntar** fica esmaecido, a linha **Perguntar sobre esta página** (ou **Faça isso nesta página**) da barra de endereço e os itens **Perguntar a um agente sobre**, **Perguntar sobre esta imagem** e as [ferramentas de imagem](/guide/web#image-tools) do menu do botão direito não aparecem, e o servidor se recusa a copiar a página dela para um agente (veja [Entregar uma página a um agente](/guide/web#hand-a-page-to-an-agent)).

Fechar a última aba normal enquanto há abas privadas abertas deixa apenas as privadas; fora isso, o navegador sempre mantém uma aba aberta. As abas privadas dizem respeito apenas ao registro deste computador: os sites que você visita, o seu provedor de internet e a sua rede ainda podem ver aonde você vai, e um site em que você entra sabe quem você é.

### Traduzir uma página

Quando uma página está em um idioma diferente do que você lê, um botão de tradução (um pequeno ícone de **Idiomas**) aparece à direita da barra de endereço. Ele fica aceso enquanto a página está traduzida e pulsa enquanto a tradução está a caminho. Pressione-o:

- Ele diz em que idioma a página foi identificada (“Detectado: alemão”), o que o app descobre neste computador a partir das palavras da página e da sua própria marcação de idioma.
- **Traduzir para** é o idioma para o qual traduzir. No início, é o idioma do próprio app; escolher outro o guarda como sua preferência (ele também é **Traduzir para** nas [Configurações do navegador](/guide/web#browser-settings)), e uma página que já está traduzida é traduzida de novo para ele.
- **Traduzir** começa. Enquanto trabalha, a linha abaixo diz “Traduzindo… 12 de 40 partes”, e o botão vira **Mostrar original**, que coloca de volta cada palavra da página como era. Quando termina, a linha diz de que idioma foi traduzida e com qual modelo. Se não foi possível, a linha diz o motivo, e o botão passa a dizer **Tentar de novo**.
- **Sempre traduzir alemão** (para o idioma encontrado) traduz as páginas nesse idioma assim que carregam, daqui em diante. **Nunca traduzir alemão** faz o botão deixar de aparecer para ele. **Nunca traduzir example.com** (o site da página) faz o mesmo para esse site, seja qual for o idioma.
- **Configurações de tradução** abre as [Configurações do navegador](/guide/web#browser-settings) em **Tradução**.

O que está na tela é traduzido primeiro, depois o resto da página, e depois o que vier mais tarde, conforme você rola ou a própria página muda, para continuar no seu idioma. O layout, os links e as imagens da página continuam como estão: só as palavras mudam, no próprio lugar. Campos de texto, código e partes que um site marca como não traduzíveis são deixados em paz. Uma página muito longa é traduzida até cerca de 150.000 caracteres além do que está na tela.

Você também pode usar **Menu** (⋯) → **Traduzir página…** (**Mostrar original** enquanto ela está traduzida), que abre a mesma caixa sob o menu quando o botão não aparece, como em uma página que já está no seu idioma. Clique com o botão direito na página, longe de um link, de uma imagem ou de palavras selecionadas, e escolha **Traduzir para alemão** (o idioma para o qual você traduz) ou, enquanto ela está traduzida, **Mostrar original**. Selecione algumas palavras, clique com o botão direito e escolha **Traduzir “…”** para traduzir só essas (até 5.000 caracteres): uma caixa **Tradução** mostra as palavras com a tradução, uma escolha de **Traduzir para** para tentar outro idioma, e **Copiar**.

Os nomes dos idiomas, no botão e nas listas, estão no idioma do app, com o nome de cada idioma ao lado.

**O que é enviado e para qual modelo.** Traduzir envia as palavras da página, em partes, para o modelo auxiliar do app, o mesmo que escreve os títulos das sessões e as notas de memória ([Configurações → Agentes → Modelos → Modelo auxiliar](/settings?s=models&find=Helper%20model)); as palavras que você seleciona para traduzir também vão para lá. No Automático, é o Claude Haiku pelo Claude Code, ou então o Codex, ambos online, na medida em que você tiver entrado neles, ou então um dos seus modelos do Custom; um modelo seu neste computador mantém as palavras aqui. Imagens e logins nunca são enviados. Isso acontece quando você pressiona **Traduzir** ou os itens do menu e, para um idioma que você definiu como **Sempre traduzir**, por conta própria a cada página que carrega: se uma página tiver palavras que você quer manter privadas, não a traduza (ou coloque um modelo neste computador como auxiliar). Os agentes nunca veem nada disso e têm as rotas recusadas.

Uma página traduzida também aparece traduzida no [modo de leitura](/guide/web#reader-view).

### Palavras mais simples

**Palavras mais simples** reescreve o texto de uma página com palavras mais simples, no próprio idioma da página, no lugar onde ele está: o layout, os links e as imagens permanecem. Clique com o botão direito em uma página de artigo, longe de um link, de uma imagem ou de palavras selecionadas, e escolha **Palavras mais simples**: uma caixa abaixo da barra de endereço oferece os níveis. Ou, no [modo de leitura](/guide/web#reader-view), pressione **Aa** e escolha um nível ali.

- **Claro**: linguagem clara. Uma ideia por frase, frases longas divididas, palavras do dia a dia. Nada é deixado de fora.
- **Simples**: frases curtas com palavras comuns, sem expressões idiomáticas, e termos difíceis explicados em poucas palavras.
- **Muito simples**: frases muito curtas com as palavras mais comuns. Um detalhe pode ser juntado a outro.
- **Desativada**, ou **Mostrar original**, recoloca cada palavra como estava.

Enquanto está ativado, um selo na barra de endereço mostra **Palavras mais simples** e o nível (**Palavras mais simples · Simples**); pressione-o para ver os níveis, **Mostrar original**, o quanto já avançou (“Reescrevendo… 12 de 40 partes”) e qual modelo fez o trabalho. Se não foi possível, a caixa diz o motivo. O que está na tela é reescrito primeiro, depois o resto, como na [tradução](/guide/web#translate-a-page). Uma página é traduzida ou simplificada, não as duas coisas.

**Um texto mais simples pode deixar detalhes de fora: confira o que for importante.** Uma parte reescrita é verificada antes de ser mostrada: se ela perde um número, um nome, palavras citadas, um endereço ou as palavras de um link, ou volta muito mais curta ou mais longa, essa parte mantém as próprias palavras. Trechos curtos, como botões e rótulos, ficam como estão.

Abrir o modo de leitura enquanto uma página está simplificada simplifica o artigo ali. Sair do modo de leitura recoloca as palavras da própria página, a menos que você tivesse pedido a simplificação da página antes de abri-lo.

**O que é enviado, e para qual modelo.** Simplificar envia as palavras da página (no modo de leitura, as do artigo), em partes, para o modelo auxiliar do app, o mesmo da [tradução](/guide/web#translate-a-page) ([Configurações → Agentes → Modelos → Modelo auxiliar](/settings?s=models&find=Helper%20model)). Isso só acontece quando você escolhe um nível. Imagens e dados de login nunca são enviados, as abas privadas não têm esse recurso, e as rotas dele são recusadas aos agentes.

### Modo de leitura

Em uma página que tem um artigo, como uma notícia, um post de blog ou uma receita, um botão de livro (**Modo de leitura**) aparece à direita da barra de endereço. Pressione-o e o artigo aparece sozinho sobre a página, em uma coluna limpa: o site, o título, o autor, quanto tempo leva para ler (“5 min de leitura”) e a data, depois o texto com as imagens, sem os menus, anúncios e comentários do site. Pressione o botão de novo (**Sair do modo leitura**) para voltar à página, ou escolha **Menu** (⋯) → **Modo de leitura**, que fica marcado enquanto ele está ativo. Abrir um link nele o encerra, como ir para qualquer outra página. Uma página sem artigo para mostrar não tem o botão (e o item do menu fica esmaecido; se uma página não tiver artigo, uma nota diz “Esta página não tem artigo para mostrar no modo de leitura”).

Com o modo de leitura ativo, **Aa** (**Estilo do modo leitura**) abre as opções de aparência do artigo:

- **Tamanho do texto**, com **Texto menor** e **Texto maior**: de 14 a 28 (19 no início).
- **Cores**: **Automático** (segue o visual claro ou escuro do app), **Escuro**, **Claro** ou **Sépia**.
- **Fonte**: **Com serifa** ou **Sem serifa**.
- **Palavras mais simples**: **Desativada**, **Claro**, **Simples** ou **Muito simples**, para o artigo (veja [Palavras mais simples](/guide/web#simpler-words)).
- No rodapé, **Verificar afirmações** (veja [Verificar afirmações](/guide/web#check-claims)).
- Em **Texto**:
  - **Fácil de ler**: letras um pouco afastadas e palavras mais afastadas, linhas mais altas, uma coluna mais estreita, parágrafos bem separados, alinhados à esquerda, e itálico mostrado em negrito.
  - **Régua de leitura** (**Desativada** ou **Faixa**): uma faixa da altura de uma linha; o resto da coluna fica esmaecido. Ela segue o ponteiro, **↑** e **↓** a movem uma linha, e ela segue o fim de uma seleção, então o cursor de texto do teclado também a move.
  - **Me teste**, abaixo dos outros: abre [Fazer perguntas sobre esta página](/guide/web#quiz-me-on-this-page) ao lado da página.
  - **Explicar palavras difíceis**: o modelo auxiliar escolhe até 25 palavras e expressões do artigo que podem ser novas para você, e cada uma ganha um sublinhado pontilhado. Clique em uma, ou vá até ela e pressione **Enter**, para ver uma frase sobre o que significa; **Esc** a fecha. Vale para a aba em que você ativa o recurso.

**Tamanho do texto**, **Cores**, **Fonte**, **Fácil de ler** e **Régua de leitura** aparecem na hora e valem para todos os artigos. As setas, **Page Down** e **Espaço** rolam o artigo (com a régua ativada, **↑** e **↓** movem a régua). Nada sai da aba a menos que você pressione **Palavras mais simples**, **Verificar afirmações** ou **Me teste** ou ative **Explicar palavras difíceis**: esses enviam o texto do artigo para o modelo auxiliar (**Verificar afirmações** também envia as palavras de cada afirmação para o seu provedor de busca); o resto é feito onde a página está, sem nenhum agente ou modelo.

### Modo Artigo

Em uma página que é um artigo, como uma do arXiv, da ACL Anthology, do OpenReview, do bioRxiv ou do medRxiv, ou uma página de editora ou universidade que dá os dados de um artigo, um selo **Artigo** aparece na barra de endereço. O app descobre isso no seu computador, a partir do que a página diz sobre si mesma; nada é enviado. Pressione-o para abrir **Artigo** na [coluna ao lado da página](/guide/web#the-column-beside-the-page):

- **O registro**: o título, os autores, o veículo e o ano, o DOI ou o id do arXiv, e o **Resumo**, como a página os informa. Um campo que a página não informa diz isso. Pressionar o selo então pesquisa o artigo para preencher o que falta, e a primeira linha diz o que foi enviado e para onde, como “Pesquisado pelo DOI em doi.org, Crossref e OpenAlex”. Em outra aba, onde você não pressionou o selo, o painel mostra o que a página diz e espera por **Pesquisar**.
- **Salvar em um projeto**: guarda o artigo na [Lista de leitura](/apps/t/reading-list), no **Projeto** que você escolher (ou em nenhum), com o **PDF do artigo** quando a chave está ativada. O PDF é lido com o seu login quando está no mesmo site da página (então um artigo que sua biblioteca fornece funciona), senão a partir de uma cópia aberta, até 50 MB. **Permitir que os agentes deste projeto o leiam** coloca o PDF também no conhecimento do projeto. Salvar um artigo duas vezes mantém um único registro e o completa.
- **Cópia gratuita**: onde há uma cópia aberta, quando se conhece uma (**Abrir**, ou **Salvar PDF**).
- **Citado por**: quantos trabalhos o citam, segundo o OpenAlex; pressione para ver dez deles, **Mais citados** ou **Mais recentes**, cada um com **Abrir** e **Salvar**. O OpenAlex limita quanto pode ser consultado em um dia; quando isso acaba, o painel avisa.
- **Você já tem estes**: artigos da sua Lista de leitura com títulos próximos a este, com o projeto e o status. Isso é calculado no seu computador. Quando você tem exatamente este artigo, o topo do painel diz onde.
- **Copiar citação**: **BibTeX** ou **APA**.
- **Perguntar sobre este artigo**: abre [Perguntar ao lado da página](/guide/web#ask-beside-the-page) com o artigo anexado como arquivo: o registro dele e o texto de uma cópia aberta, senão o que está na página. Nada começa até você enviar sua pergunta.
- **Nunca neste site**: nenhum selo **Artigo** neste site novamente. O menu de clique com o botão direito do selo também tem essa opção. Para desfazer, tire o site de **Sites sem o selo Artigo** em [Configurações do navegador](/guide/web#browser-settings).

**O que é enviado.** Nada até você pressionar o selo (ou **Pesquisar**). Uma pesquisa envia apenas o id do arXiv ou o DOI do artigo, senão o título, para os serviços públicos que guardam registros de artigos (arXiv, doi.org, Crossref, OpenAlex). O endereço da página, o texto dela e seus logins não são enviados a eles. As abas privadas não têm o selo **Artigo**, e as rotas do modo Artigo são recusadas aos agentes.

### Verificar afirmações

Clique com o botão direito em um artigo e escolha **Verificar afirmações**, ou pressione **Verificar afirmações** no rodapé do painel **Aa** do modo leitura. Ela nunca é executada sozinha. Na primeira vez, um cartão diz o que vai acontecer: qual modelo recebe o texto do artigo, qual [provedor de busca](/settings?s=search&find=Providers) é consultado sobre até oito afirmações, sem o site da própria página, e quantas chamadas e buscas isso representa, aproximadamente. Pressione **Verificar afirmações** no cartão para continuar. Uma coluna se abre ao lado da página com uma linha para a etapa (**Lendo…**, **Escolhendo afirmações…**, **Buscando 3 de 8**, **Avaliando 2 de 5**) e **Parar**. Ela vale para o seu próprio navegador no app para computador, nunca para uma [aba privada](/guide/web#private-tabs).

Cada afirmação é um cartão:

- a afirmação em uma frase própria (quem, o quê, quando) e **No artigo**, as próprias palavras do artigo sobre ela;
- as evidências: uma citação de cada outro site que diz o mesmo ou algo diferente, com o site, a data dele e um link que a busca trouxe;
- por fim, uma linha: **Confirmada**, **Contestada** ou **Evidências insuficientes**, com o motivo, e **Mostrar na página**. Em **Contestada**, a própria linha do modelo sobre como as fontes diferem aparece como nota.

As afirmações ficam sublinhadas na página, e também no modo leitura: linha contínua para **Confirmada**, ondulada para **Contestada**, pontilhada para **Evidências insuficientes**, de modo que a cor não seja o único sinal. Clique com o botão direito em uma delas para **Mostrar esta verificação**. **Verificar de novo**, no alto, executa tudo outra vez; **Parar** encerra uma verificação, e os sublinhados somem.

**A linha é definida pelo código, nunca pelo modelo.** Uma citação só vale quando é encontrada palavra por palavra no resultado de onde vem. **Confirmada** exige citações que dizem o mesmo em pelo menos dois sites diferentes; dois resultados de um mesmo site, ou dois sites repetindo a matéria de uma mesma agência de notícias, contam como um. **Contestada** exige uma citação que diz algo diferente e pelo menos dois resultados utilizáveis; quando as fontes dizem as duas coisas, ambas são mostradas. Todo o resto é **Evidências insuficientes**, e esse é o resultado comum. Resultados que repetem o artigo, e o site da própria página, ficam de fora. O rodapé da coluna diz: isto é uma busca em outras páginas, não um veredito. Não há nota nem classificação de nenhum site.

**Aprofundar** em uma afirmação a entrega ao app **Relatório de pesquisa aprofundada** (ele diz “Vários minutos, muitas chamadas ao modelo; envia a afirmação, o título e o site da página”); **Abrir o relatório** aparece quando ele termina.

**O que é enviado, e só quando você pressiona:** o texto do artigo (até 12.000 caracteres) vai para o [modelo auxiliar](/settings?s=models&find=Helper%20model) na primeira chamada. Depois disso, seguem apenas cada afirmação e o que foi encontrado para ela, e só as palavras da afirmação (no máximo duas consultas) vão para o seu provedor de busca: com o Naget Search, são cerca de 4 créditos por busca, e cerca de 10 chamadas ao modelo e de 8 a 16 buscas por página. Se a franquia do provedor acabar, a verificação para e a coluna nomeia as afirmações que ficaram sem verificar. Um modelo neste computador mantém o lado do modelo local; as buscas ainda vão para o seu provedor.

Uma verificação fica guardada para a página neste computador por 30 dias (as últimas 20 páginas), então pressionar de novo sobre as mesmas palavras a mostra sem pagar duas vezes. [Limpar seu histórico](/guide/web#history) as remove. Os agentes são recusados em tudo isso.

### Páginas escuras

**Menu** (⋯) → **Páginas escuras** (marcado enquanto está ativo), ou **Páginas escuras** nas [Configurações do navegador](/guide/web#browser-settings), mostra as páginas da web no modo escuro. Um site que tem um visual escuro próprio o usa, como faz quando o seu computador está no modo escuro; uma página sem ele é escurecida pelo modo escuro automático do próprio navegador, então os fundos claros ficam escuros e o texto fica claro. Ele começa desativado, vale para todas as abas ao mesmo tempo e não afeta os navegadores dos agentes.

Algumas páginas ficam estranhas escurecidas (imagens, gráficos, cores que tinham um significado). Para mostrar um site como ele é, clique no cadeado dele e desative **Páginas escuras neste site** (a chave aparece enquanto Páginas escuras está ativo). Esses sites ficam listados em **Sites mostrados como são** nas configurações do navegador, onde o × ao lado de um deles volta a mostrar aquele site escuro.

### Ler depois

Deixe uma página de lado para quando tiver tempo: abra o **Menu** (⋯) → **Ler depois** e pressione **Adicionar esta página** no topo do painel, ou clique na página com o botão direito e escolha **Ler esta página depois**, ou clique num link e escolha **Ler link depois**. Um aviso diz "Added to Read later"; uma página que já está na lista volta a ficar esperando, no topo. Enquanto a página em que você está espera na lista, o botão do painel mostra **Na sua lista**. Só páginas da web (http e https) podem ser deixadas de lado.

A lista aparece em dois lugares: na coluna de abas, como **Ler depois** (veja [A coluna de abas](/guide/web#the-tab-column)), e em um painel próprio na coluna ao lado da página: **Menu** (⋯) → **Ler depois** (o menu diz quantas páginas esperam), ou vá para [Ler depois](/browser?panel=later). Sob o título, o painel tem uma caixa, **Pesquisar na sua lista Ler depois**, que reduz a lista às páginas cujo título ou endereço contenham suas palavras. Das mais novas para as mais antigas, cada linha mostra o ícone do site, o título da página e, embaixo, o site e quando você a adicionou ("Added Today") ou a marcou como lida. Clique em uma linha, ou em **Abrir**, para abrir a página em uma nova aba. **Marcar como lida** a tira da lista; **Mostrar lidas** (exibido depois que você lê uma) traz de volta as páginas que você já leu, onde **Marcar como não lida** a devolve à espera, e **Ocultar lidas** as guarda de novo. **Remover** a esquece. Sem nada deixado de lado, o painel diz "Nothing set aside to read later".

Como os seus favoritos, a lista é só sua: os agentes nunca a veem e têm o acesso às rotas que a fornecem recusado.

### Histórico

Pressione **Ctrl+H**, ou **Menu** (⋯) → **Histórico**, ou vá para [Histórico](/browser?panel=history). O painel lista as páginas que você visitou no seu próprio navegador, das mais novas para as mais antigas, por dia ("Today", "Yesterday" e depois a data), cada uma com seu horário, ícone do site, título e endereço.

- A caixa de busca, **Pesquisar no histórico**, encontra páginas pelas palavras em seus títulos e endereços.
- Clique em uma página para abri-la na aba aberta, ou Ctrl+clique (⌘+clique no Mac) para abrir em uma nova aba. O **×** ao lado de uma página a tira do histórico. **Mostrar mais antigos** carrega mais.
- Uma página cujas palavras são guardadas (veja [Lembrar o que as páginas dizem](/guide/web#remember-what-pages-say)) tem um **⋯** ao lado do **×**: **Esquecer o texto desta página** exclui o que foi guardado do que ela dizia e nunca mais o guarda; a linha continua no seu histórico.
- **Fechadas recentemente** (quando você não está pesquisando) lista as abas que você fechou há pouco: clique em uma para abri-la de novo. **Ctrl+Shift+T** abre a mais recente.
- **Limpar dados de navegação…** abre as configurações nessa parte.

Seu histórico fica neste computador, no banco de dados do próprio app, e só a sua navegação o alimenta: páginas da web e arquivos, a página em que cada aba termina e o título dela depois que se estabiliza. Páginas em [abas privadas](/guide/web#private-tabs) nunca são adicionadas, e uma aba privada que você fecha não aparece em **Fechadas recentemente**. As últimas 20.000 páginas são mantidas; as mais antigas saem primeiro. Os agentes nunca o veem. É nele que as [sugestões](/guide/web#suggestions) da barra de endereço se baseiam.

Para trazer o histórico dos seus outros navegadores, use **Importar** no pé do painel (aparece quando você não está pesquisando), como no painel de Favoritos. Ele lista os navegadores deste computador que têm histórico, os mesmos dos [favoritos](/guide/web#bring-in-bookmarks), com uma linha para cada perfil quando um navegador tem vários, cada uma com quantas páginas entrariam ("8,931 pages"). Pressione **Importar** e as últimas 20.000 páginas dele entram: cada uma mantém seu título, quando você a visitou pela última vez, quantas vezes, e quantas vezes você digitou o endereço dela, de modo que as [sugestões](/guide/web#suggestions) da barra de endereço as classificam como aquele navegador fazia. Páginas que você já tem ficam com a visita mais recente e as contagens maiores, então importar de novo não adiciona nada duas vezes. Seu histórico continua mantendo só as últimas 20.000 páginas, as mais antigas saindo primeiro, e tudo fica neste computador: os agentes nunca o veem. Um aviso diz "Brought in 8,931 pages" quando termina (ou "Your history has all of it already"), e o painel diz "No other browser with history was found on this computer." quando não há de onde importar.

Um navegador que bloqueia o histórico enquanto está aberto diz "Close Google Chrome, then try again: it locks its history while it is open"; feche-o e pressione **Importar** de novo. O Firefox pode ficar aberto. O Safari guarda o histórico onde o macOS o protege, como faz com os favoritos: até você permitir, a linha dele diz "Hydor may not read Safari’s history: allow it in System Settings → Privacy & Security → Full Disk Access". A linha dele mostra **Abrir Ajustes do Sistema** no lugar de **Importar**: ela abre Ajustes do Sistema → Privacidade e Segurança → Acesso Total ao Disco, onde você ativa o Hydor (adicione-o com **+** se ele não estiver na lista). Quando você volta ao Hydor, ele verifica de novo, e a contagem do Safari e **Importar** aparecem. Se ele ainda não conseguir ler o Safari, a linha acrescenta "Allowed it? macOS may want Hydor reopened first: quit Hydor and open it again."

Os arquivos que o seu navegador baixa também ficam em uma lista: o nome de cada um, onde foi salvo e o endereço de onde veio, os últimos 5.000. **Limpar dados de navegação** com **Histórico de navegação** marcado limpa essa lista também, os [preços registrados nas suas visitas](/guide/web#price-history-and-alerts), as [verificações de produtos](/guide/web#check-a-product) e as [verificações de afirmações](/guide/web#check-claims), para o mesmo período (os arquivos ficam onde foram salvos), e uma página, favorito ou download que sai leva junto o seu lugar na busca por significado. A caixa de busca (Ctrl+K) encontra seu histórico, favoritos, downloads, as [conversas de IA](/guide/web#ai-chat-sites) que você guarda e, com [Lembrar o que as páginas dizem](/guide/web#remember-what-pages-say) ligado, as **Páginas que você leu**, pelas palavras e pelo assunto delas, em **Navegador** em **Buscar em** (veja [Pesquise tudo com Ctrl+K](/guide/start#search-everything-with-ctrlk)). Os agentes nunca veem seu histórico, favoritos ou downloads; as conversas de IA que você guarda, eles podem pesquisar.

### Destaques

Marque palavras em uma página e elas continuam marcadas. Selecione algumas palavras, clique com o botão direito e escolha **Destacar**: elas são marcadas na hora, em um amarelo suave que também fica bem em páginas escuras, e guardadas. Cada vez que você abre aquela página de novo, as palavras são encontradas e marcadas, e outra vez pouco depois no caso de uma página que monta o conteúdo depois de carregar. Clique com o botão direito dentro de um destaque e escolha **Remover destaque** para tirá-lo. As palavras da própria página não são alteradas, apenas envolvidas, então copiar texto de uma página dá as mesmas palavras.

- Uma página é a mesma página seja o que for que venha depois do endereço: um `#fragment` ou parâmetros de rastreamento (`utm_…`, `fbclid` e semelhantes) não importam, e `http`, `https` e `www.` contam como um só. Cada destaque guarda suas palavras, um pouco do texto antes e depois delas (para achar o lugar certo quando as mesmas palavras aparecem duas vezes), o título da página, quando você o fez e, se você adicionar uma, uma nota.
- Uma página que tem destaques mostra uma pequena marca amarela em **Menu** (⋯), e **Menu** (⋯) → **Destaques** diz quantos são. Isso abre a coluna ao lado da página com os destaques dela, ou vá para [Destaques](/browser?panel=highlights). **Mostrar na página** rola até um deles, **Copiar** copia suas palavras, **Adicionar uma nota** (ou **Editar a nota**) escreve uma nota que aparece quando você aponta para o destaque na página, e **Excluir** o remove. **Perguntar a um agente sobre isto** começa uma sessão com o endereço da página e os destaques dela citados, com as suas notas.
- Palavras que não podem mais ser encontradas (a página mudou) continuam na lista e simplesmente não são marcadas. Um destaque comporta até 5.000 caracteres e uma página até 500 destaques. Palavras em um campo de texto e as partes ocultas de uma página não são marcadas. Nem as palavras em um frame dentro da página (outra página mostrada nela): ali o menu não tem **Destacar**. Palavras dentro dos componentes da própria página são marcadas como quaisquer outras.

Seus destaques ficam neste computador, no banco de dados do próprio app, e os agentes nunca os veem: as rotas deles recusam agentes. Eles chegam a um agente só quando você pressiona **Perguntar a um agente sobre isto**, e então só o endereço dessa página e os destaques dela vão.

### Avisar quando…

Monitore uma página, ou uma parte dela, e seja avisado no celular e no computador quando ela mudar do jeito que você disser: um preço abaixo de um valor, um ingresso de volta à venda, horários de atendimento que abrem, uma nota que é publicada. No seu navegador, clique com o botão direito em uma página e escolha **Monitorar esta página…**, ou clique com o botão direito em algumas palavras ou em uma imagem (ou selecione palavras antes) e escolha **Monitorar esta parte…**. O formulário abre na coluna ao lado da página, com um contorno em volta da parte escolhida:

- **Parte monitorada** mostra o que está sendo monitorado, em forma de palavras; **Ampliar** e **Reduzir** a deixam maior ou menor.
- **Avisar quando** recebe o que você escreve com as suas próprias palavras: "price under €300", "back in stock", "it no longer contains “sold out”" ou "January slots open". A linha abaixo diz como isso é interpretado. Se ficar vazio, você é avisado de qualquer mudança. Preços, estoque e palavras que aparecem ou somem são verificados sem um modelo; para todo o resto, o [modelo auxiliar](/settings?s=models&find=Helper%20model) do app lê o texto antigo e o novo da parte quando ela muda, e decide (no máximo 6 vezes por dia para um monitoramento, 30 por dia no total; depois disso, você é avisado da mudança sem um julgamento).
- **Com que frequência** a verificação é feita vai de **A cada 15 minutos** a **Uma vez por dia**, e **Até** diz quando ela para: **Avisar uma única vez**, **Continuar monitorando** ou **Uma data**.
- A caixa no rodapé diz onde a verificação será feita, depois de uma verificação de teste. Uma página **Verificada no servidor do Hydor** é verificada também enquanto a janela do app está fechada. Uma página que o servidor lê de outra forma, porque é montada por scripts ou exige que você entre na sua conta, é **Verificada somente enquanto este app está aberto**: ela é carregada no app para desktop com os seus próprios acessos, e aguarda enquanto o app está fechado. Quando as duas formas funcionam, você pode escolher.

Pressione **Começar a acompanhar**. A primeira verificação é o ponto de partida: você só é avisado do que mudar depois dela (um preço que já está abaixo do seu valor avisa na próxima vez que chegar lá). Um aviso chega quando a condição passa a se cumprir, com uma frase sobre o que mudou ("Price went from €329 to €289"): como notificação nos dispositivos em que você ativou as notificações, neste computador e na sua [Caixa de entrada](/inbox), onde **Dispensar** o retira. Um preço precisa voltar a ultrapassar o seu valor em 1 % antes de poder avisar você de novo.

**Menu** (⋯) → **Monitoramentos** (com quantos estão ativos) lista todos, ou vá a [Monitoramentos](/browser?panel=watches). Cada um mostra o que lê agora, a condição, quando foi verificado e o estado: **Monitorando**, **Aguarda o app**, **Pausado** ou **Concluído**. Clique em um para ver o registro das verificações. O **⋯** dele tem **Verificar agora** (no máximo uma vez por minuto), **Editar**, **Pausar** ou **Retomar** (**Monitorar de novo** depois de concluído), **Abrir página** e **Excluir**, que leva o registro junto. No celular, um aviso abre a lista dos seus monitoramentos, onde você também pode pausá-los, editá-los e excluí-los.

- As verificações são visitas educadas: nunca mais frequentes que a cada 15 minutos, uma por vez em cada site, esperando quando um site pede e espaçando as tentativas depois de falhas. Relógios, contadores e anúncios que mudam a cada carregamento são aprendidos e deixados de fora (a segunda verificação, um minuto depois da primeira, ajuda nisso). Um monitoramento que muda toda vez, sem nada estável, informa isso, com **Reduzir a parte**.
- Um monitoramento se pausa sozinho depois de cinco verificações seguidas com falha, ou quando a parte dele não é encontrada três vezes seguidas. Um site que pede para confirmar que há uma pessoa ali não é contornado: faça a verificação desse monitoramento no app, com os seus próprios acessos.
- Pode haver 100 monitoramentos ativos, 20 deles em um mesmo site. Abas privadas não podem ser monitoradas.

Os monitoramentos são só seus: eles não fazem parte das [tarefas agendadas](/guide/tasks), e os agentes nunca veem os monitoramentos nem as rotas deles.

### Histórico de preços e alertas

Em uma página que informa os mecanismos de busca sobre o produto dela, como fazem as páginas de muitas lojas, o preço e o estoque são lembrados quando você a visita (nunca em uma [aba privada](/guide/web#private-tabs)). Quando há algo a dizer, um pequeno selo aparece no fim da caixa de endereço: o preço com a variação dele ("€289", uma seta e "€40"), **Monitorando** com o que você pediu ou, quando uma [verificação de produto](/guide/web#check-a-product) da última semana encontrou o mesmo item mais barato em outra loja, esse preço ("€260 em outros lugares"). Ele é um dos selos da página: no máximo dois aparecem, os demais são listados na caixa do cadeado, e uma janela estreita lista o preço ali. Pressione-o para ver:

- os preços registrados, em forma de linha (aponte para um ponto para ver a data e a loja), com o **Menor preço** e o **Maior preço**. O mesmo produto em duas lojas compartilha um único histórico. O rodapé diz o que ele é, como "Recorded by you: 14 visits since Oct 2": o seu próprio histórico, não todos os preços que o produto já teve.
- **Avisar quando o preço estiver abaixo de**, já preenchido com 5 % abaixo do preço de hoje, e depois **Começar a acompanhar**.
- **Avisar quando voltar ao estoque**, enquanto o produto está sem estoque.
- **Verificar este produto**, que o compara com outras lojas e reúne o que outras pessoas dizem (veja [Verificar um produto](/guide/web#check-a-product)).
- **Esquecer este produto**, que exclui o que foi registrado sobre ele e a verificação dele (os monitoramentos dele continuam na lista).

Esses alertas são monitoramentos, como os de [Avisar quando…](/guide/web#tell-me-when): verificados a cada hora, avisando uma única vez, alterados ou excluídos em **Monitoramentos**. As verificações deles aumentam o histórico, então um produto monitorado forma um histórico sem visitas. Em uma página de produto que ainda não tem selo, **Monitorar esta página…** oferece **O preço**, **O estoque** ou **As palavras da página** (e **Qual preço?** quando a página tem vários, como em tamanhos diferentes). Quando você aponta para um preço que corresponde aos dados da loja, são os dados que passam a ser monitorados; quando é diferente, o formulário informa isso e monitora o que você vê.

Algumas lojas não publicam dados de produto (as páginas delas não têm selo): **Monitorar esta parte…** funciona nelas. Os preços registrados ficam neste computador; [limpar o seu histórico](/guide/web#history) apaga os das suas visitas.

### Verificar um produto

Na página de um produto, clique com o botão direito e escolha **Verificar este produto**, ou pressione o selo de preço e depois **Verificar este produto** ali. Uma coluna se abre ao lado da página e preenche quatro partes conforme elas chegam, cada uma dizendo o que está fazendo. Isso é para o seu próprio navegador no app de computador, nunca em uma [aba privada](/guide/web#private-tabs).

- **Mesmo item em outros lugares**: outras lojas, cada uma com seu preço, se tem o item e um link simples, ou **preço não lido** quando uma loja não fornece dados. Uma loja que publica o código de barras (GTIN) da página, ou o número de peça e a marca dela, vende o mesmo item; uma que coincide apenas na marca e nas palavras do modelo é marcada como **Provavelmente o mesmo item**. Itens parecidos ficam de fora: outro número de modelo, outro tamanho, um Pro ou um Max, uma capa ou peça de reposição. Também ficam de fora a própria loja da página (mesmo no endereço de outro país) e um site com nome parecido com o do fabricante, com uma letra diferente. Nenhuma moeda é convertida, e a entrega não é contada.
- **O que dizem os donos**: alguns pontos de discussões e avaliações independentes, cada um com uma linha curta citada da fonte e um link para ela. Um ponto cuja citação não é encontrada na fonte não é mostrado.
- **Defeitos conhecidos e recalls**: recalls na lista da US Consumer Product Safety Commission (a comissão de segurança de produtos de consumo dos EUA) cuja marca e palavras do modelo são as do produto, e defeitos encontrados pela busca, cada um com sua citação (**citado do trecho mostrado pela busca** marca uma citação tirada apenas do resultado da busca). Recalls em outras regiões são procurados somente pela busca. Não encontrar nenhum não mostra que não existe nenhum.
- **As avaliações parecem verdadeiras?**: contagens, não um veredito. As estrelas da página ao lado das de outras lojas e avaliadores; como as estrelas se distribuem, e se muitas avaliações chegaram em poucos dias (quando os dados da página listam pelo menos 30); e quantas das avaliações na página dizem que foram gratuitas, recompensadas ou não verificadas (quando pelo menos 20 aparecem). Cada item diz o que pode e o que não pode significar, ou **Não há o suficiente para concluir**.

Não há pontuação nem nota, e nenhum vendedor é chamado de falso. No rodapé: os links são os próprios endereços das lojas com o rastreamento removido, o Hydor não acrescenta nada a eles e não ganha nada com eles; depois, quantos pontos ficaram de fora e o que a verificação usou.

**O que ela envia, e somente quando você pressiona:** o nome, a marca, o código de barras e o número de peça do produto vão para o seu [provedor de busca](/settings?s=search&find=Providers) (4 ou 5 buscas; com o Naget Search, cerca de 3 créditos cada, ou seja, cerca de 15 por verificação), e algumas buscas citam o seu país, tirado de [Sobre você](/settings?s=apps&find=About%20you). O servidor do Hydor busca até 14 páginas de lojas e de avaliações e envia trechos delas ao [modelo auxiliar](/settings?s=models&find=Helper%20model) (geralmente uma pergunta, duas no máximo). O nome da marca vai para a lista de recalls dos EUA. O endereço da página, a sua conta e o seu histórico não são enviados.

Uma verificação leva de um quarto de minuto a uns dois minutos, a maior parte com o modelo escrevendo. O resultado é guardado por 7 dias neste computador: pressionar de novo o mostra sem novas buscas, **Verificar de novo** no topo dele a executa outra vez, e [limpar o seu histórico](/guide/web#history) ou **Esquecer este produto** o remove.

### Fazer perguntas sobre esta página

Em uma página que tem um artigo (ou um vídeo do YouTube, veja abaixo), clique com o botão direito e escolha **Fazer perguntas sobre esta página**, ou abra **Aa** na [visualização de leitura](/guide/web#reader-view) e pressione **Me teste** no final. Uma coluna se abre ao lado da página. Ela é para o seu próprio navegador no app de desktop, nunca para uma [aba privada](/guide/web#private-tabs).

A primeira linha diz para onde vão as palavras: **The article’s text went to** o [modelo auxiliar](/settings?s=models&find=Helper%20model), como o Claude Haiku. Até 12.000 caracteres são lidos em uma chamada, e um artigo mais longo em até três (36.000 caracteres no total; a coluna avisa quando o final de uma página longa ficou de fora). O modelo cria até 10 **cartões** (uma pergunta e sua resposta, ou uma frase com uma lacuna) e **5 perguntas** com quatro alternativas, cada uma com o trecho de onde veio. Um item cujas palavras citadas não estão nesse trecho é descartado, e a coluna diz quantos ("1 left out: their quote is not on the page"), de modo que nada na lista é algo que a página não disse.

- **Os cartões**: cada um vem marcado. Desmarque um que você não quer, use **Editar** na pergunta ou na resposta, abra **Da página** para ler o trecho com a citação em negrito, ou pressione **Mostrar na página**, que marca o trecho na página por alguns segundos (nada é salvo).
- **Adicionar ao baralho**: escolha um baralho, ou **Novo baralho**, com o nome da página e em um **Projeto** se você escolher um. O baralho que você usou por último para um site é escolhido da próxima vez. Um cartão cuja pergunta o baralho já tem não é adicionado duas vezes. Depois do seu primeiro baralho, uma linha sob os cartões oferece **Lembrar-me**, que ativa o lembrete abaixo. Depois, **Abrir Estudo** leva ao [Estudo](/guide/web#study).
- **Fazer o quiz**: as cinco perguntas, uma de cada vez, com **Verificar** e o motivo após cada uma. Uma pergunta que você errou tem **Adicionar como cartão**, que a coloca no baralho como um cartão.
- **Criar de novo** consulta o modelo mais uma vez e descarta o que a coluna mostrava.

**Um vídeo do YouTube.** Em uma página do YouTube, o mesmo item do clique direito lê as legendas do vídeo no lugar de um artigo, e a primeira linha diz **As legendas do vídeo foram enviadas para** o modelo. Para lê-las, ele pressiona o próprio botão **Mostrar transcrição** da página, espera até três segundos, lê as linhas e fecha o painel de novo; nada mais na página é pressionado. As legendas são cortadas em janelas de cerca de 45 segundos, e cada cartão e cada pergunta mostra o momento em que sua janela começa, ao lado de **Da página** (1:23). Um vídeo não tem **Mostrar na página**, e no [Estudo](/guide/web#study) **Abrir a página** abre o vídeo nesse segundo. Um vídeo sem transcrição diz “This video has no captions to read”.

**Criar cartões a partir dos destaques.** Na coluna [Destaques](/guide/web#highlights), **Criar cartões** cria cartões com os destaques desta página, a partir das palavras que você marcou e das notas que escreveu (até 40 destaques e 12.000 caracteres, em uma chamada); na lista de todos os seus destaques, o grupo de cada página também tem esse botão. Sob o botão, uma linha diz as palavras de quem vão para qual modelo antes de você pressionar. O trecho do cartão é o próprio destaque.

**O que é enviado, e só quando você pressiona.** O texto do artigo (ou as palavras e notas dos destaques que você escolheu) vai para o modelo auxiliar, e mais nada: nem o endereço da página, nem seus logins, nem seu histórico. Os cartões ficam neste computador. **Configurações → Notificações → Estudo** tem o lembrete e quantos cartões novos a página mostra por dia. Os agentes são impedidos de usar as rotas de Me teste e de Estudo.

### Estudo

O [Estudo](/study) é onde ficam os cartões que você guardou. Ele não tem lugar na barra de ícones: chegue a ele por **Abrir Estudo** na coluna do quiz, pela caixa de busca (Ctrl+K, digite “Estudo”) ou pelo lembrete. No celular é a mesma página, um cartão por tela.

- **Baralhos**: cada um mostra seus cartões e quantos há para revisar, com **Revisar**, um lápis para renomear e uma lixeira para excluir o baralho com seus cartões. Pressione um baralho para ver seus cartões, achar um pelas palavras, editar sua pergunta ou resposta, ou excluí-lo. **Revisar N cartões** no topo revisa todos os baralhos.
- **Revisar**: a pergunta; **Mostrar resposta** (**Espaço** ou **Enter**); depois a resposta, o trecho de onde ela veio e **Abrir a página**, que abre a página no seu navegador com o trecho marcado. Depois diga o quanto você sabia: **De novo**, **Difícil**, **Bom** ou **Fácil** (**1**, **2**, **3**, **4**). O cartão volta quando você está prestes a esquecê-lo: um cartão novo aparece de novo em um ou dez minutos, e depois após dias, depois semanas. Um cartão que você errou volta na mesma sessão de estudo. **Parar por ora** deixa o restante para depois.
- **Como é agendado.** O agendamento é o FSRS-6, o agendador por trás do modo mais novo do Anki, escrito dentro do app e comparado com a sua referência por um teste; ele busca fazer você lembrar 90 % do que vence. É calculado no seu computador, então um computador e um celular que o usam compartilham um só agendamento.
- **Novos cartões por dia**: 10 no início, o máximo de cartões novos que a página mostra por dia (**Configurações → Notificações → Estudo → Novos cartões por dia**). Os cartões que vencem são sempre mostrados.

**O lembrete.** Desativado no início. Ative [**Cartões para revisar**](/settings?s=notifications&find=Cards%20to%20review) e o app envia uma nota por dia, na hora que você escolher, quando pelo menos 5 cartões vencem ou são novos, e nenhuma se você já revisou naquele dia. Ela traz uma contagem, nunca as palavras de um cartão, vai para o seu celular e para as notificações do app de desktop, e abre o Estudo.

Seus baralhos, cartões e revisões ficam no banco de dados do próprio app neste computador. Eles não são notas de memória nem documentos de conhecimento, **Limpar dados de navegação** não os apaga, e os agentes são impedidos de usar suas rotas: o que você estuda mostra o que você leu.

### Sites de chat com IA

No [ChatGPT](https://chatgpt.com), no [Claude](https://claude.ai) e no [Gemini](https://gemini.google.com), o seu próprio navegador pode guardar suas conversas neste computador e inserir em uma mensagem o que o Hydor sabe sobre você. Os dois ficam desativados até você ativá-los para aquele site: no [cadeado](/guide/web#the-padlock) do site, ou em [Configurações do navegador](/browser?panel=settings) → **Sites de IA**. Nenhum deles funciona em uma [aba privada](/guide/web#private-tabs), e nada é enviado por você.

**Manter minhas conversas.** Com isso ativado, as conversas que você tem ou abre naquele site são guardadas como **Conversas de IA**. Enquanto uma conversa é a página que está na frente, as palavras dela são lidas a cada 15 segundos, depois que uma resposta termina: as suas e as respostas, como texto (não arquivos, imagens nem o que um código imprimiu). Só as páginas que você abre são lidas, nada é buscado no site e nenhum modelo é consultado. Conversas temporárias (as conversas temporárias do ChatGPT e do Gemini, as conversas anônimas do Claude) nunca são guardadas, nem links compartilhados e outras páginas. Uma conversa longa que mostra só parte de si mesma é montada conforme você rola por ela.

- **Menu** (⋯) → **Conversas de IA**, ou [Conversas de IA](/browser?panel=chats) (o menu tem essa opção quando um site guarda conversas, ou quando há algumas guardadas), lista as conversas por dia, cada uma com o site, o título e a primeira pergunta. **Pesquisar suas conversas de IA** as encontra pelas palavras e, com a [busca por significado](/guide/memory#search-by-meaning) ativada, pelo assunto. A caixa de busca (Ctrl+K) também as encontra, em **Conversas de IA**.
- Abra uma para ler. **Lembrar disto** (o botão em uma mensagem) cria uma nota dela: as palavras que você selecionou na mensagem, ou ela inteira, até 500 caracteres, que você edita antes. Escolha **Suas notas** ou um projeto, e **Salvar nota**. O histórico da nota diz “De uma conversa no Claude em 3 de dezembro”. Nada é anotado sozinho.
- **Abrir no site dela** abre a conversa de novo. **Esquecer esta conversa** a exclui deste computador e nunca mais a guarda, mesmo quando você a abre; a conversa no site continua como está.
- **Seus agentes podem pesquisar as conversas que você guarda**, sempre que isso ajudar, sem perguntar: eles recebem as trocas que correspondem, cada uma com o site, o título e a data. Nada mais da sua navegação é entregue a eles, e o que nunca foi guardado (abas privadas, conversas temporárias, sites com a opção desativada) não está lá para ser encontrado.
- As conversas são guardadas por dois anos, no máximo 5.000, e as mais antigas saem primeiro. [Configurações do navegador](/browser?panel=settings) → **Limpar dados de navegação** → **Conversas de IA** as exclui (as que mudaram no período que você escolher). Desativar uma opção para de guardar as conversas daquele site; as já guardadas ficam até você esquecê-las ou limpá-las.
- As conversas passadas vêm da exportação que o ChatGPT ou o Claude enviam para você por e-mail: marque **Guardar também as próprias conversas** em [Trazer](/guide/memory#bring-in-from-other-assistants).

**Adicionar o que o Hydor sabe.** Com isso ativado, um botão **Adicionar o que o Hydor sabe** aparece na barra de endereços naquele site, e um clique com o botão direito na caixa de mensagem o oferece. Qualquer um dos dois abre uma coluna ao lado da página:

1. Nesse momento, ele lê o que está na caixa de mensagem e mostra linhas do [seu perfil](/guide/memory#your-profile) e notas que combinam com o que você digitou, com as cinco primeiras marcadas. As notas de um projeto só aparecem quando você o escolhe em **Notas de um projeto**. A comparação acontece neste computador; nenhum modelo é consultado.
2. Abaixo delas está o texto que será inserido, que você pode mudar, com o tamanho dele. No início, ele tem no máximo 1.200 caracteres (**Máximo de caracteres inseridos em uma mensagem** em **Sites de IA** define de 600 a 4.000). Chaves, senhas e tudo o que está no seu cofre são retirados dele.
3. **Inserir na caixa** coloca o texto antes das suas palavras, e **Copiar** o copia em vez disso. Nada é pressionado nem clicado na página: você lê e envia por conta própria, e a linha abaixo do texto diz para qual site ele vai quando você faz isso. Quando o texto não pode ser inserido, ele é copiado para você (“Não foi possível inserir: o texto foi copiado”).

**Ler a caixa de novo** (a seta no topo da coluna) lê a caixa depois que você digitar mais.

**Quando um site muda.** O que o Hydor sabe sobre as páginas de cada site é atualizado a partir do repositório público do app, sem esperar uma nova versão (a solicitação não leva nada seu). Se a página de uma conversa não fornecer nenhuma mensagem três vezes seguidas, **Manter minhas conversas** para ali em vez de guardar metade de uma conversa, e o cadeado e as configurações dizem “O Hydor não consegue ler o ChatGPT no momento; Adicionar o que o Hydor sabe continua funcionando”, com **Copiar detalhes** para colar em um relato (sem nenhum endereço nem palavras suas). Desativar e ativar a opção tenta de novo. **Excluir** em **Cookies e dados do site** no cadeado, ou limpar **Cookies e dados do site**, desativa as opções do site.

### Lembrar o que as páginas dizem

Desligado no início. Ligue em [Configurações do navegador](/browser?panel=settings) → **Páginas** → **Lembrar o que as páginas dizem**, e o seu próprio navegador guarda as palavras das páginas que você lê, neste computador, para você achar uma página por algo que ela dizia e não só pelo título: um número em uma tabela, o nome de uma biblioteca, uma frase de que você se lembra pela metade.

- **O que conta como lido.** A página em primeiro plano, em uma aba que não é [privada](/guide/web#private-tabs) e está visível, conta como lida depois de 30 segundos nela, ou assim que você rolar um quarto dela para baixo. No [modo leitor](/guide/web#reader-view) ela conta na hora, e o mesmo vale para uma página que você destaca, salva (o botão **Salvar**) ou coloca em [Ler depois](/guide/web#read-later). A página de resultados de um buscador, a página inicial de um site e qualquer coisa que não seja uma página da web nunca são lidas. Uma página com muito pouco texto, ou quase só links, guarda apenas o título e o endereço.
- **O que é guardado.** O texto da página como o seu navegador o mostra (o artigo, quando a página tem um), até 60.000 caracteres, cortado em trechos de cerca de mil caracteres, no banco de dados do próprio app, ao lado do seu histórico. Uma página que você lê de novo muda de dia; o texto dela só é substituído quando mais de um décimo mudou. Nada é buscado no site, nenhum modelo é consultado e nada sai deste computador. Com a [busca por significado](/guide/memory#search-by-meaning) ligada, cada trecho também ganha um vetor, feito aqui e guardado à parte; ele vai embora com a página.
- **O que nunca é guardado.** Páginas em abas privadas, páginas que mostram um campo de senha, cartão ou código de uso único, páginas que não carregaram, endereços locais e de intranet, os sites de chat de IA (as conversas deles são guardadas à parte, em [Guardar minhas conversas](/guide/web#ai-chat-sites)), e os sites de uma lista que vem com o app: e-mail, bancos e pagamentos, prontuários de saúde, contas de impostos e de governo, apps de chat de outras pessoas, gerenciadores de senhas e páginas de conta e de login. Um site dessa lista só é guardado quando você liga o botão próprio dele no cadeado. A sua própria lista é **Sites nunca lembrados** nas configurações: digite um site e pressione **Adicionar**; o × tira um da lista.
- **Onde aparece.** As [sugestões](/guide/web#suggestions) da barra de endereço mostram uma página pela linha que correspondeu, e a caixa de busca (Ctrl+K) lista as **Páginas que você leu** em **Navegador** em **Buscar em**; enquanto a configuração está desligada, esse grupo avisa isso e **Abrir** leva você até a configuração.
- **Cada site.** Enquanto a configuração está ligada, o [cadeado](/guide/web#the-padlock) tem **Lembrar aqui o que as páginas dizem**, um botão para o site em que você está, com uma linha avisando quando a lista segura o site. Desligar um site para de guardar as páginas dele e oculta as já guardadas: elas não são buscadas nem mostradas. Também não são excluídas; quem faz isso é **Esquecer todo o texto das páginas**.
- **Esquecer.** **Esquecer o texto desta página** no menu **⋯** de uma linha no [Histórico](/guide/web#history) exclui as palavras, os trechos, as entradas de busca e os vetores daquela página, e a página não é guardada de novo até você limpar todo o período. **Esquecer todo o texto das páginas** nas configurações faz isso para todas as páginas, e antes diz o que vai excluir; as configurações também mostram quantas páginas, quantos trechos e quanto texto estão guardados. Remover uma página do histórico, limpar o histórico de um período em **Limpar dados de navegação** e a limpeza automática do histórico (as páginas mais antigas saem primeiro) também excluem o texto dessas páginas. Nada de uma página excluída fica no arquivo do banco de dados.
- **Seus agentes podem pesquisar nele**, sempre que ajudar, sem pedir, com a mesma ferramenta `reading_search` que encontra suas [conversas de IA](/guide/web#ai-chat-sites) (o tipo **pages**): cada resultado é um trecho com o título da página, o endereço e o dia em que você a leu, da mesma busca da barra de endereço. Ela é descrita a eles como a sua própria leitura. Eles não recebem nada de abas privadas, dos sites da lista nem de sites que você desligou, e as rotas por trás das configurações e do painel do Histórico recusam agentes.

### Configurações do navegador

**Menu** (⋯) → **Configurações**, ou [Configurações → Navegador → Sua própria navegação → Configurações do navegador](/settings?s=browser&find=Browser%20settings), ou [Configurações do navegador](/browser?panel=settings), abre um painel com:

- **Página inicial**: o endereço da web que o botão Início e as novas abas abrem (https://www.google.com/ no começo). **Usar a página atual** a define como a página em que você está.
- **Mecanismo de busca**: com o que a barra de endereço pesquisa: Google (no começo), DuckDuckGo, Bing, Brave, Ecosia, Startpage ou **Custom**, um endereço seu com %s no lugar das suas palavras, como `https://example.com/search?q=%s`.
- **Atalhos de pesquisa**: digite um atalho, um espaço e suas palavras na barra de endereço para pesquisar naquele site. Os padrões são `yt` (YouTube), `wiki` (Wikipédia), `gh` (GitHub), `scholar` (Google Scholar), `arxiv` (arXiv) e `hf` (Hugging Face). O × em um deles o remove. **Adicionar um atalho** pede um **Atalho** (uma palavra), um **Nome** e um **Endereço, com %s no lugar das suas palavras**, e depois **Adicionar** (ou **Cancelar**); pode haver 50. **Restaurar os padrões** aparece depois que você muda a lista. Na barra de endereço, `yt lofi` oferece primeiro "Search YouTube for “lofi”", e **Enter** faz a busca; a linha do que você digitou ("Search Google") ainda pesquisa todas as palavras com o seu mecanismo.
- **Sugestões de pesquisa** (ativadas no começo): o que você digita na barra de endereço vai para o seu mecanismo de busca enquanto você digita, como em qualquer navegador, para que ele possa sugerir pesquisas. O Startpage e um endereço personalizado não dão nenhuma. Desative para manter o que você digita neste computador; suas abas abertas, favoritos e histórico continuam aparecendo.
- **Resultados de busca** (veja [Resultados de busca limpos](/guide/web#clean-search-results)):
  - **Ocultar visões gerais de IA** (desativado no início): as buscas que você digita na barra de endereço vão para o Google com o filtro **Web**, que mostra os resultados simples, sem a Visão geral de IA, e as caixas de IA de outros mecanismos de busca são ocultadas. O Search Assist do DuckDuckGo é desativado nas configurações do próprio DuckDuckGo, não aqui.
  - **Ocultar resultados patrocinados** (ativado no início): oculta os anúncios no topo e no fim de uma página de resultados, inclusive em um site em que você permitiu anúncios.
  - **Nunca mostrar estes sites** e **Mostrar estes sites primeiro**: suas duas listas de sites, cada uma com um × para tirar um site, uma caixa para adicionar um (**Adicionar**), **Importar** (um site em cada linha, ou um arquivo; uma lista do uBlacklist funciona como está) e **Exportar**.
  - **Deixar sites bloqueados fora das buscas na web dos agentes** (desativado no início) e **Deixar sites bloqueados fora das sugestões da barra de endereço** (desativado no início).
  - **Layouts dos mecanismos de busca**: a versão de cada mecanismo, **Pode estar desatualizado** quando a página de resultados dele não se encaixa mais, e **Atualizar agora**.
- **Ajustes de sites**: **Executar ajustes de sites** (ativado no início) desativa tudo o que muda a aparência de um site dentro das páginas dele, inclusive os seus próprios ajustes e a ocultação de resultados de busca. Abaixo dele ficam os ajustes que você fez com [Alterar este site…](/guide/web#change-this-site), cada um com seus sites, sua opção de ativar e desativar e **Excluir**.
- **Anúncios** (veja [Bloqueie anúncios e rastreadores](/guide/web#block-ads-and-trackers)):
  - **Bloquear anúncios e rastreadores** (ativado no começo).
  - **Ocultar avisos de cookies** (ativado no começo; precisa de **Bloquear anúncios e rastreadores** ativado e fica esmaecido sem ele).
  - **Listas de filtros**: EasyList, EasyPrivacy, as listas do uBlock Origin, a lista de Peter Lowe e a Online Malicious URL Blocklist, mantidas atualizadas. A linha diz quando elas foram atualizadas e quantas regras o bloqueador tem ("Atualizadas há 2 horas · 307.000 regras"), e **Atualizar agora** as busca na hora.
  - **Listas para sites em outros idiomas**: no começo, a lista do idioma do próprio app (EasyList Germany quando o app está em alemão, AdGuard Japanese em japonês; nenhuma para inglês). **Adicionar um idioma** adiciona outra lista, entre cerca de 25 idiomas, e o × em uma delas a remove.
  - **Bloqueio mais rígido** (desativado no começo): adiciona a lista de anúncios da AdGuard. Ela pega mais anúncios, mas alguns sites podem precisar de anúncios permitidos.
  - **Ocultar incômodos** (desativado no começo): adiciona a lista de incômodos do uBlock Origin, que oculta pop-ups, caixas de newsletter, widgets de chat e de redes sociais e avisos de “abrir no app”. Alguns sites podem não funcionar como deveriam.
  - **Sites com anúncios permitidos**: os sites que você permitiu pelo escudo, cada um com um × para bloquear seus anúncios de novo. Aparece somente quando há algum.
  - **Estatísticas**: quantos anúncios e rastreadores foram bloqueados e desde quando, e **Mostrar** abre as estatísticas.
- **Tradução**, para [traduzir páginas](/guide/web#translate-a-page):
  - **Traduzir para**: o idioma para o qual as páginas são traduzidas. É o idioma do próprio app até você escolher outro.
  - **Oferecer tradução de páginas em outros idiomas** (ativado no começo): mostra o botão de traduzir na barra de endereço em uma página em outro idioma. Desativado, o botão aparece só em uma página que já está traduzida; **Menu** (⋯) → **Traduzir página…** continua funcionando.
  - **Sempre traduzir**: idiomas cujas páginas são traduzidas assim que carregam. **Adicionar um idioma** escolhe um; o × em um idioma o tira da lista.
  - **Nunca traduzir**: idiomas para os quais o botão nunca é mostrado. Um idioma fica em no máximo uma dessas duas listas.
  - **Nunca traduzir estes sites**: sites para os quais o botão nunca é mostrado e que nunca são traduzidos sozinhos ("No sites" até você adicionar um com **Nunca traduzir** na caixa de tradução); o × em um site o tira da lista.
  - Um aviso diz o que a tradução envia e para qual modelo.
- **Páginas**:
  - **Mostrar “Você já viu isto antes”** (desativado no começo): um chip quando a página é parecida com uma nota, um documento, um artigo da wiki ou um destaque seu (veja [Você já viu isto antes](/guide/web#youve-seen-this-before)). Depois de ativado: **Quantas correspondências aparecem** (**Mostrar menos**, **Como veio de fábrica** ou **Mostrar mais**), **O que ele mostrou**, **Sites sem correspondências das minhas coisas** e, quando houver, **Sites ativados apesar da lista de sites nunca lembrados**, cada site com um × para colocá-lo de volta.
  - **Zoom da página** (100 % no começo; 50 % a 200 %): o tamanho das páginas, a menos que você mesmo dê zoom em um site. Um site em que você dá zoom (Ctrl com + ou −, Ctrl e a roda do mouse, o **Zoom** do menu) mantém o zoom enquanto o app estiver em execução; **Redefinir** (Ctrl+0, a porcentagem do menu, o chip da barra de endereço) o devolve ao zoom da página (veja [Zoom, impressão e tela cheia](/guide/web#zoom-print-and-full-screen)).
  - **Verificar ortografia** (ativado no começo): sublinha palavras escritas errado enquanto você digita, com sugestões no menu do botão direito.
  - **Páginas escuras** (desativado no começo): páginas sem visual escuro próprio são mostradas em cores escuras (veja [Páginas escuras](/guide/web#dark-pages)).
  - **Sites mostrados como são**: os sites para os quais você desativou **Páginas escuras neste site**, com um × para voltar a mostrar um deles escuro.
  - **Suspender abas sem uso** (desativado no começo), com **Suspender depois de** (30 minutos, 1 hora, 2 horas ou 4 horas) e **Sites que nunca são suspensos** (veja [Abas suspensas](/guide/web#sleeping-tabs)).
  - **Lembrar o que as páginas dizem** (desligado no início): guarda as palavras das páginas que você lê, para que a barra de endereço e a caixa de busca encontrem uma página pelo que ela dizia (veja [Lembrar o que as páginas dizem](/guide/web#remember-what-pages-say)). Enquanto está ligado, embaixo dele: **O que é guardado** (páginas, trechos e tamanho) com **Esquecer todo o texto das páginas**, **Sites nunca lembrados** (os tipos que o app lista, seus próprios sites com um × e uma caixa para adicionar um) e **Sites com um botão próprio**, cada um com um × para voltar ao que a lista diz.
  - **Sites sem o selo Artigo**: os sites para os quais você escolheu **Nunca neste site**, com um × para voltar a oferecer o [modo Artigo](/guide/web#paper-mode) ali.
  - **Permitir que os sites toquem som sozinhos** (desativado no começo): desativado, o som de uma página espera até você clicar ou digitar nela, enquanto vídeos sem som continuam sendo reproduzidos; ativado, uma página pode iniciar o som na hora, como em navegadores mais antigos. Vale para as abas abertas depois que você muda.
- **Formulários**: **Sites sem o chip Preencher este formulário**, os sites em que você desativou o chip de [Preencher este formulário](/guide/web#fill-this-form), cada um com um × para voltar a oferecê-lo ali.
- **Sites de IA** (veja [Sites de chat com IA](/guide/web#ai-chat-sites)): para ChatGPT, Claude e Gemini, **Manter minhas conversas** e **Adicionar o que o Hydor sabe** (os dois desativados no início), e **Máximo de caracteres inseridos em uma mensagem** (1.200 no início).
- **Limpar dados de navegação**: marque **Histórico de navegação**, **Cookies e dados do site** (você sai dos sites), **Arquivos em cache** e **Conversas de IA** (não marcados no começo), escolha um período (**Última hora**, **Últimas 24 horas**, **Últimos 7 dias** ou **Todo o período**) e pressione **Limpar dados**. O período vale para o histórico (e a lista de downloads mantida com ele) e para as conversas de IA (as que mudaram nele): cookies, dados do site e arquivos em cache são sempre apagados de todo o período. Limpar cookies e dados do site também esquece os sites sem o chip Preencher este formulário. Isso esquece os interruptores de [Você já viu isto antes](/guide/web#youve-seen-this-before) e o que você marcou como não útil, e limpar o histórico esquece essas marcações e contagens do mesmo período.

### Bloquear anúncios e rastreadores

O seu próprio navegador bloqueia anúncios e rastreadores, como faz um bloqueador de anúncios. Ele impede as solicitações a servidores de anúncios e de rastreamento, oculta os espaços vazios que eles deixam e as caixas marcadas como patrocinadas (também com as regras avançadas do uBlock Origin, as que encontram um anúncio pelas palavras ou pela forma), e dá à página substitutos inofensivos dos scripts de anúncios que bloqueia, para que uma página que verifica a presença deles continue funcionando. Ele também executa as pequenas correções de página do uBlock Origin em cada frame da página, antes dos scripts da própria página: é isso que remove os anúncios em vídeo do YouTube e neutraliza muitas mensagens do tipo “desative o seu bloqueador de anúncios”. Ele não bloqueia nada nos navegadores dos agentes e funciona em abas privadas. **Bloquear anúncios e rastreadores** nas [configurações do navegador](/guide/web#browser-settings) desativa o bloqueio.

As listas dele são as descritas em **Listas de filtros** nessas configurações. O app as busca com os seus criadores quando o navegador inicia pela primeira vez e busca cada uma de novo quando ela informa que expira: as correções rápidas do uBlock Origin, onde ficam as correções do YouTube, a cada 8 horas mais ou menos, e as outras a cada poucos dias; **Atualizar agora** faz isso na hora. Quando não é possível buscar uma lista, o bloqueador mantém a que já tem. Saem apenas as solicitações das listas, e nada sobre você ou sobre as páginas que você visita vai junto. As listas extras (**Listas para sites em outros idiomas**, **Bloqueio mais rígido** e **Ocultar incômodos**) ficam por sua conta ativar nas mesmas configurações.

**O escudo.** Em uma página da web, um escudo na barra de endereço mostra quantos anúncios e rastreadores foram bloqueados nela. Clique nele para ver:

- a contagem, dividida entre anúncios e rastreadores, e os hosts que foram bloqueados, cada um marcado como **Anúncio** ou **Acompanhamento** (googleads.g.doubleclick.net, por exemplo);
- o que foi bloqueado neste site no total, desde que o bloqueador começou a contar;
- **Bloquear anúncios neste site**, um interruptor. Desativado, ele permite anúncios neste site e em seus subdomínios, e a página é recarregada; ativado de novo, ele volta a bloqueá-los e recarrega a página. Use-o quando um site ainda perceber o bloqueador ou algo nele deixar de funcionar;
- **Estatísticas**, que abre as [estatísticas do bloqueador de anúncios](/browser?panel=adblock), e **Configurações**, que abre a parte **Anúncios** das [configurações do navegador](/guide/web#browser-settings).

Com o bloqueador desativado, a caixa do escudo diz **O bloqueador de anúncios está desativado**, com **Ativar**, que o ativa e recarrega a página.

**Estatísticas.** O [Bloqueador de anúncios](/browser?panel=adblock) (pelo botão **Estatísticas** do escudo, ou por **Configurações do navegador** → **Anúncios** → **Estatísticas** → **Mostrar**) exibe **Bloqueada**, **Anúncios**, **Acompanhamentos** e **Dados economizados** (uma estimativa, a partir do tamanho habitual do que foi bloqueado), desde quando ele conta, um gráfico dos últimos 30 dias, **Mais bloqueados** (os hosts) e **Sites com mais bloqueios**. **Zerar estatísticas** as esquece e começa a contar de novo. Elas ficam neste computador, nos dados próprios do app para desktop, e os agentes não podem lê-las. Uma aba privada conta nos totais, mas não deixa hosts nem sites registrados, e **Limpar dados de navegação** com **Histórico de navegação** marcado faz as estatísticas esquecerem os sites também.

Com o bloqueador ativado, as suas extensões do Chrome ainda veem as solicitações da página, mas uma que bloqueia ou altera solicitações (um bloqueador de anúncios seu) não as bloqueia; desative o bloqueador para entregar a página a ela.

**Ocultar avisos de cookies** (ativado no início, nas configurações do navegador, e somente enquanto o bloqueador estiver ativado) também oculta os avisos de cookies que muitos sites exibem, com a lista deles do EasyList somada às listas acima. Ele oculta um aviso e não responde a ele por você, então um site que espera a sua resposta pode reter parte do conteúdo: permita anúncios nesse site pelo escudo dele para ver o aviso de novo.

### Resultados de busca limpos

Em uma página de resultados do Google, Bing, DuckDuckGo, Brave, Ecosia ou Startpage, seu navegador pode deixar de fora os sites que você nunca quer ver, colocar primeiro aqueles em que você confia e ocultar a caixa de IA e os resultados patrocinados. Ele faz o que uma extensão como o uBlacklist faz, sem nada para instalar, e funciona apenas no navegador do próprio app para desktop, não nos navegadores dos agentes.

- **Nunca mostrar este site.** Clique com o botão direito em um resultado: **Nunca mostrar este site** ou **Mostrar este site primeiro**. Um aviso diz qual é o site (“example.com não vai aparecer nos resultados de busca”), com **Desfazer**. As outras páginas do site e os subdomínios dele vão junto (`example.com` abrange `blog.example.com`); uma entrada mais específica prevalece, então `docs.example.com` em **Mostrar estes sites primeiro** vence `example.com` em **Nunca mostrar estes sites**. Um site fica em no máximo uma lista: adicioná-lo à outra o move.
- **O indicador.** Um indicador na barra de endereço diz **3 ocultos** enquanto uma página de resultados oculta alguns. Pressione-o para vê-los esmaecidos onde estavam, e pressione de novo para ocultá-los. Ele some quando a página sai. Ele é um dos indicadores da página no fim da caixa de endereço, dos quais no máximo dois aparecem; uma janela estreita mostra só o número dele.
- **Mostrar primeiro** move um resultado confiável para cima dos outros dentro dos resultados, somente quando todos os resultados estão em uma única lista na página; caso contrário, a página fica como está. Nada é desenhado na página.
- **As listas** estão em [Configurações do navegador → Resultados de busca](/settings?s=browser&find=Browser%20settings). Cada uma comporta até 5.000 sites. **Importar** lê um site em cada linha (`example.com`, `*.example.com`) ou um padrão de correspondência do uBlacklist como `*://*.example.com/*`, que é lido como o site correspondente; linhas que indicam apenas parte de um site são deixadas de fora, e ele diz quantas. **Exportar** devolve uma lista, um site em cada linha.
- **Ocultar visões gerais de IA** pede ao Google o filtro **Web** (`udm=14`) nas buscas que você digita na barra de endereço, já que a própria ajuda do Google diz que a Visão geral de IA não pode ser desativada e indica esse filtro; uma busca digitada na própria página, e outros mecanismos, têm as caixas de IA ocultadas pelo layout. O filtro Web ainda mostra anúncios, então **Ocultar resultados patrocinados** continua útil. O DuckDuckGo tem uma configuração de conta, Search Assist, que você define como **Nunca** nas configurações do próprio DuckDuckGo: o app não a altera.
- **Deixar sites bloqueados fora das buscas na web dos agentes** descarta os resultados dos sites em **Nunca mostrar** depois que o provedor de busca responde e pede a ele mais alguns para completar a quantidade. A lista não é colocada na busca, e um agente só é informado de quantos resultados ficaram de fora (“3 resultados deixados de fora por causa de sites que o usuário escolheu deixar fora das buscas”), nunca de quais sites; os agentes não podem ler suas listas nem essa opção. **Deixar sites bloqueados fora das sugestões da barra de endereço** faz o mesmo com as páginas do seu histórico (seus favoritos e abas abertas continuam aparecendo).
- **Layouts.** O app sabe onde cada mecanismo coloca os resultados a partir de um pequeno arquivo para o mecanismo, que vem com o app e é baixado de novo do repositório público do app de tempos em tempos (a solicitação não contém nenhuma consulta nem nada seu). **Pode estar desatualizado** aparece ao lado de um mecanismo quando páginas que deveriam ter resultados foram encontradas sem nenhum três vezes seguidas; os resultados então aparecem como o mecanismo os enviou, nunca ocultados pela metade. **Atualizar agora** pede layouts mais novos na hora.
- **Abas privadas.** Suas listas valem em uma aba privada assim como os filtros do bloqueador de anúncios, e nada é registrado: os dois itens do botão direito não aparecem, então uma aba privada nunca adiciona um site.
- **O que fica guardado.** As listas e os layouts ficam neste computador, no banco de dados e na pasta de dados do próprio app, e não usam nenhum modelo. As abas contam quantos resultados uma página tinha e quantos cada regra ocultou (apenas números, sem endereço e sem palavras, mantidos para as suas últimas oito visitas) para perceber quando um layout ficou desatualizado; **Limpar dados de navegação** com **Histórico de navegação** marcado esquece as contagens. Os agentes não podem ler nada disso.

**Executar ajustes de sites** nas configurações do navegador desativa tudo isso, junto com todas as outras mudanças que as páginas de um site recebem do app; no cadeado de um site, **Ajustes neste site** os desativa apenas para aquele site enquanto ele tiver algum.

### Alterar este site

Você pode mudar a aparência de qualquer site no seu próprio navegador, com as suas próprias palavras: ocultar as partes que você nunca quer ver ou aumentar o texto dele. A mudança é mantida para esse site e reaplicada toda vez que você o abre. Isso funciona no navegador do próprio app para computador, em uma página da web em uma das suas próprias abas, não em abas privativas nem nos navegadores dos agentes.

**Alterar este site…** no [cadeado](/guide/web#the-padlock) do site abre uma coluna ao lado da página.

1. Escreva na caixa o que deve mudar (“ocultar os vídeos ao lado daquele que estou assistindo”, “aumentar o texto do artigo”).
2. Pressione **Fazer a alteração** (ou **Enter**). O modelo auxiliar escreve a mudança, e ela é aplicada nesta aba na hora. A coluna diz o que ela faz, como **Oculta 2 partes:** com cada parte nomeada, ou **Muda o estilo de:**, e **Mostrar o código** mostra as regras.
3. **Manter** a salva: a partir de agora, ela é executada em todas as páginas desse site. **Desfazer** a retira da página e deixa suas palavras na caixa, para você dizer de outro jeito. Até você mantê-la, a mudança vale somente nesta aba: fechar a coluna ou sair da página a retira.

Uma mudança só pode ocultar partes de uma página e mudar o estilo delas. Ela não pode executar um script, pressionar um botão, adicionar nada à página, levar você a outra página nem carregar nada da web. Uma parte que ocultaria mais de 60% da página não é aplicada, e a coluna informa isso. Quando o modelo não encontra nada que possa mudar, ele diz por quê.

**Escolher o que ocultar** funciona sem um modelo. Mova o ponteiro sobre a página, e a parte sob ele é contornada; clique nela, ou pressione **↑** e **↓** (**Ampliar** e **Reduzir** na coluna) para pegar uma porção maior ou menor da página, depois **Enter** (**Usar**). **Esc** ou o botão direito do mouse (**Cancelar**) deixa a página como estava. Os cliques nunca chegam à página, então escolher um link não o abre. Com a caixa vazia, a parte escolhida é ocultada nesta aba na hora, para você usar **Manter** ou **Desfazer**. Com palavras na caixa, a parte vai junto com elas para o modelo quando você pressiona **Fazer a alteração**.

**O que é enviado, e para qual modelo.** **Fazer a alteração** envia suas palavras e um mapa da página ao modelo auxiliar do app ([Configurações → Agentes → Modelos → Modelo auxiliar](/settings?s=models&find=Helper%20model)), e a linha abaixo do botão informa o nome dele. O mapa diz como a página é construída, em cerca de 6 KB no máximo: suas partes, os nomes que o código do próprio site dá a elas, quanto da tela cada uma ocupa e os formatos dos links dela (como `/shorts/:id`), com os rótulos das partes principais e de alguns botões e, quando você escolheu uma parte, essa parte e o que a contém. Ele nunca contém o texto da página, nada digitado em uma caixa nem o trecho de um endereço depois de um ?. **Mostrar o que é enviado** o exibe. Se nada na página corresponder ao que o modelo escreveu, ele é consultado mais uma vez, com um modelo mais forte quando o auxiliar está em Automático: no máximo duas chamadas cada vez que você pressiona o botão. Nada é enviado até você pressionar, e uma mudança mantida é executada sem modelo algum.

**Seus ajustes.** No cadeado de um site, cada mudança que você manteve para ele tem uma opção de ativar e desativar e um menu com **Alterar as palavras**, **Escrever de novo** e **Excluir**. [Configurações do navegador → Ajustes de sites](/settings?s=browser&find=Browser%20settings) lista todos eles, cada um com sua opção de ativar e desativar e **Excluir**. Os sites mudam: quando uma parte que um ajuste oculta foi encontrada em pelo menos três das últimas oito páginas do site que você abriu, e em nenhuma das três últimas, o cadeado o marca como **Parou de corresponder** (o que também pode significar apenas que suas últimas páginas não tinham essa parte). **Escrever de novo** mostra o que o ajuste faz como está agora; pressione **Escrever de novo** ali para enviar o mapa da página como ela é hoje, com suas primeiras palavras e as regras antigas, e **Manter** coloca a nova mudança no lugar da antiga.

**Abas privativas.** As mudanças que você manteve valem em uma aba privativa assim como os filtros do bloqueador de anúncios, mas **Alterar este site…** não está lá, nenhum mapa é feito e nada é contado.

**O que fica guardado.** Seus ajustes (as palavras, as regras e os sites deles) ficam no banco de dados do próprio app neste computador. Suas abas contam quantas partes cada regra encontrou (somente números, sem endereço e sem texto), para perceber quando uma parou de corresponder; **Limpar dados de navegação** com **Histórico de navegação** marcado apaga as contagens, e seus ajustes permanecem. Os agentes não podem ler nem mudar nada disso.

### O cadeado

O cadeado no início da barra de endereço mostra se a conexão com o site é segura (“Não seguro”, com um cadeado aberto, para uma página http). Clique nele para ver o site, se a conexão dele é segura e o que você permitiu ou bloqueou para ele (cada item com **Esquecer**, para que ele pergunte de novo). Os anúncios e rastreadores bloqueados na página ficam no escudo, à direita da barra de endereço (veja [Bloquear anúncios e rastreadores](/guide/web#block-ads-and-trackers)). Em uma página da web, ele também tem:

- Selos sobre a página que não couberam ao lado do endereço (como **Artigo** ou **Senhas**), cada um abrindo como abre ali.
- **Páginas escuras neste site**, uma chave que aparece enquanto as [páginas escuras](/guide/web#dark-pages) estão ativadas: desative-a para mostrar este site como ele é.
- **Alterar este site…**, para ocultar partes das páginas do site ou mudar o estilo delas com as suas próprias palavras (veja [Alterar este site](/guide/web#change-this-site)), e abaixo dele cada mudança que você manteve para o site, com sua opção de ativar e desativar e seu menu.
- **Ajustes neste site**, uma opção que aparece enquanto **Executar ajustes de sites** está ativado e o site tem mudanças próprias (as suas ou, no site de um mecanismo de busca, as dos [resultados de busca limpos](/guide/web#clean-search-results) enquanto eles ocultam ou movem algo nele): desative-a para mostrar o site como ele o envia.
- **Nunca suspender este site**, uma chave que aparece enquanto [Suspender abas sem uso](/guide/web#sleeping-tabs) está ativado.
- **Oferecer Preencher este formulário neste site**, uma chave que aparece em uma página com um formulário longo e em um site no qual você a desativou (veja [Preencher este formulário](/guide/web#fill-this-form)).
- **Mostrar correspondências das minhas coisas neste site**, uma chave que aparece enquanto [Você já viu isto antes](/guide/web#youve-seen-this-before) está ativado.
- No ChatGPT, no Claude e no Gemini, as duas opções do site, **Manter minhas conversas** e **Adicionar o que o Hydor sabe** (veja [Sites de chat com IA](/guide/web#ai-chat-sites)).
- **Lembrar aqui o que as páginas dizem**, um botão em um site da web que não está em uma aba privada, que aparece enquanto [Lembrar o que as páginas dizem](/guide/web#remember-what-pages-say) está ligado. Um site da lista de tipos nunca lembrados (e-mail, bancos…) fica com ele desligado, com uma linha avisando, até você ligá-lo; endereços locais e sites de chat de IA, que nunca são lembrados, não têm esse botão.
- **Cookies e dados do site**, com **Excluir**. Ele pergunta antes ("Delete the cookies and site data of example.com? You’ll be signed out of it."); pressionar **Excluir** remove os cookies e os dados armazenados desse site, e dos subdomínios dele também (para `mail.example.com`, os de example.com), dos logins próprios desta aba (os de uma aba privada são só dela), e carrega a página de novo. Um aviso diz o que foi excluído. Os arquivos em cache ficam: **Limpar dados de navegação** nas configurações do navegador os limpa, e tudo de todos os sites.

### Downloads

Um arquivo baixado por uma página é salvo na pasta Downloads do computador onde o app está rodando e aparece em **Menu** (⋯) → **Downloads** como "Baixando…", "Concluído" ou "Falhou", com o caminho dele. Um download feito em uma aba privada é salvo da mesma forma e aparece aqui, mas não é adicionado à lista que a caixa de busca (Ctrl+K) encontra. Clique em um download concluído para vê-lo na pasta dele: o app para computador abre o gerenciador de arquivos do sistema com o arquivo selecionado (**Mostrar no Finder**, **Mostrar no Explorador de Arquivos** ou **Mostrar na pasta**; veja [Trabalhar com arquivos e pastas](/guide/files-git#work-with-files-and-folders)). Para baixar muitos arquivos de uma página de uma só vez, veja [Baixar tudo](/guide/web#download-everything).

### Baixar tudo

Baixe de uma só vez muitos arquivos da página em que você está: PDFs, imagens, vídeos, sons, arquivos compactados, documentos e quaisquer outros. Clique com o botão direito na página → **Baixar tudo…** (oferecido quando a página tem dois arquivos ou mais), ou **Menu** (⋯) → **Downloads** → **Baixar desta página…**. Um quadro se abre na coluna ao lado da página; [/browser?panel=grab](/browser?panel=grab) o abre para a aba que está na frente. Somente no seu próprio navegador (o app para computador), e não em uma aba privada.

**O que aparece na lista.** O que a página contém agora: os arquivos para os quais ela tem links, as imagens que ela mostra (e a maior versão que ela oferece de cada uma), imagens que ela ainda não carregou, vídeos, sons e PDFs mostrados na página. Cada um tem nome, tipo, tamanho, a largura e a altura no caso de uma imagem, uma pequena prévia no caso das imagens e o site dele, quando é outro. Os tamanhos vão sendo preenchidos conforme os sites respondem; essa consulta usa no máximo os primeiros 64 KB de um arquivo. Links para outras páginas nunca são seguidos, e imagens usadas como plano de fundo, desenhos que a própria página faz e os vídeos de muitos reprodutores de vídeo não aparecem na lista. Em uma página que carrega mais conteúdo conforme você rola, role primeiro e depois pressione **Verificar de novo** (as setas no topo). Uma lista comporta até 2.000 arquivos.

**Filtros** reduzem a lista:

- Os tipos no topo (**PDF**, **Imagens**, **Vídeos**, **Sons**, **Arquivos compactados**, **Documentos** e cada uma das outras terminações, como .csv): pressione um para deixá-lo de fora, e de novo para trazê-lo de volta.
- **Tamanho**, **Mínimo** e **Máximo**: digite um tamanho como 500 KB, 2,5 MB ou 1 GB (um número sozinho conta como megabytes).
- **Largura da imagem** e **Altura da imagem**, **Mínimo** e **Máximo**, em pixels. Valem somente para imagens.
- **Palavras no nome**: todas as palavras precisam estar no nome do arquivo.
- **Somente este site** deixa de fora os arquivos que vêm de outros sites.
- **Incluir tamanhos desconhecidos**: enquanto há um filtro de tamanho definido, um arquivo cujo tamanho (ou tamanho de imagem) não é conhecido fica de fora, e o número ao lado desta opção diz quantos são; ative-a para mantê-los.

Os filtros são lembrados para cada site (os 500 que você usou por último). **Limpar filtros** mostra tudo de novo.

**Escolher e baixar.** Todo arquivo tem uma caixa de marcação: desmarque uma para deixar o arquivo de fora, ou use a caixa acima da lista para marcar ou desmarcar todos os listados. Arquivos de programas e instaladores (.exe, .msi, .dmg, .apk, .sh, .bat, .jar e semelhantes) começam desmarcados. O rodapé do quadro diz quantos arquivos correspondem e qual é o tamanho deles. **Salvar em** escolhe para onde eles vão: a **Pasta Downloads**, ou um projeto (ou uma pasta dentro dele) cuja pasta está neste computador. Depois pressione **Baixar** (o botão diz quantos arquivos e qual o tamanho). Mais de 5 GB no total pede sua confirmação antes.

**O trabalho** ganha uma linha no topo de **Downloads**, dizendo quantos arquivos foram concluídos, como "37 de 148 · 210 MB", com **Pausar**, **Retomar**, **Parar** e, depois que um arquivo é salvo, **Mostrar na pasta** (**Mostrar no Finder** no Mac). Ele continua com o quadro fechado e enquanto você navega. Baixa três arquivos por vez, dois de um mesmo site, e deixa em paz um site que pede para esperar, pelo tempo que ele pedir. Se o app for fechado, o trabalho estará como **Pausado** quando você o abrir de novo: pressione **Retomar**. Um arquivo continua de onde parou quando o site dele permite; caso contrário, começa de novo, e a linha informa isso. Um trabalho também é pausado quando o disco está cheio ou a pasta dele não existe mais.

**Nada é salvo duas vezes.** Um endereço é baixado uma única vez; dois arquivos com o mesmo conteúdo são mantidos uma vez só (a linha diz quantas cópias ficaram de fora); e os arquivos que um trabalho anterior salvou na mesma pasta são pulados. Nenhum arquivo seu é sobrescrito (um nome já usado recebe um número). Nada é aberto para você, e, se um site envia um programa no lugar de outro tipo de arquivo, nada é salvo. O **×** tira da lista um trabalho concluído; os arquivos dele permanecem.

**O que continua privado.** Os pedidos vão somente para os sites onde estão os arquivos, com as contas em que você entrou neles, como fazem os do seu próprio navegador. Nada vai para um modelo, e os agentes nunca veem essas listas nem esses trabalhos. Um trabalho concluído aparece no que a caixa de busca (Ctrl+K) encontra como um único download, como "148 arquivos de example.com"; **Limpar dados de navegação** com o histórico marcado faz com que ele seja esquecido, junto com os filtros lembrados, e os arquivos permanecem.

### Quando um site pede uma permissão

Quando uma página no seu próprio navegador pede para usar sua câmera, seu microfone, sua localização, notificações, sua área de transferência ou algo parecido, uma barra acima da página avisa ("example.com quer usar sua câmera") com **Não permitir** e **Permitir**. Sua resposta fica guardada para aquele site, então ele pergunta só uma vez; para ver o que você permitiu ou bloqueou, ou para ser perguntado de novo, abra o cadeado, ou **Menu** (⋯) → **Permissões do site**, e clique em **Esquecer** ao lado de uma resposta. Os navegadores dos agentes recusam sozinhos todos esses pedidos, exceto para preencher a tela e para copiar para a sua área de transferência. Em uma aba privada, a barra pergunta toda vez: sua resposta é esquecida quando a aba é fechada, e um "Permitir" que você deu em uma aba normal não vale ali (um site que você bloqueou continua bloqueado). A pergunta em pop-up de uma página (um alerta, uma pergunta de sim ou não ou um campo de texto) aparece acima da página, como no navegador dos agentes (veja [Responder às perguntas em pop-up de uma página](/guide/web#answer-a-pages-pop-up-questions)).

### Uma pergunta por vez acima da página

A página **Navegador** faz suas perguntas em uma barra acima da página, e nunca duas ao mesmo tempo. Primeiro vem a pergunta de permissão de um site, depois **Salvar senha?** (veja [Senhas e chaves de acesso](/guide/web#passwords-and-passkeys)), depois a oferta para salvar uma chave de recuperação do cofre, depois a oferta para tornar o Hydor o seu navegador padrão e, por fim, a oferta para trazer seus favoritos e seu histórico. O que ainda não foi mostrado espera a vez e volta quando a barra anterior é respondida. Nenhuma barra aparece enquanto você assiste ao navegador de um agente (veja [Assistir ao navegador ao vivo](/guide/web#watch-the-browser-live)) ou enquanto o tour de boas-vindas está aberto.

### Tornar o Hydor o seu navegador padrão

Quando o Hydor é o seu navegador padrão, um link em que você clica em um e-mail, em um chat ou em qualquer outro app traz a janela do Hydor para a frente, com a página em uma nova aba da página **Navegador**. Ela nunca é uma aba privada, e só abrem de fora endereços da web (http e https) e seus próprios arquivos .html: outros tipos de link, como `javascript:` ou `data:`, são descartados. Funciona com o Hydor aberto, fechado na barra de menus ou na bandeja, e fora de execução (o link o inicia). Links nas páginas do próprio Hydor que apontam para fora do app abrem do mesmo jeito, então nada passa pelo sistema e volta. Uma página aberta de um arquivo no seu computador não consegue usar o próprio código para ler seus outros arquivos, como no Chrome: as imagens, os estilos e os scripts que ela indica continuam sendo carregados.

Há três lugares para torná-lo o padrão, todos no app para desktop neste computador:

- **Uma barra acima da página.** Depois que você usar a página Navegador em três dias diferentes nos últimos 30, e enquanto outro navegador for o seu padrão, uma barra pergunta “Tornar o Hydor o seu navegador padrão?” com **Tornar padrão**, **Agora não** e **Não perguntar novamente**. Ela aparece no máximo uma vez por visita, e da próxima vez só depois de três semanas (ela pergunta no máximo três vezes ao todo; **Agora não** e ignorar a barra contam do mesmo jeito). **Não perguntar novamente** encerra isso de vez. A barra some sozinha quando o Hydor passa a ser o padrão.
- **O tour de boas-vindas**, na etapa depois de **Trazer seus favoritos e seu histórico?**, com **Tornar padrão** e **Pular**. **Pular** ali não inicia as três semanas: a barra acima da página mantém a própria contagem.
- **Uma linha nas configurações**: [Configurações → Navegador → Sua própria navegação → Navegador padrão](/settings?s=browser&find=Default%20browser) mostra **O Hydor é o seu navegador padrão** ou **Outro navegador é o seu padrão**, com **Tornar padrão**.

O que **Tornar padrão** faz depende do sistema, porque nenhum deixa um app escolher por você sem que você saiba:

- **No Mac**, o macOS pergunta a você em sua própria caixa de diálogo (pode perguntar para http e para https). O Hydor lê a resposta de volta.
- **No Windows**, nenhum programa pode se definir como navegador padrão, então **Tornar padrão** abre a página **Aplicativos padrão** do Windows no Hydor, e ali você clica em **Definir padrão**. O Hydor lê a resposta de novo quando você volta para a janela dele; até o Windows confirmar, a oferta continua e não conta como resposta. No Windows 10 e nas primeiras versões do Windows 11, a página lista todos os apps: escolha o Hydor nela.
- **No Linux**, o Hydor executa `xdg-settings set default-web-browser hydor.desktop` e lê a configuração de volta. O `.deb` já traz a entrada; um AppImage não é instalado, então o Hydor primeiro cria uma, `hydor.desktop` em `~/.local/share/applications`, que inicia o AppImage que você executou. Uma cópia que não é nenhuma das duas (uma pasta descompactada) não tem nada para escolher, e o botão avisa isso.

Enquanto o Hydor for o seu navegador padrão, **Abrir link no seu navegador padrão** some do menu de clique com o botão direito em um link (só traria o link de volta para cá), e **Open in Browser**, que abre o endereço do próprio Hydor, sai do menu da bandeja e do menu **Ajuda**. Para voltar a usar outro navegador, escolha-o nas configurações do próprio sistema; o Hydor percebe quando a janela dele volta para a frente.

Nada sai do seu computador por causa disso, e nenhum modelo é chamado. Um link que outro app entrega ao Hydor é uma página que você escolheu abrir.

### Senhas e chaves de acesso

O Hydor salva as senhas com que você entra nos sites no seu próprio navegador, preenche-as de novo e traz as que outro navegador ou gerenciador de senhas exportou. Tudo acontece no app para computador, neste computador; uma aba privada não salva nem preenche nada.

- **Salvamento.** Quando você entra em um site e a página seguinte não tem campo de senha (a entrada deu certo), uma barra acima da página pergunta **Salvar a senha de name@mail.com em shop.example?**, com **Mostrar** (a senha, até você pressionar de novo), **Nunca para este site**, **Agora não** e **Salvar**. Uma entrada que não deu certo (o formulário volta) não pergunta nada. Quando a senha que você usou é diferente da salva, a barra pergunta **Atualizar a senha de …?**. Um site para o qual você respondeu **Nunca para este site** aparece no fim do painel, em **Nunca oferecer para**: pressione **×** ao lado dele para voltar a receber a pergunta. Uma entrada que pede o nome de usuário e a senha em duas páginas é salva como uma só. Uma que a barra deixou passar você adiciona à mão no painel.
- **Preenchimento.** Em uma página com um campo de senha e um login salvo para aquele site, um selo **Senhas** com uma chave aparece na barra de endereço (quando outros dois selos sobre a página ocupam o espaço, ele é listado no [cadeado](/guide/web#the-padlock)). Clique nele e escolha o login: o nome de usuário e a senha são preenchidos, e o botão da própria página os envia (o Hydor nunca envia um formulário). Um login só é preenchido no site para o qual foi salvo, exatamente (não em outro site que mostre um formulário dele; neste computador, somente na mesma porta, para que dois apps que você executa aqui nunca compartilhem um login), somente por https ou neste computador, e dentro de um quadro apenas quando o quadro é do próprio site.
- **Uma senha forte.** Em um formulário de cadastro, o selo **Senhas** também oferece **Sugerir uma senha forte**: 20 caracteres aleatórios (letras, dígitos e alguns símbolos, respeitando o tamanho e os caracteres que o campo permite), preenchidos no campo de senha e no campo de repetição. Quando você se cadastra, a barra oferece salvá-la.
- **O painel Senhas**: **Menu** (⋯) → **Senhas**, ou [Senhas](/browser?panel=passwords). Pesquise e depois clique em um login para ver o nome de usuário e a senha (**Mostrar senha** e **Copiar senha**: uma senha copiada sai da área de transferência depois de 30 segundos), a nota dele, **Editar**, **Excluir** e **Os agentes podem usá-la**. **+** (**Adicionar senha**) adiciona um à mão, com um botão de brilhos para uma senha forte. Um login visto em vazamentos de dados é marcado como **Vazada**.
- **Verificar vazamentos** procura cada senha na lista do [Have I Been Pwned](https://haveibeenpwned.com/Passwords) de senhas vistas em vazamentos de dados. Só os cinco primeiros caracteres do hash de cada senha saem do seu computador, nunca a senha, e a resposta vem preenchida com dados extras para que o tamanho dela também não revele nada; o resto é comparado aqui. A verificação só é executada quando você pressiona o botão.
- **Importar…** abre um seletor de arquivos para o arquivo de senhas que você exportou do Chrome, Edge, Firefox, Safari, Bitwarden ou 1Password (um arquivo CSV). Primeiro ele diz o que encontrou (novas, já salvas, ignoradas e linhas com um código de uso único, que não são importadas), depois vem **Importar**. Uma exportação é texto simples que qualquer pessoa pode ler, por isso em seguida ele oferece **Mover o arquivo para a Lixeira**.
- **Os agentes podem usá-la** (desativado no início, para cada login) permite que os agentes entrem naquele site com ele: a opção adiciona duas chaves ao [cofre](/guide/connections#keep-keys-in-the-vault), com nomes como `LOGIN_SHOP_EXAMPLE_USERNAME` e `LOGIN_SHOP_EXAMPLE_PASSWORD`, que os agentes só podem digitar naquele site, pelo nome, sem nunca vê-las. Desativar a opção as exclui, e uma senha nova as altera.

Suas senhas ficam no banco de dados do cofre, criptografadas com a chave do cofre, e cada valor é vinculado ao próprio login. Nenhuma rota do app jamais envia uma senha: elas trafegam apenas entre o app para computador e o servidor dele neste computador, e vão para a página quando você pressiona **Mostrar**, **Copiar**, um login na lista do selo **Senhas** ou **Salvar**. Os agentes nunca veem suas senhas, seus nomes de usuário nem o painel, exceto um login com **Os agentes podem usá-la** ativado, e mesmo assim só pelo nome. Onde a chave do cofre é guardada, e como salvar uma chave de recuperação, está em [Onde a chave do cofre é guardada](/guide/connections#where-the-vaults-key-is-kept).

[Configurações → Navegador → Senhas](/settings?s=browser&find=Passwords) tem **Oferecer para salvar senhas** (a barra), **Oferecer uma senha forte** (a sugestão do selo **Senhas** em formulários de cadastro), **Chaves de acesso**, o botão da chave do cofre e a chave de recuperação.

As **Chaves de acesso** funcionam como o Chromium as oferece: um site que permite entrar com uma chave de acesso pode usar uma chave de segurança (USB ou NFC) em qualquer computador, e o Windows Hello no Windows. No Mac, o Touch ID está desativado: a Apple só deixa um app usá-lo quando a própria Apple assinou o app com um grupo de chaves, e esta cópia do Hydor é assinada por ela mesma. As chaves de acesso guardadas no seu celular, nas Chaves do iCloud ou em outro gerenciador de senhas não são acessíveis aqui, e o Hydor não guarda chaves de acesso próprias.

## Favoritos

Os sites da barra de favoritos ficam fixados no topo da coluna de abas assim que você tem um favorito nela (no celular não há coluna de abas; seus favoritos ficam no menu). Clique em um para abri-lo na aba aberta; Ctrl+clique (⌘+clique no Mac) ou um clique com o botão do meio o abre em uma nova aba. Uma pasta abre uma lista do que há nela, e dez blocos é o máximo que ela mostra (um bloco **…** lista o restante). Clique com o botão direito em um bloco para ver **Abrir**, **Abrir em uma nova aba**, **Editar** (**Renomear** para uma pasta) e **Excluir**.

Para ver todos, clique em **Menu** (⋯) → **Favoritos**, ou acesse [Favoritos](/browser?panel=bookmarks). O painel tem dois lugares, **Barra de favoritos** e **Outros favoritos**, e as pastas dentro deles abrem e fecham; cada uma continua como você a deixou na próxima vez que abrir o painel.

- **Pesquisar nos seus favoritos** (a caixa no topo) encontra um favorito pelas palavras dele (veja [Pesquisar nos seus favoritos](/guide/web#search-your-bookmarks)).
- **Nova pasta** (no topo) adiciona uma pasta à barra e pede o nome dela.
- **Organizar com IA** (o botão de brilhos no topo, ao lado de **Nova pasta**) separa seus favoritos em pastas por assunto (veja [Organizar com IA](/guide/web#organize-with-ai)).
- Passe o mouse sobre uma linha para ver **Mover para cima**, **Mover para baixo**, **Editar** (**Renomear** para uma pasta) e **Excluir**. Você também pode arrastar uma linha: sobre o meio de uma pasta para colocá-la dentro, ou entre linhas para posicioná-la ali. Uma pasta não pode ir para dentro dela mesma. Excluir uma pasta pede confirmação antes e leva junto o que há nela.
- O endereço de um favorito começa com http://, https://, file:// ou chrome-extension://. Você pode guardar até 20.000.

### Pesquisar nos seus favoritos

No topo do painel, a caixa **Pesquisar nos seus favoritos** encontra favoritos por todas as palavras que você digitar, nos nomes e nos endereços deles (maiúsculas e acentos não importam), e pastas pelos nomes. Enquanto a caixa tiver palavras, o painel mostra **Pastas** (até 20) e **Favoritos** (até 200) no lugar das pastas, e cada favorito mostra o site dele e onde está, como "Barra de favoritos › Imported from Chrome › Research".

- Clique em uma pasta para vê-la entre as suas pastas: a pesquisa é limpa e a pasta abre.
- Clique em um favorito para abri-lo; Ctrl+clique (⌘+clique no Mac) o abre em uma nova aba.
- Passe o mouse sobre um favorito para ver **Mostrar na pasta**, **Editar** e **Excluir**.
- **Enter** abre o primeiro favorito encontrado, e **Esc** limpa a pesquisa.

### Organizar com IA

Com muitos favoritos, o botão de brilhos **Organizar com IA** no topo do painel, ao lado de **Nova pasta**, separa os favoritos em pastas por assunto. Você também pode procurar por "Organizar favoritos com IA" na caixa de busca (Ctrl+K), ou acessar [Organizar com IA](/browser?panel=bookmarks&organize=1). Isso abre **Organize seus favoritos com IA**, onde você escolhe como:

- **Manter minhas pastas** (escolhido de início): suas pastas, e os favoritos que estão nelas, continuam como estão. Os favoritos soltos vão para a pasta que combina: uma das suas ou uma nova. Solto quer dizer que está em **Outros favoritos** mesmo, ou em uma pasta que só reúne favoritos, como a "Imported from Chrome" de uma importação e as pastas "Other bookmarks" ou "Mobile bookmarks" dentro dela (o modelo auxiliar as distingue das suas próprias pastas, em qualquer idioma). Uma pasta de reunião que a organização esvazia é removida (uma que já estava vazia continua); nenhuma outra pasta é removida, renomeada ou movida. As novas pastas vão para o fim de **Outros favoritos**, ou para dentro de uma das suas pastas.
- **Recomeçar**: todos os favoritos vão para novas pastas por assunto, em **Outros favoritos**, e suas pastas antigas são removidas. As novas pastas ficam primeiro em **Outros favoritos**, por nome, com até um nível de subpastas; uma pasta que ficar com um favorito que o modelo não conseguiu encaixar continua.

De qualquer forma, os sites fixados na sua barra de favoritos (os links da própria barra) continuam onde estão.

**O que é enviado, e para qual modelo.** Somente quando você clica em **Organizar**, os títulos e os endereços dos seus favoritos (sem o que vem depois de um **?** ou **#**) e os nomes das suas pastas vão para o modelo auxiliar do app, o que escreve os títulos das sessões e as notas da memória ([Configurações → Agentes → Modelos → Modelo auxiliar](/settings?s=models&find=Helper%20model)). Em Automático, é o Claude Haiku pelo Claude Code, ou então o Codex, na medida em que você tiver entrado neles, ou então um dos seus modelos do Custom; um modelo seu neste computador mantém tudo aqui. Nada é enviado em nenhum outro momento. Se o título de um favorito for privado, não clique nele (ou coloque um modelo neste computador como auxiliar).

Funciona em duas etapas: primeiro define as pastas, depois separa os favoritos nelas, 150 por vez; algumas centenas de favoritos levam um ou dois minutos. Enquanto trabalha, o topo do painel diz "Definindo as pastas…", depois "Organizando seus favoritos… 150 de 412" com uma barra, e **Parar**, que não altera nada. Quando termina, ele diz o que fez, como "412 favoritos organizados em 14 novas pastas. 3 pastas vazias removidas.", e as pastas aparecem fechadas para que as novas sejam vistas de relance. **Desfazer** devolve todos os favoritos ao que eram, desde que você não tenha alterado seus favoritos depois; o X fecha o aviso. Se falhar, nada é alterado, e **Tentar de novo** o abre outra vez.

Os agentes não podem organizar seus favoritos por você: sua navegação é só sua. Peça a um deles, e ele diz onde fica o botão.

### Trazer favoritos

Em **Importar** no painel, o app lista os navegadores deste computador que têm favoritos, cada um com a quantidade: Chrome (e Chrome Beta), Chromium, Edge, Brave, Vivaldi, Opera, Firefox e, só no Mac, Arc e Safari. Um navegador com vários perfis aparece uma vez para cada um, pelo nome do perfil. Clique em **Importar** em um deles e os favoritos dele entram em uma nova pasta no fim da barra de favoritos, chamada "Imported from Chrome" ("Imported from Chrome (Work)" quando o navegador tem vários perfis). Ela mantém as pastas do próprio navegador: primeiro o que estava na barra de favoritos dele, depois os outros favoritos, os do celular e o menu do Firefox, como pastas com os nomes que aquele navegador dá. Links que não são páginas da web, como os javascript:, e pastas vazias ficam de fora. O Firefox pode ficar aberto. No app para computador, o tour de boas-vindas também oferece isso, em uma página própria, **Trazer seus favoritos e seu histórico?**, quando o Hydor encontra outros navegadores neste computador (veja [Fazer o tour](/guide/app#take-the-tour)).

Na primeira vez que você abre a página Navegador, quando o Hydor encontra outros navegadores neste computador e a importação ainda não foi oferecida a você (a página do tour conta), uma barra acima da página pergunta "Trazer seus favoritos e seu histórico do Google Chrome e do Firefox?", citando os navegadores que encontrou. **Não, obrigado** a fecha, e **Importar…** abre o painel **Importar favoritos e histórico** ([Importar favoritos e histórico](/browser?panel=import)). A barra aparece só nessa visita; o painel fica disponível a qualquer momento nesse endereço, e a caixa de busca (Ctrl+K) o encontra. Os painéis **Favoritos** e **Histórico** também têm **Importar** no pé. Ele tem uma nota, "Os favoritos entram em uma nova pasta no fim da barra de favoritos, e o histórico se junta ao seu. Tudo fica neste computador.", depois os botões de alternância **Favoritos** e **Histórico** (os dois ativados) e uma linha para cada navegador (e perfil) com quantos favoritos e páginas de histórico ele tem, e **Importar**, que traz o que está ativado, como a página do tour faz. **Importado** aparece ao lado do que entrou, nos dois lugares. Se nenhum for encontrado, diz "Nenhum outro navegador foi encontrado neste computador."

O Safari guarda seus favoritos onde o macOS os protege. Até você permitir, a linha dele diz "O Hydor pode não ler os favoritos do Safari: permita em Ajustes do Sistema → Privacidade e Segurança → Acesso total ao disco". A linha dele mostra **Abrir Ajustes do Sistema** no lugar de **Importar**: isso abre Ajustes do Sistema → Privacidade e Segurança → Acesso total ao disco, onde você ativa o Hydor (adicione-o com **+** se ele não estiver na lista). Quando você volta ao Hydor, ele verifica de novo, e a contagem do Safari e **Importar** aparecem. Se ainda não conseguir ler o Safari, a linha acrescenta "Permitiu? O macOS pode querer que o Hydor seja reaberto antes: feche o Hydor e abra-o de novo."

Para trazer um arquivo em vez disso, clique em **De um arquivo** e escolha um arquivo de favoritos exportado de qualquer navegador (um arquivo .html, de até 20 MB). Ele entra em uma pasta chamada "Imported bookmarks".

### Levar seus favoritos para fora

**Exportar**, em **Importar**, salva todos os favoritos como `bookmarks.html`, que o Chrome, o Firefox e o Safari conseguem importar.

## Extensões do Chrome

Seu próprio navegador pode executar extensões do Chrome: um gerenciador de senhas, um modo escuro, um tradutor. Pressione **Menu** (⋯) → **Extensões**, ou acesse [Extensões](/browser?panel=extensions). As extensões são executadas no navegador do próprio app para computador. Em outros lugares, o painel as guarda e avisa isso (“As extensões são executadas no navegador do próprio app para computador. Elas ficam guardadas aqui e são executadas lá.”). Uma extensão é executada com seus logins e pode ler os sites que ela pede, então adicione apenas as que você considera confiáveis.

### Adicionar uma extensão

- **Da Chrome Web Store**: cole o link da extensão (um endereço chromewebstore.google.com ou chrome.google.com/webstore) ou o id dela (32 letras de a a p) em **Da Chrome Web Store** e pressione **Adicionar**. Ou abra a página da extensão no seu próprio navegador e pressione **Adicionar ao Hydor** na barra superior. O app baixa a extensão da Chrome Web Store (uma solicitação ao Google) e guarda o id dela na Web Store.
- **De uma pasta**: pressione **Escolher uma pasta** (no app para computador) ou digite o caminho da pasta (em outros lugares: uma pasta do computador em que o app é executado), para uma extensão descompactada que tenha um manifest.json. Ela é usada onde está, sem ser copiada, então as alterações de quem desenvolve aparecem.
- **De seus outros navegadores**: as extensões instaladas no Chrome, no Edge, no Brave e em outros navegadores baseados em Chromium neste computador são listadas, cada uma com uma caixa de seleção. Marque as que você quer e pressione **Importar**. As que já estão aqui aparecem com “Já está aqui”, e as que estão desativadas no navegador delas aparecem com “Desativada lá”.

As extensões não são atualizadas sozinhas. Adicione uma de novo da Chrome Web Store para obter a versão mais recente; ela substitui a antiga.

### Desativar uma extensão ou removê-la

Cada extensão no painel mostra o ícone, o nome e a versão, além de um interruptor que a ativa ou desativa. **Remover** a exclui (os arquivos de uma pasta permanecem). **Opções** abre a página de opções dela em uma aba.

Quando uma extensão tem um botão na barra de ferramentas, ele aparece à direita da barra de endereços enquanto a extensão está ativada e fixada: clique nele para abrir o popup embaixo do botão, e um selo nele, um número ou algumas letras, mostra o que a extensão informa. As extensões que você não fixou não têm botão próprio e ficam no botão **Extensões** (a peça de quebra-cabeça), depois das outras. Ele aparece enquanto pelo menos uma extensão está ativada.

- **Usar uma extensão pelo menu**: pressione **Extensões** e clique no nome de uma extensão para usá-la, como você clicaria no botão dela. Uma extensão sem botão próprio na barra de ferramentas também aparece na lista: o nome dela abre a página de opções, quando ela tem uma.
- **Fixar ou desafixar**: o alfinete ao lado de uma extensão nesse menu (**Fixar na barra de ferramentas**, ou **Desafixar da barra de ferramentas** quando ela está fixada) mostra ou oculta o botão dela na barra de ferramentas. O alfinete fica aceso enquanto ela está fixada. Fixar muda apenas a barra de ferramentas: a extensão continua sendo executada de qualquer forma.
- **Mais opções para uma extensão**: o **⋮** ao lado dela tem **Opções** (quando ela tem uma página de opções), **Desativar** e **Remover**, que pergunta antes.
- **Gerenciar extensões**, no fim do menu, abre o painel.
- **Clique com o botão direito em um botão** da barra de ferramentas para ver um pequeno menu com o nome dele, depois **Opções** (quando a extensão tem uma página de opções), **Desafixar**, **Remover** e **Gerenciar extensões**.
- **Fixar na barra de ferramentas** também é um interruptor no painel, embaixo de cada extensão que está ativada e tem um botão.

Uma nova extensão começa fixada. As extensões que você importa do Chrome mantêm os alfinetes que tinham lá: as que você tinha fixado no Chrome ficam fixadas aqui, e as outras ficam no menu **Extensões**. Um clique em uma extensão que não está sendo executada neste navegador avisa isso (“… não está sendo executada neste navegador”).

**Também nos navegadores dos agentes** vem desativado no início. Quando ativado, a extensão também é executada nos navegadores dos agentes que guardam logins, aqueles que usam um perfil (veja [Manter logins com perfis](/guide/web#keep-sign-ins-with-profiles)), e somente nesses. Navegadores que começam do zero nunca recebem extensões. (Em um servidor, um Chromium ou Chrome for Testing as carrega; o Google Chrome não carrega mais.)

### O que pode não funcionar

O navegador do app para computador tem a maior parte do que o Chrome oferece às extensões. Funcionam o conteúdo que uma extensão adiciona às páginas, popups, páginas de opções, configurações guardadas, mensagens, selos, notificações (exibidas como as do sistema) e alarmes, e também o que uma extensão faz com suas abas: ela vê a aba em que você está, além do endereço e do título das páginas que pode ler; abre abas (em primeiro plano, como no Chrome), muda para elas e as fecha, e sabe quando elas carregam ou mudam. Os downloads dela são salvos como os seus, ela lê e define os cookies dos sites que pode usar, as páginas em segundo plano que ela cria para si mesma (offscreen) são executadas, e o painel lateral dela abre embaixo do botão, como um popup. Coisas que podem não funcionar: bloquear ou alterar solicitações (em que muitos bloqueadores de anúncios se baseiam), entrar com uma conta, o histórico e os favoritos do navegador, grupos de abas, atalhos de teclado de uma extensão e os itens que uma extensão adiciona ao menu do botão direito (aceitos, nunca exibidos). A linha da extensão informa quais delas ela pede, em um texto como “Algumas partes podem não funcionar aqui: bloquear ou alterar solicitações, entrar com uma conta”. Isso depende do que a extensão pede, então ela ainda pode funcionar bem.

## Entregar uma página a um agente

Um agente nunca recebe o seu próprio navegador. Você pode dar a ele uma página dele, de duas maneiras (uma [aba privada](/guide/web#private-tabs) não pode ser entregue: **Perguntar** fica esmaecido nela, e o app recusa a cópia da página): **Perguntar** dá a ele uma cópia para ler, e **Fazer** dá a ele uma aba para trabalhar. Ambos ficam em **Perguntar** na barra, que abre a coluna ao lado da página com um interruptor, **Perguntar** ou **Fazer** (veja [Perguntar ao lado da página](/guide/web#ask-beside-the-page)). Funcionam em uma página de um site. A caixa na barra faz as duas coisas com o que você digitar, conforme o interruptor: a linha **Perguntar sobre esta página: “…”** vira **Fazer isso nesta página: “…”** enquanto **Fazer** está selecionado.

### Perguntar sobre esta página

O agente recebe uma cópia da página, um arquivo com o título, o endereço, o que você tinha selecionado nela e o texto legível (até 200.000 caracteres), e uma nova sessão começa com a sua pergunta, no agente e no modelo que a página inicial usou por último. A resposta aparece na coluna ao lado da página, e **Abrir como sessão** leva você até ela. O agente não pode tocar na página nem ver seus logins: ele lê a cópia. Deixe a página terminar de carregar primeiro, pois a cópia é o que a aba mostra agora.

### Fazer na página

Com **Fazer** selecionado em Perguntar, a coluna pergunta “O que um agente deve fazer nesta página?” e mostra o que o agente recebe. Escolha **Claude Code** ou **Custom** no botão do agente (somente esses dois podem ficar restritos ao navegador; o app recusa os outros) e pressione **Fazer isso**. As palavras que você selecionou na página com **Perguntar a um agente sobre** ou uma imagem de **Perguntar sobre esta imagem** vão junto com o pedido. O agente recebe:

- **Uma aba só dele**, no navegador que guarda seus logins, aberta no endereço da sua página: ele entra como você nesse site. A sua própria aba continua onde está.
- **Somente esse site**: páginas de outros lugares não abrirão para ele. Para uma página neste computador, é somente esse endereço.
- **Somente o navegador**: sem comandos, sem arquivos, sem busca na web, sem outros apps, sem memória e sem subagentes. Uma sessão assim não pode ser continuada em outro agente, e uma bifurcação dela continua restrita ao navegador.
- **Uma parada antes de enviar**: ele pergunta, como acima, antes de pressionar um botão que envia, publica, exclui ou transfere algo, e é instruído a perguntar a você quando estiver em dúvida (veja [Botões que enviam, publicam ou excluem](/guide/web#buttons-that-send-post-or-delete)). Pagar é com você, como sempre.

A primeira mensagem do agente informa que a sua página está aberta no navegador dele e que ele trabalha ali sozinho. O navegador precisa estar ativado em Configurações (**Um navegador para agentes**). Depois que você pressiona **Fazer isso**, a aba do agente aparece no lugar da página, com a conversa dele ao lado (veja [Agentes trabalhando](/guide/web#agents-at-work)). De volta às suas abas, o Perguntar dessa aba mostra a conversa, com **Ver trabalhando** (a aba do agente aparece de novo), **Abrir como sessão** e **Novo pedido**.

### Retomar a página

No navegador de um agente que recebeu a sua página, o painel acima da caixa de mensagem dele diz “Sua aba de example.com” com **Retomar**, e a barra também diz isso enquanto você o observa. Pressione-o para fechar a aba do agente e abrir a página como uma nova aba sua, em primeiro plano. O agente é avisado: “Retomei a página: ela é minha de novo”. O navegador dele fecha com a última aba e, fora isso, como o de qualquer sessão quando a sessão termina (veja [Quando o navegador fecha](/guide/web#when-the-browser-closes)).

## Agentes trabalhando

Enquanto um agente tem um navegador aberto, a coluna de guias o lista em **Agentes trabalhando**, uma linha para cada um, com o título da sessão e o que ele está fazendo (“Clicando em “Entrar””, “Esperando você”, “Você está no controle: o agente espera”). A lista se mantém atualizada, e essa parte não existe quando nenhum agente tem um navegador aberto. Clique em uma linha para ver aquele navegador no lugar da página (ou clique nela com o botão direito e escolha **Assistir ao lado desta página** para manter a sua página ao lado: veja [Tela dividida](/guide/web#split-view)):

- A página aparece com as perguntas do agente acima dela, como em [Assumir o controle para entrar, resolver uma verificação ou pagar](/guide/web#take-over-to-log-in-solve-a-check-or-pay), e um anel ao redor: âmbar enquanto ele espera por você, azul enquanto você conduz. A caixa mostra um chip com o agente e o título da sessão (o **×** dele, **Voltar para suas abas**, volta) e o endereço da aba do agente.
- A barra tem **Parar** enquanto o agente trabalha, **Assumir** (ou **Devolver**, quando você conduz), **Retomar** para uma página que você entregou a ele, e **Abrir a sessão**. No app para computador, clique na página dele para usá-la você mesmo; o agente espera.
- A coluna à direita mostra a conversa da sessão, ao vivo, com a caixa de mensagem dela: veja o agente trabalhar, responda a ele ou envie uma mensagem. **Abrir a sessão** e **×** ficam no topo dela.

**Esc**, o **×** do chip, **Voltar para suas abas** ou um clique em uma das suas abas volta para as suas próprias abas; a coluna à direita mostra o que mostrava antes, ou se fecha.

## Configurar o navegador

Abra [Configurações → Recursos → Navegador](/settings?s=browser) (“Um navegador da web que os agentes usam, e que você pode acompanhar e assumir”).

### Um navegador para os agentes

[Um navegador para os agentes](/settings?s=browser&find=A%20browser%20for%20agents) é o interruptor ao lado do título da seção. Ele liga ou desliga o navegador para todos os agentes. Ele se liga sozinho quando um Chromium é encontrado, e só pode ser ligado depois que houver um. Quando está desligado, os agentes não recebem as ferramentas do navegador. Cada agente também tem o seu próprio interruptor **Usar um navegador**, em [O que ele pode usar](/guide/agents#what-it-may-use): um agente com ele desligado não recebe as ferramentas do navegador, seja qual for a configuração aqui.

### Chromium

[Chromium](/settings?s=browser&find=Chromium) mostra o que está em uso, com a versão, e onde ele fica em seu (i). O app escolhe, nesta ordem: no app para desktop, **O navegador próprio do app para desktop**; um Chrome ou Chromium instalado neste computador; um que ele mesmo baixou; e, por fim, um que o Playwright (uma ferramenta de teste de navegadores) instalou. Quando encontra mais de um, um seletor permite escolher: **O melhor encontrado** ou um em particular.

O navegador próprio do app para desktop não precisa de download e não tem um caminho para mostrar. Enquanto ele é o que está em uso, a linha diz “As páginas aparecem na janela do app.”, e **Baixar o Chrome** e **Mostrar uma janela** não aparecem, pois nenhum dos dois faz sentido para ele. Escolha outro Chromium e eles voltam. A página Navegador (o seu próprio navegador) usa o mesmo mecanismo.

Quando nenhum é encontrado, a linha avisa e oferece baixar o Chrome for Testing (cerca de 170 MB) para a pasta de dados do app: pressione **Baixar o Chrome**; uma barra mostra o progresso e, se falhar, a linha diz o motivo. O botão continua aparecendo enquanto não houver uma cópia baixada, mesmo que outro Chromium tenha sido encontrado.

Se o sandbox do próprio Chrome (a barreira entre as páginas e o resto do computador) não puder funcionar neste computador, uma nota avisa. As páginas continuam sem acesso à rede desta máquina, mas limite os perfis aos sites de que você precisa.

### Mostrar uma janela

[Mostrar uma janela](/settings?s=browser&find=Show%20a%20window) vem desligado: o navegador roda fora de vista, e você o acompanha no app. Ligado, ele também abre uma janela na tela deste computador. O headless shell do Playwright (um Chromium sem janela) não consegue mostrar uma, então o interruptor fica desligado com ele. A mudança vale na próxima vez que o navegador for iniciado. O interruptor não aparece enquanto o navegador próprio do app para desktop está em uso.

### Manter as páginas longe desta máquina e da rede dela

[Manter as páginas longe desta máquina e da rede dela](/settings?s=browser&find=Keep%20pages%20off%20this%20machine%20and%20its%20network) vem ligado. As páginas não conseguem acessar este computador nem endereços privados da rede dele (roteadores, impressoras, este app), seja por uma conexão direta ou por um nome de site que depois leve a um endereço assim: toda conexão passa por um ponto de verificação do app. Uma sessão ainda pode abrir o próprio servidor de desenvolvimento depois que você permitir (veja [Permitir que uma sessão abra um site neste computador ou na sua rede](/guide/web#let-a-session-open-a-site-on-this-computer-or-your-network)). Desligado, as páginas podem acessar a sua rede, mas o próprio Hydor continua fora do alcance.

### Capturas de tela para modelos que veem imagens

[Capturas de tela para modelos que veem imagens](/settings?s=browser&find=Screenshots%20for%20models%20that%20see%20images) vem ligado: agentes cujo modelo vê imagens podem olhar a página com caixas numeradas desenhadas sobre ela. Modelos que só leem texto sempre recebem a página como texto; com isto desligado, todos os modelos recebem.

### Perguntar antes de enviar em sites com login

[Perguntar antes de enviar em sites com login](/settings?s=browser&find=Ask%20before%20sending%20on%20signed-in%20sites) vem ligado. Antes de um agente enviar, publicar, excluir ou transferir qualquer coisa em um site em que está conectado, você é consultado (veja [Botões que enviam, publicam ou excluem](/guide/web#buttons-that-send-post-or-delete)). Desligado, os agentes pressionam esses botões sem perguntar, em sites em que um perfil está conectado e em uma página que você entregou a eles. Pagamentos continuam sendo interrompidos de qualquer forma.

### Sites: somente estes, nunca estes

Em [Sites](/settings?s=browser&find=Sites), duas listas valem para o navegador de todas as sessões, um site por linha, como example.com (os subdomínios também contam):

- **Somente estes sites**: quando tem algum, o navegador abre páginas somente nesses sites. Vazia significa qualquer site.
- **Nunca estes sites**: nada desses sites é carregado.

**Salvar sites** aparece ao lado do título do grupo assim que você muda algo: pressione-o. Você pode colar endereços inteiros: o app guarda só o site (“https://www.example.com/page” vira example.com). Cada sessão pode adicionar os seus no menu do navegador dela (**Sites desta sessão**).

### Manter logins com perfis

Um perfil é uma pasta de navegador própria que guarda logins entre sessões, para que os agentes trabalhem em sites em que você está conectado sem que sua senha chegue até eles. O seu próprio perfil do Chrome nunca é usado. Em [Perfis](/settings?s=browser&find=Profiles):

1. Pressione **Novo perfil**, dê um nome a ele (como Trabalho ou Compras) e pressione **Adicionar**.
2. Uma janela se abre, “Entrar em sites · Trabalho”. Digite um site em que entrar, como github.com/login, e pressione **Abrir**.
3. Clique e digite na página como em qualquer navegador (no celular, **Teclado** abre o seu teclado) e faça o login. Abra outros sites da mesma forma.
4. Feche a janela quando terminar. Os logins ficam no perfil.

Para usá-lo, abra o navegador de uma sessão e depois **Opções do navegador** (⋯) → escolha o perfil em **Perfil**. Ao escolher, o navegador se fecha; ele abre de novo, já com o login feito, na próxima vez que o agente ou você o abrir, e o painel mostra o nome do perfil. Sessões que usam o mesmo perfil compartilham os logins dele.

Cada perfil da lista tem **Entrar em sites** (para fazer login em mais sites) e um menu **⋯** com **Renomear** e **Excluir**, que também exclui os logins dele e tudo o que o navegador guardou para ele, e fecha os navegadores que o usam. Sem nenhum perfil ainda, a lista diz que o navegador de cada sessão começa do zero, sem login em lugar nenhum.

### Sua própria navegação

No app desktop, [Configurações → Navegador](/settings?s=browser) também tem um grupo **Sua própria navegação** (“A página do Navegador: páginas que você usa por conta própria, às quais os agentes nunca têm acesso”), com uma linha [Navegador padrão](/settings?s=browser&find=Default%20browser) (“O Hydor é seu navegador padrão” ou “Outro navegador é o seu padrão”, com **Tornar padrão**: veja [Torne o Hydor seu navegador padrão](/guide/web#make-hydor-your-default-browser)) e três linhas que abrem os painéis da página do Navegador: [Favoritos](/settings?s=browser&find=Bookmarks) (“Os seus, junto com os dos outros navegadores deste computador”), [Extensões](/settings?s=browser&find=Extensions) (“Extensões do Chrome, no app desktop”) e [Configurações do navegador](/settings?s=browser&find=Browser%20settings) (“Página inicial, mecanismo de busca, tradução, páginas escuras, bloqueador de anúncios, histórico e limpeza do que ele guardou”). Em outros lugares, o grupo não aparece. Veja [Favoritos](/guide/web#bookmarks), [Extensões do Chrome](/guide/web#chrome-extensions) e [Configurações do navegador](/guide/web#browser-settings).

## Permitir que os agentes usem o seu computador

No app para desktop, no Mac, no Windows e no Linux, os agentes também podem usar o próprio computador, como uma pessoa diante dele: eles veem a tela e usam o mouse e o teclado, em qualquer app (Notas ou Calendário no Mac, Bloco de Notas ou Excel no Windows, Arquivos no Linux, um app que o navegador não alcança). Para sites, eles ficam no navegador, que é mais rápido e seguro. O uso do computador vem desligado. Cada agente também tem o seu próprio interruptor **Usar o computador**, em [O que ele pode usar](/guide/agents#what-it-may-use): um agente com ele desligado não pode usar o computador, mesmo com o Uso do computador ligado.

Todo programa que o app executa pode usá-lo: Claude Code, Codex, Custom, Antigravity CLI, Grok Build e outros agentes que falam ACP, na medida em que o programa deles aceite as ferramentas do app e mostre as imagens delas ao modelo. Um modelo do Custom que não enxerga imagens recebe cada captura de tela em palavras, vinda do modelo auxiliar, com a posição de cada botão, campo e link nela, para saber onde clicar (isso exige um modelo auxiliar que enxergue imagens: veja [Imagens para modelos que não enxergam](/guide/custom#images-for-models-that-dont-see)).

### Ligar o uso do computador

Abra [Configurações → Recursos → Uso do computador](/settings?s=computer) (“Os agentes veem a sua tela e usam o mouse e o teclado, no app para desktop”) e ligue o interruptor [**Uso do computador**](/settings?s=computer&find=Computer%20use) ao lado do título da seção. Depois, conforme o seu sistema:

- **No Mac**, dê ao Hydor as duas permissões do macOS. Ao lado de [**Acessibilidade**](/settings?s=computer&find=Accessibility), a permissão do macOS para usar o mouse e o teclado, pressione **Permitir…**. O macOS pergunta se o Hydor pode controlar este computador, e as Configurações do Sistema abrem em **Privacidade e Segurança → Acessibilidade**: ligue o **Hydor** ali. Ao lado de [**Gravação de Tela**](/settings?s=computer&find=Screen%20Recording), a permissão do macOS para ver a tela, pressione **Permitir…** e ligue o **Hydor** em **Gravação de Tela** (**Gravação de Tela e Áudio do Sistema** no macOS 15). Se o macOS pedir para fechar e reabrir o Hydor, faça isso: os agentes em execução continuam. Uma permissão concedida pelo macOS mostra **Permitido** e se mantém quando o app é atualizado. Se as Configurações do Sistema mostram o **Hydor** ligado mas as Configurações ainda dizem **Permitir…**, esse interruptor é de uma versão anterior (antes da 0.28.1, cada atualização exigia as permissões de novo): pressione **Permitir…**, que o limpa, e ligue o **Hydor** mais uma vez.
- **No Windows** não há nada a permitir. Programas executados como administrador ficam fora do alcance do agente, e a tela também, enquanto está bloqueada.
- **No Linux** funciona em um desktop X11 (Xorg) com Python 3, que quase todo sistema tem. Um desktop com Wayland, como o GNOME e o KDE são hoje na maioria dos sistemas, não deixa nenhum app ver a tela nem usar o mouse e o teclado dos outros: a seção avisa isso e explica como entrar em uma sessão X11 (no Ubuntu, a engrenagem na tela de login → **Ubuntu on Xorg**).

Quando algo impede o uso do computador neste computador, a seção diz o que é, em uma caixa amarela no topo (com o interruptor desligado, uma nota avisa que os agentes não podem usar este computador). A seção aparece nas Configurações em qualquer lugar, mas só o app para desktop pode fazer isso: nos outros, ela avisa.

### O que os agentes fazem no seu computador

Na primeira vez que um agente de uma sessão quer o computador, um cartão na conversa pergunta: “Deixar o agente usar o seu Mac?” (“o seu PC” no Windows, “o seu computador” no Linux), com **Permitir nesta sessão** e **Agora não**. A sessão espera pela sua resposta, e você recebe uma notificação. Depois de permitido, o agente pode:

- olhar a tela (a tela principal, reduzida; as outras telas não aparecem);
- clicar, dar duplo clique, clicar com o botão direito, arrastar, rolar e mover o ponteiro;
- digitar texto, em qualquer idioma, e pressionar teclas e atalhos como ⌘C no Mac ou Ctrl+C no Windows e no Linux;
- abrir um app pelo nome, como o menu Iniciar ou o menu de aplicativos o mostra.

Enquanto um agente trabalha, um brilho contorna as bordas da sua tela, em todas as telas, e uma nota na parte de baixo diz “Um agente está usando o seu Mac” (o seu PC, o seu computador) e “Pressione Esc para parar”. Os cliques passam através dele, e ele nunca captura o teclado. Ele é só para você: as capturas de tela do agente nunca o mostram (ele fica oculto no instante da captura e volta). No Linux, ele precisa de um desktop que componha as suas janelas, como GNOME, KDE, Xfce, Cinnamon e MATE; sem isso não há brilho, e o ícone da bandeja continua avisando que um agente está trabalhando.

### Ver onde o agente aponta na sua tela

O agente move o seu próprio ponteiro do mouse, que é pequeno e fácil de perder. Por isso, enquanto ele trabalha, um anel grande com um halo suave, nas cores do brilho, circula o ponteiro, com uma etiqueta **Agente** ao lado:

- o ponteiro desliza até cada lugar em um quarto de segundo em vez de pular para lá, e o anel vai junto, para que seu olhar possa acompanhar;
- onde ele clica, uma onda se espalha (tracejada para o clique com o botão direito, duas para o duplo clique), e enquanto ele mantém o botão pressionado (um arrasto), o anel se aperta e acompanha o arrasto;
- as palavras que ele digita e as teclas que pressiona (Ctrl+S, Enter) aparecem ao lado da etiqueta por um momento, e uma rolagem mostra o sentido dela com setas.

O anel faz parte do brilho: os cliques passam através dele, ele nunca captura o teclado, as capturas de tela do agente nunca o mostram e, no Linux, ele precisa de um desktop que componha as suas janelas.

Cada passo aparece na conversa como uma linha com uma pequena imagem da tela depois dele: clique na imagem para vê-la grande, e na linha para ver a resposta completa do agente. Aberta, a imagem marca onde o passo agiu: um anel onde clicou (dois para um duplo clique, tracejado para o clique com o botão direito), uma linha ao longo de um arrasto, uma seta onde rolou, numerada quando o passo fez várias coisas. O app guarda as imagens dos últimos 200 passos de cada sessão; as das sessões sem uso há um mês são apagadas.

Os agentes são instruídos a olhar antes de agir, a usar o navegador para sites e a nunca digitar senhas, números de cartão ou códigos, nem pagar, comprar ou enviar dinheiro: nesses casos, eles param e pedem que você mesmo faça. Uma sessão usa o computador por vez.

### Impedir um agente de usar o seu computador

Enquanto um agente usa o computador, o brilho e a nota dele aparecem, o ícone do app avisa (no Mac, “Agente usando o seu Mac” ao lado dele na barra de menus) e a sessão dele mostra “O agente está usando o seu Mac” (o seu PC, o seu computador) acima da caixa de mensagem. Para impedi-lo na hora:

- pressione **Esc**, em qualquer app (no Mac, **⌘⇧Esc** também funciona). O Esc só interrompe o agente enquanto há um trabalhando, e o agente pressionar Escape por conta própria, para fechar uma caixa de diálogo, por exemplo, não o interrompe;
- escolha **Parar** no menu do ícone do app: na barra de menus no Mac, na área de notificação no Windows, na bandeja do sistema no Linux;
- ou pressione **Parar** acima da caixa de mensagem da sessão, ou em Configurações → Uso do computador.

Parar encerra o que o agente está fazendo e retira a permissão de todas as sessões: um agente que queira o computador de novo pergunta outra vez no cartão (“Você impediu o agente de usar o seu Mac. Deixar que continue?”). Desligar o **Uso do computador** tem o mesmo efeito.

## Pergunte a um agente

- "Ative o SearXNG em https://searx.example.org, coloque-o em primeiro lugar entre os provedores de pesquisa e teste."
- "Desative o DuckDuckGo na pesquisa na web."
- "Faça os agentes receberem 50 resultados de pesquisa por padrão."
- "Nunca deixe o navegador abrir facebook.com ou tiktok.com."
- "Mostre o navegador em uma janela neste computador e desative as capturas de tela dele."
- "Crie um perfil de navegador chamado Compras." (Entrar em sites nele é com você, em Configurações → Navegador.)
- "Como trago as senhas que salvei no Chrome?" (exporte-as do **Gerenciador de senhas** do Chrome como arquivo e depois use **Importar…** no painel **Senhas**; em seguida ele oferece mover o arquivo para a Lixeira)
- "Os agentes podem usar a senha salva da minha conta da biblioteca?" (só se você ativar **Os agentes podem usá-la** para aquele login no painel **Senhas**; aí eles a digitam naquele site pelo nome, sem nunca vê-la)
- "Como verifico se minhas senhas salvas apareceram em um vazamento de dados?" (**Verificar vazamentos** no painel **Senhas**; os agentes nunca veem suas senhas, então cabe a você pressionar o botão)
- "Pare de me perguntar antes de os agentes pressionarem Enviar ou Excluir em sites nos quais eles estão conectados." (é Configurações → Navegador → Perguntar antes de enviar em sites com login; para ativar de novo, faça o mesmo caminho)
- "O navegador dos meus agentes é o próprio do app para computador ou um Chromium?"
- "Como dou a um agente a página que estou vendo na página Navegador?" (**Perguntar sobre esta página** dá a ele uma cópia; **Fazer** em Perguntar dá a ele uma aba própria na página)
- "Peça a um agente que preencha o formulário desta página para mim." (**Perguntar** na barra e depois **Fazer**; ele recebe uma aba própria, conectado como você naquele site, e pergunta antes de enviar)
- "Como pesquiso no YouTube ou na Wikipédia direto da barra de endereço?" (um atalho de pesquisa: digite `yt` ou `wiki`, um espaço e suas palavras; **Configurações do navegador** → **Atalhos de pesquisa** adiciona os seus)
- "Deixe as páginas da web maiores por padrão e desative o corretor ortográfico." (**Configurações do navegador** → **Páginas** → **Zoom da página** e **Verificar ortografia**)
- "Deixe mais larga a coluna ao lado da página." (arraste a borda esquerda dela; um clique duplo restaura a largura)
- "A quais teclas o meu navegador responde?" (**Menu** → **Atalhos de teclado**)
- "Adicione example.org/reports à minha barra de favoritos, em uma pasta chamada Trabalho."
- "Como mudo o mecanismo de busca ou a página inicial do meu navegador?" (é **Menu** → **Configurações** na página Navegador: é você quem muda, os agentes não podem)
- “Como permito anúncios em um único site no meu navegador?” (a chave **Bloquear anúncios neste site** do escudo, desativada)
- "Como limpo meu histórico de navegação e os cookies?" (**Configurações do navegador** → **Limpar dados de navegação**; o período vale para o histórico, a lista de downloads mantida junto com ele e as conversas de IA, não para cookies e arquivos em cache)
- "Por que a barra de endereço sugere uma página que visitei e que não tem nenhuma das palavras que digitei?" (com a busca por significado ativada, ela também oferece páginas sobre o que você digitou)
- "Como coloco minhas abas em grupos, e o que o botão Agrupar minhas abas com IA envia?" (clique com o botão direito em uma aba → **Adicionar ao grupo**; o botão de IA envia os títulos e endereços das abas, sem o que vem depois de um ? ou #, ao modelo auxiliar, somente quando você o pressiona)
- "Como reabro uma aba que fechei?" (**Ctrl+Shift+T**, ou **Fechadas recentemente** no histórico)
- "Como destaco palavras em uma página e as encontro de novo?" (selecione-as, clique com o botão direito, **Destacar**; **Menu** → **Destaques** as mostra)
- "Me avise quando abrirem horários de atendimento nesta página." (é você quem configura: clique com o botão direito na página ou nas palavras dela → **Monitorar esta parte…**, escreva a condição, **Começar a acompanhar**; os agentes nunca veem os seus monitoramentos)
- "Como faço para ser avisado quando este preço baixar?" (clique com o botão direito no preço → **Monitorar esta parte…** e escreva "price under €300"; na página de uma loja, o selo de preço na barra de endereço faz isso com um só toque)
- "Onde estão os meus monitoramentos, e por que um está aguardando?" (**Menu** → **Monitoramentos**; um que exige que você entre na sua conta só é verificado enquanto o app para desktop está aberto)
- “Nunca mostre pinterest.com nos meus resultados de busca e coloque wikipedia.org primeiro.” (clique com o botão direito em um resultado → **Nunca mostrar este site** ou **Mostrar este site primeiro**, ou adicione-os em **Configurações do navegador** → **Resultados de busca**; as listas são suas para alterar, os agentes não podem)
- “Por que a barra de endereço mostrou 2 notas · Projeto X?” (a página é próxima de duas notas desse projeto; aperte o chip para ver quais, com **Abrir** e **Não é útil**; é o [Você já viu isto antes](/guide/web#youve-seen-this-before))
- “Ative o chip que me avisa quando uma página corresponde às minhas notas.” (**Configurações do navegador** → **Páginas** → **Mostrar “Você já viu isto antes”**; vem desativado e é com você ativar, os agentes não podem)
- “Pare de mostrar correspondências das minhas notas em mail.example.com.” (a opção **Mostrar correspondências das minhas coisas neste site** do cadeado, ou **Não neste site** na coluna; as **Configurações do navegador** listam esses sites)
- “Por que a barra de endereço diz 3 ocultos?” (uma página de resultados oculta 3 resultados de sites que você escolheu nunca mostrar; pressione o indicador para vê-los esmaecidos)
- “Posso ocultar as respostas de IA do Google?” (**Configurações do navegador** → **Resultados de busca** → **Ocultar visões gerais de IA**; as buscas pela barra de endereço passam então a usar o filtro Web do Google)
- “Os agentes veem os sites que eu oculto?” (não: com **Deixar sites bloqueados fora das buscas na web dos agentes** ativado, os resultados desses sites são descartados e um agente só é informado de quantos; ele não pode ler a lista)
- “Importe minha lista do uBlacklist.” (**Configurações do navegador** → **Resultados de busca** → **Importar**, um site em cada linha ou um padrão de correspondência como `*://*.example.com/*`)
- “O meu navegador bloqueia anúncios do YouTube?” (sim, com **Bloquear anúncios e rastreadores** ativado: as correções de página do uBlock Origin removem os anúncios em vídeo do YouTube e são atualizadas cerca de a cada 8 horas)
- “De onde vêm as listas do bloqueador de anúncios, e com que frequência são atualizadas?” (dos seus autores, e cada uma é baixada de novo quando expira: as correções rápidas do uBlock Origin cerca de a cada 8 horas, as outras a cada poucos dias; **Atualizar agora** em **Configurações do navegador** → **Anúncios** as baixa na hora)
- “Por que um site diz que eu uso um bloqueador de anúncios, e o que posso fazer?” (alguns sites o percebem; permita os anúncios dele com a chave **Bloquear anúncios neste site** do escudo, desativada, e a página é recarregada)
- “Tornar o Hydor meu navegador padrão.” (o sistema decide: no Mac, uma caixa de diálogo pergunta a você; no Windows, abre a página de Apps padrão; no Linux, é definido com xdg-settings; a confirmação é sua, em Configurações → Navegador → Sua própria navegação → Navegador padrão)
- “O Hydor é o meu navegador padrão?” (a mesma linha informa isso)
- “Por que um link do meu e-mail abriu no Hydor?” (o Hydor é o navegador padrão: os links abrem em uma nova aba da página Navegador, e nunca em uma aba privada)
- “Como faço para parar de ser perguntado se quero tornar o Hydor meu navegador padrão?” (**Não perguntar novamente** na barra; ele pergunta no máximo três vezes de qualquer maneira)
- “Como vejo quantos anúncios o meu navegador bloqueou?” (o número no escudo vale para esta página; clique nele para ver o que foi bloqueado no site no total, ou em **Estatísticas** para abrir o painel **Bloqueador de anúncios** com os últimos 30 dias)
- "O que eu perguntei ao ChatGPT sobre meu fermento natural no mês passado?" (ele pesquisa as conversas de IA que você guarda; **Manter minhas conversas** para esse site precisa ter estado ativado, ou as conversas precisam ter sido trazidas)
- "Guarde minhas conversas do Claude neste computador." (cabe a você ativar: o cadeado em claude.ai, ou **Configurações do navegador** → **Sites de IA**)
- "Como coloco minhas notas em uma mensagem no Gemini?" (ative **Adicionar o que o Hydor sabe** para ele, pressione o botão ao lado do endereço, marque linhas e pressione **Inserir na caixa**; você mesmo envia)
- "O que uma aba privada guarda e o que ela esquece?" (logins, cookies e dados de sites são mantidos separados e esquecidos quando a última aba privada é fechada; as páginas dela não ficam no histórico; downloads, favoritos e o que você salva continuam sendo mantidos)
- "Traduza esta página para o português e sempre traduza páginas em japonês." (o botão de traduzir na barra de endereço; **Sempre traduzir** fica em **Configurações do navegador** → **Tradução**; as palavras da página vão para o modelo auxiliar)
- "Como leio um artigo sem a poluição visual, em uma fonte maior?" (o botão de livro na barra de endereço e depois **Aa**)
- “Deixe este artigo mais fácil de ler, com palavras mais simples.” (clique com o botão direito na página → **Palavras mais simples**, ou **Aa** no modo de leitura; **Fácil de ler**, **Régua de leitura** e **Explicar palavras difíceis** também estão lá; **Mostrar original** recoloca as palavras)
- “Salve este artigo com o PDF no meu projeto Tese e mostre o que o cita.” (o selo **Artigo** na barra de endereço: **Salvar em um projeto**, **Citado por**)
- “Verifique as afirmações deste artigo.” (clique com o botão direito na página → **Verificar afirmações**; cabe a você pressionar, pois isso envia o texto do artigo ao modelo auxiliar e as palavras de cada afirmação ao seu provedor de busca)
- “Por que uma afirmação diz Evidências insuficientes?” (uma afirmação só é Confirmada com citações palavra por palavra de dois sites diferentes; um só site, cópias do artigo ou nenhuma citação a deixam em Evidências insuficientes)
- “Pare de oferecer o modo Artigo neste site.” (clique com o botão direito no selo **Artigo** → **Nunca neste site**; **Configurações do navegador** → **Páginas** tira um site dessa lista)
- “Suspenda as abas que não olho há uma hora, mas nunca a do meu e-mail.” (**Configurações do navegador** → **Páginas** → **Suspender abas sem uso** e **Suspender depois de**; o cadeado do site de e-mail → **Nunca suspender este site**)
- “Como mostro duas abas lado a lado?” (clique com o botão direito em uma aba → **Abrir em tela dividida**, ou arraste-a até a borda da página)
- “Como faço uma única pergunta sobre todas as abas que tenho abertas sobre bicicletas elétricas?” (Ctrl+clique nas linhas delas, ou use o menu do grupo: **Perguntar sobre estas abas** ou **Perguntar sobre este grupo**; as cópias só vão para um agente quando você pergunta)
- “Como copio as palavras de uma imagem em uma página da web?” (clique nela com o botão direito → **Copiar texto na imagem**; ela é lida neste computador)
- “Você consegue remover o fundo de uma imagem que vejo em um site?” (clique nela com o botão direito → **Remover fundo**, algo que você faz no seu navegador; um agente pode fazer isso com um arquivo na sessão dele)
- "Como vejo se este produto está mais barato em outro lugar, e o que os donos dizem sobre ele?" (clique com o botão direito na página do produto → **Verificar este produto**, que cabe a você pressionar no seu navegador; os agentes não podem executá-la, e ela envia o nome e os números do produto ao seu provedor de busca e trechos ao modelo auxiliar)
- "Make cards and a quiz from this article so I remember it." (clique com o botão direito na página → **Fazer perguntas sobre esta página**, para você pressionar no seu navegador; os agentes não podem executá-lo, e ele envia o texto do artigo para o modelo auxiliar)
- "Make flashcards from my highlights on this page." (**Criar cartões** na coluna **Destaques**; as palavras e notas dos destaques vão para o modelo auxiliar)
- "Where do I review my cards, and how often will they come back?" ([Estudo](/study): **Revisar**; o FSRS traz cada cartão de volta quando você está prestes a esquecê-lo)
- "Remind me when I have cards to review." (**Configurações → Notificações → Estudo → Cartões para revisar**, depois a hora; no máximo uma nota por dia, e só com 5 cartões ou mais esperando)
- "Mostre as páginas da web em modo escuro, exceto um site." (**Menu** → **Páginas escuras** e depois o cadeado desse site → **Páginas escuras neste site**)
- "Você pode preencher esta candidatura de emprego a partir do meu currículo?" (clique com o botão direito no formulário → **Preencher este formulário**; ele responde com base no seu perfil, nas suas notas e nos seus documentos, nunca envia e deixa consentimento, números de identidade, salário e coisas assim para você)
- "O que o Preencher este formulário envia, e para qual modelo?" (**O que vai**, na coluna dele, mostra exatamente)
- "Pare de oferecer o Preencher este formulário neste site." (**Não neste site**, na coluna dele, ou o cadeado → **Oferecer Preencher este formulário neste site**)
- "Como baixo de uma só vez todos os PDFs com link nesta página?" (clique com o botão direito na página → **Baixar tudo…**, deixe somente **PDF** ativado e depois **Baixar**)
- "Como pego somente as fotos grandes de uma página de galeria?" (**Baixar tudo**, depois **Mínimo** em **Largura da imagem** e **Altura da imagem**; **Incluir tamanhos desconhecidos** mantém as que não foram medidas)
- "Como salvo uma página da web inteira como imagem ou PDF?" (**Menu** → **Captura de tela ou PDF** → **Captura de tela da página inteira** ou **Salvar como PDF…**; ambos vão para Downloads)
- "Como organizo meus favoritos em pastas com IA, e o que isso envia?" (**Organizar com IA** no painel Favoritos; os títulos e endereços dos seus favoritos, sem o que vem depois de um ? ou #, e os nomes das suas pastas vão para o modelo auxiliar, somente quando você pressiona **Organizar**; **Desfazer** coloca tudo de volta)
- "Como encontro um favorito?" (**Pesquisar nos seus favoritos**, no topo do painel Favoritos)
- “Como mostro a um agente exatamente qual parte de uma página mudar?” (**Marcar** na página: escolha partes, desenhe, escreva uma nota ao lado de cada uma e depois **Enviar**; o agente recebe uma imagem com suas marcações e, de cada parte escolhida, o seletor, as palavras e o HTML)
- “De onde o agente tirou o arquivo e a linha da parte que marquei?” (dos source maps do servidor de desenvolvimento do app web, só para arquivos da pasta do app; **Marcar uma página** diz quando é possível)
- “Oculte para mim os vídeos recomendados neste site de vídeos.” (isso é você quem faz no seu próprio navegador: cadeado → **Alterar este site…**, escreva, **Fazer a alteração** e depois **Manter**; os agentes não podem mudar as suas abas)
- “Como me livro de uma caixa em uma página sem um modelo?” (cadeado → **Alterar este site…** → **Escolher o que ocultar**, clique nela, **Manter**)
- “Um site que eu mudei voltou a ter a aparência de antes.” (ele pode ter mudado as páginas: o cadeado dele marca o ajuste como **Parou de corresponder**; **Escrever de novo** e depois **Manter**)
- "Como guardo uma página para ler depois, e onde encontro a lista?" (**Menu** → **Ler depois** → **Adicionar esta página**, ou clique com o botão direito → **Ler esta página depois**; a lista fica nesse painel e embaixo das abas)
- "Salve esta página no meu projeto Tese." (**Salvar**, com **Tese** escolhido no **▾** ao lado; a cópia fica nos **Arquivos** do projeto)
- "Traga meus favoritos do Chrome e do Firefox para a página Navegador." (ou: "Por que não consigo importar meus favoritos do Safari?")
- "Ache a página em que li sobre a pedreira de granito em Lindos." (com [Lembrar o que as páginas dizem](/guide/web#remember-what-pages-say) ligado, eles pesquisam as palavras das páginas que você leu com `reading_search`)
- "Ligue o lembrar o que as páginas dizem, mas nunca para example.com." (eles dizem onde: **Configurações** → **Páginas**; ligar a configuração cabe a você)
- "Traga meu histórico do Chrome para a página Navegador." (ou: "Por que não consigo importar meu histórico do Safari?")
- "Quais extensões do Chrome estão no meu navegador, e quais delas também funcionam nos navegadores dos agentes?"
- "Adicione ao meu navegador a extensão em https://chromewebstore.google.com/detail/…" (o app pergunta a você antes, todas as vezes)
- "Deixe só o meu gerenciador de senhas na barra de ferramentas e as outras extensões no menu Extensões." (o alfinete ao lado de cada extensão no menu do botão **Extensões**)
- "Preencha para mim o formulário de cartão da biblioteca em riverside.example.org; vou acompanhar." (o ponteiro dele aparece na visualização ao vivo, mostrando onde ele clica e digita)
- "Abra o Notas no meu Mac e comece uma nota com a lista de compras de hoje."
- "Abra o Bloco de Notas e anote a lista de compras de hoje." (no Windows; o brilho ao redor da tela aparece enquanto ele trabalha, o anel dele mostra onde ele aponta, e Esc o interrompe)
