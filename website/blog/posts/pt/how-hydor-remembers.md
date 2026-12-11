---
title: Como o Hydor usa a memória: uma só para todos os agentes
description: Claude Code, Codex e todos os outros agentes no Hydor compartilham uma memória que você pode consultar e cujas alterações pode desfazer. Veja onde ela fica, o que cada agente recebe e quando, como as notas certas são encontradas, como o app distingue suas palavras de textos externos, como a memória se mantém fiel aos fatos, como cada agente fica sabendo o que suas outras sessões estão fazendo e o que foi medido.
date: 2026-10-31
tags: Memória, Por dentro
cover: /img/blog/how-hydor-remembers/cover.webp
coverAlt: Pequenos cartões luminosos flutuam em águas escuras. Cada um se liga por um fio de luz a um ponto brilhante no centro, de onde se espalham ondulações.
og: /img/blog/how-hydor-remembers/og.jpg
order: 1
---

Diga a um agente que o servidor de homologação só fica ligado em dias úteis, e ele usa essa informação a tarde toda. Amanhã, em uma nova sessão, ele pergunta de novo. Troque de agente e a pergunta se repete, porque cada um guarda o que sabe em um lugar diferente. No fim, é você quem precisa lembrar e passar a informação de um para outro.

Este artigo apresenta outra forma de trabalhar, com uma única memória compartilhada por todos os agentes. Cada seção começa com uma explicação em linguagem simples e depois entra nos detalhes técnicos para quem desenvolve software ou cria sistemas de busca.

## Uma memória compartilhada

No [Hydor](/), todos os agentes que o app roda compartilham a mesma memória: Claude Code, Codex, Custom (o agente do próprio app, para qualquer modelo) e agentes compatíveis com ACP, como o Gemini CLI. Basta contar algo a um deles uma vez, e os outros passam a saber. As memórias próprias do Claude Code e do Codex ficam desativadas nessas sessões. Assim, há uma única memória que você pode abrir, editar e cujas alterações pode desfazer.

Uma sessão vê apenas três conjuntos de notas: as suas, as do projeto e as da própria sessão. O projeto é a pasta em que a sessão trabalha, ou a raiz do repositório Git quando há um. Um agente em um projeto só vê as notas de outro se buscá-las de propósito. A exceção é uma sessão que trabalha na pasta de outro projeto. Ela recebe as regras desse projeto para o que executar ali (veja *Regras de outro projeto*).

Nos detalhes técnicos, tudo fica no banco SQLite do app. Uma nota é uma linha com o escopo (você, um projeto ou uma sessão), um texto de até 500 caracteres, como se sabe aquilo, quando a nota deixa de valer e quantas vezes os agentes a receberam e a usaram.

## Três partes

A memória é uma só, com três partes que têm funções diferentes.

<!-- figure: parts -->

**Notas de memória** guardam fatos curtos, em uma ou duas frases cada. Todo agente começa com as notas que importam para o que está prestes a fazer, o que evita repetir perguntas. A **memória wiki** reúne artigos mais longos, com links, para cada projeto. Uma nota diz que os testes rodam com `npm test`. Um artigo explica como as partes do código de busca se encaixam. Os **documentos** são os próprios arquivos. Os agentes podem pesquisá-los e citá-los, mas só os recebem se pedirem.

Um modelo pequeno conecta as três partes, o **modelo auxiliar**, escolhido em **Configurações → Agentes → Modelos → Modelo auxiliar**. Ele lê documentos novos, conversas encerradas e mensagens de commit e guarda em notas e artigos o que vale a pena preservar.

## O que o agente recebe e quando

O agente recebe só uma parte da memória de cada vez. Recebe um pouco no início, mais um pouco apenas quando algo novo tem relação com o trabalho em curso, uma regra logo antes do comando ao qual ela se aplica e, ao fim do turno, uma regra que deixou de cumprir. O resto fica disponível para consulta.

<!-- figure: timeline -->

Os limites importam tanto quanto o conteúdo. Uma mensagem acrescenta no máximo três notas, em até 1.500 caracteres, e geralmente não acrescenta nada. Um arquivo ou comando acrescenta no máximo duas, em até 800.

A forma de entrega varia conforme o agente, sobretudo por causa do cache. Claude Code e Codex recebem a explicação, os perfis e o índice nas instruções. Essas instruções ficam iguais em todas as sessões de um projeto até que as notas mudem, para que o provedor possa reaproveitar o que guardou. As notas relacionadas à sua primeira mensagem chegam antes dela, em um `<system-reminder>`, com até três trechos da wiki e três habilidades pertinentes. Para arquivos, o Claude Code tem um hook `PostToolUse`. O Codex e os agentes ACP recebem as notas com a próxima mensagem que você enviar. O Custom lê a memória por conta própria, em um bloco que conserva até condensar a conversa.

O índice ordena as notas pela frequência de uso, em faixas que dobram de tamanho, e depois pela alteração mais recente. Assim, a ordem se mantém de uma sessão para outra e o cache do provedor continua válido. O que não cabe é contabilizado por área.

**Uma regra antes do comando ao qual se aplica.** Algumas notas só importam em um momento específico. “Nunca faça commit de um arquivo `.env`” se aplica a `git commit`. Uma nota do tipo regra ou armadilha pode indicar quando vale, com até quatro padrões: as palavras de um comando em ordem (`git commit`, `npm run build`), `tool:` e o nome de uma ferramenta, e, se necessário, `@project` para a pasta do próprio projeto. A nota chega logo antes de uma chamada correspondente (no Codex e em agentes ACP, chega com a próxima mensagem, depois da execução). São no máximo duas notas, até 800 caracteres, uma vez por sessão. Uma regra que você formulou com “nunca” ou “sempre” pode ser **rígida**: ela bloqueia o primeiro comando correspondente uma vez por sessão, mostrando o texto da nota como motivo, e deixa passar a segunda tentativa.

