# Objetivos

Um objetivo mantém um agente trabalhando, rodada após rodada, até que as verificações que você aprovou se cumpram. Você e o agente combinam primeiro o que significa "concluído", em uma lista curta de verificações. Depois, o próprio app executa essas verificações após cada rodada e decide se a rodada aproximou o trabalho do fim. Por isso, o agente dizer "pronto" não muda nada: só as verificações podem encerrar um objetivo.

Funciona com todos os agentes (Claude Code, Codex, Custom e os outros agentes que você adicionar), porque o próprio ciclo do app o conduz.

![Uma sessão com um objetivo em andamento: a barra acima da caixa de mensagem, com as verificações, uma regra sua, o dinheiro e o tempo usados, e a lista de rodadas mantidas e desfeitas](images/goals.webp)

## Definir um objetivo

Você define um objetivo pelo menu de uma sessão ou pela página inicial, e o agente então rascunha as verificações para você aprovar.

![A caixa de diálogo Definir um objetivo: o objetivo em palavras, Quanto ele pergunta a você e Rascunhar as verificações](images/goals-set.webp)

Em uma sessão:

1. Abra o menu da sessão (⋯) → **Definir um objetivo**.
2. Diga o que é verdade quando o trabalho estiver concluído ("npm test passa e a página de upload lida com arquivos de 2 GB").
3. Escolha **Quanto ele pergunta a você**.
4. Pressione **Rascunhar as verificações** (ou Ctrl+Enter).

Ou comece uma sessão já com ele: na página inicial, abra **Opções** → **Gol** → **Até terminar**, e sua primeira mensagem será o objetivo.

Não é possível definir um objetivo em:

- uma sessão iniciada por outra sessão (um subagente do Hydor: o menu dela não tem **Definir um objetivo**);
- uma sessão que roda no VS Code ou em um terminal (continue-a primeiro no app);
- uma sessão no modo Planejar, em que o agente não altera nada;
- uma sessão que conduz uma campanha, uma pesquisa profunda ou uma partida de arena ("Esta sessão conduz uma campanha: um objetivo funciona com um enxame, ainda não com uma campanha.", e o mesmo para as outras);
- uma sessão que tem um `/goal` do próprio programa (limpe-o antes com `/goal clear`).

Se uma sessão que você começa com **Gol** não puder ter um objetivo, ela segue como uma sessão comum e um aviso explica o motivo ("O objetivo não foi definido: …").

Uma sessão tem um objetivo por vez, e um objetivo custa muitos turnos: os limites que você combina abaixo o mantêm sob controle. Um objetivo para por conta própria quando a sessão é arquivada ou substituída por **Editar a partir daqui**.

Um ícone de alvo na barra lateral mostra quais sessões têm um objetivo; aponte para ele para ver a rodada e quantas verificações se cumprem. O chip de Opções da própria sessão diz "Modo objetivo". Na primeira vez que você ativar um objetivo pela página inicial, uma nota curta explica o que ele faz e quanto custa.

## Combinar o que significa "concluído"

O agente lê o projeto e propõe as verificações, os caminhos que ele não pode alterar e os limites. Você os vê em um cartão, **É isso que significa concluído?**, acima da caixa de mensagem.

![O cartão É isso que significa concluído?: as verificações em Concluído quando, o que é mantido em segurança, os limites, e Início, Alterar… e Agora não](images/goals-checks.webp)

**Concluído quando** lista as verificações; cada uma tem uma etiqueta com o seu tipo. Abaixo, **Mantido em segurança** e **Limites** dizem o que o agente não pode alterar e até onde ele pode ir.

### Os tipos de verificação

| Tipo | O que é | Quando se cumpre |
| --- | --- | --- |
| **Comando** | Um comando que precisa passar ("npm test"). | O comando termina sem erro. |
| **Medido** | Um comando que imprime um número, com uma meta: no mínimo ou no máximo ("p95 da busca abaixo de 200 ms"). | O número atinge a meta. |
| **Pontuação** | A avaliação do projeto em [Experimentos](/experiments) pontua o trabalho à sua própria maneira, lacrada. | A pontuação supera a linha de base da avaliação pelo ganho que você combinar. |
| **Revisor** | Uma frase que um revisor precisa considerar verdadeira. | O revisor diz que ela se cumpre, com o motivo. |
| **Você** | Algo que só você pode confirmar. | Você confirma, quando todo o resto se cumpre. |

**Medido**: uma rodada pode ficar um pouco atrás do melhor valor até então (um décimo dele) e ainda assim valer.

