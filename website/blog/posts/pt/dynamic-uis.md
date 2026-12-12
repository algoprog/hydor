---
title: UIs dinâmicas: respostas para ler e usar
description: Compare robôs aspiradores, ajuste uma receita ou crie gráficos com seus dados. O Hydor escolhe entre 232 cartões interativos enquanto o agente responde.
date: 2026-11-07
tags: Produto, Design
cover: /img/blog/dynamic-uis/cover.webp
coverAlt: Uma corrente de água turquesa luminosa atravessa um piso escuro e espelhado e preenche formas de vidro transparente. As barras de um gráfico, um marcador de mapa, um anel e uma pequena grade retêm a água em alturas diferentes.
og: /img/blog/dynamic-uis/og.jpg
order: 2
---

Pergunte a um chatbot qual robô aspirador comprar e você recebe uma redação. O preço está no segundo parágrafo, a autonomia da bateria no quarto. Você precisa ler até o fim para descobrir qual modelo ele recomenda. O que você queria era uma tabela, alguns números e uma decisão.

Uma viagem pede um mapa e um roteiro dia a dia. Uma receita precisa indicar as quantidades e o tempo de cada etapa. Ao estudar para uma prova, talvez você queira responder a algumas perguntas. Na janela de um chat, é fácil dar o mesmo formato às três coisas. Tudo vira uma coluna de texto.

O Hydor coloca os robôs aspiradores lado a lado e destaca o melhor valor de cada linha. Para uma viagem, você recebe um mapa com marcadores numerados. Mude o número de porções de uma receita e as quantidades se ajustam. Você pode resolver exercícios na própria resposta. Chamamos essas interfaces de UIs de resposta. O Hydor tem 232 delas, que começam a se preencher enquanto o agente escreve.

As imagens e os vídeos foram capturados no Hydor em modo escuro, com a galeria do app e uma conta de demonstração com sessões fictícias.

## Uma pergunta, duas respostas

Veja a pergunta sobre robôs aspiradores respondida duas vezes, com os mesmos fatos. Primeiro, em texto simples, como você recebe quando pede esse formato nas suas diretrizes. Depois, no formato habitual.

<!-- figure: versus -->

A segunda resposta traz as mesmas informações. O que muda é o trabalho que sobra para você. Em texto simples, é preciso ler todas as células da tabela para achar o melhor valor de cada linha. No cartão, os melhores valores vêm destacados e a recomendação ganha uma coluna própria.

Mais abaixo, fora do trecho exibido, isso acontece outras duas vezes. Os quatro números mais importantes viram blocos grandes, fáceis de ler de relance. Os custos de uso, que ocupavam um parágrafo com nove valores em dólares, viram três barras.

A primeira frase faz o mais importante. Ela diz qual robô aspirador comprar e por quê. O agente explica a recomendação, o raciocínio e as ressalvas com as próprias palavras. As respostas curtas, as conversas e as alterações de código ficam em texto. O cartão serve para a parte da resposta que você teria de organizar mentalmente.

## Como o cartão aparece na resposta

Em vez de escrever uma página da web, o agente escreve o nome de uma UI e os dados para preenchê-la em um bloco curto da resposta:

````text
```ui comparison
{"title": "Robot vacuums under $500",
 "items": [{"name": "Roomi S5", "subtitle": "Self-emptying", "badge": "Pick"}, …],
 "rows": [{"label": "Price", "values": [429, 349, 499], "prefix": "$", "best": "low"}, …],
 "winner": 0}
```
````

O app faz o resto. Como já sabe desenhar uma comparação, basta que o bloco diga o que está sendo comparado. O cartão aparece assim que chegam os primeiros valores e vai se preenchendo à medida que o restante chega. Você já pode ler a previsão de hoje enquanto o agente ainda escreve a do fim da semana.

<!-- figure: stream -->

O agente preenche uma interface pronta. Essa escolha tem três vantagens.

- **Velocidade.** Um cartão exige poucos dados. Na galeria do app, os exemplos têm mediana de cerca de 1.200 caracteres, o que leva poucos segundos para escrever. Uma página de HTML, estilos e scripts para o mesmo cartão seria várias vezes maior, e você teria de esperar que ela chegasse inteira.
- **A mesma aparência sempre.** Uma comparação aparece do mesmo jeito, seja com dados escritos pelo Claude Code, pelo Codex ou por um modelo no seu computador. Ela segue o tema claro ou escuro do app e cabe na tela do celular. Você só precisa aprender uma vez onde fica cada coisa.
- **O texto do modelo dispensa execução.** O código do próprio app desenha o cartão a partir dos dados. O app apenas lê o bloco.

