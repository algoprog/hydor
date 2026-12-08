# Deixe os agentes usarem o app por você

Todo agente aqui conhece este guia e pode usar o app por você. Pergunte como algo funciona e ele responde com base no guia, com um link para o lugar certo. Peça para ele mudar uma configuração ou preparar algo (um projeto, um agente, uma tarefa agendada) e ele faz isso, depois que você confirmar em um cartão. Quando precisar de detalhes seus, ele mostra um formulário para você preencher.

![Um agente mudando uma configuração por você: o cartão mostra a mudança antes de ela ser feita](images/ask-agents.webp)

## Pergunte como fazer algo

Em qualquer sessão, com qualquer agente, pergunte sobre o app como perguntaria a uma pessoa: "Como compartilho esta sessão com um colega?", "Onde ativo as notificações no meu celular?", "O que o modo Automático faz?". O agente procura a resposta neste guia, então descreve o app como ele é agora, e os links dele abrem o lugar que ele cita.

Você também pode ler o guia por conta própria: **Ajuda** na barra de ícones, ou pesquise na caixa de busca (Ctrl+K, ⌘K no Mac), onde as seções dele aparecem em **Guia**. Na Ajuda, uma pergunta digitada na caixa no alto vai para um agente quando você pressiona Enter, e a resposta aparece ao lado do guia (veja [Obter ajuda](/guide/start#get-help)).

## Peça a um agente para mudar uma configuração ou preparar algo

Os agentes podem fazer no app o que você faria nas páginas dele. Alguns exemplos do que você pode pedir:

- "Ative a busca por significado."
- "Quais são minhas configurações de memória?" "Quais das minhas configurações estão desativadas?"
- "Crie um projeto chamado Tese para minha dissertação, com o agente Pesquisador."
- "Crie para mim um agente que resuma minhas newsletters não lidas toda sexta às 17h."
- "Todo dia útil às 8h, me mande um resumo de notícias sobre energia renovável."
- "Acrescente às minhas diretrizes que as respostas devem ser curtas."
- "Use o Brave Search antes do DuckDuckGo."
- "Exclua as notas de memória sobre meu antigo emprego."
- "Quais apps eu tenho? Execute o planejador de viagens para um fim de semana prolongado em Lisboa."
- "Mude este dispositivo para o tema claro."
- "Use o Opus nesta sessão e pense com mais esforço." "Saia do modo Planejar e siga em frente."

O agente primeiro lê como as coisas estão agora e depois pede que você confirme a mudança em um cartão na conversa.

Ler nunca pede confirmação: um agente sempre pode consultar suas configurações, projetos, tarefas e o resto para responder a você. Ele conhece todas as opções de Configurações e o que cada uma está definida agora, então pode falar sobre qualquer uma delas e mudar qualquer uma. Para as poucas que só você pode mudar (sua senha, entrar, os valores das chaves, ativar notificações em um dispositivo), ele diz onde fazer isso.

## Peça a um agente para fazer o que um editor faz

Os agentes mudam o que você guarda como você faria nos editores: eles escrevem slides, documentos, planilhas, documentos LaTeX, notebooks e diagramas, e fazem de uma vez o que um editor faz com o conjunto inteiro em um clique:

- **Slides**:
  - animar todos os slides (**Sutil**, **Animado** ou **Marcante**, ou tirar todas as animações);
  - corrigir o que **Verificar acessibilidade** encontra e descrever as imagens que não têm descrição;
  - deixar a apresentação compatível com o PowerPoint ou voltar ao formato web;
  - aplicar um tema pronto ou um dos seus e deixar os slides em formato widescreen ou padrão;
  - trazer slides de outra apresentação e atualizar os gráficos feitos a partir de uma planilha.
- **Documentos**: aceitar ou rejeitar as alterações sugeridas, mudar a configuração da página e inserir cabeçalho, rodapé e números de página.
- **Planilhas**:
  - ordenar uma tabela, remover as linhas duplicadas, preencher para baixo ou para a direita, limpar células, remover espaços extras e dividir palavras em colunas;
  - resumir uma tabela em uma nova aba (como faz **Dados → Resumir por**);
  - inserir ou remover linhas e colunas e renomear, copiar, mover ou excluir abas; as fórmulas acompanham, como no editor.
- **Documentos LaTeX**: renomear ou mover arquivos, imagens e pastas, com as linhas que os citam acompanhando.
- **Notebooks**: limpar as saídas.
- **Diagramas**:
  - reorganizar uma página (ou todas) como um fluxograma para baixo ou para os lados, uma árvore, um mapa mental, anéis, um círculo ou uma grade;
  - dar a todas as formas o mesmo estilo, a todos os textos a mesma fonte, ou ao diagrama inteiro o aspecto de um desenho à mão.
- **Qualquer um deles**: uma cópia guardada como novo item, ou outro tipo feito a partir dele (**Transformar em**).

Cada um guarda uma nova versão (a anterior continua entre as versões), o editor aberto nele mostra o resultado na hora, e suas próprias alterações e comentários permanecem.

Essas ações são gratuitas e instantâneas, exceto descrever imagens, que é feito por um modelo. O agente ao lado de uma página ([Mude pedindo a um agente](/guide/library#change-it-by-asking-an-agent)) conhece todas elas e sabe exatamente o que você selecionou. Por exemplo:

- "Anime todos os slides do meu 'Plano de lançamento', no estilo animado, e corrija o que a verificação de acessibilidade encontrar."
- "Deixe os slides do meu 'Plano de lançamento' compatíveis com o PowerPoint."
- "Aceite as sugestões da Maria no documento 'Orçamento' e rejeite o resto."
- "Na minha planilha 'Vendas', ordene a tabela por receita, da maior para a menor, e remova as linhas duplicadas."
- "Na minha tese em LaTeX, mova as imagens de figures/ para img/."
- "Reorganize meu diagrama 'Fluxo de checkout' da esquerda para a direita e deixe todas as formas azuis."

## O cartão: confirmando uma mudança

Antes de um agente mudar qualquer coisa, um cartão aparece na conversa (e na sua [caixa de entrada](/inbox), com uma notificação se você estiver fora).

![O cartão que um agente mostra antes de mudar uma configuração: cada mudança do que é agora para o que será, a chamada em si e os botões Permitir, Permitir nesta sessão e Não](images/ask-agents-card.webp)

O cartão informa:

- **O que é a mudança**, nas palavras do agente: "Criar o projeto “Tese”".
- **O que muda**, campo a campo: uma configuração como é agora e como será (“**Resultados**: 10 → 20”), ou com o que algo novo será criado.
- **A chamada em si**, em letras pequenas (por exemplo `PUT /api/search/settings`), para você ver exatamente o que vai acontecer, seja o que for que o agente diga. Um cartão sobre um dos seus agentes mostra o agente: como ele será, ou o que muda, em frases, e quando cada um dos agendamentos dele é executado.

Depois você escolhe:

- **Permitir** faz a mudança.
- **Permitir nesta sessão** faz a mudança e deixa esta sessão fazer outras mudanças do mesmo tipo corriqueiro sem perguntar de novo. As mudanças que sempre perguntam (abaixo) continuam perguntando.
- **Não** (ou **Recusar**) não muda nada. Você pode dizer por quê, ou o que fazer em vez disso, e o agente lê.

Algumas mudanças perguntam sempre, mesmo depois de **Permitir nesta sessão**:

- excluir qualquer coisa;
- começar uma sessão ou uma execução de tarefa agendada, e adicionar, mudar ou remover os agendamentos de um agente;
- enviar uma mensagem para outra sessão;
- adicionar um servidor MCP e adicionar, ativar ou mudar um plugin;
- mudar o que os agentes podem fazer no Custom ou no navegador;
- adicionar uma máquina ou uma conta, mover uma tarefa agendada para outra máquina e escolher o que é mantido igual em duas máquinas;
- baixar um modelo, configurar as ferramentas de imagem neste computador e atualizar o app.

Para uma exclusão, o botão diz **Excluir**; para um novo agente, **Criar agente**, e para uma mudança em um agente, **Salvar**.

Dar a um dos seus agentes **Acesso total** (ele nunca pergunta) pergunta sempre, mesmo com Acesso total nesta sessão, como acontece com as permissões da própria sessão.

Um cartão espera cerca de nove minutos. Se você não responder até lá, ele some e o agente pergunta a você na resposta dele.

## Quando um agente precisa de detalhes: formulários

Quando um agente precisa de várias informações suas, ele pode mostrar um formulário na conversa em vez de uma lista de perguntas: as datas e o orçamento de uma viagem, o nome e os campos de um novo app. Preencha e clique no botão (**Enviar**, ou o nome que o agente deu); **Agora não** fecha o formulário, e o agente segue sem ele ou pergunta com palavras.

Um cartão de mudança também pode trazer um formulário: "Criar um projeto" pode mostrar o nome, a descrição e as diretrizes que o agente imaginou, para você corrigir antes de clicar em **Salvar**.

![Um formulário em um cartão: o agente criou o nome, a descrição e as diretrizes de um projeto a partir do que você disse, para você corrigir antes de clicar em Salvar](images/ask-agents-form.webp)

Um formulário espera o tempo que você precisar:

- Se você não responder em cerca de nove minutos, o agente encerra a vez dele ali e o formulário continua na conversa, mesmo quando o agente para ou o app reinicia.
- Quando você preenche, suas respostas vão para o agente como sua próxima mensagem ("Minhas respostas a …"), e ele continua a partir daí. Se elas não chegarem até ele, o formulário continua lá para você enviar de novo.
- Um formulário mais alto que a tela abre no início, com **Mais recente** para ir até o fim.

## O que os agentes não podem fazer no app

Algumas coisas continuam sendo suas. Um agente que tenta é informado de onde você faz isso:

- sua senha e entrar e sair ([Configurações → Senha](/settings?s=security), [Contas](/settings?s=accounts));
- os valores das chaves e dos logins: um agente os pede com um cartão em que você os digita no cofre, e nunca os vê ([Apps conectados, chaves e ferramentas](/guide/connections));
  - a chave do OpenRouter tem um cartão próprio, que a coloca direto em Configurações → Modelos ([Quando um agente precisa da chave do OpenRouter](/guide/documents-voice#when-an-agent-needs-the-openrouter-key));
- criar tokens de acesso para outras máquinas ou agentes, e as chaves de API de um app;
- responder a cartões de aprovação, dele mesmo ou de outra sessão, e decidir sobre cartões que perguntam a você (uma habilidade proposta, uma tarefa agendada, uma publicação);
- arquivos, comandos, terminais e git pelo app: os agentes usam as próprias ferramentas para isso, que perguntam a você conforme as permissões da sessão;
- as ferramentas de IA dos próprios editores e os editores de imagem e de vídeo:
  - os agentes criam, encontram, mudam e editam imagens, desenhos, gráficos e vídeos com ferramentas próprias, que salvam o que fazem na pasta da sessão ([Documentos, imagens, vídeos e voz](/guide/documents-voice));
  - eles também narram slides com uma locução das notas de cada slide.

## Permissões e os cartões

O que as permissões de uma sessão permitem decide o quanto os cartões perguntam:

| Permissões | O que o agente faz com uma mudança |
|---|---|
| **Planejar** (e **Somente leitura** do Codex) | Lê as configurações do app e responde a perguntas, mas não muda nada. Ele diz o que mudaria. |
| **Perguntar**, **Aceitar edições**, **Automático** e semelhantes | Pergunta em um cartão, como acima. |
| **Ignorar** (Claude Code, Antigravity CLI, Grok Build) e **Acesso total** (Codex) | Sem cartões: ele faz as mudanças que você pede. Um formulário ainda aparece quando ele precisa de detalhes. |
| **Acesso total** do Custom | Sem cartões de aprovação, nem para as mudanças que normalmente perguntam sempre. Um formulário ainda aparece quando são necessários detalhes. |

Uma exceção no modo Planejar: as configurações da própria sessão. Peça a ele para sair do modo Planejar, usar outro modelo ou pensar com mais esforço, e ele pergunta a você em um cartão.

```mermaid
flowchart TD
  A[Você pede uma mudança] --> B[O agente lê como as coisas estão agora]
  B --> C[O que dizem as permissões da sessão?]
  C --> D[Planejar: ele diz o que mudaria]
  C --> E[Perguntar, Aceitar edições ou Automático: um cartão pergunta a você]
  C --> F[Ignorar ou Acesso total: ele faz a mudança]
  E --> G[Permitir ou Permitir nesta sessão: a mudança é feita]
  E --> H[Não: nada muda e o agente lê o motivo]
```

Quaisquer que sejam as permissões, uma mudança nas permissões de uma sessão ou no limite de gastos dela pergunta a você em um cartão sempre, sem **Permitir nesta sessão**: "Mudar esta sessão para Ignorar", "Aumentar o limite para US$ 20". Você pode pedir isso tanto no app quanto no terminal; o terminal mostra o mesmo cartão, e **y** ou **n** o responde.

## Configurações mantidas em cada dispositivo

Algumas configurações pertencem a cada dispositivo, e não ao app:

- o tema, o idioma, o movimento e o tamanho do texto;
- o som de notificação e o que o Enter faz enquanto um agente trabalha;
- as sugestões do terminal e se a barra lateral aparece;
- a voz: o idioma em que você fala, como o ditado escuta, e a voz em que as respostas são lidas em voz alta e a velocidade dela.

Cada página aberta do app informa o que o dispositivo dela guarda, então um agente pode dizer quais são essas configurações e também mudá-las. Ele as muda no dispositivo de onde você fala com ele (as páginas que mostram aquela sessão), sem cartão: "Mude para o tema escuro", "Use o tema Sage", "Mostre o app em grego", "Leia as respostas em voz alta um pouco mais rápido". Seus outros dispositivos mantêm as próprias configurações.

Quando nenhuma página mostra a sessão, como quando você escreve de um app de conversa ou do terminal, o agente pode mudá-las em outro dispositivo que esteja com o app aberto: "Use texto maior no meu laptop". As notificações são a exceção: cada dispositivo as ativa por conta própria, porque o navegador dele pede a sua permissão.

## Pergunte a um agente

- "Como recebo notificações no meu celular?"
- "Crie um projeto para meus projetos de jardinagem e dê a ele a diretriz: moramos em um clima frio."
- "Desative as capturas de tela do navegador."
- "Mostre quais tarefas agendadas eu tenho e desative a vigilância de preços."
- "Mude este dispositivo para o tema claro."
- "Quais são todas as minhas configurações agora?"
- "Mude esta sessão para o Sonnet com esforço baixo."