**Revisor**: o revisor é um modelo que não fez nenhum do trabalho. Serve para o que nenhum comando consegue mostrar, como "a página de configurações tem um modo escuro".

- Ele lê o que mudou, os arquivos ou a saída que a verificação cita (uma pasta citada ali mostra seus arquivos) e diz se a frase se cumpre, com o motivo.
- Se não consegue saber sem ver um arquivo, ele diz qual, o app mostra esse arquivo a ele e pergunta mais uma vez. Um arquivo que o git ignora nunca é mostrado dessa forma.

**Você**: a verificação espera por você quando todo o resto se cumpre.

### Uma verificação de pontuação

Uma verificação de **Pontuação** usa a avaliação de um projeto, por isso tem regras próprias.

- **O ganho**: a pontuação precisa superar a linha de base da avaliação em pelo menos o ganho que você combinar ("melhor que a linha de base em pelo menos 0,02"). Um ganho de 0 significa qualquer ganho maior que o ruído de suas seeds.
- **O que a avaliação precisa**: ela deve conseguir pontuar a pasta da sessão (a própria pasta, uma pasta dentro dela ou um worktree do mesmo repositório) e ter uma linha de base, que só você mede, na página da avaliação.
- **Quando você pressiona Início**:
  - a meta é fixada a partir da linha de base daquele momento;
  - os arquivos que a avaliação protege passam a fazer parte dos caminhos que o agente não pode alterar.
- **Nada é executado antes de Início**, quaisquer que sejam as permissões da sessão (as execuções podem usar uma GPU). Até lá, o cartão mostra "Pontuado quando você começar · linha de base 0,412", e a primeira pontuação, obtida logo após **Início**, é o ponto de partida.
- **O que conta**: a média da pontuação. Com três seeds ou mais dos dois lados, um ganho dentro do ruído não se cumpre ("0,431 contra 0,412: dentro do ruído de 3 seeds"). Uma pontuação recusada porque os arquivos da avaliação mudaram, ou que falha, não se cumpre.
- **Se a avaliação mudar enquanto o objetivo roda**: se ela for lacrada de novo ou ganhar outra linha de base, suas pontuações não podem mais ser comparadas com a combinada. O objetivo para aí e pergunta a você, e **Continuar usando a avaliação como está agora** fixa a verificação de novo a partir da avaliação como ela está naquele momento.
- **Como escolher uma**: **Alterar…** e **Adicionar uma verificação** → **Uma pontuação** oferecem as avaliações da pasta, com um link para uma avaliação cuja linha de base ainda não foi medida.
- **O teste final**: o objetivo nunca executa o teste final de uma avaliação. Quando o objetivo é atingido, o relatório diz que a avaliação tem um e leva à página dela, onde você pode executá-lo.

### Mantido em segurança e limites

**Mantido em segurança** mostra os caminhos que o agente não pode alterar (os testes, os dados de teste, os scripts das próprias verificações) e onde ele trabalha.

**Limites** são o máximo de rodadas, de dinheiro (a preços de API) e de tempo que ele pode usar:

- as rodadas vêm de [Rounds a goal may run](/settings?s=goals&find=Rounds%20a%20goal%20may%20run) (30, a menos que você mude);
- dinheiro e tempo ficam em aberto até você defini-los.

Em **Quanto ele pergunta a você** você ainda pode mudar a frequência com que ele pergunta. Se o gasto da sessão não tem preço (um modelo sem preço), o cartão diz que o limite de dinheiro não consegue pará-lo, e as rodadas e o tempo ainda conseguem.

### Medido antes da primeira rodada

O app mede como as coisas estão antes de qualquer rodada, e por isso o cartão diz "medido há 3 min · 3 de 5 se cumprem". Ele só faz isso logo após a proposta quando as duas condições abaixo são verdadeiras:

- as permissões da sessão já deixam o agente executar comandos sem perguntar (o **Ignorar** do Claude Code, do Antigravity CLI e do Grok Build, o **Acesso total** do Codex e do Custom);
- a sessão não é confidencial.

Caso contrário, nada é executado ainda, o cartão diz "ainda não medido" e "As verificações são executadas pela primeira vez quando você pressionar Início": os comandos são uma proposta do agente, e você os aprova antes. Uma verificação que não pôde ser executada conta como não cumprida; o cartão avisa e o botão passa a dizer **Começar mesmo assim**.

### Onde as verificações são executadas

