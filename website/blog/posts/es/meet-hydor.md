---
title: Conoce Hydor: un hogar para tus agentes de IA
description: Usa Claude Code y Codex con los planes que ya tienes. Comparte notas del proyecto entre agentes y sigue su trabajo desde tu teléfono.
date: 2026-10-30
tags: Producto, Introducción
cover: /img/blog/meet-hydor/cover.webp
coverAlt: La Ω de Hydor, formada por agua transparente, sobre un estanque oscuro.
og: /img/blog/meet-hydor/og.jpg
order: 5
---

Tienes Claude Code abierto en una terminal, Codex en otra y la conversación en la que explicaste el proyecto en una pestaña del navegador. Cambiar de agente te lleva un segundo. Después tienes que volver a explicar el proyecto desde cero.

Hydor los reúne en un solo lugar. Usa Claude Code con tu plan de Claude, Codex con tu plan de ChatGPT u otro modelo con tu propia clave. Los agentes comparten una misma memoria, te piden permiso en el mismo lugar y están a tu alcance desde el teléfono. Hydor es gratuito y de código abierto. Funciona en una Mac, una PC con Windows, una computadora con Linux o un servidor que alquiles.

El nombre viene de ὕδωρ, que significa “agua” en griego antiguo. El agua adopta la forma del recipiente que la contiene. Es lo que ves en la Ω del logotipo.

## Un hogar para muchos agentes

Un agente es un programa que trabaja en una tarea por ti: lee y escribe archivos, ejecuta comandos, busca en la web y te cuenta lo que hizo. Hydor ejecuta varios tipos, uno junto a otro:

- **Claude Code y Codex**, los programas oficiales, con los planes que ya pagas. Inicia sesión con un plan de Claude (Pro, Max o Team) o un plan de ChatGPT (Plus, Pro, Business o Enterprise), y Hydor los ejecuta con ese plan.
- **Otros agentes**, como Gemini CLI, y cualquiera que use Agent Client Protocol, una forma común de comunicación entre apps y agentes de programación: OpenCode, Qwen Code, Goose, Kimi CLI y Auggie.
- **Custom**, el agente propio de Hydor, que le da a cualquier modelo las mismas herramientas: a través de OpenRouter, de Ollama o de vLLM en tu propia tarjeta gráfica.

Cada conversación con un agente es una sesión, y eliges el agente y el modelo cuando empiezas una. Más adelante puedes pasar la conversación a otro agente. Tu forma de trabajar no cambia cuando cambia el agente.

<!-- figure: home -->

## Una solicitud, de principio a fin

“Las pruebas del proceso de pago fallan desde el cambio de ayer. Averigua por qué y corrige el error.”

Esa es la solicitud de la demostración que aparece a continuación. Antes de que el agente empiece, Hydor le pasa las notas del proyecto que necesita, entre ellas las instrucciones para ejecutar las pruebas. Puedes seguir al agente hasta el archivo `total.ts` y ver exactamente qué líneas cambió. En este caso necesita tu permiso para ejecutar todas las pruebas. La tarjeta te da a elegir entre **Permitir**, **Permitir siempre** y **Rechazar**. Puedes añadir una nota mientras trabaja o volver a cualquier mensaje e intentarlo de nuevo, con los archivos incluidos.

La respuesta explica el error. Hay que aplicar el descuento antes de calcular el impuesto. Un gráfico muestra cómo desaparecen los dos fallos. Hydor guarda en tu proyecto la conversación, el diff y lo que aprendió el agente. Si ya no estás en tu escritorio, el resultado te llega al teléfono.

<!-- figure: request -->

![Una sesión que corrige pruebas fallidas del proceso de pago: sus pasos en palabras sencillas, un archivo editado con el recuento de sus cambios y una tarjeta que pide permiso para ejecutar el conjunto de pruebas con Permitir, Permitir siempre y Rechazar.](/img/app-session.webp "Una sesión real en Hydor: los pasos, un archivo editado y la tarjeta que pide permiso antes de ejecutar un comando.")

## Una memoria para todos los agentes

Dile a un agente que sigues una dieta vegetariana. Dile también que tu tienda usa Stripe. El primer dato importa cuando planeas un viaje. El segundo corresponde a la tienda. Hydor guarda un perfil personal y notas separadas para cada proyecto. Todos los agentes los comparten. Para elegir las notas que encajan con cada solicitud, Hydor busca por palabras y por significado.

