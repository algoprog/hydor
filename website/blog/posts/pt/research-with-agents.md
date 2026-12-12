---
title: E se o revisor 2 trabalhasse para você?
description: Antes de colocar aquele número no resumo do artigo, dê a um agente de IA independente a chance de fazê-lo desaparecer.
date: 2026-11-26
tags: Pesquisa, Experimentos, Avaliações
cover: /img/blog/research-with-agents/cover.webp
coverAlt: Fileiras de luzes turquesa ondulam na água escura atrás de um quadrado luminoso.
og: /img/blog/research-with-agents/og.jpg
order: 1
---

Você quer pegar o último trem de Paris para Lyon. O buscador mostra o último trem de Lyon para Paris. Todas as palavras que você digitou estão lá na página.

Agora imagine que você está treinando esse buscador. Para aprender, ele precisa de exemplos de respostas erradas. O jeito mais fácil é pegar as respostas a outras perguntas do mesmo lote de treinamento. Os horários de uma balsa para Creta já servem.

Uma busca por palavras-chave com o BM25 pode encontrar um erro muito melhor. Aquele trem no sentido contrário é um **exemplo negativo difícil**. Para distinguir esse resultado da resposta certa, o modelo precisa aprender a diferença que fazem o “de” e o “para”.

Neste experimento fictício, a segunda abordagem leva a melhor por 0,019 em nDCG@10, uma medida da qualidade dos dez primeiros resultados. Você já está com o resumo do artigo aberto em outra aba.

Antes de colar o número ali, dê uma olhada no botão abaixo das [duas execuções no Hydor](/docs/experiments#compare-runs). Está escrito **Tentar derrubar**.

O Hydor entrega uma cópia do seu código a um agente de IA que não participou de nenhuma das duas execuções. O agente faz seus próprios experimentos para ver o que mais poderia explicar o ganho. O que você verificaria primeiro?

<!-- figure: break -->

Com cinco novas sementes aleatórias, o ganho médio é de +0,018. Outra forma de calcular a pontuação dá o mesmo resultado. Aí alguém pergunta quantas taxas de aprendizado você testou no modelo de referência.

Só a taxa padrão. Dê ao modelo de referência a mesma chance de encontrar uma boa taxa de aprendizado e a diferença cai para **+0,006**.

Então é esse número menor que vai para o resumo?

## O experimento que você ainda não fez

Deixe o espaço em branco. Com as cinco novas sementes, você repetiu a comparação original. O +0,018 indica o ganho médio em relação a um modelo de referência que ficou preso à taxa de aprendizado padrão. Diz pouco sobre a frequência com que o novo método ganha depois que você ajusta essa taxa.

Este é o experimento que vale pôr na fila hoje à noite. Dê aos dois métodos o mesmo orçamento para ajustar os hiperparâmetros. Use os dados de desenvolvimento para escolher uma taxa de aprendizado para cada método. Daí em diante, não mexa mais nessas taxas. Treine os dois métodos com o mesmo conjunto de novas sementes e, para cada semente, calcule a diferença entre os dois resultados. O ganho aparece de forma consistente ou foi um golpe de sorte em uma única execução que puxou a média para cima?

É aí que uma [avaliação lacrada](/docs/experiments#evaluations-keeping-score-the-same-way) faz diferença. O próprio Hydor executa o comando de avaliação e se recusa a dar uma pontuação se algum arquivo protegido tiver mudado. Os agentes podem usar o resultado nos dados de desenvolvimento para orientar o trabalho. Só você pode executar o teste final com os dados reservados para ele.

Experimente com duas execuções suas no Hydor. Comece pela afirmação que você menos gostaria que o revisor 2 questionasse.