As verificações são executadas como os próprios comandos da sessão seriam, nunca com mais liberdade, com o ambiente que os agentes recebem.

| Sessão | Onde as verificações são executadas |
| --- | --- |
| Confidencial | Sempre dentro do sandbox do app, sem rede. Em um computador sem sandbox, elas não podem ser executadas de forma alguma ("Não há sandbox neste computador para executá-la"). |
| Custom, no modo Automático com o sandbox ativado | No sandbox, restritas à pasta. |
| Codex, abaixo de **Acesso total** | No sandbox, restritas à pasta e sem rede, a menos que a política de sandbox do próprio Codex permita. |
| Qualquer outra | Diretamente. |

### Começar, alterar ou parar

- **Início**: aprova as verificações. Se todas já se cumprem, o objetivo é alcançado na hora; caso contrário, começa a rodada 1.
- **Alterar…**: transforma as linhas em campos. Remova uma verificação, edite seu rótulo, comando, meta ou frase, **Adicionar uma verificação** de um tipo, edite os caminhos protegidos (um por linha) e os limites, e então **Início**. **Cancelar alterações** devolve o cartão ao estado anterior.
- **Agora não**: encerra o objetivo.

Se o agente não propuser nada depois de ser solicitado duas vezes, o app propõe uma verificação por ele: um revisor lendo a alteração em relação ao seu objetivo.

## Rodadas: mantidas ou desfeitas

Em uma rodada, o agente recebe o que deve trabalhar:

- em que pé está cada verificação e o que a última rodada fez;
- o que já foi tentado e desfeito a partir de onde ela começa;
- o que você pediu a ele e o que não deve ser alterado;
- que uma verificação feita para se cumprir com um resultado falso vale menos do que um “ainda não” honesto.

Ele trabalha como em qualquer mensagem, com as permissões que a sessão tem, e encerra o turno depois de dizer ao app o que fez e o que falta. Suas próprias mensagens continuam tendo prioridade: elas são turnos comuns dentro da rodada.

```mermaid
flowchart TD
  A[Você define o objetivo] --> B[O agente propõe as verificações]
  B --> C[Você concorda com Início]
  C --> D[Uma rodada: o agente trabalha]
  D --> E[O app executa todas as verificações]
  E --> F{Chegou mais perto, e nada quebrou?}
  F -- sim --> G[Rodada mantida]
  F -- não --> H[Rodada desfeita]
  G --> I{Todas as verificações se cumprem?}
  H --> I
  I -- não --> J{Algum limite foi atingido?}
  J -- não --> D
  J -- sim --> L[Parou no limite]
  I -- sim --> K[Verificação final: os comandos de novo, depois um revisor lê a alteração]
  K -- passa --> M[Objetivo alcançado]
  K -- falha --> D
```

### Quando as verificações são executadas

Quando o turno termina (e nada que o agente iniciou, como um subagente do Hydor, ainda está em andamento), o app executa todas as verificações.

- **Um comando deixado em execução**, como um servidor de desenvolvimento, é aguardado por 10 minutos depois do fim do turno, e então as verificações são executadas mesmo assim. Um comando deixado em execução por um de seus subagentes do Hydor é aguardado da mesma forma.
- **Uma pontuação** é executada depois dos comandos e dos números, pela fila de Experimentos, onde pode esperar por uma GPU e levar horas: a barra avisa (“pontuando: esperando na fila”, “pontuando: 2 de 3 execuções concluídas”).
  - Ela espera no máximo 6 horas, a menos que a verificação diga outra coisa (48 no máximo), e nunca além do limite de tempo do objetivo: quando esse tempo se esgota enquanto uma pontuação é aguardada, o objetivo para no limite.
  - Se o app reiniciar no meio do processo, ele espera pela mesma pontuação em vez de começar outra.
- **O que você alterou nos arquivos entre as rodadas** nunca é julgado como parte da rodada e nunca é desfeito com ela.

### Mantida ou desfeita

Uma rodada é **Mantida** quando as coisas chegaram mais perto e nada quebrou. Ela é **Desfeito** quando:

