---
title: UI dinámicas: respuestas que puedes usar, no solo leer
description: Compara robots aspiradores, ajusta una receta o grafica tus datos. Hydor elige entre 232 tarjetas interactivas mientras el agente responde.
date: 2026-11-07
tags: Producto, Diseño
cover: /img/blog/dynamic-uis/cover.webp
coverAlt: Un torrente de agua turquesa luminosa se extiende por un suelo oscuro como un espejo y llena las formas de vidrio transparente que hay sobre él: las barras de un gráfico, un marcador de mapa, un anillo y una pequeña cuadrícula, cada uno con el agua a su propio nivel.
og: /img/blog/dynamic-uis/og.jpg
order: 2
---

Pregúntale a un chatbot qué robot aspirador comprar y recibirás un ensayo. El precio está en el segundo párrafo y la duración de la batería en el cuarto. Tienes que leer hasta el final para saber cuál te recomienda. Tú querías una tabla, unas cuantas cifras y una decisión.

Para un viaje necesitas un mapa y un plan para cada día. Una receta requiere cantidades y tiempos. Si repasas para un examen, quizá quieras practicar con preguntas que puedas responder. En una ventana de chat es fácil que todo acabe con el mismo formato, una columna de texto.

Hydor pone los robots aspiradores uno al lado del otro y destaca el mejor valor de cada fila. Para un viaje te muestra un mapa con marcadores numerados. Si cambias el número de porciones de una receta, las cantidades se ajustan. Puedes resolver ejercicios en la propia respuesta. A estas interfaces las llamamos UI de respuesta. Hydor tiene 232 y empiezan a llenarse de datos mientras el agente escribe.

Las imágenes y los videos se tomaron en Hydor con el tema oscuro, usando la galería de la app y una cuenta de demostración con sesiones ficticias.

## Una pregunta, dos respuestas

Aquí está la pregunta sobre el robot aspirador, respondida dos veces con los mismos datos. Una en texto sin formato, que es lo que recibes cuando tus pautas lo piden. Otra de la forma habitual.

<!-- figure: versus -->

La segunda respuesta no añade información. Lo que cambia es cuánto trabajo te deja a ti. En el texto sin formato tienes que leer cada celda para encontrar el mejor valor de cada fila. La tarjeta destaca esos valores y le da a la opción recomendada su propia columna. Más abajo en la respuesta, fuera de la imagen, pasa lo mismo dos veces más.

Cada una de las cuatro cifras clave ocupa un recuadro lo bastante grande para leerla de un vistazo. El párrafo sobre los costos de uso, con sus nueve importes en dólares, se convierte en tres barras.

La primera frase hace lo más importante. Te dice qué robot aspirador comprar y por qué. El agente explica la recomendación, los motivos y las salvedades con sus propias palabras. Las respuestas breves, las conversaciones y los cambios de código quedan en texto. Una tarjeta muestra la parte que, de otro modo, tendrías que reconstruir mentalmente.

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

Hydor ya sabe cómo mostrar una comparación. El bloque solo tiene que indicar qué comparar. En cuanto llegan los primeros valores, aparece la tarjeta y empieza a llenarse. Puedes leer el pronóstico de hoy mientras el agente escribe el de finales de semana.

<!-- figure: stream -->

El agente rellena una interfaz prediseñada con los datos. Esto tiene tres ventajas.

- **Rapidez.** Los datos de una tarjeta ocupan poco. Los ejemplos de la galería de la propia app tienen una mediana de unos 1.200 caracteres, unos pocos segundos de escritura. Una página de HTML, estilos y scripts para la misma tarjeta ocuparía varias veces más, y tendrías que esperar a que estuviera completa.
- **El mismo aspecto cada vez.** Una comparación es la misma comparación tanto si Claude Code, Codex o un modelo en tu propia computadora escribió sus datos. Sigue el tema de la app, claro u oscuro, y se adapta a un teléfono. Solo tienes que aprender una vez dónde está cada cosa.
- **No hace falta ejecutar nada de lo que escribió el modelo.** Una tarjeta es el código de la propia app dibujando datos. El bloque se lee, nunca se ejecuta.

