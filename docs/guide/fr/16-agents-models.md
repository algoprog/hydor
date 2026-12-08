# Agents, comptes et modèles

Hydor fait fonctionner plusieurs agents d’IA : Claude Code, Codex, Custom (l’agent propre à l’app, pour n’importe quel modèle) et d’autres agents compatibles ACP, comme Gemini CLI, OpenCode, Qwen Code, Goose, Grok Build ou Antigravity CLI (l’agent de Google pour votre offre Google AI). Cette rubrique explique en quoi ils diffèrent, comment leurs programmes s’installent et restent à jour, comment les connecter (avec plusieurs comptes aussi), et d’où viennent les modèles de Custom : OpenRouter, Ollama, modèles Hugging Face exécutés sur cet ordinateur, ou tout point de terminaison compatible OpenAI.

![Choix de l’agent sur la page de démarrage : Claude Code, Codex ou Custom](images/agents-models.webp)

## Quel agent choisir ?

Un agent est le programme qui fait le travail dans une session : il lit votre message, utilise des outils (fichiers, commandes, web) et répond. Le modèle est l’IA qui se trouve derrière. Tous les agents d’ici reçoivent la même aide de l’app (recherche sur le web, Navigateur, Mémoire, Compétences, vos connexions), mais ils diffèrent par l’origine de leurs modèles.

