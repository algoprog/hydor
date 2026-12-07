---
title: Conoce Hydor: un hogar para tus agentes de IA
description: Qué es Hydor, cómo es un día con él y cómo empezar: Claude Code, Codex o cualquier modelo en tu propia computadora, con los planes que ya pagas, una memoria para todos ellos y cada sesión en tu teléfono.
date: 2026-10-30
tags: Producto, Introducción
cover: /img/blog/meet-hydor/cover.webp
coverAlt: Un arco luminoso de agua transparente, con la forma de la Ω del logotipo de Hydor, se alza sobre un suelo oscuro de espejo mientras finas corrientes de luz coral, lavanda, azul, verde y ámbar fluyen hacia él.
og: /img/blog/meet-hydor/og.jpg
order: 5
---

Si usas agentes de IA todos los días, conoces la dispersión. Claude Code está en un terminal, Codex en otro y una app de chat en una pestaña del navegador. Cada uno tiene su propia memoria, o ninguna, así que tienes que volver a explicarte cada vez. Cada uno funciona con su propia suscripción. Y cuando te alejas del escritorio, el trabajo se detiene o continúa donde no puedes verlo.

Hydor les da un mismo hogar. Es gratuito y de código abierto, y funciona en tu propia computadora: una Mac, una PC con Windows, una máquina con Linux o un servidor que alquilas. Ejecuta los agentes y modelos que ya usas, con los planes y las claves que ya tienes. Después les da a todos la misma memoria, la misma forma de pedirte aprobación y la misma app en tu teléfono.

El nombre es *ὕδωρ*, “agua” en griego antiguo: adopta la forma de aquello que la contiene. La Ω del logotipo es esa agua.

## Un hogar para muchos agentes

Un agente es un programa que trabaja en una tarea por ti: lee y escribe archivos, ejecuta comandos, busca en la web y te cuenta lo que hizo. Hydor ejecuta varios tipos, uno junto a otro:

- **Claude Code y Codex**, los programas oficiales, con los planes que ya pagas. Inicia sesión con un plan de Claude (Pro, Max o Team) o un plan de ChatGPT (Plus, Pro, Business o Enterprise), y Hydor los ejecuta con ese plan.
- **Otros agentes**, como Gemini CLI, y cualquiera que use Agent Client Protocol, una forma común de comunicación entre apps y agentes de programación: OpenCode, Qwen Code, Goose, Kimi CLI y Auggie.
- **Custom**, el agente propio de Hydor, que le da a cualquier modelo las mismas herramientas: a través de OpenRouter, de Ollama o de vLLM en tu propia tarjeta gráfica.

Cada conversación con un agente es una sesión, y eliges el agente y el modelo cuando empiezas una. Más adelante puedes pasar la conversación a otro agente. Tu forma de trabajar no cambia cuando cambia el agente.

<!-- figure: home -->

## Una solicitud, de principio a fin

Así es una solicitud, con un trabajo de la propia página de inicio de Hydor como ejemplo: algunas pruebas del proceso de pago han empezado a fallar y quieres que se corrijan.

Lo escribes con palabras sencillas, como lo harías con un colega. Antes de que el agente empiece, Hydor añade las notas de la memoria relacionadas con la solicitud. Después el agente trabaja y cada paso se muestra con palabras sencillas a medida que ocurre: qué leyó, qué ejecutó y qué archivo editó, con el recuento de los cambios. Cuando quiere ejecutar un comando, una tarjeta te pide permiso primero, con **Permitir**, **Permitir siempre** y **Rechazar**. Cada cambio viene con su diff, y puedes añadir una nota mientras el agente trabaja. Si un paso va por mal camino, vuelve a cualquier mensaje e inténtalo de nuevo, incluidos los archivos.

La respuesta llega en el formato que mejor le convenga: una frase, una tabla, un gráfico o un documento. Todo se guarda en el proyecto, la carpeta a la que pertenece el trabajo, con sus sesiones, archivos y memoria juntos. Si te has alejado del escritorio, recibes una notificación en el teléfono.

<!-- figure: request -->

