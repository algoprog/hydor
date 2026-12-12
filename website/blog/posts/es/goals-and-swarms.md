---
title: Un agente de IA y su minuto de 70 segundos
description: Todas las pruebas pasan. Subir el archivo lleva diez segundos de más. ¿Qué pasa cuando Hydor le pide al agente de programación que vuelva a intentarlo?
date: 2026-11-21
tags: Objetivos, Enjambres, Investigación
cover: /img/blog/goals-and-swarms/cover.webp
coverAlt: Peces de un azul luminoso nadan alrededor de un aro de luz en aguas oscuras.
og: /img/blog/goals-and-swarms/og.jpg
order: 4
---

“Listo. Todo funciona”.

Hay que reconocerle el mérito al agente de programación. Acaba de reducir a la mitad el tiempo que tarda en subir un archivo de 2 GB. Hasta la barra de progreso funciona. Si le hubieras pedido que lo subiera más rápido, estarías feliz.

Le pediste que tardara un minuto.

En esta demo, fijaste un [objetivo](/docs/goals) en Hydor antes de que tu agente tocara una sola línea de código. Un comando ejecuta las pruebas. Otro sube el archivo y muestra el tiempo transcurrido en segundos. Hydor ejecuta los dos después de cada ronda.

La primera subida tardó 140 segundos. Las dos siguientes, 95 y 70. Y ahora viene lo interesante. ¿Qué haces con esos 70 segundos? Si descartas el cambio, el próximo intento vuelve a partir de 95. Si das la prueba por superada, entregas una versión demasiado lenta.

Hydor conserva el código más rápido y deja pendiente la comprobación.

<!-- figure: goal -->

## El atajo

Al tercer intento, el agente se salta una prueba que tarda mucho. Marcaste `tests/` como una carpeta que no se podía tocar. Modificarla le cuesta al agente toda la ronda. De vuelta a los 70 segundos.

Deshacer los cambios automáticamente tiene su complicación. En este ejemplo, el agente tiene un worktree de Git para él solo. Hydor guarda una instantánea antes de restaurar los archivos. ¿Y si otra sesión hizo cambios en el mismo worktree durante la ronda? Deshacerla podría borrar el trabajo de otra persona. En ese caso, Hydor deja los archivos intactos y le explica al agente qué salió mal.

Si cuesta localizar el cuello de botella, puedes pedirle a un [enjambre de agentes](/docs/research#set-a-swarm-on-a-hard-problem) que lo investigue. Uno puede seguir la subida del archivo y señalar un bloque de datos que se envió dos veces. Otro puede comprobar en los registros del servidor si justo en ese momento se agotó el tiempo de espera. Como comparten un worktree, Hydor espera a que todo el equipo termine antes de cronometrar la siguiente subida. De lo contrario, podrías acabar midiendo el rendimiento de una solución a medio hacer.

En la demo, el agente sigue por su cuenta. Al cuarto intento, envía el archivo como un flujo de datos. **52 segundos.** Hydor vuelve a cronometrarlo. Un revisor de IA independiente examina el cambio de principio a fin. Entonces Hydor espera.

Los mensajes de error querías aprobarlos tú.

Imagina que se corta la conexión al 99 %. ¿Te queda claro al leer el mensaje si tienes que empezar de nuevo? Si te quedan dudas, puedes decir **“Todavía no”**.
