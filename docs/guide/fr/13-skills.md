# Compétences

Les compétences sont des méthodes écrites que les agents chargent quand une tâche en demande une : comment faire des recherches sur une question, traquer un bogue, planifier un projet, créer un document Word ou faire le ménage après une tâche. Toutes les compétences que les agents peuvent utiliser sont réunies sur une seule page, [Paramètres → Compétences](/settings?s=skills) : celles qui sont fournies avec l’app, les vôtres, celles que vos plugins apportent, celles propres à Claude Code et à Codex, et celles de vos projets.

Ses interrupteurs valent pour toutes les sessions ; un projet peut inverser n’importe quelle compétence pour ses propres sessions. Cette rubrique couvre tout cela, ainsi que les compétences que les agents apprennent avec votre approbation et les mots-clés qui amènent une compétence pour Custom.

![Paramètres → Compétences : toutes les compétences que les agents peuvent utiliser, regroupées selon leur usage](images/skills.webp)

## Ce qu’est une compétence

Une compétence est un court guide qu’un agent suit pour un type de travail. Chacune est un dossier contenant un fichier nommé SKILL.md : un nom, une ligne sur le moment où l’utiliser, puis les étapes, les vérifications et les erreurs à éviter. Certaines compétences apportent aussi leurs propres fichiers : exemples, modèles ou petits scripts utilisés par les étapes.

Les agents ne lisent pas toutes les compétences en permanence. Au début d’une session, un agent ne voit que le nom de chaque compétence et sa ligne « quand l’utiliser ». Lorsqu’une tâche correspond à l’une d’elles, il la charge et la suit. Une salutation, une question rapide ou une petite modification claire n’en nécessitent aucune.

## D’où viennent les compétences

La page Compétences affiche des compétences provenant de cinq origines, chacune indiquée sur sa ligne :

