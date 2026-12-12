---
title: O melhor da receita da IA? O botão “+”
description: O jantar era para quatro. Agora vêm mais dois, e você só picou metade da cebola.
date: 2026-11-07
tags: Produto, Design
cover: /img/blog/dynamic-uis/cover.webp
coverAlt: Água turquesa enche um gráfico, um marcador de mapa e uma grade, todos de vidro.
og: /img/blog/dynamic-uis/og.jpg
order: 2
---

Na bancada da cozinha, a tela do celular acende. É uma mensagem de um amigo.

> Podemos levar os gêmeos?

Você desbloqueia o celular com o único dedo que não está cheirando a cebola, responde que sim e conta os ovos na geladeira.

Mais cedo, você pediu uma receita de shakshuka ao seu agente de IA. No [Hydor](/), a receita vem num cartão ali mesmo na conversa. Dois toques no “+” e a lista de ingredientes já dá conta de seis pessoas. Os seis ovos viram nove. Uma cebola vira uma e meia. Você tem ovos suficientes. Mas vai precisar da outra cebola.

<!-- figure: use -->

Assim que os pimentões caírem na frigideira, toque no timer de oito minutos ao lado da primeira etapa. Agora você faz uma receita e meia. A cebola continua com os mesmos oito minutos.

## O que acontece quando você toca no +

O agente pede um cartão de receita à ferramenta `find_ui` do Hydor. Recebe de volta um esquema e um exemplo. A parte dele é preencher os dados. Aqui vai uma versão simplificada do JSON que vem na resposta.

```json
{
  "servings": 4,
  "ingredients": [{ "item": "eggs", "amount": 6 }]
}
```

O Hydor já pode começar a exibir o cartão enquanto os dados chegam. O código que faz o cartão funcionar vem com o app. A cada toque, o cartão recalcula as quantidades a partir da receita original. Seis porções divididas por quatro dão um fator de 1,5. Volte para quatro e você recupera as quantidades originais, mesmo que o cartão tenha arredondado alguma fração no caminho. Nenhum desses toques aciona o modelo.

Repare na quarta etapa do vídeo. A receita manda abrir **seis covinhas** no molho. Mesmo com nove ovos.

Esse seis está no meio de uma frase. O cartão ajusta as quantidades na lista de ingredientes e deixa o modo de preparo como está. Quem cozinha sabe que outros números precisam mudar. Uma boa pergunta para o agente seria “Será que os nove ovos cabem numa frigideira de 10 polegadas?”

Quando criamos um cartão, há uma pergunta por trás de cada controle. **O que você gostaria de ter à mão agora?**

Se você está comparando apartamentos, talvez seja um controle deslizante. Dê um pouco mais de peso ao tempo que você leva até o trabalho e veja qual apartamento fica em primeiro. Se está aprendendo grego, talvez seja um botão que esconda a tradução até você arriscar um palpite. O Hydor também pode incluir esses controles na resposta.

Experimente com os ingredientes que você tem em casa. Peça uma receita para o jantar que dê para fazer numa frigideira só, com um timer para cada etapa que precise ser cronometrada. Deixe uma folguinha na frigideira.