Puedes ver, editar o deshacer cada nota. La búsqueda por significado se ejecuta en tu propia computadora, y las notas se quedan allí. Tus pautas funcionan igual: las escribes una vez y todos los agentes las siguen.

[Cómo recuerda Hydor](/blog/how-hydor-remembers) explica los detalles: cómo se escriben las notas, cómo se encuentran y qué recibe un agente. La [guía de Memoria](/docs/memory) explica la configuración.

## Ayuda con todo, no solo con código

Si programas, tienes una terminal junto al agente, tus archivos, Git y un diff de cada cambio. Puedes usar Hydor sin saber programar. Empieza una sesión como Investigador, Redactor, Tutor, Planificador o Analista y pide lo que necesitas con palabras sencillas. El agente busca y lee en la web, cita las páginas que usó y te entrega una hoja de cálculo o un documento si lo necesitas.

Algunas cosas que conviene conocer:

- **Respuestas en forma de tarjetas.** Cuando una tarjeta resulta más clara que un párrafo, recibes una: gráficos, mapas, tablas, cuestionarios y pequeñas herramientas, de 232 tipos. Fija las que quieras conservar en un **tablero**, y un agente puede mantener cada una actualizada según una programación. [UI dinámicas](/blog/dynamic-uis) las muestra en acción.
- **Apps.** Para tareas frecuentes, como planear un viaje, comparar productos o preparar un cuestionario, una app te hace unas preguntas y abre la respuesta en una vista propia, con mapas, gráficos e imágenes. Hydor incluye 45 apps listas para usar. Describe una tarea tuya y un agente te mostrará un boceto de una app para hacerla. Puedes modificar el boceto antes de que el agente empiece a crear la app.
- **Documentos que conservas.** Páginas, diapositivas, documentos, hojas de cálculo y LaTeX, editados directamente en la app y exportados a PDF, Word, PowerPoint o Excel. Las imágenes, los videos, la música y las voces en off creados con IA también se guardan en el proyecto.
- **Investigación en profundidad.** Rondas de búsqueda y lectura que terminan en un informe con sus fuentes.
- **Un navegador que puedes observar.** Los agentes pueden trabajar en un navegador mientras observas, y puedes tomar el control para iniciar sesión o pagar. En las apps de escritorio, Hydor tiene su propio navegador, con pestañas y un bloqueador de anuncios.

<!-- figure: tour -->

Cada pestaña de arriba es una captura real de la app con el tema oscuro. La [guía](/docs/) tiene una página para cada parte.

## Trabajo que se ejecuta por sí solo

Un agente no tiene que esperar a que abras la app.

Una **tarea programada** puede ejecutarse una sola vez, a intervalos regulares o cuando algo cambia. Un monitor puede revisar una página, un feed, un valor, una carpeta, la salida de un comando o una bandeja de entrada sin gastar tokens del modelo. El agente solo se activa si hay algún cambio. Un webhook también puede activar una tarea. Si tu computadora estaba apagada, Hydor ejecuta la tarea en cuanto puede. [La guía de Tareas](/docs/tasks) explica las opciones.

Con un **objetivo**, el agente sigue trabajando a lo largo de varias rondas. Primero acuerdas con él las comprobaciones. Según la comprobación, un comando debe ejecutarse correctamente, una métrica debe alcanzar cierto valor, un revisor debe confirmar una afirmación o tú debes aprobar el resultado. Hydor ejecuta las comprobaciones después de cada ronda. Tú fijas los límites de tiempo, costo y número de rondas (30 de forma predeterminada). La [guía de objetivos](/docs/goals) explica cómo configurarlos y [Objetivos y enjambres](/blog/goals-and-swarms) muestra cómo un equipo de agentes puede trabajar para alcanzar un mismo objetivo.

Para quienes investigan, los **Experimentos** son ejecuciones de entrenamiento y evaluación. Empiezan por sí solas en cuanto hay una GPU libre. Hydor guarda el código, la configuración, el registro y las métricas de cada ejecución. Tienes gráficos en tiempo real, barridos de configuración y una tabla de resultados con pruebas de significancia que puedes exportar en LaTeX para tu artículo. Los agentes pueden empezar y supervisar ejecuciones por ti. Consulta [Experimentos](/docs/experiments).

## En tu teléfono

Hydor funciona en cualquier navegador, incluido el de tu teléfono. Añádelo a la pantalla de inicio y se abrirá como una app, con notificaciones. Para conectarte de forma privada a través de Tailscale, ve a **Configuración → App → Usar en tu teléfono** y escanea el código QR. La guía de [acceso remoto](/docs/remote-access) explica otras formas de conectarte, como usar un túnel propio.

