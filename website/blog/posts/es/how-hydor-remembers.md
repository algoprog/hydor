---
title: Cómo recuerda Hydor: una memoria para todos los agentes
description: Claude Code, Codex y todos los demás agentes de Hydor comparten una memoria que puedes ver y deshacer. Cómo se mantiene, qué recibe cada agente y cuándo, cómo se encuentran las notas adecuadas, cómo se distinguen tus palabras del texto externo, cómo se mantiene fiel la memoria, cómo cada agente se entera de lo que hacen tus otras sesiones y qué se midió.
date: 2026-10-31
tags: Memoria, Por dentro
cover: /img/blog/how-hydor-remembers/cover.webp
coverAlt: Pequeñas tarjetas luminosas flotan sobre agua oscura, cada una unida por un hilo de luz a un punto brillante en el centro, desde donde se expanden ondas.
og: /img/blog/how-hydor-remembers/og.jpg
order: 1
---

Dile a un agente que el servidor de pruebas solo está disponible entre semana y usará ese dato toda la tarde. Mañana, en una nueva sesión, volverá a preguntarlo. Cambia a otro agente y también volverá a preguntarlo, porque cada agente guarda lo que guarda en su propio lugar. Tú terminas siendo la memoria que lleva los datos de uno a otro.

Este artículo trata de la otra opción: una memoria que todos los agentes comparten. Cada sección empieza con palabras sencillas y luego explica cómo funciona, para profesionales de la ingeniería y cualquiera que desarrolle sistemas de búsqueda.

## Una memoria, no una por agente

En [Hydor](/), todos los agentes que ejecuta la app comparten la misma memoria: Claude Code, Codex, Custom (el agente propio de la app, para cualquier modelo) y los agentes que usan ACP, como Gemini CLI. Dile algo a uno una sola vez y los demás lo sabrán. Las memorias propias de Claude Code y Codex están desactivadas en estas sesiones, así que hay una sola memoria, y puedes abrirla, editarla y deshacer sus cambios.

Una sesión ve tres conjuntos de notas y nada más: las tuyas, las de su proyecto y las propias. Un proyecto es la carpeta en la que trabaja una sesión, la carpeta raíz de su repositorio Git cuando tiene uno. Un agente de un proyecto nunca ve las notas de otro a menos que las busque a propósito, salvo que una sesión que trabaja en la carpeta de otro proyecto recibe las reglas de ese proyecto para lo que ejecute allí (consulta *Las reglas de otro proyecto*).

Para profesionales de la ingeniería: todo reside en la base de datos SQLite de la app. Una nota es una fila con un ámbito (tú, un proyecto, una sesión), un texto de hasta 500 caracteres, cómo se sabe, cuándo vence y con qué frecuencia los agentes la recibieron y la usaron.

## Tres partes

La memoria es una sola cosa con tres partes, cada una para algo distinto.

<!-- figure: parts -->

Las **notas de Memoria** son datos breves, de una o dos frases cada uno. Cada agente empieza con las que importan para lo que está a punto de hacer, lo que evita que haga la misma pregunta dos veces. La **Memoria wiki** contiene artículos más largos y enlazados para cada proyecto: una nota dice que las pruebas se ejecutan con `npm test`; un artículo explica cómo encajan las partes del código de búsqueda. Los **documentos** son los archivos en sí, que los agentes buscan y citan y nunca reciben sin pedirlos.

Un modelo pequeño conecta estas partes: el **modelo auxiliar**, que se elige en **Configuración → Agentes → Modelos → Modelo auxiliar**. Lee documentos nuevos, conversaciones terminadas y mensajes de commit, y conserva lo que vale la pena guardar como notas y artículos.

## Qué recibe un agente y cuándo

Un agente no recibe toda la memoria. Recibe un poco al principio, un poco más solo cuando algo nuevo tiene relación con lo que está haciendo, una regla justo antes del comando al que se refiere, una regla que dejó sin cumplir al terminar su turno, y puede buscar el resto.

<!-- figure: timeline -->

Los límites importan tanto como el contenido: un mensaje añade como máximo tres notas en 1.500 caracteres, y normalmente nada; un archivo o un comando, como máximo dos en 800.

La forma en que llegan varía según el agente, sobre todo por la caché. Claude Code y Codex reciben la explicación, los perfiles y el índice en sus instrucciones, que permanecen iguales en todas las sesiones de un proyecto hasta que cambian sus notas, para que el proveedor pueda reutilizar lo que guardó. Las notas relacionadas con tu primer mensaje aparecen antes de él en un `<system-reminder>`, con hasta tres líneas de la wiki y tres habilidades pertinentes. Para los archivos, Claude Code tiene un hook `PostToolUse`; Codex y los agentes ACP reciben las notas con tu siguiente mensaje. Custom lee la memoria por su cuenta, como un bloque que conserva hasta que condensa su conversación.

El índice se ordena según cuánto se usó cada nota, en tramos que se duplican, y luego por el cambio más reciente, para que se lea igual de una sesión a otra y se conserve la caché del proveedor. Lo que no cabe se cuenta por área.

**Una regla, justo antes del comando al que se aplica.** Algunas notas solo importan en un momento: “nunca hagas commit de un archivo `.env`” se aplica a `git commit`. Por eso, una nota de tipo regla o advertencia puede indicar cuándo se aplica, con hasta cuatro patrones: las palabras de un comando en orden (`git commit`, `npm run build`), `tool:` y el nombre de una herramienta y, opcionalmente, `@project` para la carpeta propia de ese proyecto. La nota llega justo antes de una llamada que coincida (para Codex y los agentes ACP, con el siguiente mensaje, después de ejecutarse), con un máximo de dos notas y 800 caracteres, una vez por sesión. Una regla que hayas expresado con nunca o siempre puede ser **estricta**: rechaza el primer comando que coincida una vez por sesión, con su texto como motivo, y deja pasar un segundo intento.