Nos detalhes técnicos, uma palavra do padrão corresponde a uma palavra igual no comando ou a uma que comece com ela seguida de um destes caracteres: `/ . = :`. Assim, `npm run build` também aciona a regra em `npm run build:web`. Uma cadeia entre aspas conta como uma só palavra, por isso `echo "git commit"` não aciona nada. A correspondência usa SQL e comparação de strings, então a resposta vem em milissegundos. O hook desiste após quatro segundos.

**Uma regra antes de o agente terminar.** Algumas regras tratam do que o agente deixa de fazer, e nenhum comando anuncia uma omissão. É o caso de terminar sem fazer commit, enviar mudanças para a main sem publicá-las ou dar uma previsão como horário (“pronto até 14:30”) em vez de dizer quanto falta a partir de agora. Uma regra assim usa uma condição de fim em `when`: `end:uncommitted`, `end:eta` ou `end:after <act> [unless <act>]` (uma ação é uma sequência de palavras de um comando, `tool:<name>` ou `edit:<glob>`), como em `end:after git push * main unless systemctl restart`. A organização automática pode sugerir essas condições. Uma regra que só tem uma condição de fim não pode ser rígida.

Quando um turno acaba, o Hydor examina o que o agente fez para ver se a obrigação de fato ficou pendente. Se estiver tudo em ordem, não diz nada. Ele procura arquivos editados no turno que ainda aparecem em `git status`, uma resposta final com um horário em uma frase sobre o futuro (“will”, “by”, “until”, “ETA”…) sem dizer quanto falta a partir de agora, e a última ação `after` sem uma ação `unless` simultânea ou posterior. Se houver algo pendente, a nota volta com a pendência (“3 arquivos que você alterou estão sem commit: a, b, c”). São no máximo 3 notas e 1.200 caracteres, uma vez por turno. A mensagem termina com “Se o trabalho não estiver concluído, se o usuário tiver pedido outra coisa ou se você estiver aguardando uma resposta, diga isso em uma linha e pare.”

O Claude Code é impedido de encerrar o turno uma vez, por um hook `Stop`. O Custom recebe o aviso e continua. O Codex e os agentes ACP recebem uma mensagem logo depois do turno, em uma linha discreta, **Memória · Antes de terminar**. O app não pede nada enquanto a sessão ainda estiver executando trabalho próprio ou esperando por você, depois de um turno que você interrompeu, em um subagente do Hydor, em uma sessão confidencial ou com a memória desativada.

Nos detalhes técnicos, `git status --porcelain` se restringe aos arquivos do turno e roda com `--no-optional-locks`, de modo que não grava nada. Se o Git não responder, o estado é tratado como limpo. Horários no código e nos logs ficam de fora (“commit feito às 14:30” não é promessa). Toda a verificação deve terminar em até 4,5 segundos. Se passar desse tempo, o lembrete fica para o próximo fim de turno.

**Regras de outro projeto.** Uma sessão que executa um comando na pasta de outro projeto (`cd ../other && npm test`) também recebe as regras desse projeto para o comando. Na primeira vez que executa um comando ou edita um arquivo ali, a sessão recebe o perfil desse projeto e até 3 regras que você declarou para ele, em até 800 caracteres. Um projeto que mantém a memória restrita a si mesmo não envia nada.

## Como as notas são encontradas

Na prática, duas buscas rodam ao mesmo tempo. Uma classifica as notas pelas palavras e dá mais peso às raras. A outra classifica por significado. Assim, “seja breve” encontra “Prefere respostas curtas com uma recomendação clara”, mesmo sem palavras em comum. As duas listas são combinadas pela posição de cada nota.

<!-- figure: hybrid -->

