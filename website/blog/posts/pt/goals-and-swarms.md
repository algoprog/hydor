---
title: O minuto de 70 segundos de um agente de IA
description: Os testes passam. O envio demora dez segundos a mais do que devia. Veja o que acontece quando o Hydor pede ao agente de programação que tente de novo.
date: 2026-11-21
tags: Objetivos, Enxames, Pesquisa
cover: /img/blog/goals-and-swarms/cover.webp
coverAlt: Peixes azuis luminosos nadam em volta de um anel de luz em águas escuras.
og: /img/blog/goals-and-swarms/og.jpg
order: 4
---

“Pronto. Tudo funcionando.”

Vamos dar o devido crédito ao agente que mexeu no código. Ele acabou de cortar pela metade o tempo de envio de um arquivo de 2 GB. Até a barra de progresso funciona. Se o pedido fosse só para acelerar o envio, você estaria rindo à toa.

Você pediu um minuto.

Nesta demonstração, você definiu um [objetivo](/docs/goals) no Hydor antes mesmo de o agente tocar no código. Um comando executa os testes. Outro envia o arquivo e mostra o tempo decorrido em segundos. O Hydor executa os dois depois de cada rodada.

O primeiro envio levou 140 segundos. Os dois seguintes levaram 95 e 70. E agora, o que fazer com esses 70 segundos? Descarte o trabalho da rodada e a próxima tentativa parte dos 95. Dê o teste por aprovado e você entrega uma versão lenta demais.

O Hydor mantém o código mais rápido e deixa a verificação em aberto.

<!-- figure: goal -->

## O atalho

Na terceira tentativa, o agente pula um teste demorado. Você marcou `tests/` como uma pasta em que ele não podia mexer. Mexeu, perdeu a rodada inteira. De volta aos 70 segundos.

Só que desfazer uma rodada automaticamente tem uma pegadinha. Neste exemplo, o agente tem um worktree do Git só para ele. Antes de restaurar os arquivos, o Hydor salva uma cópia do estado atual do worktree. Se outra sessão tiver mexido no mesmo worktree durante a rodada, desfazê-la pode apagar o trabalho de outra pessoa. Nesse caso, o Hydor deixa os arquivos como estão e explica ao agente o que deu errado.

Se estiver difícil localizar o gargalo, você pode colocar um [enxame de agentes](/docs/research#set-a-swarm-on-a-hard-problem) para investigar. Um deles pode acompanhar o envio e avisar que um bloco saiu duas vezes. Outro pode conferir nos registros do servidor se o tempo de espera se esgotou naquele exato momento. Como os agentes compartilham um worktree, o Hydor espera a equipe inteira terminar antes de cronometrar o próximo envio. Do contrário, você pode acabar medindo o desempenho de uma correção pela metade.

Na demonstração, o agente trabalha sozinho. Na quarta tentativa, ele envia o arquivo à medida que o lê. **52 segundos.** O Hydor cronometra o envio de novo. Outro agente de IA faz uma revisão independente de tudo o que mudou. Então o Hydor espera.

Você queria aprovar pessoalmente as mensagens de erro.

Imagine que a conexão caia bem quando o envio chega a 99%. Pela mensagem, dá para saber se você vai ter que começar do zero? Se não der, cabe a você dizer **“Ainda não.”**