Las sesiones siguen en marcha cuando cierras la pestaña. Recibes una notificación cuando una sesión termina, falla o necesita tu respuesta. Si el navegador lo permite, puedes tocar **Aprobar** o **Rechazar** en la propia notificación. Una sola bandeja de entrada reúne las solicitudes de todas tus sesiones, tareas y computadoras. Puedes cambiar de computadora, hablar con un agente, escuchar sus respuestas o escribirle por Telegram, Discord o Slack.

<!-- figure: phone -->

## Palabras mientras escribes

Mientras escribes, el resto de la palabra aparece en gris después del cursor, y la siguiente palabra aún más tenue. <kbd>Tab</kbd> acepta la sugerencia. Funciona en el cuadro de mensajes, en los documentos y en las notas, en cualquier idioma en el que escribas.

Un modelo pequeño en tu computadora aprende cómo escribes y te sugiere palabras de forma local. No envía a ningún servidor las teclas que pulsas. Las sugerencias están activadas de forma predeterminada y puedes desactivarlas con un solo interruptor. En [Sugerencias de palabras que nunca salen de tu computadora](/blog/on-device-word-suggestions) te explicamos cómo funciona el modelo.

## Todo tuyo: tu computadora, tus planes, tus datos

Hydor no es un servicio en el que te registras. Es una app que se ejecuta donde tú eliges, con la IA que tú eliges.

- **Se ejecuta donde estás.** Tus sesiones, archivos, memoria y claves se guardan en la computadora que ejecuta Hydor, no en una nube de Hydor.
- **Usa lo que pagas.** Hydor en sí es gratuito. La IA que usa es tuya: un plan que ya pagas, claves de API, modelos que pagas según el uso o modelos gratuitos en tu propia computadora.
- **Las claves permanecen ocultas.** Las contraseñas y las claves se guardan en una bóveda cifrada. Los agentes las usan por su nombre, solo en los sitios que permites.
- **Sin telemetría.** Sin analítica, sin informes de fallos, sin cuenta con nosotros y sin identificador de instalación. Tus conversaciones solo van al modelo que elegiste. Las pocas conexiones adicionales que hace Hydor, como las comprobaciones de actualizaciones, las listas de precios y modelos, las descargas únicas y las búsquedas que piden tus agentes, se enumeran servidor por servidor en [Qué sale de tu computadora](/docs/privacy), junto con la forma de desactivar cada una. Para el trabajo que no debe salir de la máquina, una sesión confidencial se ejecuta con un modelo en tu computadora y no envía nada al exterior.
- **Código abierto.** Hydor está bajo la licencia GNU AGPL 3.0: puedes leer cada línea y cambiar lo que quieras, y quien comparta una versión modificada, o ejecute una para otras personas, también comparte sus cambios. El código está en [GitHub](https://github.com/algoprog/hydor).

<!-- figure: plans -->

Hydor es un proyecto independiente, sin afiliación ni respaldo de Anthropic u OpenAI. Ejecuta sus herramientas oficiales de línea de comandos, con tu propia cuenta iniciada.

## Primeros pasos

Descarga la app para [Mac, Windows o Linux](/#download). Incluye lo que necesita y se mantiene actualizada. En Windows, instala también [Git for Windows](https://git-scm.com/download/win), ya que los agentes ejecutan sus comandos en él. La [guía de instalación](/docs/install) también explica cómo usar la imagen de Docker y el instalador para servidores Linux. Un breve recorrido te ayuda a configurar tus planes o modelos.

Además de tu plan, puedes traer tu historial de ChatGPT o Claude. Solicita una exportación de tus datos y añade el archivo en **Configuración → Capacidades → Memoria → Importar…**. Hydor te sugiere notas a partir de tus instrucciones personalizadas, recuerdos guardados y mensajes. Omite las respuestas y los archivos adjuntos. Tú eliges qué conservar. Consulta [cómo funciona la importación](/docs/memory#bring-in-from-other-assistants) y [cómo se compara Hydor](/compare/chatgpt-and-claude) con las dos apps.

Después mira el recorrido, de dos minutos, para ver estas partes en acción.

<!-- figure: film -->

Todo lo que hace la app se enumera en [Funciones](/docs/features), y [cómo funciona](/docs/how-it-works) explica cómo está construida. Las preguntas y los informes de errores van a [GitHub](https://github.com/algoprog/hydor/issues).
