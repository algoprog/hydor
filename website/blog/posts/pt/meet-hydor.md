---
title: Conheça o Hydor: um lugar para reunir seus agentes de IA
description: O que é o Hydor, como é usá-lo no dia a dia e por onde começar. Use Claude Code, Codex ou qualquer modelo no seu computador, com os planos que você já paga, uma só memória para todos e acesso a todas as sessões pelo celular.
date: 2026-10-30
tags: Produto, Introdução
cover: /img/blog/meet-hydor/cover.webp
coverAlt: Um arco luminoso de água transparente, no formato do Ω do logotipo do Hydor, se ergue sobre um piso escuro e espelhado. Filetes de luz coral, lavanda, azul, verde e âmbar deságuam no arco.
og: /img/blog/meet-hydor/og.jpg
order: 5
---

Se você usa agentes de IA todos os dias, sabe como o trabalho fica espalhado. O Claude Code fica em um terminal, o Codex em outro e o chat em uma aba do navegador. Cada um tem a própria memória, quando tem alguma, e você acaba explicando tudo de novo. Cada um funciona com uma assinatura própria. E, quando você sai da frente do computador, o trabalho para ou continua fora da sua vista.

O Hydor reúne todos eles em um só lugar. É gratuito, tem código aberto e roda no seu computador, seja um Mac, um PC com Windows, uma máquina Linux ou um servidor alugado. Você roda os agentes e modelos que já usa, com os planos e as chaves que já tem. Todos passam a usar a mesma memória, a pedir sua aprovação da mesma forma e a ficar disponíveis no mesmo app no celular.

O nome vem de *ὕδωρ*, “água” em grego antigo. A água toma a forma do recipiente que a contém. É ela que o Ω do logotipo representa.

## Um lugar para vários agentes

Um agente é um programa que trabalha em uma tarefa para você. Ele lê e grava arquivos, executa comandos, pesquisa na web e conta o que fez. O Hydor roda vários tipos de agentes lado a lado:

- **Claude Code e Codex**, os programas oficiais, com os planos que você já paga. Entre com sua conta do Claude (Pro, Max ou Team) ou do ChatGPT (Plus, Pro, Business ou Enterprise), e o Hydor roda o agente usando o plano da conta.
- **Outros agentes**, como o Gemini CLI, e qualquer agente compatível com o Agent Client Protocol, um protocolo comum para apps se comunicarem com agentes de programação. É o caso de OpenCode, Qwen Code, Goose, Kimi CLI e Auggie.
- **Custom**, o agente do próprio Hydor, que oferece as mesmas ferramentas a qualquer modelo, seja pelo OpenRouter, pelo Ollama ou pelo vLLM na sua placa de vídeo.

Cada conversa com um agente é uma sessão. Você escolhe o agente e o modelo ao iniciar a sessão e pode passar a conversa para outro agente depois. Mesmo quando o agente muda, você continua trabalhando do mesmo jeito.

<!-- figure: home -->

## Um pedido do início ao fim

Veja como funciona um pedido a partir de um exemplo da tela inicial do Hydor. Alguns testes da finalização de compra começaram a falhar e você quer que o agente os corrija.

Você escreve o pedido como escreveria para um colega. Antes de o agente começar, o Hydor acrescenta as notas da memória que têm relação com o pedido. Enquanto o agente trabalha, cada etapa aparece em linguagem simples. Você vê o que ele leu, o que executou, qual arquivo editou e quantas linhas mudaram. Quando ele quer executar um comando, um cartão pede sua autorização com **Permitir**, **Sempre permitir este comando** e **Recusar**. Cada alteração vem com seu diff, e você pode acrescentar uma nota enquanto o agente trabalha. Se alguma etapa sair do rumo, volte a qualquer mensagem e tente de novo a partir dali, restaurando também os arquivos.

A resposta chega no formato mais adequado, seja uma frase, uma tabela, um gráfico ou um documento. Tudo fica no projeto, a pasta à qual o trabalho pertence, junto com as sessões, os arquivos e a memória. Se você estiver longe do computador, recebe uma notificação no celular.

<!-- figure: request -->

![Uma sessão em que o agente corrige testes da finalização de compra que estão falhando. A imagem mostra as etapas em linguagem simples, um arquivo editado com a contagem das alterações e um cartão que pede autorização para executar a bateria de testes com Permitir, Sempre permitir este comando e Recusar.](/img/app-session.webp "Uma sessão real no Hydor, com as etapas, um arquivo editado e o cartão que pede autorização antes de executar um comando.")

## Uma memória para todos os agentes

A maioria dos agentes guarda o que sabe sobre você à sua maneira, quando guarda alguma coisa. O Hydor tem uma só memória para todos eles. Ela guarda seu perfil e notas sobre seus projetos. A cada sessão, o Hydor recupera as notas relevantes para o pedido, tanto pelas palavras quanto pelo significado. Diga a um agente que você é vegetariano ou que sua loja recebe pagamentos pelo Stripe, e todos os agentes passam a saber disso.

