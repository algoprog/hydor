---
title: Conheça o Hydor: um lugar para reunir seus agentes de IA
description: Use o Claude Code e o Codex com os planos que você já tem. Compartilhe as notas do projeto entre os agentes e acompanhe o trabalho deles pelo celular.
date: 2026-10-30
tags: Produto, Introdução
cover: /img/blog/meet-hydor/cover.webp
coverAlt: O Ω do Hydor esculpido em água cristalina sobre um espelho d’água escuro.
og: /img/blog/meet-hydor/og.jpg
order: 5
---

O Claude Code está aberto em um terminal, o Codex em outro. A conversa em que você explicou o projeto está em uma aba do navegador. Trocar de agente leva um segundo. Depois, você precisa explicar o projeto inteiro de novo.

O Hydor reúne os agentes em um só lugar. Use o Claude Code com seu plano do Claude, o Codex com seu plano do ChatGPT ou outro modelo com sua própria chave. Os agentes compartilham a mesma memória, pedem sua aprovação no mesmo lugar e ficam ao seu alcance no celular. O Hydor é gratuito, tem código aberto e roda em um Mac, um PC com Windows, uma máquina Linux ou um servidor alugado.

O nome vem de ὕδωρ, “água” em grego antigo. A água toma a forma do recipiente que a contém. É ela que você vê no Ω do logotipo.

## Um lugar para vários agentes

Um agente é um programa que trabalha em uma tarefa para você. Ele lê e grava arquivos, executa comandos, pesquisa na web e conta o que fez. O Hydor roda vários tipos de agentes lado a lado:

- **Claude Code e Codex**, os programas oficiais, com os planos que você já paga. Entre com sua conta do Claude (Pro, Max ou Team) ou do ChatGPT (Plus, Pro, Business ou Enterprise), e o Hydor roda o agente usando o plano da conta.
- **Outros agentes**, como o Gemini CLI, e qualquer agente compatível com o Agent Client Protocol, um protocolo comum para apps se comunicarem com agentes de programação. É o caso de OpenCode, Qwen Code, Goose, Kimi CLI e Auggie.
- **Custom**, o agente do próprio Hydor, que oferece as mesmas ferramentas a qualquer modelo, seja pelo OpenRouter, pelo Ollama ou pelo vLLM na sua placa de vídeo.

Cada conversa com um agente é uma sessão. Você escolhe o agente e o modelo ao iniciar a sessão e pode passar a conversa para outro agente depois. Mesmo quando o agente muda, você continua trabalhando do mesmo jeito.

<!-- figure: home -->

## Um pedido do início ao fim

“Os testes de finalização de compra estão falhando desde a alteração de ontem. Descubra o motivo e corrija o problema.”

Esse é o pedido da demonstração abaixo. Antes de o agente começar, o Hydor fornece as notas do projeto relevantes para o pedido, inclusive as instruções para executar os testes. Você pode acompanhar o agente no arquivo `total.ts` e ver exatamente quais linhas ele alterou. Aqui ele precisa da sua autorização para executar todos os testes. O cartão oferece as opções **Permitir**, **Sempre permitir este comando** e **Recusar**. Você pode acrescentar uma nota enquanto o agente trabalha ou voltar a qualquer mensagem e tentar de novo, restaurando também os arquivos.

A resposta explica o erro. O desconto deve ser aplicado antes do cálculo do imposto. Um gráfico mostra que os dois testes deixaram de falhar. O Hydor guarda a conversa, o diff e o que o agente aprendeu no seu projeto. Se você estiver longe do computador, recebe o resultado pelo celular.

<!-- figure: request -->

![Uma sessão em que o agente corrige testes da finalização de compra que estão falhando. A imagem mostra as etapas em linguagem simples, um arquivo editado com a contagem das alterações e um cartão que pede autorização para executar a bateria de testes com Permitir, Sempre permitir este comando e Recusar.](/img/app-session.webp "Uma sessão real no Hydor, com as etapas, um arquivo editado e o cartão que pede autorização antes de executar um comando.")

## Uma memória para todos os agentes