Para profesionales de la ingeniería: una palabra del patrón coincide con una palabra del comando que sea igual a ella o que empiece por ella seguida de uno de estos caracteres: `/ . = :`, así que `npm run build` se activa con `npm run build:web`. Una cadena entre comillas es una sola palabra, así que `echo "git commit"` no activa nada. La coincidencia usa SQL y comparación de cadenas, por lo que una llamada obtiene respuesta en milisegundos, y el hook desiste después de cuatro segundos.

**Una regla, antes de que el agente se detenga.** Algunas reglas se refieren a lo que un agente deja sin hacer, algo que ningún comando anuncia: terminar sin hacer commit, hacer push a main sin desplegar, o dar una hora estimada de finalización (“terminado a las 14:30”) en vez del tiempo que falta desde ahora. Una regla así lo indica con un elemento de fin en `when`: `end:uncommitted`, `end:eta` o `end:after <act> [unless <act>]` (una acción consiste en palabras de un comando, `tool:<name>` o `edit:<glob>`), como en `end:after git push * main unless systemctl restart`. La limpieza puede proponerlos; una regla con solo un elemento de fin no puede ser estricta.

Cuando termina un turno, Hydor comprueba, a partir de lo que hizo el agente, que la obligación siga pendiente de verdad, y no dice nada cuando todo está bien. Busca archivos que el turno haya editado y que `git status` todavía muestre; una respuesta final con una hora en una frase sobre el futuro (“haré”, “para las”, “hasta”, “hora estimada”…) y sin un tiempo desde ahora; y la última acción `after` sin una acción `unless` al mismo tiempo o después. Si alguna queda pendiente, la nota vuelve con lo que falta (“3 archivos que cambiaste no tienen commit: a, b, c”): como máximo 3 notas y 1.200 caracteres, una vez por turno, terminando con “Si el trabajo no está terminado, el usuario pidió otra cosa o estás esperando su respuesta, dilo en una línea y detente”.

A Claude Code se le impide detenerse una vez, mediante un hook `Stop`; a Custom se le avisa y continúa; Codex y los agentes ACP reciben un mensaje justo después del turno, mostrado como una fila discreta, **Memoria · Antes de terminar**. No se pide nada mientras se ejecuta el trabajo propio de la sesión o esta espera tu respuesta, después de un turno que detuviste, en un subagente de Hydor, en una sesión confidencial o con la memoria desactivada.

Para profesionales de la ingeniería: `git status --porcelain` se limita a los archivos del turno y se ejecuta con `--no-optional-locks`, así que no escribe nada, y un git que no responde cuenta como limpio. Se dejan de lado las marcas de tiempo del código y los registros (“commit realizado a las 14:30” no es una promesa). Toda la comprobación debe responder en 4,5 segundos o el recordatorio espera al siguiente final.

**Las reglas de otro proyecto.** Una sesión que ejecuta un comando en la carpeta de otro proyecto (`cd ../other && npm test`) también recibe las reglas de ese proyecto que se apliquen. La primera vez que ejecuta un comando o edita un archivo allí, recibe el perfil de ese proyecto y hasta 3 reglas que hayas expresado sobre él, en 800 caracteres. Un proyecto que mantiene su memoria para sí mismo no aporta nada.

## Cómo se encuentran las notas

Para quien lo usa: se ejecutan dos búsquedas a la vez. Una ordena las notas por sus palabras, dando más peso a las poco frecuentes. La otra las ordena por significado, de modo que “sé breve” encuentra “Prefiere respuestas cortas con una elección clara”, aunque no compartan ninguna palabra. Las dos listas se combinan según la posición.

<!-- figure: hybrid -->

