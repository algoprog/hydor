---
title: Sugerencias de palabras que nunca salen de tu computadora
description: Cómo Hydor sugiere el resto de la palabra que estás escribiendo, y la siguiente, en unos 200 idiomas, con un modelo de 49 millones de parámetros en tu propio procesador que aprende cómo escribes sin que nada de lo que tecleas salga de tu computadora.
date: 2026-11-23
tags: Sugerencias de palabras, Investigación
cover: /img/blog/on-device-word-suggestions/cover.webp
coverAlt: Una tecla de vidrio marcada con Tab, llena hasta la mitad de agua turquesa luminosa, envía ondas por una superficie negra, con un rastro de pequeñas luces que se alejan de ella como letras a punto de escribirse.
og: /img/blog/on-device-word-suggestions/og.jpg
order: 3
---

Escribe “Por favor, avísame si tienes alguna pregun” en Hydor y **ta.** aparece en gris después del cursor. Pulsa <kbd>Tab</kbd> y se incorpora a tu texto. Eso es todo lo que es una sugerencia de palabras: el resto de la palabra que estás escribiendo y la siguiente, más tenue. Lo que merece un artículo es lo poco que necesita: un modelo con 48,8 millones de parámetros, en tu propio procesador, en unos 200 idiomas, que aprende cómo escribes sin que nada de lo que tecleas se envíe a ningún sitio.

