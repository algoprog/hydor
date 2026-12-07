---
title: Sugestões de palavras que nunca saem do seu computador
description: Como o Hydor completa a palavra que você está digitando e sugere a próxima em cerca de 200 idiomas, com um modelo de 49 milhões de parâmetros que roda no seu processador e aprende como você escreve sem que nada do que você digita saia da máquina.
date: 2026-11-23
tags: Sugestões de palavras, Pesquisa
cover: /img/blog/on-device-word-suggestions/cover.webp
coverAlt: Uma tecla de vidro marcada com Tab, preenchida até a metade com água turquesa luminosa, forma ondulações sobre uma superfície preta. Um rastro de pequenas luzes se afasta da tecla como letras prestes a serem digitadas.
og: /img/blog/on-device-word-suggestions/og.jpg
order: 3
---

Digite “Please let me know if you have any ques” no Hydor e **tions.** aparece em cinza depois do cursor. Pressione <kbd>Tab</kbd> para aceitar. É só isso que uma sugestão faz: completa a palavra que você está escrevendo e mostra a próxima em um tom mais discreto. O mais interessante é o pouco que isso exige. Um modelo de 48,8 milhões de parâmetros roda no seu processador, funciona em cerca de 200 idiomas e aprende como você escreve sem que nada do que você digite saia da máquina.

