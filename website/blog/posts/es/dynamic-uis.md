---
title: UI dinámicas: respuestas que puedes usar, no solo leer
description: Los agentes de Hydor responden con 232 tarjetas, gráficos, mapas y pequeñas herramientas prediseñados que se dibujan a medida que llega la respuesta. Qué son, cómo elige uno un agente, qué puedes hacer con ellos y qué más te muestra una sesión mientras trabaja un agente.
date: 2026-11-07
tags: Producto, Diseño
cover: /img/blog/dynamic-uis/cover.webp
coverAlt: Un torrente de agua turquesa luminosa se extiende por un suelo oscuro como un espejo y llena las formas de vidrio transparente que hay sobre él: las barras de un gráfico, un marcador de mapa, un anillo y una pequeña cuadrícula, cada uno con el agua a su propio nivel.
og: /img/blog/dynamic-uis/og.jpg
order: 2
---

Pregúntale a un chatbot qué robot aspirador comprar y recibirás un ensayo. La respuesta está ahí, en alguna parte: un precio en el segundo párrafo, la duración de la batería en el cuarto, el que recomienda al final. Pero tú nunca pediste un ensayo. Pediste una tabla, unas cuantas cifras y una decisión.

La mayoría de las preguntas son así. Un viaje es un mapa y una lista de días. Una receta son cantidades y pasos con tiempos. Repasar para un examen son preguntas que responder, no un resumen que leer. El chat les da a todas la misma forma, una columna de texto, porque el texto es lo que escribe un modelo.

Los agentes de Hydor responden con la forma que tiene la respuesta. Cuando una parte de la respuesta es algo que puedes mirar, comparar, elegir, seguir, probar o practicar, el agente muestra esa parte en una pequeña interfaz hecha para ello: una comparación con el mejor valor de cada fila marcado, un mapa con marcadores numerados, una receta cuyas cantidades se ajustan a las porciones, ejercicios que respondes ahí mismo. La app las llama UI de respuesta, y hay 232. Se dibujan mientras la respuesta sigue llegando, y la mayoría hace algo cuando las tocas.

Esta publicación muestra cómo funcionan y qué cambian, y después recorre el resto de lo que te muestra una sesión. Todas las imágenes y los videos que contiene muestran la propia app, con su tema oscuro: una copia de demostración con las sesiones de una persona ficticia y los ejemplos de la galería de la propia app.

## Una pregunta, dos respuestas

Aquí está la pregunta sobre el robot aspirador, respondida dos veces con los mismos datos. Una en texto sin formato, que es lo que recibes cuando tus pautas lo piden. Otra de la forma habitual.

<!-- figure: versus -->

No se añadió nada a la segunda respuesta. Lo que cambió es cuánto trabajo te deja a ti. En la de texto sin formato, lees cada celda de la tabla para encontrar lo mejor de cada fila. En la tarjeta, los mejores valores están marcados y la opción recomendada tiene su propia columna. Más abajo en la respuesta, debajo de lo que muestra la figura, ocurre lo mismo dos veces más: las cuatro cifras que importan se convierten en recuadros lo bastante grandes para leerlos de un vistazo, y los costos de uso, un párrafo con nueve importes en dólares, se convierten en tres barras.

Fíjate en lo que no se convirtió en tarjeta: la primera frase, que dice cuál comprar y por qué. Los agentes tienen instrucciones de mantener el razonamiento, los consejos y las salvedades en sus propias palabras, y de dejar las conversaciones, las respuestas breves y los cambios de código como texto. Una tarjeta sirve para la parte de una respuesta que, de otro modo, tendrías que reconstruir en tu cabeza.

## Cómo llega una tarjeta a una respuesta

El agente no escribe una página web. Escribe el nombre de una UI y los datos para rellenarla, en un bloque breve dentro de su respuesta:

````text
```ui comparison
{"title": "Robot vacuums under $500",
 "items": [{"name": "Roomi S5", "subtitle": "Self-emptying", "badge": "Pick"}, …],
 "rows": [{"label": "Price", "values": [429, 349, 499], "prefix": "$", "best": "low"}, …],
 "winner": 0}
```
````

La app hace el resto. Ya sabe cómo se dibuja una comparación, así que el bloque solo tiene que decir qué se compara. Y la dibuja a medida que llega la respuesta: la tarjeta aparece en cuanto llegan sus primeros valores y se completa conforme llega el resto, así que puedes leer el pronóstico de hoy mientras el agente todavía está escribiendo el del final de la semana.

<!-- figure: stream -->

Las UI prediseñadas que se rellenan con datos, en lugar de que un modelo escriba una interfaz nueva cada vez, ofrecen tres ventajas:

- **Rapidez.** Los datos de una tarjeta ocupan poco. Los ejemplos de la galería de la propia app tienen una mediana de unos 1.200 caracteres, unos pocos segundos de escritura. Una página de HTML, estilos y scripts para la misma tarjeta ocuparía varias veces más, y tendrías que esperar a que estuviera completa.
- **El mismo aspecto cada vez.** Una comparación es la misma comparación tanto si Claude Code, Codex o un modelo en tu propia computadora escribió sus datos. Sigue el tema de la app, claro u oscuro, y se adapta a un teléfono. Solo tienes que aprender una vez dónde está cada cosa.
- **No hace falta ejecutar nada de lo que escribió el modelo.** Una tarjeta es el código de la propia app dibujando datos. El bloque se lee, nunca se ejecuta.