A busca por palavras usa [FTS5](https://www.sqlite.org/fts5.html) do SQLite com ranking por BM25. O pedido vira uma consulta de até 32 palavras, em que basta uma delas corresponder. Palavras mais longas também podem corresponder pelo prefixo, de modo que `deploy` encontra `deployment`. A busca por significado usa similaridade de cosseno entre embeddings, como explicado mais adiante.

As listas são combinadas por **fusão recíproca de rankings**. Um item na posição *r* de uma lista soma *w* ÷ (60 + *r*) à sua pontuação. Os pesos, escolhidos a partir de uma medição, são 0,1 para palavras e 1 para significado. Em nove benchmarks de recuperação, a busca só por significado marcou 53,26 em nDCG@10, e a busca só por palavras, 30,20. Com pesos iguais, a combinação ficou em 46,18, abaixo da busca por significado sozinha, porque correspondências ruidosas de palavras empurraram boas notas para baixo. Com um décimo do peso para palavras, a combinação chegou a 53,87 e superou a busca por significado em oito dos nove conjuntos. Sem a busca por significado, o app usa apenas a busca por palavras.

Dois outros fatores influenciam a ordem. Um pedido que cita um arquivo, uma função, uma versão ou uma opção de linha de comando (`server/queue/worker.ts`, `v0.62.0`, `--resume`) também busca esses nomes exatos. As notas que os contêm, no máximo três, entram como uma terceira lista com peso 1. Uma nota alterada ou consultada há pouco e com frequência recebe um pequeno reforço. Sua pontuação é multiplicada por 1 + 0,3 × e^(−idade / 90 dias) + 0,2 × min(1, log₂(1 + consultas) ÷ 6). Só receber a nota não conta como consulta.

**O que aciona a busca.** A busca parte de mensagens que pedem algo: o que você digitou, uma opção em que clicou, a instrução que um líder passou a um subagente e a resposta de um subagente, já que o líder age a partir dela. Depois da primeira mensagem, a busca combina a mensagem com a conversa. O vetor semântico é normalize(0,6 · mensagem + 0,4 · conversa), em que a conversa é representada pelo título da sessão, sua primeira mensagem e a mensagem anterior à atual. As palavras e os nomes exatos vêm só da mensagem. Para uma mensagem com menos de três palavras, só há busca por nomes exatos. Ao retomar uma sessão, a busca usa a conversa.

**Chaves.** A nota registra um fato, mas o agente chega a ele em uma situação concreta. Por isso, uma nota pode ter até 3 chaves, textos curtos de até 200 caracteres, escritos como alguém descreveria aquela situação (`now release it`, `push this to main`). O agente que salva a nota pode fornecê-las (na ferramenta `remember`, pelo campo `applies`). A organização automática escreve de 1 a 3 chaves para até 60 notas por dia que ainda não têm chaves, começando pelas mais usadas. Uma chave serve só para encontrar a nota. Ela não altera o que a nota diz e não é mostrada ao agente. Quando a nota muda, as chaves escritas pelo auxiliar são removidas e recriadas.

Na busca por palavras, as palavras da chave são pesquisadas junto com as da nota, após a redução aos radicais. Na busca por significado, vale a melhor pontuação entre o vetor da própria nota e os vetores de suas chaves. Uma mensagem curta (até 8 palavras, das quais pelo menos 2 são palavras de conteúdo) também encontra notas cujas chaves contêm todas essas palavras, até 3 notas, da mesma forma que um nome exato. Assim, a nota pode ser pertinente ao pedido mesmo sem se destacar no ranking.

Nos detalhes técnicos, as chaves escritas pelo auxiliar passam por uma filtragem como a de [doc2query--](https://arxiv.org/abs/2301.03266) (Gospodinov, MacAvaney e Macdonald, ECIR 2023). A chave só fica se tiver similaridade de cosseno de pelo menos 0,35 com a própria nota e estiver fora do quinto inferior do lote. As chaves não deslocam o limiar, cujas estatísticas são calculadas com a melhor pontuação de cada nota. Com 5.000 notas e 3 chaves por nota, a busca levou de 1,3 a 1,5 vez o tempo da busca sem chaves: alguns milissegundos.

## Quando uma nota se destaca

Ordenar a lista é metade do trabalho. A outra metade é decidir onde cortar. Um limiar fixo de similaridade não resolve, porque a semelhança entre o pedido e todas as notas depende principalmente do próprio pedido. Em uma medição com 88 notas de um projeto real e as primeiras mensagens de suas últimas 40 sessões, uma pergunta curta teve similaridade média de 0,20 com todas as notas, enquanto uma instrução longa teve média de 0,44. Um corte de 0,30 pode servir para a pergunta, mas deixa passar quase todas as notas para a instrução longa.

Por isso, a similaridade de uma nota é medida em relação à **distribuição das similaridades** entre o pedido e todas as notas. O app calcula a média e o desvio padrão excluindo os 5% melhores valores, que elevariam essas estatísticas. A nota é considerada pertinente ao pedido quando seu escore z chega a um limiar que aumenta com o número de notas.

<!-- figure: stands-out -->

**Por que o limiar sobe.** Um limiar fixo deixa passar mais notas por acaso conforme o conjunto cresce. Com um z fixo de 2,3, cerca de uma nota em cem passa por sorte. Isso dá menos de uma nota em um conjunto de 60 e cerca de cinco em um de 500. O limiar é então escolhido para que aproximadamente α notas passem por acaso, qualquer que seja o número *n* de notas: z ≥ Φ⁻¹(1 − α / *n*), nunca abaixo de 2,0. No início da sessão, α é 0,6. Em uma mensagem posterior, é 0,4. Isso dá, no início, um limiar de 2,33 com 60 notas, 2,65 com 150, 3,04 com 500 e 3,24 com 1.000. Em uma mensagem posterior, dá 2,47 com 60 e 3,16 com 500.

**Um piso de similaridade.** O limiar diz como uma nota se sai em relação às outras, mas isso por si só não garante semelhança. Para uma nota chegar sem ser pedida, a similaridade de cosseno também precisa alcançar 0,25. Um nome exato passa pelos dois critérios. Com menos de 12 notas, não há uma distribuição ampla o bastante para servir de referência. Nesse caso, vale um cosseno de pelo menos 0,30. Os trechos da wiki passam pelo mesmo teste entre as passagens da wiki (α de 0,3 e cosseno de 0,30), e a sugestão de uma habilidade também precisa se destacar pelo significado. Duas palavras em comum bastariam para sugerir, indevidamente, uma habilidade sobre bancos de dados em um pedido com “armazenar” e “recuperar”.

**Suas notas dentro de um projeto.** Suas notas entram na busca de qualquer projeto, onde disputam com as notas daquele projeto as poucas vagas que passam por acaso. No início da sessão, elas têm α de 0,3, metade do valor geral. Em uma mensagem posterior, o α também cai pela metade.

**Notas nunca usadas.** Uma nota entregue sem ser pedida cinco vezes ou mais e nunca usada precisa de mais meio desvio padrão para ser entregue novamente. A repetição sem uso é sinal de que o limiar a deixa passar com facilidade demais. Isso só vale para notas entregues sem pedido. Um nome exato ou uma chave ainda passa.

**Como escolhemos α.** Ao reproduzir 782 mensagens de 242 sessões, com conjuntos de cerca de 60 notas e 42 mensagens avaliadas manualmente, um limiar de 2,6 trouxe 1,0 nota por primeira mensagem e encontrou 24% das notas consideradas úteis. Com 2,3 foram 1,7 nota e 43% encontradas, com precisão maior (42% ante 36%). Com 2,0 foram 2,95 notas e 53% encontradas, mas a precisão caiu para 24%, e as notas extras ajudaram quase na mesma proporção que notas escolhidas ao acaso. Os valores de α foram escolhidos em um conjunto de desenvolvimento e verificados em outros (veja abaixo).

## Busca por significado no seu computador

A busca por significado precisa de um modelo, e ele roda no seu computador. É o [mDenseOn](https://huggingface.co/lightonai/mDenseOn) da LightOn, com 307 milhões de parâmetros, 768 dimensões, nove idiomas e licença Apache 2.0. O Hydor roda [uma versão ONNX de 8 bits](https://huggingface.co/algoprog/mDenseOn-ONNX) na CPU, em um processo leve em Python que para após cinco minutos sem uso. A instalação ocupa cerca de 150 MB. Depois de carregado, o modelo ocupa 0,55 GB e ficou a até 0,2 ponto em nDCG@10 da versão com precisão completa nos conjuntos SciFact e NFCorpus.

O vetor de cada nota é armazenado com **4 bits** por dimensão. São 16 níveis por dimensão, ajustados por Lloyd–Max (k-means em uma dimensão) a 32.400 textos nos nove idiomas do modelo. Isso reduz o tamanho de 3.072 para 384 bytes por nota. O vetor do pedido mantém a precisão completa. Sua pontuação em relação a uma nota é uma soma feita a partir dos bytes da nota e de uma tabela preparada uma vez por pedido. Assim, uma varredura lê cada vetor armazenado uma só vez.

<!-- figure: codebook -->

O custo da compressão foi medido em dez conjuntos de recuperação. Em relação aos vetores float32, a variação média em nDCG@10 foi de −0,05 ponto. No pior conjunto, SciDocs, a perda foi de 0,27. Dividir a pontuação pela norma do vetor armazenado mudou a perda média de −0,24 para −0,05 sem custo na hora da busca. Quando a memória livre fica baixa, cada busca lê os vetores do banco sob demanda. No início da sessão, o app espera no máximo 1,5 segundo pelo processo. Depois disso, recorre só à busca por palavras.

## Como as notas são escritas

Os agentes salvam uma nota quando você pede (“Lembre que o servidor de homologação só fica ligado em dias úteis”) ou quando aprendem algo duradouro que uma sessão futura não teria como descobrir por conta própria, como uma decisão e seu motivo ou uma armadilha. Você pode acrescentar notas em **Configurações → Recursos → Memória**, e o modelo auxiliar também escreve algumas. As notas seguem algumas regras.

- **Um fato por nota**, em uma frase que faça sentido por si só e diga do que trata. Assim, um pedido futuro feito com outras palavras ainda consegue encontrá-la.
- **Um tipo**: preferência, regra, decisão, armadilha, fato ou evento. Um evento é algo que aconteceu uma vez (um lançamento, uma integração ou uma correção incorporada), que o Git e o changelog já registram. Uma nota salva sem tipo é tratada como fato.
- **Quando se aplica**, no caso de uma regra ou armadilha: o comando ou a ferramenta a que ela se refere, ou o fim do turno (veja acima). Qualquer nota pode ter até três chaves.
- **Como se sabe o que a nota diz**: você afirmou, a informação foi verificada (por um teste, um comando ou um arquivo) ou veio de uma conclusão do agente ainda sem verificação. Os agentes são avisados de quais notas não foram verificadas, e a organização automática confere essas primeiro. Para marcar “Você disse”, o agente precisa citar uma mensagem que você digitou naquela conversa, e a citação precisa sustentar a nota. Um subagente do Hydor pode citar o que você digitou para o líder dele, subindo até quatro sessões. Se não houver citação válida, a nota é salva como conclusão do agente, que recebe a explicação. Uma regra rígida precisa de uma citação com termos como “nunca”, “sempre”, “não faça”, “não deve” ou “daqui em diante”.
- **Depois de ler conteúdo externo.** Se, desde a última vez que a conversa foi condensada, o agente recebeu texto externo no contexto (uma página ou busca na web, um e-mail, um documento recebido, um app conectado, dados obtidos com um comando como `curl`, a resposta de um subagente do Hydor ou de um app), uma nota que suas palavras não sustentam fica como material citado. Ela fica sem gatilhos, nunca vira regra rígida, não entra nos resumos de tópicos ou do perfil, nunca é sugerida para o `AGENTS.md`, não é combinada com uma nota sem essa marca e aparece entre aspas para os agentes. Uma página da web não consegue inserir uma regra desse jeito. Se você mesmo editar a nota em Configurações, a marca some. Enquanto a sessão estiver exposta a texto externo, seu perfil só muda com uma citação das suas próprias palavras.
- **Datas de validade.** Uma nota que só vale até certa data, como a de uma viagem, recebe essa data. Depois, os agentes deixam de recebê-la. Uma nota de evento vence após 14 dias e é arquivada.
- **Correções substituem a nota.** Assim, fica uma única nota, em vez de duas que se contradizem. O agente só pode reescrever uma nota se tiver visto a versão atual. Também só pode reescrever ou esquecer uma nota declarada por você se tiver suas palavras, ou alterar uma nota verificada se também a tiver verificado. Quando discorda, ele salva uma nota que **contesta** a outra. As duas ficam guardadas, e a contestação vem logo depois da nota contestada sempre que for entregue ou encontrada. Se uma tentativa de salvar apenas repete uma nota, o app a recusa e informa o número da nota original. Uma nota apenas parecida com outra (similaridade de 0,80) é salva, e o app lista até três notas parecidas.
- **Sem segredos.** O app recusa textos que pareçam conter senha, chave, token ou número de cartão, assim como textos que pareçam instruções para um agente.
- **Breve e com algo aprendido.** Uma nota (incluindo seu “Por quê?”) com mais de 500 caracteres é recusada, com indicação do tamanho, para que o agente encurte ou divida o texto. Nada é cortado em silêncio. Uma nota de evento sobre um lançamento, uma publicação, um deploy, uma tag ou uma versão que não registre nenhum aprendizado é recusada com a mensagem “Salve o aprendizado, não o evento”.

Nos detalhes técnicos, a verificação da citação reduz os dois textos a palavras em minúsculas. O sinal “…” divide a citação em partes que devem ser encontradas em ordem (com pelo menos 16 caracteres e uma palavra de conteúdo no total). A nota deve conter pelo menos metade das palavras de conteúdo da citação e pelo menos duas delas, ou uma quando a citação tem até três palavras.

Uma nota **arquivada** fica guardada em caráter permanente. Ela deixa de ser entregue aos agentes sem pedido, mas `recall` ainda a encontra. A aba **Memória** do projeto mostra a nota em **Notas → Arquivada**, com a opção **Restaurar**.

Tudo o que o agente recebe vem identificado como informação de contexto. As notas podem estar desatualizadas, e o que você diz agora tem prioridade. As notas que o auxiliar guardou a partir de documentos vêm por último, marcadas como material citado, assim como as que foram salvas após a leitura de dados externos. Cada uma aparece entre aspas.

## Como a memória se mantém fiel aos fatos

As notas são escritas no momento, sem que ninguém saiba o que vem depois, e o projeto muda. Tarefas em segundo plano mantêm a memória enxuta e correta. Cada alteração que elas fazem fica no histórico da nota e pode ser desfeita. Clique em uma etapa para saber mais.

<!-- figure: lifecycle -->

**Notas ligadas ao código.** Uma nota de projeto que cita arquivos fica vinculada a eles e guarda o commit que estava em vigor quando foi escrita. A cada dez minutos, o Hydor verifica se o commit mais recente do projeto mudou. Se mudou, o app sinaliza as notas cujos arquivos foram alterados, e os agentes que as recebem veem o aviso “pode estar desatualizada”. O app não reescreve nada em silêncio. Durante a organização, o auxiliar vê cada nota sinalizada com o diff dos arquivos, até 20 notas, e decide se mantém, corrige ou exclui a nota.

**A organização diária.** Cerca de uma vez por dia, se algo novo tiver sido escrito e você estiver há dez minutos sem interagir, o auxiliar junta notas muito parecidas (com similaridade de pelo menos 0,7), confere notas com o código e move para seus projetos as notas de projeto que foram salvas como notas sobre você. Ele classifica cada nota por tipo, arquiva notas de eventos com mais de 14 dias e pergunta a quais palavras de comando se aplica cada regra ou armadilha sem gatilho. A maioria fica sem gatilho, e nenhum padrão pode acionar a regra em mais de 5% dos últimos 500 comandos do projeto. As regras aceitas assim nunca ficam **rígidas**. Só você pode tornar uma regra rígida. Um escopo com mais de 2.400 caracteres em notas ganha **tópicos**, e um projeto ganha um **perfil** que começa pelas regras permanentes. **Aprender com as conversas**, ativado por padrão, também lê o que você escreveu e a última resposta do agente em cada turno, sem ler a saída das ferramentas. Isso permite corrigir notas que a conversa mostra estarem erradas e guardar até três informações por dia que nenhum agente salvou.

**Notas substituídas por outras mais recentes.** A organização encontra pares de notas que citam a mesma coisa (um arquivo, um caminho, uma configuração, um nome exato…), até 40 por dia. O auxiliar classifica cada par. *Duplicada*: a nota mais fraca é arquivada se a que fica contiver pelo menos quatro quintos das suas palavras de conteúdo e todos os seus caminhos, comandos, números, datas e enunciados obrigatórios. Caso contrário, as duas ficam. *Substituição*: a mais antiga é arquivada com a data em que deixou de valer. *Condicional* e *distinta*: as duas ficam. Uma nota com evidência mais fraca nunca substitui uma com evidência mais forte. A organização também escreve chaves e sugere condições de fim junto com os gatilhos.

**A amostra avaliada.** Com **Aprender com as conversas** ativado, o auxiliar avalia até 20 notas entregues sem pedido no último dia, cada uma com a mensagem à qual foi anexada. Uma nota claramente útil vale 2, uma relacionada vale 1 e uma sem relação vale 0. Só as pontuações da avaliação ficam registradas. **Aprendizado** mostra a proporção considerada claramente útil nos últimos 30 dias.

**O que uma reescrita precisa preservar.** Toda reescrita feita pelo auxiliar, seja uma junção, uma correção ou um corte para o `AGENTS.md`, é conferida sem modelo. Cada caminho, nome de arquivo, trecho entre crases, palavra entre aspas, data, número e versão precisa continuar presente. Para cada frase que contenha “nunca”, “sempre”, “não”, “deve”, “só” ou “não mais”, é preciso haver uma correspondente com pelo menos 60% das demais palavras de conteúdo. Uma reescrita que falha na conferência não é aplicada, e o relatório lista o que ela teria perdido.

Notas longas que registram um histórico (uma versão, uma data, vários caminhos) são passadas para a wiki quando completam uma semana e substituídas por uma referência de uma linha. Uma convenção ainda ausente do `AGENTS.md` do projeto pode virar uma **sugestão** para o arquivo, com no máximo três por organização. O app só grava no projeto depois que você clica em **Adicionar**.

## Memória wiki em poucas palavras

A memória wiki é uma pasta de arquivos Markdown comuns. `wiki/` contém os artigos, `raw/` contém as fontes, e há um `index.md` e um `log.md`. A [documentação da memória wiki](/docs/wiki-memory) explica o restante. Aqui estão os detalhes menos óbvios.

Cada artigo indica suas fontes e pode ser revisado, além de receber acréscimos. Quando uma fonte nova contradiz uma afirmação ou a torna desatualizada, o auxiliar pode substituí-la, mas precisa listar as que removeu e justificar cada remoção. Uma reescrita que deixa de fora mais de um quinto do artigo é recusada, a menos que justifique cada corte. Se conservar menos da metade, é sempre recusada. Um artigo com mais de 12.000 caracteres é dividido em uma página central e partes que preservam pelo menos 90% do texto.

Os artigos ficam ligados ao código, assim como as notas. Uma vez por dia, sem usar um modelo, o Hydor marca como desatualizado todo artigo cujos arquivos mudaram, e o auxiliar revisa até cinco artigos por dia. A partir de dez artigos, eles são organizados em **áreas**, cada qual com uma **página central** que reúne os fatos principais. Assim, o agente pode ler uma página central em vez do índice inteiro. Um artigo incorporado a outro continua existindo como redirecionamento.

## O que as outras sessões estão fazendo

A memória guarda o que foi aprendido. Ela não diz o que está acontecendo agora: que outra sessão está no meio de uma refatoração na mesma pasta, ou já está treinando o modelo que você ia pedir. Por isso, com a sua primeira mensagem, um agente também fica sabendo das poucas outras sessões que têm a ver com o trabalho dele: as da mesma cópia de trabalho ou do mesmo projeto, as que têm arquivos alterados e ainda sem commit, as que estão trabalhando agora ou com jobs em execução, e as que têm uma tarefa parecida com esta. De cada uma vem o que ela está fazendo, em que etapa do plano está, seus jobs e seus arquivos sem commit. O agente é orientado a deixar as alterações da outra sessão em paz e a perguntar a ela antes, com uma mensagem de uma sessão para a outra, quando os dois trabalhos puderem colidir. As mensagens seguintes mencionam só o que é novo.

Você pode ter centenas de sessões, então elas nunca são listadas. O Hydor pontua as recentes e passa no máximo cinco; as demais são contadas, e um agente pode pedir mais com a ferramenta `sessions_at_work` (outra consulta, todos os projetos, até 48 horas atrás, ou uma sessão em detalhe).

**Um aviso antes da colisão.** Quando um agente altera um arquivo que outra sessão em andamento mudou e ainda não commitou, ele é avisado: o Claude Code logo antes da edição, por um hook `PreToolUse`; o Custom junto com a resposta da ferramenta de edição; o Codex e os agentes ACP na próxima chamada ao Hydor ou na sua próxima mensagem. O aviso vem uma vez por arquivo e por sessão, e a edição nunca é bloqueada. Sessões confidenciais e as de outras pessoas nunca são citadas.

Nos detalhes técnicos, os candidatos são as 400 sessões mais recentes, mantidas se estiverem trabalhando, tiverem jobs ou tiverem estado ativas nas últimas 3 horas; os subagentes do Hydor da própria sessão e a sessão principal dela ficam de fora, outros subagentes da mesma sessão principal não. Cada candidata recebe 3 pela mesma árvore de trabalho (a pasta mais próxima com `.git`), 1,5 pelo mesmo repositório em outro worktree ou pelo mesmo projeto; 4, mais 0,5 por arquivo até cinco, por arquivos sem commit que esta sessão também alterou, senão 1,5 mais 0,1 por arquivo; 2 por estar trabalhando agora, 1,5 por estar esperando ou por ter jobs, senão e<sup>−age/1 h</sup>; e até 4 pela semelhança da tarefa, a partir do cosseno entre o vetor da mensagem e o da sessão (os vetores quantizados que a busca já guarda, do mesmo modelo no seu computador) e da correspondência BM25 das palavras da mensagem com o título e os pedidos da sessão, mais 1 quando a semelhança é clara (um cosseno de 0,6 ou mais). Só as sessões com pelo menos 4 pontos são informadas, então compartilhar uma pasta não basta por si só. Os arquivos que uma sessão alterou vêm das transcrições que o indexador já lê, e `git status --porcelain` diz quais ainda estão sem commit, com cache de 10 segundos. Em uma cópia das sessões de uma instalação, escolher 2 de 13 candidatas levou 0,7 segundo.

## Janelas de contexto pequenas

O Custom pode rodar modelos com janelas de contexto pequenas, nas quais a memória precisa deixar espaço para o trabalho. Nesses casos, a parte da janela reservada à memória é calculada em porcentagem, com três classes: **mínima** para janelas abaixo de 12.000 tokens, **enxuta** até cerca de 33.000 quando o modelo não roda pelo OpenRouter e **completa** para o restante. Claude Code, Codex e agentes ACP gerenciam o próprio contexto e entram na classe completa.

<!-- figure: budgets -->

Uma janela mínima recebe um bloco de até 6% do contexto, com no máximo três notas, sem índice nem acréscimos em mensagens ou operações com arquivos. Uma janela enxuta recebe até 6%, cinco notas, um índice curto e uma nota junto com uma mensagem. Ao fim do turno, uma janela enxuta recebe 1 nota em até 600 caracteres, e uma mínima não recebe nenhuma. Em um teste com um projeto de 150 notas, o bloco mediu 1.668 caracteres para um modelo de 8k, 3.776 para um de 32k e 7.323 para um de 200k.

## Avaliação em sessões reais

Cada parte do sistema só foi mantida se ajudou em sessões que não foram usadas para ajustá-la. O código da memória foi executado novamente sobre sessões reais, lado a lado com uma versão sem a parte em questão. Modelos de linguagem avaliaram os itens entregues sem saber de qual versão vieram. **(a)** O limiar, a combinação com o contexto da conversa e a seleção do que pesquisar foram medidos contra uma linha de base simples: limiar fixo de 2,3 no início e 3,0 depois, busca só com as palavras de cada mensagem, busca para todas as respostas de subagentes e avisos, trechos de wiki com cosseno fixo de 0,35, sugestões de habilidades com duas palavras em comum e nenhuma regra antes de comandos. **(b)** As chaves e dois ajustes do limiar foram medidos contra o mesmo sistema sem esses recursos. Os outros componentes vêm a seguir, cada um com sua própria reprodução.

Nos detalhes técnicos, `scripts/memory-eval2` empacota duas versões do código do app, com e sem o componente, e roda ambas na mesma cópia do banco de dados. Para cada mensagem, em ordem cronológica, o script reconstrói a memória como estava logo antes, ajusta o relógio do app para aquele instante e envia a mensagem pelos pontos de entrada do próprio app. As configurações foram escolhidas em 40 sessões de desenvolvimento. Os resultados vêm de outras 40, com 934 mensagens, das quais 537 foram inseridas pelo sistema (respostas de subagentes ou avisos). Cada item entregue por qualquer versão foi avaliado às cegas por modelos de linguagem: 0 para sem relação, 1 para relacionado, mas dispensável, e 2 para claramente útil. Entre os quatro avaliadores, o kappa ponderado ficou entre 0,85 e 0,95. **(a)**, da linha de base para o Hydor:

| Contexto | Itens por mensagem | Itens sem relação por mensagem | Considerados claramente úteis | Itens úteis do conjunto encontrados |
|---|---|---|---|---|
| Primeiras mensagens | 3,10 → 1,77 | 1,55 → 0,70 | 15% → 20% | 95% → 74% |
| Mensagens digitadas depois da primeira | 0,57 → 0,35 | 0,27 → 0,14 | 24% → 32% | 79% → 65% |
| Retomadas de sessão | 1,76 → 0,10 | 1,38 → 0,03 | 8% → 67% | 4 → 2 de 4 |
| Trechos da wiki | 0,29 → 0,16 | 0,13 → 0,05 | 26% → 36% | 87% → 65% |
| Sugestões de habilidades (primeiras mensagens) | 1,95 → 0,28 | 1,52 → 0,15 | 6% → 9% | 5 → 1 de 5 |

No total, em relação à linha de base, o Hydor entrega à sessão cerca de dois quintos a menos de caracteres em notas espontâneas, trechos de wiki e sugestões de habilidades. Os itens sem relação caem mais da metade, e os claramente úteis, cerca de um quinto. A queda nos itens sem relação supera o ruído nas primeiras mensagens (−0,85, intervalo de −1,25 a −0,47), nas mensagens posteriores, nas retomadas, nos trechos da wiki e nas sugestões de habilidades. A queda nos itens úteis encontrados nas primeiras mensagens fica dentro do ruído (−0,21, intervalo de −0,50 a +0,08). Só os trechos de wiki tiveram uma perda superior ao ruído.

**(b) Chaves e os dois ajustes** (suas próprias notas dentro de um projeto e as notas nunca usadas), em comparação com a mesma versão sem esses recursos, nas mesmas 40 sessões de teste. Todo item entregue por qualquer versão foi avaliado às cegas. Os intervalos de 95% vieram de um bootstrap pareado por mensagem, com 10.000 reamostragens. Sem os recursos → com os recursos:

| Contexto | Itens por mensagem | Itens sem relação por mensagem | Considerados claramente úteis | Itens úteis do conjunto encontrados | Caracteres por mensagem |
|---|---|---|---|---|---|
| Mensagens digitadas depois da primeira (329) | 0,35 → 0,46 | 0,14 → 0,17 (+0,03 [−0,00, +0,07]) | 30% → 30% | 70% → 92% (+0,22 [+0,04, +0,39]) | 139 → 172 (+32 [+11, +54]) |
| Primeiras mensagens (40) | 1,77 → 2,23 | 0,75 → 0,97 (+0,22 [+0,00, +0,45]) | 24% → 22% | 74% → 87% (+0,13 [−0,11, +0,41]) | 664 → 814 (+150 [+8, +304]) |

Juntos, esses recursos encontram mais itens úteis, com ganho acima do ruído nas mensagens digitadas depois da primeira, ao custo de alguns itens sem relação e caracteres a mais. Nas retomadas, nas mensagens inseridas pelo sistema, nos trechos de wiki e nas sugestões de habilidades, nenhuma diferença superou o ruído, exceto alguns caracteres a mais nas mensagens inseridas pelo sistema (+17 [+5, +30]). A versão sem esses recursos é a dos valores à direita das setas da primeira tabela, reavaliados nesta rodada. Os mesmos itens receberam pontuações com alguns pontos de diferença entre rodadas (nas primeiras mensagens, 20% ante 24% claramente úteis e 0,70 ante 0,75 sem relação), na ordem do ruído entre avaliadores. No conjunto de desenvolvimento, só as chaves aumentaram o recall nas mensagens digitadas depois da primeira em +0,45 [+0,13, +0,73], com a mesma precisão.

**Regras antes de um comando.** Ao reproduzir todos os comandos das sessões de teste usando os gatilhos que a organização sugeriu em uma cópia, foram entregues 505 notas, cerca de 8 acionamentos e 4.800 caracteres por sessão. Na avaliação, 241 ajudaram naquele momento, 172 tinham relação e 92 chegaram na hora errada. Só 3 das 82 chamadas a `recall` sobre procedimentos vieram depois de um acionamento da mesma nota. Nenhum pedido que a pessoa precisou repetir teria sido evitado por um gatilho. Eram omissões, como fazer commit, publicar ou dizer quanto faltava para terminar, e nenhum comando aciona uma regra para uma omissão. As regras de fim de turno servem para isso.

**Regras no fim de um turno.** A verificação que vem com o app foi reproduzida nos turnos de 114 sessões (as 40 de desenvolvimento, as 40 de teste e mais 34 em que a pessoa precisou repetir um pedido). A reprodução pulou turnos em que a própria sessão ainda trabalhava ou esperava uma resposta. A avaliação foi às cegas.

| Regra | Lembretes | Detectaram algo que de fato ficou pendente | Relacionados | Errados |
|---|---|---|---|---|
| Fazer commit (`end:uncommitted`, sugerido pela organização em uma cópia) | 13 | 4 | 5 | 4 |
| Publicar após um push para a main (`end:after git push * main unless systemctl restart`, com `@project`) | 12 | 3 | 7 | 2 |
| Dar a previsão como tempo restante (a verificação de horários) | 4 | 2 | 2 | 0 |
| Segunda verificação de previsão, para uma resposta que diz que o trabalho continua sem dizer quanto falta | 30 | 0 | 23 | 7 |

As regras de publicação e previsão de prazo são as duas que a pessoa guarda no perfil e que foram escritas como notas para a reprodução. Os 4 lembretes errados de commit vieram da estimativa da reprodução sobre o que tinha sido incluído em commits. Uma reprodução não vê o estado do Git em um turno passado, enquanto o app consulta o estado real. A segunda verificação de previsão não detectou nenhuma das vezes em que a pessoa precisou perguntar quanto faltava. Por isso, está desativada. Pular turnos em que a própria sessão ainda trabalhava eliminou cerca de dois quintos dos lembretes. Apenas um dos eliminados era necessário.

**Suas palavras.** Os agentes salvaram uma nota como se tivesse sido declarada pela pessoa 128 vezes. Em uma amostra de 60 notas avaliada às cegas, 36 tinham sido declaradas, 14 estavam implícitas e 10 não tinham sido declaradas. Com a melhor citação que o agente conseguiu encontrar, a verificação aceitou 30 das 36 declaradas, 7 das 14 implícitas e 6 das 10 não declaradas. Ela impede que textos externos passem por suas palavras, mas tem pouco efeito quando o próprio agente interpreta demais o que você disse. Em três quartos dos salvamentos (632 de 823), havia dados externos no contexto. Contar a resposta de um subagente só nos casos em que ele mesmo tivesse lido dados externos tiraria a marca de 8 dos 55 casos expostos apenas por subagentes. Por isso, a regra continua em vigor.

**Notas substituídas.** Em uma cópia da memória (604 notas), quatro rodadas de organização consultaram 160 pares: 132 distintos, 18 condicionais, 7 casos de substituição e 3 duplicados. Os avaliadores consideraram corretas ou defensáveis 79 das 80 classificações da amostra (a única errada foi uma duplicata). Das 9 reescritas aplicadas, nenhuma perdeu algo importante, e 1 perdeu um detalhe. Das 3 barradas pela verificação de preservação, 1 tinha perdido algo importante. A reescrita de uma nota para incorporar a condição da outra está desativada. O ganho em relação a manter ambas nunca foi medido.

**O que foi testado e descartado.**

- **Um `recall` mais curto.** Mostrar por inteiro só as notas que se destacam, e as demais só pelo título, reduziu a resposta de 11.314 para 2.868 caracteres por chamada. Mas os agentes citaram notas de todas as posições entre as 25, então o formato reduzido teria mostrado por inteiro 24% das notas usadas depois, ante 93%. Por isso, o recurso mostra 25.
- **Incorporar notas de incidentes a guias operacionais:** 1 grupo de 33 foi aceito em uma cópia da memória real. **Uma correção de hubness** (no estilo CSLS) não trouxe ganho no conjunto de desenvolvimento.
- **Bloquear novas notas parecidas com outras.** Com limiar de 0,80, isso teria barrado 33% das novas notas. Entre 60 salvamentos desse tipo avaliados, só 11 eram duplicatas ou atualizações de fato. Por isso, o app salva a nota e lista as parecidas.
- **Buscar no fim de uma tarefa.** Quando um programa avisava que uma tarefa em segundo plano tinha terminado, uma busca encontrava a mesma quantidade de notas úteis da linha de base, mas trazia cerca de três itens sem relação para cada item útil. As etapas seguintes recebem as notas junto com os comandos, por meio dos gatilhos.
- **Referências.** Linhas no formato `#id · title` apontavam para notas logo abaixo do limiar. No conjunto de desenvolvimento, 5% apontaram para notas claramente úteis e cerca de 67%, para notas sem relação.
- **Um filtro de Benjamini–Hochberg** no lugar do limiar deixou de fora notas claramente úteis nas mensagens posteriores do conjunto de desenvolvimento e reteve notas com muito mais frequência nas primeiras mensagens, sem ganho de precisão.
- **Um prior do ACT-R** (d = 0,5) no lugar do reforço: em 291 inícios de sessão, não previu melhor quais notas seriam usadas em até 14 dias. A AUC foi 0,528 [0,518, 0,539], ante 0,526 [0,514, 0,539], ambas perto do acaso.
- **Buscar por partes da instrução inicial de um subagente** encontrou 7 de 7 notas claramente úteis em vez de 3 de 7, mas trouxe 2,40 notas sem relação por instrução em vez de 0,88, com precisão de 0,04.
- **Sugerir regras a partir do que você digita**, em uma reprodução de um mês de mensagens digitadas, antecipou 2 dos 35 pedidos que a pessoa precisou repetir. O recurso ficou de fora.

A classificação dos tipos feita pelo auxiliar concorda com a de um avaliador com kappa de 0,64. Nenhuma regra, armadilha ou preferência foi classificada como evento. Os limites da avaliação são uma única instalação e uma única pessoa. Além disso, a reprodução usa a memória, a wiki e as habilidades atuais, sem reconstruí-las para cada mensagem, e um item sem avaliação nunca conta como útil.

## O que você vê e o que fica no seu computador

**Configurações → Recursos → Memória** mostra seu perfil, cada nota com seu histórico, o que mudou na última organização e os controles. A janela da nota mostra quem a escreveu, como a informação foi obtida, quando se aplica e quantas vezes agentes a receberam e usaram. A aba **Memória** do projeto reúne notas, artigos da wiki e documentos em uma lista. Uma nota que contesta outra aparece logo depois dela, como “Contesta a nota nº 12: …”.

- **Desfazer.** Depois de uma resposta, o indicador **Memória · 1 adicionada** abre o que o agente salvou, com a opção **Desfazer esta alteração**. **O que mudou** faz o mesmo para a organização automática. Notas excluídas ficam guardadas por 30 dias. As arquivadas ficam por tempo indeterminado.
- **Controles para desativar.** O controle **Memória** desativa o recurso em todas as sessões. No menu da sessão, você pode desativá-lo apenas para aquela sessão. **Aprender com as conversas**, **Organizar automaticamente** e **Busca por significado** têm controles próprios. A memória wiki pode ser ativada ou desativada por projeto.
- **Aprendizado.** Uma linha em **Aprendizado** mostra a proporção de notas entregues sem pedido que o auxiliar considerou claramente úteis nos últimos 30 dias.
- **Antes de terminar.** Em uma conversa com Codex ou ACP, uma regra que volta no fim do turno aparece em uma linha discreta, **Memória · Antes de terminar**. Basta clicar para ler o texto.
- **Sessões confidenciais** não salvam nada, ficam de fora do aprendizado e não usam a memória wiki.

As notas ficam no banco de dados do app e as wikis, em arquivos comuns, tudo no seu computador. A busca por significado roda na sua CPU, sem enviar notas para nenhum serviço. Só o modelo auxiliar que você escolher lê o restante: as notas, o que você escreveu e as últimas respostas dos agentes, além de documentos e mensagens de commit. Os segredos são removidos antes da leitura. Escolha um modelo no seu computador em **Configurações → Agentes → Modelos → Modelo auxiliar**, e nada sai da máquina. [O que sai do seu computador](/docs/privacy) lista todas as conexões.

A documentação vai mais longe em [Como funciona a memória](/docs/how-memory-works), [Detalhes internos da memória](/docs/memory-internals) e nas páginas do guia sobre [Memória](/docs/memory) e [Memória wiki](/docs/wiki-memory). Você também pode perguntar a um agente o que ele lembra de um projeto.