Você pode ver, editar ou desfazer qualquer nota. A busca por significado roda no seu próprio computador, onde também ficam as notas. Com as diretrizes funciona da mesma forma. Você escreve uma vez, e todos os agentes seguem.

[Como o Hydor usa a memória](/blog/how-hydor-remembers) explica como as notas são escritas e encontradas e o que chega ao agente. O [guia de memória](/docs/memory) explica as configurações.

## Ajuda para além do código

Para quem programa, o Hydor tem terminal ao lado da conversa com o agente, acesso aos arquivos, Git e um diff de cada alteração. Você também pode usar o app sem programar. Comece uma sessão como Pesquisador, Redator, Tutor, Planejador ou Analista e escreva o que precisa em linguagem natural. O agente pesquisa e lê páginas na web, cita as fontes que usou e entrega uma planilha ou um documento quando esse for o formato adequado para a resposta.

Alguns recursos do app:

- **Respostas em cartões.** Quando um cartão é mais claro do que um parágrafo, a resposta traz um deles. São 232 tipos, entre gráficos, mapas, tabelas, quizzes e pequenas ferramentas. Fixe os que quiser guardar em um **painel**, e um agente pode manter cada um deles atualizado de acordo com um agendamento. Veja como funcionam em [UIs dinâmicas](/blog/dynamic-uis).
- **Apps.** Para tarefas que você faz com frequência, como planejar uma viagem, comparar produtos ou fazer um quiz, um app faz algumas perguntas e mostra a resposta em uma tela própria, com mapas, gráficos e imagens. O Hydor vem com 45 apps prontos. Você também pode descrever uma tarefa e pedir que um agente crie um app para ela. Primeiro vem um esboço, que você pode ajustar antes da implementação.
- **Documentos para guardar.** Edite páginas, slides, documentos, planilhas e LaTeX no próprio app e exporte para PDF, Word, PowerPoint ou Excel. Imagens, vídeos, músicas e locuções feitos com IA também ficam no projeto.
- **Pesquisa aprofundada.** Rodadas de busca e leitura que terminam em um relatório com as fontes.
- **Um navegador para acompanhar o trabalho.** Você pode observar os agentes trabalhando no navegador e assumir o controle para entrar em um site ou fazer um pagamento. Nos apps para computador, o Hydor tem navegador próprio, com abas e bloqueador de anúncios.

<!-- figure: tour -->

Cada aba acima traz uma captura de tela real do app no tema escuro. O [guia](/docs/) tem uma página para cada área.

## Tarefas que rodam sozinhas

O agente pode trabalhar mesmo com o app fechado.

Uma **tarefa agendada** é um pedido com um gatilho. Ela pode rodar em determinado horário, a cada poucos minutos ou horas, uma única vez ou quando algo mudar. O monitor pode acompanhar uma página da web, um feed, um valor, uma pasta, a saída de um comando ou a chegada de um e-mail. A verificação dispensa o modelo e, portanto, não gasta tokens. O agente só entra em ação quando algo muda. Um webhook também pode iniciar a tarefa. Se o computador estiver desligado na hora marcada, ela roda na primeira oportunidade. O [guia de tarefas](/docs/tasks) tem a lista completa.

Um **objetivo** serve para trabalhos que exigem várias rodadas. Primeiro, você e o agente combinam o que significa “concluído” em uma lista curta de verificações. Pode ser um comando que precisa terminar com sucesso, um número a alcançar, uma afirmação que um revisor precisa confirmar ou algo que só você pode verificar. Depois de cada rodada, o próprio app roda as verificações e decide se o trabalho avançou. Só as verificações podem encerrar o objetivo, ainda que o agente diga que terminou. Você define os limites de tempo, dinheiro e rodadas (30 por padrão). O [guia de objetivos](/docs/goals) mostra como configurar esses limites. Em um problema difícil, um objetivo pode orientar um enxame inteiro de agentes. [Objetivos e enxames](/blog/goals-and-swarms) explica como isso funciona e o que mostram os relatos deste ano sobre enxames de agentes.

Para quem faz pesquisa, **Experimentos** são execuções de treinamento e avaliação que aguardam uma GPU livre para rodar automaticamente. O código, as configurações, o log e as métricas ficam registrados. Você tem gráficos em tempo real, varreduras de configurações e uma tabela de resultados com testes de significância para o seu artigo, inclusive em LaTeX. Os agentes podem iniciar e acompanhar as execuções para você. Veja [Experimentos](/docs/experiments).

## No celular