As sugestões de palavras do Hydor usam o [Grayling](https://github.com/algoprog/grayling), um motor de código aberto escrito em Rust (AGPL-3.0-only). Uma única instância roda no seu computador, compartilhada por todos os programas que a usam. Este artigo trata do modelo que ela roda, o [`grayling-49m`](https://huggingface.co/algoprog/grayling-49m). O Grayling também tem um app próprio para macOS, Windows e Linux ([downloads](https://github.com/algoprog/grayling/releases)), que leva as mesmas sugestões às caixas de texto de qualquer programa, e pacotes para npm (`grayling`), PyPI (`grayling`) e crates.io.

Cada seção começa com uma explicação simples e depois entra nos detalhes, com números da [ficha publicada do modelo](https://huggingface.co/algoprog/grayling-49m). Os números são da **versão 2**, publicada em 24 de novembro de 2026 e incluída no Hydor a partir da versão 0.111.0.

## O que aparece na tela

Enquanto você digita em uma caixa de mensagem, em um documento ou em uma nota, o Hydor mostra o restante da palavra em cinza depois do cursor e a próxima em um tom mais discreto. Você controla as sugestões de quatro maneiras:

- <kbd>Tab</kbd> aceita a palavra em cinza e coloca um espaço depois dela, como no teclado do celular. Pressione de novo para aceitar a próxima.
- <kbd>→</kbd>, com o cursor no fim do texto, aceita as duas palavras de uma vez.
- <kbd>Esc</kbd> oculta as sugestões até a próxima palavra.
- Continue digitando e elas somem por conta própria. Se você digitar as letras sugeridas, a sugestão continua aparecendo, cada vez mais curta.

Outras três coisas acontecem automaticamente:

- Uma **palavra digitada incorretamente** recebe um sublinhado pontilhado, e a palavra correta aparece em um pequeno rótulo. <kbd>Tab</kbd> insere a correção.
- Ao digitar **no meio do texto**, quando ainda há conteúdo depois do cursor, a sugestão aparece em um pequeno rótulo acima do cursor para que o restante do texto não saia do lugar.
- O espaço inserido por <kbd>Tab</kbd> é removido se o próximo caractere que você digitar for uma vírgula, um ponto ou outro sinal de pontuação.

<!-- figure: typing -->

Funciona nas caixas de mensagens, em parágrafos de **Documentação** e também nas caixas menores, como acompanhamentos, painéis Perguntar, notas de memória e seu perfil. O recurso vem ativado. Para desligá-lo, vá até **Configurações → Recursos → Sugestões de palavras**. O app só começa a baixar os arquivos na primeira vez que você digita em uma caixa de mensagens ou em um documento. Nesse momento, ele mesmo se configura e faz um download único de cerca de 1,2 GB. Sem sugestões em cinza na tela, todas as teclas funcionam como de costume. O [guia](/docs/documents-voice#word-suggestions-as-you-type) traz mais detalhes.

![A caixa de mensagens mostra o início da palavra em branco, o restante em cinza e a próxima palavra em um tom ainda mais discreto.](/img/app-suggest.webp "A caixa de mensagens do app. O restante da palavra aparece em cinza e a próxima em um tom ainda mais discreto.")

## Por que roda no seu computador

São três motivos.

**Nada do que você digita sai da máquina.** Para sugerir palavras, o sistema precisa ler o que você está escrevendo. É justamente o que você talvez prefira não enviar a um servidor. Aqui, as sugestões vêm de modelos que rodam no seu computador. O modelo que aprende com você fica na pasta de dados do app e não é compartilhado. Depois do primeiro download, o recurso funciona sem baixar mais nada e dispensa placa de vídeo.

**Acompanha seu ritmo.** Uma sugestão que chega depois da próxima tecla mais atrapalha do que ajuda. Enquanto você digita uma palavra, o motor reaproveita os cálculos ao receber a letra seguinte. Assim, responde rápido à maioria das teclas. A primeira sugestão de uma nova palavra é a mais lenta. Em um teste com textos digitados tecla por tecla, a mediana foi de 19 ms com o modelo pequeno sozinho e 41 ms com o Qwen3.5-0.8B junto dele (90% das sugestões ficaram abaixo de 55 ms e 244 ms, respectivamente). A medição foi feita em um AMD Ryzen Threadripper PRO 9955WX com 4 threads, enquanto o computador também estava ocupado com outras tarefas.

**Funciona no idioma em que você escreve.** O modelo foi treinado com textos em cerca de 200 idiomas, sem se limitar ao inglês e a alguns outros idiomas.

<div class="stats">
<div class="stat"><b data-count-to="48.8" data-suffix="M">48.8M</b><span>de parâmetros no modelo pequeno</span></div>
<div class="stat"><b data-count-to="202">202</b><span>idiomas nos textos de treinamento</span></div>
<div class="stat"><b data-count-to="19" data-suffix=" ms">19 ms</b><span>tempo mediano por sugestão durante a digitação, só com o modelo pequeno, na CPU</span></div>
<div class="stat"><b>0</b><span>palavras digitadas enviadas para fora do computador</span></div>
</div>

**Por dentro.** Os pesos ocupam 195 MB (float32). O modelo pequeno roda na CPU, no motor em Rust do Grayling. Dispensa Python, PyTorch e qualquer instalação adicional. O PyTorch é necessário só para treinar. Os tempos acima foram medidos com textos digitados tecla por tecla. A primeira sugestão de uma palavra é a mais demorada, e as teclas seguintes custam bem menos. Esse tempo inicial aparece no p90, de 55 ms com só o modelo pequeno e de 244 ms com o Qwen3.5-0.8B.

## Dois modelos, uma sugestão

Cada parâmetro é um valor aprendido, e 49 milhões representam muito pouco perto de um modelo de chat. Sozinho, o modelo pequeno poupa menos digitação que um modelo maior. Por isso, quando há memória suficiente (pelo menos 8 GB no computador, com 2,5 GB livres naquele momento), o Hydor roda um segundo modelo, o [Qwen3.5-0.8B-Base](https://huggingface.co/Qwen/Qwen3.5-0.8B-Base), e combina as previsões dos dois. Com menos memória, o modelo pequeno trabalha sozinho e o resultado é um pouco pior. A opção **Modelo de linguagem** nas configurações oferece **Automático**, **Ativada** e **Desativada**. Em **Tamanho do modelo de linguagem**, você escolhe 8 bits (cerca de 830 MB, com sugestões um pouco melhores) ou 4 bits (cerca de 560 MB).

<!-- figure: pipeline -->

**Por dentro.** O modelo pequeno combina convoluções curtas com atenção. O Qwen3.5-0.8B-Base é um modelo base e apenas dá continuidade ao texto. O motor do Grayling usa o [llama.cpp](https://github.com/ggml-org/llama.cpp) para iniciar um `llama-server` local, com o arquivo de 8 bits (`Q8_0`) ou de 4 bits (`Q4_0`), um slot e um contexto de 2.048 tokens, e pede as previsões mais prováveis. O modelo pequeno usa o tokenizador do Qwen3.5 sem alterações. Isso permite combinar as previsões, pois os dois modelos pontuam as mesmas partes das palavras. A combinação é calculada para cada uma dessas partes:

```text
p = (1 − λ) · p(Qwen3.5) + λ · p(small model)
```

λ é o peso dado ao modelo pequeno em cada passo. Esse valor vem de um mecanismo pequeno que aprende o peso (`gate.json`), em vez de usar uma constante. Outros quatro componentes determinam o que aparece na tela.

- **A identificação do idioma.** O motor estima o idioma a partir dos tokens, usando os 20.000 mais frequentes de cada idioma e a probabilidade de cada um. Com os primeiros 16 tokens, acerta 88,7% das vezes. Aceita a previsão quando a probabilidade a posteriori chega a 0,9, o que acontece em 87,5% desses textos. Das previsões aceitas, 95,3% estão corretas. Os erros ocorrem principalmente entre variedades próximas (dialetos do árabe, bósnio e croata, malaio e indonésio, xhosa e zulu) e raramente têm efeito. Em 99,3% das frases completas, a decisão sobre combinar os modelos é a mesma para o idioma previsto e o idioma real.
- **A escolha por idioma.** Para cada uma das 204 variantes linguísticas do FLORES-200, `switch.json` determina se o motor combina as previsões com as do Qwen3.5 (104 variantes) ou usa só o Qwen3.5, conforme a alternativa mais precisa na metade de desenvolvimento do FLORES-200. Inglês, espanhol, alemão e francês estão entre os idiomas em que o Qwen3.5 sozinho se sai melhor, até o modelo ter aprendido com a sua escrita ([veja abaixo](#learning-how-you-write)).
- **Respeito às letras que você digitou.** Quando você está no meio de uma palavra, o motor mantém apenas continuações compatíveis com as letras já digitadas e usa essas opções para completá-la.
- **A lista de palavras.** Depois que você digita duas letras de uma palavra, o motor também considera as 20 palavras mais comuns daquele idioma que começam com essas letras. A lista abrange 183 idiomas, com frequências calculadas a partir dos textos públicos de pré-treinamento. Ocupa 23 MB e é baixada uma única vez junto com o modelo pequeno. A pontuação de uma palavra candidata segue `ln P(word) + 0.25 · ln f(word)`. P é a probabilidade da palavra inteira segundo os modelos, e f é sua frequência relativa entre as palavras da lista. A decisão de mostrar a palavra continua sendo tomada pela comparação da probabilidade dos modelos com o limiar. A lista muda qual palavra aparece, sem mudar a frequência das sugestões. Nos textos reservados para a comparação, ela poupa de 3 a 6 teclas a mais em cada 100.

## Quando o modelo fica em silêncio

Uma sugestão errada atrapalha. Por isso, cada previsão vem com um valor de confiança, e o Hydor só a mostra se a confiança for suficiente. **Segurança antes de mostrar** define o limiar. As três opções correspondem a metas de acerto entre as sugestões exibidas. **Mais** (o padrão) busca 20%, **Equilibrado**, 40%, e **Mais seguro**, 50%.

**Por dentro.** Um valor de confiança de 0,8 diz pouco até que você saiba como a confiança do modelo se relaciona com o acerto. O arquivo `calibration.json` da ficha registra, para cada modo (a combinação, só o Qwen3.5 ou só o modelo pequeno), a confiança necessária para acertar 30%, 40% ou 50% das sugestões exibidas, medida no FLORES-200. O Hydor acrescenta o limiar de 20%, medido da mesma forma. O mesmo limiar produz outras taxas de acerto em outros tipos de texto. Nas conversas de uma pessoa, o limiar de 30% acertava 41% das vezes. Por isso, **Mais** tem como meta 20%. Nessas conversas, esse limiar dá 29% de acerto e exibe sugestões em 71% dos momentos possíveis, ante 46%.

A qualidade de uma configuração é medida pela **economia de digitação**, ou seja, a parcela de teclas que as sugestões poupam em relação a digitar sem ajuda. Aceitar uma sugestão custa um <kbd>Tab</kbd>, então completar a palavra com 6 letras poupa 5 teclas.

<!-- figure: keystrokes -->

Por isso, os sistemas são comparados na mesma taxa de acerto. Um modelo que mostra uma sugestão a cada tecla sempre poupa mais digitação, mas a maioria das previsões sai errada e atrapalha. Cada modelo é ajustado para mostrar só as previsões com confiança suficiente para chegar à mesma taxa de acerto. Assim, dá para comparar a economia de digitação em condições equivalentes. Nas frases de 193 idiomas que usam espaços (FLORES-200 devtest, 20 frases por idioma, as primeiras 16 palavras de cada uma, todas inéditas para o modelo), cada sistema atinge a taxa de acerto a que foi ajustado:

<!-- figure: threshold -->

No modo **Equilibrado**, a combinação poupa 10,3% das teclas, ante 9,0% do Qwen3.5 sozinho, um ganho de 1,3 ponto percentual (intervalo de 95% de +1,2 a +1,5). Na média por idioma, em vez de por frase, são 10,4% ante 9,1%. No idioma mediano, 8,9% ante 6,7%. O modelo pequeno sozinho poupa 5,7%. Ele serve para complementar o modelo maior.

## Cerca de 200 idiomas

A maior parte dos sistemas de autocompletar funciona bem em inglês e em poucos outros idiomas. Um modelo grande também funciona assim. As piores sugestões são nos idiomas dos quais ele leu pouco. O modelo pequeno foi treinado para ajudar justamente nesses casos.

**Por dentro.** O modelo aprendeu apenas com textos públicos. O corpus reuniu 49,4 bilhões de tokens em 202 idiomas, sobretudo do [FineWeb-2](https://huggingface.co/datasets/HuggingFaceFW/fineweb-2) e do [FineWeb-Edu](https://huggingface.co/datasets/HuggingFaceFW/fineweb-edu), com uma parcela da Wikipédia e do MADLAD-400 para os idiomas com pouco texto na web, além de algumas conversas. Antes do treinamento, foram removidos todos os documentos que continham alguma frase do FLORES-200, de modo que as frases de teste fossem inéditas para o modelo. O treinamento teve três etapas, cada uma partindo da anterior: cerca de 2 bilhões de tokens, depois 7,5 bilhões e, por fim, 10 bilhões.

A distribuição dos textos faz diferença na última etapa. Dos textos usados nela, 70% vêm dos 141 idiomas em que o Qwen3.5-0.8B tem o pior desempenho (alguns são lidos até 10 vezes), 27% vêm dos outros idiomas e 3% vêm de conversas. Ler o corpus inteiro uma vez produziu um modelo melhor na média, mas pior justamente onde o Qwen3.5 precisa de ajuda, porque os idiomas com menos dados receberam um décimo da parcela que teriam nessa etapa. A versão 2 acrescentou uma quarta etapa de 1 bilhão de tokens. Cerca de um terço veio de textos que pessoas digitaram, como mensagens a um assistente e e-mails. Por isso, a nova versão poupa mais digitação que a versão 1 em e-mails (23,4% ante 17,0% com o modelo sozinho) e no chat. Uma execução de controle que usou apenas textos da web não trouxe ganhos nesses casos.

<!-- figure: languages -->

Os quatro idiomas da figura estão entre os maiores ganhos listados na ficha. Com só 20 frases por idioma, há bastante ruído. A taxa de acerto da primeira previsão é mais estável. *acc@1* mede quantas vezes o token mais provável segundo o modelo é o que de fato vem a seguir, em 204 idiomas, com 40 frases por idioma. Nos 204 idiomas, a combinação chega a 23,0%, ante 21,3% do Qwen3.5 sozinho. Nos 57 idiomas em que o Qwen3.5 é mais fraco (abaixo de 10%), são 8,6% ante 6,6%. Nesse grupo, o modelo pequeno sozinho, com 8,0%, já supera o Qwen3.5. No total, o modelo pequeno o supera em 75 idiomas, e a combinação é melhor em 84 e pior em 10 (por mais de meio ponto percentual).

Em inglês, acontece o inverso. Nas mensagens digitadas para um assistente e nos e-mails, acrescentar o modelo pequeno não traz ganho. No modo **Equilibrado**, a combinação poupa 38,0% nas mensagens, ante 38,3% do Qwen3.5 sozinho. Nos e-mails, são 33,0% ante 33,1%. É para isso que existe a escolha por idioma.

## Como o modelo aprende com a sua escrita

Por padrão, o modelo pequeno também aprende seus nomes, termos e jeito de escrever. Ele lê as fontes que você deixa ativadas: suas mensagens aos agentes, as respostas dos agentes, as notas de memória que você escreveu e seus documentos. O aprendizado acontece quando o computador está ocioso (você está há dez minutos sem digitar e há memória disponível), em segundo plano, na prioridade mais baixa, toda noite, toda semana ou só quando você clica em **Treinar de novo**. O que você escreveu fica no seu computador. O modelo gerado fica na pasta de dados do app e não é compartilhado.

<!-- figure: learning -->

Em um computador sem placa de vídeo, uma execução pode levar horas. Quando há uma placa NVIDIA com pelo menos 4 GB livres ou um Mac com Apple silicon, o treinamento usa esse hardware e roda várias vezes mais rápido. A prioridade é usar uma placa que nenhum outro programa esteja usando. Se todas estiverem ocupadas por servidores de modelos (vLLM, Ollama), a execução compartilha a placa de um servidor ocioso e deixa ainda 2 GB livres. Enquanto os servidores estão trabalhando, o treinamento roda na CPU. Durante uma execução, você pode clicar em **Pausar**, o que conserva o aprendizado até ali, inclusive após uma reinicialização, e então em **Retomar**. Você também pode clicar em **Parar**, o que descarta a execução e preserva o modelo que já tem. **Esquecer o que aprendeu** exclui o modelo criado a partir da sua escrita e volta ao que veio com o app.

**Por dentro.** O risco de aprender com os textos de uma só pessoa é esquecer o que já sabia. O Hydor lida com isso de duas formas. Primeiro, **cada execução recomeça com o modelo que veio com o app** e aprende com tudo o que você escreveu (a parte mais recente, em torno dos últimos três milhões de palavras). Antes da versão 0.110.0, cada treino curto da noite partia do resultado anterior. Ao longo das semanas, o modelo piorava em outros idiomas e, por fim, na sua própria escrita. Segundo, durante o treinamento, **o modelo revê textos públicos junto com os seus**. O modelo vem com 20 milhões de tokens de texto público, e cada execução revê trechos diferentes para conservar o que aprendeu nos outros idiomas. O que você digitou tem mais peso que o restante (**Peso das minhas próprias palavras**, 4 por padrão, com valores de 1 a 16).

A cópia personalizada só é usada para os idiomas em que você escreve (segundo a ficha, depois de aprender com pelo menos 2.000 tokens de um idioma). Nos demais, o app usa o modelo original, de modo que o aprendizado não prejudique os idiomas que você não usa. Isso exige cerca de 250 MB a mais de memória enquanto o recurso de sugestões está rodando.

O que se ganha com isso? A ficha mediu a diferença em mensagens que uma pessoa mandou a agentes de IA, em sua maioria agentes de programação. O modelo aprendeu com as mensagens escritas antes de 28 de outubro de 2026 e foi testado em 673 mensagens das últimas duas semanas da pessoa, que ele nunca tinha visto:

<!-- figure: personal -->

Sem ter aprendido com a pessoa, acrescentar o modelo pequeno custaria 2,1 pontos percentuais nessas conversas (28,4% ante 30,5%). Por isso, o Hydor começa usando só o Qwen3.5 para o inglês. Depois da personalização, a combinação poupa 0,8 ponto a mais que o Qwen3.5 sozinho (31,3% ante 30,5%; intervalo de 95% de +0,1 a +1,4). Em um computador sem memória suficiente para o Qwen3.5, o modelo pequeno sozinho ganha 5,7 pontos, cerca de um terço a mais. São mensagens de uma só pessoa, principalmente para agentes de programação. Use os números como referência. Com suas mensagens, o resultado pode ser diferente.

## Código aberto e fácil de testar

O modelo `grayling-49m` (chamado `hydor-suggest-49m` até 30 de novembro de 2026) está no [Hugging Face](https://huggingface.co/algoprog/grayling-49m) sob AGPL-3.0-only, assim como o Hydor (o tokenizador vem do Qwen3.5, sob Apache-2.0). Ele roda no [Grayling](https://github.com/algoprog/grayling), que gera as sugestões de palavras do Hydor. Qualquer programa no seu computador pode usar o [motor](https://github.com/algoprog/grayling/tree/main/crates/grayling), escrito em Rust. A receita pública de treinamento e os scripts de teste estão em [`training`](https://github.com/algoprog/grayling/tree/main/training), no mesmo repositório. Se você quiser receber sugestões em todos os programas, o app do Grayling para macOS, Windows e Linux, disponível na página de [versões](https://github.com/algoprog/grayling/releases), mostra as sugestões nas caixas de texto de qualquer um deles.

O modelo é incompatível com `transformers`, por isso `AutoModel` não o carrega. O pacote Python do Grayling carrega o modelo, sem PyTorch e sem precisar compilar nada:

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

O snapshot também inclui a lista de palavras, `words.bin` (23 MB, de cerca de 337 MB no total). Sem `words=`, o motor funciona sem a lista. No exemplo da ficha, o primeiro texto imprime `word='mento'` com confiança de 0,77 para um mínimo de 0,24 (`show=True`). O segundo imprime `word='help.'` com 0,06 (`show=False`). O modelo tem só 6% de confiança e, por isso, não mostra a sugestão. `precision` é a proporção de acertos esperada entre as sugestões exibidas. **Mais** corresponde a `0.2`, **Equilibrado** a `0.4` e **Mais seguro** a `0.5`. A tabela da ficha começa em `0.3` (valores menores usam esse mesmo limiar), e o Hydor acrescenta o limiar de `0.2`, medido do mesmo jeito.

## Comparação com teclados de celular

Os teclados de celular fazem isso há anos. Como uma sugestão do Grayling se compara às deles? O teste digitou os mesmos 279 textos, tecla por tecla, em cada programa. São 60 mensagens em inglês que pessoas escreveram a um assistente (do OpenAssistant oasst2), 59 frases em inglês e 160 frases em oito outros idiomas do FLORES-200 devtest. Cada programa insere o espaço à sua maneira. O Grayling o insere depois de <kbd>Tab</kbd>, e os teclados o inserem automaticamente. O Grayling usa o limiar padrão (**Mais**, 20% de acerto). A tabela mostra quantas teclas a primeira sugestão poupou:

| | Mensagens em inglês | Frases em inglês | 8 outros idiomas |
|---|---|---|---|
| Grayling, os dois modelos | 43,4% | 45,3% | 35,0% |
| Grayling, só o modelo pequeno | 34,2% | 31,0% | 20,2% |
| Gboard (Android) | 35,0% | 28,3% | 26,9% |
| Teclado do iPhone (QuickType) | 34,1% | 34,8% | 30,6% |

Com os dois modelos, a única palavra em cinza do Grayling poupa mais teclas do que a primeira sugestão de cada teclado nos três grupos. A diferença é de 8,4, 16,9 e 8,1 pontos percentuais em relação ao Gboard e de 9,3, 10,5 e 4,4 em relação ao teclado do iPhone. Todos os intervalos pareados de 95% ficam acima de zero. As mensagens favorecem o Grayling. O modelo pequeno leu a maioria das conversas do OpenAssistant durante o treinamento, enquanto as frases do FLORES-200 ficaram de fora.

Há outro detalhe na comparação. Os teclados mostram três palavras em uma faixa, e tocar em qualquer uma das três conta como ajuda. Por esse critério, o Gboard poupa 43,6%, 37,9% e 36,6%, e o teclado do iPhone, 46,5%, 47,4% e 39,1%. Com a faixa inteira, o Gboard empata com o Grayling nas mensagens em inglês, fica um pouco à frente (1,6 ponto) nos outros idiomas e atrás nas frases em inglês. A faixa do iPhone fica de 2 a 4 pontos à frente nos três grupos. Nos outros idiomas, o modelo pequeno sozinho fica atrás dos dois teclados.

**Por dentro.** O método e os números de todos os programas testados (macOS, Windows, Edge, outros teclados Android e programas Linux) estão no [`evals/report.md`](https://github.com/algoprog/grayling/blob/main/evals/report.md) do repositório, com o que foi possível medir em cada caso e o que ficou de fora.

## Limites

Um modelo desse tamanho comete erros simples, como problemas de concordância e sugestões inadequadas para palavras raras e nomes. Sozinho, poupa 5,7% das teclas onde o Qwen3.5 poupa 9,0% (com 40% de acerto, no FLORES). Seu valor está na combinação e no que aprende com você.

Os testes usaram frases do FLORES-200 (notícias traduzidas, textos de viagem e de wiki), duas coleções públicas de mensagens e e-mails e as conversas de uma só pessoa. A variedade de conversas e documentos testados é limitada. O limiar vem do FLORES, de modo que a taxa de acerto das sugestões muda em outros textos. Como o modelo viu a maioria das conversas do OpenAssistant no pré-treinamento, os números nessas mensagens o favorecem. A comparação com teclados de celular usou um conjunto de 279 textos em um só computador, com os teclados rodando em emuladores e simuladores. Ela indica como se comparam nessas condições. A experiência com o aparelho na mão é outra questão, e o relatório explica o que foi possível medir em cada caso.

Para cerca de um terço dos idiomas, há pouco texto público e a precisão é baixa mesmo com esse modelo (8,6% nos 57 idiomas mais fracos). Alguns idiomas são difíceis de identificar com segurança, e para alguns poucos nem existe um perfil.

Textos da web carregam os vieses da web. A versão 2 também aprendeu com mensagens e e-mails de pessoas reais. A filtragem é a das próprias fontes, então uma sugestão pode trazer texto ofensivo ou privado. A sugestão é de uma palavra, mostrada a quem digita, e a pessoa decide se aceita. Você pode desligar o recurso a qualquer momento em **Configurações → Recursos → Sugestões de palavras**.
