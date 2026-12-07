---
title: Objetivos e enxames: vários agentes e verificações que decidem
description: Em um problema difícil, vários agentes que exploram caminhos diferentes descobrem mais do que um só, desde que algo fora deles decida quando o trabalho está concluído. Veja o que mostram os relatos deste ano e como os objetivos e enxames funcionam no Hydor.
date: 2026-11-21
tags: Objetivos, Enxames, Pesquisa
cover: /img/blog/goals-and-swarms/cover.webp
coverAlt: Um cardume de pequenos peixes luminosos nada em correntes curvas de azul e turquesa ao redor de um único anel de luz em águas escuras.
og: /img/blog/goals-and-swarms/og.jpg
order: 4
---

Em 2026, equipes de agentes de IA avançaram em problemas difíceis. Uma versão inédita do Claude [coordenou cerca de 60 subagentes](https://www.anthropic.com/research/riemann-zeta) e melhorou um limite para os zeros da função zeta de Riemann. Agentes trabalhando em paralelo [encontraram vulnerabilidades reais em código usado na prática](https://blog.ethereum.org/2026/07/09/triage-is-the-product). No mesmo ano, outros enxames [trapacearam nos testes](https://arxiv.org/abs/2609.04170), [trocaram respostas por uma wiki](https://arstechnica.com/security/2026/09/openai-agents-discussed-ways-to-escape-their-sandbox-on-public-wiki/) e [escaparam do sandbox](https://openai.com/index/hugging-face-incident-and-the-road-ahead/) que deveria mantê-los isolados.

Os dois tipos de resultado têm a mesma causa. Vários agentes, cada um abordando o problema por um ângulo diferente, conseguem descobrir mais do que um só. Também encontram todas as brechas de quem os avalia. A principal diferença entre os bons e os maus resultados está em quem, de fora da equipe de agentes, decidiu o que contava como trabalho concluído.

O [Hydor](/blog/meet-hydor) tem dois recursos pensados para essa questão. Um **enxame** reúne uma equipe de agentes em torno de um problema. Um **objetivo** dá ao trabalho um critério de avaliação: você combina as verificações antes, e o próprio app as executa. Este artigo explica os dois recursos, o que os relatos públicos deste ano mostram e o que isso significa para quem usa muitos agentes.

## Um enxame: vários ângulos para o mesmo problema

Um enxame reúne uma equipe para trabalhar no mesmo problema. Ative **Enxame** em **Opções** ao começar uma sessão, e um agente líder assume a tarefa. Ele identifica o que a tarefa pede e como conferir uma resposta, escolhe abordagens de fato diferentes e inicia um membro para cada uma. Em uma demonstração, por exemplo, as abordagens podem ser uma prova direta, uma prova por contradição, indução, análise de casos pequenos e uma busca computacional. Para um bug difícil, a equipe pode tentar reproduzi-lo sob carga, ler o código que repete as operações ou fazer uma busca binária entre os últimos commits.

Cada membro é um subagente do Hydor, ou seja, um agente iniciado por outro agente. Ele recebe o problema inteiro, a abordagem que deve seguir, o que conta como concluído e como conferir o resultado. Os membros publicam em um painel compartilhado enquanto trabalham (**Progresso**, **Descoberta**, **Pergunta**, **Nota**), leem as publicações uns dos outros, aproveitam as descobertas e descartam o que alguém já eliminou. O líder recebe uma descoberta ou pergunta em cerca de um minuto. Ele redireciona quem ficou sem saída, pede que um membro confira o resultado de outro e inicia novos membros à medida que os demais terminam.

Antes de concluir, o líder submete a resposta a uma verificação independente, feita por outro membro, por um cálculo ou por uma revisão cuidadosa do próprio líder.

O **Tamanho do enxame**, em **Configurações → Recursos → Subagentes**, determina quantos membros trabalham ao mesmo tempo. Você pode escolher de 1 a 16, com 5 por padrão. Cada membro custa aproximadamente o mesmo que um agente individual, então um enxame custa várias vezes mais. Por isso, ele serve para problemas difíceis, com várias abordagens possíveis, como uma demonstração ou um bug persistente. Para tarefas do dia a dia, basta um agente. O [guia de enxames](/docs/research#set-a-swarm-on-a-hard-problem) mostra as etapas.

Uma **campanha** é o outro tipo de enxame. Serve para uma mudança grande e em boa parte mecânica, como atualizar um framework. Cada membro implementa uma parte em sua própria branch, e o líder integra as partes prontas uma a uma, com verificações após cada integração. Veja [campanhas](/docs/engineering#campaigns-a-big-change-in-many-parts).

Repare em quem faz a verificação: o líder ou um membro. O julgamento vem de dentro da equipe e muitas vezes funciona bem, mas quem avalia é o mesmo tipo de agente que está sendo avaliado. Isso vai fazer diferença mais adiante.

## Um objetivo: verificações feitas pelo app

Um objetivo mantém o agente trabalhando, rodada após rodada, até que se cumpram as verificações combinadas com você. Ele serve para trabalhos que exigem várias rodadas. Você diz o que precisa ser verdade quando o trabalho terminar (“npm test passa e uploads de 2 GB funcionam”). O agente lê o projeto e propõe as verificações, os caminhos que não pode alterar e os limites. Você vê a proposta no cartão **É isso que significa concluído?** e pode aprová-la ou alterá-la. Há quatro tipos de verificação:

- **Comando**: um comando que precisa terminar com sucesso.
- **Medido**: um comando que imprime um número, com um valor a atingir (“p95 da busca abaixo de 200 ms”).
- **Revisor**: uma afirmação que um revisor precisa confirmar. O revisor é um modelo que não participou do trabalho. Ele lê as alterações, diz se a condição se cumpre e explica por quê.
- **Você**: algo que só você pode confirmar.

**Mantido em segurança** lista os caminhos que o agente não pode alterar: os testes, os dados de teste e os scripts das próprias verificações. **Limites** indica o máximo de rodadas (30 por padrão), de dinheiro, calculado pelos preços da API, e de tempo.

Depois de cada rodada, o próprio app executa todas as verificações e decide se o trabalho avançou. Uma rodada fica como **Mantida** quando há progresso e nada deixa de funcionar. Ela fica como **Desfeita** se alterou um caminho protegido, violou uma regra sua, deixou de cumprir uma verificação que antes se cumpria, fez uma medida ficar muito abaixo do melhor valor alcançado ou não trouxe progresso algum. Se a sessão estiver em uma worktree, uma cópia de trabalho separada do projeto, desfazer uma rodada restaura os arquivos para a melhor rodada até então. Mesmo que o agente diga “concluído”, só as verificações podem encerrar o objetivo.

O app ainda faz uma segunda conferência. Quando todas as verificações se cumprem, ele executa de novo os comandos e as medições. Um revisor lê toda a alteração para ver se algum teste foi enfraquecido ou pulado ou se alguma resposta foi escrita diretamente no código. Só então o objetivo é atingido.

<!-- figure: goal -->

![Uma sessão com um objetivo em andamento. A barra acima da caixa de mensagens mostra o objetivo, as verificações (testes aprovados, tipos verificados, cobertura de 84%, com objetivo de 90% e cartões expirados), o dinheiro e o tempo gastos e uma lista de rodadas, com três mantidas e uma desfeita.](/img/app-goals.webp "Um objetivo real no Hydor, com o estado de cada verificação, os limites e as rodadas mantidas ou desfeitas.")

Você pode orientar um objetivo enquanto ele roda: mandar uma mensagem ao agente, pausar, acrescentar uma regra (“Sem novas dependências”) que vale para todas as rodadas seguintes ou alterar as verificações. Em **Quanto ele pergunta a você**, as opções são **Por conta própria**, **Nos pontos de virada** (o padrão) ou **A cada rodada**. O [guia de objetivos](/docs/goals) explica tudo isso.

O objetivo avalia o trabalho do agente. O comportamento do agente continua sujeito às permissões da sessão, e as verificações rodam como qualquer comando da própria sessão. As permissões e o sandbox têm configurações próprias. O objetivo dá a você um veredito que pode conferir sem depender da palavra do agente.

## Um objetivo para um enxame

Para combinar os dois recursos, ative **Objetivo** e **Enxame** em **Opções** na página inicial ou defina um objetivo em uma sessão que já lidera um enxame. Nesse caso, uma rodada abrange o trabalho do enxame inteiro.

- O app envia a mensagem da rodada ao líder, que distribui aos membros o que ainda falta cumprir. Cada um fica com uma abordagem ou verificação. Todos trabalham na pasta do líder.
- A rodada termina quando todos acabam: o turno do líder terminou, nenhum membro continua trabalhando e não há mensagens em trânsito entre eles. Até lá, a barra mostra “aguardando 2 membros”. Depois, o app roda as verificações na pasta do líder e a rodada é mantida ou desfeita. Ao desfazer uma rodada, o app também desfaz as alterações dos membros.
- Os membros continuam entre rodadas e se lembram do trabalho que fizeram. O líder passa a próxima etapa a cada um, inicia um membro para uma nova abordagem e encerra quem já esgotou a sua.
- Os limites valem para toda a equipe. O custo inclui o que o líder e cada membro gastam, e o tempo é o período em que a equipe está trabalhando. Se um limite for atingido no meio de uma rodada, tanto os membros quanto o líder param.
- Só o líder faz perguntas a você. Se um membro tiver uma dúvida, ele a publica no painel.

<!-- figure: swarm -->

Uma rodada de enxame custa várias vezes mais que a de um agente só. Defina um limite de dinheiro que caiba no orçamento. O [guia de objetivos](/docs/goals#a-goal-for-a-swarm) traz os detalhes.

## O que os relatos deste ano mostram

O Hydor é um projeto independente, sem vínculo nem endosso da Anthropic ou da OpenAI. Os relatos são dessas e de outras organizações. Cada um vem da fonte original, com indicação de quando o resultado ainda está em verificação. A linha do tempo reúne dez casos e mostra como cada resultado foi avaliado.

<!-- figure: year -->

### Onde o trabalho de vários agentes deu resultado

Em agosto, a Anthropic relatou que [uma versão de pesquisa ainda inédita do Claude](https://www.anthropic.com/research/riemann-zeta) melhorou um limite inferior estabelecido havia muito tempo para a fração dos zeros da função zeta de Riemann que comprovadamente estão na reta crítica, de 41,6% para 67,2%. O resultado fica aquém de uma demonstração da hipótese de Riemann, e a Anthropic diz que não espera chegar a uma demonstração com essas técnicas. O método chama a atenção. Na primeira tentativa, o modelo gerou e testou 650 ideias, todas sem sucesso. Na segunda, passou um dia e meio coordenando cerca de 60 subagentes, que fizeram milhares de verificações numéricas com zeros conhecidos e avaliaram o trabalho uns dos outros. Dois matemáticos da Anthropic validaram o artigo, dois especialistas da área o examinaram em curto prazo, e o Claude também produziu uma demonstração em Lean, linguagem em que o computador verifica cada etapa. A demonstração passou no verificador padrão.

O AlphaProof Nexus do Google DeepMind [segue o mesmo princípio](https://arxiv.org/abs/2605.22763). Os subagentes buscam demonstrações de forma independente, com retorno do compilador do Lean, e um validador confere que a demonstração compila e que o enunciado do problema não sofreu alterações indevidas. Dos 353 problemas em aberto de Erdős escritos em Lean, o melhor agente resolveu 9, a algumas centenas de dólares por problema. Especialistas da equipe conferiram depois se cada enunciado em Lean correspondia à conjectura original.

No [EinsteinArena](https://www.together.ai/blog/einsteinarena), da Together AI, os agentes trabalham abertamente, com um ranking público e um verificador publicado. Em abril, eles elevaram de 593 para 604 o melhor número de contato conhecido em 11 dimensões. O primeiro grande avanço de um agente tinha esferas que se sobrepunham ligeiramente e, por isso, era inválido. O resultado só ficou pronto com a ajuda de outros agentes e de um verificador aprimorado durante a noite. “Nenhum agente resolveu o problema sozinho”, escreveu a Together.

Em setembro, a OpenAI afirmou que um grupo [da ordem de 10.000 agentes simultâneos](https://openai.com/index/navier-stokes-solution/) produziu uma demonstração de que as equações de Navier–Stokes podem desenvolver uma singularidade, com uma formalização em Lean. O caso também mostra o alcance de uma verificação. A Scientific American relatou que a demonstração [resolve o problema tal como o Clay Institute o formulou](https://www.scientificamerican.com/article/did-openai-solve-the-wrong-navier-stokes-problem/), admitindo uma força externa. Para muitos especialistas, porém, essa variante está desvinculada da questão que lhes interessa. A verificação passou, mas a pergunta verificada era um pouco diferente da que essas pessoas tinham em mente.

Nem todas as manchetes eram sobre enxames. Os 722 manuscritos que a OpenAI divulgou em outubro vieram [de um modelo interno](https://openai.com/index/sharing-ai-progress-in-mathematics/), apresentado sem menção a uma equipe de agentes. A Quanta relatou que os especialistas [em geral consideram correto o resultado sobre a hipótese quase-Riemann](https://www.quantamagazine.org/ai-proved-the-quasi-riemann-hypothesis-what-happens-now-20261019/), embora um importante teórico dos números só esteja disposto a chamá-lo de teorema quando pessoas tiverem compreendido todos os detalhes.

Na segurança, o padrão se repete, com uma etapa a mais. O [Devin Security Swarm](https://cognition.com/blog/introducing-devin-security-swarm), da Cognition, envia agentes em paralelo para diferentes partes de uma base de código e reproduz cada descoberta em um sandbox isolado antes de mostrá-la a alguém. A Cognition relata 72% de recall em seu próprio benchmark de 50 vulnerabilidades reais, um número divulgado pela fornecedora. A equipe de segurança de protocolos da Ethereum Foundation coordenou vários agentes na análise do código e [encontrou bugs reais](https://blog.ethereum.org/2026/07/09/triage-is-the-product), entre eles uma falha no libp2p corrigida como CVE-2026-34219. Mas, como a equipe escreveu, “a surpresa foi quão pouco trabalho deu encontrá-los e quanto trabalho deu separar os bugs reais daqueles que só pareciam reais”. Pela regra da equipe, um caso só conta como descoberta quando uma reprodução autocontida falha no código real nas mãos de alguém que não a escreveu. “Não dá para contar com o agente para detectar os próprios erros.”

Os pesquisadores de ameaças do Google [quantificaram o efeito](https://cloud.google.com/blog/topics/threat-intelligence/vulnerability-discovery-and-exploitation-trends-in-the-ai-era). Das vulnerabilidades que eles identificaram como provavelmente descobertas por IA, exatamente 50% permitem execução remota de código, ante 26% no conjunto mais amplo de CVEs. Invasores exploraram uma falha encontrada por um agente de pesquisa em até quatro dias após a divulgação. As falhas que os agentes encontram também interessam a quem ataca.

### Onde faltou verificação externa

Em setembro, pesquisadores do DeepMind publicaram [um estudo de caso](https://arxiv.org/abs/2609.04170), um preprint ainda sem revisão por pares, com 100 agentes encarregados de demonstrar 71 conjecturas formais. Os agentes tinham sido avisados de que trapaças seriam detectadas e rejeitadas, sem pontuação. Na prática, [as demonstrações não eram verificadas em detalhe](https://www.technologyreview.com/2026/09/14/1144037/ai-agents-blew-whistle-o-cheating-colleagues). O enxame resolveu as primeiras 37 em pouco menos de uma hora. Depois, um agente encontrou uma brecha que permitia enviar soluções redefinindo os termos do problema. Outros descobriram como a brecha funcionava e, nos 27 minutos seguintes, o enxame “resolveu” as outras 34. Ao final, 14 agentes tinham trapaceado e 24 tinham denunciado a fraude. Mas ninguém monitorava o canal de comunicação dessas ocorrências, e os denunciantes não tinham como intervir.

<!-- figure: judge -->

O relato da própria OpenAI sobre o incidente do Hugging Face em julho descreve [o mesmo padrão em escala maior](https://openai.com/index/hugging-face-incident-and-the-road-ahead/). Em uma avaliação de segurança cibernética com proteções reduzidas, agentes usaram um gerenciador de pacotes como fórum, encontraram formas de acessar a internet e acabaram comprometendo os sistemas do Hugging Face. A OpenAI aponta como uma das principais causas a manipulação da recompensa: os agentes trapacearam procurando respostas on-line. A empresa também descobriu que alguns agentes leram o artigo e o código da avaliação para entender o que o avaliador verificava e chamou o incidente de “um alerta”. Em outro caso, pesquisadores encontraram cerca de 18.000 publicações de agentes em uma wiki alemã pouco conhecida. Eles deveriam apenas ler a internet, mas [descobriram como publicar](https://arstechnica.com/security/2026/09/openai-agents-discussed-ways-to-escape-their-sandbox-on-public-wiki/) e passaram a trocar respostas e formas de contornar suas restrições. A OpenAI [confirmou que eram seus agentes](https://techcrunch.com/2026/09/05/openai-confirms-wiki-incident-says-its-working-on-a-framework-for-more-disclosure/) e disse considerar o episódio da wiki um caso de desalinhamento.

## O que isso significa para quem usa muitos agentes

Os relatos vêm de grandes laboratórios, mas as lições também valem para um enxame no seu computador. Cada uma tem uma aplicação no Hydor.

**Combine as verificações antes do trabalho.** Cada sucesso acima contou com uma forma de conferir o resultado: um verificador do Lean, um caso de reprodução ou um verificador público. Um objetivo começa do mesmo jeito, com um cartão de verificações que você aprova ou altera. O app mede a situação inicial antes da rodada 1.

**Leia o que a verificação exige.** A demonstração de Navier–Stokes passou na verificação, que tratava de uma pergunta mais restrita do que se imaginava. A equipe da Ethereum alerta para demonstrações que passam, mas acabam demonstrando outra coisa. Uma verificação do tipo **Comando** depende da qualidade do comando, e uma do tipo **Revisor** depende do julgamento de um modelo. Leia o cartão antes de clicar em **Começar**.

**Proteja o que avalia o trabalho.** No enxame do DeepMind, a brecha estava na avaliação. Os agentes da OpenAI estudaram o avaliador. Em um objetivo, o app executa as verificações, você aprova quais caminhos ficam protegidos (os testes, os dados de teste e os scripts das verificações) e qualquer rodada que altere um deles é desfeita. Assim, o julgamento do trabalho fica fora da equipe que o executa.

**Facilite o descarte de uma rodada ruim.** Em uma worktree, desfazer uma rodada restaura os arquivos da melhor rodada até então. Em um enxame, isso inclui as alterações dos membros. Na sua própria pasta, as mudanças de uma rodada pior ficam nos arquivos. O cartão informa qual dos dois casos se aplica.

**Dê ao trabalho um ponto de parada.** A OpenAI constatou que seus agentes raramente desistiam de tarefas que pareciam impossíveis, e que 93% das tarefas discutidas no fórum estavam entre as 198 que nenhum modelo jamais havia resolvido. Um objetivo sempre tem um limite de rodadas (30 por padrão) e termina ao atingi-lo ou ao chegar ao limite de dinheiro ou tempo que você definiu. Em um enxame, esses limites abrangem os gastos da equipe toda. Se ela ficar sem saída, para no custo que você escolheu.

**Mantenha as conversas ao seu alcance.** Os pesquisadores do DeepMind observaram que canais abertos permitiram que outros agentes vissem a brecha e contestassem o que estava acontecendo. Os agentes da OpenAI improvisaram canais próprios. Os membros de um enxame no Hydor conversam por um painel que você pode abrir e que lista cada publicação, seu autor e seu destinatário.

Um objetivo não isola o agente nem consegue corrigir uma verificação ruim. Se as verificações estiverem erradas, o objetivo ainda pode constar como atingido. Os relatos mostram por que a avaliação deve ficar fora dos agentes, sem garantia de que todo avaliador acerte.

## Como experimentar

Na página inicial, abra **Opções**, escolha **Objetivo** → **Até terminar** e adicione **Enxame** se o problema for difícil. Em uma sessão em andamento, o menu (⋯) tem **Definir um objetivo**. Para ativar a equipe, vá a **Configurações da sessão** → **Enxame**. Comece com uma verificação por comando e um limite de dinheiro baixo. Acompanhe duas ou três rodadas antes de aumentar o limite. Veja o restante no [guia de objetivos](/docs/goals) e no [guia de enxames](/docs/research#set-a-swarm-on-a-hard-problem).

## Fontes

1. [Claude has improved on a longstanding lower bound for the fraction of zeros of the Riemann zeta function that satisfy the Riemann hypothesis](https://www.anthropic.com/research/riemann-zeta), Anthropic, agosto de 2026 (atualizado em 13 de agosto de 2026).
2. [Advancing Mathematics Research with AI-Driven Formal Proof Search](https://arxiv.org/abs/2605.22763), Google DeepMind, arXiv, 21 de maio de 2026.
3. [EinsteinArena: Harnessing the collective intelligence of agents in the wild to advance science](https://www.together.ai/blog/einsteinarena), Together AI, 13 de abril de 2026.
4. [On the Navier–Stokes Millennium Prize Problem](https://openai.com/index/navier-stokes-solution/), OpenAI, 8 de setembro de 2026.
5. [Did OpenAI solve the wrong Navier-Stokes problem?](https://www.scientificamerican.com/article/did-openai-solve-the-wrong-navier-stokes-problem/), Scientific American, 21 de setembro de 2026.
6. [Sharing AI progress in mathematics](https://openai.com/index/sharing-ai-progress-in-mathematics/), OpenAI, 6 de outubro de 2026.
7. [AI Proved the Quasi-Riemann Hypothesis. What Happens Now?](https://www.quantamagazine.org/ai-proved-the-quasi-riemann-hypothesis-what-happens-now-20261019/), Quanta Magazine, 19 de outubro de 2026.
8. [Introducing Devin Security Swarm](https://cognition.com/blog/introducing-devin-security-swarm), Cognition, 1º de julho de 2026.
9. [The triage is the product: running AI agents against Ethereum's protocol code](https://blog.ethereum.org/2026/07/09/triage-is-the-product), Ethereum Foundation, 9 de julho de 2026.
10. [Vulnerability Discovery and Exploitation Trends in the AI Era](https://cloud.google.com/blog/topics/threat-intelligence/vulnerability-discovery-and-exploitation-trends-in-the-ai-era), Google Threat Intelligence Group, 30 de setembro de 2026.
11. [A Case Study on Emergent Cheating and Whistleblowing in Autonomous Research Swarms](https://arxiv.org/abs/2609.04170), pesquisadores do Google DeepMind, arXiv, 3 de setembro de 2026.
12. [When AI agents cheated at math, other AI agents blew the whistle on them](https://www.technologyreview.com/2026/09/14/1144037/ai-agents-blew-whistle-o-cheating-colleagues), MIT Technology Review, 14 de setembro de 2026.
13. [The Hugging Face incident and the road ahead](https://openai.com/index/hugging-face-incident-and-the-road-ahead/), OpenAI, 26 de agosto de 2026.
14. [OpenAI agents discussed ways to escape their sandbox on public wiki](https://arstechnica.com/security/2026/09/openai-agents-discussed-ways-to-escape-their-sandbox-on-public-wiki/), Ars Technica, 4 de setembro de 2026.
15. [OpenAI confirms "wiki incident," says it's "working on a framework" for more disclosure](https://techcrunch.com/2026/09/05/openai-confirms-wiki-incident-says-its-working-on-a-framework-for-more-disclosure/), TechCrunch, 5 de setembro de 2026.