![Una sesión que corrige pruebas fallidas del proceso de pago: sus pasos en palabras sencillas, un archivo editado con el recuento de sus cambios y una tarjeta que pide permiso para ejecutar el conjunto de pruebas con Permitir, Permitir siempre y Rechazar.](/img/app-session.webp "Una sesión real en Hydor: los pasos, un archivo editado y la tarjeta que pide permiso antes de ejecutar un comando.")

## Una memoria para todos los agentes

La mayoría de los agentes te recuerdan a su manera, o no te recuerdan en absoluto. Hydor mantiene una memoria para todos ellos. Guarda un perfil tuyo y notas sobre tus proyectos, y cada sesión empieza con las que están relacionadas con tu solicitud, encontradas por sus palabras y por su significado. Dile a un agente que sigues una dieta vegetariana, o que los pagos de tu tienda se procesan a través de Stripe, y todos los agentes lo sabrán a partir de entonces.

Puedes ver, editar o deshacer cada nota. La búsqueda por significado se ejecuta en tu propia computadora, y las notas se quedan allí. Tus pautas funcionan igual: las escribes una vez y todos los agentes las siguen.

[Cómo recuerda Hydor](/blog/how-hydor-remembers) explica los detalles: cómo se escriben las notas, cómo se encuentran y qué recibe un agente. La [guía de Memoria](/docs/memory) explica la configuración.

## Ayuda con todo, no solo con código

Si programas, Hydor tiene lo que necesitas: un terminal junto al agente, archivos, Git y cada cambio como un diff. Pero no tienes que programar para usarlo. Empieza una sesión como Investigador, Redactor, Tutor, Planificador o Analista, y pide lo que necesitas con palabras sencillas. El agente busca y lee en la web, cita las páginas que usó y te entrega una hoja de cálculo o un documento cuando esa es la respuesta.

Algunas cosas que conviene conocer:

- **Respuestas en forma de tarjetas.** Cuando una tarjeta resulta más clara que un párrafo, recibes una: gráficos, mapas, tablas, cuestionarios y pequeñas herramientas, de 232 tipos. Fija las que quieras conservar en un **tablero**, y un agente puede mantener cada una actualizada según una programación. [UI dinámicas](/blog/dynamic-uis) las muestra en acción.
- **Apps.** Para un trabajo que haces una y otra vez, como un plan de viaje, una comparación de productos o un cuestionario, una app te hace unas preguntas y abre su respuesta en una vista propia, con mapas, gráficos e imágenes. Hydor incluye 45 apps listas para usar. También puedes describir un trabajo y un agente crea una app para él: primero un boceto, que puedes cambiar antes de que se cree nada.
- **Documentos que conservas.** Páginas, diapositivas, documentos, hojas de cálculo y LaTeX, editados directamente en la app y exportados a PDF, Word, PowerPoint o Excel. Las imágenes, los videos, la música y las voces en off creados con IA también se guardan en el proyecto.
- **Investigación en profundidad.** Rondas de búsqueda y lectura que terminan en un informe con sus fuentes.
- **Un navegador que puedes observar.** Los agentes pueden trabajar en un navegador mientras observas, y puedes tomar el control para iniciar sesión o pagar. En las apps de escritorio, Hydor tiene su propio navegador, con pestañas y un bloqueador de anuncios.

<!-- figure: tour -->

Cada pestaña de arriba es una captura real de la app con el tema oscuro. La [guía](/docs/) tiene una página para cada parte.

## Trabajo que se ejecuta por sí solo

Un agente no tiene que esperar a que abras la app.

Una **tarea programada** es una solicitud con un activador: a una hora del día, cada pocos minutos u horas, una sola vez o cuando algo cambia. Un monitor puede observar una página web, un feed, un valor, una carpeta, la salida de un comando o un correo nuevo, y lo hace sin un modelo, así que comprobar no cuesta ningún token: el agente solo se activa cuando algo ha cambiado. Un webhook también puede activar una tarea. Si la computadora estaba apagada en ese momento, la ejecución se realiza en la siguiente oportunidad. [La guía de Tareas](/docs/tasks) tiene la lista completa.