Descrever os 232 cartões logo de saída deixaria menos espaço para o seu trabalho. Em uma única busca, o agente pode pedir cartões pelo nome ou descrever o que precisa, como “lugares para comer no mapa” e “lista do que levar na mala”. O Hydor combina os rankings por palavras e por significado, como faz para [encontrar suas notas de memória](/blog/how-hydor-remembers#how-notes-are-found). Para cada consulta, ele retorna até oito cartões e inclui o formato dos dados e um exemplo para cada um dos dois primeiros.

## 232 UIs para quase todo tipo de pergunta

<div class="stats"><div class="stat"><b data-count-to="232">232</b><span>UIs de resposta</span></div><div class="stat"><b data-count-to="15">15</b><span>grupos, de receitas a código</span></div><div class="stat"><b data-count-to="1">1</b><span>busca para encontrar as UIs certas</span></div></div>

Elas cobrem resumos, comparações e decisões, compras, lugares e viagens, alimentação e exercícios físicos, tempo e planejamento, trabalho e negócios, números e gráficos, dinheiro, aprendizado, ciência e astronomia, mídia e eventos, pessoas e esportes, escrita e código. Veja cinco delas com o tipo de pedido que leva o agente a usá-las:

<!-- figure: kinds -->

Uma resposta pode trazer várias UIs, uma para cada parte. No caso de uma viagem, pode ser o roteiro, a previsão do tempo e a lista do que levar. Você também pode pedir diretamente: “compare os itens em uma tabela”, “coloque os lugares no mapa”, “faça um quiz comigo sobre isso”, “marque no meu texto o que preciso corrigir”.

Quando o cartão cita algo que você talvez queira abrir, como um lugar, um produto, um artigo ou um livro, o nome leva à página correspondente. O pequeno ↗ ao lado indica o link também no celular.

## Cartões interativos

Quando uma tabela em texto chega ao chat, ela já está pronta e estática. Para mudar a ordem, você precisa pedir de novo, esperar de novo e pagar pelos tokens de novo. Um cartão continua funcionando depois de chegar.

<!-- figure: use -->

Ordene e filtre uma tabela. Alterne de um gráfico para os números por trás dele. Marque os itens de uma lista, inicie os temporizadores de uma receita ou vire cartões de estudo. Arraste os pesos de uma decisão para ver a classificação mudar, ou ajuste os controles de um gráfico até a curva se encaixar. Nada disso volta para o modelo. As mudanças acontecem na página, na hora, e o que você marcou ou respondeu fica lá quando você volta à conversa naquele dispositivo.

Alguns cartões respondem ao agente por você. Escolha uma opção e clique em **Enviar minha escolha** para mandá-la como sua próxima mensagem, como se você a tivesse digitado. Um quiz envia sua pontuação, os exercícios enviam seus resultados e, no fim de uma resposta, **Acompanhamentos** traz em botões as perguntas que você talvez queira fazer a seguir.

Alguns cartões vão além:

- **Exercícios práticos** conferem na hora o que você digitou, aceitando números dentro de uma margem ou palavras sem distinguir maiúsculas de minúsculas. Eles dão uma dica por vez e depois mostram a resolução.
- **Um ambiente para testar código** roda JavaScript, Python ou uma pequena página web ali mesmo, em um sandbox isolado do app. **Enviar meu código** entrega sua versão ao agente.
- **A execução de um programa passo a passo** mostra a linha atual, as variáveis e o que já saiu na tela. Ela também pode pedir que você preveja a saída antes de mostrá-la.
- **Uma checagem de fatos** examina as afirmações uma a uma, com um veredito, as evidências favoráveis e contrárias e as fontes de cada uma.
- **Texto anotado** marca trechos do que você escreveu. Toque em um trecho para ler a nota e a alteração sugerida, depois alterne entre a versão original e a corrigida.

## Cartões que leem seus dados

Um cartão pode buscar os números onde eles já estão. Tabelas, gráficos, indicadores, rankings, histogramas e mapas com valores podem ler dados de uma das suas [planilhas](/docs/library#spreadsheets) ou de um arquivo CSV ou JSON na pasta da conversa. O próprio cartão pode somar, agrupar, filtrar e ordenar os dados. O agente só escreve onde encontrá-los e o que mostrar. Assim, ninguém precisa digitar os números de novo.

Uma linha abaixo do cartão mostra de onde vieram os números e quando foram lidos. **Ler de novo** repete a leitura, e o cartão se atualiza quando você salva a planilha.

## Como guardar os cartões que interessam

Passe o ponteiro sobre um cartão ou chegue até ele pelo teclado. Uma pequena barra aparece no canto com **Mostrar os dados**, **Copiar como texto** e **Tela cheia**. Abra **…** e escolha **Salvar como imagem** para obter um PNG que você pode usar em um slide ou em uma mensagem. **Fixar em um painel** guarda uma cópia em um dos seus [painéis](/docs/library#boards), ao lado de outros cartões.

![Um painel chamado A loja nesta semana. Quatro blocos mostram receita, pedidos, conversão e devoluções da semana. Há também um gráfico de vendas por dia fixado a partir de uma sessão e uma previsão do tempo. Dois cartões indicam quando foram atualizados e quanto custou a atualização.](/img/app-boards.webp "Um painel de cartões fixados a partir de respostas. Os números e a previsão se mantêm atualizados.")

Escolha **Manter atualizado…** em um cartão fixado e o Hydor mostra o custo aproximado de uma atualização. Um agente pode repetir a pergunta a cada hora, dia ou semana para manter em dia os números da semana ou a previsão. Abaixo de uma resposta com cartões, **Fazer isto de novo…** transforma o pedido em um [app](/docs/apps) que responde com esses cartões ou em uma tarefa agendada.

Como o próprio app desenha os cartões, eles se ajustam a qualquer tela, inclusive à do celular:

<!-- figure: phone -->

## Quando nenhum cartão serve

Algumas ideias não cabem em uma UI pronta, e nem todas precisam de uma. Os agentes também escrevem fórmulas que aparecem como em um livro didático e diagramas, como fluxogramas, sequências, linhas do tempo e mapas mentais, nas cores do app. Quando precisam de algo específico, criam uma pequena figura ou ferramenta que roda dentro da resposta. Pode ser um gráfico, uma calculadora ou uma simulação com controles deslizantes. Essa ferramenta é uma página escrita pelo modelo e roda isolada do app e dos seus arquivos.

![Uma resposta que explica como o BM25 pontua um documento. A fórmula aparece como em um livro didático, com um fluxograma da busca, da consulta aos dez primeiros resultados, e uma pequena figura com um controle deslizante abaixo.](/img/blog/dynamic-uis/more-maths.webp "Uma fórmula, um diagrama e uma pequena figura interativa na mesma resposta. O controle deslizante move a curva.")

## O restante da sessão

As respostas são metade da sessão. A outra metade é o trabalho, que você pode acompanhar enquanto acontece.

<!-- figure: session -->

O mesmo cuidado vale para a leitura do que o agente produziu:

<!-- figure: more -->

- **Os documentos abrem ao lado da conversa.** Em uma tela larga, quando um turno cria ou altera um único documento, como um relatório, uma planilha ou uma página, ele abre ao lado da conversa enquanto o agente escreve. Se você o fechar, ele só reabre quando o agente voltar a escrever nele.
- **O zoom se aplica à conversa.** Use <kbd>Ctrl</kbd> com <kbd>+</kbd> e <kbd>−</kbd> (<kbd>⌘</kbd> no Mac), ou faça um gesto de pinça no trackpad. O texto, o código, os cartões e as imagens ficam maiores ou menores, de 67% a 200%, sem alterar a barra lateral nem a caixa de mensagens.
- **Tabelas, código e diagramas abrem em tela cheia.** Você também pode ajustar o zoom e arrastar para navegar nessa visualização.
- **Cada alteração tem um diff.** Abaixo da resposta, o app lista os arquivos modificados naquele turno e mostra quantas linhas foram adicionadas ou removidas. Clique em um arquivo para ver exatamente o que mudou.

## Como experimentar

Pressione <kbd>Ctrl</kbd> <kbd>K</kbd> e digite **UIs de resposta** para ver um exemplo de cada cartão. Aperte o botão de reprodução para ver o cartão se preencher como em uma resposta. Outro botão mostra os dados usados.

Depois, basta perguntar. Você pode escrever a pergunta sem citar o nome de nenhum cartão, e a resposta toma a forma adequada. Se preferir texto simples, peça na própria mensagem ou registre essa preferência nas suas [diretrizes](/docs/guidelines) para todos os agentes seguirem.

O [guia de sessões](/docs/sessions#answer-uis-cards-charts-and-maps-in-replies) descreve tudo o que um cartão pode fazer. Se você chegou agora, comece por [Conheça o Hydor](/blog/meet-hydor). O nome Hydor vem da palavra grega para água, que assume a forma do recipiente. Uma resposta deveria fazer o mesmo.
