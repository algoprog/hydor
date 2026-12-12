---
title: O Claude Code tem uma dúvida. Você saiu para almoçar.
description: Com o Hydor, o Claude Code e o Codex continuam rodando no seu computador. O que depende de você chega ao seu celular.
date: 2026-10-30
tags: Produto, Introdução
cover: /img/blog/meet-hydor/cover.webp
coverAlt: O símbolo Ω do Hydor esculpido em água cristalina sobre um espelho d’água escuro.
og: /img/blog/meet-hydor/og.jpg
order: 5
---

Às 12h04, você pede ao Claude Code que corrija um erro na hora de finalizar a compra na sua loja virtual e sai para almoçar.

Às 12h05, ele tem uma dúvida.

> Posso rodar todos os testes?

Às 13h02, você volta e clica em “Sim”.

Quase uma hora de almoço. Para um computador.

Criamos o Hydor para você poder sair da frente do computador e continuar decidindo o que seus agentes de IA fazem. É um app gratuito para Mac, Windows e Linux. Você pode usar o Claude Code com sua assinatura do Claude, o Codex com sua assinatura do ChatGPT ou os dois com uma [memória compartilhada](/blog/how-hydor-remembers) para o projeto.

Digamos que você tenha autorizado o Claude Code a editar arquivos, mas tenha pedido que ele consulte você antes de executar comandos. Se o computador ficar ligado, sem entrar em repouso, e você já tiver [configurado as notificações no celular](/docs/remote-access), a pergunta chega enquanto você está na fila para comprar um sanduíche.

<!-- figure: phone -->

Você abre a sessão para ver o que mudou. O agente corrigiu o erro na hora de fechar a compra ou só apagou o teste que flagrou o problema? Dá para ler exatamente as linhas que ele alterou. Se a correção parecer boa, você aprova a execução dos testes. Se desconfiar de alguma coisa, pode mandar uma mensagem ali mesmo.

## O que acontece quando você fecha a aba?

Pode fechar assim que aprovar a execução dos testes. Eles estão rodando lá no computador que ficou na sua mesa. Se o celular ficar sem sinal no caminho de casa, os testes continuam.

O que faz a diferença é quem mantém o agente em execução. O Hydor inicia um pequeno programa à parte para cada [sessão em andamento](/docs/how-it-works#how-a-session-runs). Esse programa mantém abertos os canais de entrada e saída do agente. O Claude Code envia a ele um fluxo de eventos em JSON. O Codex se comunica por meio do `codex app-server`. Você acompanha tudo ao vivo no navegador por uma conexão WebSocket.

Quando o sinal volta, surge um problema interessante. A transcrição da sessão pode mostrar o que o agente alterou, mas um comando em execução ou uma pergunta que aguarda sua aprovação podem não constar no arquivo. O Hydor usa o fluxo de eventos ao vivo para preencher essas lacunas. Mesmo que o servidor do Hydor reinicie, ele consegue se reconectar ao programa da sessão e reproduzir os eventos que perdeu.

Quando você voltar para a mesa, a correção já pode estar pronta para revisão.

Para experimentar, escolha uma tarefa que você costuma deixar para depois do almoço. Dessa vez, comece logo antes de sair.