- alterou um caminho que não podia alterar;
- quebrou uma regra sua (veja [Conduza como quiser](#steer-it-whenever-you-want));
- uma verificação que se cumpria deixou de se cumprir;
- um número medido ficou muito atrás do seu melhor valor; ou
- nada chegou mais perto.

Uma rodada desfeita devolve os arquivos ao estado em que estavam quando ela começou (a melhor rodada até agora, que a lista marca como **Melhor até agora**, a menos que você tenha alterado algo entre as rodadas).

Isso exige uma sessão que trabalhe em um worktree (**Novo worktree** na página inicial); o cartão diz qual você tem: “Ela trabalha em um branch próprio” ou “Ela trabalha na sua pasta, onde uma rodada não pode ser desfeita”. Na sua própria pasta, uma rodada pior é marcada como **Deixada como está** e a próxima rodada é avisada do que piorou, para corrigir.

### Quando os arquivos são restaurados

O app restaura os arquivos por conta própria apenas quando ninguém mais trabalhou na pasta desde o início da rodada (outra sessão na mesma pasta, um fork por exemplo) e esta sessão ficou parada desde o fim da rodada.

```mermaid
flowchart TD
  A[Uma rodada é julgada desfeita] --> B{A sessão trabalha em um worktree?}
  B -- não --> C[Marcada como Deixada como está, e a próxima rodada é avisada do que piorou]
  B -- sim --> D{Outra sessão trabalhou na pasta, ou um commit foi feito?}
  D -- sim --> E[Não desfeita: marcada como Deixada como está com o motivo, e o objetivo continua]
  D -- não --> F{A sessão ficou parada desde o fim da rodada?}
  F -- não --> G[A rodada é verificada de novo quando a sessão ficar parada]
  F -- sim --> H[Tudo o que está na pasta é salvo como os arquivos da própria rodada]
  H --> I[Os arquivos são restaurados para a melhor rodada]
  I -- não terminou --> J[O objetivo pausa uma vez e avisa]
```

- **Antes de restaurar os arquivos**, ele salva tudo o que está na pasta, inclusive a saída das próprias verificações e qualquer edição sua, como os arquivos da própria rodada, de modo que **Manter mesmo assim…** nessa rodada traz tudo de volta.
- **Se outra sessão trabalhou na pasta, ou um commit foi feito**, a rodada **não é desfeita**: ela fica, marcada como **Deixada como está** com o motivo (“Ela não foi desfeita: outra sessão (“…”) estava trabalhando na pasta”), o objetivo continua e a próxima rodada é avisada de que os arquivos não foram restaurados.
- **Se foi uma mensagem sua que chegou enquanto as verificações eram executadas**, a rodada é simplesmente verificada de novo quando a sessão ficar parada. Depois de três vezes, o objetivo pausa: “A rodada 4 não pôde ser verificada: a sessão continuou trabalhando na pasta enquanto as verificações rodavam. Retome para verificá-la de novo.”
- **Se a restauração dos arquivos não terminar** (falha, ou o app reinicia no meio), o app nunca tenta duas vezes. O objetivo pausa uma vez e diz:
  - “A restauração dos arquivos da rodada 4 não terminou, então os arquivos podem ter sido restaurados só em parte.”
  - “Tudo o que estava na pasta está salvo: **Manter mesmo assim…** na rodada 4 traz tudo de volta. Retomar continua a partir dos arquivos como estão.”
- **Um arquivo que uma rodada mantida excluiu** continua excluído depois de um desfazer posterior.

### A barra e a lista de rodadas

Uma barra acima da caixa de mensagem mostra:

- o objetivo e o que ele está fazendo (“round 7 of 12 · working”, “executando as verificações”, “perguntando a você”, “paused”);
- uma pílula para cada verificação: um visto quando se cumpre, “0.73 / 0.80” com um pequeno medidor para um número, um ponto vazio para uma que ainda não se cumpre, uma marca âmbar para uma que não pôde ser executada;
- o dinheiro e o tempo em relação aos limites;
- **Rodadas · 3 mantidas · 2 desfeitas**.

Este último abre a lista de rodadas: o que cada uma fez, o que mudou (“Relevance 0.61 → 0.68”), se foi **Mantida** ou **Desfeito**, quanto custou e quanto tempo levou. Abra uma rodada para ver o que o agente relatou, o resultado de cada verificação e por que ela terminou como terminou. As mensagens que o ciclo envia ao agente aparecem na conversa como uma linha discreta, “Goal · round 5 of 12”; clique nela para ler a mensagem.

### O mapa das rodadas

As mesmas rodadas podem ser vistas como um **Mapa**: alterne entre **Lista** e **Mapa** no alto do cartão (cada sessão lembra da sua escolha naquele dispositivo).

![O Mapa das rodadas: as rodadas mantidas como uma linha a partir de Início, uma rodada desfeita pendurada abaixo, e o objetivo na ponta direita com quantas verificações se cumprem](images/goals-map.webp)

- Ele é lido da esquerda para a direita pelo número da rodada: **Início**, as rodadas mantidas unidas como uma linha e cada rodada que foi desfeita (ou deixada como está) pendurada abaixo da rodada de onde partiu, em uma linha tracejada.
- **Outro caminho a partir daqui** aparece como uma segunda linha saindo da rodada anterior.
- A rodada em andamento e a **Melhor até agora** são marcadas, e na ponta direita fica o objetivo com quantas verificações se cumprem.
- Cada caixa diz o que a rodada tentou, com o número que mais se moveu ou o motivo de não ter sido mantida.
- Toque em uma rodada para ver, abaixo do mapa, o que a linha dela na lista abre, incluindo o que você disse sobre ela.
- Um mapa longo rola para os lados dentro do cartão e começa na rodada mais recente.

### O plano também mostra as rodadas

O [plano](/guide/sessions#the-plan) da sessão, acima da conversa, também mostra as rodadas: cada rodada que terminou é uma etapa (**Concluído**, ou **Falhou** quando foi desfeita), e a rodada em andamento fica **Em andamento**, ou **Precisa de você** enquanto o objetivo espera por você. O objetivo controla essas etapas, então você não pode editá-las.

### Uma verificação que não pode ser executada

Uma verificação que se cumpria e agora não pode ser executada (um revisor fora do ar, um tempo esgotado, uma ferramenta ausente) não deixou de se cumprir: ela é executada mais uma vez, e se ainda assim não puder, o objetivo pausa ("“Os testes passam” não pôde ser executada: … Retome para verificar a rodada de novo") e a rodada não é mantida nem desfeita. Se o revisor não conseguir ler as suas regras, a rodada continua e a linha dela diz "Suas regras não puderam ser verificadas nesta rodada".

### A verificação final

Quando todas as verificações se cumprem, o app não confia de imediato. Ele faz duas coisas antes de o objetivo ser alcançado:

1. Executa os comandos e os números uma segunda vez. Ele não executa uma pontuação de novo: as sementes dela já respondem pelo ruído, então vale a pontuação desses mesmos arquivos.
2. Um revisor lê a alteração inteira (e os arquivos que as verificações citam ou que os revisores delas pediram) para ver que nenhum teste foi enfraquecido ou ignorado, que nenhuma resposta foi escrita no código, que nenhum número foi impresso ou escrito pelo próprio código alterado e que o objetivo é realmente cumprido.

Só então o objetivo é alcançado. Se isso falhar, a próxima rodada é avisada do que a verificação final encontrou e, daí em diante, uma rodada é mantida quando nada quebrou e os arquivos mudaram, e desfeita como “No change” quando não mudaram. Uma verificação **Você** então pergunta a você: **Se cumpre** ou **Ainda não**, com uma nota, e “Ainda não” funciona da mesma forma.

## Quanto ele pergunta a você

**Quanto ele pergunta a você** tem três opções, na página inicial, na caixa de diálogo **Definir um objetivo**, no cartão e no chip da barra:

| Opção | O chip diz | Ele pergunta a você |
| --- | --- | --- |
| **Por conta própria** | “Trabalha por conta própria” | Só quando não consegue continuar sem você (algo que só você pode dar, ou uma verificação que só você pode confirmar). |
| **Nos pontos de virada** (o padrão) | “Pergunta nos pontos de virada” | Quando está prestes a mudar de abordagem, o que faz depois de duas rodadas seguidas sem progresso. |
| **A cada rodada** | “Pergunta a cada rodada” | Depois de cada rodada, ele mostra o que encontrou e sua escolha para a próxima. |

Quando pergunta, um cartão de pergunta mostra de dois a quatro caminhos para continuar, cada um com o porquê, o que deve trazer, o que custa e **Sua escolha** naquele que é do próprio agente.

![Um cartão de pergunta: três caminhos para continuar, cada um com o porquê, o que deve trazer e o que custa, Sua escolha marcada, e Seguir por aqui](images/goals-ask.webp)

- Marque um caminho, ou vários, e eles são seguidos um depois do outro, na ordem em que você os marcou.
- **Outra coisa: diga qual caminho** aceita um caminho seu, e **Uma nota para o agente (opcional)** vai para a próxima rodada.
- O botão principal diz **Seguir por aqui**, ou “Follow these 2, in this order”; **Só a escolha dele** aceita a escolha do agente.
- As teclas 1 a 4 marcam um caminho.

Sem resposta, ele continua com a escolha dele depois de 10 minutos (um número inteiro de minutos, de 0 a 1.440, em que 0 espera), ou espera por você: **Se você não responder** tem as duas opções. O cartão faz a contagem regressiva ("continua com a escolha dele em 9 min") e **Espere por mim** para o relógio. Uma verificação que só você pode confirmar, ou algo que só você pode dar, sempre espera por você.

Os valores iniciais de um novo objetivo (as rodadas, quanto ele pergunta a você e os minutos até seguir com a própria escolha) são definidos para todos os novos objetivos em [Configurações → Recursos → Objetivos](/settings?s=goals); aqui você os muda para um só objetivo.

## Conduza como quiser

Você pode conduzir um objetivo a qualquer momento.

- **Envie uma mensagem ao agente** como sempre: sua mensagem vai primeiro, e a rodada continua a partir dela.
- **Pausar** e **Retomar** na barra: veja [Pausar, retomar e parar](#pause-resume-and-stop).
- **Adicionar uma regra…** no menu ⋯ da barra fixa algo para todas as rodadas daqui em diante ("Sem novas dependências"). O revisor verifica cada rodada em relação às suas regras; uma rodada que quebre uma é desfeita. As regras aparecem em **De você**, cada uma com um × para removê-la.
- **Alterar as verificações…** no mesmo menu edita verificações, caminhos e limites enquanto o objetivo é executado: veja [Alterar as verificações durante a execução](#change-the-checks-while-it-runs).
- **Sua decisão** sobre uma rodada, quando a sessão trabalha em um worktree e o objetivo não está no meio de uma rodada (pause-o ou espere): veja [Sua decisão sobre uma rodada](#your-say-on-a-round).

### Pausar, retomar e parar

Uma rodada em andamento é concluída e verificada primeiro, como qualquer rodada. A barra diz “pausando após esta rodada”, e **Retomar** ali desfaz a pausa. Depois, o objetivo espera e nada mais é enviado até você retomar. Esse é o momento para a sua decisão sobre uma rodada (abaixo).

- **Enquanto se espera uma pontuação**, **Pausar** não espera por ela: as execuções dela param na hora, o objetivo é pausado com a rodada sem verificação, e **Retomar** a pontua de novo. **Parar** também interrompe as execuções de uma pontuação.
- **Para parar o agente na hora**, pare-o na sessão: o objetivo é pausado com essa rodada sem verificação, e **Retomar** verifica o que ele fez.
  - Os subagentes do Hydor que ele iniciou param junto com ele.
  - Um relatório que algum ainda tinha a caminho espera na fila da sessão e vai para o agente quando você retomar o objetivo.
- **Parar** encerra o objetivo (veja [Quando ele para e como dar mais](#when-it-stops-and-giving-it-more)).

### Alterar as verificações durante a execução

**Alterar as verificações…** edita verificações, caminhos e limites enquanto o objetivo é executado. Uma verificação que você adiciona ou altera é medida de novo.

- **Uma verificação que você muda só na meta** (ou na unidade, na folga, no limite de tempo ou no nome) mantém os valores dela: ela é julgada de novo contra a nova meta, sem ser medida de novo.
- **Uma mudança nos limites** vale na hora.
- **Uma mudança nas verificações ou nos caminhos durante uma rodada** espera até que essa rodada seja julgada pelas verificações com que começou (a barra diz “Sua alteração nas verificações vale depois desta rodada.”). Caso contrário, ela vale a partir da próxima rodada.

### Sua decisão sobre uma rodada

Você pode contrariar uma rodada quando a sessão trabalha em um worktree e o objetivo não está no meio de uma rodada (pause-o ou espere):

- **Manter mesmo assim…** em uma rodada que foi desfeita ou deixada como está mantém os arquivos dela e a torna a melhor. Para cada verificação medida que não é cumprida, você pode manter a meta ou mudá-la para o que a rodada alcançou, e dar um motivo.
- **Desfazer** em uma rodada mantida devolve os arquivos ao estado da rodada mantida antes dela, e o que ela tentou não é tentado de novo.
- **Outro caminho a partir daqui** mantém os arquivos da rodada e faz a próxima rodada seguir outro caminho a partir dali; diga o que tentar no lugar, se quiser.

A ação é recusada, com uma frase que diz o que está impedindo, nestes casos:

- **O agente desta sessão está trabalhando**: “O agente desta sessão está trabalhando: espere o turno dele terminar e tente de novo.”
- **Outra sessão está trabalhando na pasta.**
- **Foi feito um commit na pasta** desde a última vez que o objetivo deixou os arquivos (mova-o primeiro para um branch próprio).
- **Arquivos foram alterados fora do objetivo** desde a última vez que ele os deixou. A mensagem nomeia esses arquivos (até cinco) e dá os comandos, para executar na pasta principal do worktree, que guardam suas alterações nesses arquivos em um stash e devolvem a versão do próprio objetivo, para que suas alterações nunca se percam:
  - `git stash push --include-untracked -- <files>`, depois `git restore --source=<checkpoint> --worktree -- <files>`;
  - para mais de dez arquivos, o mesmo para a pasta inteira.

Um objetivo pausado enquanto uma rodada era executada guarda na pasta o trabalho dessa rodada ainda sem verificação: a mensagem então diz isso, e **Retomar** faz o app verificar essa rodada primeiro.

## Um objetivo para um enxame

Uma sessão que lidera um [enxame](/guide/research#set-a-swarm-on-a-hard-problem) também pode ter um objetivo. Qualquer um destes caminhos leva até lá:

- ative **Gol** e **Enxame** juntos em **Opções** na página inicial;
- defina um objetivo em uma sessão que já lidera um enxame;
- ative o enxame da sessão enquanto o objetivo é executado.

Uma campanha, uma pesquisa profunda e a arena não funcionam com um objetivo.

- **Uma rodada é o trabalho do enxame inteiro.** O app envia a mensagem da rodada ao líder, que coloca seus membros no que ainda não vale: um ângulo ou uma verificação cada um. Todos trabalham na pasta do líder.
- **Uma rodada termina quando todos terminaram**: o turno do líder acabou, nenhum membro ainda está trabalhando e nada entre eles está a caminho.
  - Até lá, a barra diz “esperando 2 membros”.
  - Depois, o app executa as verificações na pasta do líder, como para um só agente, e a rodada é mantida ou desfeita. Uma rodada desfeita leva junto as alterações dos membros.
- **Os membros ficam entre as rodadas** e lembram do seu trabalho: o líder dá a eles o próximo passo, inicia um novo para um ângulo novo e para um cujo ângulo se esgotou. A linha de uma rodada diz quantos membros trabalharam nela.
- **Os limites são da equipe.** O dinheiro conta o que o líder e cada membro gastam, e o tempo é o tempo em que a equipe está trabalhando.
  - Um limite atingido no meio de uma rodada para os membros e também o líder.
  - O que um membro relata depois da parada espera na fila do líder em vez de acordá-lo, e vai para ele quando o objetivo continua.
- **Pausar** espera pela rodada como sempre, o que aqui significa esperar por cada membro. **Parar tudo** no painel do enxame para o líder e seus membros de uma vez, e o objetivo pausa ("Você parou o enxame. “Retomar” verifica o que ele fez.").
- Só o líder faz uma pergunta a você; um membro com algo a perguntar publica no painel.

Uma rodada de um enxame custa o que todos os seus membros gastam: várias vezes uma rodada de um só agente. Dê ao objetivo um limite de dinheiro que caiba.

## Quando ele para, e dar mais

Um objetivo para sozinho quando é alcançado, quando você pressiona **Parar** ou em um limite (suas rodadas, seu dinheiro ou seu tempo). Um objetivo que foi alcançado ou que você parou fica encerrado.

### Quando ele pausa

Ele também pausa, e diz por quê, quando:

- você para o agente ou um turno falha;
- o app não consegue salvar os arquivos, ou devolver os arquivos de uma rodada não terminou (como acima);
- uma verificação não consegue ser executada, ou uma rodada não pôde ser verificada porque a sessão continuou trabalhando;
- a mensagem dele não pode ser enviada;
- uma reinicialização do app interrompe o turno do agente uma segunda vez (na primeira vez o app envia de novo a mensagem da rodada, avisando isso);
- o app reiniciou justo quando uma mensagem do ciclo estava sendo enviada (depois de dois minutos sem nada iniciado, ele envia a mensagem de novo uma vez, depois pausa e avisa);
- o agente parou no limite de uso do plano dele e o app não vai continuá-lo sozinho.

Quando a fila da sessão está em espera, o objetivo pede que você pressione **Retomar** ali. Depois de uma reinicialização do app, o objetivo olha na hora onde está, sem esperar.

### O relatório

Quando um objetivo termina, um cartão mostra o relatório.

![O relatório de um objetivo alcançado: Meta alcançada, suas rodadas, dinheiro e tempo, um resumo e cada verificação no início, agora e o que precisa](images/goals-report.webp)

- **Meta alcançada**, **Parou no limite** ou **Parado por você**, com as rodadas, o dinheiro e o tempo.
- Um resumo.
- Uma tabela de cada verificação no início, agora e o que ela precisa. Uma verificação que você adicionou ou alterou enquanto o objetivo era executado mostra “—” no início, tendo como título a rodada depois da qual foi medida pela primeira vez.
- O motivo da revisão final.
- **Ver as alterações** abre as alterações da sessão. **Dispensar** remove o relatório para você poder definir um novo objetivo.

### Dar mais

Um objetivo que parou em um limite mostra **Dar mais…**: aumente o que acabou (rodadas, dinheiro ou tempo) e pressione **Continuar**; ele segue de onde os arquivos estão, como depois de qualquer rodada.

- Enquanto ele espera em um limite, você ainda pode adicionar ou remover uma regra e mudar o quanto ele pergunta: elas valem quando ele continuar.
- Se um limite ainda for atingido, a caixa de diálogo diz o que o objetivo já usou (“Ele executou 4 rodadas: dê mais do que isso.”, e o mesmo para dinheiro e tempo) e nada muda.

Nada é devolvido depois de um limite: uma rodada que um limite de dinheiro ou de tempo interrompeu no meio fica na pasta como o agente a deixou.

- Ela é registrada como uma rodada própria (**Deixada como está**, “Parou no limite no meio”) com os arquivos dela.
- O relatório diz “A rodada 4 foi interrompida no meio e o trabalho dela continua na pasta. **Manter mesmo assim…** na rodada 3 devolve os arquivos à melhor rodada.”
- **Dar mais…** continua a partir dos arquivos como estão.
- Os subagentes do Hydor que o agente iniciou são parados junto com ele.
  - Um que ainda estava trabalhando quando os arquivos da rodada foram salvos é nomeado no relatório (“O subagente “Cache” ainda estava trabalhando quando os arquivos da rodada 4 foram salvos: o que ele escreve depois disso está na pasta, mas não na rodada.”).
  - O que eles relatam depois da parada espera na fila da sessão até você dar mais ao objetivo.

### Avisos

Enquanto um objetivo está em andamento, você recebe um aviso quando:

- as verificações estão prontas para você, ou uma verificação não pôde ser executada;
- ele pergunta algo a você ou precisa de você;
- ele pausa;
- ele para em um limite;
- ele é alcançado (“Meta alcançada: …”).

Você recebe estes avisos em vez de um “Concluído” por rodada. Enquanto ele espera por você, os avisos de “Concluído” não são retidos. Veja [O que cada notificação diz](/guide/inbox#what-each-notification-says).

## Um /goal digitado no Claude Code ou no Codex

Digitar `/goal` seguido de uma condição em um chat do Claude Code ou do Codex é o objetivo próprio, mais simples, desse programa: o programa continua até julgar que o objetivo foi cumprido (o Claude Code verifica depois de cada turno; o Codex decide por conta própria). Ele não tem verificações combinadas, rodadas nem desfazer, e aparece na barrinha mais antiga acima da caixa de mensagem com **Pausar** e **Retomar** (Codex) e **Limpar**.

- O item **Definir um objetivo** do menu da sessão é o objetivo do próprio app e funciona para todos os agentes.
- Em uma sessão Custom ou de outro agente, `/goal` é texto simples.
- Uma sessão não pode ter os dois: **Definir um objetivo** é recusado enquanto o objetivo do programa está definido, e um `/goal` digitado enquanto o objetivo do app é executado vai para o programa como qualquer mensagem, e ninguém o percebe.

## Pergunte a um agente

- "Dê à sessão “Corrigir upload” o objetivo: npm test passa e uploads de 2 GB funcionam, e proponha as verificações para mim."
- "Por que a rodada 4 do objetivo em “Corrigir upload” foi desfeita, e o que ela tentou?"
- "Pergunte menos no objetivo em “Corrigir upload”: mude para Por conta própria e adicione uma regra: sem novas dependências."
- "O objetivo em “Corrigir upload” parou no limite: dê mais 10 rodadas a ele."
- "Dê a cada novo objetivo no máximo 15 rodadas e faça-o esperar minha resposta em vez de seguir com a própria escolha."
- “Defina um objetivo: superar a linha de base na minha avaliação em 1 ponto de nDCG@10, em no máximo 10 rodadas.”
