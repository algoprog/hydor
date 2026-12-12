---
title: ¿Y si el revisor 2 trabajara para ti?
description: Antes de poner esa cifra en el resumen, dale a un agente de IA independiente la oportunidad de hacerla desaparecer.
date: 2026-11-26
tags: Investigación, Experimentos, Evaluaciones
cover: /img/blog/research-with-agents/cover.webp
coverAlt: Detrás de un cuadrado luminoso, hileras de luces turquesas ondulan sobre el agua oscura.
og: /img/blog/research-with-agents/og.jpg
order: 1
---

Buscas el último tren de París a Lyon. El buscador te muestra el último tren de Lyon a París. Todas y cada una de las palabras que escribiste están ahí, en la página.

Supón que estás entrenando ese buscador. Para aprender, necesita ejemplos de respuestas incorrectas. Lo más fácil es tomar respuestas a otras preguntas del mismo lote de entrenamiento. Sirve hasta el horario de un ferry a Creta.

Una búsqueda por palabras clave con BM25 puede dar con un error mucho mejor. Ese tren que va en la dirección equivocada es un **negativo difícil**. Para distinguirlo de la respuesta correcta, el modelo tiene que aprender qué papel juegan “de” y “a”.

En este experimento ficticio, el segundo método gana por 0,019 puntos de nDCG@10, una medida de la calidad de los diez primeros resultados. Ya tienes el resumen abierto en otra pestaña.

Antes de pegar la cifra, fíjate en el botón que aparece debajo de las [dos ejecuciones en Hydor](/docs/experiments#compare-runs). Dice **Intentar refutarlo**.

Hydor le da una copia de tu código a un agente de IA que no participó en ninguna de las dos ejecuciones. El agente hace sus propios experimentos para averiguar qué más podría explicar la mejora. ¿Qué comprobarías primero?

<!-- figure: break -->

Con cinco semillas aleatorias nuevas, la mejora promedio es de +0,018. Otra forma de calcular la puntuación da el mismo resultado. Entonces alguien pregunta cuántas tasas de aprendizaje probaste para la línea base.

Solo la predeterminada. Le das a la línea base la misma oportunidad de encontrar una buena tasa de aprendizaje y la diferencia se reduce a **+0,006**.

¿Entonces pones la cifra más pequeña en el resumen?

## El experimento que aún no has hecho

Deja el espacio en blanco. Con esas cinco semillas nuevas pusiste a prueba la comparación original. Ese +0,018 te dice cuánto ganaste en promedio frente a una línea base que seguía usando la tasa de aprendizaje predeterminada. Te dice poco sobre la frecuencia con que el método nuevo supera a la línea base una vez ajustada.

Esta es la ejecución que vale la pena dejar en cola para esta noche. Dale a cada método el mismo presupuesto de ajuste. Usa los datos de desarrollo para elegir la tasa de aprendizaje de cada método. A partir de ahí, deja fijas las dos tasas. Entrena ambos métodos con el mismo conjunto de semillas nuevas y mira la diferencia dentro de cada par de resultados. ¿La mejora se repite o tuviste suerte en una sola ejecución que hizo subir el promedio?

Ahí es donde vale la pena contar con una [evaluación sellada](/docs/experiments#evaluations-keeping-score-the-same-way). Hydor ejecuta por su cuenta el comando que calcula la puntuación. Si cambia un archivo protegido, se niega a dar el resultado. Los agentes pueden guiarse por la puntuación que obtienen con los datos de desarrollo. Solo tú puedes ejecutar la prueba final con los datos reservados para ella.

Haz la prueba con dos de tus propias ejecuciones en Hydor. Empieza por la afirmación que menos te gustaría que el revisor 2 pusiera en duda.
