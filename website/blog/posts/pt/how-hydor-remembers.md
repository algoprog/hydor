---
title: Como o Hydor se lembra: uma memória para todos os agentes
description: Como o Hydor encontra as poucas notas que vale a pena passar a um agente, as entrega na hora certa e as mantém verdadeiras, com o que medimos ao reproduzir sessões reais.
date: 2026-10-31
tags: Memória, Por dentro
cover: /img/blog/how-hydor-remembers/cover.webp
coverAlt: Pequenos cartões luminosos flutuam em águas escuras, cada um ligado por um fio de luz a um ponto brilhante no centro, de onde se espalham ondulações.
og: /img/blog/how-hydor-remembers/og.jpg
order: 1
---

Diga a um agente que o servidor de homologação fica desligado nos fins de semana e ele se lembra disso a tarde toda. Abra uma nova sessão amanhã e ele pergunta de novo. Troque o Claude Code pelo Codex e você explica pela terceira vez. Você virou a memória que leva os fatos de um agente para outro.

A solução óbvia é um arquivo de notas que todo agente lê no início. Funciona até o arquivo crescer. Depois de alguns meses, um projeto tem centenas de notas, quase nenhuma sobre a tarefa do momento, e toda sessão paga para ler todas elas.

Salvar uma nota, portanto, é a parte fácil. O que importa vem depois: encontrar, entre centenas, a única nota que tem a ver com o pedido, entregá-la antes do erro e não depois, e perceber quando ela deixou de ser verdade. Este post acompanha a nota do servidor de homologação por essas três etapas.

Todas as figuras são interativas. As que fazem buscas usam 88 notas que inventamos para uma loja virtual de exemplo, pontuadas pelo mesmo modelo e pelo mesmo código que rodam no app.

## Uma memória, todos os agentes

No [Hydor](/), Claude Code, Codex, Custom (o agente do próprio Hydor, para qualquer modelo) e agentes que falam ACP, como o Gemini CLI, compartilham um só conjunto de notas. As memórias próprias do Claude Code e do Codex ficam desativadas nessas sessões. Assim, há um único lugar para ler, corrigir ou desfazer o que seus agentes sabem.

Cada nota pertence a você, a um projeto ou a uma sessão. É isso que decide quem a recebe.

<!-- figure: shared -->

As notas são a menor de três camadas:

- **Notas** guardam um fato cada, em uma ou duas frases, como o comando que roda os testes. Os agentes recebem as que importam sem precisar pedir.
- **Artigos da wiki** são mais longos e ligados entre si, como uma explicação de como o código de busca se encaixa. Os agentes recebem uma linha sobre um artigo pertinente e o abrem se precisarem.
- **Documentos** são seus arquivos originais. Os agentes os pesquisam e citam, mas só quando pedem.

Um modelo pequeno, à sua escolha, mantém as camadas abastecidas: o **modelo auxiliar**. Ele lê documentos novos, conversas encerradas e mensagens de commit e anota o que vale a pena guardar. O resto deste post trata principalmente das notas, porque são elas que precisam se manifestar sem que ninguém peça.

<details class="more">
<summary>Como uma nota é armazenada</summary>

Uma nota é uma linha no SQLite: a quem se aplica (você, um projeto ou uma sessão), o texto de até 500 caracteres, de onde veio, quando expira e quantas vezes os agentes a receberam e a usaram. Um projeto é a pasta em que a sessão trabalha ou a raiz do repositório Git, se houver um.

As notas de outro projeto só aparecem quando um agente as busca, com uma exceção. Quando uma sessão executa um comando na pasta de outro projeto (`cd ../other && npm test`), ela recebe as regras para o que executa ali. Na primeira vez que executa um comando ou edita um arquivo nessa pasta, recebe também o perfil daquele projeto e até 3 regras que você declarou sobre ele, em até 800 caracteres. Um projeto que guarda a memória só para si não entrega nada.

Você escolhe o modelo auxiliar em **Configurações → Agentes → Modelos → Modelo auxiliar**.

</details>

## A hora certa

Uma boa nota na hora errada é ruído. “Nunca faça commit de um arquivo `.env`” não serve de nada para um agente que está lendo o código e faz toda a diferença para um que está prestes a executar `git commit`. Por isso, o agente começa com pouco, e a memória só volta a se manifestar quando algo novo diz respeito ao trabalho. Percorra uma sessão para ver o que é acrescentado, e quando.

<!-- figure: session -->

A maioria das mensagens não acrescenta nada. Quando uma acrescenta, o limite é de três notas e 1.500 caracteres. Um arquivo ou um comando pode trazer duas notas e 800 caracteres. O que não é entregue fica em um índice de títulos curtos, para que o agente saiba o que pode consultar.

Tudo chega apresentado como contexto: pode estar desatualizado, e o que você diz agora vem primeiro.

<details class="more">
<summary>Como as notas chegam a cada agente, e o que o cache de prompts tem a ver com isso</summary>

Boa parte da entrega é moldada pelo cache de prompts do provedor. Claude Code e Codex recebem a explicação, os perfis e o índice nas instruções, que ficam iguais em todas as sessões de um projeto até que as notas mudem. Assim, o provedor pode reaproveitar o que guardou. As notas que têm a ver com sua primeira mensagem chegam antes dela, em um `<system-reminder>`, com até três linhas da wiki e três habilidades pertinentes.

O índice é ordenado por quanto cada nota foi usada, em faixas que dobram de tamanho, e depois pela alteração mais recente. Por isso, ele fica igual de uma sessão para outra, e o cache continua válido. O que não cabe é contado por área.

Para arquivos, o Claude Code tem um hook `PostToolUse`, enquanto o Codex e os agentes ACP recebem as notas com sua próxima mensagem. O Custom lê a memória por conta própria, em um bloco que mantém até condensar a conversa.

</details>

## Encontrar a nota

Alguém pergunta: “O cliente pode ver o novo checkout neste sábado?” (na figura, “Can the client look at the new checkout this Saturday?”). A nota de que essa pessoa precisa diz que o servidor de homologação fica desligado nos fins de semana. As duas frases não têm em comum nenhuma palavra que valha a pena buscar, então uma busca por palavras nem a devolve. Um modelo de embeddings coloca sábado perto de fins de semana e classifica a nota em segundo lugar entre 88.

