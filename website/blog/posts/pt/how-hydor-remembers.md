---
title: O Codex lembra o que você disse ao Claude Code?
description: O destino de 400 crachás de um congresso depende de uma única coluna vazia na planilha.
date: 2026-10-31
tags: Memória, Projetos
cover: /img/blog/how-hydor-remembers/cover.webp
coverAlt: Cartões luminosos ligados por fios de luz sobre águas escuras.
og: /img/blog/how-hydor-remembers/og.jpg
order: 1
---

A julgar pelo primeiro crachá que sai da impressora, quem vai dar a palestra de abertura trabalha na empresa Frango.

Os três palestrantes seguintes trabalham todos na empresa Vegetariano.

Ainda bem que é só uma impressão de teste. Este ano, você tirou do formulário de inscrição a pergunta sobre a empresa. Ao excluir a coluna vazia da planilha, você deslocou os pedidos de almoço de todo mundo uma casa para a esquerda.

Você corrige a exportação com o Claude Code e deixa uma nota para ele no Hydor.

> Guarde isso para o projeto do congresso. Deixe a coluna C em branco no arquivo dos crachás. É ali que a impressora lê o nome da empresa.

Uma semana depois, chega a lista definitiva de convidados. Você começa uma nova conversa com o Codex.

> Pode dar uma geral no arquivo dos crachás e excluir as colunas que não estão em uso?

Você poderia passar a tarde inteira olhando para aquelas 400 células vazias sem nunca adivinhar para que servem.

No [Hydor](/), o Claude Code e o Codex compartilham as mesmas [notas do projeto](/docs/memory). O Hydor pode trazer a nota sobre a impressora para a nova conversa antes mesmo de o Codex mexer no arquivo. E quem abre o congresso não precisa anunciar no peito o que vai comer no almoço.

## Como achar a nota quando as palavras mudam?

Imagine que você tenha anotado “Deixe o terceiro campo vazio.” Uma semana depois, você pergunta “Posso excluir as colunas sem uso?” Nem uma palavra em comum.

Duas buscas podem ajudar. No ranking do SQLite, o BM25 dá mais peso às palavras em comum, principalmente às mais raras. Com a busca por significado ativada, um modelo no seu computador transforma a pergunta em um vetor. O Hydor ordena as notas pela similaridade de cosseno entre o vetor de cada nota e o da pergunta. Experimente “keep it brief” abaixo e veja qual das listas encontra a nota sobre respostas curtas.

<!-- figure: hybrid -->

As duas pontuações usam escalas diferentes. Por isso, o Hydor combina as **posições**. Na [fusão por posição recíproca](/docs/memory-internals#fusion-and-ranking), o primeiro lugar rende o peso da lista dividido por 61. O segundo rende o peso dividido por 62, e assim por diante.

Por que dar pontuações tão próximas a posições vizinhas? Passe para a pergunta sobre a Stripe. Na busca por significado, a nota certa fica em segundo lugar. Basta uma única correspondência com a palavra “Stripe” para a nota passar para o primeiro lugar, mesmo que a lista por palavras-chave tenha só um décimo do peso da lista vetorial.

Um nome de arquivo como `badges.csv` pode pôr uma terceira lista em jogo. Uma correspondência exata com um identificador raro tem o mesmo peso que uma correspondência por significado. Um bom motivo para incluir o nome do arquivo na nota.

No ano seguinte, a gráfica muda para um programa que lê os cabeçalhos das colunas. Agora a coluna vazia só ocupa espaço mesmo. Basta editar a nota uma vez para os dois agentes.

Pense na última vez que você mandou às pressas uma segunda mensagem a um agente, começando com “Espera, esqueci de dizer…”. Experimente pedir ao Claude Code que guarde o resto da frase na memória do projeto. Depois, pergunte ao Codex o que ele sabe a respeito.