Las sugerencias de palabras dy Hydor se basan en [Grayling](https://github.com/algoprog/grayling), un motor abierto escrito en Rust (AGPL-3.0-only). Un único motor se ejecuta para ti en tu computadora, compartido por todos los programas que lo usan, y su modelo, [`grayling-49m`](https://huggingface.co/algoprog/grayling-49m), es el tema de este artículo. Grayling también tiene su propia app de escritorio para macOS, Windows y Linux ([descargas](https://github.com/algoprog/grayling/releases)), que lleva las mismas sugerencias a los cuadros de texto de cualquier programa, y paquetes para npm (`grayling`), PyPI (`grayling`) y crates.io.

Cada sección comienza con palabras sencillas y luego explica cómo funciona, con las cifras de la [ficha publicada](https://huggingface.co/algoprog/grayling-49m) del modelo. Las cifras corresponden a la **versión 2** del modelo, publicada el 24 de noviembre de 2026 e incluida en Hydor 0.111.0 y versiones posteriores.

## Lo que ves

Mientras escribes en un cuadro de mensajes, en un documento o en una nota, Hydor muestra el resto de la palabra en gris después del cursor, y la siguiente palabra aún más tenue. Cuatro teclas bastan:

- <kbd>Tab</kbd> acepta la palabra en gris y añade un espacio después, como el teclado de un teléfono. Púlsala de nuevo para aceptar la siguiente.
- <kbd>→</kbd>, con el cursor al final del texto, acepta ambas palabras a la vez.
- <kbd>Esc</kbd> las oculta hasta la siguiente palabra.
- Sigue escribiendo y desaparecerán solas. Si escribes las letras que muestran, se quedan, más cortas.

Otras tres cosas ocurren sin pulsar ninguna tecla:

- Una **palabra mal escrita** aparece con una línea de puntos, y la palabra correcta se muestra en una pequeña etiqueta. <kbd>Tab</kbd> la sustituye.
- Una palabra **dentro de un texto**, con más texto después del cursor, se muestra en una pequeña etiqueta sobre el cursor, para que el texto no se mueva.
- El espacio que añade <kbd>Tab</kbd> se retira si lo siguiente que escribes es una coma, un punto u otro signo de puntuación.

<!-- figure: typing -->

Funciona en los cuadros de mensajes, en los párrafos de **Docs** y también en los cuadros más pequeños: mensajes de seguimiento, paneles Preguntar, notas de Memoria y tu perfil. Está activado desde el principio, con un interruptor para desactivarlo: **Configuración → Capacidades → Sugerencias de palabras**. No se descarga nada hasta que escribes por primera vez en un cuadro de mensajes o un documento; entonces se configura automáticamente y descarga unos 1,2 GB, una sola vez. Cuando no aparece nada en gris, cada tecla hace lo que siempre ha hecho. La [guía](/docs/documents-voice#word-suggestions-as-you-type) tiene el resto de los detalles.

![El cuadro de mensajes con el principio de una palabra en blanco, el resto en gris y la siguiente palabra más tenue.](/img/app-suggest.webp "El cuadro de mensajes de la app: el resto de la palabra aparece en gris y la siguiente palabra, más tenue.")

## Por qué se ejecuta en tu computadora

Tres razones.

**Nada de lo que escribes sale de ella.** Las sugerencias necesitan leer lo que estás escribiendo, que es precisamente lo que quizá no quieras enviar a un servidor. Aquí las predicciones las hacen modelos que se ejecutan en tu computadora, y el modelo que aprende de ti se guarda en la carpeta de datos de la app y no se comparte con nadie. Después de la primera descarga no vuelve a descargarse nada, y no necesita una tarjeta gráfica.

**Sigue tu ritmo.** Una sugerencia que llega después de que pulses la siguiente tecla es peor que ninguna. Mientras escribes, el motor conserva lo que calculó para una palabra cuando pulsas su siguiente letra, por lo que responde rápido a la mayoría de las teclas; la primera sugerencia de una palabra nueva es la lenta. Al escribir textos tecla por tecla, la mediana del tiempo de respuesta de las sugerencias fue de 19 ms con el modelo pequeño solo y de 41 ms con Qwen3.5-0.8B junto a él (el 90% por debajo de 55 ms y 244 ms). Fue en un AMD Ryzen Threadripper PRO 9955WX con 4 hilos, mientras la computadora estaba ocupada con otras tareas.

**Funciona en el idioma en el que escribes.** El modelo se entrenó con texto en unos 200 idiomas, no en inglés con unos cuantos idiomas añadidos.

<div class="stats">
<div class="stat"><b data-count-to="48.8" data-suffix="M">48,8M</b><span>parámetros en el modelo pequeño</span></div>
<div class="stat"><b data-count-to="202">202</b><span>idiomas en su texto de entrenamiento</span></div>
<div class="stat"><b data-count-to="19" data-suffix=" ms">19 ms</b><span>mediana del tiempo de respuesta de una sugerencia al escribir, solo con el modelo pequeño, en una CPU</span></div>
<div class="stat"><b>0</b><span>palabras de las que escribes se envían a ningún sitio</span></div>
</div>

**Por dentro.** Los pesos ocupan 195 MB (float32). El modelo pequeño se ejecuta en el motor Rust de Grayling, en el procesador: sin Python, sin PyTorch y sin nada que instalar (PyTorch solo se necesita para entrenarlo). Los tiempos anteriores se midieron escribiendo textos tecla por tecla. La primera sugerencia de una palabra nueva es la que más tarda, las teclas siguientes mucho menos, y el p90 de 55 ms (modelo pequeño solo) y 244 ms (con Qwen3.5-0.8B) es donde se hacen notar esas primeras sugerencias.

## Dos modelos, una predicción

Un parámetro es un número aprendido, y 49 millones de ellos son muy pocos al lado de un modelo de chat. Por sí solo, el modelo pequeño ahorra menos pulsaciones que uno más grande, así que, cuando la computadora tiene memoria suficiente (al menos 8 GB, con 2,5 GB libres en ese momento), Hydor ejecuta un segundo modelo junto a él, [Qwen3.5-0.8B-Base](https://huggingface.co/Qwen/Qwen3.5-0.8B-Base), y mezcla las dos predicciones. Sin esa memoria, el modelo pequeño trabaja solo, con resultados un poco peores. **Modelo de lenguaje**, en la configuración, tiene las opciones **Automático**, **Activado** y **Desactivado**, y **Tamaño del modelo de lenguaje** permite elegir 8 bits (unos 830 MB, con predicciones un poco mejores) o 4 bits (unos 560 MB).

<!-- figure: pipeline -->

**Por dentro.** El modelo pequeño es un híbrido de convoluciones cortas y atención. Qwen3.5-0.8B-Base es un modelo base: solo continúa texto. El motor de Grayling lo pone en marcha como un `llama-server` local de [llama.cpp](https://github.com/ggml-org/llama.cpp) con el archivo de 8 bits (`Q8_0`) o el de 4 bits (`Q4_0`), con una sola ranura y un contexto de 2.048 tokens, y le pide sus mejores predicciones. El modelo pequeño usa el tokenizador de Qwen3.5 sin cambios, y eso es lo que permite mezclarlos: ambos modelos puntúan los mismos fragmentos de palabras. La mezcla se hace fragmento por fragmento:

```text
p = (1 − λ) · p(Qwen3.5) + λ · p(small model)
```

λ indica cuánto confiar en el modelo pequeño en ese paso. Proviene de una diminuta compuerta aprendida (`gate.json`), no de una constante. Otros cuatro componentes deciden qué se muestra.

- **La predicción del idioma.** El motor predice el idioma a partir de los tokens, usando para cada idioma sus 20.000 tokens más utilizados y la probabilidad de cada uno. Con los primeros 16 tokens acierta el 88,7% de las veces; confía en una predicción cuando su probabilidad posterior es de 0,9 o más, lo que ocurre con el 87,5% de esos textos, y el 95,3% de esas predicciones son correctas. Los errores se dan sobre todo entre variedades cercanas (dialectos árabes, bosnio y croata, malayo e indonesio, xhosa y zulú), y rara vez importan: el idioma predicho tiene la misma opción de mezcla que el real en el 99,3% de las frases completas.
- **El selector por idioma.** Para cada una de las 204 variantes lingüísticas de FLORES-200, `switch.json` indica si hay que mezclar con Qwen3.5 (104 de ellas) o usar Qwen3.5 solo, según cuál haya sido más preciso en la mitad dev de FLORES-200. El inglés, el español, el alemán y el francés están entre los idiomas en los que gana Qwen3.5 solo, hasta que el modelo aprende tu propia forma de escribir ([más abajo](#learning-how-you-write)).
- **El respeto por las letras que escribiste.** Cuando estás a mitad de una palabra, solo se conservan las continuaciones que encajan con las letras ya escritas, y la palabra se completa a partir de ellas.
- **La lista de palabras.** Una vez escritas dos letras de una palabra, el motor también valora las 20 palabras más comunes del idioma que comienzan con ellas. La lista abarca 183 idiomas, contabilizados en el texto público de preentrenamiento, y ocupa 23 MB, que se descargan una vez junto al modelo pequeño. Una palabra candidata recibe la puntuación `ln P(word) + 0.25 · ln f(word)`: P es la probabilidad que los modelos asignan a la palabra completa, y f es su proporción de la frecuencia de las palabras de la lista. Que una palabra se muestre sigue dependiendo de si la probabilidad de los propios modelos supera el umbral, así que la lista cambia qué palabra se muestra, no con qué frecuencia. En los textos reservados para la comparación, ahorra entre 3 y 6 pulsaciones más de cada 100.

## Cuándo guardar silencio

Una sugerencia incorrecta es peor que ninguna: estorba. Por eso cada predicción viene con un nivel de confianza, y Hydor solo la muestra cuando ese nivel es lo bastante alto. **Confianza necesaria para mostrar** fija el umbral, y las tres opciones indican con qué frecuencia se busca que una sugerencia mostrada sea correcta: **Más** (la opción predeterminada) apunta al 20%, **Equilibrado** al 40% y **Más segura** al 50%.

**Por dentro.** Una confianza de 0,8 significa poco hasta que sabes cómo se relaciona la confianza del modelo con sus aciertos. El archivo `calibration.json` de la ficha contiene, para cada modo (la mezcla, Qwen3.5 solo, el modelo pequeño solo), la confianza necesaria para que el 30%, el 40% o el 50% de las sugerencias mostradas sean correctas, medida en FLORES-200, y Hydor añade la del 20%, medida de la misma forma. El costo de esa elección: en otros tipos de texto, el mismo umbral produce una proporción distinta de sugerencias correctas. En el chat de una persona, el umbral del 30% acertó el 41% de las veces, por eso **Más** apunta al 20%: allí acierta el 29% de las veces, y aparece una sugerencia en el 71% de los momentos en que podría aparecer, en lugar del 46%.

La calidad de una configuración se mide en **pulsaciones ahorradas**: de todas las teclas que pulsarías sin ayuda, la proporción que las sugerencias pulsan por ti. Aceptar una sugerencia cuesta una pulsación de <kbd>Tab</kbd>, así que una sugerencia que añade 6 letras ahorra 5 pulsaciones.

<!-- figure: keystrokes -->

Por eso los sistemas se comparan con el mismo umbral. Un modelo que muestra una predicción con cada tecla siempre ahorra más pulsaciones, pero la mayoría de sus predicciones son incorrectas, y las predicciones incorrectas estorban. Así que cada modelo se configura para mostrar solo las predicciones de las que está suficientemente seguro, hasta que la misma proporción de ellas sea correcta, y entonces comparar las pulsaciones ahorradas es justo. En frases de 193 idiomas que usan espacios (FLORES-200 devtest, 20 frases por idioma, las primeras 16 palabras de cada una; el modelo nunca las había visto), todos los sistemas alcanzan el objetivo fijado:

<!-- figure: threshold -->

Con **Equilibrado**, la configuración mixta ahorra el 10,3% de las pulsaciones frente al 9,0% de Qwen3.5 solo, 1,3 puntos más (intervalo del 95% de +1,2 a +1,5). Si se promedia por idioma en lugar de por frase, es un 10,4% frente a un 9,1%, y para el idioma mediano, un 8,9% frente a un 6,7%. El modelo pequeño solo ahorra un 5,7%: su función es aportar al modelo más grande, no sustituirlo.

## Unos 200 idiomas

La mayoría de los sistemas de autocompletado funcionan bien en inglés y en unos pocos idiomas más. Con un modelo grande ocurre lo mismo: los idiomas de los que ha leído poco son aquellos en los que peor predice. El modelo pequeño se entrenó para ser útil precisamente ahí.

**Por dentro.** Aprendió únicamente de texto público: un corpus de 49.400 millones de tokens en 202 idiomas, principalmente [FineWeb-2](https://huggingface.co/datasets/HuggingFaceFW/fineweb-2) y [FineWeb-Edu](https://huggingface.co/datasets/HuggingFaceFW/fineweb-edu), con un poco de Wikipedia y MADLAD-400 para idiomas con poco texto en la web, y algunas conversaciones. Primero se quitó cualquier documento que contuviera una frase de FLORES-200, así que las frases de prueba son nuevas para él. El entrenamiento tuvo tres etapas, cada una a partir de la anterior: unos 2.000 millones de tokens, luego 7.500 millones y después 10.000 millones.

La última etapa es donde importa la elección: dedica el 70% de su texto a los 141 idiomas en los que Qwen3.5-0.8B es más débil (algunos se leen hasta 10 veces), el 27% a los demás idiomas y el 3% a chats. Leer todo el corpus una vez produjo un modelo mejor en promedio, pero peor precisamente donde Qwen3.5 necesita ayuda, porque los idiomas con menos recursos recibían una décima parte de su proporción. La versión 2 añadió una cuarta etapa de 1.000 millones de tokens, aproximadamente un tercio de ellos de texto que escribieron personas (mensajes a un asistente y correos electrónicos), por eso ahorra más pulsaciones que la versión 1 en correos electrónicos (23,4% frente a 17,0% por sí solo) y en chats; una ejecución de control solo con texto de la web no mejoró nada en esos casos.

<!-- figure: languages -->

Esos cuatro están entre los mayores avances que recoge la ficha, y con solo 20 frases por idioma tienen mucho ruido. La medida de la mejor predicción es más estable. *acc@1* es la frecuencia con la que la primera predicción del modelo para el siguiente token es la real, medida en 204 idiomas con 40 frases cada uno. En los 204 idiomas, la mezcla alcanza el 23,0% frente al 21,3% de Qwen3.5 solo; en los 57 idiomas en los que Qwen3.5 es más débil (por debajo del 10%), un 8,6% frente a un 6,6%. Ahí el modelo pequeño solo, con un 8,0%, ya supera a Qwen3.5. Lo supera en 75 idiomas en total, y la mezcla es mejor en 84 y peor en 10 (por más de medio punto).

La otra cara está en el inglés. En mensajes escritos a un asistente y en correos electrónicos, incorporar el modelo pequeño a la mezcla no aporta nada: con **Equilibrado**, un 38,0% frente al 38,3% de Qwen3.5 solo en mensajes, y un 33,0% frente a un 33,1% en correos electrónicos. Para eso está el selector.

## El aprendizaje de tu forma de escribir

De forma predeterminada, el modelo pequeño también aprende tus propias palabras: los nombres, términos y la forma de escribir que usas. Lee las fuentes que dejes activadas: tus mensajes a los agentes, las respuestas de los agentes, las notas de Memoria que escribiste y tus documentos. Lo hace cuando la computadora está en reposo (llevas diez minutos sin escribir y hay memoria de sobra), en segundo plano y con la prioridad más baja, cada noche, cada semana o solo cuando pulsas **Volver a entrenar ahora**. Lo que escribiste nunca sale de tu computadora, y el modelo que crea se guarda en la carpeta de datos de la app y no se comparte con nadie.

<!-- figure: learning -->

En una computadora sin tarjeta gráfica, una ejecución puede tardar horas. Cuando hay una tarjeta NVIDIA con al menos 4 GB libres, o un Mac con Apple silicon, el aprendizaje la usa y se ejecuta muchas veces más rápido. Tiene prioridad una tarjeta que ningún otro programa esté usando; cuando todas las tarjetas tienen un servidor de modelos (vLLM, Ollama), la ejecución comparte una cuyo servidor esté inactivo y deja 2 GB libres adicionales, y mientras los servidores están trabajando, aprende en el procesador. Durante una ejecución puedes pulsar **Pausar**, que conserva lo aprendido hasta ese momento incluso después de reiniciar, y luego **Reanudar**, o **Detener**, que descarta esa ejecución y conserva el modelo que tienes. **Olvidar lo aprendido** elimina el modelo creado a partir de tus textos y vuelve al que venía con la app.

**Por dentro.** El riesgo de aprender del texto de una sola persona es el olvido. La respuesta dy Hydor tiene dos partes. Primero, **cada ejecución vuelve a empezar desde el modelo que venía con la app** y aprende de todo lo que has escrito (la parte más reciente, aproximadamente los últimos tres millones de palabras). Antes de 0.110.0, la breve ejecución de cada noche partía de la anterior, y con las semanas el modelo empeoraba, en otros idiomas y al final en tu propia forma de escribir. Segundo, mientras se entrena, **se vuelve a incluir texto público junto al tuyo**: el modelo incluye 20 millones de tokens de texto público, y cada ejecución repasa distintos pasajes de ese texto, para que los demás idiomas permanezcan en el modelo. Lo que escribiste cuenta más que el resto (**Peso de mis propias palabras**, 4 al principio, de 1 a 16).

La copia personalizada se usa después solo para los idiomas en los que escribes (la ficha indica que una vez que ha aprendido al menos 2.000 tokens de un idioma); el modelo que venía con la app atiende todos los demás idiomas, así que el aprendizaje nunca perjudica a un idioma que no usas. Eso requiere unos 250 MB más de memoria mientras funcionan las sugerencias.

¿Qué aporta? La ficha lo midió con los mensajes de chat de una persona a agentes de IA, principalmente agentes de programación. El modelo aprendió de los mensajes escritos antes del 28 de octubre de 2026 y después se probó con 673 mensajes de las dos últimas semanas de esa persona, que nunca había visto:

<!-- figure: personal -->

Antes de aprender, incorporar el modelo pequeño a la mezcla supondría perder 2,1 puntos en este chat (28,4% frente a 30,5%), por eso Hydor usa Qwen3.5 solo para el inglés en ese momento. Después de personalizarlo, la mezcla ahorra 0,8 puntos más que Qwen3.5 solo (31,3% frente a 30,5%; intervalo del 95% de +0,1 a +1,4). En una computadora sin memoria suficiente para Qwen3.5, el modelo pequeño solo gana 5,7 puntos, aproximadamente un tercio más. Son los mensajes de una sola persona, principalmente a agentes de programación: tómalos como una orientación, no como una promesa. Tus resultados pueden ser distintos.

## Abierto y fácil de probar

El modelo, `grayling-49m` (llamado `hydor-suggest-49m` hasta el 30 de noviembre de 2026), está en [Hugging Face](https://huggingface.co/algoprog/grayling-49m) bajo la licencia AGPL-3.0-only, como el propio Hydor (su tokenizador es el de Qwen3.5, bajo la licencia Apache-2.0). Se ejecuta en [Grayling](https://github.com/algoprog/grayling), el motor en el que se basan las sugerencias de palabras dy Hydor, que puede usar cualquier programa de tu computadora ([el motor](https://github.com/algoprog/grayling/tree/main/crates/grayling), escrito en Rust); el procedimiento público con el que se entrenó, con sus scripts de prueba, está en [`training`](https://github.com/algoprog/grayling/tree/main/training) en el mismo repositorio. Si prefieres tener las sugerencias en todos los programas en lugar de en uno solo, la app de escritorio de Grayling para macOS, Windows y Linux, disponible en las [versiones publicadas](https://github.com/algoprog/grayling/releases), las muestra en los cuadros de texto de cualquiera de ellos.

No es un modelo de `transformers`, así que `AutoModel` no lo cargará. El paquete de Python de Grayling sí lo hace, sin PyTorch y sin nada que compilar:

```bash
pip install grayling huggingface_hub
```

```python
from huggingface_hub import snapshot_download
from grayling import Engine

path = snapshot_download("algoprog/grayling-49m")  # ~337 MB, once
engine = Engine.load(path, words=path + "/words.bin")  # words= is optional: the word list

texts = ["Buenos días, quería preguntarte si podrías enviarme el docu",
         "Thank you for your "]
for text in texts:
    r = engine.suggest({"surface": "text", "text": text, "precision": 0.3})
    print(repr(text))
    print(f"   word={r['word']!r}  confidence={r['conf']:.2f}  needed={r['theta']:.2f}  show={r['show']}")
```

La instantánea también contiene la lista de palabras, `words.bin` (23 MB; unos 337 MB en total). Omite `words=` y el motor funcionará sin ella. En la ficha, el primero imprime `word='mento'` con una confianza de 0,77 frente al 0,24 necesario (`show=True`); el segundo imprime `word='help.'` con 0,06 (`show=False`): el modelo solo tiene un 6% de confianza, así que guarda silencio. `precision` es la proporción de sugerencias mostradas que se pretende que sean correctas: **Más** es `0.2`, **Equilibrado** es `0.4` y **Más segura** es `0.5`. La tabla de la ficha empieza en `0.3` (un valor inferior recibe su umbral), y Hydor añade el umbral de `0.2`, medido de la misma forma.

## Frente a los teclados de teléfonos

Los teclados de teléfonos llevan años haciendo esto, así que es razonable preguntarse cómo se compara una sugerencia de Grayling. La prueba: los mismos 279 textos, escritos tecla por tecla en cada programa. Son 60 mensajes en inglés que personas escribieron a un asistente (de OpenAssistant oasst2), y 59 frases en inglés y 160 en otros ocho idiomas de FLORES-200 devtest. Cada programa maneja el espacio a su manera: Grayling con el espacio después de <kbd>Tab</kbd>, los teclados con su espacio automático. Grayling usa su umbral predeterminado (**Más**, 20% de aciertos). La tabla muestra las pulsaciones ahorradas por la primera sugerencia:

| | Mensajes en inglés | Frases en inglés | Otros 8 idiomas |
|---|---|---|---|
| Grayling, ambos modelos | 43,4% | 45,3% | 35,0% |
| Grayling, modelo pequeño solo | 34,2% | 31,0% | 20,2% |
| Gboard (Android) | 35,0% | 28,3% | 26,9% |
| Teclado de iPhone (QuickType) | 34,1% | 34,8% | 30,6% |

Con ambos modelos, la única palabra en gris de Grayling ahorra más que la primera sugerencia de cualquiera de los dos teclados en los tres grupos: frente a Gboard, por 8,4, 16,9 y 8,1 puntos; frente al teclado de iPhone, por 9,3, 10,5 y 4,4, y todos los intervalos pareados del 95% están por encima de cero. Los mensajes favorecen a Grayling: el modelo pequeño leyó la mayoría de las conversaciones de OpenAssistant durante el entrenamiento, mientras que las frases de FLORES-200 se mantuvieron fuera de él.

Hay que ser justos con el resto. Los teclados muestran una franja de tres palabras, y tocar cualquiera de las tres cuenta como ayuda. Contándolo así, Gboard ahorra un 43,6%, un 37,9% y un 36,6%, y el teclado de iPhone un 46,5%, un 47,4% y un 39,1%. La franja de Gboard está a la par de Grayling en mensajes en inglés, un poco por delante (1,6 puntos) en los otros idiomas y por detrás en frases en inglés. La franja del iPhone lleva entre 2 y 4 puntos de ventaja en los tres grupos. El modelo pequeño solo queda por detrás de ambos teclados en los otros idiomas.

**Por dentro.** El método y las cifras de todos los programas probados (macOS, Windows, Edge, otros teclados de Android y programas de Linux) están en [`evals/report.md`](https://github.com/algoprog/grayling/blob/main/evals/report.md) del repositorio, junto con lo que se pudo y no se pudo medir en cada uno.

## Lo que no puede hacer

Lo pequeño tiene sus límites. Un modelo de este tamaño comete errores evidentes: concordancias incorrectas, palabras poco comunes, nombres. Por sí solo ahorra el 5,7% de las pulsaciones donde Qwen3.5 ahorra el 9,0% (con un 40% de aciertos, en FLORES), y su valor está en la mezcla y en lo que aprende de ti.

Se probó con frases de FLORES-200 (traducciones de noticias, textos de viajes y wikis), con dos colecciones públicas de mensajes y correos electrónicos, y con el chat de una persona, no con una amplia variedad de chats o documentos; el umbral procede de FLORES, así que en otros textos produce una proporción distinta de sugerencias correctas. El modelo vio la mayoría de las conversaciones de OpenAssistant en el preentrenamiento, por lo que sus cifras en esos mensajes lo favorecen. La comparación con los teclados de teléfonos es un conjunto de 279 textos, ejecutado en una sola computadora, con los teclados controlados a través de sus emuladores y simuladores; orienta sobre cómo se comparan, no mide cómo se sienten en la mano (el informe indica lo que se pudo y no se pudo medir en cada uno).

Para aproximadamente un tercio de los idiomas hay poco texto público, y la precisión es baja incluso con este modelo (8,6% en los 57 más débiles). Algunos idiomas no se pueden identificar de forma fiable, y para unos pocos ni siquiera hay un perfil.

Y el texto de la web lleva consigo los sesgos de la web. La versión 2 también aprendió de mensajes y correos electrónicos de personas reales, y no se filtra nada más allá de lo que filtran las fuentes, así que una sugerencia puede incluir texto ofensivo o privado. Una sugerencia es una palabra que se muestra a la persona que escribe, quien decide si la acepta. Puedes desactivarla en cualquier momento en **Configuración → Capacidades → Sugerencias de palabras**.