O significado tem seu próprio ponto fraco. Nomes carregam pouco dele: um caminho de arquivo ou número de versão se parece muito com qualquer outro. Por isso, o Hydor faz até três buscas ao mesmo tempo, por significado, por palavras e por nome exato, e combina os rankings.

<!-- figure: find -->

A pontuação de uma busca por palavras e um cosseno não estão na mesma escala, então o Hydor combina posições em vez de pontuações. Com a **fusão recíproca de rankings**, uma nota na posição r de uma lista ganha dela w ÷ (60 + r) pontos.

Quanto as palavras devem pesar? Em nove benchmarks de recuperação, o significado sozinho marcou 53,26 em nDCG@10, e as palavras sozinhas, 30,20. Com pesos iguais, o resultado foi 46,18, pior que o significado sozinho, porque coincidências de palavras empurraram boas notas para baixo. Com um décimo do peso, as palavras ajudaram: 53,87, melhor que o significado sozinho em oito dos nove conjuntos. Arraste o peso na figura e veja o ruído entrar.

**Mensagens posteriores têm pouco significado.** “Agora faça o mesmo para os reembolsos” diz pouco sozinha. Por isso, toda mensagem depois da primeira é buscada junto com a conversa: 60% da mensagem e 40% do título da sessão, da primeira mensagem e da anterior.

**Algumas notas valem para pedidos feitos com palavras que elas não contêm.** Uma regra sobre lançamentos deve aparecer quando você digita “agora publica”. Uma nota pode ter até três frases assim, suas **chaves**, escritas pelo agente que a salvou ou pela organização diária. Elas ajudam a busca a encontrar a nota, e os agentes nunca as veem.

<details class="more">
<summary>Palavras, nomes, atualidade e chaves em detalhe</summary>

