---
title: Cómo recuerda Hydor: una memoria para todos los agentes
description: Cómo encuentra Hydor las pocas notas que vale la pena darle a un agente, se las entrega en el momento justo y las mantiene ciertas, con lo que medimos al reproducir sesiones reales.
date: 2026-10-31
tags: Memoria, Por dentro
cover: /img/blog/how-hydor-remembers/cover.webp
coverAlt: Pequeñas tarjetas luminosas flotan sobre agua oscura, cada una unida por un hilo de luz a un punto brillante en el centro, desde donde se expanden ondas.
og: /img/blog/how-hydor-remembers/og.jpg
order: 1
---

Dile a un agente que el servidor de pruebas se apaga los fines de semana y lo recordará toda la tarde. Abre mañana una nueva sesión y volverá a preguntártelo. Pasa de Claude Code a Codex y lo explicarás por tercera vez. Te has convertido en la memoria que lleva los datos de un agente a otro.

La solución obvia es un archivo de notas que todos los agentes leen al empezar. Funciona hasta que el archivo crece. A los pocos meses, un proyecto tiene cientos de notas, casi ninguna sobre la tarea del momento, y cada sesión paga por leerlas todas.

Así que guardar una nota es la parte fácil. Lo importante viene después: encontrar, entre cientos, la única nota que tiene que ver con una solicitud, entregarla antes del error y no después, y darse cuenta de cuándo ha dejado de ser cierta. Este artículo sigue la nota del servidor de pruebas por esas tres etapas.

Todas las figuras son interactivas. Las que buscan usan 88 notas que inventamos para una tienda web de ejemplo, puntuadas por el mismo modelo y el mismo código que se ejecutan en la app.

## Una memoria, todos los agentes

En [Hydor](/), Claude Code, Codex, Custom (el agente propio de Hydor, para cualquier modelo) y los agentes que hablan ACP, como Gemini CLI, comparten un mismo conjunto de notas. Las memorias propias de Claude Code y Codex están desactivadas en estas sesiones, así que hay un solo lugar donde leer, corregir o deshacer lo que saben tus agentes.

Cada nota te pertenece a ti, a un proyecto o a una sesión. De eso depende quién la recibe.

<!-- figure: shared -->

Las notas son la más pequeña de tres capas:

- Las **notas** contienen un dato cada una, en una o dos frases, como el comando que ejecuta las pruebas. Los agentes reciben las que importan sin pedirlas.
- Los **artículos de la wiki** son más largos y están enlazados entre sí; por ejemplo, cómo encajan las partes del código de búsqueda. Los agentes reciben una línea sobre el artículo que viene al caso y lo abren si lo necesitan.
- Los **documentos** son tus archivos originales. Los agentes los buscan y los citan, pero solo cuando los piden.

Un modelo pequeño que tú eliges, el **modelo auxiliar**, mantiene llenas las capas. Lee los documentos nuevos, las conversaciones terminadas y los mensajes de commit, y anota lo que vale la pena conservar. El resto del artículo trata sobre todo de las notas, porque son la capa que tiene que hablar sin que nadie le pregunte.

<details class="more">
<summary>Cómo se guarda una nota</summary>

Una nota es una fila en SQLite: a quién se aplica (a ti, a un proyecto o a una sesión), su texto de hasta 500 caracteres, de dónde salió, cuándo vence y con qué frecuencia la recibieron y la usaron los agentes. Un proyecto es la carpeta en la que trabaja una sesión, o la raíz de su repositorio Git si lo tiene.

Las notas de otro proyecto solo aparecen cuando un agente las busca, con una excepción. Cuando una sesión ejecuta un comando en la carpeta de otro proyecto (`cd ../other && npm test`), recibe las reglas que se aplican a lo que ejecuta allí. La primera vez que ejecuta un comando o edita un archivo en esa carpeta, recibe el perfil de ese proyecto y hasta 3 reglas que hayas expresado sobre él, en un máximo de 800 caracteres. Un proyecto que se guarda su memoria para sí no entrega nada.

El modelo auxiliar se elige en **Configuración → Agentes → Modelos → Modelo auxiliar**.

</details>

## El momento justo

Una buena nota en mal momento es ruido. “Nunca hagas commit de un archivo `.env`” no le sirve de nada a un agente que está leyendo el código, y lo es todo para uno que está a punto de ejecutar `git commit`. Por eso un agente empieza con poco, y la memoria solo vuelve a hablar cuando algo nuevo afecta al trabajo. Recorre una sesión paso a paso para ver qué se añade y cuándo.

<!-- figure: session -->

La mayoría de los mensajes no añaden nada. Cuando uno lo hace, el límite es de tres notas y 1.500 caracteres. Un archivo o un comando puede traer dos notas y 800 caracteres. Lo que no se entrega queda en un índice de títulos cortos, así que el agente sabe qué puede consultar.

Todo llega presentado como contexto: puede estar desactualizado, y lo que digas ahora tiene prioridad.

<details class="more">
<summary>Cómo llegan las notas a cada agente y qué tiene que ver la caché de prompts</summary>

La caché de prompts del proveedor determina buena parte de la entrega. Claude Code y Codex reciben la explicación, los perfiles y el índice en sus instrucciones, que son iguales en todas las sesiones de un proyecto hasta que cambian sus notas, y así el proveedor puede reutilizar lo que guardó. Las notas relacionadas con tu primer mensaje llegan delante de él en un `<system-reminder>`, con hasta tres líneas de la wiki y tres habilidades que vengan al caso.

El índice se ordena según cuánto se usó cada nota, en tramos que se duplican, y después por el cambio más reciente. Así se lee igual de una sesión a la siguiente y la caché se conserva. Lo que no cabe se cuenta por área.

Para los archivos, Claude Code tiene un hook `PostToolUse`, mientras que Codex y los agentes ACP reciben las notas con tu siguiente mensaje. Custom lee la memoria por su cuenta, como un bloque que conserva hasta que condensa su conversación.

</details>

## Encontrar la nota

Alguien pregunta: “¿Puede el cliente ver el nuevo proceso de pago este sábado?” (en las figuras, “Can the client look at the new checkout this Saturday?”). La nota que necesita dice que el servidor de pruebas está apagado los fines de semana. Las dos frases no comparten ninguna palabra que valga la pena buscar, así que una búsqueda por palabras clave ni siquiera la devuelve. Un modelo de embeddings sitúa el sábado cerca de los fines de semana y coloca la nota en segundo lugar entre 88.

