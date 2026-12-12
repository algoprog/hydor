---
title: Um simples “o” já vale um toque na tecla Tab
description: “Docu” pode seguir por dois caminhos. O Hydor usa as palavras ao redor para sugerir o resto da palavra, no seu próprio computador.
date: 2026-11-23
tags: Sugestões de palavras, Pesquisa
cover: /img/blog/on-device-word-suggestions/cover.webp
coverAlt: Uma tecla Tab de vidro cheia de água turquesa luminosa.
og: /img/blog/on-device-word-suggestions/og.jpg
order: 3
---

Backspace. O. Espaço.

Se você passa a manhã escrevendo em inglês e a tarde em espanhol, talvez seus dedos já saibam essa sequência de cor. Você estava na metade de “documento” quando pegou um atalho e acabou com “document” seguido de um espaço.

Tanto trabalho por causa de uma vogal.

No [Hydor](/), um app para trabalhar com agentes de IA, o restante da palavra pode aparecer em cinza enquanto você digita uma mensagem. Veja o que acontece depois de “docu” no exemplo em espanhol. A essa altura, o modelo já viu quase toda a frase, a começar pelo “Buenos días”. E lá vem “mento”, com direito até ao “o” no fim.

<!-- figure: typing -->

Um toque em <kbd>Tab</kbd> e você já pode passar para a próxima palavra. Digamos que queira acrescentar “por favor”. Assim que você digita a vírgula, o espaço que veio com a sugestão some de fininho. Fica “documento, por favor” sem você nem encostar no Backspace.

## Completar palavras também é saber a hora de ficar quieto

Pense em outro começo de frase bem comum, “Thank you for your”. Help? Patience? Time? Você provavelmente consegue imaginar uma dúzia de finais. O sistema de preenchimento automático precisa decidir se vale a pena interromper você para sugerir um deles.

O [Grayling](https://github.com/algoprog/grayling), o motor por trás das sugestões do Hydor, toma duas decisões. Primeiro escolhe uma continuação que combina com as letras que você digitou. Depois verifica se o modelo tem confiança suficiente para mostrá-la.

Nos [exemplos do modelo pequeno](https://huggingface.co/algoprog/grayling-49m), “mento” recebe uma pontuação de **0,77**. Depois de “Thank you for your”, o palpite “help.” recebe **0,06**. Quando esse modelo trabalha sozinho, o limite padrão para exibir uma sugestão é **0,24**. Na segunda vez, você só vê o cursor piscando.

O modelo pequeno tem 48,8 milhões de parâmetros. Em computadores com espaço para um segundo modelo, o Grayling também pode usar o Qwen3.5-0.8B. Os dois compartilham o mesmo tokenizador, por isso podem atribuir probabilidades exatamente aos mesmos pedaços de palavra. Quando o Grayling combina os dois, uma porta ajustada durante o treinamento decide, a cada passo, quanto peso dar a cada modelo.

Tudo isso acontece no seu computador. Você pode reescrever o pedido ou apagar tudo. Quando você aperta **Enviar**, a mensagem vai para o modelo que escolheu.

Experimente pedir o mesmo favorzinho em dois idiomas. Veja até onde você chega em cada frase antes de o mindinho ir atrás da tecla Tab.
