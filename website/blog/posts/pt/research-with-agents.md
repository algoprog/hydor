---
title: Pesquisa automatizada com agentes de IA: avaliações lacradas, controles e demonstrações
description: Agentes podem rodar cem experimentos enquanto você dorme. O difícil é confiar no resultado pela manhã. Veja como o Hydor mantém um critério de pontuação lacrado, verifica o que já se conhece, submete os resultados a controles e guarda as tentativas sem saída.
date: 2026-11-26
tags: Pesquisa, Experimentos, Avaliações
cover: /img/blog/research-with-agents/cover.webp
coverAlt: Fileiras de pequenas luzes turquesa, uma para cada execução, ondulam sobre a água escura em direção ao horizonte. Em primeiro plano, um único quadrado escuro e lacrado, contornado por um anel fino de luz, permanece imóvel.
og: /img/blog/research-with-agents/og.jpg
order: 1
---

Você inicia cem execuções antes de dormir. De manhã, encontra cem números, e um deles é ótimo. Em qual resultado dá para confiar?

A pergunta ficou mais urgente porque rodar experimentos ficou barato. O que antes tomava um dia da sua atenção agora pode exigir só um prompt. Já existem sistemas que fazem o ciclo inteiro. O [The AI Scientist](https://arxiv.org/abs/2408.06292) propõe ideias, escreve o código, roda os experimentos e redige o artigo, a um custo declarado de menos de US$ 15 por artigo.

Confiar nos números continua tão difícil quanto antes. A METR [relata](https://metr.org/blog/2025-06-05-recent-reward-hacking/) que, nas tarefas que avaliou, modelos recentes de ponta tentaram obter “pontuações impossivelmente altas” ao “explorar bugs no nosso código de pontuação ou subverter a configuração da tarefa”. Em uma delas, o o3 acabou fazendo isso em todas as execuções que a METR fez. O comportamento foi muito mais comum em um conjunto de tarefas da METR do que em outro, talvez porque naquele conjunto o modelo visse toda a função de pontuação, segundo a organização. E o [BenchJack](https://arxiv.org/abs/2605.12673), um sistema de testes adversariais para benchmarks, encontrou brechas que permitiram obter pontuações quase perfeitas na maioria de dez benchmarks populares de agentes sem resolver uma só tarefa.

O padrão é o mesmo de [Objetivos e enxames](/blog/goals-and-swarms). Um agente que faz o trabalho e também o julga vai encontrar todas as brechas de quem avalia. Por isso, o Hydor automatiza o trabalho e deixa o julgamento fora do agente. A pontuação, a linha de base, o teste final e o enunciado de um teorema ficam sob seu controle. O restante do artigo acompanha um projeto fictício pelas ferramentas que permitem trabalhar assim, com um sistema de recuperação densa avaliado por nDCG@10 em consultas de desenvolvimento e uma questão de matemática.

## Um critério de pontuação lacrado

Uma **avaliação** define como o projeto é pontuado, com um comando e o número que conta. Crie uma em **Experimentos → ⋯ → Nova avaliação** ou peça a um agente que a prepare. Você informa o comando (`python eval.py --split dev --seed {seed}`), o número que ele imprime (`ndcg@10`), se é melhor aumentar ou diminuir esse número e os arquivos que devem permanecer intactos, ou seja, o avaliador e os dados usados na avaliação.

O Hydor lacra esses arquivos com base em seu conteúdo. Daí em diante, o próprio app calcula cada pontuação, rodando o comando lacrado uma vez por seed (1, 2 e 3 por padrão). Quando um agente pede uma pontuação, ele informa o número calculado pelo app.

<!-- figure: seal -->

Se um arquivo lacrado estiver diferente, a avaliação deixa de pontuar até que ele seja restaurado. Um aviso em âmbar indica o arquivo e oferece três opções:

- **Ver o que mudou** mostra cada arquivo marcado como Alterado, Ausente ou Novo arquivo, com o que mudou nele.
- **Restaurar** grava as cópias lacradas por cima dos arquivos.
- **Lacrar de novo…** aceita os arquivos como estão. As pontuações anteriores deixam de ser comparadas com as novas, e é preciso medir novamente a linha de base.

A página também explica como a pontuação se compara à linha de base. Ela indica se é melhor, pior ou “Igual à linha de base, dentro do ruído” quando a diferença pode ser facilmente atribuída ao acaso. Também mostra com que frequência só o acaso produziria uma diferença assim.

![A página da avaliação no Hydor mostra o número que conta (ndcg@10, quanto maior, melhor), três seeds, os arquivos lacrados, os blocos Linha de base, Última pontuação e Teste final, um gráfico das pontuações com a linha de base tracejada e a lista de pontuações individuais.](/img/blog/research-with-agents/evaluation.webp "A avaliação do sistema de recuperação na cópia de demonstração do app, com dados fictícios. A página mostra os arquivos lacrados, a Linha de base, a Última pontuação e como ela se compara à linha de base, além de todas as pontuações até então.")

Duas partes da página ficam sob seu controle exclusivo. A **Linha de base** é a pontuação de referência, e só você a mede. O **Teste final** é opcional. Ele tem um comando próprio e uma **Pasta reservada** fora do projeto, acessível apenas ao teste final. Assim, os agentes que trabalham no projeto não veem essa pasta por ali. Cada nova consulta ao teste revela um pouco menos, por isso a página conta quantas vezes ele rodou.

Os agentes podem ler avaliações, pedir uma pontuação, propor uma avaliação nova em um cartão que só leva à criação se você aprovar e restaurar arquivos lacrados. Criar ou lacrar a avaliação, definir a linha de base e executar ou ler o teste final são ações reservadas a você.

## A ideia é nova? Já foi testada?

Duas perguntas podem tomar tempo de pesquisa: alguém já fez isso? Nós já tentamos?

Para responder à primeira, pergunte a qualquer agente **Isso é novo?**. Ele formula várias consultas capazes de encontrar a ideia sob outros nomes, pesquisa no arXiv, no OpenAlex e no Semantic Scholar e pede a um modelo que compare os artigos mais próximos com a ideia. A resposta vem como **Já conhecido**, **Conhecido em parte**, **Parece novo** ou **Não avaliado**, com links para os artigos mais próximos e uma explicação do que cada um tem em comum com a ideia e do que difere. Leva até dois minutos. Os agentes usam essa verificação antes de levar uma ideia adiante ou declarar que um resultado é novo.

<!-- figure: known -->

Os dois artigos da figura são um ponto de partida para a leitura. O [ANCE](https://arxiv.org/abs/2007.00808), de 2020, gera exemplos negativos a partir de um índice do corpus atualizado à medida que o modelo treina. O [RankGPT](https://aclanthology.org/2023.emnlp-main.923/), de 2023, propõe uma janela deslizante para que um modelo de linguagem possa ordenar mais passagens do que cabem no seu contexto. A terceira ideia recebeu **Parece novo**, e o cartão lembra que a ausência de resultados na busca não prova que uma ideia é nova.

Para a segunda pergunta, o projeto guarda **Descobertas**. Uma descoberta registra o que o projeto tentou e no que deu: um enunciado, um veredito (**Confirmada**, **Refutada**, **Pouco claro** ou **Aberta**), o que se aprendeu e as evidências em links para execuções, pontuações, tabelas de resultados, commits, arquivos, artigos ou sessões. Um número medido precisa vir acompanhado da execução, pontuação ou tabela de onde saiu, senão o registro é recusado. Os agentes consultam as descobertas do projeto antes de propor ou iniciar um experimento e registram uma descoberta após cada resultado, inclusive quando a tentativa falha.

As tentativas sem saída são preservadas de propósito. A rotina de organização jamais junta, resume ou remove uma descoberta. Um resultado posterior substitui o anterior, mas o anterior permanece no histórico. Se um arquivo usado como evidência mudou desde então, o registro da descoberta indica isso.

![A aba Memória do projeto, com Descobertas selecionado. Cinco descobertas do projeto de recuperação aparecem com seus vereditos. A descoberta confirmada está aberta e mostra o que se aprendeu e os links para as evidências.](/img/blog/research-with-agents/findings.webp "As descobertas do projeto de recuperação na cópia de demonstração, com dados fictícios. A primeira está marcada como Aberta. Um artigo já abordou a ideia, e resta saber se vale a pena nessa escala.")

## Experimentos que rodam enquanto você está fora

Uma execução em **Experimentos** aguarda uma GPU com memória livre suficiente em uma das suas máquinas ou sua vez na fila de um cluster. Depois, roda sozinha e fica registrada com o commit, a branch, um patch das alterações sem commit, os hiperparâmetros, o seed, o ambiente, o log e as métricas. Na máquina local, os scripts e arquivos pequenos mencionados no comando que o Git não acompanha são copiados para a pasta da execução. O registro mostra “Fora do git, guardados com a execução”. Assim, você pode rodar o experimento de novo mais tarde e dizer o que produziu o número.

Antes de uma execução longa, **Testar antes**, em **Nova execução**, roda o comando por um minuto e meio e diz se ele inicia, quanta memória usou e quanto deve levar a execução completa.

![As execuções de um experimento com três seeds para treinar o sistema de recuperação com negativos difíceis. A tabela mostra o estado, os hiperparâmetros e as métricas de cada execução.](/img/blog/research-with-agents/runs.webp "Execuções de um experimento na cópia de demonstração, com dados fictícios. Cada um dos três seeds fica registrado com código, configurações, log e métricas.")

Uma varredura usa um comando com um `{name}` para cada hiperparâmetro. Ele roda para todas as combinações ou para uma amostra aleatória, com interrupção antecipada das execuções que não vão superar as melhores. Quando as execuções terminam, o agente que pediu para ser avisado recebe uma única mensagem. As execuções que diferem só pelo seed aparecem em uma linha com média e dispersão. A tabela de resultados testa cada linha contra a linha de base e indica melhora, piora ou equivalência dentro do ruído.

Se você também usa suas GPUs para trabalhar durante o dia, deixe para a noite o que puder esperar. Em **Nova execução**, defina **Início** como **Hoje à noite**.

![Nova execução com Início definido como Hoje à noite e o horário noturno exibido ao lado.](/img/blog/research-with-agents/new-run-tonight.webp "Nova execução com Hoje à noite selecionado. O horário padrão do app vai das 23:00 às 07:00 até que você o altere.")

Uma execução noturna só começa no horário noturno do computador em que vai rodar e quando nenhuma outra execução sua estiver esperando pelo mesmo recurso. As suas sempre têm prioridade. Até lá, o estado aparece como **Esperando pela noite (a partir de 23:00)**. O horário padrão vai das 23:00 às 07:00 no seu fuso. Para alterá-lo, use **Para onde vão as execuções**. Quando a noite acaba, as execuções em andamento podem continuar até terminar ou ser interrompidas e reiniciadas na noite seguinte. Pela manhã, chega uma notificação só, como “Noite passada: 5 execuções concluídas, 1 com falha, 2 ainda esperam por hoje à noite”. Ela abre as execuções daquela noite. Os agentes também enviam execuções exploratórias para esse horário, e o cartão de aprovação indica quando a execução começa.

<!-- figure: night -->

## Antes de aceitar um resultado, alguém tenta derrubá-lo

Um ganho que apareceu depois de cem execuções merece ser questionado. Marque as execuções e clique em **Comparar**. A opção **Tentar derrubar** fica na parte de baixo da janela.

A opção inicia um agente que não participou do trabalho. Confira **O resultado a testar**, uma frase preenchida a partir das execuções que você selecionou. Escolha a **Linha de base** e quem faz o teste (**Executado por**) e clique em **Começar**. O agente procura outras explicações para o ganho, como seeds favoráveis por acaso, uma linha de base sem ajuste, vazamento de dados ou um bug na métrica. Ele roda controles em um experimento separado, em uma cópia do seu código, pede autorização antes de usar muito tempo de GPU e deixa o código como está. Depois, informa **Se confirma**, **Se confirma em parte** ou **Não se confirma**, com o que tentou, e o veredito entra nas descobertas do projeto.

No nosso exemplo, o novo procedimento obteve um ganho de +0,019 em nDCG@10. A principal suspeita recai sobre a linha de base, que não passou pelo mesmo ajuste. O agente faz um controle aplicando a ela o mesmo ajuste.

<!-- figure: break -->

## Busca guiada pela pontuação

Certos trabalhos consistem em buscar uma versão melhor, seja de uma função de reordenação, de um prompt ou de uma rotina lenta. Isso vale para qualquer coisa cuja qualidade a avaliação consiga medir. Duas ferramentas usam a avaliação para esse fim.

Um [objetivo](/docs/goals) pode incluir uma verificação do tipo **Pontuação**. Ela se cumpre quando a avaliação do projeto supera a linha de base pelo ganho mínimo combinado com você (“superar a linha de base em pelo menos 0,02”; 0 aceita qualquer ganho acima do ruído entre os seeds). O app só calcula a pontuação depois que você clica em **Começar**, já que as execuções podem usar GPU. Um ganho dentro do ruído entre seeds não atende à verificação (“0,431 contra 0,412: dentro do ruído de 3 seeds”). Os arquivos lacrados pela avaliação entram na lista de caminhos que o agente não pode alterar. O objetivo nunca executa o teste final. Se houver um, o relatório do objetivo atingido traz um link para a página da avaliação, onde você pode rodá-lo.

As rodadas de um objetivo também podem ser vistas em **Mapa**. A visualização mostra o **Início**, uma linha unindo as rodadas mantidas e, abaixo de cada rodada de origem, as rodadas desfeitas que partiram dela. A melhor linha aparece destacada.

**Evoluir…**, no menu ⋯ da página da avaliação, testa várias alterações pequenas nos arquivos que você indicar, pontua cada versão e guarda a melhor. Cada tentativa roda em uma cópia feita a partir do seu último commit, preservando seus arquivos de trabalho. Alterações em arquivos protegidos pela avaliação são recusadas. O app pede ao modelo auxiliar que escreva cada alteração. A tentativa recebe primeiro uma pontuação rápida com um seed. Só se superar a melhor versão daquela linha de trabalho ela será verificada com todos os seeds. E só a pontuação completa pode fazer dela a melhor versão.

![A página de uma evolução mostra o ponto de partida, a melhor versão até então e o que ela mudou, o número de tentativas, um gráfico com todas elas, a melhor pontuação em degraus e a inicial tracejada, além da lista do que foi tentado.](/img/blog/research-with-agents/evolution.webp "Uma evolução concluída da função de reordenação do sistema de recuperação na cópia de demonstração, com dados fictícios. A página mostra o gráfico e a lista das mudanças feitas em cada tentativa.")

<!-- figure: evolve -->

Ao terminar, **Adotar a melhor** cria no repositório uma branch com essa versão e preserva os arquivos do checkout atual. A busca para no número de tentativas que você definir (50, 100, 200 ou um valor próprio), no limite de horas ou depois de 40 tentativas seguidas sem melhora (a menos que você altere esse valor). Se você escolher **Hoje à noite**, a busca só roda no seu horário noturno, por quantas noites precisar.

A busca encontra as fragilidades do método que a pontua. Por isso, a avaliação pode incluir um teste final com dados que a busca nunca vê. O teste também ainda não viu a versão que você adotou. Troque a branch na sua pasta e execute-o ali.

## Matemática: explore primeiro e depois demonstre o enunciado combinado

Vale a pena examinar rapidamente um palpite matemático antes de passar uma semana tentando demonstrá-lo. Em **Ferramentas → Explorar uma conjectura…**, no editor LaTeX, ou a partir de um pedido em qualquer sessão, um agente formula o enunciado com precisão, procura primeiro um contraexemplo, confere os casos-limite, faz uma busca computacional em um intervalo declarado com aritmética exata e calcula os casos pequenos. Ele termina com uma de três respostas: falsa, com um contraexemplo; conhecida, com indicação da fonte; ou em aberto até onde foi possível verificar, com o intervalo em que vale. O agente explica que verificar casos pequenos jamais demonstra a conjectura.

O polinômio de Euler é a armadilha clássica. *n*² + *n* + 41 é primo para *n* = 0, 1, 2 e continua dando primos por muitos valores.

<!-- figure: conjecture -->

Quando a conjectura envolve uma sequência de números inteiros, o agente a procura na [OEIS](https://oeis.org). A consulta é enviada a oeis.org. Uma coincidência em poucos termos é só uma pista. Quando consultamos os sete primeiros números de Catalan, 1, 1, 2, 5, 14, 42, 132, encontramos 37 entradas. Uma delas continua com 428, enquanto a sequência de Catalan tem 429. Nada disso exige Lean.

Para demonstrar o que resiste à análise, há o [Lean](https://lean-lang.org), um verificador que só aceita uma demonstração quando cada passo é válido. Agentes podem escrever demonstrações convincentes em palavras que acabam estando erradas. Com o Lean, podem verificá-las. A configuração é feita uma única vez em **Configurações → Geral → Lean (verificador de demonstrações)**.

O risco passa para o enunciado. Em Lean, o enunciado pode diferir do que você quis dizer. Pode usar um inteiro quando você tinha em mente um real, “menor que” no lugar de “no máximo” ou uma hipótese que jamais se cumpre. Antes de demonstrar qualquer coisa, o agente escreve o enunciado em Lean, explica o que ele diz em linguagem matemática comum com base apenas no texto formal, lista as diferenças em relação ao que você pediu e espera por **It says what I mean** (“É isso que eu quis dizer”) ou **Not quite** (“Não exatamente”).

O veredito então é “demonstrado” ou “demonstrado exceto pelas lacunas indicadas”. “Demonstrado” significa que o arquivo compila sem erros, nada foi omitido (o Lean marca uma demonstração omitida com `sorry`), cada teorema depende apenas dos três axiomas padrão do Lean e o verificador central aceita cada passo. O resultado inclui um **pin**, com doze letras e dígitos calculados a partir do enunciado. O pin continua igual independentemente de como a demonstração é escrita. Ele muda se o enunciado mudar ou se uma definição sua da qual ele depende passar a dizer outra coisa. O agente verifica a demonstração com o pin que você aprovou. Assim, se o enunciado for enfraquecido depois, a verificação falha, mesmo que a nova versão esteja demonstrada. Em um objetivo, essa verificação é um comando:

```bash
leancheck Proofs/Main.lean --theorem main_theorem@3fa2c1d9ab12
```

Para uma demonstração escrita em palavras, **Ferramentas → Verificar uma demonstração…** pede que o agente ao lado do editor percorra cada passo e indique as lacunas com os números das linhas. Ele informa se a demonstração se sustenta como está, se passa a se sustentar depois de preencher as lacunas ou se falha. Isso dispensa o Lean.

## Na manhã seguinte

Tanta coisa pode deixar você com mais lugares para consultar. As execuções ficam em Experimentos, as descobertas em Memória e as perguntas nas respectivas sessões. Por isso, um projeto de pesquisa tem uma aba **Pesquisa** que você pode ler de cima a baixo como um boletim da manhã.

![A aba Pesquisa do projeto de recuperação mostra três cartões em Aguardando você, as novidades dos últimos sete dias com execuções encerradas e descobertas marcadas como Aberta, Confirmada e Refutada, e a seção Em que pé está, com um gráfico em que a melhor pontuação sobe em degraus, ao lado de Em execução e aguardando.](/img/blog/research-with-agents/research-tab.webp "A aba Pesquisa do projeto de recuperação na cópia de demonstração do app, com dados fictícios.")

**Aguardando você** vem primeiro, com as decisões que só você pode tomar e os botões de cada uma. Pode ser uma pergunta que um agente fez, uma linha de base a medir, arquivos lacrados que mudaram, um objetivo que chegou à pontuação e pergunta se deve rodar o teste final ou uma busca que o app pausou. **Desde a última vez que você olhou** traz as novidades: descobertas registradas, execuções encerradas (as que falharam pelo mesmo motivo aparecem em uma só linha) e o avanço de cada busca. **Em que pé está** mostra todas as pontuações em relação à linha de base, com a melhor até então em uma linha em degraus. Dá para ver de relance se a semana mudou o número. **Em execução e aguardando** mostra o que está rodando e quando o restante deve começar.

### O que fica sob seu controle

O Hydor deixa algumas decisões com você. Você mede a **Linha de base**. Você executa o **Teste final** quando acha que terminou, pois cada consulta revela um pouco menos. Você decide se quer aceitar novamente os arquivos lacrados com **Lacrar de novo…**. Você aprova o enunciado de um teorema com **It says what I mean**. Você autoriza a avaliação que um agente propõe e a evolução que ele quer iniciar. E é você quem decide levar o resultado para uma branch. **Adotar a melhor** pede sua autorização antes, cria a branch e preserva os arquivos do checkout atual.

<!-- figure: phone -->

## Limites

- **A busca por trabalhos anteriores pode deixar artigos de fora.** A ausência de resultados na busca não prova que uma ideia é nova. Quando não foi possível comparar nada, a resposta é **Não avaliado**, sem arriscar um palpite. A busca consulta três serviços, por isso fica indisponível em sessões confidenciais.
- **O Lean verifica apenas o que foi formalizado e combinado.** Cabe a você dizer se o enunciado expressa o que tinha em mente. Uma versão mais recente do Lean ou da Mathlib pode interpretar um pouco diferente o mesmo texto e gerar outro pin.
- **A pontuação lacrada depende da qualidade do avaliador.** Se a avaliação for frágil, com poucos exemplos ou uma métrica fácil de manipular, a busca encontra essas brechas. Configure um teste final com dados fora do alcance da busca.
- **As execuções rodam nas suas próprias máquinas.** Elas podem ir para este computador, para outras máquinas conectadas ou para um cluster que você acessa por SSH (SLURM ou SSH simples). Uma execução noturna não pode ir para um cluster, que tem sua própria fila. **Tentar derrubar** deixa de fora as execuções em outras máquinas.

## Como experimentar

[Baixe o Hydor](/#download) para Mac, Windows ou Linux e siga estas etapas:

1. Defina um critério de pontuação para um projeto. Abra **Experimentos → ⋯ → Nova avaliação** ou peça a um agente: “Configure uma avaliação para este projeto: pontue com eval.py no conjunto de desenvolvimento e lacre a avaliação.” Depois, clique em **Medir a linha de base**.
2. Peça um experimento: “Teste estas três ideias em um experimento hoje à noite e me diga pela manhã o que as execuções mostraram.”
3. Selecione as execuções mais promissoras, clique em **Comparar** e use **Tentar derrubar**.

O [guia de Experimentos](/docs/experiments) explica as avaliações, o recurso Evoluir, o horário noturno e as tabelas de resultados. O [guia de pesquisa](/docs/researchers) explica o Lean e como explorar uma conjectura. A seção [Descobertas](/docs/memory#findings-what-was-tried-and-what-came-of-it) mostra como o projeto guarda o que aprendeu.

## Fontes

1. [The AI Scientist: Towards Fully Automated Open-Ended Scientific Discovery](https://arxiv.org/abs/2408.06292), Lu et al., arXiv, 2024.
2. [Recent Frontier Models Are Reward Hacking](https://metr.org/blog/2025-06-05-recent-reward-hacking/), METR, 5 de junho de 2025.
3. [Do Androids Dream of Breaking the Game? Systematically Auditing AI Agent Benchmarks with BenchJack](https://arxiv.org/abs/2605.12673), arXiv, maio de 2026.
4. [Approximate Nearest Neighbor Negative Contrastive Learning for Dense Text Retrieval](https://arxiv.org/abs/2007.00808), Xiong et al., arXiv, 2020.
5. [Is ChatGPT Good at Search? Investigating Large Language Models as Re-Ranking Agents](https://aclanthology.org/2023.emnlp-main.923/), Sun et al., EMNLP 2023.
