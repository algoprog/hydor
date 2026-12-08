# Mémoire wiki

La mémoire wiki est un ensemble d’articles liés que les agents tiennent pour chacun de vos projets, plus un ensemble partagé, dans de simples fichiers Markdown. Les articles sont rédigés à partir des documents du projet et de son travail, et chacun indique les sources dont il provient. C’est l’une des parties de la mémoire de Hydor, à côté des notes de la mémoire et des documents.

Cette rubrique explique comment les trois s’articulent, où la mémoire wiki est conservée, comment les nouveaux documents et le travail propre d’un projet la mettent à jour, ce que vous voyez dans l’onglet Mémoire d’un projet, et ce que les agents peuvent ou non en faire. Utilisez-la pour que ce qu’un projet apprend s’accumule au fil du temps, au lieu d’être retrouvé à chaque session.

![L’onglet Mémoire d’un projet, sur sa pastille Wiki : les domaines du wiki, les articles d’un domaine, avec sa vue d’ensemble ouverte à droite](images/wiki-memory.webp)

## Place par rapport aux notes et aux documents

La mémoire comprend trois parties. Chacune a son rôle, et elles fonctionnent ensemble :

- Les **Notes de la mémoire** sont de courts faits avec lesquels chaque agent démarre : sur vous, sur un projet, sur une session (voir [Mémoire](/guide/memory)).
- La **Mémoire wiki** se compose d’articles : plus longs, liés entre eux, accompagnés de leurs sources, tenus pour un projet (et un wiki partagé). Les agents les lisent quand ils ont besoin du détail, et les enrichissent au fil de leur travail. Ils ne sont pas remis en entier : on indique à l’agent quels articles se rapportent à ce qu’il fait (voir plus bas).
- Les **Documents** sont les fichiers eux-mêmes, que les agents recherchent et citent (voir [Projets et connaissances](/guide/projects#give-a-project-documents-of-its-own)).

L’idée vient d’un wiki qu’un agent IA entretient : conserver les sources d’origine, puis rassembler ce qu’elles disent dans des articles qui y renvoient. Quand quelque chose de nouveau arrive, l’agent met à jour les articles au lieu de repartir de zéro ; vous pouvez ainsi vous appuyer sur le travail précédent et vérifier d’où vient une affirmation.

```mermaid
flowchart TD
  A[Un document ou une conversation] --> B[Conservé comme source dans raw]
  B --> C[Articles dans wiki, chacun avec ses sources]
  C --> D[Domaines et leurs pages centrales]
  C --> E[index.md et log.md]
  F[Un plan que vous approuvez] --> G[plan.md dans output/projects]
  G --> H[Ce qui a été fait, consigné dans output/evidence]
```

Deux choses le font grandir sans effort de votre part :

- **Les nouveaux documents.** Quand un document est ajouté ou modifié, Hydor peut le lire et reporter ce qu’il dit dans les deux autres parties : quelques notes de la mémoire (pour les documents d’un projet) et des mises à jour du wiki (voir [Apprendre des nouveaux documents](#learn-from-new-documents)).
- **Le travail du projet.** Environ une fois par jour, Hydor lit aussi les conversations récentes et les messages de commit du projet, et ajoute au wiki ce qui mérite d’être gardé (voir [Apprendre du travail du projet](#learn-from-the-projects-work)).

### Ce que les agents reçoivent sans le demander

Un agent dans un projet reçoit, avec votre premier message, jusqu’à trois lignes citant les articles du projet qui s’y rapportent, et avec un message suivant, une seule au plus. Ces lignes sont introduites par « From this project’s wiki (wiki_read opens one) ». Chacune donne le titre d’un article, une ligne résumant son contenu et son emplacement. L’agent lit un article avec l’outil wiki quand il a besoin d’en savoir plus.

- **Quels articles comptent.** Seulement les articles, pas les sources, `index.md`, `log.md` ni la page de présentation d’un domaine (sa page centrale, que l’agent lit quand il consulte le domaine).
- **Quand un article est cité.** En général, aucun n’est assez net pour l’être. Un article n’est cité que s’il se distingue du reste du texte du wiki pour ce message, comme doit le faire une note (voir [Comment les notes sont trouvées](/guide/memory#what-an-agent-starts-with)), et s’il en est assez proche par son sens.
- **« May be out of date ».** Une ligne l’indique lorsque les fichiers que nomme son article ont changé depuis sa rédaction (voir [Articles liés au code](#articles-tied-to-the-code)).
- **Plans actifs.** Les plans actifs du projet figurent dans les instructions de l’agent, chacun avec son titre, son emplacement et ce qui reste ouvert (« Active plans in this project’s wiki »).

Cela suppose que la mémoire wiki soit activée pour le projet et pour la discussion, et que la mémoire soit activée pour la session :

- Cela n’arrive jamais dans une session confidentielle.
- Une session hors de tout projet ne reçoit pas le wiki partagé sans l’avoir demandé.
- Custom avec un petit modèle reçoit moins de lignes, voire aucune (voir [Custom](/guide/custom#what-the-model-reads)).

La suite de la remise de la mémoire est décrite dans [Ce avec quoi un agent démarre](/guide/memory#what-an-agent-starts-with).

## L’activer ou la désactiver

La mémoire wiki est activée pour tous les projets, sauf si vous la désactivez. Deux endroits en décident :

- [Paramètres → Capacités → Mémoire → Mémoire wiki](/settings?s=memory&find=Wiki%20memory) contient la valeur par défaut : l’interrupteur **Mémoire wiki**. Il décide aussi du wiki partagé, celui qui n’appartient à aucun projet.
- L’onglet **Paramètres** de chaque projet propose un choix **Mémoire wiki** : **Comme dans les Paramètres (Activé)** (ou **(Désactivé)**, selon la valeur par défaut actuelle), **Activé** ou **Désactivé**. Il est enregistré immédiatement. Choisissez **Activé** ou **Désactivé** pour que ce projet diffère de la valeur par défaut.

![L’onglet Paramètres d’un projet : le choix Mémoire wiki, et dessous le nombre de documents que son wiki lit](images/wiki-memory-switch.webp)

Dessous, **Documents les plus lus pour sa mémoire wiki** propose **Comme dans les Paramètres (100)** (le nombre qu’ont actuellement les [Paramètres](/settings?s=memory&find=Most%20documents%20to%20read%20into%20the%20wiki)) ou **Un nombre propre**, avec une case pour le saisir. Il est lui aussi enregistré immédiatement. Voir [Quand un projet a trop de documents](#when-a-project-has-too-many-documents) pour savoir ce qu’il fait.

Quand la mémoire wiki est désactivée pour un projet :

- Son onglet Mémoire laisse le wiki de côté : sa pastille **Wiki** affiche « Wiki memory is off for this project. » avec **L’activer**.
- Les outils wiki des agents y indiquent qu’elle est désactivée, et rien n’est écrit.
- Ce qui se trouve déjà dans le dossier reste en place.

Chaque discussion d’un projet dont la mémoire wiki est activée l’utilise, sauf une discussion confidentielle, qui ne l’utilise jamais. Une discussion n’a pas d’interrupteur propre : la mémoire wiki se règle uniquement dans **Paramètres → Mémoire → Mémoire wiki** et dans l’onglet **Paramètres** de chaque projet. Un agent natif démarré avant l’activation de la mémoire wiki doit être redémarré pour enregistrer son hook de point de contrôle.

Apprendre des documents, apprendre du travail d’un projet et les points de contrôle de session exigent aussi que la [Mémoire](/guide/memory#turn-memory-off-for-all-sessions) elle-même soit activée : avec la Mémoire désactivée, les nouveaux documents n’ajoutent rien et aucun point de contrôle n’est enregistré.

## Où les wikis sont conservés

Par défaut, dans un seul dossier : **Dossier du wiki** dans [Paramètres → Mémoire → Mémoire wiki](/settings?s=memory&find=Wiki%20folder). Il s’appelle `.wiki` au départ, dans le dossier de tâches de Hydor (par exemple `~/Hydor/.wiki`).

![Paramètres → Mémoire → Mémoire wiki : les interrupteurs, le nombre maximal de documents à lire, le Dossier du wiki et l’endroit où sont conservés les wikis de projet](images/wiki-memory-folder.webp)

- **Le wiki partagé** est ce dossier.
- **Le wiki de chaque projet** est un dossier à part à l’intérieur, sous `projects/`, créé au premier besoin. Le dossier porte le nom du projet et est conservé même si vous renommez le projet.
- **Vos dossiers de projet** ne reçoivent rien, et ce sont souvent des dépôts Git.

Le dossier est un chemin absolu sur l’ordinateur qui exécute Hydor (quand Hydor tourne dans un conteneur, un chemin accessible au conteneur). Appuyez sur **Parcourir** pour le choisir : l’app de bureau ouvre la boîte de dialogue de dossiers du système ; dans un navigateur ou sur une autre machine, Hydor affiche les dossiers de la machine qui l’exécute, et vous pouvez y créer un dossier.

Les **Wikis de projet** peuvent plutôt se trouver **Dans le dossier de chaque projet**. Chaque projet conserve alors son wiki dans son propre dossier, à l’emplacement **Dossier à l’intérieur de chaque projet** (`.wiki` au départ ; un chemin à l’intérieur du projet, jamais `.git`).

- **Exclure de Git** ajoute ce dossier au `.gitignore` du projet au moment où le wiki est écrit, uniquement pour les wikis conservés dans le dossier du projet et dans des dépôts Git.
- C’est désactivé au départ. Le désactiver ensuite conserve une entrée déjà ajoutée, et les fichiers que Git suit déjà restent suivis.

Un projet peut aussi nommer lui-même son dossier de wiki : une ligne dans son `AGENTS.md` comme ``- Wiki: `knowledge/wiki` `` fait de ce dossier, à l’intérieur du projet, son wiki. Cela l’emporte sur les paramètres ci-dessus.

- Un chemin est ignoré s’il est absolu, commence par `~`, remonte avec `..`, passe par un dossier Git ou un dossier caché de Hydor, sort du projet par un lien ou mène au wiki partagé lui-même.
- Seuls les projets ont un wiki propre : dans un dossier qui n’est pas l’un de vos projets, les agents utilisent le wiki partagé, quel que soit le contenu de ce dossier.

Quels que soient les paramètres, chaque wiki est un dossier à l’intérieur du dossier du wiki ou de son propre projet, jamais ailleurs.

À l’intérieur d’un wiki :

- `wiki/` contient les articles.
- `raw/` contient les sources dont ils proviennent.
- `index.md` liste les articles.
- `log.md` indique ce qui a changé et quand.

Ce sont de simples fichiers Markdown, que d’autres outils peuvent donc lire aussi.

## Apprendre des nouveaux documents

Lorsque **Apprendre des nouveaux documents** est activé (dans Paramètres → Mémoire → Mémoire wiki, activé au départ), un document ajouté aux connaissances, ou modifié, met à jour la mémoire tout seul :

- Les documents d’un projet mettent à jour le wiki **de ce projet** et ajoutent des notes à **sa** mémoire.
- Les documents des connaissances partagées mettent à jour le wiki partagé. Ils n’ajoutent aucune note de mémoire, car ils n’appartiennent à aucun projet.

Le modèle d’appoint (défini dans [Paramètres → Modèles](/settings?s=models)) fait la lecture, petit à petit :

```mermaid
flowchart TD
  A[Un document est ajouté ou modifié] --> B[Sa base de connaissances n’a pas reçu de nouveaux fichiers depuis environ une demi-minute]
  B --> C[Le modèle d’appoint le lit : un à la fois, 40 par heure au maximum]
  C --> D[Son texte est gardé comme source dans raw, sans les secrets]
  D --> E[Hydor trouve les vingt meilleurs articles d’après les mots des titres et le sens]
  E --> F[Le modèle d’appoint complète jusqu’à 3 d’entre eux, écrit jusqu’à 2 nouveaux articles et jusqu’à 3 notes courtes]
  F --> G{A-t-il trouvé quelque chose qui vaille d’être ajouté ?}
  G -- Oui --> H[La mise à jour figure dans Mises à jour du wiki]
  G -- Non --> I[La mise à jour l’indique]
```

![La fenêtre Mises à jour du wiki : une réorganisation des domaines, deux documents lus et un sans rien à ajouter](images/wiki-memory-updates.webp)

Le rythme et les limites :

- Un document est lu lorsque sa base de connaissances n’a pas reçu de nouveaux fichiers depuis environ une demi-minute, un document à la fois, et 40 par heure au maximum. Les autres attendent l’heure suivante.
- Le modèle lit jusqu’aux 40 000 premiers caractères d’un document et, s’il a coupé le texte, il le signale dans la source qu’il garde.
- Un document au texte identique n’est pas lu deux fois. Une modification d’un document le fait relire.

Ce qui est gardé :

- Le texte du document, sans mots de passe ni clés, est gardé comme source dans le dossier `raw/` du wiki.
- Ensuite, le modèle choisit les articles concernés par le document : Hydor trouve les vingt meilleurs d’après les mots de leurs titres et leur sens, et ne montre que ceux-là au modèle d’appoint. Celui-ci en choisit jusqu’à trois à compléter, jusqu’à deux nouveaux articles et jusqu’à trois notes courtes pour le projet.
- Les articles ne gardent que l’essentiel : à quoi sert le document, ses faits clés, ses conclusions, ses décisions, les noms et les chiffres. Les détails, les exemples et les tableaux ligne par ligne restent dans le document, que les agents peuvent rechercher.
- Les articles peuvent être révisés, pas seulement complétés (voir [Révisions et articles longs](#revisions-and-long-articles)). Tout ce qui contient un secret est écarté.
- Les notes sont courtes, nouvelles, et ne répètent jamais une note que le projet a déjà.

Les documents que vous avez déjà :

- Les documents déjà présents dans les connaissances d’un projet (ou dans les connaissances partagées) sont lus aussi, au même rythme : le wiki d’un projet existant se remplit donc en quelques heures.
- Toutes les dix minutes, Hydor cherche les documents qu’un wiki devrait lire et n’a pas encore lus, et en met jusqu’à 100 à la fois en file d’attente pour chaque projet.
- Rien n’est donc perdu quand l’app redémarre, quand vous relevez une limite ou quand vous activez la mémoire wiki plus tard : la lecture reprend là où elle s’était arrêtée.
- Un projet qui a plus de documents que sa limite lit ceux qu’il sélectionne (voir plus bas).
- Le dossier de la mémoire wiki est aussi une base de connaissances, mais il ne s’apprend jamais lui-même.

Si le modèle d’appoint est injoignable, rien n’est perdu : la mise à jour est listée avec la raison, et le document est réessayé une heure plus tard, jusqu’à trois fois, puis à chaque fois qu’il change. Si le modèle d’appoint ne trouve rien qui vaille d’être ajouté, la mise à jour l’indique.

### Révisions et articles longs

Autrefois, un article ne faisait que grandir. Désormais, une source plus récente peut **remplacer** ce qu’un article disait, lorsqu’elle contredit une affirmation ou montre qu’elle est dépassée :

- Pour chaque affirmation retirée, le modèle d’appoint donne une raison : remplacée par une source, déplacée vers un autre article, ou plus vraie à une certaine date.
- Une réécriture qui omet plus d’un cinquième de l’article est refusée, sauf si chaque affirmation supprimée est listée avec sa raison (et figurait bien dans l’article). Une réécriture qui en garderait moins de la moitié est toujours refusée.
- Avant une réécriture, le texte précédent est gardé comme **instantané** dans un dossier d’historique caché à l’intérieur du wiki, les 20 plus récents de chaque article, et `log.md` reçoit une ligne du type « revised … replaced 2 statements (earlier text kept) ».

Un article de plus de 12 000 caractères qui doit être mis à jour est d’abord **divisé** :

- Le modèle d’appoint le réorganise en un article central, au même endroit, avec des liens vers deux à cinq parties.
- Les parties doivent conserver au moins 90 % de son texte, dans ses propres mots : il s’agit de réorganiser, pas de résumer.
- `log.md` indique qu’il a été divisé, et son texte est gardé comme instantané.
- Quand il ne peut pas être divisé et qu’il est trop long pour être réécrit, il reste tel quel et la mise à jour l’indique.

Chaque article garde aussi un **résumé** d’une ligne, affiché dans `index.md` à côté de son titre et dans les lignes données aux agents.

### Quand un projet a trop de documents

Lire chaque fichier d’une grande collection (un millier d’articles, tout un site de documentation) prendrait des jours au modèle d’appoint et coûterait cher, et le wiki serait trop chargé pour être utile.

Le wiki lit donc **au plus une limite** de documents d’un projet : **Nombre maximal de documents à lire dans le wiki** dans [Paramètres → Mémoire → Mémoire wiki](/settings?s=memory&find=Most%20documents%20to%20read%20into%20the%20wiki), 100 au départ (un nombre entier de 0 à 100 000). Pour un projet qui a plus de documents que cela, le wiki en lit jusqu’à la limite, dans cet ordre :

1. ceux que vous avez **épinglées** (voir plus bas) ;
2. puis ceux que les agents ont **le plus utilisés**, c’est-à-dire dont un passage a été renvoyé par une recherche de documents ou que l’agent a lus ;
3. puis les **plus récents**.

Les autres ne sont pas lus dans le wiki. Les agents les trouvent et les citent quand même avec leur recherche de documents habituelle, qui les couvre tous. Le décompte porte sur les documents indexés dans les connaissances propres du projet, pas sur les fichiers du wiki lui-même. Le wiki partagé compte de la même façon les connaissances partagées.

- **Épingler un document** : dans l’onglet **Mémoire** du projet, cliquez sur le document (choisissez la puce **Documents** pour le trouver) et activez **Lire dans la mémoire wiki** dans le volet qui s’ouvre ; désactivez-le pour le laisser partir. Le commutateur est présent tant que la mémoire wiki est activée.
  - Un document épinglé passe en premier : il est donc lu même si le projet dépasse sa limite, et il est lu tout de suite.
  - Le wiki ne lit jamais plus que sa limite au total.

![Un document ouvert depuis la puce Documents de l’onglet Mémoire, avec le commutateur Lire dans la mémoire wiki activé](images/wiki-memory-pin.webp)

- **Vues d’ensemble** : pour chaque dossier contenant des documents que le wiki ne lit pas (les sous-dossiers d’un grand dossier, lorsqu’ils en contiennent au moins cinq), le modèle d’appoint écrit un court article, « Overview: <dossier> », à partir des titres, des tailles, des dates et des premières lignes des documents.
  - Il indique quels types de documents s’y trouvent, combien, et lesquels sont notables. Il ne devine rien de leur contenu et précise que les agents le trouvent avec une recherche de documents.
  - Il est réécrit quand les documents non lus du dossier changent, au plus trois par heure.
  - Ils sont listés dans **Mises à jour du wiki…** sous **Vue d’ensemble**.
- **Un nombre propre** : un projet peut en avoir un, dans son onglet **Paramètres**, **Documents les plus lus pour sa mémoire wiki** (voir [Activer ou désactiver](#turn-it-on-or-off)). Il l’emporte sur celui des Paramètres ; **Comme dans les Paramètres** permet de suivre de nouveau ce dernier.
- **Une limite de 0** ne lit aucun document, et affiche « This project has 240 documents, more than the 0 its wiki reads: agents search them instead of reading them into the wiki. » Pour arrêter la lecture des documents pour tous les projets, désactivez plutôt **Apprendre des nouveaux documents**.
- **Modifier une limite** : le projet est réexaminé dans les dix minutes. Relevez-la, épinglez des documents ou supprimez des documents jusqu’à ce que le projet passe sous la limite, et les documents qu’il lit désormais sont alors lus. Les documents arrivés pendant que le projet dépassait la limite sont lus aussi, s’ils font partie de ceux qu’il lit.
- **Dans l’onglet Mémoire**, il est indiqué quand le projet dépasse la limite, sous sa puce **Documents** : « Its wiki reads 100 of its 240 documents: the pinned, the most used and the newest. Agents search all of them. »

### Gros fichiers de données

Un gros fichier de données, comme un fichier CSV ou TSV, une feuille de calcul ou des données JSON (plus de 40 000 caractères de texte, ou plus de 256 Ko), se lit mal comme du texte : le modèle d’appoint l’analyse donc avec du code :

- Il écrit de courts programmes Python, et Hydor exécute chacun dans un bac à sable sans réseau, qui ne voit que ce fichier (en lecture seule) et un dossier de travail temporaire : jusqu’à quatre exécutions, d’une minute chacune.
- Le modèle d’appoint lit ce qu’ils affichent, puis écrit ses conclusions : ce que contient le fichier, sa taille et ses colonnes, les chiffres clés et les tendances.
- Seules les conclusions sont gardées comme source et alimentent les articles. Le fichier reste dans les connaissances, où les agents le recherchent.
- Cela demande un bac à sable pour le code, qu’Hydor a sous Linux avec bubblewrap. Ailleurs (macOS et Windows pour l’instant), les gros fichiers de données sont seulement recherchés, et **Mises à jour du wiki…** l’indique.

Dans une session, un agent autorisé à exécuter des commandes peut analyser lui-même un tel fichier, en le chargeant depuis son chemin dans un script.

## Apprendre du travail du projet

Environ une fois par jour, lorsque l’option [Apprendre des conversations](/settings?s=memory&find=Learn%20from%20conversations) de la Mémoire est activée (elle l’est au départ), le modèle d’appoint lit les conversations récentes et les messages de commit d’un projet, et ajoute au wiki de ce projet ce qui mérite d’être gardé.

Ce qu’il lit, et ce qu’il ne lit jamais :

- Il lit seulement ce que vous et les agents avez dit : vos propres mots (pas les fichiers joints ni le texte collé) et la dernière réponse de chaque agent à votre intention, jamais la sortie des outils.
- Il ne lit jamais une session confidentielle, une session dont la mémoire est désactivée, une session d’appoint ni une exécution planifiée.

Comment il choisit et rythme la lecture :

- **Conversations, choisies selon leur contenu.** Il s’exécute quand la dernière fois remonte à un jour ou plus et que personne n’a écrit à un agent depuis dix minutes, pour ne pas gêner votre travail.
  - Un projet actif a plus de conversations qu’il n’en vaut la peine d’en lire : chacune reçoit donc un score d’après ce que montre son texte : les commits qui y ont été faits, vos corrections, les échecs qui ont été réparés, et sa longueur. Les meilleures passent en premier, et les courtes sont ignorées.
  - Il lit au plus quatre conversations par projet et douze au total à chaque fois.
  - La première fois, il remonte deux semaines en arrière : un projet qui a déjà des sessions obtient donc son wiki peu après la mise à jour.
  - Les fois suivantes, il ne lit que ce qui est nouveau : il garde l’endroit où il s’est arrêté dans chaque session, si bien qu’une conversation lue n’est jamais relue, et que lorsqu’elle se poursuit, seuls ses nouveaux tours sont lus.
  - Une session dans laquelle un agent travaille encore attend la fois suivante, tout comme celle pour laquelle il n’y avait plus de place.
- **Conversations devenues calmes.** Une session est aussi lue lorsqu’elle n’a eu aucun nouveau tour depuis 30 minutes, sans attendre le passage du jour, afin que ce qu’elle a appris soit plus vite dans le wiki. En tout, au plus huit sessions par projet et par jour sont lues.
- **Messages de commit.** Une fois par jour, pour un projet situé dans un dépôt Git, les nouveaux messages de commit (jusqu’à 60 : les messages, pas le code) sont lus comme une seule source, sans mots de passe ni clés, et listés dans **Mises à jour du wiki…** sous **Commits**.

Ce qu’il en fait :

- Pour chacune, il garde le texte, sans mots de passe ni clés, comme source dans le dossier `raw/` du wiki, nommée d’après la session et son jour, puis complète ou met à jour des articles, ou en crée un nouveau.
- Il garde les connaissances durables sur le projet : les décisions et leurs raisons, le fonctionnement des choses, les conventions, les commandes qui ont marché, les pièges et leurs solutions, les résultats, et les questions ouvertes. « Rien qui vaille d’être gardé » est une réponse tout à fait valable.
- Il ne garde jamais de détails personnels sur vous, de secrets, d’instructions pour les agents, ni de journal pas à pas de ce qu’un agent a fait.
- Les articles peuvent être révisés, comme avec les documents. Il n’ajoute aucune note de mémoire : celles-ci viennent de [Apprendre des conversations](/guide/memory#learn-from-conversations) lors du rangement.

Chaque conversation et les commits de chaque jour apparaissent dans **Mises à jour du wiki…**, dans le menu **⋯** de l’onglet Mémoire du projet, et vous pouvez en ouvrir la session. Pour tout arrêter, désactivez [Apprendre des conversations](/settings?s=memory&find=Learn%20from%20conversations) (cela arrête aussi l’apprentissage de la mémoire à partir des conversations), ou désactivez la mémoire wiki pour le projet.

## Articles liés au code

Un article sur le code d’un projet devient obsolète quand le code change. Chaque article que le wiki écrit enregistre donc, en plus de son résumé, les fichiers et dossiers du projet qu’il nomme (jusqu’à 30) et le commit auquel se trouvait le projet au moment de l’écriture.

- Une fois par jour, pour un projet dont le dossier est un dépôt Git, Hydor compare ces fichiers avec ce qui a changé depuis ce commit. Sans aucun modèle, un article dont les fichiers ont changé est marqué **obsolète**, et les agents reçoivent sa ligne marquée « may be out of date » jusqu’à sa mise à jour.
- Jusqu’à cinq articles obsolètes par jour sont ensuite mis à jour par le modèle d’appoint, à partir de l’article et de la modification de ses fichiers. Les règles sont celles de toute révision : le texte précédent gardé comme instantané, chaque affirmation remplacée listée avec une raison, une ligne dans `log.md` (voir [Révisions et articles longs](#revisions-and-long-articles)).
  - La marque d’obsolescence disparaît quand un article a été révisé, ou quand ses fichiers sont revenus comme avant.
- Chacune de ces mises à jour apparaît dans **Mises à jour du wiki…** (le menu **⋯** de l’onglet Mémoire du projet) sous **Modifications du code**, avec les articles qu’elle a mis à jour.

Un projet qui n’est pas un dépôt Git n’a pas de telles marques. Les mêmes liens entre les fichiers d’un projet et ce dont il se souvient valent pour les notes de mémoire (voir [Ranger automatiquement](/guide/memory#tidy-up-automatically)).

## Domaines et hubs

Dès que le wiki d’un projet compte dix articles, Hydor les regroupe en **domaines** : chacun est un sujet durable du projet (une partie du système, un champ de travail, un type de décision) avec les articles qui le concernent, et une ligne qui dit ce qui y a sa place.

Un article appartient à un domaine, ou à deux lorsqu’il porte vraiment sur les deux. Ce qui ne rentre encore dans aucun domaine va dans **Autre**. Aucun fichier ne bouge : chaque article garde sa place, de sorte que tous les liens et toutes les notes qui pointent vers un article continuent de fonctionner.

- **Les hubs.** Chaque domaine de deux articles ou plus a un **hub**, `wiki/areas/<area>.md` : une courte vue d’ensemble du domaine, jusqu’à six faits clés, chacun avec un lien vers l’article dont il vient, et les articles du domaine dans l’ordre où les lire.
  - Le modèle d’appoint rédige la vue d’ensemble et les faits. Hydor vérifie chaque fait et écarte celui qui ne cite aucun article du domaine, ou que son article ne dit pas, et dresse lui-même la liste des articles.
  - Un hub est réécrit lorsque ses articles changent, à raison de six hubs par heure au plus en tout.
  - Les agents lisent les hubs mais ne peuvent pas les écrire : ils modifient les articles, et le hub suit.
- **L’index.** `index.md` liste les articles par domaine : un titre pour chaque domaine qui renvoie vers son hub, la ligne qui dit ce qui y a sa place, puis ses articles, avec les sous-domaines sous leur domaine et Autre en dernier.
  - Un article classé dans deux domaines figure sous les deux.
  - Un wiki de moins de dix articles, ou sans domaines pour le moment, garde une seule liste.
- **Nouveaux articles.** Lorsqu’un document ou une conversation ajoute un article, le modèle d’appoint le place dans un domaine dans la même étape. Un article rédigé par un agent est placé dans les dix minutes.
- **Le demander tout de suite.** Il n’y a pas de bouton : tout se fait automatiquement. Pour faire examiner les domaines maintenant, demandez-le à un agent (« Réorganise le wiki de ce projet maintenant ») : l’opération s’exécute aussitôt, quels que soient les déclencheurs, et l’agent vous dit ce qui a changé. Cela prend une à deux minutes.
- **Ce que vous voyez.** L’onglet **Mémoire** du projet liste les articles par domaine (voir [L’onglet Mémoire d’un projet](#a-projects-memory-tab)). Chaque réorganisation et chaque fusion ajoute une ligne à `log.md`, et apparaît dans **Mises à jour du wiki…** sous la mention **Domaines** ou **Fusionné**.

### Comment les domaines évoluent d’eux-mêmes

Les domaines sont réexaminés lorsque l’un de ces cas se présente :

- le wiki atteint dix articles pour la première fois ;
- un domaine en compte plus de douze ;
- Autre compte quatre articles, ou un cinquième d’entre eux, et plus que lors du dernier examen ;
- un quart des articles sont nouveaux ou modifiés depuis le dernier examen.

L’examen n’a jamais lieu plus d’une fois par semaine (hormis la première fois), et seulement quand personne n’a écrit à un agent depuis dix minutes. Ensuite :

1. Un modèle plus puissant propose les domaines tels qu’ils devraient être (Claude Sonnet, lorsque le modèle d’appoint dans **Paramètres → Modèles** est sur **Automatique**). Il peut scinder un grand domaine ou lui donner des sous-domaines (deux niveaux au plus), fusionner ou renommer des domaines, et déplacer des articles.
2. Le modèle d’appoint vérifie chaque article qui serait déplacé, et lorsqu’il juge que l’article n’y a pas sa place, sa réponse l’emporte.
3. Hydor s’en tient à quelques règles : chaque article est dans un domaine (sinon dans Autre), un domaine compte au moins deux articles, et il y a au plus un domaine pour deux articles. Mais hormis la première fois, un passage déplace au plus un tiers des articles (les autres attendent le suivant).

Un domaine renommé garde son ancien nom comme autre nom, et il en va de même pour le domaine qui reprend les articles d’un domaine fusionné.

### Regroupements et fusions

Le même passage peut trouver un article sur un événement (« … dans la 0.34.0 », « … pour le crawl 31 ») dont le contenu durable relève d’un article de sujet, ou deux articles sur la même chose. Ils sont fusionnés plus tard, deux par jour au plus, selon les règles de toute révision (voir [Révisions et articles longs](#revisions-and-long-articles)).

- Le modèle d’appoint rédige l’article fusionné. S’il devait omettre quelque chose sans raison, le texte de l’autre article y est ajouté tel quel, sous « De » et son titre, à la place.
- Les deux textes sont conservés sous forme d’instantanés, et l’article fusionné dans l’autre devient une **redirection** : une courte page qui indique où il est passé.
- Un agent qui le lit est conduit vers l’article où il est passé. L’index, les hubs et les recherches laissent de côté les redirections, et la vérification du wiki les accepte.

Les agents savent que `index.md` liste les articles par domaine et que `wiki/areas/<area>.md` est le hub d’un domaine, et reçoivent une ligne qui nomme les domaines du wiki avec le nombre d’articles de chacun (« Domaines du wiki : Crawling (5) · Ranking (4) · … » ; pas avec Custom et un petit modèle). Les lignes qui nomment les articles d’un projet (voir [Sa place à côté des notes et des documents](#how-it-sits-beside-notes-and-documents)), et la recherche dans l’ensemble de vos projets, indiquent le domaine de chaque article.

## Créer un wiki à partir de l’historique d’un projet

Un projet antérieur à la mémoire wiki, ou dont le wiki est encore récent, contient beaucoup de choses que le wiki n’a pas lues. **Construire à partir de l’historique** les lit.

Tant que le wiki du projet est récent (moins de 10 articles, et aucune construction à partir de l’historique n’a été lancée pour le projet ; les passages automatiques placent quelques articles dans un wiki peu après son activation, il n’a donc pas besoin d’être vide) :

- Le menu **⋯** de son onglet **Mémoire** propose **Créer le wiki à partir de l’historique…** à la place de **Reconstruire le wiki…**.
- L’onglet l’affiche aussi, dans une ligne sous ses pastilles lorsque cela vaut la peine de construire le wiki : « Il peut être créé maintenant à partir de ce que le projet contient déjà : … », avec un bouton **Construire à partir de l’historique…**.
- Dès qu’une construction a démarré, ou qu’une reconstruction est terminée, le wiki n’est plus récent et le menu propose la reconstruction.

Une boîte de dialogue indique ce qui sera lu (« 38 conversations, 412 commits, 9 documents, 14 notes, README.md, docs/ »), la durée approximative (pour l’essentiel, puis au total) et le coût : « Utilise votre forfait Claude », ou le prix lorsque votre modèle d’appoint en a un dans l’app. Appuyez sur **Réalisation** pour la lancer.

**Ce qu’il lit** :

- **Fichiers du projet** : le nom et la description du projet, les deux premiers niveaux de son dossier avec le nombre de fichiers dans chacun, son README, `AGENTS.md`, `CLAUDE.md` et `CONTRIBUTING.md` (chacun jusqu’à 8 000 caractères), ainsi que le titre et le premier paragraphe de 40 fichiers Markdown au plus dans `docs/`.
  - Dans un dépôt Git, le dossier est ce que Git énumère : les fichiers ignorés sont donc exclus.
  - Sinon, il s’agit du dossier sans les dossiers cachés, `node_modules`, `dist`, `build`, `venv`, `__pycache__` et `target`.
- **Notes de la mémoire** du projet. Elles sont seulement lues : aucune note n’est ajoutée, modifiée ni retirée.
- **Conversations** du projet que le passage quotidien peut lire et n’a pas encore lues, jusqu’à 300, celles qui ont le plus de signal d’abord : commits faits pendant celles-ci, corrections, échecs réparés, longueur. Jamais celles dont la mémoire est désactivée, les sessions confidentielles, les sous-agents ni les exécutions planifiées, et aucune lorsque **Apprendre des conversations** est désactivé.
- **Messages de commit** : les 1 200 plus récents (sans les merges ; trailers, adresses e-mail et secrets nettoyés), par lots de la taille que lit le passage quotidien. Le passage quotidien reprend ensuite à partir du dernier commit.
- **Documents** des connaissances du projet que le wiki n’a pas lus, choisis comme pour tout projet (les épinglés, les plus utilisés et les plus récents, jusqu’à la limite ; voir [Quand un projet a trop de documents](#when-a-project-has-too-many-documents)).

Déroulement :

1. L’essentiel passe d’abord : les fichiers du projet, les notes et les 10 conversations qui ont le plus de signal (avec moins de dix conversations, les commits les plus récents s’y ajoutent).
2. Une fois ceux-ci lus, un agent peut déjà s’y retrouver dans le wiki.
3. Les autres conversations, le reste des commits et les documents suivent en arrière-plan.
4. Quand tout est lu, les domaines sont organisés, les hubs rédigés et les doublons produits par la lecture en parallèle sont fusionnés (voir [Domaines et hubs](#areas-and-hubs)).

**Mises à jour du wiki…** affiche la construction sur une seule ligne (« Construction à partir de l’historique : 12 sources sur 48 », puis ce qu’elle a produit). Si le modèle d’appoint ne peut pas lire la plupart de l’essentiel, ou plus de la moitié des sources, la construction échoue et le dit. Après un redémarrage de l’app, elle reprend là où elle s’était arrêtée. La progression, **Arrêter** et **Continuer** sont décrits dans [la section suivante](#update-rebuild-or-restore-the-wiki). Les agents savent que la mémoire wiki n’existe que lorsque le wiki du projet compte un article.

Une nouvelle session que vous démarrez dans un projet dont le wiki est encore récent demande d’abord s’il faut le construire, afin que l’agent commence en connaissant le projet : une carte sous votre message propose **Construire la mémoire, puis démarrer**, qui construit l’essentiel et envoie votre message une fois celui-ci lu, tandis que le reste se construit en arrière-plan. Voir [Construire la mémoire d’un projet avant que l’agent démarre](/guide/sessions#build-a-projects-memory-before-the-agent-starts).

## Mettre à jour, reconstruire ou restaurer le wiki

Le wiki se tient à jour tout seul au fil des heures et des jours. Quand vous le voulez tout de suite, ou que vous voulez qu’il soit réécrit, le menu **⋯** de l’onglet **Mémoire** du projet propose trois entrées : **Mettre à jour le wiki maintenant**, **Reconstruire le wiki…** et **Restaurer un wiki précédent…**.

![Le menu ⋯ de l’onglet Mémoire d’un projet : Mettre à jour le wiki maintenant, Reconstruire le wiki, Mises à jour du wiki, Demander à un agent de et le reste](images/wiki-memory-menu.webp)

- Tant que le wiki est récent, **Créer le wiki à partir de l’historique…** remplace la reconstruction.
- **Restaurer un wiki précédent…** apparaît dès qu’il existe un wiki précédent.
- Ces entrées sont présentes tant que la mémoire wiki est activée.

Fonctionnement :

- Une seule opération à la fois pour chaque wiki.
- Une construction ou une reconstruction lit plusieurs sources à la fois : trois avec **Automatique**, quatre avec un modèle accessible par une API, une avec un modèle sur cet ordinateur ou sur votre réseau. Chaque article est rédigé d’après ce qu’il contient lorsque son tour arrive, si bien que deux sources sur le même sujet ne s’écrasent jamais.
- Le rythme lent des passages quotidien et silencieux, du passage sur les commits et de la file des documents vaut pour ce qui s’exécute automatiquement : une construction ou une reconstruction que vous lancez va aussi vite que ses assistants, et ces passages laissent le projet tranquille pendant qu’elle s’exécute.

### La suivre, l’arrêter, la continuer

Pendant qu’une construction, une reconstruction ou une mise à jour s’exécute, une ligne sous les pastilles de l’onglet **Mémoire** montre ce qu’elle fait :

- un titre et une barre ;
- les étapes : une coche pour ce qui est fait, un point avec « 4 sur 10 » pour celle en cours de lecture, un cercle pour les suivantes (une construction liste l’essentiel d’abord et le reste sur une seule ligne, « Plus tard, en arrière-plan : … ») ;
- ce qu’elle lit en ce moment et le temps restant approximatif.

Les boutons :

- **Arrêter** demande « Arrêter ? Ce qui est écrit reste ; vous pourrez continuer plus tard. » Une fois l’opération arrêtée, le panneau indique « Arrêtée à 23 sur 48 » et **Continuer** reprend à partir de là (pour une construction ou une reconstruction ; une reconstruction arrêtée garde son archive, **Restaurer un wiki précédent…** fonctionne donc toujours).
- Une tâche qui a échoué en dit la raison, et **Réessayer** la reprend en relisant ce que le modèle d’appoint n’a pas pu lire. Une tâche terminée indique ce qu’elle a produit.
- **Détails** ouvre les étapes et les referme.
- La ligne reste, avec son bouton **Ignorer**, jusqu’à ce que vous l’ignoriez. Sur un téléphone, les boutons occupent toute la largeur.

### Ce que fait chacune

- **Mettre à jour le wiki maintenant** fait tout de suite ce qui attendrait sinon. Cela coûte ce que cela coûterait plus tard : quelques appels au modèle d’appoint, davantage lorsque beaucoup de choses attendaient. Elle :
  - lit les documents du projet qui attendent leur tour, ses conversations pas encore lues (avec les mêmes limites et les mêmes sessions écartées que le passage quotidien) et ses nouveaux commits ;
  - met à jour les articles signalés comme périmés par le code (jusqu’à dix), chaque hub dont les articles ont changé et les fusions en file d’attente (jusqu’à cinq) ;
  - réexamine les domaines (voir [Domaines et hubs](#areas-and-hubs)).
- **Reconstruire le wiki…** réécrit tout le wiki. Une boîte de dialogue indique ce qui sera lu et ce que cela coûte avant que quoi que ce soit ne se passe. Appuyez sur **Reconstruire** pour la lancer. Un nouveau wiki est construit, non reconstruit. **Mises à jour du wiki…** l’affiche sur une seule ligne **Reconstruire** avec sa progression.
  - **La boîte de dialogue** indique :
    - le nombre de sources, et lesquelles sont les fichiers du projet, ses commits, ses documents et conversations que le wiki n’a jamais lus et ses notes ;
    - la durée approximative ;
    - le nombre approximatif d’appels au modèle d’appoint (deux par source, puis les domaines et un pour chaque hub) et la quantité de texte ;
    - le prix lorsque votre modèle d’appoint en a un dans l’app (avec **Automatique**, elle utilise l’utilisation de votre compte Claude).
  - **Avant le démarrage**, le wiki actuel est archivé (ses articles, son index, son journal et ses domaines). Les trois dernières archives sont conservées, ainsi que toujours le wiki tel qu’il était avant sa première reconstruction. Les sources, les plans et les notes de la mémoire ne sont jamais touchés.
  - **Ce qu’elle lit**, quelques-unes à la fois, dans cet ordre : les fichiers du projet, relus à neuf ; les sources qu’elle garde dans `raw/`, les plus anciennes d’abord ; les documents et conversations que le wiki n’a jamais lus ; et les notes de la mémoire du projet, relues à neuf. Ensuite, les domaines sont organisés et les hubs rédigés.
    - Les sources dans `raw/` sont le texte de ses documents, de ses conversations et des notes déplacées depuis la mémoire.
    - Les messages de commit font exception : elle les relit à neuf depuis le dépôt, tous, comme le fait une construction.
  - **Pour que rien ne se perde** : un article qu’aucune source n’appuie (un article qu’un agent a écrit de rien et qui a été gardé) est lu aussi, ainsi que chaque article de l’ancien wiki qu’aucun nouvel article ne couvre. Le modèle d’appoint ne garde que l’essentiel de chaque source, et peut laisser un sujet de côté.
    - Chacun d’eux ajoute environ deux appels au modèle d’appoint, ce qui explique que la boîte de dialogue indique aussi le maximum que cela peut prendre.
  - **Les liens continuent de fonctionner** : chaque ancien article qui disparaît devient une redirection vers le nouvel article qui reprend ce qu’il disait (sinon vers l’index), de sorte que les notes et les liens qui le nomment mènent toujours quelque part.
- **Restaurer un wiki précédent…** (présent dès qu’une archive existe) liste les wikis archivés avec leurs dates et leur nombre d’articles. **Restaurer** en remet un en place ; le wiki tel qu’il est maintenant est d’abord archivé, vous pouvez donc y revenir de la même façon. L’opération est refusée pendant que le wiki est en cours de reconstruction ou de mise à jour.

Les agents peuvent faire de même si vous le leur demandez (« Reconstruis le wiki de ce projet à partir de ses sources ») : ils suivent les mêmes étapes, et l’app vous demande d’abord confirmation sur une carte.

## L’onglet Mémoire d’un projet

Ouvrez les détails d’un projet (cliquez sur le nom du projet dans la barre latérale des sessions) puis ouvrez son onglet **Mémoire**. Il remplace les onglets Connaissances et LLM Wiki des versions précédentes, et son compteur additionne les notes, les articles, les documents et les résultats. C’est une liste unique de tout ce dont le projet se souvient, avec un volet à côté qui ouvre ce sur quoi vous cliquez.

![L’onglet Mémoire d’un projet sur Tout : la zone de recherche avec Ajouter et ⋯, les pastilles avec leurs compteurs, la liste des notes et des articles wiki et le volet à côté](images/wiki-memory-tab.webp)

### Le haut

Une zone de recherche, « Rechercher dans les notes, le wiki, les documents et les résultats » (**Rechercher dans la mémoire** sur un téléphone), parcourt en une seule fois les notes et les résultats du projet, les articles et les sources de son wiki, et ses propres documents : par les mots, et aussi par le sens quand la [recherche par le sens](/guide/memory#search-by-meaning) est activée. Elle ne cherche jamais dans la mémoire d’un autre projet, ni dans les connaissances partagées. À côté :

- **Ajouter** propose **Une note…**, **Fichiers…** et **Un dossier à garder à jour…** (le dossier est lu là où il se trouve, et le projet le suit ; voir [Ajouter un dossier sur cet ordinateur](/guide/projects#add-a-folder-on-this-computer)).
- **⋯** regroupe les tâches du wiki et tout le reste de ce que fait l’onglet :
  - **Mettre à jour le wiki maintenant**, **Créer le wiki à partir de l’historique…** (pour un nouveau wiki ; sinon **Reconstruire le wiki…**), **Restaurer un wiki précédent…** et **Mises à jour du wiki…**.
  - **Demander à un agent de**, avec **Vérifier le wiki**, **Ajouter une source** et **Adopter un plan** : chacun démarre une session dans le projet avec cette demande.
  - **Relire les documents**, **Ouvrir le dossier du wiki**, **Paramètres de la mémoire** (l’onglet **Paramètres** du projet) et **Notes supprimées** (les notes que vous ou l’app avez retirées, dans Paramètres → Mémoire).
  - Les entrées du wiki sont présentes tant que la mémoire wiki est activée. Voir [Mettre à jour, reconstruire ou restaurer le wiki](#update-rebuild-or-restore-the-wiki).

Vous pouvez aussi déposer des fichiers ou un dossier n’importe où sur l’onglet : ils sont ajoutés aux documents du projet.

### Les pastilles

**Tout**, **Notes**, **Wiki**, **Documents** et **Résultats** indiquent combien d’éléments chacune contient, et **Plus récents d’abord** ou **A à Z** définit l’ordre. Choisissez-en une pour restreindre la liste :

- **Notes** a des pastilles plus petites pour celles qui en ont : **Vous l’avez dit** (ce que vous avez dit à un agent ou écrit vous-même), **Pas encore vérifié** (la conclusion d’un agent que personne n’a confirmée), **Sujets** (des notes qui en résument d’autres) et **Se termine bientôt**.
  - Dès que le projet a des notes archivées, une dernière pastille, **Archivée**, les liste (les notes d’événement après 14 jours ; voir [Notes archivées](/guide/memory#archived-notes)).
  - La zone de recherche filtre cette liste par les mots, et le bouton **Restaurer** d’une note la fait revenir. Les notes archivées ne figurent pas dans **Tout**.
- **Wiki** a ses domaines, puis **Sources** et **Plans**. Un domaine liste d’abord sa vue d’ensemble (son pivot : ce qu’il couvre et ses faits clés), puis ses articles (voir [Domaines et pivots](#areas-and-hubs)). Un wiki sans domaine pour l’instant affiche ses articles dans une seule liste.
- **Documents** affiche les dossiers que le projet lit, chacun avec un × qui arrête sa lecture (après confirmation ; le dossier lui-même n’est pas touché), et **Ajouter un dossier**.
  - Dans un groupe, « Également consultés : » nomme ses projets, dont les documents sont aussi parcourus par le groupe.
  - Quand le projet a plus de documents que son wiki n’en lit, il le dit : « Son wiki lit 100 de ses 340 documents : les épinglés, les plus utilisés et les plus récents. Les agents les parcourent tous. » (voir [Quand un projet a trop de documents](#when-a-project-has-too-many-documents)).
- **Résultats**, ce que le projet a essayé et ce qui en est sorti, a des pastilles plus petites par verdict : **Confirmé**, **Réfuté**, **Pas clair** et **Ouvrir** (voir [Résultats](/guide/memory#findings-what-was-tried-and-what-came-of-it)).

Sur un téléphone, tout l’onglet défile, de sorte que la liste occupe l’écran, et chaque rangée de pastilles tient sur une ligne qui défile latéralement : un bord s’estompe quand d’autres pastilles se trouvent au-delà. Quand vous revenez de ce que vous avez ouvert, la liste est là où vous l’aviez laissée.

### La liste

Tout est dans une seule liste, les plus récents d’abord. Le profil du projet vient en premier, épinglé (« Profil du projet · Chaque agent ici le lit en premier »). Chaque type de ligne donne ses propres informations :

- **Une note** affiche son titre court et une ligne du type « Note · vous l’avez dit · utilisée une fois · se termine le 26 nov. · il y a 3 h ».
- **Un sujet** indique « Sujet · résume 7 notes ».
- **Un article wiki** indique « Wiki · son domaine · date de modification ».
- **Un document** indique « Document · 12 passages · 2,1 Mo · lu hier » (en rouge, « n’a pas pu être lu »).
- **Un résultat** affiche son énoncé, son verdict, son ancienneté et, quand le code sur lequel il repose a changé, « code modifié depuis ».

### Le volet

Cliquez sur une ligne et elle s’ouvre à droite (sur un téléphone, elle prend la place de la liste, avec **‹ Mémoire** pour revenir) :

- Une **note** propose **Modifier**, ses informations (Écrite, Type, Domaine, Comment elle est connue, Nécessaire aux agents, Donnée aux agents, Date de fin avec **Modifier**, et son Historique) et **Supprimer**. Un sujet liste aussi les notes qu’il résume ; chacune s’ouvre là. Voir [Mémoire](/guide/memory).
- Un **article wiki** se lit en entier, avec son domaine et la date de sa modification. Ses liens vers d’autres articles s’ouvrent sur place, tout comme ses sources, listées en dessous. Un article fusionné dans un autre ouvre ce dernier. Le wiki est en lecture seule ici : ce sont les agents qui l’écrivent.
- Un **résultat** affiche son énoncé, ce qui a été appris, ses preuves sous forme de liens, qui l’a enregistré, quand, et ce qu’il remplace, avec **Modifier** et **Oublier** (voir [Résultats](/guide/memory#findings-what-was-tried-and-what-came-of-it)).
- Un **document** indique d’où il vient, son format et sa taille, ses passages et quand il a été lu. **Ouvrir** ouvre le fichier. **Retirer** (uniquement pour les fichiers que vous avez ajoutés) demande d’abord confirmation, puis supprime la copie conservée par Hydor.
  - Tant que la mémoire wiki est activée, l’interrupteur **Lire dans la mémoire wiki** épingle le document : le wiki le lit toujours, même au-delà de la limite du projet (voir [Quand un projet a trop de documents](#when-a-project-has-too-many-documents)).

![Un article wiki ouvert dans le volet : son texte avec des liens vers d’autres articles, et ses sources listées en dessous](images/wiki-memory-article.webp)

Quand rien n’est ouvert, le volet indique ce que reçoivent les agents : « Les agents de <projet> démarrent avec son profil et ses notes, et lisent ses 12 articles wiki et ses 40 documents quand une tâche l’exige », avec une ligne chacun sur les notes, le wiki et les documents.

### Lignes sous les pastilles

Quand il y a quelque chose à dire, une ligne s’affiche :

- une tâche du wiki (une création, une reconstruction ou une mise à jour) avec sa progression, le temps restant, **Arrêter**, **Continuer** ou **Réessayer**, et **Détails** ;
- la proposition de créer le wiki à partir de l’historique, avec **Construire à partir de l’historique…** ;
- « Le wiki n’a pas pu apprendre de 2 sources récemment : … » avec **Voir**, qui ouvre **Mises à jour du wiki…** (une source bien lue lors d’un essai suivant ne compte plus) ;
- une note pendant que la recherche par le sens se met en place.

### Mises à jour du wiki

**Mises à jour du wiki…** liste ce que les documents nouveaux et modifiés, les conversations du projet, ses commits et son code ont produit récemment, les plus récents d’abord, jusqu’à 20. Chaque ligne indique sa provenance :

- le document ;
- **Session:** et le titre de la session (cliquez dessus pour ouvrir la session) ;
- **Commits:** et la plage lue ;
- **Modifications du code**, pour les articles mis à jour après un changement des fichiers du projet (voir [Articles liés au code](#articles-tied-to-the-code)) ;
- **Vue d’ensemble:** et le nom d’un dossier, pour une vue d’ensemble de documents que le wiki ne lit pas ;
- **Domaines:** et ce qui a changé lors de la réorganisation des domaines (« Crawling scindé en Fetching et Index ; 6 articles déplacés »), avec les articles déplacés ;
- **Fusionné:** et quel article est entré dans lequel ;
- **Reconstruire:** et l’avancement d’une reconstruction, puis ce qu’elle a produit.

Chaque ligne indique ensuite il y a combien de temps, les articles qu’elle a ajoutés ou modifiés, combien de notes elle a ajoutées, ou « Rien à ajouter », ou pourquoi elle n’a rien fait ou ce qui a échoué. Cliquez sur un article pour le lire.

### Quand c’est vide

- Un projet qui ne se souvient encore de rien affiche « Rien en mémoire pour l’instant », avec **Ajouter une note** et **Ajouter des fichiers**.
- La pastille **Wiki** d’un projet dont la mémoire wiki est désactivée affiche « La mémoire wiki est désactivée pour ce projet. » avec **L’activer**. Une fois activée, et tant que rien n’est conservé, elle affiche « Rien ici pour l’instant. Les agents enrichissent le wiki au fil de leur travail, et les nouveaux documents le mettent à jour. »
- La pastille **Documents** sans document est une zone de dépôt, avec **Ajouter un dossier à garder à jour**.
- La pastille **Résultats** sans résultat explique ce que sont les résultats, et que les agents les enregistrent au fil de leur travail.

### Liens et onglet Vue d’ensemble

Un lien vers `/projects/<id>/memory?part=notes`, `?part=wiki`, `?part=documents` ou `?part=findings` ouvre l’onglet avec cette pastille choisie ; sans `part`, avec **Tout**.

Le fait que les sessions du projet cherchent aussi dans les connaissances partagées est un interrupteur de son onglet **Paramètres**, **Rechercher aussi dans les connaissances partagées**, juste avant **Consultable depuis d’autres projets** (voir [Donner à un projet ses propres documents](/guide/projects#give-a-project-documents-of-its-own)). L’index de recherche propre au wiki, une base de connaissances appelée « Project wiki », ne figure pas parmi les documents.

La carte **Mémoire** de l’onglet Vue d’ensemble en donne le résumé (« 12 notes · 8 articles · 5 documents »).

## Ce que les agents peuvent en faire

Dans un projet, un agent dispose de quelques outils pour le wiki du projet, et d’aucun pour un autre :

- Il peut voir où se trouve le wiki et s’il contient quelque chose, et lire un article ou une source. On lui indique, sans qu’il ait à le demander, quels articles concernent ce que vous demandez (voir [Comment il s’articule avec les notes et les documents](#how-it-sits-beside-notes-and-documents)).
- Il peut conserver un texte ou un document comme source (un fichier de document jusqu’à 20 Mio, conservé tel quel, avec son texte à côté ; le texte peut être incomplet) et écrire des articles, `index.md` et `log.md`.
  - Pour modifier un fichier, il doit l’avoir lu d’abord, de sorte que deux rédacteurs ne puissent pas s’écraser mutuellement.
  - Il ne peut pas écrire une source une fois qu’elle est conservée.
- Il peut vérifier les articles : que les sources qu’ils citent et les liens entre eux existent.
- Il peut nommer « le wiki partagé » pour travailler dans celui-ci à la place, lorsqu’il est activé.
- Il trouve le contenu d’un wiki avec sa recherche de documents habituelle, afin qu’une réponse puisse citer l’article, et avec la recherche dans le wiki, plus souple (voir ci-dessous).
- Il peut lire une seule section d’un article (par son titre) ou une plage de lignes, au lieu du fichier entier, avec les lignes numérotées. Une page qui a été fusionnée dans une autre (une redirection) est suivie jusqu’à sa destination.
- Il peut lire le wiki d’un autre projet, en lecture seule, grâce au nom de ce projet : ses articles, ses sources et son emplacement.
  - Un projet qui reste fermé aux autres (son interrupteur **Consultable depuis d’autres projets** est désactivé) ou dont la mémoire wiki est désactivée refuse.
  - L’écriture reste réservée aux agents de chaque projet : aucun outil n’écrit dans le wiki d’un autre projet, et les outils de plans ne fonctionnent que dans le projet où ils se trouvent.
  - La recherche dans l’ensemble de vos projets (voir [Recherche au-delà d’un projet](/guide/memory#search-beyond-one-project)) nomme ces articles, chacun avec le projet où il se trouve.

### Rechercher dans le wiki

Un agent dispose d’une recherche conçue pour le seul wiki, `wiki_search`, et chaque résultat indique précisément où il se trouve : l’article, la section et ses lignes, et comment l’ouvrir avec l’outil wiki. Il peut chercher de quatre façons :

| Mode | Ce qu’il trouve |
| --- | --- |
| **Mots et sens** | Les deux ensemble : le mode par défaut, comme fonctionne la recherche de documents. |
| **Mots** | Les mots seuls. |
| **Texte exact** | Le texte tel qu’il est écrit (sans distinction des majuscules et minuscules sauf demande contraire), avec les lignes autour de chaque occurrence, comme `grep`. |
| **Motif** | Une expression régulière, ligne par ligne. Un motif non valide est refusé avec la raison. |

Il peut aussi restreindre ce qu’il examine :

- Il peut chercher des domaines, des articles entiers ou des sections isolées.
- Il peut se limiter à un domaine (par son nom, son identifiant ou un ancien nom, sous-domaines compris) ou à un dossier ou un motif de nom tel que `wiki/crawl-*`.
- Il peut chercher dans les articles (par défaut), dans les sources conservées dans `raw/` ou dans les plans et les preuves de `output/`.
- Avec **projet**, il cherche dans le wiki d’un autre projet ou dans tous, uniquement ceux qui sont ouverts aux autres projets, comme le permet la recherche dans l’ensemble de vos projets.

Une réponse contient au plus 10 000 caractères et au plus 50 résultats. Il ne cherche jamais dans les dossiers masqués, dans les articles retirés ni dans une page qui ne fait que renvoyer vers une autre. Elle sert uniquement à lire, donc elle ne demande aucun accord de votre part, et comme les autres outils du wiki, elle n’est pas disponible dans une session confidentielle ni dans une conversation dont la mémoire wiki est désactivée.

### Plans

Demandez à un agent d’adopter un plan (un plan que vous lui donnez, ou un document déjà présent dans le wiki) : il vous montre le texte exact, où il sera placé (`output/projects/<name>/plan.md` dans le wiki du projet), son registre d’exécution (ce qui est implémenté, déployé et accepté, chacun avec son propre état, avec les preuves ou ce qui bloque) et les plans déjà présents, puis attend votre accord.

```mermaid
flowchart TD
  A[Vous demandez à un agent d’adopter un plan] --> B[Il montre le texte, où il sera placé, le registre et les plans existants]
  B --> C{Donnez-vous votre accord ?}
  C -- Non --> D[Rien n’est écrit]
  C -- Oui --> E[plan.md est écrit dans output/projects]
  E --> F[Le travail est fait, rien ne démarre tout seul]
  F --> G[Ce qui a été fait, déployé ou accepté est consigné dans output/evidence]
  E --> H[Une modification montre l’ancien texte, le nouveau texte et la raison]
  H --> I{Donnez-vous votre accord ?}
  I -- Oui --> J[L’ancien texte est conservé comme instantané, le nouveau texte est écrit]
  I -- Non --> K[Le plan reste tel quel]
```

- **Modifier un plan.** Pour modifier un plan, l’agent montre l’ancien et le nouveau texte ainsi que la raison, et attend de nouveau. L’ancien texte est d’abord conservé comme un fichier d’instantané ordinaire avec sa somme de contrôle (cela fonctionne aussi sur les lecteurs réseau), de sorte que chaque révision antérieure demeure, et que l’identité du plan et les numéros de ses éléments de travail restent.
- **Approuver n’est pas démarrer.** Approuver un plan ou une modification de plan ne lance jamais son exécution.
- **Qui peut écrire où.** Aucun autre outil ne peut écrire dans `output/projects/`, quel que soit le nom d’un fichier : les plans ne changent que de cette façon. Ce qui a été fait, déployé ou accepté est consigné dans `output/evidence/<plan>/` avec l’écriture ordinaire du wiki, et rien de ce qui s’y trouve n’est jamais un plan.
- **Où le voir.** Un plan s’affiche en lecture seule dans l’onglet Mémoire, sous **Plans** de la pastille **Wiki**.

### Ce qu’il ne peut pas faire

- Écrire dans le wiki d’un autre projet.
- Lire ou écrire des fichiers et dossiers masqués, des dossiers Git et d’archives, des articles retirés ou archivés, ni suivre un lien qui sort du wiki.
- Conserver un texte contenant des mots de passe ou des clés.
- Utiliser la mémoire wiki, quelle qu’elle soit, dans une session confidentielle.

Demandez à l’agent de vérifier le wiki : il signale une liste de problèmes de base, sans modifier les fichiers pour autant.

## Points de contrôle

Lorsque la mémoire wiki et la mémoire sont toutes deux activées, l’agent Custom de Hydor peut enregistrer un point de contrôle d’une session quand il compacte son propre contexte, afin de reprendre ensuite. Il y a un point de contrôle par session, réécrit à chaque fois, dans le dossier du wiki partagé. Il contient un résumé expurgé ou seulement l’événement : jamais une transcription complète.

Comment un point de contrôle est créé :

- **Claude Code et Codex.** Hydor tente de créer un point de contrôle lorsque vous lancez le compactage depuis Hydor et, lorsque son hook natif est enregistré, avant le compactage automatique. Des hooks existants ou masqués, des plugins, une politique ou une découverte de hooks indisponible peuvent empêcher l’enregistrement.
- **Le résumé.** Juste avant un compactage automatique, les derniers messages de la session sont envoyés au modèle d’appoint pour rédiger le résumé, ce qui peut prendre jusqu’à 14 secondes environ. Le compactage l’attend, et poursuit sans point de contrôle si cela prend plus de temps. Un point de contrôle peut ne contenir que des métadonnées lorsqu’aucun résumé n’est disponible.
- **Hooks Codex.** Hydor ne fait confiance qu’à son propre hook (une commande exacte qu’il a créée lui-même, transmise à cette seule session). Un hook de votre part n’est jamais approuvé de cette façon, et Hydor le recherche une fois par version de Codex plutôt qu’à chaque démarrage.
- **Échecs.** Consultez les détails de la session pour voir son dernier résultat. Un point de contrôle qui échoue n’interrompt pas le compactage.
- **Désactiver la mémoire.** Désactiver la mémoire pour une session, ou toute la mémoire, empêche les points de contrôle et leur utilisation ; ceux qui existent déjà sont conservés.

Hydor utilise le point de contrôle pour poursuivre une session :

- Lorsque vous reprenez une session Claude Code ou Codex après que son contexte a été condensé, le premier message qu’elle reçoit contient le point de contrôle : où le lire, et son résumé, jusqu’à 3 000 caractères, une seule fois.
- Custom, après avoir condensé sa propre conversation, reçoit le point de contrôle avec la mémoire relue pour votre dernier message. Sa part est dimensionnée selon son modèle : au plus 8 % du contexte du modèle, et jamais plus de 16 000 caractères, avec l’indication de où lire le reste (voir [Ce qu’un agent reçoit au départ](/guide/memory#what-an-agent-starts-with)).

## Déplacer le dossier du wiki

Lorsque le **Dossier du wiki** actuel contient des fichiers, le modifier ouvre une vérification. Vous pouvez les laisser où ils sont, ou les déplacer.

- Si le nouveau dossier contient aussi des fichiers, vous pouvez fusionner les deux dossiers ou remplacer la destination, et, pour les fichiers présents dans les deux, garder celui de la source, celui de la destination ou le plus ancien selon la date de modification.
- Hydor conserve une copie complète de chaque dossier d’origine comme sauvegarde masquée à côté de lui et indique où elle se trouve. L’ancien dossier est conservé, pas supprimé.
- Mettez en pause les autres programmes qui écrivent dans l’un ou l’autre dossier pendant ce temps, et mettez à jour tout autre outil réglé sur l’ancien chemin.
- Déplacer le dossier du wiki partagé déplace les wikis de projet qui s’y trouvent. Modifier le dossier à l’intérieur de chaque projet ne déplace aucun fichier de projet.

## Demander à un agent

- « La mémoire wiki est-elle activée pour ce projet ? Désactive-la uniquement pour le projet Impôts 2026. »
- « Active la mémoire wiki pour tous les projets sauf ma thèse. »
- « Garde le wiki de chaque projet dans son propre dossier, dans `.wiki`, et exclus-le de Git. »
- « Adopte ce plan dans le wiki du projet. »
- « Déplace le dossier du wiki vers ~/Notes/wiki. »
- « Arrête d’intégrer mes nouveaux documents à la mémoire. »
- « Pourquoi le wiki de ce projet ne lit-il pas mes documents ? Combien en a-t-il ? »
- « Laisse le wiki lire jusqu’à 300 documents dans le projet Articles, et garde 100 pour les autres. »
- « Pourquoi le wiki de ce projet est-il encore vide ? »
- « Qu’est-ce que mes derniers documents ont ajouté au wiki de ce projet ? »
- « De quelles conversations le wiki de ce projet a-t-il tiré des enseignements cette semaine ? »
- « Ajoute cet article au wiki du projet, puis rédige un article sur ce qu’il dit de la recherche d’information. »
- « Vérifie dans le wiki de ce projet les liens cassés et les sources manquantes. »
- « Cherche dans le wiki le texte exact `NATIVE_INDEX_DEDUP` et montre-moi les lignes autour. »
- « Quelles sections du wiki parlent de la protection mémoire du crawl ? Lis la première. »
- « Trouve tous les articles du domaine Évaluation qui mentionnent la fuite de données. »
- « Cherche dans les sources où nous avons mentionné pour la première fois le budget de 260 Gio. »
- « Cherche dans les wikis de tous mes projets comment se font les déploiements. »
- « Épingle l’article sur les méthodes pour que le wiki le lise toujours. »
- « Cherche dans les notes, le wiki et les documents de ce projet ce que nous avons décidé à propos du cache. »
- « Pourquoi le wiki lit-il 100 de mes 240 documents ? Lesquels lit-il ? »
- « Quels articles du wiki de ce projet sont marqués comme périmés, et pourquoi ? »
- « Qu’est-ce que le wiki a appris des commits de ce projet cette semaine ? »
- « Montre-moi ce qui a changé dans l’article sur l’architecture lors de sa révision, et ce qu’il a remplacé. »
- « Réorganise le wiki de ce projet maintenant. »
- « Quels domaines compte le wiki de ce projet, et qu’y a-t-il encore dans Autre ? »
- « Lis-moi la page centrale du domaine Crawling. »
- « Quels articles ont été fusionnés dans le wiki de ce projet cette semaine, et où sont-ils allés ? »
- « Mets à jour le wiki de ce projet maintenant. »
- « Combien coûterait la reconstruction du wiki de ce projet à partir de ses sources ? »
- « Reconstruis le wiki à partir de ses sources, puis dis-moi ce qui a changé. »
- « Construis le wiki de ce projet à partir de son historique. »
- « Arrête la tâche du wiki en cours, et reprends-la demain. »
- « Remets le wiki tel qu’il était avant la reconstruction. »
