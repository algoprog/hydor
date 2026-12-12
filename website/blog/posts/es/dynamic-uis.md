---
title: Lo mejor de una receta de la IA es el botón “+”
description: Ibas a cocinar para cuatro. Vienen dos más y apenas llevas media cebolla picada.
date: 2026-11-07
tags: Producto, Diseño
cover: /img/blog/dynamic-uis/cover.webp
coverAlt: El agua turquesa llena un gráfico, un marcador de mapa y una cuadrícula de cristal.
og: /img/blog/dynamic-uis/og.jpg
order: 2
---

En la encimera de la cocina se ilumina tu teléfono. Te escribe una amiga.

> ¿Podemos llevar a los gemelos?

Desbloqueas el teléfono con el único dedo que no huele a cebolla, le dices que sí y cuentas los huevos que quedan en el refrigerador.

Hace un rato le pediste a tu agente de IA una receta de shakshuka. En [Hydor](/) te llega en una tarjeta dentro de la conversación. Tocas dos veces el signo más y ya tienes la lista de ingredientes para seis. De seis huevos pasas a nueve. De una cebolla, a una y media. Hay huevos suficientes. Vas a necesitar la otra cebolla.

<!-- figure: use -->

En cuanto echas los pimientos a la sartén, activas el temporizador de ocho minutos que aparece junto al primer paso. Ahora cocinas una vez y media la cantidad original. Las cebollas siguen teniendo sus ocho minutos.

## ¿Qué pasa cuando tocas el botón +?

El agente le pide una tarjeta de receta a la herramienta `find_ui` de Hydor. Recibe un esquema y un ejemplo. Su tarea es rellenar los datos. Esta es una versión abreviada del JSON que incluye en la respuesta.

```json
{
  "servings": 4,
  "ingredients": [{ "item": "eggs", "amount": 6 }]
}
```

Hydor puede empezar a dibujar la tarjeta a medida que llegan los datos. El código que la hace funcionar viene con la app. Con cada toque, la tarjeta vuelve a calcular las cantidades a partir de la receta original. Seis porciones divididas entre cuatro dan un factor de 1,5. Si vuelves a cuatro, recuperas las cantidades originales, aunque la tarjeta haya redondeado alguna fracción por el camino. Puedes tocar el botón cuantas veces quieras sin hacer una sola llamada al modelo.

Fíjate bien en el cuarto paso de la grabación. Dice que hagas **seis huecos** en la salsa. Incluso cuando tienes nueve huevos.

Ese seis está escondido en una frase. La tarjeta ajusta las cantidades de la lista de ingredientes y deja intactas las instrucciones. Quien cocina sabe qué otras cifras habría que cambiar. Ahora quizá tengas otra pregunta para el agente. “¿Caben los nueve en una sartén de 10 pulgadas?”

Cuando diseñamos una tarjeta, detrás de cada control hay una misma pregunta. **¿Qué te gustaría tener a mano ahora?**

Si comparas apartamentos, quizá sea un control deslizante. Dale un poco más de peso al trayecto al trabajo y fíjate en qué apartamento queda primero. Si estás aprendiendo griego, quizá sea un botón que oculte la traducción hasta que intentes adivinarla. Hydor también puede incluir esos controles en la respuesta.

Haz la prueba con lo que tengas en casa. Pide una cena que puedas preparar en una sola sartén, con un temporizador para cada paso que lo necesite. Deja un poco de espacio en la sartén.
