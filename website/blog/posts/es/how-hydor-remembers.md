---
title: ¿Recuerda Codex lo que le dijiste a Claude Code?
description: El destino de 400 credenciales para una conferencia depende de una columna vacía en una hoja de cálculo.
date: 2026-10-31
tags: Memoria, Proyectos
cover: /img/blog/how-hydor-remembers/cover.webp
coverAlt: Hilos de luz unen tarjetas luminosas sobre aguas oscuras.
og: /img/blog/how-hydor-remembers/og.jpg
order: 1
---

Según la primera credencial que sale de la impresora, quien da la conferencia magistral trabaja en Pollo.

Los tres ponentes que siguen trabajan en Vegetariano.

Menos mal que es una impresión de prueba. Este año quitaste del formulario de inscripción la pregunta sobre la empresa. Cuando eliminaste la columna vacía de la hoja de cálculo, el almuerzo de cada asistente se movió una columna a la izquierda.

Con ayuda de Claude Code corriges la exportación y le dejas una nota en Hydor.

> Recuerda esto para el proyecto de la conferencia. Deja en blanco la columna C del archivo de credenciales. La impresora toma de ahí el nombre de la empresa.

Una semana después llega la lista definitiva de invitados. Empiezas una nueva conversación con Codex.

> ¿Podrías ordenar el archivo de credenciales y eliminar todas las columnas que no se usen?

Podrías pasarte toda la tarde mirando esas 400 celdas vacías sin adivinar para qué sirven.

En [Hydor](/), Claude Code y Codex comparten las [notas del proyecto](/docs/memory). Hydor puede traer la nota sobre la impresora a la nueva conversación antes de que Codex toque el archivo. Y nadie tiene por qué enterarse de lo que va a almorzar quien da la conferencia magistral.

## ¿Cómo encuentras una nota si cambias las palabras?

Imagina que escribiste “Deja vacío el tercer campo.” Una semana después preguntas “¿Puedo quitar las columnas sin usar?” Las dos frases no tienen ni una sola palabra en común.

Aquí entran en juego dos búsquedas. Al ordenar los resultados, BM25 en SQLite premia las palabras que comparten la pregunta y la nota, sobre todo las poco frecuentes. Si activas la búsqueda por significado, un modelo en tu computadora convierte la pregunta en un vector. Hydor ordena las notas según la similitud coseno entre el vector de cada nota y el de la pregunta. Prueba con “keep it brief” más abajo y fíjate en qué lista aparece la nota sobre las respuestas cortas.

<!-- figure: hybrid -->

Las puntuaciones de las dos búsquedas usan escalas distintas. Por eso Hydor combina las **posiciones**. En la [fusión de rangos recíprocos](/docs/memory-internals#fusion-and-ranking), el primer puesto aporta el peso de la lista dividido entre 61, el segundo aporta ese mismo peso dividido entre 62 y así sucesivamente.

¿Por qué hay tan poca diferencia entre un puesto y el siguiente? Pasa a la pregunta sobre Stripe. En la búsqueda por significado, la nota que buscas queda en segundo lugar. Una sola coincidencia con la palabra “Stripe” basta para llevarla al primero. Y eso que el peso de la lista de resultados por palabras clave es apenas una décima parte del de la búsqueda vectorial.

Un nombre de archivo como `badges.csv` puede hacer que entre en juego una tercera lista. Una coincidencia exacta con un identificador poco frecuente tiene el mismo peso que una coincidencia por significado. Una buena razón para incluir el nombre del archivo en la nota.

Al año siguiente, la imprenta cambia de programa. El nuevo lee los encabezados de las columnas. Ahora sí que sobra esa columna vacía. Basta con editar la nota una sola vez para los dos agentes.

Piensa en la última vez que le mandaste a toda prisa un segundo mensaje a un agente. “Espera, se me olvidó decirte que…” Prueba a pedirle a Claude Code que recuerde para tu proyecto lo que venía después. Luego pregúntale a Codex qué sabe.