O Hydor funciona em qualquer navegador, inclusive no celular. Adicione-o à tela inicial para abrir como um app, com notificações. Em **Configurações → App → Usar no celular**, você configura o acesso privado pelo Tailscale e encontra um código QR para escanear. O guia de [acesso remoto](/docs/remote-access) mostra outras opções, como usar um túnel próprio.

As sessões continuam rodando quando você fecha a aba. Você recebe uma notificação quando uma sessão termina, falha ou precisa de uma resposta sua. Quando basta responder sim ou não, os botões **Aprovar** e **Recusar** aparecem na própria notificação. Uma única caixa de entrada reúne tudo que depende de você, em todas as sessões, tarefas e máquinas. Você pode falar com um agente e ouvir as respostas, além de adicionar seus outros computadores e alternar entre eles. Também dá para enviar mensagens aos seus agentes pelo Telegram, Discord ou Slack.

<!-- figure: phone -->

## Sugestões enquanto você digita

Enquanto você digita, o restante da palavra aparece em cinza depois do cursor, e a próxima palavra aparece em um tom ainda mais discreto. Pressione <kbd>Tab</kbd> para aceitar a sugestão. Funciona na caixa de mensagens, nos documentos e nas notas, em qualquer idioma em que você escreva.

Um modelo pequeno, no seu computador, gera as sugestões e aprende como você escreve. Nada do que você digita sai da máquina. O recurso vem ativado, e basta um botão para desativá-lo. [Sugestões de palavras que nunca saem do seu computador](/blog/on-device-word-suggestions) explica como o modelo é feito.

## Seu computador, seus planos, seus dados

Para usar o Hydor, basta instalar o app. Ele roda onde você escolher, com a IA que você escolher, sem cadastro em um serviço.

- **Roda onde você está.** Suas sessões, seus arquivos, sua memória e suas chaves ficam no computador que roda o Hydor. O app não tem uma nuvem para armazenar esses dados.
- **Aproveita o que você já paga.** O Hydor é gratuito. Você escolhe a IA que quer usar, seja com um plano que já paga, com chaves de API, com modelos cobrados por uso ou com modelos gratuitos no seu computador.
- **Chaves protegidas.** Senhas e chaves ficam em um cofre criptografado. Os agentes as usam pelo nome, apenas nos sites que você autorizar.
- **Sem telemetria.** Sem análise de uso, relatórios de falha, conta com a gente ou ID de instalação. Suas conversas vão somente para o modelo que você escolheu. As poucas outras conexões que o Hydor faz, como verificações de atualização, listas de preços e modelos, downloads feitos uma única vez e pesquisas pedidas pelos agentes, estão listadas por host em [O que sai do seu computador](/docs/privacy), com instruções para desativar cada uma. Para trabalhos que precisam ficar na máquina, uma sessão confidencial roda em um modelo no seu computador e não envia nada para fora.
- **Código aberto.** O Hydor usa a licença GNU AGPL 3.0. Você pode ler cada linha e alterar o que quiser. Quem compartilha uma versão modificada ou a disponibiliza para outras pessoas também compartilha as alterações. O código está no [GitHub](https://github.com/algoprog/hydor).

<!-- figure: plans -->

O Hydor é um projeto independente, sem vínculo nem endosso da Anthropic ou da OpenAI. Ele executa as ferramentas oficiais de linha de comando dessas empresas com sua própria conta.

## Primeiros passos

Baixe o app para [Mac, Windows ou Linux](/#download). Ele já vem com o que precisa e se mantém atualizado. No Windows, instale também o [Git para Windows](https://git-scm.com/download/win), pois os agentes usam esse ambiente para executar comandos. Também há uma imagem Docker e um instalador para servidores Linux. Veja os detalhes no [guia de instalação](/docs/install). Depois, uma introdução rápida ajuda você a configurar os planos ou modelos que quer usar.

Se você vem do ChatGPT ou do Claude, pode manter seu plano e trazer o que o assistente já sabe sobre você. Solicite uma exportação dos dados e adicione o arquivo em **Configurações → Recursos → Memória → Trazer…**. O Hydor lê suas instruções personalizadas ou sua memória, além do que você escreveu nas conversas. Ele deixa de fora as respostas e os arquivos anexados e sugere notas. Você escolhe o que guardar. Veja [como funciona a importação](/docs/memory#bring-in-from-other-assistants) e [como o Hydor se compara](/compare/chatgpt-and-claude) aos apps dessas empresas, com fontes para entender os pontos fortes de cada um.

Depois, assista ao vídeo de dois minutos para ver esses recursos em ação.

<!-- figure: film -->

A página de [Recursos](/docs/features) lista tudo o que o app faz, e [como funciona](/docs/how-it-works) explica como ele foi construído. Para tirar dúvidas ou relatar bugs, use o [GitHub](https://github.com/algoprog/hydor/issues).