Hay demasiadas UI como para describírselas todas a un agente de antemano: la lista por sí sola ocuparía espacio de su contexto que tu trabajo necesita. Así que el agente las busca. En una sola llamada nombra las que ya conoce y describe las otras partes de su respuesta en pocas palabras, como “lugares para comer en un mapa” o “una lista de equipaje”, y recibe las pocas que encajan, cada una con los datos que acepta y un ejemplo. La búsqueda se hace por palabras y por significado y combina las dos clasificaciones, la misma búsqueda híbrida que [encuentra tus notas de Memoria](/blog/how-hydor-remembers#how-notes-are-found).

## 232, para la mayoría de los tipos de preguntas

<div class="stats"><div class="stat"><b data-count-to="232">232</b><span>UI de respuesta</span></div><div class="stat"><b data-count-to="15">15</b><span>grupos, desde recetas hasta código</span></div><div class="stat"><b data-count-to="1">1</b><span>búsqueda para encontrar las que encajan</span></div></div>

Abarcan resúmenes, comparaciones y decisiones, compras, lugares y viajes, comida y ejercicio, tiempo y planes, trabajo y negocios, números y gráficos, dinero, aprendizaje, ciencia y el cielo, medios y eventos, personas y deportes, escritura y código. Aquí tienes cinco de ellas, cada una con el tipo de petición que la hace aparecer:

<!-- figure: kinds -->

Una respuesta puede contener varias, una para cada una de sus partes: el itinerario de un viaje, su pronóstico del tiempo y una lista de equipaje. También puedes pedir una con palabras sencillas: “compáralos en una tabla”, “ponlos en un mapa”, “hazme preguntas sobre eso”, “marca en mi ensayo lo que debo corregir”.

Todo lo que una tarjeta mencione y que puedas querer abrir, como un lugar, un producto, un artículo o un libro, enlaza a su propia página, con una pequeña ↗ al lado para que también se reconozca como enlace en un teléfono.

## Tarjetas que puedes usar

Una tabla en un chat queda terminada en cuanto se escribe. Para verla ordenada de otra forma tienes que volver a pedirlo, volver a esperar y volver a pagar por los tokens. Una tarjeta sigue funcionando después de llegar.

<!-- figure: use -->

Ordena y filtra una tabla. Cambia un gráfico para ver sus cifras. Marca elementos de una lista de comprobación, pon en marcha los temporizadores de una receta, da la vuelta a tarjetas de estudio. Arrastra las ponderaciones de una decisión y observa cómo cambia la clasificación, o mueve los controles deslizantes de un gráfico hasta que la curva se ajuste. Nada de esto vuelve al modelo. Ocurre en la página, al instante, y lo que marcaste o respondiste sigue ahí cuando vuelves a la conversación en ese dispositivo.

Algunas tarjetas responden al agente por ti. Elige una opción y **Enviar mi elección** la envía como tu siguiente mensaje, como si la hubieras escrito. Un cuestionario envía tu puntuación, los ejercicios envían tus resultados, y **Preguntas de seguimiento**, al final de una respuesta, son las preguntas que probablemente harías después, en forma de botones.

Algunas van más allá de lo que esperarías de una tarjeta:

- **Los ejercicios** comprueban lo que escribes al momento (un número dentro de un margen de tolerancia, palabras sin distinguir mayúsculas de minúsculas), dan pistas de una en una y después muestran la solución paso a paso.
- **Un entorno de pruebas de código** ejecuta JavaScript, Python o una pequeña página web ahí mismo, de forma aislada de la app. **Enviar mi código** entrega tu versión al agente.
- **Un programa ejecutado paso a paso** muestra la línea en la que está, sus variables y lo que ha impreso hasta ese momento, y puede pedirte primero que predigas el resultado.
- **Una verificación de hechos** revisa las afirmaciones una por una, cada una con un veredicto, las pruebas a favor y en contra, y sus fuentes.
- **El texto anotado** añade marcas a tu propio escrito: toca un pasaje para ver su nota y el cambio que sugiere, y después alterna entre el texto original y el corregido.

## Tarjetas que leen tus datos

Una tarjeta no tiene que contener sus cifras. Una tabla, un gráfico, unas cifras clave, una clasificación, un histograma o unos valores en un mapa pueden leerlas de una de tus [hojas de cálculo](/docs/library#spreadsheets), o de un archivo CSV o JSON en la carpeta de la conversación, y sumarlas, agruparlas, filtrarlas y ordenarlas por su cuenta. El agente escribe dónde están los datos y qué mostrar de ellos, no las cifras, así que no se vuelve a escribir nada por el camino.

Una línea debajo de una tarjeta de este tipo indica de dónde salieron sus cifras y cuándo se leyeron. **Volver a leer** las lee una vez más, y cuando guardas la hoja de cálculo, la tarjeta se vuelve a dibujar.

## Las tarjetas que importan, a mano

Coloca el puntero sobre una tarjeta, o llega a ella con el teclado, y aparecerá una pequeña barra en su esquina: **Mostrar los datos**, **Copiar como texto** y **Pantalla completa**. Dentro de **…**, **Guardar como imagen** te da un PNG de la tarjeta para una diapositiva o un mensaje, y **Fijar en un tablero** guarda una copia en un [tablero](/docs/library#boards) propio, junto a otras tarjetas.

![Un tablero llamado La tienda esta semana: cuatro recuadros con los ingresos, los pedidos, la conversión y las devoluciones de la semana, un gráfico de ventas por día fijado desde una sesión y un pronóstico del tiempo. Dos de las tarjetas indican cuándo se actualizaron por última vez y cuánto costó.](/img/app-boards.webp "Un tablero de tarjetas fijadas desde las respuestas. Las cifras y el pronóstico se mantienen actualizados.")

Una tarjeta fijada puede mantenerse al día. **Mantener actualizada…** hace que un agente vuelva a plantear la pregunta de la tarjeta cada hora, cada día o cada semana, después de informarte sobre cuánto cuesta una actualización, para que las cifras de la semana o el pronóstico estén al día cada vez que los mires. Y debajo de una respuesta que haya mostrado tarjetas, **Volver a hacer esto…** convierte el turno en una [app](/docs/apps) cuya respuesta son esas tarjetas, o en una tarea programada.

Como la app dibuja las tarjetas, se adaptan a cualquier pantalla en la que estén, incluida la de un teléfono:

<!-- figure: phone -->

## Cuando ninguna tarjeta encaja

No todas las ideas tienen una UI prediseñada, ni todas deberían tenerla. Los agentes también escriben expresiones matemáticas que se dibujan como en un libro de texto, y diagramas (de flujo, de secuencia, líneas de tiempo, mapas mentales) con los colores de la app. Cuando una idea necesita algo propio, escriben una pequeña figura o herramienta que se ejecuta dentro de la respuesta: un gráfico, una calculadora, una simulación con controles deslizantes. En ese caso es una página que escribió el modelo, así que se ejecuta de forma aislada de la app y de tus archivos.

![Una respuesta que explica cómo BM25 puntúa un documento: la fórmula dibujada como en un libro de texto, un diagrama de flujo de un proceso de búsqueda desde la consulta hasta los diez primeros resultados, y una pequeña figura con un control deslizante debajo.](/img/blog/dynamic-uis/more-maths.webp "Una fórmula, un diagrama y una pequeña figura interactiva en una sola respuesta. El control deslizante mueve la curva.")

## El resto de la sesión

Las respuestas son la mitad de una sesión. La otra mitad es el trabajo, y puedes seguirlo mientras ocurre.

<!-- figure: session -->

Se pone el mismo cuidado en la lectura de lo que hizo un agente:

<!-- figure: more -->

- **Los documentos se abren junto a la conversación.** Cuando un turno crea o modifica un documento, como un informe, una hoja de cálculo o una página, este se abre junto a la conversación en una pantalla ancha mientras se está escribiendo. Ciérralo y permanecerá cerrado hasta que el agente vuelva a escribir en él.
- **El zoom pertenece a la conversación.** <kbd>Ctrl</kbd> con <kbd>+</kbd> y <kbd>−</kbd> (<kbd>⌘</kbd> en una Mac), o un gesto de pellizco en el panel táctil, aumenta o reduce el tamaño del texto, el código, las tarjetas y las imágenes, del 67% al 200%, mientras que la barra lateral y el cuadro de mensajes se mantienen como están.
- **Las tablas, el código y los diagramas se abren a pantalla completa**, donde también puedes ampliar o reducir la vista, y desplazarte arrastrando.
- **Cada cambio es un diff.** Debajo de una respuesta se enumeran los archivos que el turno modificó, con las líneas añadidas y eliminadas. Haz clic en uno para leer exactamente qué cambió.

## Prueba

Todas las UI de respuesta están en la app con un ejemplo. Pulsa <kbd>Ctrl</kbd> <kbd>K</kbd> y escribe **UI de respuesta**: cada una tiene un botón de reproducción que muestra cómo va llegando tal como lo haría en una respuesta, y un botón para ver los datos que hay detrás.

Después, solo pregunta. No necesitas nombrar una tarjeta. Haz la pregunta y la respuesta tomará su forma. Si prefieres texto sin formato, dilo en tu mensaje, o una sola vez en tus [pautas](/docs/guidelines), y todos los agentes lo respetarán.

[La guía de sesiones](/docs/sessions#answer-uis-cards-charts-and-maps-in-replies) recoge todo lo que puede hacer una tarjeta, y [Conoce Hydor](/blog/meet-hydor) es el punto de partida si acabas de llegar. Hydor toma su nombre del agua, que adopta la forma de lo que la contiene. Una respuesta debería hacer lo mismo.