El significado tiene su propio punto débil. Los nombres apenas lo tienen: una ruta de archivo o un número de versión se parece mucho a cualquier otro. Por eso Hydor hace hasta tres búsquedas a la vez, por significado, por palabras y por nombre exacto, y combina las clasificaciones.

<!-- figure: find -->

Una puntuación por palabras clave y un coseno no están en la misma escala, así que Hydor combina posiciones y no puntuaciones. Con la **fusión de rangos recíprocos**, una nota en la posición r de una lista obtiene de ella w ÷ (60 + r) puntos.

¿Cuánto deben pesar las palabras? En nueve conjuntos de evaluación de recuperación, el significado solo obtuvo 53,26 de nDCG@10 y las palabras solas, 30,20. Con el mismo peso para ambos el resultado fue 46,18, peor que el significado solo, porque las coincidencias casuales de palabras empujaban hacia abajo las notas buenas. Con una décima parte del peso, las palabras ayudaron: 53,87, mejor que el significado solo en ocho de los nueve conjuntos. Arrastra el peso en la figura y verás cómo entra el ruido.

**Los mensajes posteriores tienen poco significado.** “Ahora haz lo mismo con los reembolsos” (“Now do the same for refunds”) dice poco por sí solo, así que un mensaje posterior al primero se busca junto con su conversación: un 60% el mensaje y un 40% el título de la sesión, su primer mensaje y el anterior.

**Algunas notas se aplican con palabras que no contienen.** Una regla sobre lanzamientos debería aparecer cuando escribes “ahora publícalo” (“now ship it”). Una nota puede llevar hasta tres frases así, sus **claves**, escritas por el agente que la guardó o por la limpieza diaria. Ayudan a que una búsqueda encuentre la nota, y los agentes nunca las ven.

<details class="more">
<summary>Palabras, nombres, actualidad y claves en detalle</summary>