La lista de palabras usa [FTS5](https://www.sqlite.org/fts5.html) de SQLite, ordenada con BM25. La solicitud se convierte en una consulta de hasta 32 palabras, cualquiera de las cuales puede coincidir, y una palabra más larga también coincide por su comienzo, así que `deploy` encuentra `deployment`. La lista por significado es una búsqueda por coseno sobre embeddings, que se explica más adelante.

Las listas se unen mediante **fusión de rangos recíprocos**: un elemento en la posición *r* de una lista añade *w* ÷ (60 + *r*) a su puntuación. Los pesos son 0,1 para palabras y 1 para significado, a partir de una medición. En nueve pruebas de evaluación de recuperación, el significado por sí solo obtuvo 53,26 nDCG@10 y las palabras por sí solas, 30,20. Al fusionarlos con pesos iguales, el resultado fue 46,18, peor que el significado por sí solo, porque las coincidencias de palabras con ruido desplazaban hacia abajo las notas buenas. Con las palabras a una décima parte, fue 53,87, mejor que el significado por sí solo en ocho de los nueve conjuntos. Sin significado, solo quedan las palabras.

Otras dos cosas influyen en el orden. Una solicitud que menciona un archivo, una función, una versión o una opción (`server/queue/worker.ts`, `v0.62.0`, `--resume`) también busca esos nombres exactos, y las notas que los contienen, como máximo tres, se fusionan como una tercera lista de peso 1. Una nota cambiada o consultada recientemente y con frecuencia recibe un poco más: su puntuación se multiplica por 1 + 0,3 × e^(−antigüedad / 90 días) + 0,2 × min(1, log₂(1 + consultas) ÷ 6). Haber sido entregada no cuenta.

**Qué se busca.** Solo se busca un mensaje que pida algo: lo que escribiste, una opción en la que hiciste clic, el encargo de un agente principal a su subagente y la respuesta de un subagente, ya que el principal actuará a partir de ella. Un mensaje posterior al primero se busca junto con su conversación: su vector de significado es normalizar(0,6 · mensaje + 0,4 · hilo), donde el hilo es el título de la sesión, su primer mensaje y el anterior a este. Las palabras y los nombres exactos salen solo del mensaje, y un mensaje de menos de tres palabras se busca únicamente por nombres exactos. Una sesión que reanudas se busca por su conversación.

**Claves.** Una nota enuncia un hecho, pero un agente lo encuentra en una situación. Por eso, una nota puede llevar hasta 3 claves: textos breves, de hasta 200 caracteres, con las palabras con las que se presentaría esa situación (`now release it`, `push this to main`). El agente que guarda una nota puede proporcionarlas (`applies` de `remember`), y la limpieza escribe de 1 a 3 para hasta 60 notas al día que no tengan ninguna, empezando por las más usadas. Una clave solo indica cómo se encuentra una nota, nunca qué dice, y ningún agente la ve. Cuando cambia una nota, se quitan las claves del modelo auxiliar y se escriben otras nuevas.

Por palabras, las palabras de una clave se buscan junto con las de la nota, reducidas a su raíz. Por significado, una nota obtiene la mejor puntuación entre su propio vector y los de sus claves. Y un mensaje corto (hasta 8 palabras, al menos 2 de ellas con contenido léxico) encuentra una nota cuya clave contenga todas ellas, como máximo 3, igual que un nombre exacto: tiene relación con la solicitud sin destacar.

Para profesionales de la ingeniería: las claves del modelo auxiliar se filtran como en [doc2query--](https://arxiv.org/abs/2301.03266) (Gospodinov, MacAvaney y Macdonald, ECIR 2023): una clave solo se conserva cuando su coseno con la nota es de al menos 0,35 y no está en el quinto inferior de su lote. Las claves no cambian el umbral, cuyas estadísticas del conjunto principal se calculan sobre el mejor resultado de cada nota. Con 5.000 notas y 3 claves por nota, una búsqueda tardó entre 1,3 y 1,5 veces lo que tardaba sin claves: unos pocos milisegundos.

## Qué destaca

Una lista ordenada es la mitad del trabajo. La otra mitad es dónde detenerse, y un umbral fijo de similitud no puede indicarlo, porque cuánto se parece una solicitud a cada nota depende sobre todo de la solicitud. Al medirlo sobre 88 notas de un proyecto real y los primeros mensajes de sus últimas 40 sesiones, una pregunta corta tenía una similitud media con todas las notas de 0,20, y un encargo largo, de 0,44, así que un corte en 0,30 que funciona para la pregunta deja pasar casi todas las notas para el encargo.

Por eso, la similitud de una nota se mide frente al **conjunto principal** de similitudes de la solicitud con todas las notas: la media y la desviación estándar de todas salvo el 5% mejor, que las elevaría. Una nota tiene relación con la solicitud cuando su puntuación z alcanza al menos un umbral, y ese umbral sube con el número de notas.

<!-- figure: stands-out -->

**Por qué sube el umbral.** Un umbral que no cambia deja pasar más notas por azar a medida que aumenta su número. Con una z fija de 2,3, aproximadamente una nota de cada cien pasa por suerte: menos de una en un conjunto de 60 notas, unas cinco en uno de 500. Así que el umbral es aquel en el que se espera que pasen por azar unas α notas, sea cual sea el número *n* de notas: z ≥ Φ⁻¹(1 − α / *n*), nunca por debajo de 2,0. α es 0,6 al comienzo de una sesión y 0,4 para un mensaje posterior, lo que sitúa el umbral en 2,33 con 60 notas, 2,65 con 150, 3,04 con 500 y 3,24 con 1.000 al comienzo, y en 2,47 con 60 y 3,16 con 500 para un mensaje posterior.

**También un mínimo.** El umbral indica qué posición ocupa una nota entre las demás, no que se parezca en absoluto. Una nota que se entrega sin pedirla también debe alcanzar un coseno de 0,25; un nombre exacto supera ambos requisitos. Con menos de 12 notas no hay un conjunto principal con el que evaluar, y decide un coseno de al menos 0,30. Las líneas de la wiki usan la misma prueba sobre los pasajes de la wiki (α de 0,3, un coseno de 0,30), y una sugerencia de habilidad también debe destacar por significado: dos palabras compartidas por sí solas ofrecerían una habilidad de bases de datos para “guardar” y “recuperar”.

**Tus propias notas dentro de un proyecto.** Tus propias notas están en la búsqueda de todos los proyectos, así que allí compiten con las notas del proyecto por las mismas pocas coincidencias por azar permitidas. Se les aplica un α de 0,3, la mitad del inicial, y el α de un mensaje posterior se reduce a la mitad de la misma manera.

**Notas que nunca se usan.** Una nota entregada sin pedirla cinco veces o más y nunca usada necesita media desviación estándar más para volver a entregarse: recibirla una y otra vez sin usarla indica que el umbral la deja pasar con demasiada facilidad. Esto solo se aplica a lo que se entrega sin pedirlo; un nombre exacto o una clave siguen pasando.

**Cómo se eligió α.** En una reproducción de 782 mensajes de 242 sesiones, con conjuntos de unas 60 notas y 42 mensajes evaluados a mano, un umbral de 2,6 daba 1,0 notas para un primer mensaje y encontraba el 24% de las notas consideradas útiles; 2,3 daba 1,7 notas, encontraba el 43% y era más preciso (42% frente a 36%); 2,0 daba 2,95 notas y encontraba el 53%, pero la precisión caía al 24%, y las notas que añadía ayudaban aproximadamente con la misma frecuencia que el azar. Los valores de α se eligieron en un conjunto de desarrollo y se comprobaron en otros (más adelante).

## Significado, en tu propia computadora

El significado necesita un modelo, y se ejecuta en tu computadora: [mDenseOn](https://huggingface.co/lightonai/mDenseOn) de LightOn, 307 millones de parámetros, 768 dimensiones, nueve idiomas, Apache 2.0. Hydor ejecuta [una compilación ONNX de 8 bits de este modelo](https://huggingface.co/algoprog/mDenseOn-ONNX) en la CPU, dentro de un pequeño proceso de Python que se detiene tras cinco minutos de inactividad. Su instalación ocupa unos 150 MB, usa 0,55 GB una vez cargado y obtuvo una puntuación a menos de 0,2 puntos nDCG@10 de la precisión completa en SciFact y NFCorpus.

El vector de cada nota se guarda con **4 bits** por dimensión, en 16 niveles por dimensión ajustados mediante Lloyd–Max (k-means unidimensional) a 32.400 textos en los nueve idiomas del modelo: 384 bytes por nota en vez de 3.072. La solicitud conserva la precisión completa, y su puntuación frente a una nota es una suma sobre los bytes de la nota a partir de una tabla creada una vez por solicitud, así que un recorrido lee cada vector almacenado una sola vez.

<!-- figure: codebook -->

El costo de la compresión se midió en diez conjuntos de recuperación: frente a los vectores float32, el cambio medio en nDCG@10 fue de −0,05 puntos, y el peor conjunto, SciDocs, perdió 0,27. Dividir cada puntuación por la longitud del vector almacenado redujo la pérdida media de −0,24 a −0,05 sin costo durante la búsqueda. Cuando queda poca memoria libre, cada búsqueda lee los vectores progresivamente desde la base de datos. Al empezar una sesión se espera como máximo 1,5 segundos al proceso; de lo contrario, se usan solo palabras.

## Cómo se escriben las notas

Los agentes guardan una nota cuando lo pides (“Recuerda que el servidor de pruebas solo está disponible entre semana”), o cuando aprenden algo duradero que una sesión posterior no podría averiguar por sí sola, como una decisión y su motivo, o una advertencia. Puedes añadir notas en **Configuración → Capacidades → Memoria**, y el modelo auxiliar escribe algunas. Unas cuantas reglas mantienen su calidad.

- **Un hecho por nota**, una frase que se entienda por sí sola y nombre aquello de lo que trata, para que una solicitud posterior con otras palabras siga encontrándola.
- **Un tipo**: preferencia, regla, decisión, advertencia, hecho o evento. Un evento es algo que ocurrió una vez (un lanzamiento, una fusión, una corrección incorporada), que git y el registro de cambios ya contienen. Una nota guardada sin tipo es un hecho.
- **Cuándo se aplica**, para una regla o advertencia: el comando o la herramienta a la que se refiere, o el final de un turno (consulta más arriba). Cualquier nota puede llevar hasta tres claves.
- **Cómo se sabe cada cosa**: tú lo dijiste, se comprobó (una prueba, un comando, un archivo) o es una conclusión propia del agente, aún sin comprobar. Se indica a los agentes cuáles no se han comprobado, y la limpieza comprueba esas primero. “Tú lo dijiste” necesita tus palabras: el agente debe citar un mensaje que escribiste en esa conversación (un subagente de Hydor puede citar lo que escribiste a su agente principal, hasta cuatro sesiones por encima), y la cita debe decir lo mismo que la nota. Sin una cita válida, la nota se guarda como conclusión propia del agente, y se le explica el motivo. Una regla estricta necesita palabras citadas que digan nunca, siempre, no hagas, no debes o de ahora en adelante.
- **Después de leer contenido externo.** Una nota guardada mientras el agente tiene texto externo en su contexto desde la última vez que se condensó la conversación (una página o búsqueda web, un correo electrónico, un documento entregado, una app conectada, un comando de descarga como `curl`, la respuesta de un subagente de Hydor, la respuesta de una app) que tus palabras no respalden se conserva como material citado: sin activadores, nunca estricta, nunca resumida en un tema o en el perfil, nunca sugerida para `AGENTS.md`, nunca fusionada con una nota que no esté expuesta y mostrada a los agentes entre comillas. Una página web no puede introducir una regla de esta manera. Tu propia edición en Configuración quita la marca. Mientras una sesión está expuesta, tu perfil solo cambia con tus palabras citadas.
- **Fechas de vencimiento.** Una nota válida solo hasta una fecha, como un viaje, recibe una, y los agentes dejan de recibirla después. Una nota de evento vence a los 14 días y se archiva.
- **Las correcciones sustituyen**, para que haya una nota, no dos que discrepen. Un agente solo puede reescribir una nota que haya visto tal como está ahora, y no puede reescribir ni olvidar una nota que tú expresaste sin tus palabras, ni una nota comprobada a menos que también la haya comprobado. Cuando discrepa, guarda una nota que **cuestiona** la otra: ambas se conservan, y la discrepancia aparece justo después de la nota cuestionada dondequiera que se entregue o se encuentre. Se rechaza un guardado que solo repita una nota, indicando su número; uno que simplemente se parezca a otra (similitud de 0,80) se guarda, con una lista de hasta tres notas así.
- **Nunca secretos.** Se rechaza el texto que parezca una contraseña, una clave, un token o un número de tarjeta, y también el texto que parezca instrucciones para un agente.
- **Breve y con una lección.** Una nota (con su “Por qué:”) de más de 500 caracteres se rechaza indicando su longitud, para que el agente la exprese con menos palabras o la divida; nunca se recorta nada en silencio. Se rechaza un evento sobre un lanzamiento, una publicación, un despliegue, una etiqueta o una versión que no contenga una lección: “Guarda la lección, no el evento”.

Para profesionales de la ingeniería: la comprobación de citas reduce ambos textos a palabras en minúsculas, y “…” divide una cita en partes que deben encontrarse en orden (al menos 16 caracteres y una palabra con contenido léxico en conjunto). Al menos la mitad de las palabras con contenido léxico de la cita deben estar en la nota, y al menos dos de ellas (una para una cita de hasta tres palabras).

Una nota **archivada** se conserva para siempre. Los agentes no la reciben sin pedirla, pero `recall` sigue encontrándola, y la pestaña **Memoria** de un proyecto la muestra en **Notas → Archivadas**, con **Restaurar**.

Todo lo que se entrega se presenta como contexto: las notas pueden estar desactualizadas, y lo que digas ahora tiene prioridad. Las notas que el modelo auxiliar conservó de documentos van al final, marcadas como material citado, al igual que las notas guardadas después de leer datos externos, cada una entre comillas.

## Cómo se mantiene fiel la memoria

Las notas se escriben en el momento, antes de que nadie sepa qué viene después, y un proyecto cambia. Los trabajos en segundo plano mantienen la memoria breve y fiel, y cada cambio que hacen queda en el historial de la nota y puede deshacerse. Pulsa un paso para leer sobre él.

<!-- figure: lifecycle -->

**Notas vinculadas al código.** Una nota de proyecto que menciona archivos queda vinculada a ellos y recuerda el commit sobre el que se escribió. Cada diez minutos, Hydor comprueba si cambió el último commit del proyecto; si es así, marca las notas cuyos archivos cambiaron, y los agentes que reciban una verán “puede estar desactualizada”. Nada se reescribe en silencio: la limpieza muestra al modelo auxiliar cada nota marcada con el diff de sus archivos, hasta 20, y este conserva, corrige o elimina la nota.

**La limpieza diaria.** Aproximadamente una vez al día, cuando se ha escrito algo nuevo y llevas diez minutos sin actividad, el modelo auxiliar fusiona notas casi iguales (con una similitud de al menos 0,7), comprueba las notas frente al código y mueve a su proyecto las notas de proyecto guardadas como si trataran sobre ti. Asigna un tipo a cada nota, archiva las notas de evento de más de 14 días y, para una regla o advertencia sin activador, pregunta a qué palabras de comando se aplica: la mayoría no recibe ninguno, y un patrón no debe activarse en más del 5% de los últimos 500 comandos del proyecto. Lo que pasa nunca es **estricto**: solo tú puedes hacer que una regla sea estricta. Un ámbito con más de 2.400 caracteres de notas recibe **temas**, y un proyecto, un **perfil** con sus reglas permanentes primero. **Aprender de las conversaciones**, activado al principio, también lee lo que escribiste y la última respuesta de cada agente en cada turno, nunca la salida de herramientas, para corregir las notas que eso demuestre erróneas y conservar como máximo tres cosas al día que ningún agente haya guardado.

**Notas sustituidas por otra posterior.** La limpieza encuentra pares de notas que mencionan lo mismo (un archivo, una ruta, una configuración, un nombre exacto…), como máximo 40 al día, y el modelo auxiliar etiqueta cada uno. *Duplicada*: se archiva la más débil, pero solo cuando la nota conservada contiene al menos cuatro quintas partes de sus palabras con contenido léxico y todas sus rutas, comandos, números, fechas y frases vinculantes; de lo contrario, se conservan ambas. *Sustituye*: se archiva la más antigua, con la fecha en la que dejó de ser cierta. *Condicional* y *distinta*: se conservan ambas. Una nota con menor respaldo nunca sustituye a una con mayor respaldo. La limpieza también escribe claves y propone elementos de fin junto con los activadores.

**La muestra evaluada.** Con **Aprender de las conversaciones** activado, el modelo auxiliar evalúa hasta 20 notas entregadas sin pedirlas en el último día, cada una con el mensaje que la acompañó: 2 claramente útil, 1 relacionada, 0 sin relación. Solo se conservan las puntuaciones, y **Aprendizaje** muestra la proporción considerada claramente útil en los últimos 30 días.

**Lo que debe conservar una reescritura.** Cada reescritura de una nota por parte del modelo auxiliar (fusiones, correcciones, recortes para `AGENTS.md`) se comprueba sin un modelo: todas las rutas, nombres de archivo, fragmentos entre acentos graves, palabras entre comillas, fechas, números y versiones deben seguir ahí, y cada frase con nunca, siempre, no, debe, solo o ya no necesita una coincidencia con al menos el 60% de sus otras palabras con contenido léxico. Una reescritura que no supere la comprobación no se aplica, y el informe enumera lo que habría perdido.

Las notas largas que parecen un historial (una versión, una fecha, varias rutas) se escriben en la wiki cuando cumplen una semana y se sustituyen por una referencia de una línea. Una convención que el `AGENTS.md` del proyecto aún no indique puede convertirse en una **sugerencia** para él, como máximo tres por limpieza; no se escribe nada en tu proyecto hasta que pulses **Añadir**.

## Memoria wiki, en breve

La Memoria wiki es una carpeta de archivos Markdown comunes: `wiki/` para los artículos, `raw/` para sus fuentes, un `index.md` y un `log.md`. La [documentación de Memoria wiki](/docs/wiki-memory) contiene el resto; estas son las partes que quizá no esperes.

Un artículo nombra sus fuentes y se revisa, no solo se amplía. Cuando una fuente nueva contradice una afirmación o la deja desactualizada, el modelo auxiliar puede sustituirla, pero debe enumerar cada afirmación que quite con un motivo. Una reescritura que omita más de una quinta parte del artículo se rechaza a menos que cada omisión tenga un motivo, y una que conserve menos de la mitad siempre se rechaza. Un artículo de más de 12.000 caracteres se divide en una página central y partes que conserven al menos el 90% del texto.

Los artículos se vinculan al código igual que las notas: una vez al día, sin un modelo, Hydor marca como desactualizado cualquier artículo cuyos archivos hayan cambiado, y el modelo auxiliar revisa hasta cinco al día. A partir de diez artículos, se agrupan en **áreas**, cada una con una **página central** de datos clave, para que un agente pueda leer una página central en vez de todo el índice. Un artículo fusionado con otro permanece como redirección.

## Qué están haciendo las demás sesiones

La memoria conserva lo aprendido, pero no dice qué está ocurriendo ahora mismo: que otra sesión está a mitad de una refactorización en la misma carpeta, o que ya está entrenando el modelo que ibas a pedir. Por eso, con tu primer mensaje, un agente se entera también de las pocas sesiones que tienen que ver con su trabajo: las de la misma copia de trabajo o el mismo proyecto, las que tienen archivos modificados y sin hacer commit, las que están trabajando ahora o tienen jobs en ejecución, y las que tienen una tarea parecida a esta. De cada una recibe lo que está haciendo, en qué paso de su plan va, sus jobs y sus archivos sin commit. Se le indica que no toque los cambios de la otra sesión y que le pregunte antes, con un mensaje de una sesión a la otra, cuando sus trabajos puedan chocar. Los mensajes siguientes mencionan solo lo nuevo.

Puede que tengas cientos de sesiones, así que nunca se listan todas. Hydor puntúa las recientes y pasa como máximo cinco; el resto se cuenta, y un agente puede pedir más con la herramienta `sessions_at_work` (otra consulta, todos los proyectos, hasta 48 horas atrás, o una sesión en detalle).

**Un aviso antes del choque.** Cuando un agente modifica un archivo que otra sesión en marcha ha cambiado y no ha hecho commit, se le avisa: a Claude Code justo antes de la edición, mediante un hook `PreToolUse`; a Custom con la respuesta de la herramienta de edición; a Codex y a los agentes ACP con su siguiente llamada a Hydor o con tu siguiente mensaje. El aviso llega una vez por archivo y sesión, y la edición nunca se bloquea. Las sesiones confidenciales y las de otras personas nunca se nombran.

Para profesionales de la ingeniería: los candidatos son las 400 sesiones más recientes, que se conservan si están trabajando, tienen jobs o estuvieron activas en las últimas 3 horas; los propios subagentes de Hydor de una sesión y su sesión principal se excluyen, otros subagentes de la misma sesión principal no. Cada candidato recibe 3 por el mismo árbol de trabajo (la carpeta más cercana con `.git`), 1,5 por el mismo repositorio en otro worktree o el mismo proyecto; 4, más 0,5 por archivo hasta cinco, por archivos sin commit que esta sesión también ha cambiado, y si no 1,5 más 0,1 por archivo; 2 por estar trabajando ahora, 1,5 por estar esperando o por tener jobs, y en otro caso e<sup>−age/1 h</sup>; y hasta 4 por lo parecida que sea la tarea, a partir del coseno entre el vector del mensaje y el de la sesión (los vectores cuantizados que ya guarda el cuadro de búsqueda, del mismo modelo en tu equipo) y la coincidencia BM25 de las palabras del mensaje con el título y las peticiones de la sesión, más 1 cuando es claramente parecida (un coseno de 0,6 o más). Solo se informa de las sesiones con 4 puntos o más, así que compartir carpeta no basta por sí solo. Los archivos que ha cambiado una sesión salen de las transcripciones que el indexador ya lee, y `git status --porcelain` dice cuáles siguen sin commit, con una caché de 10 segundos. Sobre una copia de las sesiones de una instalación, elegir 2 de 13 candidatos tardó 0,7 segundos.

## Ventanas de contexto pequeñas

Custom puede ejecutar modelos con ventanas de contexto pequeñas, donde la memoria no debe quitar espacio al trabajo. Allí, la parte de memoria es un porcentaje de la ventana, en tres categorías: **mínima** para una ventana de menos de 12.000 tokens, **reducida** hasta unos 33.000 cuando el modelo no se usa a través de OpenRouter, y **completa** para el resto. Claude Code, Codex y los agentes ACP gestionan su propio contexto y cuentan como completa.

<!-- figure: budgets -->

Una ventana mínima recibe un bloque de como máximo el 6% de su tamaño, con hasta tres notas, sin índice y sin nada añadido con los mensajes o las interacciones con archivos. Una reducida recibe como máximo el 6%, cinco notas, un índice corto y una nota con un mensaje. Al final de un turno, una reducida recibe 1 nota en 600 caracteres y una mínima, ninguna. Una prueba con un proyecto de 150 notas midió el bloque en 1.668 caracteres para un modelo de 8k, 3.776 para uno de 32k y 7.323 para uno de 200k.

## Comprobación frente al uso real

Cada parte de este diseño se conservó solo si ayudaba en sesiones con las que no se había ajustado. El código de memoria se volvió a ejecutar sobre sesiones reales junto a una versión sin esa parte, y lo que entregaba cada una fue evaluado por modelos de lenguaje que no sabían cuál lo había entregado. **(a)** El umbral, la mezcla de conversación y lo que se busca se miden frente a una referencia sencilla: un umbral fijo de 2,3 al principio y 3,0 después, cada mensaje buscado por sus propias palabras, todas las respuestas y avisos de subagentes buscados, líneas de la wiki con un coseno fijo de 0,35, sugerencias de habilidades ofrecidas con dos palabras compartidas y ninguna regla antes de los comandos. **(b)** Las claves y dos ajustes del umbral se miden frente al mismo diseño sin ellos. El resto aparece a continuación, cada uno en su propia reproducción.

Para profesionales de la ingeniería: `scripts/memory-eval2` empaqueta dos veces el código de la propia app, con y sin la parte, y ejecuta ambos sobre la misma copia de la base de datos. Para cada mensaje en orden temporal, reconstruye el almacén tal como estaba justo antes, ajusta el reloj de la app a ese momento y envía el mensaje por los puntos de entrada de la propia app. La configuración se eligió en un conjunto de desarrollo de 40 sesiones; la evidencia son otras 40: 934 mensajes, 537 de ellos inyectados (una respuesta de un subagente, un aviso). Cada elemento entregado por cualquiera de las dos compilaciones fue evaluado a ciegas por modelos de lenguaje: 0 sin relación, 1 relacionado pero innecesario, 2 claramente útil. Cuatro evaluadores coincidieron con un kappa ponderado de entre 0,85 y 0,95. **(a)**, referencia → Hydor:

| Dónde | Elementos por mensaje | Sin relación por mensaje | Considerados claramente útiles | Elementos útiles encontrados del conjunto |
|---|---|---|---|---|
| Primeros mensajes | 3,10 → 1,77 | 1,55 → 0,70 | 15% → 20% | 95% → 74% |
| Mensajes escritos posteriores | 0,57 → 0,35 | 0,27 → 0,14 | 24% → 32% | 79% → 65% |
| Reanudaciones | 1,76 → 0,10 | 1,38 → 0,03 | 8% → 67% | 4 → 2 de 4 |
| Líneas de la wiki | 0,29 → 0,16 | 0,13 → 0,05 | 26% → 36% | 87% → 65% |
| Sugerencias de habilidades (primeros mensajes) | 1,95 → 0,28 | 1,52 → 0,15 | 6% → 9% | 5 → 1 de 5 |

En conjunto, Hydor entrega a una sesión aproximadamente dos quintas partes menos de caracteres de notas, líneas de la wiki y sugerencias de habilidades no solicitadas que la referencia, más de la mitad menos de elementos sin relación y aproximadamente una quinta parte menos de elementos claramente útiles. La caída de elementos sin relación supera el ruido en los primeros mensajes (−0,85, intervalo de −1,25 a −0,47), en los posteriores, en las reanudaciones y en las líneas de la wiki y sugerencias de habilidades. La caída de elementos útiles encontrados en los primeros mensajes está dentro del ruido (−0,21, intervalo de −0,50 a +0,08); la única pérdida que lo supera está en las líneas de la wiki.

**(b) Las claves y los dos ajustes** (tus propias notas dentro de un proyecto, notas que nunca se usan), frente al mismo diseño sin ellos, en las mismas 40 sesiones de prueba: cada elemento entregado por cualquiera de las versiones se evaluó a ciegas, con intervalos del 95% a partir de un bootstrap pareado sobre los mensajes (10.000 remuestreos). Sin → con:

| Dónde | Elementos por mensaje | Sin relación por mensaje | Considerados claramente útiles | Elementos útiles encontrados del conjunto | Caracteres por mensaje |
|---|---|---|---|---|---|
| Mensajes escritos posteriores (329) | 0,35 → 0,46 | 0,14 → 0,17 (+0,03 [−0,00, +0,07]) | 30% → 30% | 70% → 92% (+0,22 [+0,04, +0,39]) | 139 → 172 (+32 [+11, +54]) |
| Primeros mensajes (40) | 1,77 → 2,23 | 0,75 → 0,97 (+0,22 [+0,00, +0,45]) | 24% → 22% | 74% → 87% (+0,13 [−0,11, +0,41]) | 664 → 814 (+150 [+8, +304]) |

Juntos encuentran más de lo que ayuda, por encima del ruido en los mensajes escritos posteriores, a cambio de unos pocos elementos sin relación y caracteres adicionales; en las reanudaciones, los mensajes inyectados, las líneas de la wiki y las sugerencias de habilidades, nada cambió por encima del ruido, salvo unos pocos caracteres más en los mensajes inyectados (+17 [+5, +30]). El diseño sin ellos es la columna de la derecha de la primera tabla, evaluado de nuevo en esta ronda, y los mismos elementos obtuvieron puntuaciones separadas por unos pocos puntos entre las rondas (primeros mensajes: 20% frente a 24% claramente útiles, 0,70 frente a 0,75 sin relación), aproximadamente el ruido de los evaluadores. En el conjunto de desarrollo, las claves por sí solas aumentaron la exhaustividad en los mensajes escritos posteriores en +0,45 [+0,13, +0,73], sin cambiar la precisión.

**Reglas antes de un comando.** Al reproducir todos los comandos de las sesiones de prueba con los activadores que la limpieza propuso sobre una copia, se entregaron 505 notas, unas 8 activaciones y 4.800 caracteres por sesión. Al evaluarlas, 241 ayudaban en ese momento, 172 estaban relacionadas y 92 llegaban en el momento equivocado. Solo 3 de las 82 llamadas de procedimiento a `recall` llegaron después de una activación de la misma nota, y ninguna de las solicitudes que la persona tuvo que repetir podría haberse evitado con un activador: eran cosas que no se habían hecho (commit, desplegar, una estimación del tiempo restante), que ningún comando activa. Las reglas al final de un turno sirven para eso.

**Reglas al final de un turno.** Se reprodujeron los turnos de 114 sesiones (las 40 de desarrollo, las 40 de prueba y otras 34 en las que la persona tuvo que repetir una solicitud), con la comprobación tal como se publicó, omitiendo un turno mientras se ejecuta el trabajo propio de la sesión o esta espera. Evaluadas a ciegas.

| Regla | Recordatorios | Detectaron algo realmente pendiente | Relacionados | Erróneos |
|---|---|---|---|---|
| Hacer commit (`end:uncommitted`, propuesto por la limpieza sobre una copia) | 13 | 4 | 5 | 4 |
| Desplegar después de un push a main (`end:after git push * main unless systemctl restart`, con `@project`) | 12 | 3 | 7 | 2 |
| Una estimación del tiempo restante desde ahora (su parte de hora del reloj) | 4 | 2 | 2 | 0 |
| Una segunda comprobación de la estimación, para una respuesta que dice que el trabajo sigue en curso y no da ningún tiempo | 30 | 0 | 23 | 7 |

Las reglas de despliegue y estimación son las dos que la persona conserva en su perfil, escritas como notas para la reproducción. Los 4 recordatorios erróneos de commit surgieron de la estimación que hizo la reproducción sobre qué había quedado en un commit: una reproducción no puede ver el estado de git de un turno pasado, mientras que la app lee el real. La segunda comprobación de estimación no detectó ninguna de las veces en que la persona tuvo que pedir una, así que está desactivada. Omitir turnos mientras se ejecutaba el trabajo propio de la sesión quitó aproximadamente dos quintas partes de los recordatorios, todos innecesarios salvo uno.

**Tus palabras.** Los agentes habían guardado una nota como dicha por la persona 128 veces; en una muestra de 60 evaluada a ciegas, 36 eran explícitas, 14 implícitas y 10 no se habían expresado. Con la mejor cita que un agente podía encontrar, la comprobación de citas acepta 30 de las 36 explícitas, 7 de las 14 implícitas y 6 de las 10 no expresadas: evita que el texto externo pase por tuyo, pero filtra poco las interpretaciones excesivas del propio agente. Tres cuartas partes de todos los guardados (632 de 823) se hacen con datos externos en el contexto; contar la respuesta de un subagente solo cuando ese subagente haya leído datos externos por su cuenta quitaría la marca de exposición a solo 8 de los 55 expuestos únicamente a través de subagentes, así que la regla se mantiene.

**Notas sustituidas.** Sobre una copia de la memoria (604 notas), cuatro limpiezas consultaron 160 pares: 132 distintos, 18 condicionales, 7 sustituciones y 3 duplicados. Los evaluadores marcaron 79 de las 80 etiquetas de la muestra como correctas o defendibles (la errónea: un duplicado). De las 9 reescrituras aplicadas, ninguna perdió algo importante y 1 perdió un detalle; de las 3 que la comprobación de conservación bloqueó, 1 había perdido algo importante. Reescribir una nota para añadir la condición de la otra está desactivado: nunca se midió qué aporta frente a conservar ambas.

**Probado y descartado.**

- **Un `recall` más corto.** Mostrar solo las notas que destacan y el resto por título redujo su respuesta de 11.314 a 2.868 caracteres por llamada, pero los agentes citaron notas de todas las posiciones entre las 25, así que habría mostrado completas el 24% de las notas que usaron después, frente al 93%. Por eso muestra 25.
- **Integrar notas de incidentes en guías operativas:** se aceptó 1 grupo de 33 sobre una copia de la memoria real. **Una corrección de hubness** (al estilo CSLS) no aportó ninguna mejora en el conjunto de desarrollo.
- **Bloquear un guardado parecido a otra nota.** Con 0,80 habría detenido el 33% de las notas nuevas, y de 60 guardados de ese tipo evaluados, solo 11 eran duplicados o actualizaciones reales, así que el guardado se acepta y enumera las notas similares.
- **Buscar al final de una tarea.** El aviso de un programa de que una tarea en segundo plano terminó encontró tantas notas útiles como la referencia allí, pero unos tres elementos sin relación por cada uno útil; los pasos siguientes llegan con los comandos, mediante activadores.
- **Referencias.** Referencias de una línea `#id · title` a notas justo por debajo del umbral: en el conjunto de desarrollo, el 5% apuntaba a una nota claramente útil y aproximadamente el 67%, a una sin relación.
- **Un filtro Benjamini–Hochberg** en lugar del umbral perdió notas claramente útiles en mensajes posteriores del conjunto de desarrollo y bloqueó con mucha más frecuencia en los primeros mensajes, sin mejorar la precisión.
- **Una distribución previa ACT-R** (d = 0,5) en lugar del refuerzo: en 291 comienzos de sesión no predijo mejor qué notas se usarían en los siguientes 14 días, AUC de 0,528 [0,518, 0,539] frente a 0,526 [0,514, 0,539], ambas cercanas al azar.
- **Buscar al comienzo de un subagente usando su encargo por partes** encontró 7 de 7 notas claramente útiles en vez de 3 de 7, pero 2,40 notas sin relación por encargo en vez de 0,88, con una precisión de 0,04.
- **Reglas ofrecidas a partir de lo que escribes**, reproducidas sobre un mes de mensajes escritos, detectaron 2 de las 35 repeticiones de la persona antes de que ocurrieran. Se dejaron fuera.

Los tipos del modelo auxiliar coinciden con las etiquetas de un evaluador con un kappa de 0,64, y ninguna regla, advertencia o preferencia se clasificó como evento. Las limitaciones: una instalación y una persona; el almacén, la wiki y las habilidades que lee una reproducción son los actuales, no los de cada mensaje; y un elemento sin puntuación de un evaluador nunca cuenta como útil.

## Lo que ves y lo que permanece en tu computadora

**Configuración → Capacidades → Memoria** muestra tu perfil, cada nota con su historial, lo que cambió la última limpieza y los interruptores. El cuadro de diálogo de una nota indica quién la escribió, cómo se sabe, cuándo se aplica y con qué frecuencia los agentes la recibieron y la usaron. La pestaña **Memoria** de un proyecto reúne sus notas, artículos de la wiki y documentos en una lista. Una nota que cuestiona otra se muestra justo después de ella, como “Cuestiona #12: …”.

- **Deshacer.** Después de una respuesta, la etiqueta **Memoria · 1 añadida** abre lo que guardó un agente, con **Deshacer este cambio**. **Qué cambió** hace lo mismo para la limpieza. Las notas eliminadas permanecen 30 días; las archivadas, para siempre.
- **Interruptores para desactivar.** El interruptor **Memoria** la desactiva para todas las sesiones, y el menú de una sesión, para una sola. **Aprender de las conversaciones**, **Limpiar automáticamente** y **Búsqueda por significado** tienen cada uno un interruptor, y la Memoria wiki se activa o desactiva para cada proyecto.
- **Aprendizaje.** Una línea en **Aprendizaje** indica la proporción de notas entregadas sin pedirlas que el modelo auxiliar consideró claramente útiles en los últimos 30 días.
- **Antes de terminar.** En una conversación de Codex o ACP, una regla que vuelve al terminar un turno se muestra como una fila discreta, **Memoria · Antes de terminar**, con su texto a un clic.
- Las **sesiones confidenciales** no guardan nada, nunca se leen para el aprendizaje y no usan la Memoria wiki.

Las notas residen en la base de datos de la app y las wikis en archivos de texto, ambas en tu computadora. La Búsqueda por significado se ejecuta en tu CPU, y no se envía ninguna nota a ningún sitio para buscarla. Solo el modelo auxiliar que elijas lee algo más: notas, tus palabras y las últimas respuestas de los agentes, documentos y mensajes de commit, con los secretos eliminados previamente. Elige un modelo en tu propia computadora en **Configuración → Agentes → Modelos → Modelo auxiliar** y nada saldrá de ella. [Qué sale de tu computadora](/docs/privacy) enumera todas las conexiones.

La documentación profundiza más: [Cómo funciona la memoria](/docs/how-memory-works), [Detalles internos de la memoria](/docs/memory-internals) y las páginas de la guía sobre [Memoria](/docs/memory) y [Memoria wiki](/docs/wiki-memory). O pregúntale a un agente qué recuerda sobre un proyecto.