**Palavras.** O Hydor envia até 32 palavras ao [FTS5](https://www.sqlite.org/fts5.html) do SQLite e classifica os resultados com BM25. Qualquer palavra pode corresponder, e as raras pesam mais. Palavras mais longas também correspondem pelo prefixo, então `deploy` encontra `deployment`. Sem a busca por significado, o Hydor usa só as palavras.

**Nomes exatos.** Um pedido que cita um arquivo, uma função, uma versão ou uma opção de linha de comando (`server/queue/worker.ts`, `v0.62.0`, `--resume`) também busca esses nomes. As notas que os contêm, no máximo três, entram na fusão como uma terceira lista de peso 1.

**Atualidade e uso.** Uma nota alterada ou consultada há pouco tempo e com frequência ganha um pouco mais: sua pontuação é multiplicada por 1 + 0,3 × e^(−idade / 90 dias) + 0,2 × min(1, log₂(1 + consultas) ÷ 6). Ser entregue não conta como uso.

**O que é buscado.** Só uma mensagem que pede algo: o que você digitou, uma opção em que clicou, a instrução de um agente líder ao seu subagente e a resposta de um subagente, já que é a partir dela que o líder age. O vetor de significado de uma mensagem posterior é normalize(0,6 · mensagem + 0,4 · conversa). As palavras e os nomes exatos vêm só da mensagem, e uma mensagem com menos de três palavras é buscada apenas por nomes exatos. Uma sessão que você retoma é buscada pela conversa.

**Chaves.** Cada chave tem no máximo 200 caracteres. Os agentes as fornecem pelo campo `applies` da ferramenta `remember`. A organização diária acrescenta de 1 a 3 a até 60 notas que não as têm, começando pelas mais usadas, e editar uma nota faz com que as chaves do modelo auxiliar sejam geradas de novo. Por palavras, uma chave é buscada junto com sua nota, com redução aos radicais. Por significado, vale para a nota a melhor pontuação entre seu próprio vetor e os de suas chaves. Uma mensagem curta (até 8 palavras, das quais pelo menos 2 de conteúdo) também encontra uma nota cuja chave contenha todas elas, no máximo 3, como faz um nome exato.

As chaves do modelo auxiliar são filtradas como em [doc2query--](https://arxiv.org/abs/2301.03266) (Gospodinov, MacAvaney e Macdonald, ECIR 2023): uma chave só fica se seu cosseno com a nota for de pelo menos 0,35 e ela não estiver no quinto inferior do lote. Com 5.000 notas de 3 chaves cada, uma busca levou de 1,3 a 1,5 vez o tempo de uma sem chaves, o que dá alguns milissegundos.

</details>

## Saber quando não dizer nada

Uma busca sempre devolve alguma coisa. Pergunte a um projeto de 88 notas “O que eu cozinho hoje à noite?” (“What should I cook tonight?”) e uma delas ainda vai ficar em primeiro lugar. Ordenar é metade do trabalho. A outra metade é decidir onde parar.

Um corte fixo não funciona, porque a escala muda com o pedido. No projeto de exemplo, uma similaridade de 0,30 deixa passar 2 notas para um pedido curto e 52 para uma instrução longa. Um projeto real se comporta do mesmo jeito: nas primeiras mensagens de 40 sessões, suas 88 notas tiveram similaridade média de 0,20 com uma pergunta curta e de 0,44 com uma instrução longa.

Por isso, o Hydor pergunta quanto uma nota se destaca das outras para aquele pedido. Ele calcula a média e o desvio padrão de todas as pontuações, deixando de fora os 5% maiores, para que boas correspondências não elevem o limiar contra si mesmas. Uma nota precisa então ficar um certo número de desvios padrão acima dessa média.

<!-- figure: stand-out -->

### O limiar sobe com o número de notas

Quantos desvios bastam? Entre muitas notas sem relação, algumas pontuam alto por sorte. Com um limiar fixo de 2,3, cerca de uma em cem passa assim: menos de uma nota em 60, cerca de cinco em 500. Uma memória que funciona no primeiro mês afogaria seus agentes no segundo ano.

O Hydor fixa o número de notas que passam por sorte e deixa o limiar acompanhar. Para que cerca de α notas em n passem por acaso, o limiar é z ≥ Φ⁻¹(1 − α / n), e nunca menor que 2,0. No início de uma sessão, α é 0,6. Para mensagens posteriores é 0,4, porque uma interrupção no meio do trabalho precisa valer mais a pena.

<!-- figure: chance -->

Destacar-se não basta quando nenhuma nota vem ao caso, já que a melhor de um conjunto ruim ainda se destaca. Uma nota entregue sem pedido também precisa alcançar um cosseno de 0,25. A pergunta do jantar mostra o limite dos dois testes: três notas que não têm nada a ver com comida passam, com 0,29 a 0,32. Um agente pode ignorá-las, mas elas ainda ocupam sua atenção.

O grau de rigor é uma troca. Reproduzimos 782 mensagens de 242 sessões, com conjuntos de cerca de 60 notas e 42 mensagens avaliadas à mão:

| Limiar | Notas para uma primeira mensagem | Notas úteis encontradas | Notas entregues que ajudaram |
|---|---|---|---|
| 2,6 | 1,0 | 24% | 36% |
| 2,3 | 1,7 | 43% | 42% |
| 2,0 | 2,95 | 53% | 24% |

Abaixo de 2,3, as notas a mais ajudaram quase tanto quanto o acaso. É daí que vem o 0,6: com 60 notas, ele põe o limiar em 2,33.

<details class="more">
<summary>Memórias pequenas, suas próprias notas e notas que ninguém usa</summary>

**O limiar por tamanho.** No início de uma sessão, é de 2,33 para 60 notas, 2,65 para 150, 3,04 para 500 e 3,24 para 1.000. Para uma mensagem posterior, é de 2,47 para 60 notas e 3,16 para 500. Um nome exato passa tanto pelo limiar quanto pelo piso.

**Menos de 12 notas.** Não há volume que sirva de referência, então o que decide é um cosseno de pelo menos 0,30.

**Suas próprias notas dentro de um projeto.** Elas entram na busca de todos os projetos e disputam com as notas de cada um as mesmas poucas passagens por acaso. Para elas vale um α de 0,3, metade do valor do início, e o α de uma mensagem posterior também cai pela metade.

**Notas nunca usadas.** Uma nota entregue sem pedido cinco vezes ou mais e nunca usada precisa de meio desvio padrão a mais para ser entregue de novo. Um nome exato ou uma chave ainda passa.

**Linhas da wiki e habilidades.** As linhas da wiki usam o mesmo teste sobre as passagens da wiki (α de 0,3, cosseno de 0,30). A sugestão de uma habilidade também precisa se destacar pelo significado: só com duas palavras em comum, “armazenar” e “recuperar” já trariam uma habilidade de bancos de dados.

</details>

## Uma regra, logo antes do erro

Algumas notas só importam em um segundo da sessão. Por isso, uma regra pode indicar o comando a que se destina, como palavras em ordem: `git commit` ou `npm run deploy`. Logo antes de um comando correspondente ser executado, o agente recebe a regra.

Uma regra que você declarou com “nunca” ou “sempre” pode ser **rígida**. Ela recusa o primeiro comando correspondente de uma sessão e apresenta o próprio texto como motivo. A segunda tentativa passa, porque o agente, ou você, pode ter um bom motivo. Experimente alguns comandos:

<!-- figure: rules -->

Nenhum modelo participa. O Hydor divide o comando como um shell faria e compara palavras, então a resposta leva milissegundos.

### E antes de o agente parar

Outras regras tratam do que um agente deixa por fazer, e nenhum comando anuncia isso. Terminar sem fazer commit. Fazer push para a main sem reiniciar o serviço. Prometer um resultado “até as 14:30” quando você pediu quanto tempo falta. O Hydor confere essas regras quando um turno termina, comparando-as com o que o agente de fato fez.

<!-- figure: finish -->

Quando está tudo certo, nada é dito. Caso contrário, a regra volta uma vez, com o que ainda está pendente, e o agente termina o trabalho ou diz em uma linha por que para ali.

<details class="more">
<summary>Padrões, limites e como cada agente é avisado</summary>

**Antes de um comando.** Uma nota do tipo regra ou armadilha pode ter até quatro padrões: as palavras de um comando em ordem, `tool:` e o nome de uma ferramenta, e, opcionalmente, `@project` para a pasta do próprio projeto. Uma palavra do padrão corresponde a uma palavra do comando que seja igual a ela ou que comece com ela seguida de um destes caracteres: `/ . = :`. Assim, `npm run build` é acionado em `npm run build:web`. Uma string entre aspas é uma palavra só, então `echo "git commit"` não aciona nada. No máximo duas notas e 800 caracteres chegam antes de uma chamada, cada nota uma vez por sessão, e o hook desiste depois de quatro segundos. O Codex e os agentes ACP recebem a nota com a próxima mensagem, depois que o comando rodou.

**Antes de parar.** Essas regras levam uma condição de fim em `when`: `end:uncommitted`, `end:eta` ou `end:after <act> [unless <act>]`, em que uma ação é formada por palavras de comando, `tool:<name>` ou `edit:<glob>`, como em `end:after git push * main unless systemctl restart`. A organização pode propô-las. Uma regra que só tem uma condição de fim não pode ser rígida.

**O que é conferido.** `git status --porcelain`, limitado aos arquivos que o agente editou naquele turno e executado com `--no-optional-locks`, para não gravar nada. Um Git que não responde conta como limpo. Na resposta final, o Hydor procura um horário em uma frase sobre o futuro (“will”, “by”, “until”, “ETA”…) sem dizer quanto tempo falta. Código e horários de log ficam de fora, então “commit feito às 14:30” não é uma promessa. Para `after`, o Hydor procura uma última ação sem nenhuma ação `unless` junto dela ou depois. A conferência inteira precisa responder em até 4,5 segundos, ou o lembrete espera o próximo fim de turno.

**Como o aviso é dado.** No máximo 3 notas e 1.200 caracteres, uma vez por turno, terminando com “If the work is not finished, the user asked otherwise, or you are waiting for them, say so in one line and stop.” (se o trabalho não terminou, se o usuário pediu outra coisa ou se você está esperando por ele, diga isso em uma linha e pare). O Claude Code é impedido de parar uma vez, por um hook `Stop`. O Custom é avisado e continua. O Codex e os agentes ACP recebem uma mensagem logo após o turno, mostrada como uma única linha discreta, **Memória · Antes de terminar**.

**Quando fica em silêncio.** Enquanto o trabalho da própria sessão está rodando ou ela espera por você, depois de um turno que você interrompeu, em um subagente do Hydor, em uma sessão confidencial ou com a memória desativada.

</details>

## O que entra

Os agentes salvam uma nota quando você pede ou quando aprendem algo que uma sessão futura não descobriria sozinha: uma decisão e seu motivo, ou uma armadilha. Você também pode escrever notas, e o modelo auxiliar acrescenta algumas a partir de conversas encerradas.

Os mesmos agentes leem páginas da web, e-mails e arquivos de outras pessoas. Uma memória em que todo agente confia é um bom lugar para plantar uma instrução, então cada nota passa por uma série de verificações antes de ser salva. Passe algumas notas por elas:

<!-- figure: gate -->

Duas das verificações fazem a maior parte do trabalho.

**“O usuário disse” precisa de uma citação.** Um agente que afirma que você declarou algo precisa citar palavras que você digitou naquela conversa, e a citação precisa dizer o que a nota diz. Sem isso, a nota é salva como conclusão do próprio agente, e os outros são avisados de que ela não foi verificada. Só palavras citadas que digam nunca, sempre, não faça, não deve ou de agora em diante podem tornar uma regra rígida.

**Texto externo deixa marca.** Depois que um agente lê algo de fora, qualquer nota que suas próprias palavras não sustentem é salva como material citado. Os agentes a veem entre aspas. Ela não pode ser ligada a um comando, não pode ser rígida e nunca é mesclada com uma nota que você endossa. Uma página da web pode acabar em uma nota, mas não consegue escrever uma regra.

<details class="more">
<summary>Todas as regras para uma nota</summary>

- **Um fato por nota**, em uma frase que se sustente sozinha e diga do que trata, para que um pedido futuro, em outras palavras, ainda a encontre. Com o “Why:” (o porquê), no máximo 500 caracteres. Uma nota mais longa é recusada com a indicação do tamanho, e nada é cortado em silêncio.
- **Um tipo**: preferência, regra, decisão, armadilha, fato ou evento. Um evento aconteceu uma vez (um lançamento, um merge, uma correção que entrou), e o git e o changelog já o registram. Um evento sem nenhuma lição é recusado: “Save the lesson, not the event” (salve a lição, não o evento). Os outros terminam depois de 14 dias e são arquivados. Uma nota salva sem tipo é um fato.
- **Como se sabe**: você disse, foi verificado (um teste, um comando, um arquivo) ou é conclusão de um agente. Os agentes são avisados de quais não foram verificadas, e a organização confere essas primeiro.
- **Datas de término.** Uma nota que só vale até certa data, como a de uma viagem, recebe essa data, e depois dela os agentes deixam de recebê-la.
- **Correções substituem**, então há uma nota, e não duas que discordam. Um agente só pode reescrever uma nota que tenha visto no texto atual. Não pode reescrever nem esquecer uma nota que você declarou sem ter suas palavras, nem uma nota verificada sem também verificar. Quando discorda, ele salva uma nota que **contesta** a outra: as duas ficam, e a contestação vem logo depois da nota contestada onde quer que esta seja entregue ou encontrada.
- **Repetições.** Uma tentativa de salvar que só repete uma nota é recusada com o número dela. Uma nota que apenas se parece com outra (0,80 de similaridade) é salva, com até três notas parecidas listadas.
- **Nunca segredos.** Texto que pareça senha, chave, token ou número de cartão é recusado, assim como texto que soe como instruções para um agente.

**A conferência da citação** reduz os dois textos a palavras em minúsculas, e “…” divide uma citação em partes que devem ser encontradas em ordem (com pelo menos 16 caracteres e uma palavra de conteúdo no conjunto). Pelo menos metade das palavras de conteúdo da citação precisa estar na nota, e no mínimo duas delas (uma, para citações de até três palavras). Um subagente do Hydor pode citar o que você digitou para o líder dele, até quatro sessões acima.

**Texto externo** pode vir de uma página ou busca na web, de um e-mail, de um documento entregue, de um app conectado, de um comando como `curl` que busca dados, da resposta de um subagente do Hydor ou da resposta de um app, desde a última vez que a conversa foi condensada. Notas marcadas ficam fora dos resumos por assunto, do perfil e das sugestões para o `AGENTS.md`, e vêm por último quando são entregues. Enquanto uma sessão está exposta, só suas palavras citadas podem mudar seu perfil. Editar você mesmo uma nota em Configurações remove a marca.

</details>

## Manter as notas verdadeiras

Uma nota está certa no dia em que é escrita. Depois, alguém decide deixar a homologação ligada a semana toda, e a nota que evitava um sábado perdido começa a custar um. Notas erradas são piores que notas ausentes, porque os agentes agem com base nelas.

Arraste ao longo de quatro meses do projeto de exemplo para ver o que acontece com seis de suas notas.

<!-- figure: life -->

**As notas são ligadas ao código.** Uma nota de projeto que cita arquivos guarda o commit em relação ao qual foi escrita. A cada dez minutos, o Hydor verifica se o projeto tem commits novos e sinaliza as notas cujos arquivos mudaram. Até que uma delas seja conferida, os agentes que a recebem são avisados de que pode estar desatualizada.

**Uma organização roda cerca de uma vez por dia**, quando você está há dez minutos sem atividade. O modelo auxiliar lê cada nota sinalizada ao lado do diff de seus arquivos e então a mantém, corrige ou exclui. Ele mescla quase cópias, muda de lugar as notas arquivadas no lugar errado e arquiva eventos depois de duas semanas. Quando duas notas citam a mesma coisa, ele decide se a mais recente substitui a anterior.

**Uma reescrita não pode perder nada que importe.** Modelos gostam de suavizar uma frase e deixar cair o “nunca”. Por isso, toda reescrita é comparada com o original, sem modelo: cada caminho, nome, número e data precisa sobreviver, assim como cada frase que diga nunca, sempre, deve ou só. Uma reescrita que não passa é descartada.

Toda mudança fica no histórico da nota e pode ser desfeita. As notas arquivadas são guardadas para sempre: os agentes não as recebem, mas uma busca ainda as encontra.

<details class="more">
<summary>A organização, passo a passo</summary>

**Mesclar e mover.** Quase cópias são notas com pelo menos 0,7 de similaridade. Notas salvas por engano como suas vão para o projeto a que pertencem. A organização mostra ao modelo auxiliar até 20 notas sinalizadas com seus diffs.

**Notas substituídas.** Ela encontra pares de notas que citam a mesma coisa (um arquivo, um caminho, uma configuração, um nome exato…), no máximo 40 por dia, e o modelo auxiliar rotula cada um. Duplicata: a mais fraca é arquivada, mas só quando a nota mantida contém pelo menos quatro quintos de suas palavras de conteúdo e todos os seus caminhos, comandos, números, datas e frases de obrigação. Substituição: a mais antiga é arquivada, com a data em que deixou de ser verdade. Condicional e distinta: as duas ficam. Uma nota menos bem fundamentada nunca toma o lugar de uma mais bem fundamentada.

**Gatilhos.** Para regras e armadilhas que não têm nenhum, ela procura palavras de comando que sirvam. A maioria fica sem. Um padrão não pode ser acionado em mais de 5% dos últimos 500 comandos do projeto. Só você pode tornar uma regra rígida.

**O que uma reescrita precisa manter.** Cada caminho, nome de arquivo, trecho entre crases, palavra entre aspas, data, número e versão precisa continuar lá. Cada frase com nunca, sempre, não, deve, só ou não mais precisa de uma correspondente com pelo menos 60% de suas outras palavras de conteúdo. O relatório lista o que uma reescrita recusada teria perdido.

**Resumos.** Um lugar com mais de 2.400 caracteres de notas ganha **assuntos**, e um projeto ganha um **perfil** que começa pelas regras permanentes. Notas longas com cara de histórico (uma versão, uma data, vários caminhos) são passadas para a wiki quando completam uma semana e substituídas por uma referência de uma linha. Uma convenção que o `AGENTS.md` do projeto ainda não traz pode virar uma **sugestão** para ele, no máximo três por organização, e nada é gravado no seu projeto até você pressionar **Adicionar**.

**Aprender com as conversas**, ativado por padrão, lê o que você escreveu e a última resposta de cada agente em cada turno, nunca a saída das ferramentas. Corrige notas que a conversa mostra estarem erradas e guarda no máximo três coisas por dia que nenhum agente salvou.

**A amostra avaliada.** O modelo auxiliar também avalia até 20 notas entregues sem pedido no último dia, cada uma com a mensagem que acompanhou: 2 para claramente útil, 1 para relacionada, 0 para sem relação. Só as avaliações são guardadas, e **Aprendizado**, em Configurações, mostra a proporção considerada claramente útil nos últimos 30 dias.

</details>

### Os artigos seguem o mesmo padrão

A memória wiki é uma pasta de arquivos Markdown comuns: `wiki/` para os artigos, `raw/` para as fontes, um `index.md` e um `log.md`. Uma vez por dia, sem modelo, o Hydor marca como desatualizado todo artigo cujos arquivos mudaram, e o modelo auxiliar revisa até cinco.

Uma revisão pode substituir o que uma fonte mais recente contradiz, mas precisa listar cada afirmação que remove, com um motivo. Uma que deixe de fora mais de um quinto do artigo sem dar motivos é recusada, e uma que mantenha menos da metade é recusada sempre. A [documentação da memória wiki](/docs/wiki-memory) traz o resto.

<details class="more">
<summary>Divisão, áreas e redirecionamentos</summary>

Um artigo com mais de 12.000 caracteres é dividido em uma página central e partes que mantêm pelo menos 90% do texto. A partir de dez artigos, eles são agrupados em **áreas**, cada uma com uma **página central** de fatos principais, para que um agente possa ler uma só página central em vez do índice inteiro. Um artigo mesclado a outro permanece como redirecionamento.

</details>

## Significado, no seu próprio computador

A busca por significado precisa de um modelo, e o Hydor o roda no seu computador, na CPU: o [mDenseOn](https://huggingface.co/lightonai/mDenseOn), da LightOn, com 307 milhões de parâmetros, 768 dimensões e nove idiomas. Nenhuma nota é enviada a lugar algum para ser buscada.

Cada nota vira 768 números. Armazenados do jeito usual, eles ocupam 3.072 bytes, bem mais que o próprio texto da nota. O Hydor guarda 4 bits por número, um de 16 níveis ajustados à sua dimensão, e o vetor de uma nota cabe em 384 bytes.

<!-- figure: bits -->

Arredondar tanto assim não custa quase nada. Em dez conjuntos de recuperação, o nDCG@10 mudou em média −0,05 ponto em relação à precisão completa, e −0,27 no pior deles.

<details class="more">
<summary>O modelo, os níveis e a pontuação</summary>

O Hydor roda [uma versão ONNX de 8 bits](https://huggingface.co/algoprog/mDenseOn-ONNX) do modelo em um pequeno processo Python que para depois de cinco minutos ocioso. O download tem cerca de 340 MB, o ambiente Python ocupa mais uns 150 MB, e o processo usa 0,55 GB de memória depois de carregado. Ele ficou a até 0,2 ponto de nDCG@10 da precisão completa em SciFact e NFCorpus.

Os 16 níveis por dimensão foram ajustados com Lloyd–Max (k-means em uma dimensão) em 32.400 textos nos nove idiomas do modelo. O pedido permanece em precisão completa. O Hydor monta uma tabela de consulta uma vez por pedido e então pontua cada vetor em uma só passagem, somando as entradas correspondentes aos seus bytes. Dividir cada pontuação pelo comprimento do vetor armazenado levou a perda média de −0,24 para −0,05, sem custo na hora da busca. O pior conjunto foi o SciDocs.

Quando a memória livre fica baixa, cada busca lê os vetores em fluxo do banco de dados. O início de uma sessão espera o processo por no máximo 1,5 segundo. Passado esse tempo, usa só as palavras.

</details>

### Modelos pequenos recebem menos

O Custom pode rodar modelos com janelas de contexto pequenas, nas quais uma memória generosa tomaria o espaço do trabalho. Ali, a memória recebe uma parcela da janela, e não um tamanho fixo.

<!-- figure: window -->

<details class="more">
<summary>As três classes</summary>

Uma janela com menos de 12.000 tokens é **mínima**. Até cerca de 33.000, é **enxuta**, quando o modelo não passa pelo OpenRouter. As demais são **completas**, assim como Claude Code, Codex e agentes ACP, que gerenciam o próprio contexto.

Uma janela mínima recebe um bloco de no máximo 6% dela, com até três notas, sem índice e sem nada acrescentado com mensagens ou operações em arquivos. Uma enxuta recebe no máximo 6%, cinco notas, um índice curto e uma nota com uma mensagem. No fim de um turno, uma enxuta recebe 1 nota em até 600 caracteres, e uma mínima, nenhuma. Um teste com um projeto de 150 notas mediu o bloco em 1.668 caracteres para um modelo de 8k, 3.776 para um de 32k e 7.323 para um de 200k.

</details>

## O que as outras sessões estão fazendo

A memória guarda o que foi aprendido. Ela não consegue dizer a um agente que outra sessão está no meio de uma refatoração na mesma pasta ou que já está treinando o modelo que você ia pedir.

Por isso, com sua primeira mensagem, um agente também fica sabendo das sessões cujo trabalho pode esbarrar no dele: a tarefa, a etapa em que estão, os jobs e os arquivos sem commit. Ele é instruído a não mexer nas alterações delas e a mandar uma mensagem antes, caso os trabalhos entrem em conflito. Podem existir centenas de sessões, então cada uma das recentes recebe uma pontuação, e no máximo cinco são mencionadas. Mude uma sessão abaixo para ver quando vale a pena mencioná-la.

<!-- figure: sessions -->

Há uma última proteção. Quando um agente altera um arquivo que outra sessão em atividade alterou e ainda não incluiu em um commit, ele é avisado, uma vez por arquivo, e a edição nunca é bloqueada.

<details class="more">
<summary>Como as sessões são escolhidas, e o que a pontuação soma</summary>

Das 400 sessões mais recentes, o Hydor considera as que estão trabalhando, têm jobs rodando ou estiveram ativas nas últimas 3 horas. Ele pula os subagentes do Hydor da própria sessão e o líder dela, mas inclui outros subagentes do mesmo líder. Mensagens posteriores mencionam só o que é novo. Sessões confidenciais e as de outras pessoas nunca são citadas. Um agente pode pedir mais com a ferramenta `sessions_at_work`: outra consulta, todos os projetos, até 48 horas atrás, ou uma sessão em detalhe.

- **Lugar.** A mesma árvore de trabalho (a pasta mais próxima com `.git`) vale 3. O mesmo repositório em outro worktree, ou o mesmo projeto, vale 1,5.
- **Arquivos.** Arquivos sem commit valem 4 mais 0,5 por arquivo, até cinco, se esta sessão também os alterou; caso contrário, 1,5 mais 0,1 por arquivo, até dez.
- **Atividade.** 2 para uma sessão trabalhando, 1,5 para uma que espera por você e, nos demais casos, e<sup>−idade / 1 h</sup>. Jobs rodando somam 1,5.
- **Tarefa.** Até 4, a partir do cosseno entre a mensagem e a sessão e da correspondência BM25 das palavras da mensagem com o título e os pedidos da sessão. Um cosseno de 0,6 ou mais soma 1.

Só são mencionadas sessões com 4 pontos ou mais, então compartilhar uma pasta não basta. Os vetores são os que a caixa de busca já guarda, do mesmo modelo no seu computador. Em uma cópia das sessões de uma instalação, escolher 2 de 13 candidatas levou 0,7 segundo.

O indexador obtém os arquivos que cada sessão alterou das transcrições que já lê. `git status --porcelain` mostra quais estão sem commit, e o Hydor guarda o resultado em cache por 10 segundos. O Claude Code fica sabendo de um conflito logo antes da edição, por um hook `PreToolUse`; o Custom, com a resposta da ferramenta de edição; o Codex e os agentes ACP, com a próxima chamada ao Hydor ou com sua próxima mensagem.

</details>

## Isso ajuda?

Cada parte do sistema precisava ajudar em sessões que não tinham servido para ajustá-la. Reconstruímos as notas como estavam logo antes de cada mensagem de sessões reais, acertamos o relógio para aquele momento e passamos a mensagem por duas versões do Hydor. Modelos de linguagem então avaliaram cada item entregue por qualquer uma das versões, sem saber de qual vinha: sem relação, relacionado ou claramente útil. Ajustamos o sistema em 40 sessões e o testamos em outras 40, com 934 mensagens.

A primeira comparação é com uma linha de base simples: um limiar fixo, com cada mensagem buscada pelas próprias palavras. A segunda acrescenta as chaves e os dois ajustes, para suas próprias notas e para notas que ninguém usa.

<!-- figure: results -->

**O Hydor diz menos, e uma parte maior do que diz está certa.** Em relação à linha de base, ele entrega menos da metade dos itens sem relação em uma sessão e cerca de dois quintos a menos de caracteres.

**O silêncio tem um preço.** Ele também entrega cerca de um quinto a menos de itens claramente úteis. Para as notas, essa queda está dentro do ruído do teste. Para as linhas da wiki, não.

**As chaves recuperam a maior parte.** Em mensagens posteriores, a proporção de notas úteis encontradas sobe de 70% para 92%, ao custo de 32 caracteres a mais por mensagem e de um aumento de notas sem relação que fica dentro do ruído.

<details class="more">
<summary>As tabelas, com intervalos</summary>

A linha de base fixa o limiar em 2,3 no início e em 3,0 depois. Ela busca cada mensagem pelas próprias palavras, incluindo toda resposta de subagente e todo aviso. Usa um cosseno fixo de 0,35 para as linhas da wiki, sugere habilidades com duas palavras em comum e não dá regras antes de comandos. Das 934 mensagens de teste, 537 vieram do sistema, entre avisos e respostas de subagentes. Quatro avaliadores concordaram com um kappa ponderado de 0,85 a 0,95. Em cada célula, a linha de base vem primeiro, depois o Hydor sem chaves.

| Onde | Itens por mensagem | Sem relação por mensagem | Considerados claramente úteis | Itens úteis do conjunto encontrados |
|---|---|---|---|---|
| Primeiras mensagens | 3,10 → 1,77 | 1,55 → 0,70 | 15% → 20% | 95% → 74% |
| Mensagens digitadas posteriores | 0,57 → 0,35 | 0,27 → 0,14 | 24% → 32% | 79% → 65% |
| Retomadas | 1,76 → 0,10 | 1,38 → 0,03 | 8% → 67% | 4 → 2 de 4 |
| Linhas da wiki | 0,29 → 0,16 | 0,13 → 0,05 | 26% → 36% | 87% → 65% |
| Sugestões de habilidades (primeiras mensagens) | 1,95 → 0,28 | 1,52 → 0,15 | 6% → 9% | 5 → 1 de 5 |

A queda nos itens sem relação supera o ruído em todas as linhas (primeiras mensagens: −0,85, intervalo de −1,25 a −0,47). Nos itens úteis, a queda nas primeiras mensagens está dentro do ruído (−0,21, intervalo de −0,50 a +0,08). Só as linhas da wiki mostram uma perda acima do ruído.

As chaves e os dois ajustes, sem → com, nas mesmas 40 sessões de teste, com intervalos de 95% de um bootstrap pareado sobre as mensagens (10.000 reamostragens):

| Onde | Itens por mensagem | Sem relação por mensagem | Considerados claramente úteis | Itens úteis do conjunto encontrados | Caracteres por mensagem |
|---|---|---|---|---|---|
| Mensagens digitadas posteriores (329) | 0,35 → 0,46 | 0,14 → 0,17 (+0,03 [−0,00, +0,07]) | 30% → 30% | 70% → 92% (+0,22 [+0,04, +0,39]) | 139 → 172 (+32 [+11, +54]) |
| Primeiras mensagens (40) | 1,77 → 2,23 | 0,75 → 0,97 (+0,22 [+0,00, +0,45]) | 24% → 22% | 74% → 87% (+0,13 [−0,11, +0,41]) | 664 → 814 (+150 [+8, +304]) |

Em retomadas, mensagens inseridas, linhas da wiki e sugestões de habilidades, a única mudança acima do ruído são alguns caracteres a mais nas mensagens inseridas (+17 [+5, +30]). A versão sem chaves é a que está à direita na primeira tabela, avaliada de novo. Os mesmos itens receberam avaliações com alguns pontos de diferença (primeiras mensagens: 20% ante 24% claramente úteis, 0,70 ante 0,75 sem relação), mais ou menos o ruído dos avaliadores. No conjunto de desenvolvimento, só as chaves aumentaram o recall nas mensagens digitadas posteriores em +0,45 [+0,13, +0,73], sem mudança na precisão.

</details>

### As regras, reproduzidas

Também reproduzimos todos os comandos das sessões de teste com os gatilhos que a organização havia proposto. Eles entregaram 505 notas. Avaliadas uma a uma, 241 ajudaram naquele momento, 172 tinham relação e 92 chegaram na hora errada.

Um resultado mudou o desenho do sistema. Examinamos cada pedido que a pessoa precisou repetir, e uma regra antes de um comando não teria evitado nenhum deles. Eram todos coisas deixadas por fazer: um commit, um deploy, uma previsão dada como tempo restante. É por isso que existem regras para o fim de um turno.

Reproduzidas em 114 sessões, as regras de commit e de publicação voltaram 25 vezes. Sete delas pegaram algo de fato deixado por fazer, 12 tinham relação e 6 estavam erradas. Os 4 lembretes de commit errados vieram todos da própria reprodução, que precisa adivinhar o que entrou em commits, enquanto o app lê o `git status` real.

<details class="more">
<summary>Fim de turno, citações e notas substituídas, em números</summary>

**Regras antes de um comando.** Cerca de 8 acionamentos e 4.800 caracteres por sessão. Só 3 de 82 chamadas a `recall` sobre procedimentos vieram depois de um acionamento da mesma nota.

**Regras no fim de um turno.** Os turnos das 40 sessões de desenvolvimento, das 40 de teste e de mais 34 em que a pessoa precisou repetir um pedido, pulando os turnos em que o trabalho da própria sessão está rodando ou ela espera. Avaliação às cegas.

| Regra | Lembretes | Pegaram algo de fato deixado por fazer | Relacionados | Errados |
|---|---|---|---|---|
| Commit (`end:uncommitted`, proposta pela organização em uma cópia) | 13 | 4 | 5 | 4 |
| Publicar após um push para a main (`end:after git push * main unless systemctl restart`, com `@project`) | 12 | 3 | 7 | 2 |
| Previsão como tempo restante (a parte dos horários) | 4 | 2 | 2 | 0 |
| Uma segunda conferência de previsão, para uma resposta que diz que o trabalho continua e não dá um tempo | 30 | 0 | 23 | 7 |

As regras de publicação e de previsão são as duas que a pessoa mantém no perfil, escritas como notas para a reprodução. A segunda conferência de previsão não pegou nenhuma das vezes em que a pessoa precisou perguntar quanto faltava, por isso está desativada. Pular os turnos em que o trabalho da própria sessão rodava eliminou cerca de dois quintos dos lembretes, todos desnecessários, exceto um.

**Suas palavras.** Os agentes atribuíram 128 notas ao usuário. Em uma revisão às cegas de 60, o usuário tinha declarado 36, deixado 14 implícitas e não tinha dito nada parecido em 10. Com a melhor citação que um agente conseguiu encontrar, a conferência aceitou 30 das 36 declarações explícitas, 7 das 14 implícitas e 6 das 10 afirmações sem sustentação. Ela separa material externo das suas palavras, mas muitas vezes não percebe quando um agente vê nelas mais do que você disse. Havia dados externos em três quartos de todos os salvamentos (632 de 823). Contar as respostas de subagentes só quando o próprio subagente tivesse lido dados externos liberaria apenas 8 dos 55 casos marcados unicamente por causa de subagentes, por isso a regra inclui todas as respostas de subagentes.

**Notas substituídas.** Em uma cópia da memória (604 notas), quatro organizações consultaram 160 pares: 132 distintos, 18 condicionais, 7 substituições e 3 duplicatas. Os avaliadores consideraram certos ou defensáveis 79 dos 80 rótulos da amostra (o errado: uma duplicata). Das 9 reescritas aplicadas, nenhuma perdeu algo que importe e 1 perdeu um detalhe. Das 3 que a conferência de preservação barrou, 1 tinha perdido algo que importa. Reescrever uma nota para acrescentar a condição da outra está desativado: o ganho em relação a manter as duas nunca foi medido.

**Tipos.** As classificações do modelo auxiliar concordaram com os rótulos de um avaliador com um kappa de 0,64. Ele não classificou nenhuma regra, armadilha ou preferência como evento.

</details>

### Testado e descartado

Muitas boas ideias não sobreviveram à reprodução.

- **Bloquear uma nota parecida com outra.** Teria barrado um terço de todas as notas novas, e, de 60 desses salvamentos avaliados, só 11 eram duplicatas ou atualizações de verdade. Por isso, a nota é salva, e as parecidas são listadas.
- **Uma resposta mais curta para `recall`.** Mostrar só as notas que se destacam reduziu a resposta a um quarto do tamanho, mas os agentes acabavam citando notas de todas as posições. Ela teria mostrado 24% das notas que eles usaram, ante 93%.
- **Referências a notas que quase passaram.** Uma linha para cada nota logo abaixo do limiar apontava para uma nota claramente útil 5% das vezes e para uma sem relação em cerca de 67%.
- **Um filtro de Benjamini–Hochberg** no lugar do limiar perdeu notas claramente úteis em mensagens posteriores e ficou em silêncio com muito mais frequência nas primeiras, sem ganho de precisão.
- **Um prior do ACT-R**, da ciência cognitiva, no lugar do reforço simples para notas recentes, não previu melhor que ele quais notas seriam usadas. Os dois ficaram perto do acaso.

<details class="more">
<summary>Os números, e mais cinco</summary>

- **`recall`.** Com a forma mais curta, a resposta passou de 11.314 para 2.868 caracteres por chamada. Ele mostra 25 notas por inteiro.
- **Bloquear um salvamento.** Com 0,80 de similaridade, teria barrado 33% das notas novas.
- **ACT-R** (d = 0,5): em 291 inícios de sessão, AUC de 0,528 [0,518, 0,539] ante 0,526 [0,514, 0,539] para uso em até 14 dias.
- **Incorporar notas de incidentes a guias operacionais:** 1 de 33 grupos foi aceito em uma cópia da memória real.
- **Uma correção de hubness** (no estilo CSLS) não trouxe ganho no conjunto de desenvolvimento.
- **Buscar no fim de uma tarefa.** O aviso de um programa de que uma tarefa em segundo plano terminou encontrou tantas notas úteis quanto a linha de base ali, mas cerca de três itens sem relação para cada um útil. As etapas seguintes vêm com os comandos, por meio dos gatilhos.
- **O início de um subagente buscado pela instrução dividida em partes** encontrou 7 de 7 notas claramente úteis em vez de 3 de 7, mas 2,40 notas sem relação por instrução em vez de 0,88, com precisão de 0,04.
- **Regras oferecidas a partir do que você digita**, reproduzidas em um mês de mensagens digitadas, pegaram 2 das 35 repetições da pessoa antes que acontecessem.

</details>

Esses resultados cobrem uma pessoa em uma instalação. A reprodução reconstrói as notas a cada mensagem, mas usa a wiki e as habilidades como estavam quando a executamos. As contagens de uso são estimativas, e um item sem pontuação de um avaliador nunca conta como útil.

## O que você vê, e o que fica com você

A memória é sua para ler e corrigir. **Configurações → Recursos → Memória** mostra seu perfil, cada nota com seu histórico e o que a última organização mudou. A aba **Memória** de um projeto reúne suas notas, artigos da wiki e documentos em uma só lista.

- **Desfazer.** Depois de uma resposta, o chip **Memória · 1 adicionada** abre o que um agente salvou, com **Desfazer esta alteração**. **O que mudou** faz o mesmo para a organização. Notas excluídas ficam por 30 dias; as arquivadas, para sempre.
- **Por que uma nota está ali.** A janela dela diz quem a escreveu, como se sabe aquilo, quando se aplica e quantas vezes os agentes a receberam e a usaram. Uma nota que contesta outra aparece logo depois dela.
- **Como desligar.** O controle **Memória** a desativa para todas as sessões, e o menu de uma sessão, só para ela. **Aprender com as conversas**, **Organizar automaticamente** e **Busca por significado** têm cada um seu controle, e a memória wiki é ativada ou desativada por projeto.
- **Sessões confidenciais** não salvam nada, nunca são lidas pelo aprendizado e não usam a memória wiki.

As notas ficam no banco de dados do app, e as wikis, em arquivos comuns, tudo no seu computador. Só o modelo auxiliar que você escolher lê o restante: notas, suas palavras e as últimas respostas dos agentes, documentos e mensagens de commit, com os segredos retirados antes. Escolha um modelo que rode no seu próprio computador, e nada sai dele. [O que sai do seu computador](/docs/privacy) lista todas as conexões.

A documentação vai mais longe: [Como funciona a memória](/docs/how-memory-works), [Detalhes internos da memória](/docs/memory-internals) e as páginas do guia sobre [Memória](/docs/memory) e [Memória wiki](/docs/wiki-memory). Ou pergunte a um agente o que ele lembra sobre um projeto.