- **Claude Code** (Anthropic). Fonctionne avec votre offre Claude, ou facture un compte d’API Anthropic. Ses modèles sont ceux d’Anthropic (Opus, Sonnet, Haiku). Il a ses propres limites d’utilisation, que la [page Utilisation](/usage) affiche.
- **Codex** (OpenAI). Fonctionne avec votre offre ChatGPT. Ses modèles sont ceux d’OpenAI. Il a lui aussi des limites d’utilisation, affichées sur la page Utilisation. Codex est fourni avec l’app.
- **Custom**, l’agent propre à l’app. Il fait fonctionner les modèles de vos offres Claude, ChatGPT et Grok (grâce aux connexions de Claude Code, de Codex et de Grok Build), ainsi que tout modèle que vous ajoutez dans [Paramètres → Agents → Modèles](/settings?s=models) : des modèles via OpenRouter, des modèles sur cet ordinateur (avec Ollama ou vLLM), ou tout point de terminaison compatible OpenAI. Utilisez-le pour des modèles ouverts, moins chers, ou qui ne quittent jamais votre ordinateur. Voir [Custom, l’agent propre à l’app](/guide/custom).
- **Agents compatibles ACP** : Gemini CLI, OpenCode, Qwen Code, Goose, Kimi CLI, Auggie, Grok Build (l’agent de programmation de xAI, avec ses modèles Grok), Antigravity CLI (l’agent de programmation de Google, avec votre offre Google AI) et d’autres, ou une commande de votre choix. ACP (l’Agent Client Protocol) est un moyen commun pour une app de dialoguer avec un programme d’agent. Chacun se connecte une seule fois et utilise ses propres modèles : la plupart dans leur propre programme, Grok Build et Antigravity CLI sous [Paramètres → Agents → Comptes](/settings?s=accounts), où ils figurent dès le départ : **Se connecter** les configure. Depuis le 18 juin 2026, Gemini CLI ne prend plus en charge Google AI Pro et Ultra (ni Gemini Code Assist pour les particuliers) : pour ces offres, l’agent de Google pour le terminal est Antigravity CLI (voir [Antigravity CLI](#antigravity-cli)). Gemini CLI reste utilisable avec une clé d’API Gemini ou une licence Gemini Code Assist Standard ou Enterprise.

Ce que chacun peut faire dans l’app :

- Objectifs (l’app garde l’agent au travail, tour après tour, jusqu’à ce que les vérifications convenues soient respectées ; voir [Objectifs](/guide/goals)) : tous les agents, Claude Code, Codex, Custom et les autres agents ACP. Un `/goal` saisi dans une conversation Claude Code ou Codex est l’objectif, plus simple, de ce programme. Forks (une copie de la session à partir d’une réponse antérieure) : Claude Code, Codex et Custom. Pas les autres agents ACP.
- **Continuer dans…** (confier la conversation à un autre agent) : de n’importe quel agent vers n’importe quel autre (Claude Code, Codex, Custom, Antigravity CLI, Grok Build ou un autre agent ajouté), directement depuis le sélecteur **Modèle** de la session ou son menu (⋯).
- Effort (l’intensité de réflexion du modèle) : Claude Code, Codex, Grok Build et Antigravity CLI, et tout autre agent ACP dont les modèles le proposent.
- Plusieurs comptes et changement de compte à une limite : Claude Code, Codex et Grok Build. Limites d’utilisation de l’offre affichées sur la page Utilisation : ces trois-là et Antigravity CLI, dont les limites sont lues quand vous regardez (il n’a qu’une seule connexion et ne fonctionne que dans les sessions que vous démarrez et comme sous-agent : voir [Antigravity CLI](#antigravity-cli)).
- Niveaux, **Automatique** et un agent principal qui dirige des sous-agents sur des niveaux moins chers : Claude Code, Codex, Custom, Grok Build et Antigravity CLI (voir [Niveaux : un modèle pour chaque type de travail](#tiers-a-model-for-each-kind-of-job)). Une session d’un autre agent ACP garde son propre modèle.
- Réinitialisation des limites et crédit d’API à une limite : Claude Code et Codex uniquement.

## Choisir l’agent et le modèle d’une nouvelle session

Sur la page de démarrage (`/`), la ligne sous la zone de message indique qui fait le travail.

1. Cliquez sur **Fonctionne avec**. La liste affiche **Claude Code** (« Anthropic · abonnement Claude ou clé d’API »), **Codex** (« OpenAI · abonnement ChatGPT ou clé d’API »), **Custom** (« N’importe quel modèle : OpenRouter, Ollama, vLLM ») et chaque agent que vous avez ajouté dans Paramètres → Plus d’agents (« Agent ACP · » et sa commande ; Grok Build indique « xAI · abonnement Grok ou clé d’API » et Antigravity CLI « Google · abonnement Google AI (Gemini) »). En bas, **Lier un abonnement** ouvre Paramètres → Comptes, **Modèles pour Custom** ouvre Paramètres → Modèles, et **Ajouter ou gérer des agents** ouvre Paramètres → Plus d’agents.
2. Cliquez sur **Modèle** et choisissez-en un. **Automatique**, en haut et sélectionné au départ, laisse les niveaux choisir : Meilleur, et Max si le problème se révèle trop difficile (voir [Niveaux : un modèle pour chaque type de tâche](#tiers-a-model-for-each-kind-of-job)). En dessous, la liste n’affiche que les modèles propres à cet agent. Le modèle par défaut de l’agent est marqué « par défaut ». Les anciennes versions d’un modèle attendent derrière une ligne comme « 2 modèles plus anciens » ; cliquez dessus pour les voir. Quand il y a plus de huit modèles, une zone **Rechercher des modèles** apparaît en haut : saisissez quelques lettres et appuyez sur Entrée pour prendre le premier résultat. Quand l’agent n’a pas démarré comme l’app le demandait pour ses modèles, le menu le dit, avec les propres mots de l’agent sur la raison, et **Réessayer** redemande.
3. Sous **Options**, vous trouvez **Effort** (pour les agents et modèles qui l’ont : Par défaut, Bas, Moyen, Élevé, etc. ; pour Grok Build, voir [Effort pour Grok Build](#effort-for-grok-build)) et **Autorisations** (ce que l’agent peut faire sans vous demander). Maj+Tab dans la zone de message change aussi les autorisations.

La page de démarrage mémorise ce que vous avez choisi pour chaque lieu de travail (chaque projet, chaque dossier et **Nouveau dossier de tâche**), sur tous vos appareils : le modèle, l’effort et les autorisations de chaque programme y reviennent comme vous les avez laissés (voir [Ce dont la page de démarrage se souvient](/guide/sessions#what-the-start-page-remembers)).

Un agent ACP autre que Custom n’affiche ses choix **Modèle** et **Autorisations** qu’après sa première session : ils listent ce que l’agent a proposé lors de sa dernière exécution. Grok Build et Antigravity CLI font exception : leurs modèles (avec les efforts que chacun accepte) et leurs modes d’autorisation s’affichent dès qu’ils sont configurés, car l’app demande les modèles à leurs programmes et connaît les modes.

Avec **Options** → **Confidentielle** activé, **Fonctionne avec** passe sur **Custom** et **Modèle** ne liste que les modèles présents sur cet ordinateur ou sur votre réseau privé, les meilleurs en premier : voir [Garder une session confidentielle](/guide/sessions#keep-a-session-confidential).

Sur un téléphone, chacun de ces menus s’ouvre en feuille depuis le bas de l’écran.

## Changer de modèle en cours de session

Dans une session, le modèle, l’effort et les autorisations se trouvent sous la zone de message. Ils forment une seule pastille qui se lit par exemple « Opus 5.5 · Élevé · Planifier » : cliquez dessus pour accéder à **Modèle**, **Effort** et **Autorisations**.

Choisissez un autre modèle et la session continue avec lui :

- Claude Code change immédiatement.
- Codex utilise le nouveau modèle à partir de son prochain tour.
- Custom l’utilise dès sa prochaine étape, même au milieu d’un tour.
- Un autre agent ACP change s’il propose un choix de modèles.

L’**Effort** de la session fonctionne de la même façon. Choisissez-en un et l’agent en cours l’utilise à partir de son prochain tour. Si le modèle vers lequel vous passez n’accepte pas l’effort que vous aviez, le sélecteur affiche la valeur par défaut de ce modèle, et le modèle fonctionne avec elle.

Le menu des modèles s’ouvre sur les modèles de l’agent de la session, ceux de tous ses comptes connectés réunis, car une offre peut avoir un modèle qu’une autre n’a pas ; pour une session confidentielle, il ne liste que ceux de cet ordinateur ou de votre réseau privé. Dans toute autre session (sauf une session limitée au navigateur), les onglets en haut du menu **Modèle** — et son champ **Rechercher des modèles** — vous permettent aussi de choisir un modèle d’un autre programme (**Claude Code**, **Codex**, **Custom**, **Antigravity CLI**, **Grok Build** ou tout autre agent ajouté), comme via le menu de la session (⋯) → **Continuer dans**. Choisir un modèle d’un autre programme prépare le relais : votre message suivant poursuit la conversation avec ce programme dans la même session, Claude Code et Codex n’apparaissant que si vous y êtes connecté. Une session arrêtée reprend avec le dernier modèle utilisé, sauf si vous en choisissez un autre avant d’envoyer.

## Effort pour Grok Build

Les modèles de Grok acceptent un effort de raisonnement, le même choix que celui de Claude Code et de Codex :

- Grok 4.6 (et les modèles plus récents qui proposent la même chose) : **xhigh**, **élevé**, **moyen** ou **bas**. **Élevé** est la valeur par défaut.
- Grok 4.5 : **élevé**, **moyen** ou **bas**.

Sur la page de démarrage, choisissez **Grok Build** sous **Fonctionne avec**, puis **Options** → **Effort** : la liste donne les efforts du modèle choisi, avec **Par défaut**. Ils s’affichent dès que Grok Build est ajouté, même avant sa première session. Une session Grok Build en cours change d’effort dans son propre sélecteur **Effort** (la pastille sous la zone de message), et une exécution d’[app](/guide/apps) en accepte un aussi. Quand vous faites passer une session à un modèle qui n’accepte pas l’effort que vous aviez (xhigh sur Grok 4.5), le sélecteur affiche la valeur par défaut de ce modèle, et c’est avec elle que le modèle fonctionne.

Cela ne concerne pas que Grok : tout autre agent compatible ACP dont les modèles proposent des efforts reçoit le même choix **Effort**.

## Niveaux : un modèle pour chaque type de tâche

Les agents choisissent les modèles par niveau plutôt que par nom : **Rapide** pour les petites tâches très claires dont le résultat peut être vérifié, **Standard** pour les tâches claires de taille moyenne, **Meilleur** pour l’agent principal d’une session, qui planifie, dirige les sous-agents et vérifie leur travail, et **Max** pour les problèmes les plus difficiles. L’essentiel d’un travail se compose de parties claires qu’un modèle moins cher réalise bien : une session coûte donc moins, sans que le résultat soit moins bon, puisque le modèle le plus fort planifie toujours le travail et le vérifie.

Sur la page de démarrage, **Modèle** s’ouvre sur **Automatique** : la session démarre sur Meilleur (le même **Automatique** démarre les sessions d’une [tâche planifiée](/guide/tasks#model-effort-permissions-and-other-options), et une [app](/guide/apps) peut réfléchir avec un niveau plutôt qu’avec un modèle désigné par son nom). Son agent principal confie les parties claires à des sous-agents en Standard et Rapide, et peut passer lui-même sur Max quand un problème se révèle plus difficile que ce que Meilleur peut gérer (une correction qui a échoué deux fois, une cause introuvable, une démonstration) ; une ligne dans la conversation l’indique, avec la raison. Une demande n’est pas envoyée à Max sur sa seule formulation : Meilleur résout la plupart de ce qui semble difficile, pour moins cher. Choisissez plutôt un modèle par son nom et la session réfléchit avec lui ; ses sous-agents reçoivent toujours des niveaux. Un de vos agents peut réfléchir avec un seul niveau (voir [Avec quoi un agent réfléchit : les niveaux](/guide/agents#what-an-agent-thinks-with-tiers)).

[Paramètres → Agents → Modèles → Niveaux](/settings?s=models&find=Tiers) indique ce que chaque niveau signifie pour chaque programme : une ligne par niveau, avec un sélecteur à côté du titre du groupe pour choisir le programme (**Claude Code**, **Codex** ou **Custom**, et **Grok Build** et **Antigravity CLI** une fois qu’ils font partie de vos agents ; à plus de trois, le sélecteur a pour lui seul la première ligne du groupe), et dans chaque ligne un modèle et, pour tous les programmes sauf Custom, un effort. Le (i) d’un niveau en dit plus. Au départ, pour Claude Code, Rapide est Haiku, Standard est Sonnet, Meilleur est Opus et Max est le Fable le plus récent ; pour Codex, Rapide est Luna, Standard est Terra, Meilleur est Sol et Max est Astra (avec une offre qui n’en comprend pas un, le plus proche qu’elle propose, avec plus d’effort pour le niveau supérieur quand deux partagent un modèle) ; pour Grok Build, les quatre niveaux sont le Grok le plus récent, avec un effort low, medium, high et xhigh dans la mesure où il les accepte (un modèle mini, si l’offre en a un, est Rapide ; un modèle nommé Fast n’est jamais choisi, puisque c’est le même modèle au double du prix) ; pour Antigravity CLI, Rapide est Gemini 4 Hydrogen en low, Standard est Gemini 4 Neon en medium, Meilleur est Gemini 4 Neon en high et Max est Gemini 4 Carbon en high (avec une offre sans l’un d’eux, le plus proche qu’elle propose, avec plus d’effort pour le niveau supérieur lorsque deux se partagent un modèle, et avec Hydrogen seul, les quatre avec plus d’effort chacun) ; les niveaux de Custom se remplissent d’eux-mêmes : un niveau que vous laissez tel quel prend le modèle le plus récent de son genre parmi les modèles que Custom possède. Avec votre offre Claude, ce sont Haiku pour Rapide, Sonnet pour Standard, Opus pour Meilleur et le Fable le plus récent pour Max ; sinon, avec votre offre ChatGPT, Luna, Terra, Sol et Astra ; sinon, parmi les modèles de votre offre Grok (son Grok le plus récent, et un modèle mini pour Rapide s’il y en a un) ; sinon, parmi les modèles que vous avez ajoutés qui ne sont pas sur cet ordinateur (OpenRouter, un point de terminaison) et dont le nom indique l’une de ces familles. Un modèle présent sur cet ordinateur n’est jamais choisi à votre place, car son nom n’indique pas sa puissance, et un petit modèle (Haiku, Luna) ne devient jamais Meilleur : avec seulement de petits modèles ou des modèles locaux, les niveaux restent vides tant que vous n’avez pas choisi, et une session Custom garde alors le modèle qu’elle avait choisi. Dès que Meilleur désigne un modèle, la page de démarrage propose **Automatique** pour Custom, et ses sessions dirigent des sous-agents (des sous-agents Hydor, comme dans toutes les sessions). Dans l’onglet **Custom**, vous pouvez désigner n’importe lequel de ses modèles pour un niveau (voir [D’où viennent les modèles de Custom](#where-customs-models-come-from)). Un Claude Code ou un Codex auquel vous n’êtes pas connecté est grisé dans le sélecteur, avec une ligne qui indique **Non configuré** et un bouton **Configuration** ; la section s’ouvre sur le premier programme que vous pouvez utiliser. Les niveaux enregistrés pour lui restent tels quels, pour le moment où vous vous connecterez. Un niveau que vous laissez tel quel suit le modèle le plus récent de son genre pour son programme. **Revenir aux valeurs par défaut**, dans le menu **⋯** à côté du titre, les remet, choix de Custom compris.

Deux interrupteurs du groupe **Niveaux dans les sessions**, sous les niveaux, indiquent comment les sessions les utilisent :

- **Diriger avec des sous-agents** (activé au départ) : on demande à l’agent principal d’une session de planifier, de confier les parties claires à des sous-agents de niveaux moins chers et de vérifier leur travail, et un sous-agent demandé sans niveau reçoit Standard. Désactivé, les agents travaillent seuls sauf s’ils en décident autrement, et la page de démarrage et le formulaire de tâche n’ont pas d’Automatique.
- **Max pour les problèmes difficiles** (activé au départ) : un agent principal sur Automatique peut passer lui-même sur Max quand un problème se révèle trop difficile pour Meilleur. Désactivé, les sessions sur Automatique restent sur Meilleur.

## Les programmes d’agents s’installent et se mettent à jour tout seuls

Claude Code, Codex, Gemini CLI, Grok Build et les autres sont des programmes présents sur cet ordinateur. Vous n’avez pas à les installer à la main. Antigravity CLI vient du programme d’installation de Google lui-même, que la connexion lance (voir [Antigravity CLI](#antigravity-cli)). Il se met à jour tout seul.

Ouvrez [Paramètres → Agents → Comptes](/settings?s=accounts&find=Agent%20programs) et regardez le groupe **Programmes d’agents**. Il liste Claude Code, Codex, Gemini CLI, OpenCode, Qwen Code, Auggie, Grok Build et les agents qui ont besoin d’un adaptateur ACP, chacun avec la version qu’exécutent les sessions et son origine :

- **votre propre installation** : vous l’avez installé vous-même (pour Grok Build, aussi avec l’installateur de xAI, qui le place dans `~/.grok/bin`).
- **installé par l’app** : l’app l’a installé dans son propre dossier.
- **fourni avec l’app** : Codex est livré avec l’app.
- **Absent : s’installe tout seul à la première utilisation** : manquant. Cliquez sur **Installer** pour l’obtenir tout de suite.

Une ligne indique aussi « … est disponible » quand une version plus récente est sortie. La ligne de Codex ajoute « le vôtre dans le terminal : … » quand vous avez aussi un Codex à vous : les sessions exécutent celui de l’app, et un terminal exécute le vôtre.

Un programme manquant s’installe aussi tout seul la première fois qu’il est nécessaire : Claude Code quand vous vous y connectez ou démarrez une session Claude Code, un agent ACP quand vous l’ajoutez dans Paramètres → Agents → Plus d’agents ou démarrez une session avec lui, et Grok Build quand vous appuyez sur **Se connecter** pour lui. L’app les installe avec npm dans son propre dossier, donc vous n’avez besoin d’aucun droit d’administrateur.

Goose, Kimi CLI et quelques autres agents ne figurent pas dans cette liste : installez-les vous-même (Paramètres → Agents → Plus d’agents indique où les obtenir). Antigravity CLI non plus : **Se connecter** sous Comptes l’installe. Un agent qui a besoin d’un adaptateur ACP s’installe en deux parties, l’adaptateur et l’agent lui-même ; la liste montre une seule ligne pour les deux.

## Garder les programmes d’agents à jour

Lorsque [**Mettre à jour automatiquement**](/settings?s=accounts&find=Update%20automatically) est activé, dans la dernière ligne de **Programmes d’agents** (il l’est par défaut, sauf si vous le désactivez), l’app met chaque programme d’agent à sa version la plus récente une fois par jour. La première exécution a lieu environ dix minutes après le démarrage de l’app.

- Les copies installées par l’app se mettent à jour avec npm, dans son propre dossier. Codex passe à une copie plus récente que celle fournie avec l’app.
- Vos propres installations se mettent à jour avec leur propre outil de mise à jour : `claude update` pour Claude Code, `codex update` pour Codex (celui que lance votre terminal), `opencode upgrade` pour OpenCode, `grok update` pour Grok Build.
- Gemini CLI, Qwen Code, Auggie, Grok Build ou un agent doté d’un adaptateur ACP que vous avez installé avec `npm install -g` se mettent à jour avec npm, lorsque votre utilisateur peut écrire dans ce dossier. Tout ce qui a été installé d’une autre manière est à mettre à jour par vous, selon la façon dont vous l’avez installé.
- Claude Code suit sa propre ligne de versions : la ligne stable lorsque ses paramètres indiquent `"autoUpdatesChannel": "stable"`, sinon la plus récente.
- Si vous avez désactivé les mises à jour propres à Claude Code avec `DISABLE_AUTOUPDATER=1` (c’est le cas de l’image Docker), l’app ne met pas non plus à jour votre Claude Code d’elle-même. **Mettre à jour maintenant** le fait quand même.

L’app ne garde une nouvelle version que si elle fonctionne comme les sessions l’utilisent. Claude Code doit répondre au démarrage d’une session et lister ses modèles, Codex doit démarrer son serveur d’app et lister ses modèles, et les autres doivent démarrer et indiquer leur version. Rien de tout cela ne demande de connexion ni n’utilise votre abonnement. Chacun dispose d’une minute pour répondre, et seul le temps où l’ordinateur est actif compte : un Mac qui se met en veille au milieu de la vérification n’épuise donc pas la minute. Un programme lent à répondre la première fois (un Mac examine un nouveau programme avant de l’exécuter pour la première fois) est relancé avec deux minutes de plus, et n’échoue que s’il ne répond pas non plus à ce moment-là. Une version qui échoue est annulée :

- Une copie installée par l’app, ou l’une des vôtres qu’elle a mise à jour avec npm, revient à la version précédente.
- Pour votre propre Claude Code, les sessions continuent d’utiliser la version précédente, que l’installeur de Claude Code conserve à côté de la nouvelle. La commande `claude` dans un terminal reste sur la nouvelle. La ligne indique « … did not work here ».
- Une version qui a échoué n’est pas réessayée automatiquement, mais la suivante l’est, et **Mettre à jour maintenant** la réessaie.

Sous cette ligne, l’app indique quand elle a vérifié pour la dernière fois, par exemple « Up to date · checked 2h ago », avec **Vérifier maintenant** pour vérifier à nouveau. Lorsque des versions plus récentes sont disponibles, elle l’indique, avec **Mettre à jour maintenant** pour toutes les installer d’un coup (il n’y a pas de bouton par programme) ; elle montre quel programme elle met à jour pendant l’opération. Les lignes en dessous indiquent ce que la dernière mise à jour a changé, par exemple « Claude Code 2.1.308 → 2.1.316 », ou pourquoi une version n’a pas pu être installée.

Les sessions en cours continuent avec la version avec laquelle elles ont démarré ; les nouvelles sessions utilisent la nouvelle. Lorsque **Mettre à jour automatiquement** est désactivé, l’app vérifie quand même une fois par jour et affiche ce qui est disponible, mais n’installe rien tant que vous ne cliquez pas sur **Mettre à jour maintenant**.

## Connecter Claude Code, Codex et Grok Build

Claude Code et Codex ont besoin d’une connexion pour fonctionner, tout comme Grok Build et Antigravity CLI : ils figurent ici dès le départ, donc inutile de les ajouter d’abord dans Plus d’agents (voir [Ajouter Gemini CLI, OpenCode et d’autres agents ACP](#add-gemini-cli-opencode-and-other-acp-agents)). Ouvrez [Paramètres → Agents → Comptes](/settings?s=accounts) (sur un téléphone, les Paramètres sont une liste de sections : touchez **Comptes** sous Agents ; le titre en haut permet de revenir en arrière). Le groupe **Comptes** (son (i) indique que chaque ligne est la connexion d’un agent, que ses sessions utilisent, que se connecter à l’un l’ajoute aux agents avec lesquels vous pouvez démarrer une session, et que vous pouvez ajouter un autre abonnement, par exemple un professionnel et un personnel : chaque session démarre avec un abonnement qui a encore de l’utilisation, ou avec celui que vous choisissez) liste Claude Code, Codex, Grok Build et Antigravity CLI dans cet ordre, chacun avec tous ses comptes : le sien (celui auquel le programme est connecté dans un terminal) et ceux que vous avez ajoutés. Ils sont tous égaux ; les comptes connectés sont listés en premier. Chaque ligne affiche l’e-mail, l’offre et la méthode de connexion, ou, en rouge, « Non connecté » ou ce qui s’est mal passé ; un Grok Build ou un Antigravity CLI pas encore lié indique « xAI · abonnement Grok ou clé d’API » ou « Google · abonnement Google AI (Gemini) », avec un bouton **Se connecter**. Le compte propre d’un programme qui est déconnecté alors qu’un autre de ses comptes est connecté indique discrètement « Non connecté, et inutile : les sessions utilisent vos autres comptes ».

Pour vous connecter :

1. Cliquez sur **Se connecter** à côté de l’agent.
2. Choisissez la méthode :
   - Claude Code : **Abonnement Claude** (votre offre Claude) ou **Console (facturation API)** (un compte API Anthropic).
   - Codex : **Code d’appareil** ou **Redirection du navigateur**.
   - Grok Build : rien à choisir, la connexion se fait toujours avec un code.
3. Cliquez sur **Obtenir le lien de connexion**.
4. Suivez les étapes affichées par la boîte de dialogue :
   - Claude Code : ouvrez le lien (**Ouvrir la page de connexion**), approuvez l’accès dans votre navigateur, puis collez le code affiché par la page dans **Collez le code affiché sur la page** et cliquez sur **Terminer la connexion**.
   - Codex, Code d’appareil : ouvrez le lien sur n’importe quel appareil, connectez-vous à ChatGPT et saisissez le code à usage unique affiché dans la boîte de dialogue. La boîte de dialogue détecte d’elle-même que vous avez terminé.
   - Codex, Redirection du navigateur : après votre connexion, votre navigateur tente d’ouvrir une page « localhost » et échoue. Copiez l’adresse de cette page, collez-la dans **Collez l’adresse localhost de votre navigateur** et cliquez sur **Terminer la connexion**.
   - Grok Build : vous obtenez un lien et un code à usage unique. Ouvrez le lien sur n’importe quel appareil, connectez-vous avec votre compte Grok et confirmez le code (**2. Confirmez ce code**). Rien n’est à recoller : la boîte de dialogue détecte d’elle-même que vous avez terminé. Quand Grok Build n’est pas sur cet ordinateur, la boîte de dialogue indique d’abord « Installation préalable de Grok Build : cela prend une minute ou deux. »

Lorsque tout se passe bien, vous voyez « Claude Code is signed in » (ou Codex, ou Grok Build). En cas d’échec, la boîte de dialogue en indique la raison ; cliquez sur **Réessayer**. Si vous vous êtes déjà connecté à Grok Build ou à Antigravity CLI depuis un terminal, **Se connecter** ne fait que le lier (« Already signed in »). Une connexion terminée ajoute l’agent à ceux avec lesquels vous pouvez démarrer une session.

Antigravity CLI, l’agent de Google pour votre offre Google AI, a sa propre ligne **Antigravity CLI** dans le même groupe. Sa connexion fonctionne de la même façon, avec un code à recoller, et installe d’abord le programme de Google quand il n’est pas là : voir [Antigravity CLI](#antigravity-cli).

Une fois connecté, le bouton devient **Changer de compte** : il lance la même connexion pour un autre compte (pour Grok Build, un nouveau code). **Se déconnecter** se trouve dans le menu **⋯** de la ligne : il déconnecte le programme sur cet ordinateur, pour tous les terminaux et éditeurs qui l’utilisent, après confirmation.

Si vous démarrez une session Grok Build alors qu’il est déconnecté, la page de la nouvelle session indique « Grok Build n’est pas connecté. Connectez-vous et la session démarrera. » et ouvre la connexion ; une fois celle-ci terminée, la session démarre. Lorsque Grok Build est déconnecté au milieu d’une session, une bannière au-dessus de sa zone de message vous demande de vous connecter, et la session reprend une fois que vous l’avez fait (voir [Quand un compte est déconnecté](#when-an-account-is-signed-out)). Une clé d’API xAI dans `XAI_API_KEY`, dans l’environnement des agents, fonctionne pour Grok Build à la place d’un abonnement.

La visite de bienvenue (depuis **Aide** dans la barre d’icônes) vous demande quels agents et quels modèles vous voulez utiliser (Claude, ChatGPT, Grok et Google AI (Gemini) entre autres), et vous guide aussi à travers ces connexions, en une seule étape.

## Ajouter un second compte (professionnel et personnel)

Vous pouvez connecter plusieurs comptes Claude Code, Codex ou Grok Build, par exemple une offre professionnelle et une offre personnelle. Hydor démarre chaque session avec celui qui a le plus d’utilisation restante, ou avec celui que vous choisissez.

1. Ouvrez [Paramètres → Agents → Comptes](/settings?s=accounts&find=Accounts).
2. Cliquez sur **Ajouter un compte**, à côté du titre du groupe **Comptes**.
3. Choisissez **Claude Code**, **Codex** ou **Grok Build** (Antigravity CLI n’est jamais proposé : il n’a qu’une seule connexion, voir [Antigravity CLI](#antigravity-cli)), saisissez un nom (40 caractères au maximum, par exemple « Travail » ou « Personnel ») et cliquez sur **Ajouter et se connecter**.
4. La boîte de dialogue de connexion s’ouvre pour le nouveau compte. Connectez-vous comme décrit plus haut.

Chaque compte ajouté se connecte séparément et garde son propre historique de sessions. Vos paramètres, vos instructions, vos compétences et vos plugins sont partagés avec le compte propre au programme : les modifications s’appliquent donc aux deux. Pour Claude Code, un dossier que vous avez approuvé avec son propre compte l’est aussi avec un compte ajouté ; les règles d’autorisation propres au dossier s’appliquent donc dans ses sessions. Ses sessions reçoivent aussi les serveurs MCP que vous avez ajoutés à Claude Code, pour l’ensemble de votre travail et pour le dossier ; un serveur auquel vous vous connectez dans le navigateur exige encore cette connexion pour chaque compte. Deux comptes du même agent ne peuvent pas porter le même nom.

Un compte Grok Build ajouté dispose de son propre dossier, avec sa connexion et l’historique de sessions propre à Grok. Il partage les paramètres propres à Grok Build : sa configuration, ses règles (`AGENTS.md`), ses compétences, ses plugins et ses connexions MCP.

Chaque compte ajouté a sa propre ligne, avec **Se connecter** ou **Changer de compte** ; son menu **⋯** contient **Se déconnecter**, **Renommer** et **Retirer** :

- **Renommer** demande un nouveau nom.
- **Se déconnecter** déconnecte le compte. Une session qui s’exécute avec lui passe à un autre compte à votre prochain message (si **Changer de compte à une limite** est activé), ou ne peut pas fonctionner tant que le compte ne s’est pas reconnecté.
- **Retirer** retire le compte de l’app. Ses sessions disparaissent de la liste, mais leur historique reste sur le disque, sauf si vous cochez aussi **Supprimer aussi sa connexion et l’historique de ses sessions**. Vous ne pouvez pas retirer un compte tant que des sessions s’exécutent avec lui : arrêtez-les d’abord.

La [page Utilisation](/usage) affiche une carte pour chaque compte Claude Code, Codex ou Grok Build ajouté, avec ses propres limites.

## Choisir le compte avec lequel une session s’exécute

Lorsque l’agent que vous avez choisi a au moins deux comptes entre lesquels choisir, les **Options** de la page de démarrage affichent une ligne **Compte** (le compte propre à un programme qui est déconnecté en est exclu dès que vous en avez ajouté un autre). Cliquez dessus :

- **Automatique** (« Celui qui a le plus d’utilisation restante ») est la première ligne et le choix par défaut. Hydor démarre chaque session avec un compte connecté qui a encore de l’utilisation pour son modèle, le moins utilisé d’abord. Les sessions en cours comptent un peu, de sorte que les sessions que vous démarrez ensemble sont réparties entre vos comptes. Les comptes avec un forfait passent en premier, puis les forfaits gratuits, puis les comptes sans limite de forfait (facturés à l’usage). Un compte déconnecté n’est jamais utilisé, ni celui dont l’offre a refusé le modèle. Lorsque tous les comptes sont à leur limite, la session démarre avec celui qui se réinitialise en premier (une session Claude Code peut continuer avec du crédit d’API à la place, voir ci-dessous).
- Chaque compte a une ligne sous son nom : la part de son utilisation consommée (« 49 % utilisé »), « À sa limite · se réinitialise dans 2 jours », « Aucune limite de forfait », ou « Non connecté » (vous ne pouvez pas choisir celui-là). Le compte propre à un programme est nommé par son e-mail, ou « Compte propre de Claude Code » tant que son e-mail n’est pas connu ; les autres portent les noms que vous leur avez donnés.
- **Gérer les comptes** ouvre Paramètres → Agents → Comptes.

Choisissez un compte et les nouvelles sessions de cet agent démarrent avec lui, tant qu’il peut les accepter ; la page de démarrage le mémorise, de la même façon partout. Lorsqu’il est déconnecté ou épuisé, un autre prend le relais (si **Changer de compte à une limite** est activé, ci-dessous). Si ce paramètre est désactivé, il n’y a pas d’option **Automatique** : une session démarre avec le compte que vous avez choisi, sinon avec le premier qui est connecté, et y reste.

Les sous-agents Hydor sont eux aussi en Automatique, de même que le travail qui démarre de lui-même, comme les tâches planifiées. Lorsque vous avez choisi un compte pour une session, les sous-agents Hydor qu’elle démarre d’elle-même sur son propre programme s’exécutent avec ce compte.

Dès que son agent a au moins deux comptes, une session affiche le nom de son compte, avec une icône de personne, en haut de la session. Si ce compte atteint une limite d’utilisation, l’avis de limite au-dessus de la zone de message concerne ce compte. Sur la page de démarrage, en Automatique, l’avis ne s’affiche que lorsque tous les comptes connectés sont à leur limite, et concerne celui qui revient en premier ; les comptes déconnectés ne comptent pas.

Pour déplacer vous-même une session vers un autre compte, cliquez sur la pastille **Compte** de la session et choisissez-en un (elle liste les comptes, sans Automatique). Cela fonctionne pour les sessions Claude Code, Codex et Grok Build, et prend effet à partir de votre prochain message. L’historique Grok d’une session Grok Build la suit ; si Grok ne peut pas la rouvrir avec l’autre compte, elle y repart de zéro, avec une note.

## Utiliser tous vos comptes : changer à une limite

Avec au moins deux comptes pour le même agent, l’app les utilise tous : les nouvelles sessions démarrent sur un compte qui a encore de l’utilisation disponible, et lorsqu’un compte n’en a plus, votre travail se poursuit avec un autre. Ouvrez [Paramètres → Agents → Comptes](/settings?s=accounts&find=Switch%20accounts%20at%20a%20limit) et trouvez **Changer de compte à une limite**, dans le groupe **À une limite d’utilisation** sous **Comptes**, qui apparaît dès que vous avez ajouté un compte, y compris Grok Build (son (i) indique que les nouvelles sessions démarrent sur le compte qui a le plus d’utilisation disponible, et que lorsque le compte d’une session n’a plus d’utilisation disponible ou est déconnecté, la session passe à un autre compte de cet agent qui en a encore et continue). Il est activé dès le départ, et il fonctionne même lorsqu’aucun navigateur n’est ouvert. Désactivez-le à cet endroit si vous préférez choisir le compte vous-même : il n’y a alors plus d’**Automatique**, et aucune session ne change de compte d’elle-même.

- Lorsqu’un tour s’arrête parce que le compte de la session a atteint sa limite d’utilisation, l’app choisit un autre compte connecté du même agent qui a encore de l’utilisation (le moins utilisé), y déplace la session avec tout son historique, et envoie « … reached its usage limit, so this session now runs on …. Continue where you left off. » Une courte note en bas de l’écran indique vers quel compte la session a été déplacée.
- Les sous-agents qu’une session Claude Code exécute en arrière-plan continuent aussi. Ceux qui travaillent encore lorsque la limite est atteinte s’arrêtent à leur étape suivante, leur travail étant gardé, et l’app les attend (deux minutes au maximum) avant de déplacer la session. Le message les nomme alors, et l’agent reprend chacun là où il s’était arrêté. Si seuls les sous-agents atteignent une limite (une limite propre à leur modèle, par exemple), la session est déplacée une fois son tour terminé et lorsqu’aucun d’eux ne travaille plus.
- Les sous-agents Hydor (les sessions qu’un agent démarre pour effectuer une partie de son travail) sont des sessions à part entière : chacun se déplace donc de lui-même lorsqu’une limite arrête son tour. L’agent qui l’a démarré apprend qu’il continue, et non qu’il a échoué, et reçoit sa réponse lorsqu’il a terminé.
- Tous les comptes d’un programme comptent, le sien et ceux que vous avez ajoutés. Les comptes Claude Code prennent le relais des comptes Claude Code, Codex de Codex, Grok Build de Grok Build. Antigravity CLI n’a pas d’autre compte vers lequel basculer : cela ne s’applique donc jamais à lui (voir [Antigravity CLI](#antigravity-cli)).
- Un compte Grok Build est à sa limite lorsque l’utilisation de son offre pour la période (une semaine, en règle générale) est épuisée et qu’il n’a plus ni crédits prépayés ni paiement à l’usage. La session passe alors à un autre compte Grok connecté qui a encore de l’utilisation (le moins utilisé) et continue avec « … reached its usage limit, so this session now runs on … ». Une courte limite de débit (une rafale de requêtes) ne déplace rien : elle passe d’elle-même. L’avis de limite au-dessus de la zone de message s’affiche aussi pour les sessions Grok.
- Un objectif piloté par l’app appartient à l’app : il continue donc sur le nouveau compte. Un objectif saisi sous la forme `/goal` dans Codex suit la session et continue.
- Ce qui compte, c’est l’utilisation restante pour le modèle de la session. Une limite propre à un seul modèle, comme une limite hebdomadaire pour Fable, ne retient que les sessions sur ce modèle : une session sur Sonnet ou Opus passe quand même sur un compte qui n’a épuisé que sa part de Fable. Un compte dont l’abonnement n’inclut pas le modèle de la session est ignoré pour elle (Claude Code indique alors que le modèle « requires usage credits », comme Fable avec un abonnement Pro) : la session passe sur un compte dont l’abonnement inclut le modèle, ou attend que le premier d’entre eux soit réinitialisé, et la note indique « L’abonnement de … n’inclut pas … ».
- Si Claude Code interrompt votre demande à cause d’un problème de facturation de l’abonnement (il ne peut pas utiliser l’abonnement du compte, généralement parce qu’un paiement est en retard), le tour est marqué comme ayant échoué, et ce compte est ensuite ignoré, y compris après un redémarrage : aucune session ne bascule vers lui et aucune ne démarre dessus. Il est de nouveau utilisé dès que son utilisation affiche de nouveau les limites de son forfait (après paiement ou renouvellement), dès qu’un tour y aboutit, ou quand vous vous y reconnectez ou le choisissez pour une session ; sinon, il est réessayé au bout d’un jour au plus. Si **Changer de compte à une limite** est activé, Hydor reprend votre dernière demande sur un autre compte connecté dont l’abonnement Claude affiche un quota disponible pour ce modèle. Quand aucun n’en a, la session continue d’elle-même sur le premier compte redevenu disponible, si **Reprendre après les limites d’utilisation** est activé, et son avis indique quand ; l’agent qui a lancé un sous-agent Hydor apprend que celui-ci continue, et non qu’il a échoué. Si Hydor ne peut pas changer de compte, l’erreur de facturation reste visible dans la session.
- Lorsque tous les comptes sont à leur limite, rien n’est déplacé (sauf si **Utiliser le crédit d’API à une limite** est activé, voir ci-dessous, pour Claude Code). Lorsque **Reprendre après les limites d’utilisation** est activé, la session continue à la réinitialisation du premier compte, avec ce compte. L’avis de limite sur la page de démarrage nomme alors ce compte et le moment de sa réinitialisation (« Work se réinitialise en premier, dans 3 h 36 min »). Cela vaut aussi pour les sessions Grok Build. Plus de détails dans [Utilisation, limites et coûts](/guide/usage#continue-sessions-automatically-after-a-limit).
- Juste après la réinitialisation de la limite d’un compte, l’app relit son utilisation avant de décider où va une session en attente ; la session y passe donc tout de suite, au lieu d’être renvoyée vers le compte dont elle est encore à la limite.
- Les sessions qui se déplacent d’elles-mêmes passent une à une : quand un compte a de nouveau de l’utilisation alors que plusieurs sessions attendent, chacune ne passe qu’une fois que l’utilisation de ce compte montre ce qu’a consommé la précédente. Une fois que les sessions qui y sont passées ont utilisé environ la moitié de la marge qu’avait le compte à l’arrivée de la première, il n’en accepte plus tant qu’elles travaillent, afin qu’elles aient de la place pour continuer. Les autres attendent le compte suivant qui se libère, et leur avis indique pourquoi (« Il reste de l’utilisation sur Work 3, gardée pour les 4 sessions qui y ont été déplacées. »). Un message que vous envoyez à une session en attente, ou une nouvelle session que vous lancez, n’est jamais retenu pour cela.
- Si une session ne peut pas être déplacée, une courte note en bas de l’écran indique pourquoi, et la session reste sur son compte : avec **Reprendre après les limites d’utilisation** activé, elle reprend lorsque ce compte est réinitialisé. Une copie de l’historique de la session qu’un déplacement précédent a laissée dans l’autre compte n’empêche pas le déplacement : l’historique remplace cette copie, et ce qui diffère dans la copie va dans la **Corbeille** de la page Fichiers.
- Une nouvelle session sur un compte que vous avez choisi qui est à sa limite ou déconnecté démarre plutôt sur un compte qui a encore de l’utilisation (quand aucun n’en a plus, sur celui qui se réinitialise en premier, afin que son avis indique quand elle reprend là-bas). Un message que vous envoyez à une session dont le compte est à sa limite ou déconnecté déplace d’abord la session, afin que le message ne soit pas rejeté ; un fork fait de même. Avec votre message, l’agent apprend qu’il s’exécute désormais avec un compte qui a encore de l’utilisation, de sorte qu’il n’attend pas la réinitialisation de l’ancien compte, et lesquels de ses sous-agents peuvent continuer.
- Les sessions ouvertes dans VS Code ou dans un terminal restent sur leur compte.
- Les réinitialisations de limite (crédits de réinitialisation de Codex, octrois de réinitialisation de Claude) et le crédit d’API restent réservés à Claude Code et à Codex.
- Les questions rapides de l’app à Claude Code ou à Codex (le modèle d’appoint sur **Automatique**, les étapes rapides de modèle d’une app, les messages de commit, les descriptions de pull request, les suggestions de commandes) sont posées d’abord à vos comptes connectés qui ont encore de l’utilisation, puis passent au suivant lorsque l’un ne peut pas répondre. Lorsque ni Claude Code ni Codex ne peuvent répondre, l’un de vos modèles Custom prend le relais (voir [Lorsqu’un compte est déconnecté](#when-an-account-is-signed-out)).

## Quand un compte est déconnecté

Un compte Claude Code, Codex ou Grok Build peut se retrouver déconnecté : sa connexion a pris fin ou a été révoquée, et le programme affiche « Not logged in · Please run /login » ou « 401 Unauthorized ». Hydor le lit auprès du programme lui-même (son état et son utilisation), il le sait donc avant qu’un message ne soit rejeté. Un compte déconnecté est ignoré jusqu’à ce qu’il soit reconnecté, ici ou dans un terminal (l’app le remarque en quelques minutes tant qu’elle est ouverte). Une connexion révoquée peut encore sembler active pour le programme : lorsqu’elle est refusée, le compte est ignoré pendant 15 minutes, puis réessayé. L’app le contourne quand elle le peut, et ne vous demande de vous reconnecter que lorsque rien d’autre ne pouvait faire le travail. (Pour un Claude Code ou un Codex auquel vous ne vous êtes jamais connecté ici, elle vous demande de vous connecter, et non de vous « reconnecter », et Hydor ne démarre ni ses sessions ni ses sous-agents Hydor : il en donne plutôt la raison.)

**Sessions Grok Build et Antigravity CLI.** Quand l’une d’elles est refusée à cause de sa connexion au milieu d’un tour, la session s’arrête, et une bannière au-dessus de sa zone de message indique « <compte> est déconnecté » avec un bouton **Se connecter** ; une fois que vous êtes connecté, elle continue d’elle-même. Une session Antigravity CLI ne le fait que si vous avez terminé la connexion vous-même, dans la boîte de dialogue de l’invitation ou dans les Paramètres ; quand Hydor ne fait que remarquer une connexion, l’invitation disparaît et la session indique « Antigravity CLI fonctionne à nouveau. Envoyez un message pour continuer. », car Hydor n’envoie à Antigravity CLI aucun message que vous n’avez pas envoyé. Antigravity CLI n’a pas d’autre compte vers lequel basculer, et sa ligne dans Comptes le montre comme déconnecté ; une session Grok Build peut aussi passer sur un autre compte connecté avec votre message suivant, si **Changer de compte à une limite** est activé. Si vous démarrez une session alors que son compte est déconnecté, la page de la nouvelle session indique « Antigravity CLI n’est pas connecté. Connectez-vous et la session démarrera. » (ou Grok Build) et ouvre la même connexion ; une fois celle-ci terminée, la session démarre. Si vous fermez plutôt la connexion, votre message attend dans la zone de la page d’accueil.

- **Vos sessions.** Lorsque le compte d’une session est déconnecté, et que [Changer de compte à une limite](/settings?s=accounts&find=Switch%20accounts%20at%20a%20limit) est activé (c’est le cas dès le départ), la session passe, avec tout son historique, sur un autre compte connecté du même agent qui a encore de l’utilisation disponible. Un message que vous envoyez, ou un fork, la fait d’abord passer, pour qu’il ne soit pas refusé ; après un tour de Claude Code ou de Codex qui a été refusé, la session passe et se poursuit là-bas. Une courte note en bas de l’écran indique « <session> : <compte> est déconnecté, la session continue donc sur <autre compte> », et l’agent reçoit le message « … est déconnecté, cette session s’exécute donc maintenant sur …. Reprenez là où vous vous étiez arrêté. »
- **Quand une session ne peut pas changer de compte.** Si **Changer de compte à une limite** est désactivé, ou si aucun autre compte de cet agent n’a d’utilisation disponible, la session s’arrête. Une bannière au-dessus de sa zone de message indique « <compte> est déconnecté » et « Cette session continue dès que vous vous reconnectez. », avec un bouton **Se connecter**. Une fois que vous êtes reconnecté, ici ou dans un terminal, la session continue d’elle-même, et l’agent reçoit le message « Reconnecté. Reprenez là où vous vous étiez arrêté. »
- **Travail en arrière-plan.** Les petites tâches du [modèle d’appoint](/settings?s=models&find=Helper%20model) réglé sur **Automatique** (titres de session, notes de mémoire, raccourcissement de [votre profil](/guide/memory#your-profile), étapes rapides de modèle d’une app, messages de commit, descriptions de pull request…) ignorent un compte déconnecté. Les comptes connectés de Claude Code sont sollicités en premier, ceux qui ont encore de l’utilisation avant ceux à une limite, puis ceux de Codex de la même façon. Un programme auquel vous n’êtes pas connecté n’est pas démarré du tout. Lorsque ni Claude Code ni Codex ne peuvent répondre (déconnectés, à une limite ou non installés), l’un de vos modèles **Custom** fait le travail : celui que le niveau **Rapide** de Custom désigne dans [Paramètres → Agents → Modèles → Niveaux](/settings?s=models&find=Tiers) (puis **Standard**, et pour les rares tâches plus lourdes **Meilleur**, puis **Max**), ou à défaut le modèle le moins cher que vous avez ajouté (un modèle sur cet ordinateur compte comme gratuit). Les modèles d’un forfait Grok lié comptent aussi : ils répondent via Grok Build, un autre programme que ces deux-là, de sorte qu’avec seulement un forfait Grok lié, ce travail s’exécute dessus. Au plus deux sont essayés. Son coût est compté comme l’utilisation de n’importe quel modèle Custom.
- **L’invitation à se connecter.** Uniquement lorsque rien n’a pu faire le travail et qu’un compte était déconnecté, une carte s’affiche sur toutes les pages, en bas à droite (au-dessus de la zone de message sur un téléphone). Son titre est « Reconnectez-vous à Claude Code » (ou à Codex, à Grok Build ou à Antigravity CLI ; « Connectez-vous à Claude Code » quand vous ne vous y êtes jamais connecté ici), et dessous « <compte> est déconnecté. » (le nom ou l’e-mail du compte, ou « le compte propre de Claude Code »), puis la raison de la demande : « Le travail en arrière-plan en a besoin (raccourcissement de votre profil), et aucun autre compte ni modèle Custom n’a pu le faire. » ou, pour une session qu’elle a arrêtée, « … continue dès que vous vous reconnectez. » **Se connecter** ouvre la même boîte de dialogue de connexion que [Paramètres → Agents → Comptes](/settings?s=accounts). **Pas maintenant** masque la carte pendant une heure ; une session qui s’arrête à cause de cela fait réapparaître la carte, et la bannière dans cette session reste en place. Tant qu’une session qu’elle a arrêtée est à l’écran, c’est la bannière au-dessus de sa zone de message qui demande, et la carte s’efface pour ne pas la couvrir. Au plus deux cartes s’affichent en même temps, puis « +N de plus » vous mène à Paramètres → Agents → Comptes. Une carte disparaît dès que le compte est reconnecté, depuis la carte, depuis les Paramètres ou dans un terminal (l’app le remarque en quelques minutes tant qu’elle est ouverte). Une connexion à Antigravity CLI faite dans un terminal n’est pas remarquée ainsi : utilisez **Se connecter** sur la carte. Elle disparaît aussi dès que le travail en arrière-plan est de nouveau effectué d’une autre façon (un autre compte ou un modèle Custom répond). Lorsque Claude Code et Codex sont tous deux déconnectés, seul Claude Code, qui répond en premier, fait l’objet de la demande.

Votre profil l’indique aussi : lorsque son raccourcissement a échoué parce qu’un compte est déconnecté, la raison sous le profil le dit (« Votre compte Claude Code “Work” est déconnecté, et aucun autre compte ni modèle Custom n’a pu faire ce travail : reconnectez-vous (Paramètres → Agents → Comptes). », ou « Claude Code est déconnecté, et aucun autre compte ni modèle Custom n’a pu faire ce travail : … » pour le compte propre du programme tant que son e-mail n’est pas connu) et la carte apparaît.

**Quand Google vous demande de vérifier le compte.** Google peut l’exiger avant qu’Antigravity CLI fonctionne à nouveau. Ses sessions s’ouvrent toujours, mais un message ne reçoit en retour que « Verification Required ». Hydor lit alors une fois l’utilisation de votre offre avec Antigravity CLI, d’où vient la page de Google, et vous le demande dans la session : une bannière au-dessus de sa zone de message indique « Google vous demande de vérifier ce compte avant de pouvoir utiliser à nouveau Antigravity CLI. » et « Cette session reprendra une fois que vous l’aurez fait. », avec **Vérifier votre compte**, qui ouvre la page de Google, et **Vérifier à nouveau**. Sur les autres pages, une carte dit la même chose, avec en plus **Pas maintenant**. Une fois le compte vérifié, appuyez sur **Vérifier à nouveau** dans l’invitation : quand Antigravity CLI fonctionne à nouveau, l’invitation disparaît, la session continue aussitôt, et l’agent reçoit le message « Account verified. Continue where you left off. » Une vérification faite ailleurs (ouvrir la [page Utilisation](/usage), son **Actualiser** ou le **Vérifier à nouveau** de sa carte) retire seulement l’invitation, et la session indique « Antigravity CLI fonctionne à nouveau. Envoyez un message pour continuer. » Tant que Google le demande encore, une note indique « Google vous demande toujours de vérifier ce compte ». Une nouvelle connexion, avec un autre compte par exemple, retire aussi l’invitation, et la session continue.

## Utiliser le crédit d’API quand tous les comptes sont à leur limite

Si vous avez une clé d’API Anthropic (depuis [console.anthropic.com](https://console.anthropic.com) → API keys), vos sessions Claude Code peuvent continuer avec elle lorsque tous les comptes Claude Code ont atteint leur limite d’utilisation, au lieu de s’arrêter. Cela coûte de l’argent : la session est facturée par Anthropic aux tarifs de l’API tant qu’elle fonctionne ainsi, sans être couverte par votre abonnement.

1. Ouvrez [Paramètres → Agents → Comptes](/settings?s=accounts&find=Use%20API%20credit%20at%20a%20limit). Sur la ligne d’un compte Claude Code dans **Comptes** (le compte propre du programme, ou un compte que vous avez ajouté), cliquez sur **⋯** puis sur **Ajouter une clé d’API…**.
2. Collez la clé dans **Clé d’API Anthropic** et cliquez sur **Enregistrer la clé**. L’app la vérifie auprès d’Anthropic et la conserve chiffrée sur cet ordinateur. La ligne affiche alors une étiquette **Crédit API**. **Modifier la clé d’API…** la remplace et **Retirer la clé d’API** la supprime.
3. Activez **Utiliser le crédit d’API à une limite**, dans le groupe **À une limite d’utilisation** (son (i) explique que, lorsque tous les comptes Claude Code ont atteint leur limite d’utilisation, les sessions continuent en étant facturées sur la clé d’API Anthropic d’un compte au lieu de s’arrêter, et que ce réglage est désactivé tant que vous ne l’activez pas). Il apparaît dès que Claude Code est connecté ou que vous avez ajouté un compte Claude Code.

Ce qui se passe ensuite :

- Lorsque le compte d’une session Claude Code atteint sa limite d’utilisation, l’app essaie d’abord ce que fait **Changer de compte à une limite** : un autre compte qui a encore de l’utilisation disponible. Ce n’est que lorsqu’aucun n’en a plus, et que le réglage est activé, que la session continue facturée sur la clé d’API.
- La session reste sur son propre compte, son historique ne bouge donc pas. Si ce compte n’a pas de clé, la clé d’un autre compte Claude Code est utilisée.
- La session affiche une étiquette **Crédit API** à côté de son compte, en haut. Survolez-la pour voir pourquoi.
- Lorsqu’un forfait a de nouveau de l’utilisation disponible, la session y retourne à la fin de son tour suivant : sur son propre compte, ou sur un autre qui a encore de l’utilisation disponible. Vous n’avez rien à faire.
- Si l’app ne peut pas lire l’utilisation d’un compte, elle ne bascule jamais votre travail vers la facturation à l’API.
- Codex n’est pas concerné : il n’a pas de crédit API.

## Ajouter Gemini CLI, OpenCode et d’autres agents ACP

Ouvrez [Paramètres → Agents → Plus d’agents](/settings?s=agents&find=Agents%20that%20speak%20ACP).

- **Vos agents** (ils s’affichent à côté de Claude Code et de Codex quand vous démarrez une session) liste d’abord Custom, puis les agents que vous avez ajoutés. Chacun affiche une coche quand son programme est installé ici, ou une croix et « non installé ».
- **Agents compatibles ACP** (installez-en un, connectez-vous une fois dans son propre CLI, puis ajoutez-le ici) liste les agents connus que vous n’avez pas encore ajoutés : Gemini CLI, OpenCode, Qwen Code, Goose, Kimi CLI, Auggie, Grok Build, Antigravity CLI et d’autres. Les agents installés viennent en premier. Une ligne qui indique « Non installé » explique comment l’obtenir. La liste montre les premiers agents non installés ; **Tout afficher** montre les autres.

Pour en ajouter un :

1. Cliquez sur **Ajouter** à la fin de sa ligne. Le bouton ressort quand le programme est déjà installé.
2. Si l’app sait l’installer (Gemini CLI, OpenCode, Qwen Code, Auggie, Grok Build et les agents qui ont besoin d’un adaptateur ACP), elle l’installe tout de suite, en arrière-plan. Goose, Kimi CLI et les autres, vous les installez vous-même, avec la commande ou l’adresse indiquée dans leur ligne. Antigravity CLI s’installe quand vous vous y connectez.
3. Connectez-vous une fois dans le programme de l’agent : ouvrez le [Terminal](/terminal), exécutez sa commande (par exemple `gemini`) et suivez sa procédure de connexion. Si vous sautez cette étape, une session vous le dit : « Gemini CLI n’est pas connecté. Exécutez gemini une fois dans un terminal et connectez-vous là, puis réessayez. » Grok Build et Antigravity CLI font exception : ils se connectent dans [Paramètres → Agents → Comptes](/settings?s=accounts), et après **Ajouter** de l’un ou de l’autre, la note en bas de l’écran comporte un bouton **Se connecter** qui y mène.

Gemini CLI est destiné à une clé d’API Gemini ou à une licence Gemini Code Assist Standard ou Enterprise ; son préréglage ici le démarre avec `--acp`. Depuis le 18 juin 2026, il ne prend plus en charge Google AI Pro et Ultra (ni Gemini Code Assist pour les particuliers) : utilisez Antigravity CLI pour ces offres.

L’agent apparaît maintenant dans la liste **Fonctionne avec** de la page de démarrage.

Pour modifier un agent ajouté, cliquez sur **Modifier**. Pour le retirer, ouvrez son menu **⋯**, choisissez **Retirer** et confirmez : ses sessions restent listées, mais pour les poursuivre, il faudra configurer à nouveau l’agent. Custom est intégré : sa ligne indique « Intégré : modèles d’OpenRouter, d’Ollama et de vLLM, dans Paramètres → Modèles » et comporte un bouton **Modèles** à la place de Modifier et Retirer.

### Grok Build

**Grok Build** est l’agent de développement de xAI (le programme `grok`). Cliquez sur **Se connecter** dans sa ligne **Grok Build** sous [Paramètres → Agents → Comptes](/settings?s=accounts), et c’est tout (**Ajouter** dans sa ligne ici fonctionne aussi) : l’app l’installe depuis npm (`@xai-official/grok`) la première fois qu’il est nécessaire, ou utilise un exemplaire déjà présent, y compris celui de l’installateur de xAI dans `~/.grok/bin`. Il apparaît ensuite sous **Programmes d’agents** et reste à jour avec les autres. Hydor l’exécute via ACP, avec les outils de l’app, les cartes d’approbation et les modèles de Grok.

**Autorisations.** Une session propose **Demander**, **Accepter les modifications** et **Contourner** sous **Options**, comme celle de Claude Code (voir [Ce que signifie chaque mode d’autorisation](/guide/sessions#what-each-permissions-mode-means)).

Sa connexion diffère de celle des autres agents ACP : elle ne se fait pas dans le Terminal, mais dans [Paramètres → Agents → Comptes](/settings?s=accounts), où sa ligne **Grok Build** est présente dès le départ (voir [Connecter Claude Code, Codex et Grok Build](#sign-claude-code-codex-and-grok-build-in)). Vous pouvez aussi y ajouter d’autres comptes Grok.

### Antigravity CLI

**Antigravity CLI** est l’agent de développement de Google pour le terminal (le programme `agy`), et celui qui fonctionne avec votre offre Google AI. Depuis le 18 juin 2026, Gemini CLI ne prend plus en charge Google AI Pro et Ultra (ni Gemini Code Assist pour les particuliers). Gemini CLI reste utilisable avec une clé d’API Gemini ou une licence Gemini Code Assist Standard ou Enterprise.

**L’installation.** Google demande que les autres apps n’incluent ni ne modifient le programme, et qu’il soit installé avec le programme d’installation de Google. L’app est donc livrée sans lui, et lorsque `agy` n’est pas présent sur cet ordinateur, **Obtenir le lien de connexion** dans la ligne **Antigravity CLI** de [Paramètres → Agents → Comptes](/settings?s=accounts) lance d’abord le programme d’installation de Google, tel quel, en arrière-plan : « Installation préalable d’Antigravity CLI avec le programme de Google : cela prend une minute ou deux. » Il n’y a rien à ouvrir ni à saisir. Il place `agy` dans `~/.local/bin` (sous Windows dans `%LOCALAPPDATA%\agy\bin`), et fermer la boîte de dialogue le laisse se terminer. Quand il n’y arrive pas, la boîte de dialogue dit pourquoi et affiche la commande à exécuter vous-même ; **Page de Google**, dans la boîte de dialogue, en dit plus. Sa ligne dans [Paramètres → Agents → Plus d’agents](/settings?s=agents&find=Agents%20that%20speak%20ACP) affiche aussi la commande. Sur macOS et Linux, c’est :

```
curl -fsSL https://antigravity.google/cli/install.sh | bash
```

Sous Windows, dans PowerShell :

```
irm https://antigravity.google/cli/install.ps1 | iex
```

Il se met à jour tout seul, donc il ne fait pas partie des **Programmes d’agents** que l’app tient à jour.

**Se connecter.** [Paramètres → Agents → Comptes](/settings?s=accounts) affiche dès le départ une ligne **Antigravity CLI**, avec une connexion qui lui est propre (si vous vous êtes déjà connecté à `agy` dans un terminal, **Se connecter** ne fait que le lier, et une connexion terminée l’ajoute aux agents avec lesquels vous pouvez démarrer une session) :

1. Cliquez sur **Se connecter**, puis sur **Obtenir le lien de connexion**. Si Antigravity CLI n’est pas encore installé, cela prend d’abord une minute ou deux.
2. Cliquez sur **1. Ouvrez ce lien** : c’est la page de connexion de Google. Connectez-vous avec votre compte Google, un compte personnel avec Google AI Pro, Ultra, Plus ou l’offre gratuite d’Antigravity. La page affiche alors un code.
3. Collez le code dans **2. Collez le code affiché par la page** (ou l’adresse complète de la page sur laquelle vous arrivez) et cliquez sur **Terminer la connexion**.

La ligne affiche ensuite l’adresse e-mail, ainsi que l’offre (Google AI Pro, par exemple) une fois qu’une session a été ouverte. **Se déconnecter**, dans le menu **⋯** de la ligne, déconnecte Antigravity CLI sur cet ordinateur, pour tous les programmes qui l’utilisent. Dans l’app de terminal, `hydor accounts sign-in antigravity` effectue la même connexion. Si vous démarrez une session alors qu’il est déconnecté, la page de la nouvelle session propose la connexion et démarre la session une fois celle-ci terminée ; s’il est déconnecté au milieu d’une session, elle vous demande de vous connecter sur place. Google peut aussi vous demander de vérifier le compte avant que le programme fonctionne à nouveau (voir [Quand un compte est déconnecté](#when-an-account-is-signed-out)).

**Modèles et effort.** Sur la page de démarrage et dans une session, **Modèle** liste les modèles propres à Antigravity CLI (les modèles Gemini 4, les modèles Claude et d’autres selon votre offre) et **Effort** (dans **Options** sur la page de démarrage) les niveaux de réflexion de celui que vous avez choisi, comme low, medium, high et xhigh. Les Orchestrators de Google (un modèle qui planifie, associé à Hydrogen qui fait le travail) sont absents du menu : les [niveaux](#tiers-a-model-for-each-kind-of-job) s’en chargent avec des sous-agents que vous pouvez voir, ouvrir et arrêter. Une session qui tourne sur l’un d’eux le garde. **Autorisations** propose **Demander**, **Accepter les modifications**, **Auto**, **Planifier** et **Contourner**, comme pour Claude Code : en **Contourner**, il ne demande jamais (voir [Ce que signifie chaque mode d’autorisation](/guide/sessions#what-each-permissions-mode-means)). Ses cartes d’approbation fonctionnent comme pour les autres agents ACP, et les outils de l’app (recherche, pages, sous-agents) s’exécutent sans demander, comme dans Claude Code et Codex. Antigravity CLI ne montre à son modèle qu’une partie d’une longue liste d’outils : Hydor lui donne donc directement les principaux (dont les sous-agents, la recherche web, le navigateur et l’utilisation de l’ordinateur) et un de plus, `call_tool`, qui atteint tous les autres.

**Automatique et sous-agents.** **Modèle** s’ouvre sur **Automatique**, comme pour Claude Code et Codex : une session que vous démarrez réfléchit avec Meilleur (Gemini 4 Neon en high au départ), confie des parties bien délimitées à des sous-agents Hydor sur Standard (Gemini 4 Neon en medium) et Rapide (Gemini 4 Hydrogen en low), et peut passer d’elle-même sur Max (Gemini 4 Carbon en high). Ses sous-agents fonctionnent aussi sur Antigravity CLI, avec votre forfait et dans le mode d’autorisation de la session : ils vous demandent avant les commandes quand elle le fait, et jamais en **Contourner**. Leurs réponses lui reviennent d’elles-mêmes. Quand la limite du forfait l’a arrêtée, ils attendent dans la file au-dessus de la zone de message jusqu’à ce que vous appuyiez sur **Reprendre**.

**Ce que les conditions de Google impliquent ici.** Depuis le 30 novembre 2026, les [conditions de Google](https://antigravity.google/terms) (point 6) autorisent l’exécution d’Antigravity CLI non modifié dans l’interface d’une autre app (via ACP, comme le fait Hydor), comme sous-agent d’un autre agent, et sans interface. Elles n’autorisent pas sa connexion dans d’autres logiciels, le programme comme simple modèle derrière un autre agent, ni le partage ou la mise en commun d’un forfait entre personnes : Google peut alors suspendre l’accès à Antigravity (vous pouvez faire appel, et le compte Google n’est pas affecté). Une fois configuré, l’app indique sous sa ligne : « Google autorise Antigravity CLI dans les sessions d’autres apps et comme sous-agent. Hydor le limite aux sessions que vous démarrez et à leurs sous-agents, avec une seule connexion : pas de planifications, rien d’autre qui démarre de lui-même. » Dans Hydor, cela signifie :

- **Une seule connexion.** Google ne prend pas en charge le changement de compte, donc vous ne pouvez pas ajouter d’autres comptes Antigravity CLI : **Ajouter un compte** ne le propose pas, et **Changer de compte à une limite** ne s’applique jamais à lui.
- **Les sessions que vous démarrez et leurs sous-agents.** La page de démarrage, l’app de terminal, une app de messagerie (Telegram et autres) et la voix en Mains libres peuvent en démarrer une, et il peut être un autre modèle d’un match d’[arène](/guide/research#compare-models-in-the-arena) que vous lancez. Une session Antigravity CLI dirige ses propres sous-agents ; une session sur un autre programme ne lui confie une partie que quand vous le demandez par son nom (« fais relire ça par Antigravity CLI »). Une tâche planifiée, une exécution d’une [app](/guide/apps) ou tout ce qui démarre de lui-même est refusé : « Antigravity CLI fonctionne dans les sessions que vous démarrez et comme sous-agent dans celles-ci, mais pas dans les tâches qui démarrent d’elles-mêmes (planifications, apps) : Hydor limite votre forfait Google AI à ce que prévoient les conditions de Google. Choisissez un autre agent pour cela. »
- **Aucun message de l’app elle-même, sauf pour le travail de ses sous-agents.** Ce que l’agent d’une session y a demandé est envoyé de lui-même : la consigne et les messages que reçoivent ses sous-agents, les réponses qu’ils renvoient, et l’avis que des exécutions qu’il a lancées dans Expériences sont terminées, pour qu’il reprenne ce qu’il attendait. Les conditions de Google citent comme autorisées à la fois les apps via ACP et les sous-agents ; avant d’être réécrites, le personnel de Google avait jugé de telles réponses hors limites sur un forfait personnel ([leur réponse sur GitHub](https://github.com/google-antigravity/antigravity-cli/issues/1993), 30 novembre 2026). Si vous préférez ne pas les avoir, désactivez **Diriger avec des sous-agents** dans [Paramètres → Modèles → Niveaux](/settings?s=models&find=Lead%20with%20subagents) : ses sessions travaillent alors seules, sauf si vous demandez des sous-agents. Ce que l’app enverrait d’autre (la réponse d’une app, un rappel) apparaît dans la session sous forme de note : « Non envoyé : Hydor ne lance aucun tour de lui-même sur votre forfait Google AI, donc Antigravity CLI ne reçoit que les messages que vous envoyez, les réponses de ses sous-agents et la fin de ses exécutions dans Expériences. Pour le lui transmettre, envoyez-le vous-même : » suivi du texte. Ce que vous faites vous-même (répondre à une carte, enregistrer une clé, votre voix) lui parvient toujours.
- **Reprise après une limite.** Le seul tour qu’il fait tout seul : une session que vous avez démarrée, arrêtée par la limite de son forfait, continue après la réinitialisation comme celle de chaque agent quand **Reprendre après les limites d’utilisation** est activé (un sous-agent qui y tourne aussi), ou à l’heure que vous fixez avec **Reprendre à la réinitialisation**. Voir [Utilisation, limites et coûts](/guide/usage#what-happens-when-you-hit-a-limit).
- **Non prêté à d’autres modèles.** Ses modèles ne sont proposés ni dans Custom ni au modèle d’appoint, car les conditions n’autorisent pas son programme à servir de simple modèle derrière un autre agent.

Pour le travail sans surveillance, comme les tâches planifiées et les apps, la solution est une clé d’API Gemini avec Gemini CLI.

Son utilisation s’affiche sous forme de carte sur la [page Utilisation](/usage), avec l’adresse e-mail, l’offre et une jauge pour chaque limite, lues quand vous la regardez : voir [Lire les limites d’un abonnement](/guide/usage#read-a-plans-limits).

### Ajouter un agent de votre choix

Tout programme compatible ACP peut fonctionner ici.

1. Cliquez sur **Ajouter le vôtre**, à côté du titre **Vos agents**.
2. Remplissez les champs :
   - **Nom** : le nom affiché dans les listes, par exemple « Gemini CLI ».
   - **Commande** : le programme à démarrer, par exemple `gemini`, ou un chemin complet.
   - **Arguments** : ce qui le démarre en mode ACP, par exemple `--acp`.
   - **Environnement (facultatif, NOM=valeur par ligne)** : les réglages dont le programme a besoin, comme une variable de clé d’API.
3. Cliquez sur **Enregistrer**.

La commande doit démarrer l’agent en mode ACP, en communiquant par son entrée et sa sortie standard.

### Les agents que vous configurez dans leur propre programme

Certains agents de la liste sont des programmes que vous configurez vous-même, et quelques points diffèrent de ceux que l’app installe pour vous :

- Leur ligne dans **Plus d’agents** indique la commande ou l’adresse pour les installer. L’app n’exécute pas de script venu du web à votre place (seulement le programme d’installation de Google, quand vous vous connectez à Antigravity CLI) : installez-les vous-même, dans le [Terminal](/terminal) ou de la façon indiquée par la ligne.
- Connectez-vous une fois dans le programme de l’agent, là aussi dans le Terminal (par exemple en exécutant sa commande et en suivant sa connexion, ou en y choisissant son modèle). L’app le démarre ensuite. Il garde ses propres sessions et sa propre mémoire dans son propre dossier, et ses cartes d’approbation sont celles qu’il propose.
- L’un d’eux se connecte à une passerelle qui lui est propre : configurez-la d’abord, avec la commande de configuration de l’agent, et laissez la passerelle active.
- Quand un agent ne parle pas ACP lui-même, il a besoin d’un adaptateur ACP. L’app installe l’adaptateur en même temps que l’agent, tous deux avec npm dans son propre dossier, sans exécuter leurs scripts d’installation. Un agent que vous avez installé vous-même est utilisé lorsqu’il se trouve dans le PATH.
- Un agent qui n’accepte aucun serveur MCP fonctionne avec ses seuls outils : les outils de l’app (pages, recherche…) ne lui parviennent pas, et la session le signale à son démarrage. Il reçoit tout de même les consignes de l’app, les notes de Mémoire et les compétences avec le premier message.

### Ce que les agents ACP peuvent et ne peuvent pas faire ici

L’app ouvre une session dans le dossier que vous choisissez, affiche les messages et les étapes de l’agent, et vous demande votre avis chaque fois que l’agent demande une autorisation. Certaines choses fonctionnent différemment de Claude Code et de Codex :

- Les messages envoyés pendant qu’il travaille — ainsi que **Envoyer maintenant** sur un message en file d’attente — rejoignent le tour en cours : Custom, Antigravity CLI, Grok Build et Hermes orientent le tour en place sans l’annuler, et les agents qui n’autorisent qu’une demande à la fois arrêtent l’étape en cours et continuent aussitôt avec votre message.
- Un agent qui ne peut pas rouvrir d’anciennes sessions repart de zéro quand vous en poursuivez une, sans la conversation qui précède. La session le signale. Il en va de même quand un agent pouvait rouvrir une session avant mais ne le peut plus : il continue de zéro, avec une note, au lieu d’échouer.
- Les images que vous joignez ne lui parviennent que s’il accepte les images.
- Les forks et les transferts ne sont pas disponibles (Custom a des forks). Les objectifs le sont : la boucle propre à l’app les pilote pour tous les agents.
- Antigravity CLI ne fonctionne que dans les sessions que vous démarrez et comme sous-agent, avec une seule connexion (voir [Antigravity CLI](#antigravity-cli)).
- Les outils de l’app (pages, recherche, Mémoire…) parviennent à un agent comme un serveur MCP : par adresse quand l’agent l’accepte, sinon par un petit programme que l’app démarre pour lui. Un agent qui les nomme comme l’app les connaît (Grok Build et Antigravity CLI le font) les utilise sans demander. Un agent qui n’en accepte aucun fonctionne avec ses seuls outils, mais reçoit tout de même les consignes, les notes de Mémoire et les compétences.

## Vérifier que vos agents fonctionnent comme Hydor s’y attend

Les programmes d’agents se mettent souvent à jour, et une mise à jour peut retirer quelque chose sur quoi Hydor s’appuie (demander avant d’écrire un fichier, lire une image, reprendre une session) ou ajouter quelque chose que Hydor n’utilise pas encore. [Paramètres → Agents → Vérifier les agents](/settings?s=agentchecks) fait passer chaque programme d’agent installé ici par les mêmes vérifications courtes et marque chaque endroit où l’un diffère de ce que Hydor attend de lui.

Chaque programme passe ces vérifications dans une copie de test de Hydor qui lui est propre, où ne se trouvent ni vos sessions, ni vos projets, ni votre mémoire, avec son modèle le moins cher et au plus faible effort. Custom tourne sur le modèle que vous avez choisi pour son niveau Quick lorsque ce modèle vient de votre forfait Claude ou Codex. Ses modèles qui demandent une clé ne sont pas essayés, car les vérifications ne copient jamais vos clés ; la ligne le dit :

- **Démarre et répond** : il démarre une session et répond à un court message.
- **Outil de Hydor** : il utilise l’un des outils propres à Hydor et indique ce qu’il a renvoyé.
- **Demande une approbation** : il demande avant d’écrire un fichier, et l’écrit une fois que vous autorisez. La session est d’abord mise dans le mode qui demande, et la vérification attend que la session le confirme ; si ce mode ne peut pas être réglé, la vérification n’est pas tentée et ne compte pas comme un échec. Le message lui dit de demander l’approbation quand il en a besoin ; un programme dont le modèle ne demande ni n’écrit (il renonce) n’est pas essayé non plus, et ce n’est pas un écart avec ce que Hydor attend.
- **Respecte un refus** : il laisse le fichier non écrit quand vous dites non, et continue. Elle s’exécute dans le même mode.
- **Lit une image** : il regarde une petite image et en nomme la couleur.
- **S’arrête en plein tour** : il interrompt une longue réponse sur demande et accepte le message suivant.
- **Reprend après un redémarrage** : après le redémarrage de Hydor et du programme, il sait encore ce qu’on lui a dit. La vérification attend d’abord que la session montre de nouveau sa conversation précédente, et ne lit que la réponse à son propre message.
- **Forks** : une copie de la conversation connaît ce qui précède. Si la copie ne donne pas d’abord le mot de code, on le lui demande une fois de plus.
- **Indique l’utilisation** : il dit ce que ses tours ont consommé.
- **Change de modèle** et **Change d’effort** : il passe à un autre modèle, ou à un autre effort, au milieu d’une session et répond toujours.

Chacune est jugée sur ce qui s’est passé, jamais sur ce que le programme dit de lui-même : le fichier est là ou non, la réponse nomme la couleur, l’outil apparaît dans la conversation.

### Voir ce que coûte une exécution, puis la lancer

1. Ouvrez [Paramètres → Agents → Vérifier les agents](/settings?s=agentchecks). **Ce que coûte cette exécution, avant son démarrage** montre combien d’appels au modèle elle fait, les tokens qu’elle lit et écrit, à peu près ce que cela représente aux tarifs de l’API, et la durée maximale qu’elle peut prendre (une exécution dure quelques minutes). Les tokens lus comprennent ceux du cache : chaque appel relit les instructions propres au programme et les outils de Hydor, d’où un chiffre élevé. Lorsqu’un programme a déjà été vérifié, les chiffres sont ce que sa dernière exécution a réellement utilisé. Claude Code, Codex, Grok Build et Antigravity CLI utilisent leurs forfaits : pour eux, les dollars correspondent à ce que coûteraient les mêmes tokens aux tarifs de l’API.
2. Décochez un programme pour le laisser hors de l’exécution ; les chiffres suivent.
3. Cliquez sur **Exécuter les vérifications**. La page indique à quel programme et à quelle vérification elle en est. **Arrêter** met fin à l’exécution et à tous les programmes qu’elle a démarrés. Rien de l’exécution ne reste dans vos sessions ni dans les historiques propres aux programmes : Hydor laisse les sessions d’une vérification hors de votre liste pendant qu’elle tourne, et les supprime quand elle se termine ou qu’on l’arrête (sauf si vous gardez le dossier de test avec `--keep`). Hydor attend d’abord que chaque programme de l’exécution soit vraiment terminé, car un programme peut écrire son historique une dernière fois en partant ; l’exécution indique combien de fichiers et de dossiers elle a supprimés. Ce qu’une exécution interrompue a laissé est supprimé au démarrage de la suivante, et peu après le démarrage de l’application.

### Lire le résultat

**Résultat** est un tableau avec une ligne par programme et une colonne par vérification : ✓ cela fonctionne, ✗ cela ne fonctionne pas, – le programme ne peut pas le faire (ou Hydor ne le propose pas pour ce programme) et · non essayé (une vérification antérieure dont il dépend n’a pas réussi). Une cellule entourée d’un cercle diffère de ce que le code de Hydor dit de ce programme. Cliquez sur une cellule pour voir ce qui s’est passé et ce que dit Hydor. Les différences sont listées sous le tableau, chacune de l’un de trois types :

- **Ne fonctionne pas** : Hydor s’y attend, et cela n’a pas fonctionné.
- **Absent** : Hydor s’y attend, et le programme dit qu’il ne peut pas.
- **Fonctionne au-delà de ce que Hydor propose** : cela fonctionne, bien que Hydor ne le propose pas pour ce programme (un fork de Gemini CLI, par exemple).

Un programme qui n’est pas installé, pas connecté ou pas configuré le dit dans sa ligne. Après le tableau, la page indique ce que l’exécution a consommé. **Exécutions précédentes** garde les douze dernières, chacune ouverte sous forme de tableau.

### La lancer chaque semaine

Activez **Vérifier chaque semaine** pour que les vérifications s’exécutent d’elles-mêmes au **Jour et heure** que vous choisissez. Avec **Seulement après la mise à jour d’un programme** activé, une semaine où ni Hydor ni un programme n’a de nouvelle version est ignorée. Quand une exécution hebdomadaire trouve une différence que la précédente n’avait pas, ou une qui a disparu, ou un programme qui s’est mis à jour, elle dépose dans votre [Boîte de réception](/inbox) une note qui les liste, et **Ignorer** l’écarte. **Exclure** écarte les programmes que vous ne voulez pas essayer. L’exécution hebdomadaire utilise vos forfaits : elle est donc désactivée tant que vous ne l’activez pas.

## D’où viennent les modèles de Custom

Custom exécute les modèles de vos offres Claude, ChatGPT et Grok, des modèles sur cet ordinateur et des modèles dans le cloud, avec les mêmes outils, compétences et serveurs MCP que les autres agents. Choisissez Custom sur la page de démarrage, puis le modèle. Ils viennent de trois endroits :

- **Vos abonnements** : les modèles de vos offres Claude, ChatGPT et Grok, par le biais des connexions de Claude Code, de Codex et de Grok Build sur cet ordinateur. Il n’y a rien à configurer que la connexion : quand Claude Code est connecté, le menu **Modèle** de Custom propose Claude Opus, Fable, Sonnet et Haiku (toujours la version la plus récente de chacun), quand Codex est connecté avec ChatGPT, il propose les modèles que répertorie votre offre ChatGPT (par exemple GPT-6 Luna), et quand Grok Build est connecté à une offre Grok, les modèles que Grok y répertorie. Un programme sans compte connecté perd ses modèles dans le menu jusqu’à ce que vous en connectiez un, et Codex connecté avec une clé d’API au lieu de ChatGPT n’en prête aucun, pas plus que Grok Build avec une clé d’API xAI. Ils consomment l’utilisation de votre offre, et non une clé d’API ni de l’argent par token : une session Custom sur l’un d’eux affiche donc 0 $ pour ces étapes (Grok Build fait aussi un petit appel pour un titre à chaque étape, sur votre offre). Les modèles de Grok n’acceptent pas les images : elles leur sont décrites. Google n’autorise pas cela pour les offres Google AI : utilisez Antigravity CLI dans une session. Le menu **Effort** propose pour chacun les niveaux d’effort que son programme répertorie ; tant que **Par défaut** est sélectionné, c’est celui du programme qui est utilisé. Les comptes connectés du programme qui ont encore de l’utilisation sont interrogés en premier, comme pour les autres travaux ponctuels : un compte arrivé à sa limite d’utilisation ou déconnecté passe l’étape à votre compte suivant (si **Changer de compte à une limite** est activé). Les modèles de Claude Code et de Codex sont ceux de tous leurs comptes connectés réunis. Une [session confidentielle](/guide/sessions#keep-a-session-confidential) ne les utilise jamais, car ils fonctionnent sur les serveurs d’Anthropic, d’OpenAI ou de xAI. Voir [Custom](/guide/custom#what-custom-is-and-when-to-use-it) pour la façon dont ils répondent.
- **Sur cet ordinateur** : les modèles installés ici (Ollama, vLLM) et les points de terminaison de votre réseau.
- **Dans le cloud** : OpenRouter, les points de terminaison distants et les modèles cloud d’Ollama.

Vous pouvez les choisir partout où l’on peut choisir les modèles de Custom : la page de démarrage, le menu de modèle d’une session, les niveaux de Custom, le modèle d’appoint, et le modèle d’un agent ou d’une app.

[Paramètres → Agents → Modèles](/settings?s=models) réunit tout ce dont les modèles de Custom ont besoin. La page comporte sept parties, de haut en bas :

- **Modèle d’appoint** : le modèle pour les petites tâches de l’app.
- **Niveaux** : un modèle pour chaque type de tâche (voir [Niveaux : un modèle pour chaque type de tâche](#tiers-a-model-for-each-kind-of-job)).
- **Vos abonnements** : une ligne pour Claude Code, une pour Codex et une pour Grok Build, avec les modèles qu’il prête à Custom. Une ligne indique « Déconnecté : reconnectez-vous pour utiliser ces modèles » avec un lien vers **Comptes**, « Non installé sur cet ordinateur » ou, pour un Grok Build pas encore lié, « Pas encore lié : connectez-vous pour utiliser ses modèles » avec un bouton **Comptes**.
- **Sur cette machine** : ce dont dispose cet ordinateur, et les modèles installés ici.
- **Ajouter un modèle depuis Hugging Face** : rechercher, vérifier et installer des modèles ouverts.
- **OpenRouter** : des centaines de modèles avec une seule clé, en trois groupes : votre clé, les modèles que vous avez ajoutés, et une recherche pour en ajouter d’autres.
- **Environnements d’exécution et points de terminaison** : Ollama, vLLM, les autres serveurs compatibles OpenAI et un jeton Hugging Face.

Dans le menu **Modèle** de Custom, les modèles sont regroupés sous **Vos abonnements**, **Sur cet ordinateur** et **Dans le cloud**, et chaque ligne indique par où il passe : « Claude Code », « Codex », « Grok Build », « OpenRouter », « Ollama », « vLLM » ou le nom d’un point de terminaison. Survolez un modèle pour voir où il s’exécute et la quantité de texte qu’il lit d’un coup, par exemple « OpenRouter · contexte de 128K » ou « vLLM, sur cette machine · contexte de 32K · démarre à l’usage ». Les listes s’actualisent d’elles-mêmes chaque minute.

## Choisir le modèle d’appoint

Le modèle d’appoint se charge de petites tâches à côté de vos sessions, en dehors de toute conversation :

- donner un nom à chaque nouvelle session à partir de votre demande (son titre dans la barre latérale) ;
- vérifier les étapes dans le mode Auto de Custom, et juger les vérifications d’un objectif qu’un relecteur doit trouver respectées (un relecteur est un modèle qui n’a fait aucun des travaux ; dans une session confidentielle, c’est un modèle présent sur cet ordinateur) ;
- ranger la mémoire environ une fois par jour, en tirant des enseignements des conversations depuis le dernier passage, et titrer les notes de l’index avec lequel les agents démarrent ;
- répondre à une question sur une page web ouverte dans le navigateur ;
- lire les filtres (sites, dates, types de pages, langues) qu’énoncent les mots d’une recherche web, avant que Naget Search ne lance la recherche (voir [Comment les agents cherchent sur le web](/guide/web#how-agents-search-the-web)) ;
- décrire des images pour un modèle Custom qui ne peut pas les voir ;
- rédiger un message de commit, la description d’une pull request et son guide de lecture, une commande de terminal à partir de vos mots, et le code des dessins et des graphiques ;
- résumer une longue réponse d’un sous-agent Hydor ;
- rédiger une app ou une tâche planifiée à partir d’une session ;
- le mode vocal Mains libres.

Ouvrez [Paramètres → Agents → Modèles](/settings?s=models&find=Helper%20model) et cliquez sur le menu **Modèle** dans le groupe **Modèle d’appoint** (son (i) liste les petites tâches) :

- **Automatique** (par défaut) : Claude Haiku via Claude Code, ou Codex quand Claude Code ne peut pas répondre. Seuls les programmes auxquels vous êtes connecté sont interrogés : un programme auquel vous n’êtes pas connecté n’est jamais démarré. Les comptes connectés qui ont encore de l’utilisation sont interrogés en premier ; un compte qui a atteint sa limite d’utilisation passe la question au suivant (si **Changer de compte à une limite** est activé), et un compte déconnecté est ignoré. Quand aucun des deux programmes ne peut répondre, ou que vous n’êtes connecté à aucun, c’est l’un de vos modèles Custom qui fait le travail (celui que désigne le niveau **Rapide** de Custom, puis **Standard**, sinon le moins cher que vous avez ajouté ; les modèles de vos forfaits Claude et ChatGPT sont écartés ici, puisqu’ils passent par les deux mêmes programmes, mais ceux d’un forfait Grok lié comptent, puisque Grok Build est un autre programme). Une longue question va d’abord à un modèle capable de la lire en entier. Ce n’est que lorsque rien ne peut le faire qu’une carte vous demande de vous reconnecter à un programme que vous avez utilisé ici (voir [Quand un compte est déconnecté](#when-an-account-is-signed-out)) ; si vous n’avez jamais configuré ni l’un ni l’autre et n’avez ajouté aucun modèle, l’erreur indique d’en ajouter un dans [Paramètres → Modèles](/settings?s=models) ou de configurer Claude Code ou Codex. Quand rien ne répond, l’erreur indique pourquoi pour chacun : « You've hit your weekly limit », un modèle que votre forfait Codex ne propose pas…
- N’importe lequel des modèles de Custom, regroupés comme dans le menu **Modèle** de Custom (**Vos abonnements**, **Sur cet ordinateur** et **Dans le cloud**), avec le moyen par lequel il passe (Claude Code, Codex, OpenRouter, Ollama, vLLM ou le nom d’un point d’accès) et « voit les images » pour ceux qui peuvent en voir. Un modèle de votre forfait Claude, ChatGPT ou Grok peut aussi servir de modèle d’appoint : il répond via Claude Code, Codex ou Grok Build, sur l’utilisation de votre forfait.

Via Claude Code ou Codex, Automatique ne peut pas regarder les images ; quand vous n’êtes connecté à aucun des deux, il interroge l’un de vos modèles Custom qui voit les images. Si vous utilisez Custom avec un modèle qui ne voit pas les images, choisissez un modèle d’appoint qui les voit, sinon Custom ne pourra pas faire décrire vos images.

## Voir ce que cet ordinateur peut exécuter

La section **Sur cette machine** de [Paramètres → Agents → Modèles](/settings?s=models&find=On%20this%20machine) commence par un résumé de cet ordinateur :

- **Carte graphique** : les cartes graphiques (GPU) et leur mémoire ; sur un Mac avec puce Apple silicon, sa puce (« Apple M3 Max », dont la partie graphique partage la mémoire de l’ordinateur) ; ou « Pas de GPU » (les modèles tournent alors sur le processeur).
- **Mémoire et disque** : la mémoire de l’ordinateur, totale et libre, et l’espace libre du disque avec la place qu’occupent les modèles installés.
- **Tourne avec** : si **Ollama** et **vLLM** sont installés, avec leurs versions, ou un lien pour les installer.
- Avec une carte graphique, la taille de modèle qui tient : « Tient environ 30 Md de paramètres en 4 bits sur un GPU » (sur un Mac : « Tient environ 40 Md de paramètres en 4 bits »). Les paramètres mesurent la taille d’un modèle ; le 4 bits est une forme compressée courante qui demande environ quatre fois moins de mémoire.

En dessous :

- **Téléchargements en cours**, chacun avec une barre de progression, l’avancement, et la mention Ollama ou vLLM. **Annuler** en arrête un. Un téléchargement échoué ou annulé en indique la raison, avec **Ignorer**.
- **Modèles installés** (les premiers, puis **Tout afficher**), chacun avec son moteur (Ollama ou vLLM), sa taille, des détails (comme sa taille et sa compression pour les modèles Ollama), « Voit les images » quand c’est le cas, et s’il est en cours d’exécution.
  - Un modèle vLLM a **Début** et **Arrêter**. Il démarre tout seul quand une session l’utilise pour la première fois (le premier démarrage prend une minute ou deux), sur la carte graphique qui a le plus de mémoire libre (en 8 bits quand il n’y tiendrait pas tel quel), ou réparti sur 2, 4 ou 8 cartes quand aucune carte seule n’a la place (« tourne sur les GPU 1, 2 ») ; sur un Mac, sur sa puce Apple silicon. Il continue de tourner, même au redémarrage de l’app, jusqu’à ce que vous cliquiez sur **Arrêter**. S’il ne peut pas démarrer, la raison s’affiche en dessous.
  - **Retirer**, dans le menu **⋯** du modèle, supprime les fichiers du modèle de cet ordinateur, après confirmation. Vous pourrez le réinstaller plus tard.

Quand il n’y en a pas encore : « Aucun modèle ici pour l’instant : ajoutez-en un depuis Hugging Face ci-dessous. »

## Ajouter un modèle depuis Hugging Face

Hugging Face est le principal site des modèles ouverts. Le groupe [Ajouter un modèle depuis Hugging Face](/settings?s=models&find=Add%20a%20model%20from%20Hugging%20Face) (suggestions pour cet ordinateur, ou recherche dans tout le site) en suggère quelques-uns, permet de chercher, et vous indique, avant tout téléchargement, comment chaque modèle tournerait sur cet ordinateur.

### Suggestions pour cet ordinateur

Avant que vous ne cherchiez, le groupe liste les modèles que l’app recommande et qui tournent sur cet ordinateur, selon ce dont il dispose :

- **LFM3-VL 2B** (Liquid AI) : petit et rapide, il lit les images. Tourne sur presque tous les ordinateurs.
- **Gemma 4 12B** (Google) : un modèle polyvalent et capable qui lit les images, pour un ordinateur doté d’une bonne carte graphique.
- **Flint** (Recursive) : conçu pour les agents de programmation, pour un Mac avec puce Apple silicon et 32 Go ou plus.
- **GLM-5.3 Flash** (Z.ai) : parmi les modèles ouverts les plus puissants, pour un serveur avec plusieurs grosses cartes graphiques.

Chacun indique s’il tourne bien ou lentement ici, comment il tournerait (« vLLM en 8 bits, sur le GPU 0 », « vLLM, réparti sur 2 GPU », « vLLM, sur Apple silicon »), sa taille de téléchargement, et **Installer**. **Le meilleur ici** marque le plus puissant de ceux qui tournent bien. Ils tournent par défaut avec vLLM ; un ordinateur qui n’a ni carte graphique NVIDIA ni Apple silicon reçoit à la place la version pour Ollama du plus petit. Un avertissement suit quand ce qui les exécute n’est pas encore configuré (« vLLM n’est pas configuré », « Ollama n’est pas en cours d’exécution ») : voir [Connecter Ollama, vLLM ou un autre point d’accès](#connect-ollama-vllm-or-another-endpoint). La ligne **2 autres pour des ordinateurs plus puissants** (ou le nombre qu’il y a) montre les autres, avec ce que chacun demande. La visite de bienvenue suggère les mêmes.

### Rechercher et filtrer

1. Saisissez dans **Cherchez sur Hugging Face, ou collez org/name** : un nom tel que `qwen3`, ou le nom complet d’un modèle (`org/name`) ou son adresse huggingface.co. Avant que vous ne saisissiez quoi que ce soit, le champ suggère quelques noms, ou **voir les plus téléchargés**.
2. Affinez la liste avec les filtres (vous pouvez les combiner) :
   - **Tourne bien ici** : uniquement les modèles qui tourneraient bien sur cet ordinateur.
   - **GGUF · Ollama** : les modèles au format GGUF, qu’Ollama exécute.
   - **vLLM** : les modèles au format safetensors, que vLLM exécute sur une carte graphique.
   - **Voit les images** : les modèles qui lisent aussi les images.
3. Changez l’ordre avec le menu à droite : **Les plus téléchargés**, **Tendances**, **Les plus aimés** ou **Plus récent**.

Vous obtenez jusqu’à 40 modèles, les huit premiers d’abord et **Tout afficher** pour le reste. Un modèle que vous avez nommé en entier s’affiche en premier, même si la recherche ne le liste pas, et appuyer sur Entrée le vérifie aussitôt.

Chaque ligne indique l’éditeur et le nom, son format (**GGUF** ou **vLLM**), **Images** s’il voit les images, **Restreint** si son éditeur vous demande d’accepter d’abord des conditions, sa taille en paramètres, les téléchargements des 30 derniers jours, les mentions « j’aime », et la date de sa dernière modification.

### Le premier verdict

Sous chaque modèle, une étiquette colorée donne une première estimation d’après sa seule taille :

- **Tourne bien avec vLLM** ou **Tourne bien avec Ollama**, avec une vitesse approximative (« environ 40 jetons/s » ; un jeton est un morceau de mot) : il tient dans la mémoire de votre carte graphique.
- **Sur le processeur, lentement** ou **Sur le processeur, très lentement** : il ne tient que dans la mémoire de l’ordinateur, donc il tourne sur le processeur. Seul Ollama peut le faire.
- **Trop volumineux pour cet ordinateur** : il ne tient pas, ou le téléchargement ne tient pas sur le disque.
- **En 4 bits avec Ollama : tourne bien…** : le modèle tel qu’il est stocké est trop gros, mais sa version compressée en 4 bits tournerait bien avec Ollama.

Survolez l’étiquette pour voir les chiffres qui la justifient.

### Vérifier avant de télécharger

Cliquez sur **Vérifier** pour un modèle afin de voir exactement comment il tournerait ici. Le panneau indique sa taille, la quantité qu’il lit d’un coup (son contexte), s’il voit les images, puis :

- Pour un modèle GGUF : « Tourne avec Ollama », et chaque taille disponible (les fichiers plus petits sacrifient un peu de qualité à la vitesse et à la mémoire), de la plus petite à la plus grande. Chaque ligne donne son verdict, la mémoire dont il a besoin, la vitesse approximative, et la taille du téléchargement, avec un bouton **Installer**. Installer est grisé tant qu’Ollama n’est pas en cours d’exécution ici, ou pour une taille trop grande.
- Pour un modèle vLLM : « Tourne avec vLLM, qui le démarre sur un GPU quand une session l’utilise », les mêmes chiffres, des remarques sur la carte graphique qu’il utiliserait, et un bouton **Télécharger**. Si vLLM n’est pas installé, ou si votre vLLM ne peut pas encore exécuter ce type de modèle, le panneau le dit, et quand une version GGUF existe, il propose de **vérifier** celle-ci à la place.
- Pour tout le reste : « Aucun poids que cette app peut exécuter (safetensors pour vLLM, GGUF pour Ollama). »

Les chiffres supposent une conversation d’environ 32 000 jetons au maximum, la longueur accordée à un modèle sur cet ordinateur. **Fermer** replie le panneau.

### Installer, et la suite

Cliquez sur **Installer** (Ollama) ou **Télécharger** (vLLM). Le téléchargement s’affiche dans **Sur cette machine** avec sa progression. Une fois terminé, le modèle apparaît dans le menu **Modèle** de Custom. Un téléchargement vLLM interrompu reprend là où il s’était arrêté quand vous réessayez. Un modèle vLLM trop gros pour une seule carte graphique est stocké en 8 bits (FP8) au démarrage, ce qui réduit de moitié la mémoire que prennent ses poids pour peu de perte (à partir des cartes de la série RTX 30 de NVIDIA et de l’A100) ; s’il ne tient toujours pas, il est réparti sur plusieurs cartes, si elles ont ensemble la place nécessaire.

### Modèles restreints et privés

Certains éditeurs demandent d’accepter d’abord leurs conditions ; leurs modèles affichent **Restreint**. Acceptez les conditions sur la page du modèle sur huggingface.co, puis ajoutez un jeton Hugging Face (voir [Jeton Hugging Face](#hugging-face-token)). Les modèles privés demandent aussi le jeton.

## Utiliser des modèles via OpenRouter

OpenRouter (openrouter.ai) vous donne accès à des centaines de modèles de nombreux éditeurs avec une seule clé, payée à l’usage.

### Ajouter votre clé

1. Obtenez une clé sur openrouter.ai (le lien de la section y mène).
2. Dans [Paramètres → Agents → Modèles](/settings?s=models&find=OpenRouter), cliquez sur **Ajouter la clé** dans la ligne **Votre clé OpenRouter**, collez-la dans **Votre clé OpenRouter : sk-or-…** dans la boîte de dialogue et cliquez sur **Enregistrer**.

La ligne affiche alors **Connecté à OpenRouter** avec le début et la fin de votre clé. **Retirer la clé**, dans son menu **⋯**, oublie la clé. La clé reste sur le serveur et n’est plus jamais affichée.

Vous pouvez aussi l’ajouter quand elle devient nécessaire : un agent qui va créer une image, un dessin, une vidéo ou un son sans clé la demande sur une carte dans la conversation ([Quand un agent a besoin de la clé OpenRouter](/guide/documents-voice#when-an-agent-needs-the-openrouter-key)), et les outils d’IA des éditeurs la demandent dans leur boîte de dialogue. Dans les deux cas, elle est conservée ici.

### Modèles suggérés

Avant que vous ne cherchiez, **Suggéré**, dans le groupe **Ajouter des modèles OpenRouter**, liste quatre modèles pour Custom, chacun avec sa raison : **GPT-6 Luna** (Rapide et économique), **Grok 4.7** (Bon, avec moins de refus), **GPT-6.1 Sol** (Meilleur) et **Claude Opus 5.5** (Le meilleur dans l’ensemble). **Ajouter** en place un dans les sélecteurs. Pour les images, la musique, les voix et les vidéos, les choix de l’app sont Seedream 5.0 Pro (et Flash, plus rapide et moins cher), Lyria 3 Pro, Seed Audio 1.0 et Seedance 2.5 : voir [Paramètres → Capacités → Images, vidéo et audio](/settings?s=images).

### Chercher dans le catalogue

Dans le même groupe, saisissez dans **Chercher sur OpenRouter : deepseek, qwen, claude…**, ou cliquez sur l’un des noms suggérés, ou sur **voir les plus récents**. Filtres :

- **Appels d’outils** : les modèles qui appellent les outils de façon native, comme Custom les utilise le mieux (Meilleure correspondance les place en premier).
- **Voit les images**
- **Raisonnement** : les modèles qui réfléchissent avant de répondre.
- **Libre**

Le menu à droite trie les résultats : **Meilleure correspondance** (pendant que vous cherchez par nom), **Plus récent**, **Le moins cher** ou **Contexte maximal**. Vous obtenez jusqu’à 50 modèles, les huit premiers d’abord et **Tout afficher** pour le reste.

Chaque modèle affiche son éditeur, son nom et des étiquettes : **Dernier** (toujours la version la plus récente de l’éditeur), **Nouveau** (référencé dans les trois dernières semaines), **Libre**, **Raisonnement**, **Images**, et **Pas d’outils natifs** (Custom décrit alors ses outils dans les instructions et lit ses appels dans son texte). En dessous : la quantité qu’il lit d’un coup (« contexte de 128K »), sa réponse la plus longue (« 16K en sortie »), son prix par million de jetons en entrée et en sortie, le mois où il a été référencé, une courte description et son nom OpenRouter.

### Ajouter des modèles aux sélecteurs

Cliquez sur **Ajouter** pour un modèle. Sa ligne indique alors **Ajouté**, et le modèle apparaît dans le groupe **Vos modèles OpenRouter** (« Dans les sélecteurs de modèles ») au-dessus de la recherche et dans le menu **Modèle** de Custom. Cliquez sur le × d’un modèle pour le retirer des menus. Tant que vous n’en avez pas ajouté au moins un, OpenRouter ne propose aucun modèle (« Ajoutez au moins un modèle pour utiliser OpenRouter. »).

### Effort des modèles OpenRouter

Un modèle qui raisonne propose, dans le menu **Effort**, les niveaux d’effort qu’OpenRouter indique pour lui, parmi **Aucun** (pas de raisonnement), **Minimal**, **Bas**, **Moyen**, **Élevé**, **Xhigh** et **Max**. Custom demande un effort moyen tant que **Par défaut** est sélectionné, et sinon l’effort que vous choisissez. Un modèle dont les niveaux d’effort ne comprennent pas le niveau moyen conserve son propre réglage par défaut, et un modèle qui n’en indique aucun n’a pas de paramètre **Effort** : un effort moyen lui est demandé.

## Connecter Ollama, vLLM ou un autre point de terminaison

Le groupe **Environnements d’exécution et points de terminaison** connecte les programmes qui exécutent les modèles. Ouvrez-le dans [Paramètres → Agents → Modèles](/settings?s=models&find=Runtimes%20and%20endpoints).

### Ollama

Ollama est un programme gratuit qui exécute des modèles sur votre ordinateur, avec la carte graphique ou le processeur. Sa ligne indique « en cours d’exécution » avec sa version, ou « pas en cours d’exécution à cette adresse » avec un lien **Installer Ollama**. Son adresse est `http://127.0.0.1:11434`, sauf si vous la changez : saisissez-en une autre dans le champ, et **Enregistrer** apparaît à côté. Tous les modèles de cet Ollama apparaissent dans la liste des modèles de Custom, y compris ceux que vous avez téléchargés en dehors de l’app.

### vLLM

vLLM est un serveur rapide pour les modèles sur les cartes graphiques NVIDIA, et c’est la façon dont les modèles de Hugging Face s’exécutent ici par défaut. Un modèle trop gros pour une seule carte s’y exécute en 8 bits, ou réparti sur 2, 4 ou 8 cartes. Sur un Mac, vLLM fonctionne sur Apple silicon avec son plugin Metal (vllm-metal). L’app le trouve toute seule dans le PATH ou dans un environnement conda ou venv, et affiche sa version et son emplacement. S’il est indiqué « introuvable (pip install vllm), ou indiquez sa commande », installez-le, ou saisissez le chemin complet de sa commande `vllm` dans le champ et cliquez sur **Enregistrer** (le bouton apparaît dès que vous saisissez quelque chose). Laissez le champ vide pour que l’app cherche toute seule.

### Autres points de terminaison compatibles OpenAI

De nombreux programmes et services répondent comme l’API d’OpenAI : LM Studio, le serveur de llama.cpp, d’autres fournisseurs. Pour en ajouter un :

1. Cliquez sur **Ajouter le point de terminaison**, à côté du titre du groupe.
2. Dans la boîte de dialogue, saisissez un **Nom**, son adresse (comme `http://localhost:1234/v1`) et une **Clé (facultatif)**.
3. Cliquez sur **Ajouter**.

Le point de terminaison apparaît sous forme de ligne avec son adresse et le nombre de modèles qu’il propose. Ses modèles apparaissent dans la liste de Custom sous la forme « modèle (nom) ». Le × le retire. Ajouter un autre point de terminaison portant le même nom remplace le premier.

Cliquez sur **Définir ce que peut faire chaque modèle** sous la ligne pour voir ses modèles, chacun avec deux choix : **Voit les images** et **Effort de raisonnement**. Chacun peut être réglé sur **Automatique**, **Oui** ou **Non**. Un modèle qui raisonne en a un troisième, **Niveaux d’effort**. Un modèle qui voit les images reçoit les captures d’écran et les images telles quelles, alors qu’un modèle qui ne les voit pas en reçoit une description (voir [Images pour les modèles qui ne voient pas](/guide/custom#images-for-models-that-dont-see)) ; un modèle qui raisonne propose ses niveaux dans le menu **Effort** (Low, Medium et High, sauf si vous en définissez d’autres), et Custom envoie celui que vous choisissez sous le nom `reasoning_effort`, le réglage qu’acceptent les serveurs compatibles avec OpenAI (rien n’est envoyé tant que **Par défaut** est sélectionné). **Automatique** suit ce que le point de terminaison dit du modèle, et le menu indique de quoi il s’agit : les serveurs qui décrivent leurs modèles (à la manière d’OpenRouter, ceux de Mistral et d’autres) le précisent avec leur liste de modèles, et pour une passerelle LiteLLM, Hydor demande aussi les informations sur ses modèles, avec la même clé. Un point de terminaison qui ne dit rien compte comme un non : choisissez **Oui** pour les modèles dont vous savez qu’ils voient les images ou raisonnent. Vos réglages sont conservés si vous ajoutez de nouveau le point de terminaison.

Pour modifier les niveaux d’un modèle, cliquez sur **Niveaux d’effort** à côté de lui. Cochez ceux qu’il accepte parmi `none`, `minimal`, `low`, `medium`, `high`, `xhigh` et `max`, ou saisissez dans **Autre niveau** un autre niveau accepté par le point de terminaison, puis cliquez sur **Ajouter** (un seul mot ; au moins un niveau reste coché). **Utiliser low, medium et high** rétablit les trois niveaux habituels. C’est au serveur du modèle de dire quels niveaux celui-ci accepte : s’il en refuse un, Custom renvoie la requête sans ce niveau, et le modèle fonctionne avec son propre réglage par défaut.

Une [session confidentielle](/guide/sessions#keep-a-session-confidential) peut utiliser un point de terminaison dont l’adresse est celle de cet ordinateur ou de votre réseau privé : `localhost`, `127.0.0.1`, `::1`, `10.…`, `192.168.…`, `172.16.…` à `172.31.…`, ou un nom se terminant par `.local`. Toute autre adresse compte comme en ligne, même si elle mène à votre propre serveur : utilisez plutôt son adresse privée. Il en va de même pour l’adresse d’Ollama, et les modèles cloud d’Ollama (leur nom se termine par « cloud ») comptent toujours comme en ligne.

### Jeton Hugging Face

Un [jeton Hugging Face](/settings?s=models&find=Hugging%20Face%20token) permet à l’app de télécharger des modèles à accès restreint ou privés (la ligne indique « Uniquement pour les modèles à accès restreint ou privés »). Créez-en un dans les paramètres de votre compte Hugging Face, cliquez sur **Ajouter le jeton**, collez-le dans la boîte de dialogue (il commence par `hf_`) et cliquez sur **Enregistrer**. La ligne affiche alors son début et sa fin, avec **Retirer le jeton** dans son menu **⋯**.

## Demander à un agent

- « Quels programmes d’agents sont installés ici ? Installe Gemini CLI. »
- « Claude Code et Codex sont-ils à jour ? Mets-les à jour maintenant. »
- « Ajoute OpenCode à mes agents. »
- « Où lier mon abonnement Grok à Hydor ? »
- « Montre-moi comment lier mon forfait Google AI Pro via Antigravity CLI. »
- « Antigravity CLI est-il installé ici, et suis-je connecté ? »
- « Pourquoi une tâche planifiée ne peut-elle pas utiliser Antigravity CLI ? »
- « Demande à Antigravity CLI de relire cette modification. »
- « Quels modèles signifient Rapide, Standard, Meilleur et Max pour Antigravity CLI et Grok Build ? »
- « Ajoute un deuxième compte Grok pour le travail, et démarre ma prochaine session avec celui-ci. »
- « Lequel de mes comptes Claude a le plus d’utilisation disponible ? »
- « Laisse Hydor choisir de nouveau le compte de mes nouvelles sessions Claude Code. »
- « Démarre ma prochaine session Grok avec un effort xhigh. »
- « Propose les niveaux d’effort low, high et xhigh pour le modèle gpt de mon point de terminaison passerelle. »
- « Combien me reste-t-il de mon forfait Grok cette semaine ? »
- « Utilise tous mes comptes Grok : quand l’un atteint sa limite, continue avec un autre. »
- « Ajoute Gemini CLI et Goose à mes agents, et dis-moi ce qu’il me reste à installer. »
- « Trouve sur Hugging Face un modèle qui tourne bien sur cet ordinateur et qui voit les images, vérifie-le, et installe la meilleure taille. »
- « Ajoute le dernier modèle DeepSeek d’OpenRouter à mes modèles. » (une fois votre clé OpenRouter configurée)
- « Choisis comme modèle d’appoint un modèle qui voit les images. »
- « Utilise le Sonnet de mon forfait Claude dans une session Custom, et montre-moi ce que ça coûte. »
- « Lesquels de mes forfaits prêtent leurs modèles à Custom ? Fais du modèle le plus récent de mon forfait Grok le modèle d’appoint. »
- « Arrête le modèle vLLM en cours d’exécution, pour libérer la carte graphique. »
- « Utilise tous mes comptes Claude : quand l’un atteint sa limite, continue avec un autre. »
- « Quand tous mes comptes Claude sont épuisés, continue avec mon crédit d’API. »
- « Quel modèle chaque niveau utilise-t-il pour Claude Code et Codex ? Fais en sorte que Max corresponde à Opus pour Claude Code. »
- « Quels modèles les niveaux de Custom utilisent-ils, et pourquoi Meilleur est-il vide ? »
- « Pourquoi Hydor me demande-t-il de me reconnecter à Claude Code ? »
- « Mon compte Claude Code est déconnecté : lesquelles de mes sessions l’attendent, et peuvent-elles continuer avec un autre compte ? »
- « Claude Code s’est arrêté à cause d’une erreur de facturation. Cette session peut-elle continuer avec un autre de mes abonnements Claude ? »
- « Passe ma session Antigravity CLI en mode Contourner. »
- « Vérifie que chaque agent que j’ai installé fonctionne toujours comme Hydor s’y attend, et dis-moi d’abord ce que cela coûte. »
- « Lequel de mes programmes d’agents diffère de ce que Hydor attend, d’après la dernière vérification ? »
- « Lance les vérifications des agents chaque lundi à 3 h du matin, seulement quand quelque chose a été mis à jour. »
- « Exclus Goose des vérifications des agents. »