Describir de antemano las 232 tarjetas al agente dejaría menos espacio para tu trabajo. En una sola consulta, el agente puede pedir tarjetas por su nombre o describir lo que necesita, como “lugares para comer en un mapa” y “una lista de equipaje”. Hydor combina las clasificaciones por palabras y por significado, igual que cuando [busca tus notas de Memoria](/blog/how-hydor-remembers#how-notes-are-found). Por cada consulta devuelve hasta ocho tarjetas y, para las dos primeras, el formato de los datos y un ejemplo de cada una.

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

Una tarjeta puede leer las cifras directamente de una de tus [hojas de cálculo](/docs/library#spreadsheets) o de un archivo CSV o JSON en la carpeta de la conversación. Las tablas, los gráficos, las cifras clave, las clasificaciones, los histogramas y los mapas pueden sumar, agrupar, filtrar y ordenar los datos por su cuenta. El agente solo tiene que indicar dónde están los datos y qué mostrar. Nunca tiene que copiar las cifras en la respuesta.

Una línea debajo de una tarjeta de este tipo indica de dónde salieron sus cifras y cuándo se leyeron. **Volver a leer** las lee una vez más, y cuando guardas la hoja de cálculo, la tarjeta se vuelve a dibujar.

## Las tarjetas que importan, a mano

Coloca el puntero sobre una tarjeta, o llega a ella con el teclado, y aparecerá una pequeña barra en su esquina: **Mostrar los datos**, **Copiar como texto** y **Pantalla completa**. Dentro de **…**, **Guardar como imagen** te da un PNG de la tarjeta para una diapositiva o un mensaje, y **Fijar en un tablero** guarda una copia en un [tablero](/docs/library#boards) propio, junto a otras tarjetas.

![Un tablero llamado La tienda esta semana: cuatro recuadros con los ingresos, los pedidos, la conversión y las devoluciones de la semana, un gráfico de ventas por día fijado desde una sesión y un pronóstico del tiempo. Dos de las tarjetas indican cuándo se actualizaron por última vez y cuánto costó.](/img/app-boards.webp "Un tablero de tarjetas fijadas desde las respuestas. Las cifras y el pronóstico se mantienen actualizados.")

Elige **Mantener actualizada…** en una tarjeta fijada y Hydor te dirá cuánto cuesta aproximadamente cada actualización. Un agente puede repetir la pregunta cada hora, cada día o cada semana para mantener al día las cifras de la semana o el pronóstico. Debajo de una respuesta con tarjetas, **Volver a hacer esto…** convierte tu solicitud en una [app](/docs/apps) que responde con esas tarjetas o en una tarea programada.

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

- **Los documentos se abren junto a la conversación.** En una pantalla ancha, un informe, una hoja de cálculo o una página se abre mientras el agente escribe, siempre que sea el único documento que cree o edite en ese turno. Si lo cierras, permanecerá cerrado hasta que el agente vuelva a escribir en él.
- **El zoom pertenece a la conversación.** <kbd>Ctrl</kbd> con <kbd>+</kbd> y <kbd>−</kbd> (<kbd>⌘</kbd> en una Mac), o un gesto de pellizco en el panel táctil, aumenta o reduce el tamaño del texto, el código, las tarjetas y las imágenes, del 67% al 200%, mientras que la barra lateral y el cuadro de mensajes se mantienen como están.
- **Las tablas, el código y los diagramas se abren a pantalla completa**, donde también puedes ampliar o reducir la vista, y desplazarte arrastrando.
- **Cada cambio es un diff.** Debajo de una respuesta se enumeran los archivos que el turno modificó, con las líneas añadidas y eliminadas. Haz clic en uno para leer exactamente qué cambió.

## Prueba

Pulsa <kbd>Ctrl</kbd> <kbd>K</kbd> y escribe **UI de respuesta** para ver un ejemplo de cada tarjeta. Pulsa el botón de reproducción para ver cómo se va llenando la tarjeta durante una respuesta. Otro botón muestra los datos que hay detrás.

Después, solo pregunta. No necesitas nombrar una tarjeta. Haz la pregunta y la respuesta tomará su forma. Si prefieres texto sin formato, dilo en tu mensaje, o una sola vez en tus [pautas](/docs/guidelines), y todos los agentes lo respetarán.

[La guía de sesiones](/docs/sessions#answer-uis-cards-charts-and-maps-in-replies) recoge todo lo que puede hacer una tarjeta, y [Conoce Hydor](/blog/meet-hydor) es el punto de partida si acabas de llegar. Hydor toma su nombre del agua, que adopta la forma de lo que la contiene. Una respuesta debería hacer lo mismo.
