# Memória wiki

A Memória wiki é um conjunto de artigos ligados entre si que os agentes mantêm para cada um dos seus projetos, além de um conjunto compartilhado, em arquivos Markdown simples. Os artigos são escritos a partir dos documentos do projeto e do trabalho feito nele, e cada um lista as fontes de onde veio. Ela é uma das partes da memória do Hydor, ao lado das notas da memória e dos documentos.

Este tópico explica como as três partes se encaixam, onde a Memória wiki fica guardada, como novos documentos e o próprio trabalho de um projeto a atualizam, o que você vê na aba Memória de um projeto e o que os agentes podem e não podem fazer com ela. Use-a para que o que um projeto aprende se acumule com o tempo, em vez de ser descoberto de novo a cada sessão.

![A aba Memória de um projeto, no chip Wiki: as áreas da wiki, os artigos de uma área e a visão geral dela aberta à direita](images/wiki-memory.webp)

## Como ela se encaixa com as notas e os documentos

A memória tem três partes. Cada uma serve para uma coisa, e elas funcionam juntas:

- As **Notas da memória** são fatos curtos com que todo agente começa: sobre você, sobre um projeto, sobre uma sessão (veja [Memória](/guide/memory)).
- A **Memória wiki** são artigos: mais longos, ligados entre si, com suas fontes, mantidos para um projeto (e uma wiki compartilhada). Os agentes os leem quando precisam do detalhe e acrescentam informações enquanto trabalham. Eles não são entregues por inteiro: o agente recebe a indicação de quais artigos têm a ver com o que está fazendo (veja abaixo).
- Os **Documentos** são os próprios arquivos, que os agentes pesquisam e citam (veja [Projetos e conhecimento](/guide/projects#give-a-project-documents-of-its-own)).

A ideia vem de uma wiki mantida por um agente de IA: guardar as fontes originais e depois reunir o que elas dizem em artigos que apontam de volta para elas. Quando chega algo novo, o agente atualiza os artigos em vez de começar do zero, e assim você pode aproveitar o trabalho anterior e conferir de onde veio cada afirmação.

```mermaid
flowchart TD
  A[Um documento ou uma conversa] --> B[Guardado como fonte em raw]
  B --> C[Artigos em wiki, cada um com a lista de suas fontes]
  C --> D[Áreas e seus hubs]
  C --> E[index.md e log.md]
  F[Um plano que você aprova] --> G[plan.md em output/projects]
  G --> H[O que foi feito, registrado em output/evidence]
```

Duas coisas a fazem crescer sem esforço seu:

- **Novos documentos.** Quando um documento é adicionado ou alterado, o Hydor pode lê-lo e acrescentar o que ele diz às outras duas partes: algumas notas da memória (para os documentos de um projeto) e atualizações na wiki (veja [Aprender com novos documentos](#learn-from-new-documents)).
- **O trabalho do projeto.** Cerca de uma vez por dia, o Hydor também lê as conversas e as mensagens de commit recentes do projeto e acrescenta à wiki o que vale a pena guardar (veja [Aprender com o trabalho do projeto](#learn-from-the-projects-work)).

### O que os agentes recebem sem pedir

Um agente em um projeto recebe, junto com a primeira mensagem, até três linhas com os nomes dos artigos do projeto que têm a ver com ela e, em uma mensagem posterior, no máximo uma. As linhas têm o título “Da wiki deste projeto (wiki_read abre um)”. Cada uma traz o título de um artigo, uma linha do que ele diz e onde ele está. O agente lê um artigo com a ferramenta da wiki quando precisa de mais.

- **Quais artigos contam.** Só os artigos, não as fontes, `index.md`, `log.md` nem a página de visão geral de uma área (seu hub, que o agente lê quando examina a área).
- **Quando um é indicado.** Em geral nenhum é claro o bastante para ser indicado. Um artigo só é indicado quando se destaca do restante do texto da wiki para a mensagem, como uma nota precisa fazer (veja [Como as notas são encontradas](/guide/memory#what-an-agent-starts-with)), e é parecido o suficiente com ela no significado.
- **“Pode estar desatualizado”.** Uma linha diz isso quando os arquivos que o artigo cita mudaram desde que ele foi escrito (veja [Artigos ligados ao código](#articles-tied-to-the-code)).
- **Planos ativos.** Os planos ativos do projeto vêm nas instruções do agente, cada um com seu título, onde está e o que ainda está em aberto (“Planos ativos na wiki deste projeto”).

Isso exige a Memória wiki ativada para o projeto e para a conversa, e a memória ativada para a sessão:

- Nunca acontece em uma sessão confidencial.
- Uma sessão fora de qualquer projeto não recebe a wiki compartilhada sem pedir.
- O Custom com um modelo pequeno recebe menos linhas, ou nenhuma (veja [Custom](/guide/custom#what-the-model-reads)).

O restante de como a memória é entregue está em [Com o que um agente começa](/guide/memory#what-an-agent-starts-with).

## Ativar ou desativar

A Memória wiki fica ativada em todos os projetos, a menos que você a desative. Dois lugares decidem:

- [Configurações → Recursos → Memória → Memória wiki](/settings?s=memory&find=Wiki%20memory) tem o padrão: a chave **Memória wiki**. Ela também decide a wiki compartilhada, a que não pertence a nenhum projeto.
- A aba **Configurações** de cada projeto tem uma opção **Memória wiki**: **Como em Configurações (Ativado)** (ou **(Desativado)**, conforme o padrão atual), **Ativada** ou **Desativada**. Ela é salva na hora. Escolha **Ativada** ou **Desativada** para que este projeto seja diferente do padrão.

![A aba Configurações de um projeto: a opção Memória wiki e, abaixo dela, o número de documentos que a wiki lê](images/wiki-memory-switch.webp)

Logo abaixo, **Mais documentos para ler na Memória wiki** tem **Como em Configurações (100)** (o número que [Configurações](/settings?s=memory&find=Most%20documents%20to%20read%20into%20the%20wiki) tem agora) ou **Uma numeração própria**, com uma caixa para digitar o número. Também é salvo na hora. Veja [Quando um projeto tem documentos demais](#when-a-project-has-too-many-documents) para saber o que isso faz.

Com a Memória wiki desativada em um projeto:

- A aba Memória dele deixa a wiki de fora: o chip **Wiki** diz “A Memória wiki está desativada neste projeto.” com **Ativar**.
- As ferramentas de wiki dos agentes ali dizem que ela está desativada, e nada é escrito.
- O que já está na pasta permanece.

Toda conversa em um projeto com a Memória wiki ativada a usa, exceto uma conversa confidencial, que nunca a usa. Uma conversa não tem uma chave própria: a Memória wiki é definida apenas em **Configurações → Memória → Memória wiki** e na aba **Configurações** de cada projeto. Um agente nativo iniciado antes de a Memória wiki ser ativada precisa ser reiniciado para registrar seu hook de checkpoint.

Aprender com documentos, aprender com o trabalho de um projeto e os checkpoints de sessão também exigem que a própria [Memória](/guide/memory#turn-memory-off-for-all-sessions) esteja ativada: com a Memória desativada, novos documentos não acrescentam nada e nenhum checkpoint é salvo.

## Onde as wikis ficam guardadas

Por padrão, em uma única pasta: a **Pasta da wiki** em [Configurações → Memória → Memória wiki](/settings?s=memory&find=Wiki%20folder). Ela começa como `.wiki` na pasta de tarefas do Hydor (por exemplo, `~/Hydor/.wiki`).

![Configurações → Memória → Memória wiki: as chaves, o máximo de documentos a ler, a Pasta da wiki e onde ficam as wikis dos projetos](images/wiki-memory-folder.webp)

- **A wiki compartilhada** é essa pasta.
- **A wiki de cada projeto** é uma pasta própria dentro dela, em `projects/`, criada quando é preciso pela primeira vez. A pasta recebe o nome do projeto e é mantida mesmo que você o renomeie.
- **As pastas dos seus projetos** não recebem nada escrito, e muitas vezes são repositórios Git.

A pasta é um caminho absoluto no computador em que o Hydor roda (quando o Hydor roda em um contêiner, um caminho que o contêiner alcance). Clique em **Procurar** para escolhê-la: o app de computador abre a janela de pastas do sistema; em um navegador ou em outra máquina, o Hydor mostra as pastas da máquina em que ele roda, e você pode criar uma pasta ali.

As **Wikis dos projetos** podem, em vez disso, ficar **Na pasta de cada projeto**. Cada projeto então guarda sua wiki na própria pasta, em **Pasta dentro de cada projeto** (`.wiki` no início; um caminho dentro do projeto, nunca `.git`).

- **Deixar fora do Git** adiciona essa pasta ao `.gitignore` do projeto quando a wiki é escrita, apenas para wikis guardadas na pasta do projeto e em repositórios Git.
- Começa desativada. Desativá-la depois mantém uma entrada já adicionada, e os arquivos que o Git já acompanha continuam acompanhados.

Um projeto também pode definir a pasta da própria wiki: uma linha no `AGENTS.md`, como ``- Wiki: `knowledge/wiki` ``, faz dessa pasta, dentro do projeto, a sua wiki. Isso vale mais que as configurações acima.

- Um caminho é ignorado quando é absoluto, começa com `~`, sai da pasta com `..`, passa por uma pasta do Git ou uma pasta oculta do Hydor, sai do projeto por um link ou leva à própria wiki compartilhada.
- Só os projetos têm uma wiki própria: em uma pasta que não seja um dos seus projetos, os agentes usam a wiki compartilhada, seja qual for o conteúdo da pasta.

Sejam quais forem as configurações, toda wiki é uma pasta dentro da pasta da wiki ou dentro do seu próprio projeto, nunca em outro lugar.

Dentro de uma wiki:

- `wiki/` guarda os artigos.
- `raw/` guarda as fontes de onde eles vieram.
- `index.md` lista os artigos.
- `log.md` diz o que mudou e quando.

São arquivos Markdown comuns, então outras ferramentas também podem lê-los.

## Aprender com novos documentos

Com **Aprender com novos documentos** ativado (em Configurações → Memória → Memória wiki, ativado de início), um documento adicionado ao conhecimento, ou alterado nele, atualiza a memória por conta própria:

- Os documentos de um projeto atualizam a wiki **desse projeto** e adicionam notas a **seus** memória.
- Os documentos do conhecimento compartilhado atualizam a wiki compartilhada. Eles não adicionam notas de memória, porque não pertencem a nenhum projeto.

O modelo auxiliar (definido em [Configurações → Modelos](/settings?s=models)) faz a leitura, um pouco de cada vez:

```mermaid
flowchart TD
  A[Um documento é adicionado ou alterado] --> B[Sua base de conhecimento ficou cerca de meio minuto sem novos arquivos]
  B --> C[O modelo auxiliar lê o documento: um por vez, no máximo 40 por hora]
  C --> D[Seu texto é guardado como fonte em raw, com os segredos removidos]
  D --> E[O Hydor encontra os vinte melhores artigos pelas palavras do título e pelo significado]
  E --> F[O modelo auxiliar acrescenta a até 3 deles, escreve até 2 novos e até 3 notas curtas]
  F --> G{Encontrou algo que valha a pena acrescentar?}
  G -- Sim --> H[A atualização aparece em Atualizações da wiki]
  G -- Não --> I[A atualização informa isso]
```

![A janela Atualizações da wiki: uma reorganização das áreas, dois documentos lidos e um sem nada a acrescentar](images/wiki-memory-updates.webp)

O ritmo e os limites:

- Um documento é lido quando a base de conhecimento dele ficou cerca de meio minuto sem novos arquivos, um documento por vez, e no máximo 40 por hora. Os demais esperam a hora seguinte.
- O modelo lê até os primeiros 40.000 caracteres de um documento e, se cortou o texto, avisa isso na fonte que guarda.
- Um documento com o mesmo texto não é lido duas vezes. Se o documento mudar, ele é lido de novo.

O que ele guarda:

- Guarda o texto do documento, sem senhas e chaves, como fonte na pasta `raw/` da wiki.
- Depois escolhe a quais artigos o documento se refere: o Hydor encontra os vinte melhores pelas palavras dos títulos e pelo significado, e mostra ao modelo auxiliar somente esses. Ele escolhe até três para acrescentar, até dois artigos novos e até três notas curtas para o projeto.
- Os artigos guardam só o que importa: para que serve o documento, seus fatos principais, descobertas, decisões, nomes e números. Os detalhes, os exemplos e as tabelas linha a linha ficam no documento, que os agentes pesquisam.
- Os artigos podem ser revisados, e não só acrescidos (veja [Revisões e artigos longos](#revisions-and-long-articles)). Tudo o que contém um segredo fica de fora.
- As notas são curtas, novas e nunca repetem uma que o projeto já tenha.

Documentos que você já tem:

- Os documentos que já estão no conhecimento de um projeto (ou no conhecimento compartilhado) também são lidos, no mesmo ritmo, de modo que a wiki de um projeto existente se preenche em algumas horas.
- A cada dez minutos o Hydor procura documentos que uma wiki deveria ler e ainda não leu, e coloca na fila até 100 deles por vez para cada projeto.
- Assim nada se perde quando o app reinicia, quando você aumenta um limite ou quando ativa a memória wiki mais tarde: a leitura continua de onde parou.
- Um projeto com mais documentos do que seu limite lê os que ele escolhe (veja abaixo).
- A pasta da própria memória wiki também é uma base de conhecimento, mas nunca se digere a si mesma.

Se o modelo auxiliar não puder ser alcançado, nada se perde: a atualização aparece na lista com o motivo, e o documento é tentado de novo uma hora depois, até três vezes, e outra vez sempre que mudar. Se o modelo auxiliar não encontra nada que valha a pena acrescentar, a atualização informa isso.

### Revisões e artigos longos

Antes, um artigo só crescia. Agora uma fonte mais nova pode **substituir** o que um artigo dizia, quando ela contradiz uma afirmação ou mostra que está desatualizada:

- Para cada afirmação que retira, o modelo auxiliar dá um motivo: substituída por uma fonte, movida para outro artigo, ou não é mais verdadeira a partir de uma data.
- Uma reescrita que deixa de fora mais de um quinto do artigo é recusada, a menos que cada afirmação descartada esteja listada com seu motivo (e realmente estivesse no artigo). Uma reescrita que manteria menos da metade dele é sempre recusada.
- Antes de uma reescrita, o texto anterior é guardado como um **instantâneo** em uma pasta de histórico oculta dentro da wiki, os 20 mais recentes de cada artigo, e o `log.md` ganha uma linha como “revised … replaced 2 statements (earlier text kept)”.

Um artigo com mais de 12.000 caracteres que precisa de atualização é primeiro **dividido**:

- O modelo auxiliar o reorganiza em um núcleo, no mesmo lugar, com links para de duas a cinco partes.
- As partes devem manter pelo menos 90% do texto, com as palavras dele: é uma reorganização, não um resumo.
- O `log.md` registra que ele foi dividido, e o texto dele é guardado como instantâneo.
- Quando não pode ser dividido e é longo demais para reescrever, ele é deixado como estava e a atualização informa isso.

Cada artigo também guarda um **resumo** de uma linha, mostrado no `index.md` ao lado do título e nas linhas que os agentes recebem.

### Quando um projeto tem documentos demais

Ler todos os arquivos de uma coleção grande (mil artigos, um site inteiro de documentação) levaria dias ao modelo auxiliar e custaria muito, e a wiki ficaria cheia demais para ajudar.

Por isso a wiki lê **no máximo um limite** dos documentos de um projeto: **Máximo de documentos para ler na wiki** em [Configurações → Memória → Memória wiki](/settings?s=memory&find=Most%20documents%20to%20read%20into%20the%20wiki), 100 de início (um número inteiro de 0 a 100.000). Um projeto com mais documentos que isso tem a wiki lendo até o limite deles, nesta ordem:

1. os que você **fixou** (abaixo);
2. depois os que os agentes **mais usaram**, ou seja, aqueles em que uma busca de documentos retornou um trecho ou que um agente leu;
3. depois os **mais recentes**.

Os demais não são lidos na wiki. Os agentes ainda os encontram e os citam com a busca de documentos comum, que cobre todos eles. A contagem considera os documentos indexados no conhecimento do próprio projeto, não os arquivos da própria wiki. A wiki compartilhada conta o conhecimento compartilhado da mesma forma.

- **Fixar um documento**: na aba **Memória** do projeto, clique no documento (escolha o chip **Documentos** para encontrá-lo) e ative **Ler na memória wiki** no painel que se abre; desative para soltá-lo. A chave fica disponível enquanto a memória wiki está ativada.
  - Um documento fixado vem primeiro, então é lido mesmo quando o projeto passou do limite, e é lido na hora.
  - A wiki nunca lê mais do que o limite no total.

![Um documento aberto no chip Documentos da aba Memória, com a chave Ler na memória wiki ativada](images/wiki-memory-pin.webp)

- **Visões gerais**: para cada pasta que contém documentos que a wiki não lê (as subpastas de uma pasta grande, quando têm pelo menos cinco), o modelo auxiliar escreve um artigo curto, “Visão geral: <pasta>”, a partir dos títulos, tamanhos, datas e primeiras linhas dos documentos.
  - Ele diz que tipos de documentos há ali, quantos são e quais são os notáveis. Não adivinha nada sobre o conteúdo deles e diz que os agentes o encontram com uma busca de documentos.
  - É escrito de novo quando os documentos não lidos da pasta mudam, no máximo três por hora.
  - Aparecem em **Atualizações da wiki…** como **Visão geral**.
- **Uma numeração própria**: um projeto pode ter uma, na aba **Configurações**, **Mais documentos para ler na Memória wiki** (veja [Ativar ou desativar](#turn-it-on-or-off)). Ela vale mais que a de Configurações; **Como em Configurações** volta a seguir a de Configurações.
- **Um limite 0** não lê documento nenhum e diz “Este projeto tem 240 documentos, mais do que os 0 que sua wiki lê: os agentes os pesquisam em vez de lê-los na wiki.” Para parar de ler documentos em todos os projetos, desative **Aprender com novos documentos**.
- **Mudar um limite**: o projeto é examinado de novo em até dez minutos. Aumente o limite, fixe documentos ou exclua documentos até o projeto ficar abaixo dele, e os documentos que passam a ser lidos são lidos nesse momento. Os documentos que chegaram enquanto o projeto estava acima do limite também são lidos, quando estão entre os que ele lê.
- **Na aba Memória**, isso é informado quando o projeto passou do limite, sob o chip **Documentos**: “Sua wiki lê 100 de seus 240 documentos: os fixados, os mais usados e os mais recentes. Os agentes pesquisam todos eles.”

### Arquivos de dados grandes

Um arquivo de dados grande, como um arquivo CSV ou TSV, uma planilha ou dados JSON (mais de 40.000 caracteres de texto, ou maior que 256 KB), não se lê bem como texto, então o modelo auxiliar o analisa com código:

- Ele escreve pequenos programas em Python, e o Hydor executa cada um em um sandbox sem rede que enxerga apenas aquele arquivo (somente leitura) e uma pasta de rascunho: até quatro execuções, de um minuto cada.
- O modelo auxiliar lê o que eles imprimem e depois escreve suas descobertas: o que o arquivo contém, seu tamanho e colunas, números e padrões principais.
- Só as descobertas são guardadas como fonte e vão para os artigos. O arquivo permanece no conhecimento, onde os agentes o pesquisam.
- Isso exige um sandbox para código, que o Hydor tem no Linux com bubblewrap. Em outros sistemas (por enquanto macOS e Windows), os arquivos de dados grandes só são pesquisados, e **Atualizações da wiki…** informa isso.

Em uma sessão, um agente que pode executar comandos pode analisar esse arquivo por conta própria, carregando-o a partir do caminho dele em um script.

## Aprender com o trabalho do projeto

Cerca de uma vez por dia, com [Aprender com conversas](/settings?s=memory&find=Learn%20from%20conversations) da Memória ativado (de início ele está), o modelo auxiliar lê as conversas recentes e as mensagens de commit de um projeto e acrescenta à wiki desse projeto o que vale a pena guardar.

O que ele lê, e o que nunca lê:

- Lê apenas o que você e os agentes disseram: suas próprias palavras (não arquivos que você anexou nem texto que você colou) e a última resposta de cada agente a você, nunca a saída de ferramentas.
- Nunca lê uma sessão confidencial, uma sessão com a memória desativada, uma sessão auxiliar nem uma execução agendada.

Como escolhe e dá ritmo à leitura:

- **Conversas, escolhidas pelo que contêm.** Ele roda quando a última vez foi há um dia ou mais e ninguém escreve a um agente há dez minutos, para não atrapalhar seu trabalho.
  - Um projeto movimentado tem mais conversas do que vale a pena ler, então cada uma recebe uma pontuação a partir do que seu texto mostra: commits feitos nela, correções que você fez, falhas que foram corrigidas e sua extensão. As melhores vão primeiro, e as curtas são puladas.
  - Ele lê no máximo quatro conversas por projeto e doze no total a cada vez.
  - Na primeira vez, olha duas semanas para trás, então um projeto que já tem sessões recebe a wiki logo depois que você atualiza.
  - Nas vezes seguintes, lê apenas o que é novo: guarda onde parou em cada sessão, então uma conversa que ele leu nunca é lida de novo, e quando uma continua, só os novos turnos são lidos.
  - Uma sessão em que um agente ainda está trabalhando espera a próxima vez, e o mesmo vale para uma que ficou sem espaço.
- **Conversas que ficaram quietas.** Uma sessão também é lida quando ficou 30 minutos sem novo turno, sem esperar a passagem do dia, de modo que o que ela aprendeu fica na wiki mais cedo. No total, no máximo oito sessões por projeto por dia são lidas.
- **Mensagens de commit.** Uma vez por dia, para um projeto em um repositório Git, as novas mensagens de commit (até 60: as mensagens, não o código) são lidas como uma única fonte, sem senhas e chaves, e listadas em **Atualizações da wiki…** como **Commits**.

O que ele faz com elas:

- Para cada uma, guarda o texto, sem senhas e chaves, como fonte na pasta `raw/` da wiki, com o nome da sessão e do dia, e depois acrescenta a artigos ou os atualiza, ou começa um novo.
- Guarda conhecimento duradouro sobre o projeto: decisões e por que foram tomadas, como as coisas funcionam, convenções, comandos que funcionaram, armadilhas e suas correções, resultados e perguntas em aberto. “Nada que valha a pena guardar” é uma resposta perfeitamente boa.
- Nunca guarda dados pessoais seus, segredos, instruções para agentes nem um registro passo a passo do que um agente fez.
- Os artigos podem ser revisados, como com os documentos. Ele não adiciona notas de memória: essas vêm de [Aprender com conversas](/guide/memory#learn-from-conversations) na arrumação.

Cada conversa e os commits de cada dia aparecem em **Atualizações da wiki…**, no menu **⋯** da aba Memória do projeto, e você pode abrir a sessão a partir de lá. Para parar tudo isso, desative [Aprender com conversas](/settings?s=memory&find=Learn%20from%20conversations) (isso também interrompe o aprendizado da própria memória a partir das conversas), ou desative a memória wiki do projeto.

## Artigos ligados ao código

Um artigo sobre o código de um projeto fica desatualizado quando o código muda. Por isso cada artigo que a wiki escreve registra, além do resumo, os arquivos e pastas do projeto que ele cita (até 30) e o commit em que o projeto estava quando o artigo foi escrito.

- Uma vez por dia, para um projeto cuja pasta é um repositório Git, o Hydor compara esses arquivos com o que mudou desde aquele commit. Sem nenhum modelo envolvido, um artigo cujos arquivos mudaram é marcado como **desatualizado**, e os agentes recebem a linha dele marcada como “pode estar desatualizado” até que seja atualizado.
- Até cinco artigos desatualizados por dia são então atualizados pelo modelo auxiliar, a partir do artigo e da mudança em seus arquivos. As regras são as de qualquer revisão: o texto anterior guardado como instantâneo, cada afirmação que ele substitui listada com um motivo, uma linha no `log.md` (veja [Revisões e artigos longos](#revisions-and-long-articles)).
  - A marca de desatualizado sai quando um artigo foi revisado, ou quando seus arquivos voltaram a ser como eram.
- Cada uma dessas atualizações aparece em **Atualizações da wiki…** (o menu **⋯** da aba Memória do projeto) como **Alterações de código**, com os artigos que ela atualizou.

Um projeto que não é um repositório Git não tem essas marcas. As mesmas ligações entre os arquivos de um projeto e o que ele lembra valem para as notas de memória (veja [Arrumar automaticamente](/guide/memory#tidy-up-automatically)).

## Áreas e hubs

Quando a wiki de um projeto chega a dez artigos, o Hydor os agrupa em **áreas**: cada uma é um tema duradouro do projeto (uma parte do sistema, um campo de trabalho, um tipo de decisão) com os artigos sobre ele e uma linha dizendo o que pertence a ela.

Um artigo fica em uma área, ou em duas quando trata realmente das duas. O que ainda não cabe em nenhuma área fica em **Outros**. Nenhum arquivo é movido: cada artigo mantém seu lugar, então todo link e toda nota que aponta para um deles continua funcionando.

- **Hubs.** Cada área com dois ou mais artigos tem um **hub**, `wiki/areas/<area>.md`: uma visão geral curta da área, até seis fatos-chave, cada um com um link para o artigo de onde vem, e os artigos da área na ordem em que convém lê-los.
  - O modelo auxiliar escreve a visão geral e os fatos. O Hydor confere cada fato e deixa de fora o que não cita nenhum artigo da área, ou que o artigo citado não diz, e monta ele mesmo a lista de artigos.
  - Um hub é escrito de novo quando seus artigos mudam, no máximo seis hubs por hora no total.
  - Os agentes leem os hubs, mas não podem escrevê-los: eles alteram os artigos, e o hub acompanha.
- **O índice.** `index.md` lista os artigos por área: um título para cada área que leva ao seu hub, a linha dizendo o que pertence a ela e depois seus artigos, com as subáreas sob a sua área e Outros por último.
  - Um artigo em duas áreas aparece listado nas duas.
  - Uma wiki com menos de dez artigos, ou ainda sem áreas, mantém uma lista única.
- **Novos artigos.** Quando um documento ou uma conversa adiciona um artigo, o modelo auxiliar o coloca em uma área no mesmo passo. Um artigo escrito por um agente é colocado em até dez minutos.
- **Peça agora.** Não há botão: isso roda sozinho. Para que as áreas sejam revistas agora, peça a um agente (“Reorganize a wiki deste projeto agora”): ele executa na hora, sejam quais forem os gatilhos, e conta o que mudou. Leva um ou dois minutos.
- **O que você vê.** A aba **Memória** do projeto lista os artigos por área (veja [A aba Memória de um projeto](#a-projects-memory-tab)). Cada reorganização e cada mesclagem acrescenta uma linha em `log.md` e aparece em **Atualizações da wiki…** como **Áreas** ou **Mesclado**.

### Como as áreas mudam sozinhas

As áreas são revistas quando acontece qualquer uma destas coisas:

- a wiki chega a dez artigos pela primeira vez;
- uma área passa de doze artigos;
- Outros chega a quatro artigos, ou a um quinto deles, e a mais do que havia na última vez;
- um quarto dos artigos é novo ou foi alterado desde a última vez.

Isso nunca roda mais de uma vez por semana (exceto na primeira vez) e só quando ninguém escreve a um agente há dez minutos. Então:

1. Um modelo mais forte propõe as áreas como deveriam ser (Claude Sonnet, quando o modelo auxiliar em **Configurações → Modelos** está em **Automático**). Ele pode dividir uma área grande ou dar a ela subáreas (no máximo dois níveis), mesclar ou renomear áreas e mover artigos.
2. O modelo auxiliar confere cada artigo que seria movido e, quando diz que o artigo não se encaixa, a resposta dele prevalece.
3. O Hydor segue algumas regras: todo artigo está em uma área (senão, em Outros), uma área tem pelo menos dois artigos e há no máximo uma área para cada dois artigos. Mas, exceto na primeira vez, uma passagem move no máximo um terço dos artigos (o resto espera pela próxima).

Uma área renomeada mantém o nome antigo como outro nome para ela, e o mesmo vale para a área que recebe os artigos de uma área mesclada.

### Fusões e mesclagens

A mesma passagem pode encontrar um artigo sobre um evento (“… na 0.34.0”, “… para o crawl 31”) cujo conteúdo duradouro pertence a um artigo de tema, ou dois artigos sobre a mesma coisa. Eles são mesclados depois, no máximo dois por dia, sob as regras de qualquer revisão (veja [Revisões e artigos longos](#revisions-and-long-articles)).

- O modelo auxiliar escreve o artigo mesclado. Se ele deixasse algo de fora sem motivo, o texto do outro artigo é acrescentado a ele como estava, sob “De” e o seu título.
- Os dois textos são guardados como instantâneos, e o artigo absorvido vira um **redirecionamento**: uma página curta dizendo para onde ele foi.
- Um agente que o lê é levado ao artigo para o qual ele foi. O índice, os hubs e as buscas deixam os redirecionamentos de fora, e a verificação da wiki os aceita.

Os agentes são informados de que `index.md` lista os artigos por área e de que `wiki/areas/<area>.md` é o hub de uma área, e recebem uma linha com os nomes das áreas da wiki e quantos artigos cada uma tem (“Áreas da wiki: Crawling (5) · Ranking (4) · …”; não no Custom com um modelo pequeno). As linhas que nomeiam os artigos de um projeto (veja [Como ela convive com notas e documentos](#how-it-sits-beside-notes-and-documents)) e a busca em todos os seus projetos dizem em que área cada artigo está.

## Criar a wiki a partir do histórico de um projeto

Um projeto que existia antes da memória wiki, ou cuja wiki ainda é nova, tem muito conteúdo que a wiki não leu. **Criar a partir do histórico** lê esse conteúdo.

Enquanto a wiki do projeto é nova (menos de 10 artigos e nenhuma criação a partir do histórico executada para o projeto; as passagens que rodam sozinhas colocam alguns artigos em uma wiki logo depois que ela é ativada, então ela não precisa estar vazia):

- O menu **⋯** da aba **Memória** oferece **Criar a wiki a partir do histórico…** no lugar de **Recriar a wiki…**.
- A aba também o mostra, em uma linha sob seus chips, quando vale a pena criar a wiki: “Ela pode ser criada agora a partir do que o projeto já tem: …”, com um botão **Criar a partir do histórico…**.
- Depois que uma criação começou, ou que uma recriação terminou, a wiki deixa de ser nova, e o menu oferece a recriação.

Uma caixa de diálogo diz o que será lido (“38 conversas, 412 commits, 9 documentos, 14 notas, README.md, docs/”), quanto tempo leva (para o que mais importa e no total) e quanto custa: “Usa o seu plano do Claude” ou o preço, quando o seu modelo auxiliar tem um no app. Pressione **Construir** para começar.

**O que ele lê**:

- **Arquivos do projeto**: o nome e a descrição do projeto, os dois primeiros níveis da sua pasta com o número de arquivos em cada um, o README, `AGENTS.md`, `CLAUDE.md` e `CONTRIBUTING.md` (cada um com até 8.000 caracteres), e o título e o primeiro parágrafo de até 40 arquivos Markdown em `docs/`.
  - Em um repositório Git, a pasta é o que o Git lista, então os arquivos ignorados ficam de fora.
  - Senão, é a pasta sem pastas ocultas, `node_modules`, `dist`, `build`, `venv`, `__pycache__` e `target`.
- **Notas da memória** do projeto. Elas só são lidas: nenhuma nota é adicionada, alterada ou removida.
- **Conversas** do projeto que a passagem diária pode ler e ainda não leu, até 300, as de mais sinal primeiro: commits feitos nelas, correções, falhas resolvidas, extensão. Nunca as que estão com a memória desativada, as confidenciais, as de subagentes e as execuções agendadas, e nenhuma quando **Aprender com as conversas** está desativado.
- **Mensagens de commit**: as 1.200 mais recentes (merges de fora; trailers, endereços de e-mail e segredos removidos), em lotes do tamanho que a passagem diária lê. A passagem diária continua depois a partir do último commit.
- **Documentos** no conhecimento do projeto que a wiki não leu, escolhidos como em qualquer projeto (os fixados, os mais usados e os mais novos, até o limite; veja [Quando um projeto tem documentos demais](#when-a-project-has-too-many-documents)).

Como funciona:

1. O que mais importa vem primeiro: os arquivos do projeto, as notas e as 10 conversas com mais sinal (com menos de dez conversas, os commits mais novos se juntam a elas).
2. Depois que isso é lido, um agente já consegue se orientar na wiki.
3. As outras conversas, o restante dos commits e os documentos vêm em seguida, em segundo plano.
4. Quando tudo foi lido, as áreas são organizadas, os hubs são escritos e os duplicados que a leitura lado a lado gerou são mesclados (veja [Áreas e hubs](#areas-and-hubs)).

**Atualizações da wiki…** mostra a criação como uma única linha (“Criando a partir do histórico: 12 de 48 fontes”, depois o que ela fez). Se o modelo auxiliar não consegue ler a maior parte do que mais importa, ou mais da metade das fontes, a criação falha e avisa. Depois de reiniciar o app, ela continua de onde parou. O andamento, **Parar** e **Continuar** são descritos na [próxima seção](#update-rebuild-or-restore-the-wiki). Os agentes são informados de que a memória wiki só existe quando a wiki do projeto tem um artigo.

Uma nova sessão que você começa em um projeto cuja wiki ainda é nova pergunta primeiro se deve criá-la, para que o agente comece conhecendo o projeto: um cartão sob a sua mensagem oferece **Criar memória e começar**, que cria o que mais importa e envia a sua mensagem quando isso foi lido, enquanto o resto é criado em segundo plano. Veja [Criar a memória de um projeto antes de o agente começar](/guide/sessions#build-a-projects-memory-before-the-agent-starts).

## Atualizar, recriar ou restaurar a wiki

A wiki se mantém atualizada ao longo de horas e dias. Quando você a quer agora, ou quer que ela seja escrita de novo, o menu **⋯** da aba **Memória** do projeto tem três entradas para isso: **Atualizar a wiki agora**, **Recriar a wiki…** e **Restaurar uma wiki anterior…**.

![O menu ⋯ da aba Memória de um projeto: Atualizar a wiki agora, Recriar a wiki, Atualizações da wiki, Pedir a um agente e o restante](images/wiki-memory-menu.webp)

- Enquanto a wiki é nova, **Criar a wiki a partir do histórico…** ocupa o lugar da recriação.
- **Restaurar uma wiki anterior…** aparece quando existe uma wiki anterior.
- Elas ficam disponíveis enquanto a memória wiki está ativada.

Como elas rodam:

- Uma roda de cada vez para cada wiki.
- Uma criação ou recriação lê várias fontes ao mesmo tempo: três em **Automático**, quatro com um modelo acessado por uma API, uma com um modelo neste computador ou na sua rede. Cada artigo é escrito com base no que ele contém quando chega a sua vez, de modo que duas fontes sobre o mesmo tema nunca se sobrescrevem.
- O ritmo lento das passagens diária e silenciosa, da passagem de commits e da fila de documentos vale para o que roda sozinho: uma criação ou recriação que você começa anda tão rápido quanto os seus auxiliares, e essas passagens deixam o projeto em paz enquanto ela roda.

### Acompanhar, parar, continuar

Enquanto uma criação, recriação ou atualização roda, uma linha sob os chips da aba **Memória** mostra o que ela está fazendo:

- um título e uma barra;
- os passos: uma marca para o que está pronto, um ponto com “4 de 10” para o que está sendo lido, um círculo para os seguintes (uma criação lista o que mais importa e o restante em uma linha, “Depois, em segundo plano: …”);
- o que está sendo lido agora e quanto tempo falta, aproximadamente.

Os botões:

- **Parar** pergunta “Parar? O que foi escrito permanece; você pode continuar depois.” Depois que parou, o painel diz “Parado em 23 de 48” e **Continuar** segue a partir dali (para uma criação ou recriação; uma recriação parada mantém seu arquivo, então **Restaurar uma wiki anterior…** continua funcionando).
- Um trabalho que falhou diz por quê, e **Tentar de novo** continua, lendo de novo o que o modelo auxiliar não conseguiu ler. Um trabalho concluído diz o que fez.
- **Detalhes** abre os passos e os fecha de novo.
- A linha permanece, com o botão **Dispensar**, até você dispensá-la. No celular, os botões ocupam a largura toda.

### O que cada uma faz

- **Atualizar a wiki agora** faz na hora o que de outro modo esperaria. Custa o que essas tarefas custariam depois: algumas chamadas ao modelo auxiliar, mais quando havia muita coisa esperando. Ela:
  - lê os documentos do projeto que esperam a vez, as conversas ainda não lidas (com os mesmos limites e as mesmas sessões de fora que a passagem diária) e os commits novos;
  - atualiza os artigos marcados como desatualizados pelo código (até dez), todo hub cujos artigos mudaram e as mesclagens na fila (até cinco);
  - revê as áreas de novo (veja [Áreas e hubs](#areas-and-hubs)).
- **Recriar a wiki…** escreve a wiki inteira de novo. Uma caixa de diálogo diz o que será lido e quanto custa antes de qualquer coisa acontecer. Pressione **Recriar** para começar. Uma wiki nova é criada, não recriada. **Atualizações da wiki…** a mostra como uma única linha **Recriar** com o andamento.
  - **A caixa de diálogo** diz:
    - quantas fontes, e quais delas são os arquivos do projeto, seus commits, seus documentos e conversas que a wiki nunca leu e suas notas;
    - quanto tempo leva, aproximadamente;
    - quantas chamadas ao modelo auxiliar, aproximadamente (duas por fonte, depois as áreas e uma para cada hub), e quanto texto;
    - o preço, quando o seu modelo auxiliar tem um no app (com **Automático**, ela usa o uso da sua conta do Claude).
  - **Antes de começar**, a wiki atual é arquivada (seus artigos, índice, log e áreas). Os três últimos arquivos são mantidos, e sempre a wiki como era antes da sua primeira recriação. As fontes, os planos e as notas da memória nunca são tocados.
  - **O que ela lê**, algumas por vez, nesta ordem: os arquivos do projeto, lidos de novo; as fontes que ela guarda em `raw/`, das mais antigas para as mais novas; os documentos e as conversas que a wiki nunca leu; e as notas da memória do projeto, lidas de novo. Depois as áreas são organizadas e os hubs escritos.
    - As fontes em `raw/` são o texto dos seus documentos, das suas conversas e das notas movidas da memória.
    - As mensagens de commit são a exceção: ela as lê de novo direto do repositório, todas, como faz uma criação.
  - **Para que nada se perca**: um artigo que nenhuma fonte sustenta (um que um agente escreveu do nada e foi mantido) também é lido, e o mesmo vale para cada artigo da wiki anterior que nenhum artigo novo cobre. O modelo auxiliar guarda só o que importa de cada fonte e pode deixar um tema de fora.
    - Cada um desses acrescenta cerca de duas chamadas ao modelo auxiliar, e é por isso que a caixa de diálogo também diz o máximo que pode levar.
  - **Os links continuam funcionando**: cada artigo antigo que some vira um redirecionamento para o artigo novo que contém o que ele dizia (senão, para o índice), de modo que notas e links que o citam continuam levando a algum lugar.
- **Restaurar uma wiki anterior…** (disponível quando existe um arquivo) lista as wikis arquivadas com suas datas e o número de artigos. **Restaurar** coloca uma de volta; a wiki como está agora é arquivada antes, então você pode voltar a ela do mesmo jeito. A ação é recusada enquanto a wiki está sendo recriada ou atualizada.

Os agentes podem fazer o mesmo quando você pede (“Recrie a wiki deste projeto a partir das suas fontes”): eles usam os mesmos passos, e o app antes pergunta a você em um cartão.

## A aba Memória de um projeto

Abra os detalhes de um projeto (clique no nome do projeto na barra lateral de sessões) e abra a aba **Memória**. Ela substitui as abas Conhecimento e LLM Wiki de versões anteriores, e a contagem soma as notas, os artigos, os documentos e as descobertas. É uma lista única de tudo o que o projeto lembra, com um painel ao lado que abre o que você clicar.

![A aba Memória de um projeto em Todos: a caixa de busca com Adicionar e ⋯, os chips com suas contagens, a lista de notas e artigos da wiki e o painel ao lado](images/wiki-memory-tab.webp)

### A parte de cima

Uma caixa de busca, “Pesquisar em notas, wiki, documentos e descobertas” (**Pesquisar na memória** no celular), procura ao mesmo tempo nas notas e descobertas do projeto, nos artigos e fontes da wiki e nos documentos do próprio projeto: por palavras e também por significado, quando a [busca por significado](/guide/memory#search-by-meaning) está ativada. Ela nunca procura na memória de outro projeto, nem no conhecimento compartilhado. Ao lado dela:

- **Adicionar** tem **Uma nota…**, **Arquivos…** e **Uma pasta para manter atualizada…** (a pasta é lida onde está, e o projeto acompanha as mudanças; veja [Adicionar uma pasta neste computador](/guide/projects#add-a-folder-on-this-computer)).
- **⋯** tem as tarefas da wiki e tudo o mais que a aba faz:
  - **Atualizar a wiki agora**, **Criar a wiki a partir do histórico…** (para uma wiki nova; caso contrário, **Recriar a wiki…**), **Restaurar uma wiki anterior…** e **Atualizações da wiki…**.
  - **Pedir a um agente para**, com **Verificar a wiki**, **Adicionar uma fonte** e **Adotar um plano**: cada um começa uma sessão no projeto com esse pedido.
  - **Ler os documentos novamente**, **Abrir a pasta da wiki**, **Configurações da memória** (a aba **Configurações** do projeto) e **Notas excluídas** (as notas que você ou o app removeram, em Configurações → Memória).
  - As opções da wiki aparecem enquanto a memória wiki está ativada. Veja [Atualizar, recriar ou restaurar a wiki](#update-rebuild-or-restore-the-wiki).

Você também pode soltar arquivos ou uma pasta em qualquer lugar da aba: eles são adicionados aos documentos do projeto.

### Os chips

**Todos**, **Notas**, **Wiki**, **Documentos** e **Descobertas** mostram quantos itens cada um tem, e **Mais recentes primeiro** ou **De A a Z** define a ordem. Escolha um para restringir a lista:

- **Notas** tem chips menores para as que existirem: **Você disse isso** (o que você contou a um agente ou escreveu você mesmo), **Ainda não verificado** (uma conclusão de um agente que ninguém confirmou), **Assuntos** (notas que resumem outras) e **Termina em breve**.
  - Quando o projeto tem notas arquivadas, um último chip, **Arquivada**, as lista (notas de eventos após 14 dias; veja [Notas arquivadas](/guide/memory#archived-notes)).
  - A caixa de busca filtra essa lista por palavras, e o **Restaurar** de uma nota a traz de volta. As notas arquivadas não aparecem em **Todos**.
- **Wiki** tem suas áreas, depois **Fontes** e **Planos**. Uma área lista primeiro sua visão geral (seu hub: o que ela cobre e seus fatos principais) e depois seus artigos (veja [Áreas e hubs](#areas-and-hubs)). Uma wiki que ainda não tem áreas mostra seus artigos em uma única lista.
- **Documentos** mostra as pastas que o projeto lê, cada uma com um × que para de lê-la (depois de perguntar; a pasta em si não é alterada), e **Adicionar uma pasta**.
  - Em um grupo, “Também pesquisados:” nomeia os projetos cujos documentos o grupo também pesquisa.
  - Quando o projeto tem mais documentos do que a wiki lê, isso é informado: “A wiki lê 100 dos 340 documentos: os fixados, os mais usados e os mais novos. Os agentes pesquisam todos.” (veja [Quando um projeto tem documentos demais](#when-a-project-has-too-many-documents)).
- **Descobertas**, o que o projeto tentou e o que resultou disso, tem chips menores por veredito: **Confirmada**, **Refutada**, **Pouco claro** e **Abrir** (veja [Descobertas](/guide/memory#findings-what-was-tried-and-what-came-of-it)).

No celular a aba inteira rola, então a lista ocupa a tela, e cada fileira de chips é uma linha que rola para o lado: uma borda com mais chips além dela some gradualmente. Quando você volta do que abriu, a lista está onde você a deixou.

### A lista

Tudo fica em uma única lista, com os mais recentes primeiro. O perfil do projeto vem antes, fixado (“Perfil do projeto · Todo agente aqui o lê primeiro”). Cada tipo de linha diz suas próprias coisas:

- **Uma nota** mostra seu título curto e uma linha como “Nota · você disse isso · usada uma vez · termina em 26 nov · há 3 h”.
- **Um assunto** diz “Assunto · resume 7 notas”.
- **Um artigo da wiki** diz “Wiki · sua área · quando mudou”.
- **Um documento** diz “Documento · 12 trechos · 2,1 MB · lido ontem” (em vermelho, “não foi possível ler”).
- **Uma descoberta** mostra seu enunciado, seu veredito, sua idade e, quando o código em que se baseia mudou, “código alterado desde então”.

### O painel

Clique em uma linha e ela abre à direita (no celular ela ocupa o lugar da lista, com **‹ Memória** para voltar):

- Uma **nota** tem **Editar**, seus dados (Escrita, Tipo, Área, Como é conhecida, Necessária para os agentes, Dada aos agentes, Data de término com **Alterar**, e seu Histórico) e **Excluir**. Um assunto também lista as notas que ele resume; cada uma abre ali mesmo. Veja [Memória](/guide/memory).
- Um **artigo da wiki** é lido por inteiro, com sua área e quando mudou. Seus links para outros artigos abrem no mesmo lugar, e as fontes, listadas embaixo dele, também. Um artigo que foi mesclado em outro abre esse outro. A wiki é somente leitura aqui: quem a escreve são os agentes.
- Uma **descoberta** mostra seu enunciado, o que foi aprendido, suas evidências como links, quem a registrou, quando e o que ela substitui, com **Alterar** e **Esquecer** (veja [Descobertas](/guide/memory#findings-what-was-tried-and-what-came-of-it)).
- Um **documento** diz de onde veio, seu formato e tamanho, seus trechos e quando foi lido. **Abrir** abre o arquivo. **Remover** (somente para arquivos que você adicionou) pergunta antes e depois exclui a cópia que o Hydor guardou.
  - Enquanto a memória wiki está ativada, a chave **Ler na memória wiki** fixa o documento: a wiki sempre o lê, mesmo além do limite do projeto (veja [Quando um projeto tem documentos demais](#when-a-project-has-too-many-documents)).

![Um artigo da wiki aberto no painel: seu texto com links para outros artigos e suas fontes listadas embaixo](images/wiki-memory-article.webp)

Com nada aberto, o painel diz o que os agentes recebem: “Os agentes em <projeto> começam com seu perfil e suas notas, e leem seus 12 artigos da wiki e 40 documentos quando uma tarefa precisa”, com uma linha cada sobre as notas, a wiki e os documentos.

### Linhas sob os chips

Quando há algo a dizer, aparece uma linha com:

- um trabalho da wiki (uma criação, uma recriação ou uma atualização) com seu progresso, o tempo restante, **Parar**, **Continuar** ou **Tentar de novo**, e **Detalhes**;
- a oferta de criar a wiki a partir do histórico, com **Criar a partir do histórico…**;
- “A wiki não conseguiu aprender com 2 fontes recentemente: …” com **Ver**, que abre **Atualizações da wiki…** (uma fonte lida bem em uma tentativa seguinte deixa de contar);
- um aviso enquanto a busca por significado está sendo configurada.

### Atualizações da wiki

**Atualizações da wiki…** lista o que documentos novos e alterados, as conversas do projeto, seus commits e seu código fizeram recentemente, dos mais novos aos mais antigos, até 20. Cada linha diz de onde veio:

- o documento;
- **Sessão:** e o título da sessão (clique nele para abrir a sessão);
- **Commits:** e o intervalo lido;
- **Alterações de código**, para artigos atualizados depois que os arquivos do projeto mudaram (veja [Artigos ligados ao código](#articles-tied-to-the-code));
- **Visão geral:** e o nome de uma pasta, para uma visão geral de documentos que a wiki não lê;
- **Áreas:** e o que mudou quando as áreas foram reorganizadas (“Dividiu Crawling em Fetching e Index; moveu 6 artigos”), com os artigos que ela moveu;
- **Mesclado:** e qual artigo entrou em qual;
- **Recriar:** e até onde uma recriação chegou, depois o que ela produziu.

Depois, cada linha diz há quanto tempo, os artigos que adicionou ou alterou, quantas notas adicionou, ou “Nada a adicionar”, ou por que não fez nada ou o que deu errado. Clique em um artigo para lê-lo.

### Quando está vazia

- Um projeto que ainda não lembra de nada diz “Nada na memória ainda”, com **Adicionar uma nota** e **Adicionar arquivos**.
- O chip **Wiki** de um projeto com a memória wiki desativada diz “A memória wiki está desativada neste projeto.” com **Ativar**. Com ela ativada e nada guardado ainda, diz “Nada aqui ainda. Os agentes adicionam à wiki enquanto trabalham, e os novos documentos a atualizam.”
- O chip **Documentos** sem documentos é uma área de soltar arquivos, com **Adicionar uma pasta para manter atualizada**.
- O chip **Descobertas** sem nenhuma diz o que são as descobertas e que os agentes as registram enquanto trabalham.

### Links e a aba Visão geral

Um link para `/projects/<id>/memory?part=notes`, `?part=wiki`, `?part=documents` ou `?part=findings` abre a aba com esse chip escolhido; sem `part`, abre com **Todos**.

Se as sessões do projeto também pesquisam o conhecimento compartilhado é uma chave na aba **Configurações** dele, **Pesquisar também o conhecimento compartilhado**, logo antes de **Pesquisável a partir de outros projetos** (veja [Dar documentos próprios a um projeto](/guide/projects#give-a-project-documents-of-its-own)). O índice de busca da própria wiki, uma base de conhecimento chamada “Project wiki”, não aparece na lista de documentos.

O cartão **Memória** da aba Visão geral resume tudo (“12 notas · 8 artigos · 5 documentos”).

## O que os agentes podem fazer com ela

Em um projeto, um agente recebe algumas ferramentas para a wiki do projeto, e nenhuma para a de outro:

- Ele pode ver onde a wiki está e se há algo nela, e ler um artigo ou uma fonte. Ele é informado sobre quais artigos têm relação com o que você pergunta, sem precisar pedir (veja [Como ela convive com notas e documentos](#how-it-sits-beside-notes-and-documents)).
- Ele pode guardar um texto ou um documento como fonte (um arquivo de documento de até 20 MiB, guardado como está, com o texto dele ao lado; o texto pode estar incompleto) e escrever artigos, `index.md` e `log.md`.
  - Para alterar um arquivo, ele precisa tê-lo lido antes, para que dois autores não sobrescrevam um ao outro.
  - Ele não pode escrever em uma fonte depois que ela foi guardada.
- Ele pode verificar os artigos: se as fontes listadas neles e os links entre eles existem.
- Ele pode citar “a wiki compartilhada” para trabalhar nela, quando esse recurso está ativado.
- Ele encontra o que há em uma wiki com a busca comum de documentos, para que uma resposta possa citar o artigo, e com a busca da wiki, que é mais flexível (veja abaixo).
- Ele pode ler apenas uma seção de um artigo (pelo título) ou um intervalo de linhas, em vez do arquivo inteiro, com as linhas numeradas. Uma página que foi incorporada a outra (um redirecionamento) é seguida até o lugar para onde foi.
- Ele pode ler a wiki de outro projeto, somente para leitura, pelo nome desse projeto: seus artigos, fontes e onde ela fica.
  - Um projeto reservado (com a opção **Pesquisável a partir de outros projetos** desativada) ou com a memória wiki desativada recusa o acesso.
  - A escrita fica com os agentes de cada projeto: nenhuma ferramenta escreve na wiki de outro projeto, e as ferramentas de planos só funcionam no projeto em que estão.
  - A busca em todos os seus projetos (veja [Busca além de um projeto](/guide/memory#search-beyond-one-project)) cita esses artigos, cada um com o projeto em que está.

### Buscar na wiki

Um agente tem uma busca feita só para a wiki, `wiki_search`, e cada resultado diz exatamente onde está: o artigo, a seção e suas linhas, e como abri-lo com a ferramenta da wiki. Ele pode buscar de quatro maneiras:

| Maneira | O que encontra |
| --- | --- |
| **Palavras e significado** | Os dois juntos: o padrão, do mesmo jeito que a busca de documentos funciona. |
| **Palavras** | Somente palavras. |
| **Texto exato** | O texto como foi escrito (sem distinguir maiúsculas de minúsculas, a menos que se peça o contrário), com as linhas ao redor de cada ocorrência, como o `grep`. |
| **Padrão** | Uma expressão regular, uma linha por vez. Um padrão inválido é recusado com o motivo. |

Ele também pode restringir o que examina:

- Ele pode procurar áreas, artigos inteiros ou seções individuais.
- Ele pode ficar em uma área (pelo nome, pelo id ou por um nome antigo, incluindo as subáreas) ou em uma pasta ou um padrão de nome, como `wiki/crawl-*`.
- Ele pode procurar nos artigos (o padrão), nas fontes guardadas em `raw/` ou nos planos e nas evidências em `output/`.
- Com **projeto**, ele busca na wiki de outro projeto ou em todas, apenas nas que estão abertas a outros projetos, como a busca em todos os seus projetos permite.

Uma resposta contém no máximo 10.000 caracteres e no máximo 50 resultados. Ela nunca procura em pastas ocultas, em artigos aposentados nem em uma página que apenas aponta para outra. É somente de leitura, então não precisa da sua aprovação, e, como as outras ferramentas da wiki, não está disponível em uma sessão confidencial nem em um chat com a memória wiki desativada.

### Planos

Peça a um agente que adote um plano (um que você der a ele, ou um documento que já está na wiki) e ele mostra o texto exato, onde ele vai (`output/projects/<name>/plan.md` na wiki do projeto), o registro de execução (o que está implementado, publicado e aceito, cada um com seu próprio estado, com evidências ou o que o bloqueia) e os planos que já existem, e espera a sua aprovação.

```mermaid
flowchart TD
  A[Você pede a um agente que adote um plano] --> B[Ele mostra o texto, onde ele vai, o registro e os planos existentes]
  B --> C{Você aprova?}
  C -- Não --> D[Nada é escrito]
  C -- Sim --> E[plan.md é escrito em output/projects]
  E --> F[O trabalho é feito, nada começa sozinho]
  F --> G[O que foi feito, publicado ou aceito é registrado em output/evidence]
  E --> H[Uma alteração mostra o texto antigo, o novo e o motivo]
  H --> I{Você aprova?}
  I -- Sim --> J[O texto antigo é guardado como um instantâneo, o novo é escrito]
  I -- Não --> K[O plano continua como está]
```

- **Alterar um plano.** Para alterar um plano, ele mostra o texto antigo e o novo e o motivo, e espera de novo. O texto antigo é guardado antes como um arquivo de instantâneo comum, com seu checksum (isso funciona também em unidades de rede), de modo que toda revisão anterior permanece, e a identidade do plano e os números dos itens de trabalho se mantêm.
- **Aprovar não é começar.** Aprovar um plano ou uma alteração nele nunca começa a executá-lo.
- **Quem pode escrever onde.** Nenhuma outra ferramenta pode escrever em `output/projects/`, seja qual for o nome do arquivo: os planos só mudam dessa maneira. O que foi feito, publicado ou aceito é registrado em `output/evidence/<plan>/` com a escrita comum da wiki, e nada ali é jamais um plano.
- **Onde você vê isso.** Um plano aparece somente para leitura na aba Memória, em **Planos**, no chip **Wiki**.

### O que ela não pode fazer

- Escrever na wiki de outro projeto.
- Ler ou escrever arquivos e pastas ocultos, pastas do Git e de arquivamento, artigos aposentados ou arquivados, nem um link que leve para fora da wiki.
- Guardar texto que contenha senhas ou chaves.
- Usar a memória wiki de qualquer forma em uma sessão confidencial.

Peça ao agente que verifique a wiki e ele informa uma lista básica de problemas; ele não altera os arquivos por causa disso.

## Checkpoints

Com a memória wiki e a memória ativadas, o agente Custom do Hydor pode salvar um checkpoint de uma sessão quando ele compacta o próprio contexto, para continuar a partir dele depois. Há um checkpoint por sessão, sobrescrito a cada vez, na pasta da wiki compartilhada. Ele contém um resumo com dados sensíveis removidos ou apenas o evento: nunca uma transcrição completa.

Como um checkpoint é feito:

- **Claude Code e Codex.** O Hydor tenta fazer um checkpoint quando você inicia a compactação pelo Hydor e, quando o hook nativo está registrado, antes da compactação automática. Hooks já existentes ou ocultos, plugins, políticas ou a descoberta de hooks indisponível podem impedir o registro.
- **O resumo.** Pouco antes de uma compactação automática, as últimas mensagens da sessão vão para o modelo auxiliar escrever o resumo, o que pode levar até cerca de 14 segundos. A compactação espera por ele e segue sem checkpoint quando demora mais. Um checkpoint pode conter apenas metadados quando não há resumo disponível.
- **Hooks do Codex.** O Hydor confia apenas no próprio hook (um comando exato que ele mesmo criou, entregue somente àquela sessão). Um hook seu nunca é considerado confiável dessa maneira, e o Hydor o procura uma vez para cada versão do Codex, em vez de a cada início.
- **Falhas.** Veja os detalhes da sessão para ver o último resultado. Um checkpoint que falha não impede a compactação.
- **Desativar a memória.** Desativar a memória de uma sessão, ou toda ela, impede os checkpoints e o uso deles; os que já existem permanecem.

O Hydor usa o checkpoint para continuar uma sessão:

- Quando você retoma uma sessão do Claude Code ou do Codex depois que o contexto dela foi condensado, a primeira mensagem que ela recebe traz o checkpoint: onde lê-lo e o resumo dele, com até 3.000 caracteres, uma única vez.
- O Custom, depois de condensar a própria conversa, recebe o checkpoint com a memória lida de novo para a sua última mensagem. A parte dele é dimensionada de acordo com o modelo: no máximo 8% do contexto do modelo, e nunca mais de 16.000 caracteres, com a indicação de onde ler o restante (veja [Com o que um agente começa](/guide/memory#what-an-agent-starts-with)).

## Mover a pasta da wiki

Quando a **Pasta da wiki** atual tem arquivos, alterá-la abre uma revisão. Você pode deixá-los onde estão ou movê-los.

- Se a nova pasta também tem arquivos, você pode combinar as duas pastas ou substituir o destino e, para os arquivos que estão nas duas, manter o da origem, o do destino ou o mais antigo pela data de modificação.
- O Hydor guarda uma cópia completa de cada pasta original como um backup oculto ao lado dela e mostra onde. A pasta antiga é mantida, não é excluída.
- Pause outros programas que gravam em qualquer uma das pastas enquanto isso, e atualize qualquer outra ferramenta configurada com o caminho antigo.
- Mover a pasta da wiki compartilhada move as wikis dos projetos guardadas nela. Alterar a pasta dentro de cada projeto não move os arquivos de nenhum projeto.

## Peça a um agente

- “A memória wiki está ativada para este projeto? Desative-a só para o projeto Impostos 2026.”
- “Ative a memória wiki para todos os projetos, exceto a minha tese.”
- “Guarde a wiki de cada projeto na própria pasta, em `.wiki`, e deixe-a fora do Git.”
- “Adote este plano na wiki do projeto.”
- “Mova a pasta da wiki para ~/Notas/wiki.”
- “Pare de ler meus novos documentos na memória.”
- “Por que a wiki deste projeto não está lendo meus documentos? Quantos ela tem?”
- “Deixe a wiki ler até 300 documentos no projeto Artigos e mantenha os 100 para os outros.”
- “Por que a wiki deste projeto ainda está vazia?”
- “O que meus últimos documentos acrescentaram à wiki deste projeto?”
- “De quais conversas a wiki deste projeto aprendeu esta semana?”
- “Adicione este artigo à wiki do projeto e depois escreva em um artigo o que ele diz sobre recuperação de informação.”
- “Verifique se a wiki deste projeto tem links quebrados e fontes ausentes.”
- “Busque na wiki o texto exato `NATIVE_INDEX_DEDUP` e mostre as linhas ao redor dele.”
- “Quais seções da wiki falam sobre a proteção de memória do crawl? Leia a primeira.”
- “Encontre todos os artigos da área Avaliação que mencionam vazamento de dados.”
- “Procure nas fontes onde mencionamos pela primeira vez o orçamento de 260 GiB.”
- “Busque nas wikis de todos os meus projetos como os deploys são feitos.”
- “Fixe o artigo de Métodos para que a wiki sempre o leia.”
- “Busque nas notas, na wiki e nos documentos deste projeto o que decidimos sobre cache.”
- “Por que a wiki lê 100 dos meus 240 documentos? Quais ela lê?”
- “Quais artigos da wiki deste projeto estão marcados como desatualizados, e por quê?”
- “O que a wiki aprendeu com os commits deste projeto esta semana?”
- “Mostre o que mudou no artigo de arquitetura quando ele foi revisado e o que ele substituiu.”
- “Reorganize a wiki deste projeto agora.”
- “Que áreas a wiki deste projeto tem, e o que ainda está em Outros?”
- “Leia para mim o hub da área Crawling.”
- “Quais artigos foram mesclados na wiki deste projeto esta semana, e para onde foram?”
- “Atualize a wiki deste projeto agora.”
- “Quanto custaria reconstruir a wiki deste projeto a partir das fontes?”
- “Reconstrua a wiki a partir das fontes e depois me diga o que mudou.”
- “Monte a wiki deste projeto a partir do histórico dele.”
- “Pare a tarefa da wiki que está em execução e continue amanhã.”
- “Restaure a wiki como ela estava antes da reconstrução.”