Un **objetivo** es para trabajos que requieren muchas rondas. Primero, tú y el agente acuerdan qué significa “terminado”, mediante una lista breve de comprobaciones: un comando que debe ejecutarse correctamente, una cifra que alcanzar, una frase que un revisor debe considerar verdadera o algo que solo tú puedes confirmar. Después de cada ronda, la propia app ejecuta las comprobaciones y decide si hubo avances. Que el agente diga que ha terminado no cambia nada: solo las comprobaciones pueden dar por terminado un objetivo. Tú estableces los límites: rondas (30, salvo que lo cambies), dinero y tiempo. [La guía de objetivos](/docs/goals) explica cómo, y ante un problema difícil un objetivo puede dirigir todo un enjambre de agentes: [Objetivos y enjambres](/blog/goals-and-swarms) explica cómo y qué muestran los informes de este año sobre enjambres de agentes.

Para quienes investigan, los **Experimentos** son ejecuciones de entrenamiento y evaluación que esperan a que haya una GPU libre, después se ejecutan por sí solas y se conservan: su código, configuración, registro y métricas. Tienes gráficos en tiempo real, barridos de configuración y una tabla de resultados con pruebas de significancia para tu artículo, también en LaTeX. Los agentes pueden empezar y supervisar ejecuciones por ti. Consulta [Experimentos](/docs/experiments).

## En tu teléfono

Hydor funciona desde cualquier navegador, así que funciona en tu teléfono. Añádelo a la pantalla de inicio y se abrirá como una app, con notificaciones. **Configuración → App → Usar en tu teléfono** permite acceder de forma privada a través de Tailscale y muestra un código QR para escanear; [acceso remoto](/docs/remote-access) explica otras formas, como un túnel propio.

Las sesiones siguen ejecutándose cuando cierras la pestaña. Recibes una notificación cuando una sesión termina, falla o necesita tu respuesta, y si solo requiere un sí o un no, incluye **Aprobar** y **Rechazar** directamente. Una sola bandeja de entrada muestra todo lo que espera tu respuesta, entre sesiones, tareas y máquinas. Puedes hablar con un agente y escuchar sus respuestas, y añadir tus otras computadoras para alternar entre ellas. También puedes enviar mensajes a tus agentes desde Telegram, Discord o Slack.

<!-- figure: phone -->

## Palabras mientras escribes

Mientras escribes, el resto de la palabra aparece en gris después del cursor, y la siguiente palabra aún más tenue. <kbd>Tab</kbd> acepta la sugerencia. Funciona en el cuadro de mensajes, en los documentos y en las notas, en cualquier idioma en el que escribas.

Un modelo pequeño en tu propia computadora genera las sugerencias y aprende cómo escribes. Nada de lo que escribes sale de tu computadora. Está activado desde el principio, con un interruptor para desactivarlo. [Sugerencias de palabras que nunca salen de tu computadora](/blog/on-device-word-suggestions) explica cómo se crea el modelo.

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

Descarga la app para [Mac, Windows o Linux](/#download); incluye lo que necesita y se mantiene actualizada. En Windows, instala también [Git for Windows](https://git-scm.com/download/win), ya que los agentes ejecutan sus comandos en él. También hay una imagen de Docker y un instalador para servidores Linux, y la [guía de instalación](/docs/install) tiene los detalles. Después, un breve recorrido configura los planes o modelos que quieres usar.

Si vienes de ChatGPT o Claude, conserva tu plan y trae lo que sabe de ti. Solicita la exportación de tus datos y después añade el archivo en **Configuración → Capacidades → Memoria → Importar…**. Hydor lee tus instrucciones personalizadas o tu memoria y lo que escribiste en tus chats, no las respuestas ni los archivos que adjuntaste, y propone notas. Tú eliges qué conservar. [Cómo funciona](/docs/memory#bring-in-from-other-assistants) y [cómo se compara Hydor](/compare/chatgpt-and-claude) con sus apps, con fuentes, si quieres ver en qué destaca cada una.

Después mira el recorrido, de dos minutos, para ver estas partes en acción.

<!-- figure: film -->

Todo lo que hace la app se enumera en [Funciones](/docs/features), y [cómo funciona](/docs/how-it-works) explica cómo está construida. Las preguntas y los informes de errores van a [GitHub](https://github.com/algoprog/hydor/issues).