**Palabras.** Hydor envía hasta 32 palabras a [FTS5](https://www.sqlite.org/fts5.html), de SQLite, y ordena los resultados con BM25. Puede coincidir cualquiera de ellas, y las poco frecuentes son las que más pesan. Las palabras más largas también coinciden por su comienzo, así que `deploy` encuentra `deployment`. Sin la búsqueda por significado, Hydor usa solo palabras.

**Nombres exactos.** Una solicitud que menciona un archivo, una función, una versión o una opción (`server/queue/worker.ts`, `v0.62.0`, `--resume`) también busca esos nombres. Las notas que los contienen, como máximo tres, se fusionan como una tercera lista de peso 1.

**Actualidad y uso.** Una nota cambiada o consultada hace poco y a menudo recibe algo más: su puntuación se multiplica por 1 + 0,3 × e^(−antigüedad / 90 días) + 0,2 × min(1, log₂(1 + consultas) ÷ 6). Haber sido entregada no cuenta como uso.

**Qué se busca.** Solo un mensaje que pida algo: lo que escribiste, una opción en la que hiciste clic, el encargo de un agente principal a su subagente y la respuesta de un subagente, ya que el principal actúa a partir de ella. El vector de significado de un mensaje posterior es normalizar(0,6 · mensaje + 0,4 · hilo). Las palabras y los nombres exactos salen solo del mensaje, y un mensaje de menos de tres palabras se busca únicamente por nombres exactos. Una sesión que reanudas se busca por su conversación.

**Claves.** Cada clave tiene como máximo 200 caracteres. Los agentes las proporcionan en el campo `applies` de `remember`. La limpieza diaria añade de 1 a 3 a un máximo de 60 notas que no las tengan, empezando por las más usadas, y al editar una nota se vuelven a generar las claves del modelo auxiliar. Por palabras, una clave se busca junto con su nota, con las palabras reducidas a su raíz. Por significado, una nota obtiene la mejor puntuación entre su propio vector y los de sus claves. Un mensaje corto (hasta 8 palabras, al menos 2 de ellas con contenido léxico) también encuentra las notas que tengan una clave que las contenga todas, como máximo 3 notas, igual que lo hace un nombre exacto.

Las claves del modelo auxiliar se filtran como en [doc2query--](https://arxiv.org/abs/2301.03266) (Gospodinov, MacAvaney y Macdonald, ECIR 2023): una clave solo se conserva cuando su coseno con la nota es de al menos 0,35 y no está en el quinto inferior de su lote. Con 5.000 notas y 3 claves cada una, una búsqueda tardó entre 1,3 y 1,5 veces lo que tarda sin claves, es decir, unos pocos milisegundos.

</details>

## Saber cuándo callar

Una búsqueda siempre devuelve algo. Pregúntale a un proyecto de 88 notas “¿Qué cocino esta noche?” (“What should I cook tonight?”) y alguna de ellas quedará primera de todos modos. Ordenar es la mitad del trabajo. La otra mitad es decidir dónde parar.

Un corte fijo no funciona, porque la escala cambia con la solicitud. En el proyecto de ejemplo, una similitud de 0,30 deja pasar 2 notas para una solicitud corta y 52 para un encargo largo. Un proyecto real se comporta igual: en los primeros mensajes de 40 sesiones, sus 88 notas tuvieron una similitud media de 0,20 con una pregunta corta y de 0,44 con un encargo largo.

Por eso Hydor se pregunta cuánto destaca una nota entre las demás para esta solicitud. Calcula la media y la desviación estándar de todas las puntuaciones, sin contar el 5% más alto para que las buenas coincidencias no suban el umbral en su propia contra. La nota debe quedar entonces suficientes desviaciones estándar por encima de esa media.

<!-- figure: stand-out -->

### El umbral sube con el número de notas

¿Cuántas desviaciones son suficientes? Entre muchas notas sin relación, unas cuantas puntúan alto por suerte. Con un umbral fijo de 2,3, pasa así aproximadamente una de cada cien: menos de una nota entre 60, unas cinco entre 500. Una memoria que funciona en su primer mes ahogaría a sus agentes en el segundo año.

Hydor fija, en cambio, el número de notas con suerte y deja que el umbral se ajuste. Para que pasen por azar unas α notas de n, el umbral es z ≥ Φ⁻¹(1 − α / n), y nunca menos de 2,0. Al comienzo de una sesión, α es 0,6. Para los mensajes posteriores es 0,4, porque una interrupción en mitad del trabajo tiene que valer más la pena.

<!-- figure: chance -->

Destacar no basta cuando ninguna nota viene al caso, porque la mejor de un mal grupo también destaca. Una nota que se entrega sin pedirla debe alcanzar además un coseno de 0,25. La pregunta de la cena muestra el límite de ambas pruebas: tres notas que no tienen nada que ver con la comida pasan con valores de 0,29 a 0,32. Un agente puede ignorarlas, pero no dejan de ocupar su atención.

Cuánto exigir es cuestión de equilibrio. Reprodujimos 782 mensajes de 242 sesiones, con conjuntos de unas 60 notas y 42 mensajes evaluados a mano:

| Umbral | Notas para un primer mensaje | Notas útiles encontradas | Notas entregadas que ayudaron |
|---|---|---|---|
| 2,6 | 1,0 | 24% | 36% |
| 2,3 | 1,7 | 43% | 42% |
| 2,0 | 2,95 | 53% | 24% |

Por debajo de 2,3, las notas adicionales ayudaban más o menos con la misma frecuencia que el azar. De ahí sale el 0,6: con 60 notas, sitúa el umbral en 2,33.

<details class="more">
<summary>Memorias pequeñas, tus propias notas y notas que nadie usa</summary>

**El umbral según el tamaño.** Al comienzo de una sesión es de 2,33 para 60 notas, 2,65 para 150, 3,04 para 500 y 3,24 para 1.000. Para un mensaje posterior es de 2,47 con 60 notas y 3,16 con 500. Un nombre exacto supera tanto el umbral como el mínimo.

**Menos de 12 notas.** No hay un grueso de notas con el que comparar, así que decide un coseno de al menos 0,30.

**Tus propias notas dentro de un proyecto.** Están en la búsqueda de todos los proyectos, así que compiten con las notas del proyecto por los mismos pocos pases por azar. Se les aplica un α de 0,3, la mitad que al comienzo, y el α de un mensaje posterior se reduce a la mitad de la misma manera.

**Notas que nunca se usan.** Una nota entregada sin pedirla cinco veces o más y nunca usada necesita media desviación estándar más para volver a entregarse. Un nombre exacto o una clave siguen pasando.

**Líneas de la wiki y habilidades.** Las líneas de la wiki usan la misma prueba sobre los pasajes de la wiki (α de 0,3, un coseno de 0,30). Una sugerencia de habilidad también debe destacar por significado: con solo dos palabras compartidas, se ofrecería una habilidad de bases de datos para “guardar” y “recuperar”.

</details>

## Una regla, justo antes del error

Algunas notas importan durante un solo segundo de una sesión. Por eso una regla puede nombrar el comando al que se refiere, como palabras en orden: `git commit` o `npm run deploy`. Justo antes de que se ejecute un comando que coincida, el agente recibe la regla.

Una regla que expresaste con nunca o siempre puede ser **estricta**. Rechaza el primer comando que coincida en una sesión y da su propio texto como motivo. Un segundo intento pasa, porque puede que el agente, o tú, sepan algo que la regla no sabe. Prueba algunos comandos:

<!-- figure: rules -->

No interviene ningún modelo. Hydor divide el comando como lo haría una shell y compara palabras, así que la respuesta tarda milisegundos.

### Y antes de que el agente se detenga

Otras reglas tratan de lo que un agente deja sin hacer, y ningún comando anuncia eso. Terminar sin un commit. Hacer push a main sin reiniciar el servicio. Prometer un resultado “para las 14:30” cuando pediste cuánto falta desde ahora. Hydor comprueba estas reglas cuando termina un turno, frente a lo que el agente hizo de verdad.

<!-- figure: finish -->

Cuando todo está bien, no se dice nada. Si no, la regla vuelve una vez, con lo que sigue pendiente, y el agente termina el trabajo o dice en una línea por qué se detiene ahí.

<details class="more">
<summary>Patrones, límites y cómo se avisa a cada agente</summary>

**Antes de un comando.** Una nota de tipo regla o problema conocido puede tener hasta cuatro patrones: las palabras de un comando en orden, `tool:` y el nombre de una herramienta y, opcionalmente, `@project` para la carpeta propia del proyecto. Una palabra del patrón coincide con una palabra del comando que sea igual a ella, o que empiece por ella seguida de uno de estos caracteres: `/ . = :`, así que `npm run build` se activa con `npm run build:web`. Una cadena entre comillas es una sola palabra, así que `echo "git commit"` no activa nada. Antes de una llamada llegan como máximo dos notas y 800 caracteres, cada nota una vez por sesión, y el hook desiste a los cuatro segundos. Codex y los agentes ACP reciben la nota con el siguiente mensaje, cuando el comando ya se ejecutó.

**Antes de detenerse.** Estas reglas llevan un elemento de fin en `when`: `end:uncommitted`, `end:eta` o `end:after <act> [unless <act>]`, donde una acción son palabras de un comando, `tool:<name>` o `edit:<glob>`, como en `end:after git push * main unless systemctl restart`. La limpieza puede proponerlas. Una regla que solo tiene un elemento de fin no puede ser estricta.

**Qué se comprueba.** `git status --porcelain`, limitado a los archivos que el agente editó en ese turno y ejecutado con `--no-optional-locks`, así que no escribe nada. Un git que no responde cuenta como limpio. En la respuesta final se busca una hora del reloj en una frase sobre el futuro (“will”, “by”, “until”, “ETA”…) sin un tiempo desde ahora; las marcas de tiempo del código y los registros se dejan de lado, así que “committed at 14:30” (commit hecho a las 14:30) no es una promesa. Para `after`, Hydor busca una última acción sin ninguna acción `unless` al mismo tiempo o después. Toda la comprobación debe responder en 4,5 segundos, o el recordatorio espera al siguiente final.

**Cómo se avisa.** Como máximo 3 notas y 1.200 caracteres, una vez por turno, con este final: “If the work is not finished, the user asked otherwise, or you are waiting for them, say so in one line and stop.” (si el trabajo no está terminado, el usuario pidió otra cosa o lo estás esperando, dilo en una línea y detente). A Claude Code se le impide detenerse una vez, mediante un hook `Stop`. A Custom se le avisa y continúa. Codex y los agentes ACP reciben un mensaje justo después del turno, que se muestra como una sola fila discreta, **Memoria · Antes de terminar**.

**Cuándo no dice nada.** Mientras se ejecuta el trabajo propio de la sesión o esta te espera, después de un turno que detuviste, en un subagente de Hydor, en una sesión confidencial o con la memoria desactivada.

</details>

## Qué entra

Los agentes guardan una nota cuando se lo pides, o cuando aprenden algo que una sesión posterior no podría averiguar por sí sola: una decisión y su motivo, o un problema conocido. Tú también puedes escribir notas, y el modelo auxiliar añade algunas a partir de las conversaciones terminadas.

Esos mismos agentes leen páginas web, correos electrónicos y archivos de otras personas. Una memoria en la que confían todos los agentes es un buen lugar para plantar una instrucción, así que cada nota pasa una serie de comprobaciones antes de guardarse. Prueba con algunas notas:

<!-- figure: gate -->

Dos de las comprobaciones hacen la mayor parte del trabajo.

**“Lo dijo el usuario” necesita una cita.** Un agente que afirma que dijiste algo debe citar palabras que escribiste en esa conversación, y la cita debe decir lo mismo que la nota. Sin ella, la nota se guarda como conclusión del propio agente, y a los demás agentes se les indica que no está comprobada. Solo unas palabras citadas que digan nunca, siempre, no hagas, no debes o de ahora en adelante pueden hacer que una regla sea estricta.

**El texto externo deja marca.** Una vez que un agente ha leído algo de fuera, cualquier nota que tus propias palabras no respalden se guarda como material citado. Los agentes la ven entre comillas. No puede vincularse a un comando, no puede ser estricta y nunca se fusiona con una nota que tú respaldas. Una página web puede acabar en una nota, pero no puede escribir una regla.

<details class="more">
<summary>Todas las reglas para una nota</summary>

- **Un dato por nota**, una frase que se entienda por sí sola y nombre aquello de lo que trata, para que una solicitud posterior con otras palabras la encuentre igualmente. Con su “Por qué:”, 500 caracteres como máximo. Una más larga se rechaza indicando su longitud, y nada se recorta en silencio.
- **Un tipo**: preferencia, regla, decisión, problema conocido, dato o evento. Un evento ocurrió una vez (un lanzamiento, una fusión, una corrección incorporada), y git y el registro de cambios ya lo contienen. Si no contiene ninguna lección, se rechaza: “Save the lesson, not the event” (guarda la lección, no el evento). Los demás vencen a los 14 días y se archivan. Una nota guardada sin tipo es un dato.
- **Cómo se sabe**: lo dijiste tú, se comprobó (una prueba, un comando, un archivo) o es una conclusión del propio agente. A los agentes se les indica cuáles no están comprobadas, y la limpieza comprueba esas primero.
- **Fechas de vencimiento.** Una nota que solo es cierta hasta una fecha, como la de un viaje, recibe una, y después los agentes dejan de recibirla.
- **Las correcciones sustituyen**, para que haya una nota y no dos que discrepen. Un agente solo puede reescribir una nota que haya visto tal como está ahora. No puede reescribir ni olvidar una nota que expresaste tú si no tiene palabras tuyas que lo respalden, ni una nota comprobada a menos que él también la haya comprobado. Cuando no está de acuerdo, guarda una nota que **cuestiona** la otra: ambas se conservan, y la discrepancia aparece justo después de la nota cuestionada dondequiera que esta se entregue o se encuentre.
- **Repeticiones.** Un guardado que solo repite una nota se rechaza indicando el número de esa nota. Uno que simplemente se parece a otra (similitud de 0,80) se guarda, con una lista de hasta tres notas parecidas.
- **Nunca secretos.** Se rechaza el texto que parezca una contraseña, una clave, un token o un número de tarjeta, y también el que parezca dar instrucciones a un agente.

**La comprobación de citas** reduce ambos textos a palabras en minúsculas, y “…” divide una cita en partes que deben encontrarse en orden (al menos 16 caracteres y una palabra con contenido léxico en conjunto). Al menos la mitad de las palabras con contenido léxico de la cita deben estar en la nota, y al menos dos de ellas (una para una cita de hasta tres palabras). Un subagente de Hydor puede citar lo que le escribiste a su agente principal, hasta cuatro sesiones por encima.

**El texto externo** puede proceder de una página o una búsqueda web, un correo electrónico, un documento entregado, una app conectada, un comando que obtiene datos como `curl`, la respuesta de un subagente de Hydor o la de una app, desde la última vez que se condensó la conversación. Las notas marcadas quedan fuera de los resúmenes de temas, del perfil y de las sugerencias para `AGENTS.md`, y van al final cuando se entregan. Mientras una sesión está expuesta, solo tus palabras citadas pueden cambiar tu perfil. Si editas tú una nota en Configuración, se le quita la marca.

</details>

## Mantenerla cierta

Una nota es correcta el día en que se escribe. Después alguien decide dejar encendido el servidor de pruebas toda la semana, y la nota que te ahorraba un sábado perdido empieza a costarte uno. Las notas equivocadas son peores que las que faltan, porque los agentes actúan a partir de ellas.

Arrastra para recorrer cuatro meses del proyecto de ejemplo y ver qué pasa con seis de sus notas.

<!-- figure: life -->

**Las notas están vinculadas al código.** Una nota de proyecto que nombra archivos recuerda el commit sobre el que se escribió. Cada diez minutos, Hydor comprueba si el proyecto tiene commits nuevos y marca las notas cuyos archivos cambiaron. Hasta que se comprueba una nota marcada, a los agentes que la reciben se les dice que puede estar desactualizada.

**Una limpieza se ejecuta aproximadamente una vez al día**, cuando llevas diez minutos sin actividad. El modelo auxiliar lee cada nota marcada junto al diff de sus archivos y la conserva, la corrige o la elimina. Fusiona las notas casi iguales, mueve las que se guardaron en el lugar equivocado y archiva los eventos a las dos semanas. Cuando dos notas nombran lo mismo, decide si la posterior sustituye a la anterior.

**Una reescritura no puede perder nada importante.** A los modelos les gusta pulir una frase y dejar caer el “nunca”. Por eso cada reescritura se compara con el original, sin un modelo: cada ruta, nombre, número y fecha debe seguir ahí, y también cada frase que diga nunca, siempre, debe o solo. Una reescritura que no lo cumple se descarta.

Cada cambio queda en el historial de la nota y puede deshacerse. Las notas archivadas se conservan para siempre: los agentes no las reciben, pero una búsqueda las sigue encontrando.

<details class="more">
<summary>La limpieza, paso a paso</summary>

**Fusionar y mover.** Las notas casi iguales son las que tienen una similitud de al menos 0,7. Las notas guardadas por error como tuyas pasan al proyecto al que pertenecen. La limpieza le muestra al modelo auxiliar hasta 20 notas marcadas, con sus diffs.

**Notas sustituidas.** Encuentra pares de notas que nombran lo mismo (un archivo, una ruta, una configuración, un nombre exacto…), como máximo 40 al día, y el modelo auxiliar etiqueta cada par. Duplicada: se archiva la más débil, pero solo cuando la nota conservada contiene al menos cuatro quintas partes de sus palabras con contenido léxico y todas sus rutas, comandos, números, fechas y frases vinculantes. Sustituye: se archiva la más antigua, con la fecha en la que dejó de ser cierta. Condicional y distinta: se conservan ambas. Una nota con menos respaldo nunca ocupa el lugar de otra con más respaldo.

**Activadores.** Para las reglas y los problemas conocidos que no tienen ninguno, busca palabras de comandos que encajen. La mayoría se queda sin activador. Un patrón no debe activarse con más del 5% de los últimos 500 comandos del proyecto. Solo tú puedes hacer que una regla sea estricta.

**Lo que debe conservar una reescritura.** Todas las rutas, nombres de archivo, fragmentos entre acentos graves, palabras entre comillas, fechas, números y versiones deben seguir ahí. Cada frase con nunca, siempre, no, debe, solo o ya no necesita una coincidencia con al menos el 60% de sus otras palabras con contenido léxico. El informe enumera lo que habría perdido una reescritura rechazada.

**Resúmenes.** Un lugar con más de 2.400 caracteres de notas recibe **temas**, y un proyecto, un **perfil** que empieza por sus reglas permanentes. Las notas largas que parecen un historial (una versión, una fecha, varias rutas) se pasan a la wiki cuando cumplen una semana y se sustituyen por una referencia de una línea. Una convención que el `AGENTS.md` del proyecto aún no recoge puede convertirse en una **sugerencia** para él, como máximo tres por limpieza, y no se escribe nada en tu proyecto hasta que pulsas **Añadir**.

**Aprender de las conversaciones**, activado de forma predeterminada, lee lo que escribiste y la última respuesta de cada agente en cada turno, nunca la salida de las herramientas. Corrige las notas que la conversación demuestra erróneas y conserva como máximo tres cosas al día que ningún agente guardó.

**La muestra evaluada.** El modelo auxiliar también evalúa hasta 20 notas entregadas sin pedirlas en el último día, cada una con el mensaje al que acompañó: 2 claramente útil, 1 relacionada, 0 sin relación. Solo se conservan las puntuaciones, y **Aprendizaje**, en Configuración, muestra la proporción considerada claramente útil en los últimos 30 días.

</details>

### Los artículos cumplen la misma exigencia

La Memoria wiki es una carpeta de archivos Markdown corrientes: `wiki/` para los artículos, `raw/` para sus fuentes, un `index.md` y un `log.md`. Una vez al día, sin un modelo, Hydor marca como desactualizado cualquier artículo cuyos archivos hayan cambiado, y el modelo auxiliar revisa hasta cinco.

Una revisión puede sustituir lo que contradice una fuente más reciente, pero debe enumerar cada afirmación que quita, con un motivo. Una que omita más de una quinta parte del artículo sin dar motivos se rechaza, y una que conserve menos de la mitad se rechaza siempre. La [documentación de la Memoria wiki](/docs/wiki-memory) contiene el resto.

<details class="more">
<summary>División, áreas y redirecciones</summary>

Un artículo de más de 12.000 caracteres se divide en una página central y partes que conservan al menos el 90% del texto. A partir de diez artículos, se agrupan en **áreas**, cada una con una **página central** de datos clave, para que un agente pueda leer una página central en vez de todo el índice. Un artículo fusionado con otro permanece como redirección.

</details>

## El significado, en tu propia computadora

La búsqueda por significado necesita un modelo, y Hydor lo ejecuta en tu computadora, en la CPU: [mDenseOn](https://huggingface.co/lightonai/mDenseOn), de LightOn, con 307 millones de parámetros, 768 dimensiones y nueve idiomas. Ninguna nota se envía a ningún sitio para buscarla.

Cada nota se convierte en 768 números. Guardados de la forma habitual ocupan 3.072 bytes, mucho más que el propio texto de la nota. Hydor conserva 4 bits de cada número, uno de 16 niveles ajustados a su dimensión, y el vector de una nota cabe en 384 bytes.

<!-- figure: bits -->

Redondear tanto no cuesta casi nada. En diez conjuntos de recuperación, el nDCG@10 cambió −0,05 puntos de media frente a la precisión completa, y −0,27 en el peor de ellos.

<details class="more">
<summary>El modelo, los niveles y la puntuación</summary>

Hydor ejecuta [una compilación ONNX de 8 bits](https://huggingface.co/algoprog/mDenseOn-ONNX) del modelo en un pequeño proceso de Python que se detiene tras cinco minutos de inactividad. La descarga es de unos 340 MB, su entorno de Python ocupa unos 150 MB más, y el modelo usa 0,55 GB de memoria una vez cargado. Obtuvo una puntuación a menos de 0,2 puntos de nDCG@10 de la precisión completa en SciFact y NFCorpus.

Los 16 niveles por dimensión se ajustaron con Lloyd–Max (k-means unidimensional) sobre 32.400 textos en los nueve idiomas del modelo. La solicitud conserva la precisión completa. Hydor crea una tabla de consulta una vez por solicitud y luego puntúa cada vector en una sola pasada, sumando las entradas de sus bytes. Dividir cada puntuación por la longitud del vector guardado redujo la pérdida media de −0,24 a −0,05 sin ningún costo al buscar. El peor conjunto fue SciDocs.

Cuando queda poca memoria libre, cada búsqueda lee los vectores de forma progresiva desde la base de datos. El comienzo de una sesión espera al proceso como máximo 1,5 segundos; si no, usa solo palabras.

</details>

### Los modelos pequeños reciben menos

Custom puede ejecutar modelos con ventanas de contexto pequeñas, donde una memoria generosa le quitaría espacio al trabajo. Allí la memoria recibe una parte de la ventana, no un tamaño fijo.

<!-- figure: window -->

<details class="more">
<summary>Las tres categorías</summary>

Una ventana de menos de 12.000 tokens es **mínima**. Hasta unos 33.000 es **reducida**, cuando el modelo no se usa a través de OpenRouter. Las demás son **completas**, igual que las de Claude Code, Codex y los agentes ACP, que gestionan su propio contexto.

Una ventana mínima recibe un bloque de como máximo el 6% de su tamaño, con tres notas como máximo, sin índice y sin nada añadido con los mensajes ni al tocar archivos. Una reducida recibe como máximo el 6%, cinco notas, un índice corto y una nota con un mensaje. Al final de un turno, una reducida recibe 1 nota en un máximo de 600 caracteres y una mínima, ninguna. Una prueba con un proyecto de 150 notas midió el bloque en 1.668 caracteres para un modelo de 8k, 3.776 para uno de 32k y 7.323 para uno de 200k.

</details>

## Qué están haciendo las demás sesiones

La memoria guarda lo aprendido. No puede decirle a un agente que otra sesión está a mitad de una refactorización en la misma carpeta, o que ya está entrenando el modelo que ibas a pedir.

Por eso, con tu primer mensaje, un agente se entera también de las sesiones cuyo trabajo puede tocar el suyo: su tarea, el paso en el que están, sus jobs y sus archivos sin commit. Se le indica que no toque los cambios de esas sesiones y que les escriba antes si los trabajos fueran a chocar. Puede haber cientos de sesiones, así que se puntúa cada una de las recientes y se mencionan cinco como máximo. Modifica una sesión aquí abajo para ver cuándo merece una mención.

<!-- figure: sessions -->

Hay una última protección. Cuando un agente cambia un archivo que otra sesión en marcha ha cambiado sin hacer commit, se le avisa, una vez por archivo, y la edición nunca se bloquea.

<details class="more">
<summary>Cómo se eligen las sesiones y qué suma la puntuación</summary>

De las 400 sesiones más recientes, Hydor considera las que están trabajando, tienen jobs en ejecución o estuvieron activas en las últimas 3 horas. Omite los subagentes de Hydor de la propia sesión y a su agente principal, pero incluye otros subagentes del mismo agente principal. Los mensajes posteriores mencionan solo lo nuevo. Las sesiones confidenciales y las de otras personas nunca se nombran. Un agente puede pedir más con la herramienta `sessions_at_work`: otra consulta, todos los proyectos, hasta 48 horas atrás, o una sesión en detalle.

- **Lugar.** El mismo árbol de trabajo (la carpeta más cercana con `.git`) suma 3. El mismo repositorio en otro worktree, o el mismo proyecto, suma 1,5.
- **Archivos.** Los archivos sin commit suman 4 más 0,5 por archivo, hasta cinco, si esta sesión también los cambió; si no, 1,5 más 0,1 por archivo, hasta diez.
- **Actividad.** 2 para una sesión que está trabajando, 1,5 para una que te espera y, en otro caso, e<sup>−antigüedad / 1 h</sup>. Los jobs en ejecución suman 1,5.
- **Tarea.** Hasta 4, a partir del coseno entre el mensaje y la sesión y de la coincidencia BM25 de las palabras del mensaje con el título y las solicitudes de la sesión. Un coseno de 0,6 o más suma 1.

Solo se mencionan las sesiones con 4 puntos o más, así que compartir una carpeta no basta por sí solo. Los vectores son los que ya guarda el cuadro de búsqueda, del mismo modelo en tu computadora. Sobre una copia de las sesiones de una instalación, elegir 2 de 13 candidatas tardó 0,7 segundos.

El indexador obtiene los archivos que cambió cada sesión de las transcripciones que ya lee. `git status --porcelain` muestra cuáles están sin commit, y Hydor guarda el resultado en caché durante 10 segundos. Claude Code se entera de un choque justo antes de la edición, mediante un hook `PreToolUse`; Custom, con la respuesta de la herramienta de edición; Codex y los agentes ACP, con su siguiente llamada a Hydor o con tu siguiente mensaje.

</details>

## ¿Sirve de algo?

Cada parte del diseño tenía que ayudar en sesiones con las que no se había ajustado. Reconstruimos las notas tal como estaban justo antes de cada mensaje de sesiones reales, pusimos el reloj en ese momento y pasamos el mensaje por dos compilaciones de Hydor. Después, unos modelos de lenguaje evaluaron cada elemento que entregó cualquiera de las dos, sin saber cuál lo había entregado: sin relación, relacionado o claramente útil. Ajustamos con 40 sesiones y probamos con otras 40, con 934 mensajes.

La primera comparación es con una referencia sencilla: un umbral fijo, y cada mensaje buscado por sus propias palabras. La segunda añade las claves y los dos ajustes, el de tus propias notas y el de las notas que nadie usa.

<!-- figure: results -->

**Hydor dice menos, y acierta más en lo que dice.** Frente a la referencia, entrega en una sesión menos de la mitad de elementos sin relación y aproximadamente dos quintas partes menos de caracteres.

**El silencio tiene un precio.** También entrega aproximadamente una quinta parte menos de elementos claramente útiles. En las notas, esa caída está dentro del ruido de la prueba. En las líneas de la wiki, no.

**Las claves recuperan la mayor parte.** En los mensajes posteriores, la proporción de notas útiles encontradas sube del 70% al 92%, a cambio de 32 caracteres más por mensaje y de un aumento de notas sin relación que se queda dentro del ruido.

<details class="more">
<summary>Las tablas, con intervalos</summary>

La referencia fija el umbral en 2,3 al comienzo y 3,0 después. Busca cada mensaje por sus propias palabras, incluidos todos los avisos y respuestas de subagentes. Usa un coseno fijo de 0,35 para las líneas de la wiki, ofrece sugerencias de habilidades con dos palabras compartidas y no da reglas antes de los comandos. De los 934 mensajes de prueba, 537 procedían del sistema, entre ellos avisos y respuestas de subagentes. Cuatro evaluadores coincidieron con un kappa ponderado de 0,85 a 0,95. En cada celda aparece primero la referencia y después Hydor sin claves.

| Dónde | Elementos por mensaje | Sin relación por mensaje | Considerados claramente útiles | Elementos útiles del conjunto encontrados |
|---|---|---|---|---|
| Primeros mensajes | 3,10 → 1,77 | 1,55 → 0,70 | 15% → 20% | 95% → 74% |
| Mensajes escritos posteriores | 0,57 → 0,35 | 0,27 → 0,14 | 24% → 32% | 79% → 65% |
| Reanudaciones | 1,76 → 0,10 | 1,38 → 0,03 | 8% → 67% | 4 → 2 de 4 |
| Líneas de la wiki | 0,29 → 0,16 | 0,13 → 0,05 | 26% → 36% | 87% → 65% |
| Sugerencias de habilidades (primeros mensajes) | 1,95 → 0,28 | 1,52 → 0,15 | 6% → 9% | 5 → 1 de 5 |

La caída de elementos sin relación supera el ruido en todas las filas (primeros mensajes: −0,85, intervalo de −1,25 a −0,47). En los elementos útiles, la caída de los primeros mensajes está dentro del ruido (−0,21, intervalo de −0,50 a +0,08). Solo las líneas de la wiki muestran una pérdida que lo supera.

Las claves y los dos ajustes, sin → con, en las mismas 40 sesiones de prueba, con intervalos del 95% de un bootstrap pareado sobre los mensajes (10.000 remuestreos):

| Dónde | Elementos por mensaje | Sin relación por mensaje | Considerados claramente útiles | Elementos útiles del conjunto encontrados | Caracteres por mensaje |
|---|---|---|---|---|---|
| Mensajes escritos posteriores (329) | 0,35 → 0,46 | 0,14 → 0,17 (+0,03 [−0,00, +0,07]) | 30% → 30% | 70% → 92% (+0,22 [+0,04, +0,39]) | 139 → 172 (+32 [+11, +54]) |
| Primeros mensajes (40) | 1,77 → 2,23 | 0,75 → 0,97 (+0,22 [+0,00, +0,45]) | 24% → 22% | 74% → 87% (+0,13 [−0,11, +0,41]) | 664 → 814 (+150 [+8, +304]) |

En las reanudaciones, los mensajes inyectados, las líneas de la wiki y las sugerencias de habilidades, el único cambio que supera el ruido son unos pocos caracteres más en los mensajes inyectados (+17 [+5, +30]). El diseño sin claves es el que aparece a la derecha en la primera tabla, evaluado de nuevo. Los mismos elementos obtuvieron puntuaciones separadas por unos pocos puntos (primeros mensajes: 20% frente a 24% claramente útiles, 0,70 frente a 0,75 sin relación), más o menos el ruido de los evaluadores. En el conjunto de desarrollo, las claves por sí solas aumentaron la exhaustividad en los mensajes escritos posteriores en +0,45 [+0,13, +0,73], sin cambios en la precisión.

</details>

### Las reglas, reproducidas

También reprodujimos todos los comandos de las sesiones de prueba con los activadores que había propuesto la limpieza. Entregaron 505 notas. Evaluadas una por una, 241 ayudaban en ese momento, 172 estaban relacionadas y 92 llegaban en el momento equivocado.

Un resultado cambió el diseño. Miramos todas las solicitudes que la persona tuvo que repetir, y una regla antes de un comando no habría evitado ninguna. Todas eran cosas que quedaron sin hacer: un commit, un despliegue, una estimación dada como tiempo desde ahora. Por eso hay reglas para el final de un turno.

En la reproducción de 114 sesiones, las reglas de commit y de despliegue volvieron 25 veces. Siete de ellas detectaron algo que de verdad había quedado sin hacer, 12 estaban relacionadas y 6 eran erróneas. Los 4 recordatorios de commit erróneos se debieron a la propia reproducción, que tiene que adivinar qué había quedado en un commit, mientras que la app lee el `git status` real.

<details class="more">
<summary>Final de turno, citas y notas sustituidas, en cifras</summary>

**Reglas antes de un comando.** Unas 8 activaciones y 4.800 caracteres por sesión. Solo 3 de las 82 llamadas a `recall` sobre procedimientos llegaron después de una activación de la misma nota.

**Reglas al final de un turno.** Los turnos de las 40 sesiones de desarrollo, las 40 de prueba y otras 34 en las que la persona tuvo que repetir una solicitud, omitiendo un turno mientras se ejecuta el trabajo propio de la sesión o esta espera. Evaluadas a ciegas.

| Regla | Recordatorios | Detectaron algo que de verdad quedó sin hacer | Relacionados | Erróneos |
|---|---|---|---|---|
| Commit (`end:uncommitted`, propuesta por la limpieza sobre una copia) | 13 | 4 | 5 | 4 |
| Desplegar después de un push a main (`end:after git push * main unless systemctl restart`, con `@project`) | 12 | 3 | 7 | 2 |
| Una estimación como tiempo desde ahora (su parte de la hora del reloj) | 4 | 2 | 2 | 0 |
| Una segunda comprobación de la estimación, para una respuesta que dice que el trabajo sigue en curso y no da ningún tiempo | 30 | 0 | 23 | 7 |

Las reglas de despliegue y de estimación son las dos que la persona tiene en su perfil, escritas como notas para la reproducción. La segunda comprobación de la estimación no detectó ninguna de las veces en que la persona tuvo que pedir una, así que está desactivada. Omitir turnos mientras se ejecutaba el trabajo propio de la sesión quitó aproximadamente dos quintas partes de los recordatorios, todos innecesarios salvo uno.

**Tus palabras.** Los agentes atribuyeron 128 notas al usuario. En una revisión a ciegas de 60, el usuario había expresado 36, había dado a entender 14 y no había dicho nada parecido en 10. Con la mejor cita que podía encontrar un agente, la comprobación aceptó 30 de las 36 afirmaciones explícitas, 7 de las 14 implícitas y 6 de las 10 sin respaldo. Separa el material externo de tus palabras, pero a menudo se le escapa un agente que lee demasiado en ellas. Había datos externos presentes en tres cuartas partes de todos los guardados (632 de 823). Contar las respuestas de los subagentes solo cuando el propio subagente hubiera leído datos externos quitaría la marca a apenas 8 de los 55 casos marcados únicamente por los subagentes, así que la regla incluye todas las respuestas de subagentes.

**Notas sustituidas.** Sobre una copia de la memoria (604 notas), cuatro limpiezas consultaron 160 pares: 132 distintos, 18 condicionales, 7 sustituciones y 3 duplicados. Los evaluadores consideraron correctas o defendibles 79 de las 80 etiquetas de la muestra (la errónea: un duplicado). De las 9 reescrituras aplicadas, ninguna perdió algo importante y 1 perdió un detalle. De las 3 que frenó la comprobación de conservación, 1 había perdido algo importante. Reescribir una nota para añadir la condición de la otra está desactivado: nunca se midió qué aporta frente a conservar ambas.

**Tipos.** Las clasificaciones del modelo auxiliar coincidieron con las etiquetas de un evaluador con un kappa de 0,64. No clasificó ninguna regla, problema conocido ni preferencia como evento.

</details>

### Probado y descartado

Muchas buenas ideas no sobrevivieron a la reproducción.

- **Bloquear un guardado parecido a otra nota.** Habría detenido un tercio de todas las notas nuevas, y de 60 guardados de ese tipo evaluados, solo 11 eran duplicados o actualizaciones reales. Así que el guardado se acepta y se enumeran las notas parecidas.
- **Una respuesta más corta de `recall`.** Mostrar solo las notas que destacan la redujo a una cuarta parte de su longitud, pero los agentes acababan citando notas de todas las posiciones. Habría mostrado el 24% de las notas que usaron, frente al 93%.
- **Avisos de las que casi pasan.** Una línea por cada nota que se quedaba justo por debajo del umbral señalaba una nota claramente útil el 5% de las veces, y una sin relación, aproximadamente el 67%.
- **Un filtro Benjamini–Hochberg** en lugar del umbral perdía notas claramente útiles en los mensajes posteriores y callaba con mucha más frecuencia en los primeros, sin mejorar la precisión.
- **Una distribución previa ACT-R**, de la ciencia cognitiva, en lugar del refuerzo sencillo para las notas recientes, no predijo mejor que él qué notas se usarían. Ambos quedaron cerca del azar.

<details class="more">
<summary>Las cifras, y cinco más</summary>

- **`recall`.** Con la forma más corta, su respuesta pasó de 11.314 a 2.868 caracteres por llamada. Muestra 25 notas completas.
- **Bloquear un guardado.** Con una similitud de 0,80, habría detenido el 33% de las notas nuevas.
- **ACT-R** (d = 0,5): en 291 comienzos de sesión, AUC de 0,528 [0,518, 0,539] frente a 0,526 [0,514, 0,539] para el uso en los 14 días siguientes.
- **Integrar notas de incidentes en guías operativas:** se aceptó 1 de 33 grupos sobre una copia de la memoria real.
- **Una corrección de hubness** (al estilo CSLS) no aportó ninguna mejora en el conjunto de desarrollo.
- **Buscar al final de una tarea.** El aviso de un programa de que terminó una tarea en segundo plano encontró tantas notas útiles como la referencia en ese punto, pero unos tres elementos sin relación por cada uno útil. Los pasos siguientes llegan con los comandos, mediante los activadores.
- **Buscar el comienzo de un subagente con su encargo por partes** encontró 7 de 7 notas claramente útiles en vez de 3 de 7, pero 2,40 notas sin relación por encargo en vez de 0,88, con una precisión de 0,04.
- **Reglas ofrecidas a partir de lo que escribes**, reproducidas sobre un mes de mensajes escritos, detectaron 2 de las 35 repeticiones de la persona antes de que ocurrieran.

</details>

Estos resultados corresponden a una sola persona en una sola instalación. La reproducción reconstruye las notas en cada mensaje, pero usa la wiki y las habilidades tal como estaban cuando la ejecutamos. Los recuentos de uso son estimaciones, y un elemento sin puntuación de un evaluador nunca cuenta como útil.

## Lo que ves y lo que se queda contigo

La memoria es tuya: puedes leerla y corregirla. **Configuración → Capacidades → Memoria** muestra tu perfil, cada nota con su historial y lo que cambió la última limpieza. La pestaña **Memoria** de un proyecto reúne sus notas, artículos de la wiki y documentos en una sola lista.

- **Deshacer.** Después de una respuesta, el chip **Memoria · 1 añadida** abre lo que guardó un agente, con **Deshacer este cambio**. **Qué cambió** hace lo mismo para la limpieza. Las notas eliminadas permanecen 30 días; las archivadas, para siempre.
- **Por qué está ahí una nota.** Su cuadro de diálogo dice quién la escribió, cómo se sabe, cuándo se aplica y con qué frecuencia la recibieron y la usaron los agentes. Una nota que cuestiona otra se muestra justo después de ella.
- **Interruptores para desactivar.** El interruptor **Memoria** la desactiva para todas las sesiones, y el menú de una sesión, para una sola. **Aprender de las conversaciones**, **Ordenar automáticamente** (la limpieza diaria) y **Búsqueda por significado** tienen cada uno su interruptor, y la Memoria wiki se activa o desactiva en cada proyecto.
- Las **sesiones confidenciales** no guardan nada, nunca se leen para aprender y no usan la Memoria wiki.

Las notas están en la base de datos de la app y las wikis en archivos de texto, ambas en tu computadora. Solo el modelo auxiliar que elijas lee algo más: notas, tus palabras y las últimas respuestas de los agentes, documentos y mensajes de commit, con los secretos eliminados antes. Elige un modelo que se ejecute en tu propia computadora y nada saldrá de ella. [Qué sale de tu computadora](/docs/privacy) enumera todas las conexiones.

La documentación va más allá: [Cómo funciona la memoria](/docs/how-memory-works), [Detalles internos de la memoria](/docs/memory-internals) y las páginas de la guía sobre [Memoria](/docs/memory) y [Memoria wiki](/docs/wiki-memory). O pregúntale a un agente qué recuerda de un proyecto.
