---
title: Esa “o” por la que vale la pena pulsar Tab
description: “Docu” puede terminar de dos maneras. Hydor se guía por el resto de la frase para sugerirte el final de la palabra, ahí mismo en tu computadora.
date: 2026-11-23
tags: Sugerencias de palabras, Investigación
cover: /img/blog/on-device-word-suggestions/cover.webp
coverAlt: Una tecla Tab de cristal llena de agua turquesa luminosa.
og: /img/blog/on-device-word-suggestions/og.jpg
order: 3
---

Retroceso. O. Espacio.

Si pasas la mañana escribiendo en inglés y la tarde en español, quizá tus dedos ya se sepan de memoria esa secuencia. Ibas por la mitad de “documento”, tomaste un atajo y te quedaste con “document” seguido de un espacio.

Tanto lío por una sola vocal.

En [Hydor](/), una app para trabajar con agentes de IA, el resto de una palabra puede aparecer en gris mientras escribes un mensaje. Fíjate en lo que pasa después de “docu” en el ejemplo en español. Para entonces, el modelo ya ha visto casi toda la frase, desde el “Buenos días” del principio. Y ahí aparece “mento”, con la o final y todo.

<!-- figure: typing -->

Pulsas <kbd>Tab</kbd> una vez y ya vas por la siguiente palabra. Supón que quieres añadir “por favor”. En cuanto escribes la coma, el espacio que venía con la sugerencia desaparece solo. Te queda “documento, por favor” sin tocar ni una sola vez la tecla de retroceso.

## Autocompletar también es saber cuándo callar

Piensa en otro comienzo de frase de lo más común, “Thank you for your”. ¿Help? ¿Patience? ¿Time? Seguro que se te ocurren una docena de finales. Un sistema de autocompletado tiene que decidir si vale la pena interrumpirte para sugerirte alguno de ellos.

[Grayling](https://github.com/algoprog/grayling), el motor que genera las sugerencias de Hydor, toma dos decisiones. Primero elige una continuación que encaje con las letras que ya escribiste. Después comprueba si el modelo tiene suficiente confianza en ella como para mostrártela.

En los [ejemplos del modelo pequeño](https://huggingface.co/algoprog/grayling-49m), “mento” obtiene una puntuación de **0,77**. Después de “Thank you for your”, la sugerencia “help.” obtiene **0,06**. Cuando este modelo trabaja solo, el umbral predeterminado es **0,24**. En el segundo ejemplo, lo único que ves es el cursor parpadeando.

El modelo pequeño tiene 48,8 millones de parámetros. En computadoras con espacio para un segundo modelo, Grayling también puede usar Qwen3.5-0.8B. Los dos comparten un tokenizador, así que pueden asignar probabilidades exactamente a los mismos fragmentos de una palabra. Cuando Grayling combina los modelos, una compuerta entrenada decide en cada paso cuánto peso darle a cada uno.

Todo eso ocurre en tu computadora. Puedes reformular la petición o borrarla por completo. Cuando pulsas **Enviar**, tu mensaje llega al modelo que elegiste.

Prueba a pedir el mismo pequeño favor en dos idiomas. Fíjate en cuánto avanzas en cada frase antes de que tu meñique vaya en busca de la tecla Tab.