Diga a um agente que você é vegetariano. Diga também que sua loja usa o Stripe. A primeira informação é útil ao planejar uma viagem. A segunda diz respeito à loja. O Hydor mantém um perfil pessoal e notas separadas para cada projeto e os compartilha entre os agentes. A cada pedido, ele busca as notas relevantes pelas palavras e pelo significado.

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

Uma **tarefa agendada** pode ser executada uma única vez, em intervalos regulares ou quando algo muda. O monitor pode acompanhar uma página, um feed, um valor, uma pasta, a saída de um comando ou uma caixa de entrada sem gastar tokens do modelo. O agente só entra em ação quando algo muda. Um webhook também pode iniciar uma tarefa. Se o computador estava desligado na hora marcada, o Hydor executa a tarefa na primeira oportunidade. O [guia de tarefas](/docs/tasks) apresenta as opções.

Com um **objetivo**, o agente continua trabalhando por várias rodadas. Primeiro, combine as verificações com ele. Um comando deve terminar com sucesso, um número deve atingir um valor definido, um revisor deve confirmar uma afirmação ou você precisa aprovar o resultado. O Hydor executa as verificações depois de cada rodada. Você define os limites de tempo, custo e número de rodadas (30 por padrão). O [guia de objetivos](/docs/goals) mostra como configurar um objetivo. O artigo [Objetivos e enxames](/blog/goals-and-swarms) explica como uma equipe de agentes pode trabalhar para alcançar o mesmo objetivo.

Para quem faz pesquisa, **Experimentos** são execuções de treinamento e avaliação que começam automaticamente assim que uma GPU fica livre. O Hydor registra o código, as configurações, o log e as métricas de cada execução. Você tem gráficos em tempo real, varreduras de configurações e uma tabela de resultados com testes de significância que pode exportar em LaTeX para o seu artigo. Os agentes podem iniciar e acompanhar as execuções para você. Veja [Experimentos](/docs/experiments).

## No celular

O Hydor funciona em qualquer navegador, inclusive no celular. Adicione-o à tela inicial para que ele abra como um app, com notificações. Para uma conexão privada pelo Tailscale, acesse **Configurações → App → Usar no celular** e escaneie o código QR. O guia de [acesso remoto](/docs/remote-access) mostra outras opções, como usar um túnel próprio.

As sessões continuam rodando quando você fecha a aba. Você recebe uma notificação quando uma sessão termina, falha ou precisa de você. Se o navegador permitir, toque em **Aprovar** ou **Recusar** na própria notificação. Uma única caixa de entrada reúne os pedidos de todas as sessões, tarefas e computadores. Você pode alternar entre máquinas, falar com um agente, ouvir as respostas ou enviar mensagens a ele pelo Telegram, Discord ou Slack.

<!-- figure: phone -->

## Sugestões enquanto você digita

Enquanto você digita, o restante da palavra aparece em cinza depois do cursor, e a próxima palavra aparece em um tom ainda mais discreto. Pressione <kbd>Tab</kbd> para aceitar a sugestão. Funciona na caixa de mensagens, nos documentos e nas notas, em qualquer idioma em que você escreva.

Um modelo pequeno aprende como você escreve e sugere palavras no próprio computador. Ele não envia nenhuma tecla digitada a um servidor. As sugestões vêm ativadas por padrão e basta um botão para desativá-las. O artigo [Sugestões de palavras que nunca saem do seu computador](/blog/on-device-word-suggestions) explica como o modelo funciona.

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

Você pode manter seu plano do ChatGPT ou do Claude e trazer seu histórico. Solicite uma exportação dos dados e adicione o arquivo em **Configurações → Recursos → Memória → Trazer…**. O Hydor sugere notas com base nas suas instruções personalizadas, memórias salvas e mensagens. Ele deixa de fora as respostas e os anexos. Você escolhe o que guardar. Veja [como funciona a importação](/docs/memory#bring-in-from-other-assistants) e [como o Hydor se compara](/compare/chatgpt-and-claude) aos dois apps.

Depois, assista ao vídeo de dois minutos para ver esses recursos em ação.

<!-- figure: film -->

A página de [Recursos](/docs/features) lista tudo o que o app faz, e [como funciona](/docs/how-it-works) explica como ele foi construído. Para tirar dúvidas ou relatar bugs, use o [GitHub](https://github.com/algoprog/hydor/issues).
