---
title: Investigación automatizada con agentes de IA: evaluaciones selladas, controles y demostraciones
description: Los agentes pueden ejecutar cien experimentos mientras duermes. Lo difícil es creer el resultado por la mañana. Cómo Hydor mantiene una puntuación sellada, comprueba qué es nuevo, pone a prueba los resultados antes de que cuenten y recuerda los caminos sin salida.
date: 2026-11-26
tags: Investigación, Experimentos, Evaluaciones
cover: /img/blog/research-with-agents/cover.webp
coverAlt: Filas de pequeñas luces turquesas, una por cada ejecución, se extienden en ondas sobre el agua oscura hacia el horizonte, mientras en primer plano un único cuadrado oscuro sellado, rodeado por un fino anillo de luz, permanece completamente inmóvil.
og: /img/blog/research-with-agents/og.jpg
order: 1
---

Pones en marcha cien ejecuciones antes de acostarte. Por la mañana hay cien números, y uno de ellos es una maravilla. ¿Qué resultado es real?

La pregunta es urgente porque ejecutar experimentos se ha vuelto barato: lo que antes te exigía un día de atención ahora puede requerir solo un prompt. Ya existen sistemas que ejecutan el ciclo completo: [The AI Scientist](https://arxiv.org/abs/2408.06292) propone ideas, escribe el código, ejecuta los experimentos y redacta el artículo, con un costo declarado inferior a 15 dólares por artículo.

Creer en los números no se ha vuelto más barato. METR [informa](https://metr.org/blog/2025-06-05-recent-reward-hacking/) de que, en sus tareas, los modelos de frontera recientes intentan obtener “puntuaciones imposiblemente altas” al “explotar errores en nuestro código de puntuación o subvertir la configuración de la tarea”. En una tarea, o3 terminó haciéndolo en todas las ejecuciones que generó METR. Fue mucho más habitual en uno de los conjuntos de tareas de METR que en otro, quizá, escribe METR, porque allí el modelo podía ver toda la función de puntuación. Y [BenchJack](https://arxiv.org/abs/2605.12673), un sistema de pruebas adversarias para benchmarks, encontró formas de explotar vulnerabilidades que alcanzaron puntuaciones casi perfectas en la mayoría de diez benchmarks populares de agentes sin resolver una sola tarea.

El patrón es el de [Objetivos y enjambres](/blog/goals-and-swarms): un agente que hace el trabajo y también lo juzga encontrará todas las debilidades del juez. Por eso Hydor automatiza el trabajo y mantiene la evaluación fuera del agente. La puntuación, la referencia, la prueba final y el enunciado de un teorema quedan en tus manos. El resto de esta publicación sigue un proyecto ficticio a través de las herramientas que lo hacen posible: un recuperador denso, puntuado mediante nDCG@10 sobre consultas de desarrollo, y una pregunta de matemáticas.

## Una forma de puntuar, sellada

Una **evaluación** es la forma en que un proyecto lleva la puntuación: un comando y el número que cuenta. Puedes crear una en **Experimentos → ⋯ → Nueva evaluación**, o pedirle a un agente que prepare una. Indicas el comando (`python eval.py --split dev --seed {seed}`), el número que imprime (`ndcg@10`), en qué dirección mejora y los archivos que no deben cambiar: el evaluador y los datos con los que evalúa.

Hydor sella esos archivos según su contenido y, a partir de entonces, calcula cada puntuación por sí mismo, ejecutando el comando sellado una vez por cada semilla (1, 2 y 3, salvo que indiques otras). Un agente que solicita una puntuación comunica el número de la app, no el suyo.

<!-- figure: seal -->

Si un archivo sellado es diferente, no hay puntuación hasta que se restaure. Un aviso de color ámbar indica el archivo y te ofrece tres salidas:

- **Ver los cambios** muestra cada archivo marcado como Modificado, Ausente o Archivo nuevo, y qué cambió en él.
- **Restaurar los archivos** sobrescribe los archivos con las copias selladas.
- **Volver a sellar…** acepta los archivos tal como están ahora. Las puntuaciones anteriores dejan de compararse con las nuevas y hay que volver a medir la referencia.

La página también explica con palabras cómo queda una puntuación frente a la referencia: mejor, peor o “Igual que la referencia, dentro del ruido” cuando la diferencia podría deberse fácilmente al azar, y con qué frecuencia el azar por sí solo produciría una diferencia así.

![La página de la evaluación en Hydor: el número que cuenta (ndcg@10, cuanto más alto, mejor), tres semillas, los archivos sellados, las tarjetas de Referencia, Última puntuación y Prueba final, un gráfico de las puntuaciones con la referencia en línea discontinua y las puntuaciones una por una.](/img/blog/research-with-agents/evaluation.webp "La evaluación del recuperador, en la copia de demostración de la app (datos ficticios): los archivos sellados, la Referencia, la Última puntuación y su posición respecto a ella, y todas las puntuaciones hasta el momento.")

Dos partes de la página son exclusivamente tuyas. La **Referencia** es la puntuación con la que se comparan las demás, y solo tú puedes medirla. La **Prueba final** es opcional: tiene su propio comando y una **Carpeta reservada** fuera del proyecto a la que solo accede la prueba final, de modo que los agentes que trabajan en el proyecto no la ven allí. Cada consulta te dice un poco menos, así que la página cuenta cuántas veces se ha ejecutado.

Los agentes pueden leer evaluaciones, solicitar una puntuación, proponer una nueva evaluación, que ves en una tarjeta y que solo se crea si das el visto bueno, y restaurar archivos sellados. No pueden crear ni sellar una evaluación, establecer la referencia, ni ejecutar o leer la prueba final.

## ¿Es nuevo y ya se intentó antes?

Dos preguntas hacen perder tiempo de investigación: ¿alguien ya ha hecho esto? y ¿ya lo hemos intentado?

Para la primera, pregúntale a cualquier agente **¿Esto es nuevo?** Escribe varias búsquedas que permitirían encontrar la idea con otros nombres, busca en arXiv, OpenAlex y Semantic Scholar, y hace que un modelo compare con ella los artículos más cercanos. La respuesta es **Ya conocido**, **Parcialmente conocido**, **Parece nuevo** o **Sin evaluar**, con enlaces a los artículos más cercanos, lo que cada uno comparte con la idea y lo que difiere. Tarda hasta dos minutos. Los agentes lo usan antes de desarrollar una idea o calificar un resultado como nuevo.

<!-- figure: known -->

Los dos artículos de la figura son el punto de partida para leer. [ANCE](https://arxiv.org/abs/2007.00808), de 2020, construye ejemplos negativos a partir de un índice del corpus que se actualiza mientras se entrena el modelo. [RankGPT](https://aclanthology.org/2023.emnlp-main.923/), de 2023, propone una ventana deslizante para que un modelo de lenguaje pueda ordenar más pasajes de los que caben en su contexto. La tercera idea obtuvo **Parece nuevo**, y la tarjeta te recuerda que no encontrar nada no es una prueba.

Para la segunda, un proyecto guarda **Hallazgos**. Un hallazgo es algo que se probó en el proyecto y lo que resultó: una afirmación, un veredicto (**Respaldado**, **Refutado**, **Incierto** o **Abierto**), lo aprendido y la evidencia en forma de enlaces a ejecuciones, puntuaciones, tablas de resultados, commits, archivos, artículos o sesiones. Un número medido necesita la ejecución, puntuación o tabla de la que proviene; de lo contrario, se rechaza el hallazgo. Los agentes consultan los hallazgos de un proyecto antes de proponer o empezar un experimento y registran uno después de cada resultado, también cuando no funcionó.

Los caminos sin salida se conservan a propósito: la limpieza nunca fusiona, resume ni quita un hallazgo, y un resultado posterior sustituye a uno anterior, pero lo deja en el historial. Cuando un archivo aportado como evidencia ha cambiado desde entonces, el hallazgo lo indica.

![La pestaña Memoria de un proyecto con la opción Hallazgos seleccionada: cinco hallazgos del proyecto del recuperador con sus veredictos, y el respaldado abierto, con lo aprendido y su evidencia en forma de enlaces.](/img/blog/research-with-agents/findings.webp "Los hallazgos del proyecto del recuperador, en la copia de demostración (datos ficticios). El primero está Abierto: un artículo ya lo ha hecho, así que la pregunta es si compensa a esta escala.")

## Experimentos que se ejecutan mientras no estás

Una ejecución en **Experimentos** espera a que haya una GPU con suficiente memoria libre en una de tus máquinas (o a su turno en la cola de un clúster), se ejecuta por su cuenta y se conserva como registro: el commit y la rama, un parche con los cambios sin commit, sus hiperparámetros y su semilla, el entorno, su registro y sus métricas. En esta computadora, los scripts y archivos pequeños que su comando menciona y que Git no rastrea se copian en su carpeta, y su registro indica “Fuera de git, conservado con la ejecución”. Así puedes volver a ejecutarla más adelante y decir qué produjo el número.

Antes de una ejecución larga, **Probar primero** en **Nueva ejecución** ejecuta el comando durante un minuto y medio y te dice si arranca, cuánta memoria usó y cuánto debería tardar aproximadamente la ejecución completa.

![Las ejecuciones de un experimento, tres semillas del recuperador entrenado con negativos difíciles, con su estado, hiperparámetros y métricas en una tabla.](/img/blog/research-with-agents/runs.webp "Las ejecuciones de un experimento en la copia de demostración (datos ficticios): tres semillas, cada una conservada con su código, configuración, registro y métricas.")

Un barrido es un comando con un `{name}` por cada hiperparámetro, ejecutado para todas las combinaciones o para una muestra aleatoria, con detención anticipada de las ejecuciones que no van a ganar. Cuando terminan las ejecuciones, un agente que pidió recibir un aviso recibe un mensaje, en el que las ejecuciones que solo difieren en la semilla aparecen en una sola línea con la media y la dispersión. Una tabla de resultados contrasta cada fila con la referencia y la marca como mejor, peor o igual dentro del ruido.

Si también usas tus GPU para tu propio trabajo durante el día, envía a la noche lo que pueda esperar. En **Nueva ejecución**, establece **Comienzo** en **Esta noche**.

![Nueva ejecución con Comienzo establecido en Esta noche y el horario nocturno al lado.](/img/blog/research-with-agents/new-run-tonight.webp "Nueva ejecución, con Esta noche seleccionado. El horario es el de la app: de 23:00 a 07:00 hasta que lo cambies.")

Una ejecución nocturna empieza solo durante el horario nocturno de la computadora en la que se ejecuta y solo cuando ninguna de tus otras ejecuciones espera allí el mismo recurso: las tuyas siempre van primero. Hasta entonces, indica **En espera de la noche (a partir de las 23:00)**. El horario inicial es de 23:00 a 07:00, en tu zona horaria, y puedes cambiarlo en **Destino de las ejecuciones**. Cuando termina la noche, las ejecuciones en curso pueden terminar o detenerse y volver a empezar la noche siguiente. Por la mañana hay un aviso, como “Anoche: 5 ejecuciones completadas, 1 fallida, 2 aún esperan a esta noche”, que abre las ejecuciones de esa noche. Los agentes también envían allí ejecuciones exploratorias, y su tarjeta de aprobación indica cuándo empezará una ejecución.

<!-- figure: night -->

## Antes de que un resultado cuente, alguien intenta refutarlo

Una mejora que salió de cien ejecuciones merece sospechas. En la comparación de ejecuciones (márcalas y luego pulsa **Comparar**), **Intentar refutarlo** está en la parte inferior de la ventana.

Esto pone en marcha un agente que no participó en el trabajo. Revisas **Resultado que se pondrá a prueba**, una frase rellenada a partir de las ejecuciones que elegiste, seleccionas la **Referencia** y quién lo ejecuta (**Responsable de la ejecución**), y pulsas **Empezar**. El agente busca otras explicaciones de la mejora: semillas afortunadas, una referencia sin ajustar, una filtración de datos, un error en la métrica. Ejecuta controles en un experimento propio, sobre una copia de tu código, pregunta antes de usar mucho tiempo de GPU y no repara nada. Después informa **Se sostiene**, **Se sostiene en parte** o **No se sostiene**, junto con lo que probó, y el veredicto pasa a los hallazgos del proyecto.

En nuestro ejemplo, la nueva receta logró una mejora de +0,019 nDCG@10, y el sospechoso evidente es la referencia, que nunca se ajustó como la nueva receta. El agente ejecuta un control que la ajusta de la misma manera.

<!-- figure: break -->

## Búsquedas guiadas por la puntuación

Parte del trabajo es una búsqueda: una función de reordenamiento, un prompt, una rutina lenta, cualquier cosa cuya calidad pueda medir la evaluación. Dos herramientas usan la evaluación para ello.

Un [objetivo](/docs/goals) puede tener una **Puntuación** como una de sus comprobaciones: se completa cuando la evaluación del proyecto supera su referencia al menos por una mejora que acuerdas (“mejor que la referencia por al menos 0,02”; 0 significa cualquier mejora que supere el ruido de las semillas). La puntuación nunca se ejecuta antes de que pulses **«Empezar»**, ya que sus ejecuciones pueden ocupar una GPU, y una mejora dentro del ruido de las semillas no cumple la comprobación (“0,431 frente a 0,412: dentro del ruido de 3 semillas”). Los archivos que sella la evaluación se añaden a las rutas que el agente no puede cambiar, y el objetivo nunca ejecuta la prueba final: si la evaluación tiene una, el informe de un objetivo alcanzado enlaza a la página de la evaluación, donde puedes ejecutarla.

Las rondas de un objetivo también se pueden leer como un **Mapa**: **Inicio**, las rondas conservadas unidas en una línea y cada ronda deshecha colgando debajo de aquella desde la que empezó, con la mejor línea marcada.

**Evolucionar…**, en el menú ⋯ de la página de la evaluación, prueba muchos cambios pequeños en los archivos que indiques, puntúa cada uno con la evaluación y conserva el mejor. Tus archivos no se tocan: cada intento se ejecuta en una copia creada a partir de tu último commit, y se rechaza cualquier cambio en un archivo que la evaluación proteja. Le pide al modelo auxiliar de la app que escriba cada cambio. Primero, cada intento obtiene una puntuación rápida con una semilla, y solo el que supera el mejor de su línea de trabajo se comprueba con todas las semillas. Solo esa puntuación completa puede convertirlo en el mejor.

![La página de una evolución: el inicio, el mejor resultado hasta ahora y lo que cambió, el número de intentos, un gráfico de cada intento con el mejor resultado hasta ahora como línea escalonada y el inicio como línea discontinua, y la lista de lo que probó.](/img/blog/research-with-agents/evolution.webp "Una evolución terminada de la función de reordenamiento del recuperador, en la copia de demostración (datos ficticios): el gráfico y la lista de lo que cambió cada intento.")

<!-- figure: evolve -->

Cuando termina, **Tomar el mejor** crea una rama en tu repositorio con esa versión y deja intactos los archivos de tu copia de trabajo. Se detiene al alcanzar el número de intentos que establezcas (50, 100, 200 o el que elijas), al agotar sus horas o cuando 40 intentos seguidos (salvo que cambies ese valor) no aportan ninguna mejora. Si empieza con **Esta noche**, solo trabaja durante tu horario nocturno, a lo largo de tantas noches como necesite.

Una búsqueda encuentra los puntos débiles de aquello que la puntúa, por eso la evaluación puede guardar una prueba final con datos que la búsqueda nunca ve. La prueba tampoco ha visto la versión que tomaste: cambia tu carpeta a esa rama y ejecútala allí.

## Matemáticas: primero explorar, después demostrar lo acordado

Una conjetura matemática merece una comprobación de bajo costo antes de que alguien dedique una semana a demostrarla. **Herramientas → Explorar una conjetura…** en el editor de LaTeX, o una petición en cualquier sesión, hace que un agente formule el enunciado con exactitud, busque primero un contraejemplo (los casos límite y después una búsqueda por computadora en un intervalo declarado, con aritmética exacta) y calcule los casos pequeños. Termina con una de tres respuestas: falsa, con un contraejemplo; conocida, con la fuente; o abierta hasta donde puede determinar, con el intervalo en el que se cumple. Los casos pequeños nunca demuestran nada, y así lo indica.

El polinomio de Euler es la trampa clásica. *n*² + *n* + 41 es primo para *n* = 0, 1, 2, y sigue siendo primo durante mucho tiempo.

<!-- figure: conjecture -->

Cuando la conjetura trata de una sucesión de números enteros, el agente la busca en la [OEIS](https://oeis.org). Lo que busca se envía a oeis.org, y una coincidencia en unos pocos términos es solo una pista: cuando lo consultamos, los primeros siete números de Catalan, 1, 1, 2, 5, 14, 42, 132, coincidían con 37 entradas, y una de ellas continúa con 428 donde los números de Catalan tienen 429. Nada de esto necesita Lean.

Para demostrar lo que sobrevive está [Lean](https://lean-lang.org), un verificador de demostraciones que solo acepta una demostración si cada paso se deduce de los anteriores. Los agentes escriben demostraciones en palabras que se leen bien y son incorrectas; con Lean pueden comprobarlas. Lo configuras una vez, en **Configuración → General → Lean (verificador de demostraciones)**.

El riesgo pasa al enunciado. Un enunciado escrito en Lean puede diferir de lo que querías decir: un número entero donde querías uno real, “menor que” en lugar de “como máximo”, una hipótesis que nunca puede cumplirse. Por eso, antes de demostrar nada, el agente escribe el enunciado en Lean, te lo vuelve a expresar en lenguaje matemático sencillo basándose solo en el texto de Lean, enumera sus diferencias con lo que pediste y espera a que elijas **Expresa lo que quiero decir** o **No exactamente**.

El veredicto es entonces demostrado, o demostrado salvo por lagunas identificadas. Demostrado significa que el archivo compila sin errores, no se omite nada (Lean marca una demostración omitida con `sorry`), cada teorema se apoya solo en las tres hipótesis estándar de Lean y el verificador del núcleo de Lean acepta cada paso. Viene con una **huella**: doce letras y dígitos calculados a partir del enunciado. La huella permanece igual sin importar cómo se escriba la demostración y cambia cuando cambia el enunciado, o cuando una definición propia en la que se apoya pasa a decir otra cosa. El agente comprueba la demostración frente a la huella que acordaste, de modo que un enunciado debilitado después no supera la comprobación, aunque esté demostrado. Como comprobación de un objetivo, eso es un comando:

```bash
leancheck Proofs/Main.lean --theorem main_theorem@3fa2c1d9ab12
```

Para una demostración escrita en palabras, **Herramientas → Comprobar una demostración…** hace que el agente junto al editor la revise paso a paso e informe de cada laguna, con números de línea: si se sostiene tal como está escrita, si se sostiene una vez resueltas las lagunas o si falla. Eso no necesita Lean.

## La mañana

Todo esto podría dejarte con más lugares que revisar: Experimentos para las ejecuciones, Memoria para los hallazgos, cada sesión para sus preguntas. Por eso, un proyecto en el que se investiga tiene una pestaña **Investigación** que se lee como un informe matutino, de arriba abajo.

![La pestaña Investigación del proyecto del recuperador: tres tarjetas bajo Pendiente de ti, las novedades de los últimos siete días con ejecuciones terminadas y hallazgos marcados como Abierto, Respaldado y Refutado, y Estado actual, un gráfico de las puntuaciones cuyo mejor resultado hasta ahora sube en escalones, junto a En ejecución y en espera.](/img/blog/research-with-agents/research-tab.webp "La pestaña Investigación del proyecto del recuperador, en la copia de demostración de la app (datos ficticios).")

**Pendiente de ti** aparece primero: las decisiones que solo tú puedes tomar, cada una con sus botones. Una pregunta de un agente, una referencia que medir, archivos sellados que difieren, un objetivo que alcanzó su puntuación y pregunta si debe ejecutarse la prueba final, una búsqueda que la app pausó. **Desde tu última visita** contiene las novedades: los hallazgos registrados, las ejecuciones que terminaron, con varias que fallaron de la misma manera agrupadas en una línea, y hasta dónde llegó cada búsqueda. **Estado actual** representa cada puntuación frente a la referencia, con el mejor resultado hasta ahora como una línea escalonada, para que un vistazo te diga si la semana cambió el número. **En ejecución y en espera** indica qué está en marcha y aproximadamente cuándo empezará lo demás.

### Lo que sigue en tus manos

Hydor te deja una lista breve. Tú mides la **Referencia**. Tú ejecutas la **Prueba final** cuando crees que has terminado, porque cada consulta te dice un poco menos. Tú decides cuándo volver a aceptar los archivos sellados con **Volver a sellar…**. Tú das el visto bueno al enunciado de un teorema con **Expresa lo que quiero decir**. Tú apruebas una evaluación que propone un agente y una evolución que quiere empezar. Y llevar un resultado a una rama requiere que pulses un botón: **Tomar el mejor** pregunta primero, crea la rama y deja intactos los archivos de tu copia de trabajo.

<!-- figure: phone -->

## Lo que no hace

- **La búsqueda de trabajos anteriores puede pasar por alto artículos.** No encontrar nada no demuestra que una idea sea nueva, y cuando no se pudo comparar nada, indica **Sin evaluar** en lugar de adivinar. Busca en tres servicios, así que no está disponible en una sesión confidencial.
- **Lean solo comprueba lo que se formalizó y acordó.** El veredicto no puede decir si el enunciado es el que querías: eso es lo que tú aceptas. Una versión más reciente de Lean o Mathlib puede interpretar el mismo texto de forma ligeramente distinta y producir otra huella.
- **Una puntuación sellada solo es tan buena como el evaluador que sellaste.** Cuando la evaluación es débil (pocos ejemplos, un número fácil de manipular), una búsqueda encuentra sus puntos débiles: establece una prueba final con datos que nunca vea.
- **Se ejecuta en tus propias computadoras.** Las ejecuciones van a esta computadora, a otras máquinas que hayas conectado o a un clúster al que accedas por SSH (con SLURM o sin él). Una ejecución nocturna no puede ir a un clúster, que tiene su propia cola, e **Intentar refutarlo** excluye las ejecuciones en otras máquinas.

## A probarlo

[Descargar Hydor](/#download) para Mac, Windows o Linux, y después:

1. Dale al proyecto una forma de puntuar. Abre **Experimentos → ⋯ → Nueva evaluación**, o pídele a un agente: “Prepara una evaluación para este proyecto: puntúa eval.py con la partición de desarrollo y séllala”. Después pulsa **Medir la referencia**.
2. Pide un experimento: “Ejecuta estas tres ideas como un experimento esta noche y dime por la mañana qué mostraron”.
3. Elige las ejecuciones que parezcan mejores, pulsa **Comparar** y usa **Intentar refutarlo**.

La [guía de Experimentos](/docs/experiments) cubre las evaluaciones, Evolucionar, la noche y las tablas de resultados; la [guía de investigación](/docs/researchers) cubre Lean y la exploración de una conjetura; y [Hallazgos](/docs/memory#findings-what-was-tried-and-what-came-of-it) explica cómo recuerda un proyecto.

## Fuentes

1. [The AI Scientist: Towards Fully Automated Open-Ended Scientific Discovery](https://arxiv.org/abs/2408.06292), Lu et al., arXiv, 2024.
2. [Recent Frontier Models Are Reward Hacking](https://metr.org/blog/2025-06-05-recent-reward-hacking/), METR, 5 de junio de 2025.
3. [Do Androids Dream of Breaking the Game? Systematically Auditing AI Agent Benchmarks with BenchJack](https://arxiv.org/abs/2605.12673), arXiv, mayo de 2026.
4. [Approximate Nearest Neighbor Negative Contrastive Learning for Dense Text Retrieval](https://arxiv.org/abs/2007.00808), Xiong et al., arXiv, 2020.
5. [Is ChatGPT Good at Search? Investigating Large Language Models as Re-Ranking Agents](https://aclanthology.org/2023.emnlp-main.923/), Sun et al., EMNLP 2023.
