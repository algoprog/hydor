---
title: Claude Code tiene una duda. Saliste a almorzar.
description: Con Hydor, Claude Code y Codex siguen trabajando en tu computadora. Las decisiones que te tocan a ti llegan a tu teléfono.
date: 2026-10-30
tags: Producto, Introducción
cover: /img/blog/meet-hydor/cover.webp
coverAlt: Una escultura de agua cristalina con la forma de la Ω de Hydor sobre un estanque oscuro.
og: /img/blog/meet-hydor/og.jpg
order: 5
---

A las 12:04 le pides a Claude Code que corrija un error en el proceso de pago de tu tienda y sales a almorzar.

A las 12:05 te hace una pregunta.

> ¿Puedo ejecutar todas las pruebas?

A las 13:02 vuelves y haces clic en “Sí”.

Qué almuerzo tan largo para una computadora.

Creamos Hydor para que puedas alejarte del escritorio y seguir teniendo voz y voto en lo que hacen tus agentes de IA. Es una app gratuita para Mac, Windows y Linux. Puedes usar Claude Code con tu plan de Claude, Codex con tu plan de ChatGPT o ambos con una [memoria compartida](/blog/how-hydor-remembers) para el proyecto.

Supón que le diste permiso a Claude Code para editar archivos, pero le pediste que te consultara antes de ejecutar comandos. Si tu computadora sigue activa y tienes [las notificaciones configuradas en el teléfono](/docs/remote-access), la pregunta te llega mientras haces fila para comprar un sándwich.

<!-- figure: phone -->

Abres la sesión para ver qué cambió. ¿El agente corrigió el problema con el pago o se limitó a eliminar la prueba que detectó el error? Puedes leer las líneas exactas que editó. Si la solución te convence, dale permiso para ejecutar las pruebas. Si algo te parece raro, escríbele desde esa misma pantalla.

## ¿Qué pasa si cierras la pestaña?

Ciérrala en cuanto des permiso para ejecutar las pruebas. Ya están en marcha en la computadora que dejaste en tu escritorio. Si pierdes la señal de camino a casa, las pruebas siguen su curso.

La clave está en qué programa mantiene al agente en marcha. Hydor inicia un pequeño programa independiente para cada [sesión activa](/docs/how-it-works#how-a-session-runs). Ese programa, llamado runner, mantiene abiertos los canales de entrada y salida del agente. Claude Code le envía un flujo de eventos en formato JSON. Codex se comunica a través de `codex app-server`. Gracias a una conexión WebSocket, puedes seguir en vivo desde el navegador lo que está pasando.

Lo interesante viene cuando recuperas la señal. En la transcripción del agente puedes leer qué cambió, pero quizá falten en el archivo un comando que sigue en marcha o una pregunta que espera tu aprobación. Hydor completa lo que falta con el flujo de eventos en vivo. Incluso si el servidor de Hydor se reinicia, puede volver a conectarse al runner y reproducir los eventos que se perdió.

Para cuando vuelvas a sentarte, quizá ya tengas una solución lista para revisar.

Para probar Hydor, elige una tarea que suelas dejar para después del almuerzo. Ponla en marcha justo antes de salir.