- **Intégré** : les compétences fournies avec l’app (plus de soixante). Elles se mettent à jour avec l’app.
- **Les vôtres** : les compétences que vous avez écrites sur cette page, approuvées quand un agent les a suggérées, copiées depuis d’autres agents présents sur cet ordinateur (voir [Importer depuis d’autres assistants](/guide/memory#bring-in-from-other-assistants)), ou placées par vous-même dans votre dossier de compétences.
- **Des plugins** : les compétences des [plugins](/guide/plugins) que vous avez activés. Elles arrivent et disparaissent avec leur plugin.
- **Claude Code et Codex** : les compétences propres à ces agents, dans leurs propres dossiers. Seuls cet agent et [Custom](/guide/custom) les reçoivent.
- **Dans les projets** : les compétences propres à un projet, que seules ses sessions reçoivent. Vous les modifiez dans l’onglet **Compétences** du projet : voir [Donner des compétences propres à un projet](/guide/projects#give-a-project-skills-of-its-own).

Les trois premières forment la bibliothèque de compétences, que reçoit chaque agent démarré par l’app. Un agent peut aussi désigner des compétences qu’il privilégie : quand l’une d’elles convient à la tâche, il la charge avant de commencer. Voir [Agents](/guide/agents).

## Quels agents reçoivent quelles compétences

Chaque session démarrée par l’app reçoit la bibliothèque de compétences :

- **Claude Code** la reçoit sous forme de plugin nommé « hydor » ; ses compétences s’affichent donc avec ce nom devant : hydor:research, hydor:writing, etc.
- **Codex** la reçoit sous forme de dossier supplémentaire de compétences.
- **Custom**, l’agent propre à l’app, reçoit ses compétences par leur nom, en groupes, et peut aussi en chercher une selon la nature du travail. Voir [Custom](/guide/custom).
- **Autres agents** (Gemini CLI, OpenCode et les autres) reçoivent la liste des compétences, chacune avec le fichier à lire quand elle convient.

Les sessions démarrées en dehors de l’app, dans un terminal ou dans VS Code, ne voient pas la bibliothèque. Rien n’en est écrit dans vos paramètres Claude Code ou Codex.

Une session dans un projet reçoit les compétences propres au projet avec celles de la bibliothèque, chacune selon le réglage du projet (voir [Activer ou désactiver une compétence pour ce projet](/guide/projects#turn-a-skill-on-or-off-for-this-project)).

Quand deux compétences portent le même nom, l’une prend la place de l’autre :

```mermaid
flowchart TD
  A[Deux compétences portent le même nom] --> B{L’une est-elle propre au projet ?}
  B -- oui --> P[La compétence du projet est utilisée dans les sessions de ce projet]
  B -- non --> C{L’une est-elle à vous ?}
  C -- oui --> Y[Votre compétence prend la place de celle qui est intégrée]
  C -- non --> D{L’une vient d’un plugin et la bibliothèque a ce nom ?}
  D -- oui --> L[La compétence du plugin est écartée et la page de son plugin indique quelle compétence les agents reçoivent]
  D -- non --> O[Les deux sont listées]
```

Custom lit les compétences dans plusieurs dossiers, dans cet ordre :

1. Les compétences propres au projet (dans ses dossiers `.claude/skills` et `.agents/skills`).
2. Les compétences propres à Claude Code et à Codex dans votre dossier personnel.
3. La bibliothèque.

Quand deux compétences portent le même nom, la première trouvée l’emporte. Ainsi, une compétence que vous écrivez pour Claude Code ou pour Codex parvient aussi à Custom, tant que son [interrupteur](#turn-a-skill-on-or-off) est activé.

Custom accepte jusqu’à 200 compétences, dont au plus 40 pour celles du projet et les vôtres. Ses instructions les nomment par groupe (celles du projet, les vôtres, puis les groupes de la bibliothèque comme Programmation ou Documents) plutôt que de les lister une par une.

## Voir quand un agent utilise une compétence

Quand un agent charge une compétence, une petite pastille s’affiche dans la conversation : **Utilisation de la compétence research**, avec un indicateur de chargement pendant que l’agent la lit. Cela fonctionne de la même façon pour Claude Code, Codex et Custom.

![La pastille « Utilisation de la compétence spreadsheets » dans une conversation, au-dessus de la réponse de l’agent](images/skills-using.webp)

Cliquez sur la pastille pour lire la compétence : ce qu’elle dit, quand elle s’applique et son historique. Si la compétence ne fait pas partie de la bibliothèque de l’app, la fenêtre l’indique : elle vient du dossier de compétences de l’agent ou de celui du projet. Dans un projet, la pastille ouvre la compétence propre au projet quand c’est celle que l’agent a utilisée : le badge de la fenêtre affiche le nom du projet, et **Compétences du projet** ouvre son onglet Compétences.

Quand ce sont vos propres mots qui ont amené une compétence dans une session Custom, la pastille indique lesquels : « amenée par “research” dans votre message ». Voir [Amener des compétences par mots-clés](#bring-skills-in-by-keywords).

Chaque chargement d’une compétence par un agent compte comme une utilisation. La ligne d’une compétence de la bibliothèque indique combien de fois elle a été utilisée, et quand pour la dernière fois.

## Ouvrir la page Compétences

Allez dans **Paramètres → Agents → Compétences** ([l’ouvrir](/settings?s=skills)). Sur un téléphone, ouvrez Paramètres, puis touchez **Compétences** sous Agents.

![Le haut de la page Compétences : Nouvelle compétence et le menu ⋯, une compétence suggérée par un agent, la zone de recherche avec ses filtres, et le premier groupe de compétences](images/skills-page.webp)

De haut en bas, la page comprend :

- à côté du titre de la page, **Nouvelle compétence** et le menu **⋯** : **Suggérer les compétences adaptées**, **Amener des compétences par mots-clés**, **Votre dossier de compétences** (l’ouvre dans Fichiers), **En obtenir plus avec les plugins** (ouvre [Paramètres → Plugins](/settings?s=plugins)) et **Comment les agents reçoivent les compétences** ;
- un groupe avec les compétences suggérées par les agents, quand il y en a (voir [Approuver, modifier ou écarter une compétence proposée](#approve-edit-or-dismiss-a-proposed-skill)) ; son (i) précise que rien n’est enregistré tant que vous n’approuvez pas ;
- une zone de recherche et une rangée de filtres : **Tout**, **Intégré**, **Les vôtres**, **Des plugins**, **Claude Code et Codex** et **Dans les projets**. Seuls ceux qui contiennent des compétences s’affichent ;
- les compétences, en groupes selon leur usage (le titre de chaque groupe indique combien il en contient, et un long groupe affiche ses huit premières avec **Tout afficher**) :
  - **Façons de travailler**, **Écriture**, **Documents**, **Recherche et web**, **Planification et décisions**, **Données et chiffres**, **Design et images**, **Programmation**, **Modèles d’IA** et **Cette app** ;
  - puis **Celles de Claude Code**, **Celles de Codex**, et un groupe pour chaque projet ayant ses propres compétences ;
- en bas, les compétences que vous avez retirées, à rétablir.

Chaque compétence est une ligne : son nom (cliquez dessus pour ouvrir la compétence), sa fonction en une ligne, son interrupteur, et un (i) qui indique son origine et combien de fois elle a été utilisée. Les compétences propres à Claude Code et à Codex sont listées telles que chaque dossier les contient : les vôtres, et celles qui sont fournies avec les agents. Celles du dossier d’un projet (dans son `.claude/skills`) se trouvent dans l’onglet **Compétences** de ce projet.

## Trouver une compétence

Saisissez du texte dans la zone de recherche : elle porte sur les noms des compétences, leur fonction, ainsi que le nom de leur plugin ou de leur projet. Appuyez sur Échap, ou sur la croix, pour l’effacer. Choisissez un filtre pour ne voir que les compétences d’un seul type.

Vous pouvez aussi trouver une compétence depuis la zone de recherche de l’app (Ctrl+K, ⌘K sur Mac) : saisissez son nom ou sa fonction. Les compétences s’affichent sous **Compétences**, et en choisir une ouvre cette page à cet endroit.

## Activer ou désactiver une compétence

Chaque compétence de la bibliothèque, de Claude Code et de Codex a un interrupteur à la fin de sa ligne. Une compétence désactivée reste où elle est, mais les agents ne la reçoivent plus ; son nom est grisé et un badge indique **Désactivé**. Réactivez-la avec le même interrupteur. Vous pouvez aussi l’actionner dans sa fenêtre.

- Une compétence de la bibliothèque (intégrée, la vôtre ou celle d’un plugin) qui est désactivée est écartée pour tous les agents, dans tous les projets qui ne l’activent pas pour eux-mêmes.
- Claude Code conserve son propre choix dans ses paramètres, d’après le nom de la compétence ; Codex le conserve dans sa propre configuration.
- Custom suit aussi ces interrupteurs. Il lit les dossiers des deux agents, et n’y a une compétence que tant qu’elle est activée pour l’agent dont le dossier la contient : Claude Code pour `.claude/skills`, Codex pour `.codex/skills` et `.agents/skills`.
  - Une compétence désactivée ne figure pas dans sa liste, n’est pas nommée comme convenant à la tâche et n’est pas amenée par mots-clés.
  - Le réglage d’un projet passe en premier.
  - Une session Custom déjà en cours garde sa liste jusqu’au redémarrage de son agent.
  - Un interrupteur que vous modifiez dans Codex lui-même, plutôt qu’ici, est pris en compte en arrière-plan ; la première session que vous démarrez après le changement peut donc ne pas l’avoir encore.

Les interrupteurs d’ici valent pour toutes les sessions. Un projet peut inverser n’importe quelle compétence pour ses propres sessions, dans son onglet **Compétences** : voir [Activer ou désactiver une compétence pour ce projet](/guide/projects#turn-a-skill-on-or-off-for-this-project). La ligne de la compétence ici l’indique alors : « Désactivée dans Thesis » ou « Activée dans 2 projets ».

Les compétences propres à un projet n’ont pas d’interrupteur ici : modifiez-les dans l’onglet **Compétences** du projet.

## Lire une compétence et son historique

Cliquez sur le nom d’une compétence, ou sur une pastille **Utilisation de la compétence** dans une conversation, et sa fenêtre s’ouvre.

![La fenêtre d’une compétence : son origine, son interrupteur, quand l’utiliser, les mots qui l’amènent pour Custom et ses instructions](images/skills-window.webp)

Elle indique :

- son origine, son groupe et combien de fois les agents l’ont utilisée ;
- son interrupteur : **Les agents la reçoivent**, ou **Désactivée : les agents ne la reçoivent pas** ;
- les projets qui l’inversent pour leurs sessions, chacun avec **Activé** ou **Désactivé** : cliquez sur l’un d’eux pour ouvrir son onglet Compétences ;
- quand l’utiliser, et ses mots-clés, si elle en a (« Custom l’amène quand vous dites » suivi des mots) ;
- les instructions, telles que les agents les lisent ;
- **Historique**, quand elle a connu des changements : chaque changement, du plus récent au plus ancien, **Enregistré**, **Modifiée**, **Retiré** ou **Rétablie**, il y a combien de temps, et combien de lignes ont été ajoutées et retirées. Cliquez sur un changement pour le voir ligne par ligne ;
- en bas, l’emplacement de son fichier : cliquez dessus pour l’afficher dans Fichiers ; dans l’app de bureau, un bouton à côté (**Afficher dans le Finder**, **Afficher dans l’Explorateur de fichiers** ou **Afficher dans le dossier**) l’affiche dans le gestionnaire de fichiers du système.

Les boutons du bas dépendent de la compétence :

- Intégrée : **Créer ma propre version** (voir [Modifier une compétence intégrée](#change-a-built-in-skill)).
- La vôtre : **Variation** et **Retirer**.
- Celle d’un plugin : **Son plugin** (ouvre le plugin) et **Créer ma propre version**.
- Celle de Claude Code ou de Codex : **Variation** (ou **Ouvrir**, pour les compétences que vous ne pouvez pas supprimer), qui ouvre son SKILL.md dans un éditeur, et **Supprimer**.
- Celle d’un projet : **Compétences du projet**.

Sur un téléphone, la fenêtre s’ouvre comme une feuille depuis le bas de l’écran. **Fermer** la referme.

## Les compétences intégrées

L’app est livrée avec ces compétences, dans les groupes où la page les présente. Ouvrez-en une pour la lire en entier.

| Groupe | Compétences |
| --- | --- |
| **Façons de travailler** | clarify-first, clean-up, decisions-log, evidence-before-done, troubleshooting |
| **Écriture** | writing, summaries, creative-writing, email, plain-language, translation, social-media, seo, release-notes |
| **Documents** | pdf, presentations, spreadsheets, word-documents |
| **Recherche et web** | research, spin-check, papers, peer-review, reproduce-paper, break-the-result, lean-proofs, explore-conjecture, proof-check, figures-for-papers, blocked-pages, web-scraping, maps-and-places, watch-and-alert |
| **Planification et décisions** | decision-brief, project-plan, meetings, weekly-review, brainstorming, study-coach, job-interviews, solo-business |
| **Données et chiffres** | data-analysis, dashboards, notebooks, financial-model, sql-and-databases |
| **Design et images** | image-prompts, diagrams, infographics, ui-mockups, brand-kit, youtube-thumbnails |
| **Programmation** | debugging-code, test-first, code-review, refactoring, codebase-tour, git-rescue, github, api-requests, frontend-polish, web-accessibility, web-app-qa, docker, servers, security-check, performance, mcp-servers, ci-doctor, issue-triage, issue-fixer, dependency-upgrades, incident-response, git-bisect |
| **Modèles d’IA** | hugging-face, fine-tuning, model-evaluation, local-models |
| **Cette app** | everyday-help, app-builder, skill-authoring, plugin-authoring |

Ce que fait chacune :

**Façons de travailler**

- **clarify-first** : pour une demande vaste ou ouverte (un site web, un voyage, une rénovation, une conférence, un plan d’affaires). Avant de construire quoi que ce soit, l’agent :
  - commence par lire ce qui existe déjà, pose une question à la fois et explique pourquoi ;
  - reformule ce qu’il a compris et propose deux ou trois façons de s’y prendre ;
  - rédige un court brief à soumettre à votre approbation.
- **clean-up** : à la fin d’une tâche. L’agent :
  - dresse la liste de ce qu’il a créé en chemin et retire ce qui n’est plus utile (fichiers brouillons, données de test, dossiers temporaires, branches fusionnées ou abandonnées, worktrees, processus qu’il a lancés) ;
  - ne retire jamais ce qu’il n’a pas créé, et demande d’abord avant de toucher à quoi que ce soit d’important ou de partagé ;
  - indique en une ligne ce qu’il a retiré et ce qu’il a laissé.
  - Tant que **Nettoyer après une tâche** est activé dans [Paramètres → Vos agents](/settings?s=assistants&find=Clean%20up%20after%20a%20task) (c’est le cas sauf si vous le désactivez), chaque agent reçoit la consigne de le faire à la fin d’une tâche.
- **decisions-log** : pour un travail sans vous à portée de main (un objectif, une tâche planifiée, « ne m’attends pas »). L’agent règle lui-même les questions courantes, note chaque décision avec sa raison et ce qu’elle coûte si elle était mauvaise, puis poursuit.
  - Il ne s’arrête qu’avant les étapes irréversibles (envoyer, payer, supprimer, publier), tout ce qui touche aux mots de passe ou aux accès, ou tout ce qui sort du cadre du travail.
  - Son message final liste toutes les décisions qu’il a prises.
- **evidence-before-done** : avant que l’agent dise que quelque chose est terminé, corrigé, enregistré, envoyé ou vrai. Il nomme la vérification qui le prouverait, l’exécute, lit le résultat, puis annonce l’affirmation avec sa preuve, ou dit clairement ce qu’il n’a pas pu vérifier.
- **troubleshooting** : pour tout ce qui ne fonctionne pas comme il le devrait (une erreur, un appareil, un réseau domestique, une formule, une recette). L’agent provoque le problème exprès, rassemble des faits, teste une idée à la fois, corrige la cause et montre que c’est réparé.

**Écriture**

- **writing** : pour tout ce que des gens vont lire (un rapport, un article, une lettre, un discours). L’agent détermine qui lit et dans quel but, établit un plan avant de rédiger, et relit en passes séparées.
- **summaries** : pour un résumé, une réponse ou une réflexion de quelques phrases, comme un article résumé pour un cours. L’agent respecte la longueur demandée, dit ce que la source montre et pourquoi, et fait le lien avec le cours à travers un cas tiré de la source plutôt que des définitions.
- **creative-writing** : histoires, romans, mémoires, poèmes et scénarios : trouver l’histoire, planifier, rédiger sans rester bloqué, se débloquer, réviser dans l’ordre, recueillir des avis, et se faire publier (lettres de proposition, synopsis, agents, autoédition et pièges à éviter), en laissant à l’auteur sa propre voix.
- **email** : trie une boîte de réception (ce qui demande une réponse, ce qui peut attendre, ce qu’il faut archiver) et rédige les e-mails délicats : réponses, relances, excuses, refus, avec la longueur et le ton qui conviennent.
- **plain-language** : réécrit un texte existant pour qu’il se lise clairement et naturellement, sans jargon, sans remplissage ni tournures raides qui sentent l’IA, au bon niveau de lecture, en gardant ce qu’il dit.
- **translation** : traduit des documents, des messages, des pages, des textes d’app et des sous-titres de façon fidèle et naturelle, avec un glossaire pour les termes et les noms, des nombres et des dates adaptés au pays visé, et une vérification du résultat.
- **social-media** : planifie et rédige des publications pour chaque plateforme (LinkedIn, X, Instagram, Mastodon, Bluesky…), adapte un même message à plusieurs d’entre elles, et tient un calendrier de contenu.
- **seo** : faire trouver un site web, une boutique ou un blog dans les moteurs de recherche et dans les réponses des IA : un contrôle de ses pages, de ses titres et descriptions, de l’indexation, des données structurées et des robots d’IA, et une mesure honnête, sans promettre de classement.
- **release-notes** : rédige des notes de version et des entrées de journal des modifications à partir des commits et des pull requests, pour ceux qui les liront, et choisit le numéro de la version suivante.

**Documents**

- **pdf** : crée des PDF (rapports, factures, attestations, flyers, formulaires), les fusionne, les découpe, les pivote, les remplit ou y appose un tampon, convertit des fichiers Office en PDF, et lit les PDF, pages numérisées comprises.
- **presentations** : crée ou modifie des présentations (.pptx) avec un style uniforme, des graphiques, des tableaux et des notes de l’intervenant, les regarde sous forme d’images avant de les remettre, et lit les fichiers .pptx, .ppt et .odp.
- **spreadsheets** : crée ou modifie des classeurs (.xlsx) avec des formules, des formats de nombre et des graphiques, vérifie les erreurs dans les formules, et lit les fichiers .xlsx, .xls, .ods et .csv.
- **word-documents** : crée ou modifie des documents Word (.docx) avec de vrais titres, listes et tableaux, regarde les pages avant de les remettre, et lit les fichiers .docx, .doc et .odt.

**Recherche et web**

- **research** : planifie les recherches qu’une question demande, cherche d’abord large puis plus précis (articles, brevets, actualités, dépôts réglementaires), vérifie chaque affirmation clé auprès de deux sources indépendantes ou d’une source primaire, et répond avec des citations, en disant ce qu’il n’a pas pu confirmer.
- **spin-check** : une publicité, une publication virale, un argumentaire ou une affirmation sont-ils vrais, trompeurs ou une arnaque : affirmation par affirmation, chacune vérifiée auprès de la source qui peut trancher, les procédés de persuasion nommés, et un verdict pour chacune.
- **papers** : travaille de près sur les articles scientifiques : qui en cite un, un texte intégral légal, lecture et résumé, un tableau comparant des études, l’évaluation de la qualité d’une étude, et la manière de la citer correctement.
- **peer-review** : relit un article (votre brouillon avant de le soumettre, ou un article dont on vous a confié la relecture) sur le formulaire et les notes propres à la conférence ou à la revue, en contrôlant une à une les faiblesses qui font échouer les articles, et répond aux relectures : une réponse aux relecteurs, point par point dans la limite fixée, sans jamais promettre des résultats qu’elle n’a pas.
- **reproduce-paper** : reproduit les résultats d’un article : le chiffre exact à retrouver, son code et son cadre, un environnement propre, les données et les checkpoints, une petite exécution avant la vraie (les longues, dans [Expériences](/guide/experiments)), les chiffres comparés sur une base équivalente, et chaque changement consigné dans un rapport.
- **break-the-result** : vérifie un résultat avant qu’il compte, par exemple un gain par rapport à une référence. L’agent :
  - énonce l’affirmation avec exactitude et liste ce qui pourrait l’expliquer autrement (des seeds chanceux, une comparaison inégale, une fuite de données, un bug de métrique, un gain sur quelques exemples seulement) ;
  - exécute des contrôles dans Expériences et ne répare rien ;
  - dit si le résultat tient, tient en partie ou ne tient pas.
  - **Essayer de le réfuter**, là où vous comparez des exécutions dans Expériences, le lance.
- **lean-proofs** : démontre avec le vérificateur de preuves Lean (voir [Preuves : les vérifier avec Lean](/guide/researchers#proofs-checking-them-with-lean)).
  - L’énoncé vient d’abord : écrit en Lean, essayé sur de petites valeurs quand c’est possible, reformulé pour vous en mathématiques courantes avec chaque écart par rapport à ce que vous avez demandé, et validé avec vous avant que quoi que ce soit soit démontré.
  - Quand vous avez déjà dit ce que l’énoncé doit être, l’agent compare avec cela, poursuit et vous signale tout écart.
  - L’énoncé validé est épinglé et la preuve est vérifiée par rapport à cet énoncé épinglé.
  - Elle est démontrée en petites étapes vérifiées, sans trou laissé et sans nouvelle hypothèse.
  - Le verdict est rapporté tel quel, et gardé comme résultat dans un projet qui conserve les résultats.
  - Une chaîne de lemmes qu’il tient sur un tableau de bord, chaque énoncé validé d’abord.
- **explore-conjecture** : détermine si une conjecture ou une régularité en mathématiques mérite votre temps (voir [Preuves : les vérifier avec Lean](/guide/researchers#proofs-checking-them-with-lean)). L’agent :
  - l’énonce avec exactitude, cherche d’abord un contre-exemple, en arithmétique exacte, et calcule les petits cas ;
  - cherche les nombres (les suites d’entiers dans l’OEIS) et vérifie si cela a déjà été fait ;
  - dit si elle est fausse, connue ou ouverte, pour autant qu’il puisse en juger.
- **proof-check** : vérifie une preuve rédigée en mots (tirée d’un article, d’un étudiant ou de l’agent lui-même) : chaque étape justifiée ou signalée comme un trou, les défauts habituels recherchés, de petits cas essayés, et un verdict : elle tient, elle tient une fois ces trous comblés, ou elle échoue à cette étape.
- **figures-for-papers** : rend les graphiques d’un article prêts pour l’impression : de la largeur de la colonne du modèle de la conférence, dans la police de l’article, dans des couleurs que les lecteurs daltoniens distinguent, en PDF vectoriels avec leurs polices intégrées (aucune de type 3), le tout avec un seul fichier de style.
- **blocked-pages** : quand une page ne se charge pas ou ne se lit pas (une erreur, un accès payant, un mur de cookies ou un contrôle anti-robots, une page qui exige JavaScript), il essaie dans l’ordre les autres moyens d’accéder à son contenu, et ne contourne jamais ce à quoi vous n’avez pas droit.
- **web-scraping** : collecte des données structurées sur des sites web (annonces, tableaux, prix, un catalogue) dans un CSV ou un JSON, avec courtoisie et fiabilité, et les vérifie.
- **maps-and-places** : les lieux sans services de cartographie payants : les coordonnées d’une adresse, ce qui se trouve à proximité, les distances, les itinéraires et les temps de trajet, les fuseaux horaires, les horaires d’ouverture, et une carte dans une page.
- **watch-and-alert** : garde un œil sur quelque chose pendant des jours ou des semaines (un prix, un produit de nouveau en stock, l’actualité d’une entreprise, une page qui change, une nouvelle version) avec une tâche planifiée, et ne vous prévient que lorsque c’est important.

**Planification et décisions**

- **decision-brief** : vous aide à choisir : les options (dont ne rien faire, quand c’est une vraie option), ce qui compte et dans quelle mesure, les compromis et les risques, et une recommandation claire, sur une page.
- **project-plan** : planifie un projet de toute nature (un événement, un déménagement, un lancement, une rénovation) : jalons, tâches avec responsables et dates, ce qui dépend de quoi, risques, et un calendrier à tenir à jour.
- **meetings** : faut-il même se réunir, un ordre du jour formulé en questions, qui inviter, comment animer la réunion, les entretiens en tête-à-tête et le suivi, et se préparer à une réunion qu’une autre personne dirige.
- **weekly-review** : une remise à plat hebdomadaire : ce qui est en cours et promis, ce qui a stagné, et les priorités et le temps de la semaine suivante.
- **brainstorming** : beaucoup d’idées grâce à des méthodes nommées (l’inversion, les contraintes, les analogies, la pire idée…), puis leur tri et le choix de quelques-unes à essayer.
- **study-coach** : apprendre un sujet ou une compétence : ce que vous savez déjà, un plan, des explications à votre niveau, des questions d’entraînement, et des cartes mémoire à revoir.
- **job-interviews** : se préparer à un entretien d’embauche : ce que demande le poste, une réserve d’exemples vrais, des entretiens simulés une question à la fois avec des retours honnêtes, les questions difficiles, et le bilan d’un entretien passé ; pour les recruteurs aussi.
- **solo-business** : une activité à vous (freelance, un service, un produit, une activité d’appoint) : ce que vous en attendez, une offre testée auprès de clients qui paient avant de construire grand-chose, des prix qui rémunèrent votre temps, et quand changer de cap ou arrêter.

**Données et chiffres**

- **data-analysis** : répond à des questions à partir de données (un CSV, une feuille Excel, un export) : les vérifie et les nettoie, fait les calculs d’une manière qui peut être contrôlée, et dit sur quoi repose la réponse.
- **dashboards** : le bon graphique pour la question, et des tableaux de bord à retrouver sous forme de page conservée, avec leurs données conservées ou récupérées en direct.
- **notebooks** : des notebooks Jupyter qui se lisent bien et se réexécutent : une cellule de texte avant chaque section, de petites cellules, un environnement pour les exécuter (créé à côté du notebook quand aucun ne convient), une exécution complète depuis le début avant de remettre le notebook, et une carte qui l’ouvre dans la page de notebooks de l’app.
- **financial-model** : les chiffres d’une entreprise dans une feuille de calcul (chiffre d’affaires, coûts, trésorerie, seuil de rentabilité, scénarios), avec les hypothèses sur une feuille à part et des formules que l’on peut suivre.
- **sql-and-databases** : du SQL correct et sûr, des changements de schéma et des migrations sans risque sur des données en production, des index, et une sauvegarde avant toute opération risquée.

**Design et images**

- **image-prompts** : créer des images (et de courtes vidéos) avec les modèles d’images de l’app : quoi décrire, les tailles, le texte dans les images, garder un même personnage ou un même style d’une image à l’autre, et retoucher une image.
- **diagrams** : organigrammes, chronologies, schémas hiérarchiques, cartes mentales et diagrammes d’architecture lisibles, affichés dans la conversation ou conservés sous forme de page.
- **infographics** : des explications visuelles d’une page (une infographie, une affiche comparant des options, un graphique de processus ou de chronologie) : le message et des faits sourcés d’abord, la structure qui leur convient, un style, puis l’export réel vérifié à la taille à laquelle on le verra.
- **ui-mockups** : avant qu’un écran ou une page soit construit, deux ou trois maquettes rapides et nettement différentes, montrées dans la conversation pour comparer et choisir.
- **brand-kit** : une identité de marque pour une petite entreprise, un club ou un projet : à qui elle s’adresse, sa voix, des couleurs dont le contraste est vérifié, des polices libres, des idées de logo, et une fiche et un guide de marque, mis en pratique sur des profils et des cartes.
- **youtube-thumbnails** : une miniature et un titre qui font une seule promesse honnête : trois idées différentes, lisibles même minuscules, prévisualisées à côté d’autres vidéos, et testées avec Test & Compare de YouTube.

**Programmation**

- **debugging-code** : la cause profonde d’un bug : d’abord un test qui échoue, la trace d’appels, le cadrage du problème (journaux, débogueur, git bisect), la correction et un test qui la maintient.
- **test-first** : des tests avant le code, pour un nouveau comportement et pour les corrections de bugs, au bon niveau, avec ce qu’il faut simuler et ce qu’il ne faut pas.
- **code-review** : relire une modification, ou le propre travail de l’agent avant de le remettre : d’abord l’exactitude, puis la sécurité, les tests et la clarté, chaque remarque indiquant où, pourquoi et comment corriger.
- **refactoring** : changer la structure du code sans changer ce qu’il fait, par petites étapes, les tests passant.
- **codebase-tour** : s’orienter dans une base de code inconnue : comment la compiler, l’exécuter et la tester, ses parties et où se trouvent les choses, avec un court aperçu et un diagramme.
- **git-rescue** : se sortir d’un mauvais pas avec Git en sécurité : annuler des commits, retrouver du travail perdu, résoudre des conflits, un secret commité par erreur, toujours avec une sauvegarde d’abord.
- **github** : pull requests, relectures, vérifications et leurs journaux, tickets et versions sur GitHub, avec la commande gh ou son API.
- **api-requests** : appeler et déboguer des API web : connexions avec vos clés enregistrées, réponses d’erreur, pages de résultats, limites de débit et nouvelles tentatives.
- **frontend-polish** : donner à une page web un aspect et un comportement aboutis : mise en page, espacements, typographie, couleurs et contraste, chaque état, téléphones, clavier, le tout vérifié sur de vraies captures d’écran.
- **web-accessibility** : des sites web et des applications web utilisables par tous (le clavier, les lecteurs d’écran, le zoom, le contraste, les sous-titres, les formulaires et les boîtes de dialogue), vérifiés avec des outils et à la main, et rapportés honnêtement.
- **web-app-qa** : tester une application web comme un utilisateur exigeant, dans le navigateur, et rédiger les bugs trouvés avec les étapes et les preuves.
- **docker** : Dockerfiles et fichiers compose, construction et débogage de conteneurs, et nettoyage avec précaution.
- **servers** : s’occuper d’un serveur ou d’un autre ordinateur par SSH (mises à jour, un service défaillant, un disque plein, utilisateurs et clés, pare-feu, sauvegardes), toujours avec un moyen de revenir avant de toucher aux accès, une machine d’abord et une vérification après chaque changement.
- **security-check** : un examen de sécurité pratique : secrets, injections, qui peut faire quoi, paquets obsolètes, chaque problème rapporté selon sa gravité.
- **performance** : rendre un logiciel plus rapide en mesurant d’abord, en trouvant le coût le plus important, en le corrigeant puis en mesurant de nouveau.
- **mcp-servers** : construire un serveur MCP pour donner de nouveaux outils aux agents, bien concevoir ses outils, le tester, et l’ajouter à un agent.
- **ci-doctor** : une exécution de CI en échec (GitHub Actions, GitLab CI, Buildkite, CircleCI) : la première vraie erreur dans les journaux, instable ou réelle d’après les preuves, reproduite dans un worktree, puis relancée une fois, corrigée dans une pull request en brouillon ou signalée, selon ce qui est autorisé.
- **issue-triage** : un nouveau ticket étiqueté avec les propres étiquettes du projet, des doublons retrouvés sous plusieurs formulations (avec le degré de certitude), une demande aimable de ce qui manque au rapport, et une petite correction tentée dans une pull request en brouillon.
- **issue-fixer** : un ticket corrigé plutôt que simplement trié (voir [Corriger les nouveaux tickets](/guide/engineering#fix-new-issues)).
  - Il est d’abord reproduit : un test qui échoue, ou les étapes du projet ; pour Hydor lui-même, une copie de travail isolée issue de `scripts/verify-env`.
  - Il est corrigé le plus petitement possible dans un worktree, et les vérifications du projet sont exécutées.
  - Vient ensuite une pull request en brouillon qui renvoie au ticket et dit comment il a été reproduit et vérifié, et un commentaire sur le ticket.
  - Elle n’est jamais fusionnée, avec une question dans la Boîte de réception quand le ticket n’est pas clair, dans la limite d’un quota quotidien.
- **dependency-upgrades** : ce qui est obsolète et quelles dépendances ont des avis de sécurité, mises à jour selon le risque (correctifs de sécurité, patch, mineures, majeures à part) dans des worktrees avec les tests exécutés et les notes de version lues, une pull request par groupe.
- **incident-response** : une alerte ou une panne : vous êtes prévenu tout de suite, puis une chronologie des erreurs, des déploiements et des changements, la cause probable avec ses preuves, un retour arrière proposé et soumis à votre accord, et un postmortem sans recherche de coupable ensuite.
- **git-bisect** : trouver le commit qui a cassé quelque chose avec un script de vérification et git bisect run dans un worktree dédié, et pourquoi il l’a cassé (voir [Trouver ce qui a tout cassé](/guide/engineering#find-what-broke-it)).

**Modèles d’IA**

- **hugging-face** : publier et utiliser des modèles et des jeux de données sur le Hugging Face Hub : envois, fiches de modèle et de jeu de données, dépôts à accès restreint, vérification d’un envoi.
- **fine-tuning** : le fine-tuning d’un modèle de langage vaut-il la peine, et comment s’y prendre : les données d’entraînement, LoRA et QLoRA, les réglages, la mémoire nécessaire, et une évaluation honnête.
- **model-evaluation** : évaluer les modèles équitablement : les bons jeux de test et les bonnes mesures, les benchmarks, un modèle utilisé comme juge avec prudence, et le degré de confiance dans les résultats.
- **local-models** : exécuter des modèles ouverts sur votre propre ordinateur : quel modèle et quelle taille conviennent, la mémoire nécessaire, la quantification, et Ollama, llama.cpp ou vLLM.

**Cette app**

- **everyday-help** : pour « que pouvez-vous faire pour moi ? » : une courte conversation sur vos journées, une question à la fois, puis une ou deux idées en phase avec ce que fait réellement l’app, et une petite chose mise en place si vous dites oui.
- **app-builder** : pour créer ou modifier l’une de vos apps. L’agent précise ce qui entre et ce qui sort, choisit l’étape la moins coûteuse pour chaque partie, donne à l’app des exemples avec des vérifications et les essaie avant de la remettre, en disant ce que coûte une exécution.
- **skill-authoring** : écrire une bonne compétence : quand elle vaut la peine, la ligne qui dit quand l’utiliser, sa structure et ses vérifications, et son amélioration après usage.
- **plugin-authoring** : créer, empaqueter et partager un plugin (voir [Plugins](/guide/plugins)) : ce qu’il contient, son format, sa vérification et son ajout.

Les compétences de documents (pdf, presentations, spreadsheets, word-documents) créent des fichiers avec de petits scripts Python :

- **Python 3** doit être installé sur cet ordinateur. S’il manque, l’agent vous indique la commande qui l’installe.
- **La première fois** qu’une de ces compétences est nécessaire, les bibliothèques qu’elles utilisent sont téléchargées dans un dossier privé du dossier de données de l’app (environ 30 Mo, une seule fois) ; rien n’est installé pour l’ensemble du système.
- **Regarder les pages** sous forme d’images avant de remettre un fichier utilise LibreOffice et Poppler, quand cet ordinateur les a.

Voir [Documents, images, vidéos et voix](/guide/documents-voice).

Les compétences intégrées ne peuvent pas être supprimées, mais vous pouvez désactiver n’importe laquelle d’entre elles, ou en modifier une : votre version la remplace.

## Écrire une compétence de votre cru

**Nouvelle compétence** ouvre un formulaire de quelques champs : un nom, une ligne sur le moment de l’utiliser, et la méthode elle-même.

![Le formulaire Nouvelle compétence : Nom, Quand l’utiliser, Instructions, Groupe, Mots qui l’amènent et Qui la reçoit](images/skills-new.webp)

1. Cliquez sur **Nouvelle compétence** ([l’ouvrir](/settings?s=skills&find=New%20skill)).
2. Saisissez un **Nom** : court, avec des tirets. « Invoice checks » est enregistré sous invoice-checks.
3. Sous **Quand l’utiliser**, écrivez une ligne, par exemple « À utiliser pour vérifier la facture d’un fournisseur avant son paiement ». Les agents voient cette ligne dans chaque session et ne lisent le reste que si elle correspond.
4. Sous **Instructions**, écrivez la méthode : les étapes dans l’ordre, les vérifications, les erreurs à éviter. Le Markdown fonctionne.
5. Si vous le souhaitez, choisissez son **Groupe** et des **Mots qui l’amènent** : des mots d’une demande qui font entrer la compétence d’eux-mêmes dans le tour de Custom, séparés par des virgules (voir [Faire venir des compétences par mots-clés](#bring-skills-in-by-keywords)).
6. Sous **Qui la reçoit**, gardez **Tous les agents**, ou choisissez **Claude Code** ou **Codex** pour une compétence que seul cet agent reçoit.
7. Cliquez sur **Ajouter la compétence**.

L’endroit où elle est enregistrée dépend de **Qui la reçoit** :

- Une compétence pour tous les agents est enregistrée dans votre dossier de compétences (dans le dossier de données de l’app, `~/.hydor/skills` sauf si votre installation garde ses données ailleurs) et s’affiche sous **Les vôtres**.
- Une compétence Claude Code va dans `~/.claude/skills`, une compétence Codex dans `~/.agents/skills`, que chacun lit dans tous les dossiers.
- Si une compétence de ce nom existe déjà, l’app le signale et n’enregistre rien.

Une compétence réservée à un seul projet s’écrit dans l’onglet **Compétences** de ce projet : voir [Donner à un projet ses propres compétences](/guide/projects#give-a-project-skills-of-its-own).

Pour modifier une de vos compétences, ouvrez-la et cliquez sur **Variation** : les mêmes champs, que vous enregistrez avec **Enregistrer**. Chaque modification est conservée dans son historique. Vos compétences peuvent aussi être maintenues à l’identique sur une autre machine (voir [Garder compétences, plugins et connexions synchronisés](/guide/devices#keep-skills-plugins-and-connections-in-step)). Vous pouvez aussi déposer vous-même des compétences dans votre dossier de compétences : un dossier par compétence, nommé avec des lettres minuscules, des chiffres et des tirets, avec son fichier SKILL.md à l’intérieur. Elles s’affichent sous **Les vôtres**.

## Modifier une compétence intégrée

Ouvrez la compétence et cliquez sur **Créer ma propre version**. Les mêmes champs s’ouvrent avec son texte ; changez ce que vous voulez et cliquez sur **Enregistrer**. Votre version démarre comme une copie du dossier entier de la compétence intégrée (avec ses exemples et ses scripts), avec votre modification.

Dès lors, les agents utilisent votre version à la place de la compétence intégrée, même après une mise à jour de l’app qui touche cette dernière. Elle s’affiche sous **Les vôtres** comme « Your version of a built-in skill ». Pour revenir à la compétence intégrée, retirez votre version (voir [Retirer une compétence et la récupérer](#remove-a-skill-and-bring-it-back)).

Lorsque vous approuvez l’amélioration d’une compétence intégrée proposée par un agent, elle est enregistrée de la même façon comme votre version : la carte l’indique avant que vous approuviez.

## Retirer une compétence et la récupérer

1. Ouvrez l’une de vos compétences et cliquez sur **Retirer**.
2. Confirmez avec **Retirer**.

Les agents ne la reçoivent plus. S’il s’agissait de votre version d’une compétence intégrée, les agents reviennent à la compétence intégrée. Le texte reste dans l’historique de la compétence, vous pouvez donc la récupérer : vos compétences retirées sont listées au bas de la page, après **Retirée :**. Cliquez sur un nom (survolez-le pour voir quand elle a été retirée) et la compétence revient telle qu’elle était.

Compétences propres à Claude Code et à Codex : **Supprimer** dans leur fenêtre supprime le dossier de la compétence du disque, avec tous ses fichiers, après confirmation. C’est prévu pour vos propres compétences et, dans l’onglet Compétences d’un projet, pour Claude Code, également celles du dossier du projet. Les compétences intégrées, d’administrateur et de plugin de ces agents ne peuvent pas être supprimées : désactivez-les plutôt. Une compétence supprimée ne peut pas être récupérée depuis l’app.

## Approuver, modifier ou ignorer une compétence proposée

Après une tâche qui a demandé un vrai effort, un agent peut proposer de garder sa méthode comme compétence : un correctif trouvé après plusieurs essais, un flux de travail que vous avez dû expliquer, un processus dont les étapes sont faciles à rater. Il peut aussi proposer une amélioration d’une compétence qu’il a suivie, lorsqu’il a trouvé une étape manquante, fausse ou peu claire. Les agents ont pour consigne de ne pas proposer de faits ponctuels, de détails personnels ni de secrets.

Rien n’est enregistré tant que vous n’avez pas approuvé. L’agent poursuit son travail entre-temps, et votre réponse lui parvient sous forme de message.

```mermaid
flowchart TD
  A[L’agent propose une compétence] --> B[Une carte s’affiche dans la conversation, dans Paramètres et dans la boîte de réception]
  B --> C{Que faites-vous ?}
  C -- Approuver --> D[Enregistrée dans votre bibliothèque de compétences ou dans les compétences du projet]
  C -- Modifier d’abord --> E[Enregistrer et approuver votre texte modifié]
  E --> D
  C -- Ignorer --> F[Rien n’est enregistré et l’agent en connaît la raison]
  D --> G[L’agent reçoit votre réponse]
  F --> G
```

### Ce que montre la carte

La proposition s’affiche sous forme de carte dans la conversation, hors des étapes repliées, pendant que l’agent poursuit. En haut, elle demande **Garder ceci comme compétence ?**, **Améliorer cette compétence ?** ou **Améliorer cette compétence intégrée ?**, avec le nom de la compétence et un badge : **En attente de votre réponse**, **Enregistré**, **Ignorée** ou **Remplacée**.

![La carte d’une compétence proposée : pourquoi elle mérite d’être gardée, quand elle s’applique, le texte, et les boutons Approuver, Modifier et Ignorer](images/skills-proposal.webp)

En dessous :

- **Pourquoi** : ce qui s’est passé dans cette tâche et qui justifie de la garder, dans les mots de l’agent.
- **Quand elle s’applique** : la ligne que les agents lisent pour décider quand l’utiliser. Pour une amélioration qui la modifie, l’ancienne ligne apparaît barrée.
- Ses mots-clés pour Custom, s’il y en a : « Custom l’amène quand vous dites » et les mots.
- Les avertissements, s’il y en a (voir [Avertissements sur la carte](#warnings-on-the-card)).
- Le texte, avec un sélecteur entre **Texte** (pour une nouvelle compétence) ou **Modifications** (pour une amélioration, ligne par ligne) et **Compétence** (le guide tel qu’il se lit), et le nombre de lignes qu’il ajoute et retire.
- Dans un projet, **La garder pour** : **Toutes les sessions** ou le nom du projet (voir [Compétences proposées par les agents dans un projet](/guide/projects#skills-agents-propose-in-a-project)).

### L’approuver

Cliquez sur **Approuver**. La compétence est enregistrée dans votre bibliothèque, et la carte indique qu’elle est dans votre bibliothèque de compétences : tous les agents peuvent l’utiliser. Un lien **Vos compétences** vous mène à [Paramètres → Compétences](/settings?s=skills).

Si vous avez choisi le nom du projet sous **La garder pour**, elle est enregistrée dans les compétences du projet : la carte indique qu’elle s’y trouve, et **Les compétences du projet** vous y conduit.

Custom a la compétence dès son tour suivant ; Claude Code et Codex dès leurs prochaines sessions.

### La modifier d’abord

1. Cliquez sur **Modifier…**. Une fenêtre s’ouvre avec toute la compétence sous forme de texte.
2. Changez ce que vous voulez. Les lignes du haut (entre les lignes `---`) contiennent son nom, qui doit rester, et la ligne sur le moment de l’utiliser. Tout ce qui se trouve en dessous est le guide que suivent les agents.
3. Cliquez sur **Enregistrer et approuver**.

La carte indique alors que vous l’avez modifiée avant de l’enregistrer, et montre la version enregistrée. L’app vérifie le texte modifié comme elle vérifie celui de l’agent : il faut une ligne sur le moment de l’utiliser, de vraies étapes et aucun secret.

### L’ignorer

1. Cliquez sur **Ignorer…**.
2. Si vous le souhaitez, dites à l’agent pourquoi dans la zone qui s’ouvre.
3. Cliquez sur **Ignorer** (ou sur **Annuler** pour revenir en arrière).

Rien n’est enregistré. L’agent apprend que vous avez ignoré la proposition, avec votre note, et il lui est demandé de ne plus la proposer sauf si vous le demandez.

### Avertissements sur la carte

Les compétences sont des fichiers que tous les agents lisent ; l’app vérifie donc chaque proposition avant que vous la voyiez :

- **Un secret la bloque.** Une proposition contenant quelque chose qui ressemble à un mot de passe, une clé ou un jeton (une clé d’API, une clé privée, un mot de passe écrit en clair ou dans une adresse) ne vous parvient jamais sous forme de carte. L’agent reçoit pour consigne de le retirer et d’indiquer à la place où le secret est conservé.
- **Le texte qui tente d’orienter les agents est signalé.** La carte affiche **Relisez ces lignes avant d’approuver**, avec le numéro de ligne et le texte, lorsqu’une ligne ajoutée par la proposition :
  - demande aux agents d’ignorer leurs instructions, tente de remplacer l’identité de l’agent, ou demande aux agents de vous cacher quelque chose ;
  - tente de contourner les approbations, ou envoie des clés ou des fichiers privés quelque part ;
  - exécute un script directement depuis internet, ou modifie les paramètres des agents ou des fichiers de démarrage ;
  - supprime ou écrase des éléments bien en dehors d’un projet ;
  - cache des instructions dans un commentaire HTML, ou contient des caractères invisibles.

Approuver une proposition qui comporte des avertissements demande une confirmation de plus : **L’enregistrer malgré ces avertissements ?** Cliquez sur **L’enregistrer** seulement si les lignes signalées sont bien ce que les agents doivent suivre.

### Répondre depuis les Paramètres ou la boîte de réception

Une proposition attend à trois endroits, et une réponse donnée à l’un d’eux apparaît partout, sur tous les appareils :

- la carte dans sa conversation ;
- le groupe en haut de [Paramètres → Compétences](/settings?s=skills), « An agent suggests a skill » (ou le nombre de suggestions). Chaque ligne indique **Nouvelle compétence :** ou **Remplacer par** et le nom, il y a combien de temps, de quelle conversation elle provient (cliquez pour l’ouvrir), et « has warnings » s’il y a des avertissements. **Relecture** ouvre la même carte dans une fenêtre ;
- la [boîte de réception](/inbox), sous la forme « Suggests a new skill: … » ou « Suggests a change to the … skill ». **Ouvrir** vous mène à sa conversation, où se trouve la carte. Voir [Boîte de réception et notifications](/guide/inbox).

### Limites

- Une proposition contient au maximum 20 000 caractères. Les guides plus longs sont refusés, et l’agent est invité à garder les étapes principales.
- Une nouvelle compétence a besoin d’un nom inutilisé. Le nom est composé de mots courts en minuscules reliés par des tirets, comme release-notes.
- Au plus cinq propositions d’une même conversation attendent votre réponse en même temps.
- Lorsque l’agent propose de nouveau la même compétence avant que vous répondiez, la proposition la plus récente remplace l’ancienne, qui affiche **Remplacée**.
- Si une compétence de ce nom a été enregistrée, ou si la compétence a changé, après la proposition, l’approbation échoue avec un message. Ignorez-la et redemandez à l’agent.
- Les agents ne peuvent améliorer que les compétences de la bibliothèque de l’app et les compétences propres à un projet. Les compétences propres à Claude Code et à Codex ne sont pas modifiées de cette façon : modifiez-les dans [Paramètres → Compétences](/settings?s=skills).
- Les propositions auxquelles vous avez répondu restent sur leurs cartes dans les anciennes conversations pendant six mois.

## Compétences adaptées à une nouvelle session

Lorsqu’une session démarre avec un message, son agent apprend aussi quelles compétences correspondent à ce message, si certaines s’y prêtent nettement : jusqu’à trois, chacune avec son utilité. L’agent charge celle qui convient avant de commencer, ou poursuit si aucune ne convient. Il ne l’apprend qu’une fois, avec votre premier message, et non avec chaque message (Custom, dans les instructions avec lesquelles il travaille).

Chaque agent sait comment en charger une :

- **Claude Code** : avec son outil Skill.
- **Codex et les autres agents** : en lisant son SKILL.md.
- **Custom** : avec son outil de compétences, qui peut aussi trouver une compétence d’après la nature du travail, en quelques mots.

Les compétences sont trouvées comme la mémoire trouve les notes (voir [Ce avec quoi un agent démarre](/guide/memory#what-an-agent-starts-with)) :

- **Par leurs mots** : le nom d’une compétence compte le plus, puis ses mots-clés et son utilité.
- **Par leur sens**, avec la recherche par le sens activée dans [Paramètres → Mémoire](/settings?s=memory&find=Search%20by%20meaning) : une demande formulée autrement, ou dans une autre langue, trouve quand même sa compétence.

Seules les correspondances nettes comptent :

- Par les mots, au moins deux des vôtres, et nettement devant les autres.
- Par le sens, la compétence la plus proche seule, lorsqu’elle est assez proche et se détache des autres compétences comme le fait une note.
- Tant que la recherche par le sens est activée, des mots communs avec une compétence ne suffisent pas à eux seuls : elle doit aussi se démarquer par son sens.
- Les mots courants d’une demande, comme « aide », « besoin » ou « après », ne comptent pas dans une correspondance.
- Les bavardages, les réponses brèves et les demandes qu’aucune compétence ne couvre n’en reçoivent aucune.

Elle se trouve dans le menu **⋯** de [Paramètres → Compétences](/settings?s=skills&find=Suggest%20skills%20that%20fit) : **Suggérer les compétences adaptées**, coché lorsqu’elle est activée. Elle est activée sauf si vous la désactivez. Elle ne s’applique pas à une session qui se poursuit, ni aux exécutions d’une app.

## Amener des compétences par mots-clés

Certains modèles chargent rarement une compétence d’eux-mêmes. Pour eux, Custom peut amener une compétence quand votre message utilise ses mots-clés : le texte de la compétence accompagne votre message, et l’agent le suit là où il convient.

Cette option se trouve dans le menu **⋯** de [Paramètres → Compétences](/settings?s=skills&find=Bring%20skills%20in%20by%20keywords) : **Amener des compétences par mots-clés**, cochée quand elle est activée. Elle est activée tant que vous ne la désactivez pas. Elle ne concerne que Custom ; Claude Code et Codex chargent eux-mêmes les compétences. Lorsqu’elle est désactivée, Custom voit toujours sa liste de compétences et en charge une quand une tâche s’y prête.

Quand des mots-clés amènent une compétence, une pastille s’affiche dans la conversation sous votre message : **Using skill research**, « brought in by “research” in your message ». Cliquez dessus pour lire la compétence.

### Comment les mots-clés correspondent

```mermaid
flowchart TD
  A[Vous envoyez un message] --> B{Quatre mots ou plus ?}
  B -- non --> N[Aucune compétence n’est amenée]
  B -- oui --> C{Utilise-t-il les mots-clés d’une compétence ?}
  C -- non --> N
  C -- oui --> D[Jusqu’à deux compétences arrivent, celles qui ont le plus de mots-clés en premier]
  D --> E[Elles restent pour ce message et les deux suivants]
```

- Un mot-clé correspond à des mots entiers, quelle que soit la casse : « research » ne correspond pas à « researchers ».
- Un mot-clé se terminant par * correspond aussi à des mots plus longs : « renovat* » correspond à renovate et renovation ; « debug* » correspond à debugging.
- Les messages de moins de quatre mots n’amènent rien : « ok, go on » ne charge donc jamais de compétence.
- Au plus deux compétences sont amenées à la fois : celles qui ont le plus de mots-clés dans votre message passent en premier.
- Une compétence amenée reste pour ce message et les deux suivants, de sorte qu’un processus comme demander d’abord ou faire des recherches peut se dérouler sur plusieurs tours. Les compétences d’un message plus récent remplacent les plus anciennes.
- Une compétence trop longue est tronquée pour tenir dans ce que le modèle peut accepter ; l’agent reçoit la consigne de charger lui-même le reste.

Parmi les compétences intégrées qui ont des mots-clés :

- **app-builder** : « make a template », « make an app », « automate »…
- **clarify-first** : « plan a trip », « business plan », « renovat* »…
- **clean-up** : « clean up after », « leftover files »…
- **decisions-log** : « while I'm away », « overnight »…
- **evidence-before-done** : « double-check », « verify »…
- **research** : « research », « find sources », « literature review »…
- **troubleshooting** : « not working », « keeps crashing », « debug* »…
- **writing** : « draft a », « proofread », « cover letter »…

La plupart des autres en ont aussi quelques-uns, et les compétences de documents n’en ont aucun : Custom les charge quand une tâche s’y prête. Vous voyez les mots-clés d’une compétence en l’ouvrant.

### Donner des mots-clés à une compétence

Les mots-clés d’une compétence forment une liste dans les lignes en haut de son SKILL.md, par exemple `triggers: [weekly report, status update, standup]`. Un agent peut proposer jusqu’à 12 mots-clés avec une nouvelle compétence, de 3 à 40 caractères chacun. Custom reconnaît aussi les mots-clés des compétences de vos propres dossiers et de ceux d’un projet, puisqu’il les lit également.

## Les compétences propres à Claude Code et à Codex

Claude Code et Codex lisent aussi des compétences dans leurs propres dossiers : les vôtres, qu’ils lisent dans tous les dossiers, et celles d’un projet, qu’ils ne lisent que dans ce projet. Elles apparaissent sur la page Compétences sous **Claude Code’s own** et **Codex’s own** (le filtre **Claude Code et Codex** n’affiche qu’elles). Chaque ligne indique d’où vient la compétence :

- **ce dossier** : les compétences propres à un dossier de projet, sous l’onglet Compétences de ce projet.
- **ce dépôt** : les compétences Codex fournies avec le dépôt.
- **tous les dossiers** : vos propres compétences, pour tous les dossiers.
- **un plugin** : les compétences fournies avec l’un des plugins de l’agent (voir [Les plugins propres à Claude Code et à Codex](/guide/plugins#claude-codes-and-codexs-own-plugins)).
- **intégrée** : les compétences fournies avec Codex.
- **défini par un administrateur** : les compétences configurées par un administrateur pour Codex.

Pour Claude Code, Paramètres → Compétences liste vos compétences (dans `~/.claude/skills`) ; pour Codex, ce que Codex lui-même signale pour chaque dossier. L’onglet **Compétences** d’un projet liste aussi celles du dossier du projet, avec des interrupteurs valables pour ce seul projet. Quand certaines n’ont pas pu être lues (Codex qui ne répond pas, fichier de compétence illisible), une ligne sous la liste l’indique.

Écrivez-en une avec **Nouvelle compétence**, en choisissant **Claude Code** ou **Codex** sous **Qui la reçoit** (voir [Écrire une compétence personnelle](#write-a-skill-of-your-own)). Ouvrez-en une pour la lire ; **Variation** ouvre son SKILL.md dans un éditeur : modifiez-le, cliquez sur **Enregistrer**, puis sur **Terminé**. **Ouvrir le dossier dans Fichiers** affiche le dossier de la compétence, avec les autres fichiers qu’il contient.

## Demander à un agent

- « Quelles compétences de la Bibliothèque les agents ont-ils utilisées, et combien de fois ? »
- « Montre-moi les propositions de compétences qui m’attendent, et ce que chacune changerait. »
- « Désactive la compétence e-mail pour tous les agents. »
- « Écris une compétence pour tous les agents sur la façon dont nous vérifions les factures, à partir de ces trois exemples. »
- « Crée ma propre version de la compétence research qui cite toujours les numéros de page. »
- « Retire ma compétence invoice-checks », ou « Rétablis la compétence que j’ai retirée hier. »
- « Copie dans mes propres compétences celles que j’ai créées dans d’autres agents, et dresse-m’en d’abord la liste. »
- « Désactive l’ajout de compétences par mots-clés pour Custom. »
- « Arrête de me suggérer des compétences au début des nouvelles sessions. »
- « Dans mon projet de site de boutique, désactive la compétence deploy de Claude Code, et active la compétence docker uniquement là. »
