# Premiers pas

Cette rubrique vous présente Hydor : ce que c’est, ce qui se trouve à l’écran, comment démarrer votre première session, comment tout retrouver avec la zone de recherche et comment utiliser l’app sur un téléphone. Elle se termine par tous les raccourcis clavier réunis dans un seul tableau.

![L’app : la barre d’icônes des outils et la barre latérale avec vos sessions à gauche, et la page de démarrage, où vous dites ce que vous voulez faire](images/start.webp)

## Ce qu’est Hydor

Hydor fait fonctionner des agents d’IA sur votre propre ordinateur, et vous les utilisez depuis n’importe quel navigateur, à votre bureau ou sur votre téléphone. Un agent est un programme qui travaille pour vous sur une tâche : il lit et écrit des fichiers, exécute des commandes, effectue des recherches sur le web et vous dit ce qu’il a fait. Vous pouvez utiliser Claude Code et Codex avec vos propres abonnements, Custom (l’agent propre à l’app, qui fonctionne avec n’importe quel modèle, y compris des modèles ouverts sur votre propre ordinateur), ainsi que d’autres agents comme Gemini CLI ou OpenCode. Chaque conversation avec un agent est une **session**. Les sessions continuent de s’exécuter quand vous fermez la page : vous pouvez donc en démarrer une à votre bureau et lui répondre depuis votre téléphone. Beaucoup de gens l’utilisent pour programmer, mais Hydor aide pour tout : recherche, rédaction, documents, planification et tâches du quotidien.

## Se repérer

L’écran comporte trois parties : la **barre d’icônes**, une fine bande d’outils tout à gauche ; une **colonne** à côté, sur certaines pages, qui est la **barre latérale** avec vos sessions sur la page de démarrage et dans une session, ou bien la liste propre à Apps, Agents, Aide ou Paramètres ; et la page où vous vous trouvez (la page de démarrage, une session, les Paramètres…). Sur un ordinateur, la barre d’icônes est toujours présente. Sur un téléphone, il n’y a pas de barre d’icônes : la barre latérale est un tiroir qui glisse depuis le bord et qui contient aussi les outils (voir [Utiliser l’app sur un téléphone](#use-the-app-on-a-phone)).

Sur un ordinateur, vous pouvez élargir ou rétrécir la colonne, de 180 à 560 pixels : faites glisser son bord droit, ou cliquez sur le bord puis appuyez sur les flèches gauche et droite. La largeur est la même pour toutes les colonnes et elle est conservée dans ce navigateur.

### La barre d’icônes

La barre d’icônes est une colonne d’icônes ; pointez-en une, ou rendez-vous dessus avec Tab, et une infobulle à côté indique son nom et, s’il y en a un, son raccourci. L’icône de la page où vous vous trouvez est allumée, avec une barre de la couleur d’accent au bord de l’écran à côté. De haut en bas :

- **Sessions** : affiche vos sessions dans la barre latérale. Quand vous êtes sur la page de démarrage ou dans une session, elle masque ou affiche la barre latérale (comme Ctrl+B). Depuis toute autre page, elle affiche la barre latérale et vous ramène à la session que vous aviez ouverte en dernier dans cette fenêtre, ou à la page de démarrage s’il n’y en avait pas. Tant que la barre latérale est masquée, un petit point sur cette vignette indique que quelque chose s’est passé sur une autre machine (voir [Passer d’une machine à l’autre](/guide/devices#switch-between-machines)).

Viennent ensuite les sections de l’app (l’app de bureau en compte huit ; l’app web et un téléphone en ont sept, sans **Navigateur**) :

- **Navigateur** : un navigateur à vous, uniquement dans l’app de bureau, avec des onglets, des onglets privés, une barre d’adresse intelligente, la traduction des pages, le mode lecture, des favoris, un historique, un bloqueur de publicités et des extensions Chrome, depuis lequel vous pouvez confier une page à un agent. Voir [Votre propre navigateur](/guide/web#your-own-browser).
- **Projets** : chaque projet sous forme de carte, avec ce qu’il contient et le moment où il a travaillé pour la dernière fois ; un clic sur une carte ouvre les détails du projet. Voir [Retrouver tous vos projets](/guide/projects#find-all-your-projects).
- **Fichiers** : les fichiers de cet ordinateur, à parcourir, ouvrir et modifier. Voir [Ouvrir la page Fichiers](/guide/files-git#open-the-files-page).
- **Agents** : vos agents, avec pour chacun ce qu’il fait, où et quand il travaille, avec quoi il réfléchit et à qui il demande, ainsi que ceux qui sont fournis avec l’app. Voir [Agents](/guide/agents).
- **Apps** : les tâches que vous répétez sans cesse : remplissez un formulaire, et un agent fait le travail. Voir [Apps](/guide/apps).
- **Git** : vos dépôts, leurs modifications, leurs branches et leur historique, avec une courte visite la première fois que vous l’ouvrez. Voir [Voir vos dépôts dans la page Git](/guide/files-git#see-your-repositories-on-the-git-page).
- **Expériences** : des tâches d’entraînement et d’évaluation qui attendent un GPU libre, s’exécutent seules et sont conservées sous forme d’enregistrements, avec une courte visite la première fois que vous l’ouvrez. Voir [Expériences](/guide/experiments).
- **Jobs** : les longs travaux que vos sessions exécutent en arrière-plan, avec le temps qu’il leur reste et ce qui attend quoi. Un nombre sur l’icône indique combien de jobs sont en cours. Voir [Jobs](/guide/jobs).

Juste en dessous, toujours au même endroit :

- **Boîte de réception** : tout ce qui vous attend, comme les approbations, les questions et les formulaires, de toutes les sessions, tâches planifiées et machines. Un nombre sur son coin indique combien de choses vous attendent en ce moment. Voir [Boîte de réception et notifications](/guide/inbox).
- **Recherche** : ouvre la zone de recherche (comme Ctrl+K).

Puis, après un espace, les outils :

- **Utilisation** : la part des limites de chaque forfait que vous avez utilisée et le moment où elles se réinitialisent, avec les onglets **Activité** et **Arène** ; une fine barre sous son icône indique ce qu’il vous reste sur l’ensemble de vos abonnements payants, ou de vos abonnements gratuits si vous n’en avez aucun de payant, en rouge quand il ne reste plus rien. Voir [Utilisation, limites et coûts](/guide/usage).
- **Système** : cet ordinateur, avec un onglet pour chacun de ses outils : **Vue d’ensemble** (son état, et ce que contiennent ses outils en ce moment), **Terminal** (des shells qui continuent de s’exécuter quand vous quittez la page), **Aperçu** (le serveur de développement d’une app web qui s’exécute ici ; uniquement sur les pages propres à cette machine) et **Moniteur** (processeurs, cartes graphiques, mémoire, disques et programmes les plus gourmands, en direct). Voir [Fichiers, Git, Terminal et Aperçu](/guide/files-git).
- **Paramètres** : tout ce que l’app permet de régler. Un point dessus signale qu’une version plus récente est disponible. Voir [Tous les paramètres](/guide/settings).
- **Aide** : ouvre ce guide, où vous pouvez aussi poser des questions sur l’app à un agent. La visite de bienvenue démarre également de là.

Les sections se suivent dans l’ordre Navigateur, Projets, Fichiers, Agents, Apps, Git, Expériences, Jobs, puis Boîte de réception et Recherche, et les outils en dessous dans l’ordre Utilisation, Système, Paramètres, Aide : c’est leur ordre habituel. Pour le modifier, faites glisser une vignette vers un autre emplacement de son propre groupe (les sections, ou les outils en bas) ; Boîte de réception et Recherche restent juste sous les sections. Une vignette qu’apporte une version plus récente prend sa place habituelle dans l’ordre que vous avez défini (Fichiers juste avant Agents, par exemple), et non la fin de la liste. Les vignettes gardent l’ordre que vous avez défini sur tous vos appareils, quelle que soit la machine que vous regardez. Une fois que vous les avez déplacées, faites un clic droit sur une vignette et choisissez **Revenir à l’ordre habituel** pour tout remettre en place. Dans une fenêtre trop basse pour afficher toutes les vignettes, la barre d’icônes défile.

La barre latérale avec vos sessions ne s’affiche que sur la page de démarrage, dans une session et dans sa revue. Les pages **Apps**, **Agents**, **Aide** et **Paramètres** ont une colonne du même genre, avec le logo, leur propre liste (les rubriques de la page Apps et de la page Agents, les sujets du guide, les sections des Paramètres) et **Masquer la barre latérale** ; la page **Navigateur** affiche ses onglets dans une colonne à part, et les autres pages (Projets, Boîte de réception, Utilisation, Système…) occupent toute la largeur. **Ctrl+B** masque ou affiche la colonne de la page où vous vous trouvez, et toutes les colonnes ont la même largeur. Une colonne qui contient plus que ce qui tient affiche sa barre de défilement, et son pied s’estompe tant qu’il y a encore du contenu en dessous. Pendant que la page se reconnecte à l’app, une icône Wi-Fi barrée s’affiche à côté du logo en haut de la colonne, ou en haut de la barre d’icônes quand aucune colonne n’est affichée (elle est masquée, ou la page n’en a pas).

### La barre latérale

La barre latérale est la colonne à côté de la barre d’icônes. Elle contient :

- Le logo **HYDΩR**, avec le bouton **Filtrer et regrouper les sessions** et **Masquer la barre latérale** (Ctrl+B) à la fin. Tant que la barre latérale est masquée, le bouton en haut à gauche de la page la réaffiche, et la barre d’icônes reste en place. Sur un téléphone, le tiroir contient à la place le logo, la boîte de réception, le bouton de filtre et **Fermer le menu**.
- Un sélecteur de machine, seulement une fois que vous avez ajouté d’autres machines dans [Paramètres → Machines](/settings?s=machines). Il indique le nom de la machine que vous regardez, et dit ce qui s’est passé sur les autres : un nombre sur une pastille d’accent pour les sessions qui s’y sont terminées depuis votre dernier passage, et un point orange quand des sessions y ont besoin de vous. Voir [Téléphones, autres machines et partage](/guide/devices).
- **Nouvelle session** ouvre la [page de démarrage](#the-start-page).
- Pour trouver une session, utilisez la zone de recherche : **Recherche** dans la barre d’icônes (sur un téléphone, **Recherche** parmi les outils en bas du tiroir), ou Ctrl+K (⌘K sur un Mac). Elle trouve les sessions par leur titre, leur dossier, l’agent avec lequel elles ont été démarrées (tapez Tuteur pour trouver les sessions démarrées avec Tuteur ; Général est exclu) et les mots qui y ont été échangés, y compris les sessions archivées, marquées **Archivée** et listées après les autres (voir [Tout rechercher avec Ctrl+K](#search-everything-with-ctrlk)).
- Le bouton de filtre dans l’en-tête (**Filtrer et regrouper les sessions**) restreint la liste. Sur un téléphone, son menu s’ouvre comme une feuille depuis le bas de l’écran. Ses rubriques sont des rangées de pastilles : **Agent** (**Tout**, puis les agents avec lesquels vos sessions ont été démarrées, les plus utilisés d’abord ; la rubrique apparaît dès qu’une session a été démarrée avec un agent), **Fonctionne avec** (**Tout**, puis chaque programme sur lequel vos sessions tournent : Claude Code, Codex, Custom, Antigravity CLI, Grok Build ou un autre agent que vous avez ajouté) et, une fois que vous avez des projets, **Projet** (**Tout**, puis vos projets qui ont des sessions, les plus chargés d’abord). Chaque pastille indique combien des sessions de la liste elle afficherait avec vos autres choix, et celle qui n’en afficherait aucune est grisée. Une rubrique de plus de dix choix en montre neuf et **+N de plus** pour le reste. Un choix s’applique tout de suite et le menu reste ouvert, si bien que les filtres se combinent, par exemple les sessions d’un agent sur Antigravity CLI dans un projet donné. Tant qu’un filtre est actif, la première ligne du menu indique combien de sessions correspondent (« 12 sessions correspondent »), avec **Tout effacer**. Sur un téléphone, le bouton du bas (**Afficher 12 sessions**) le ferme. **Nouveau projet…** crée un projet, et **Nouveau dossier…** (affiché quand la liste est regroupée) crée un dossier pour des sessions (voir [Classer les sessions dans des dossiers](#sort-sessions-into-folders)). Le bouton prend la couleur d’accentuation tant qu’un filtre est actif, et une étiquette pour chaque filtre actif apparaît sous **Nouvelle session**, avec son icône et son nom : son × réaffiche toutes les sessions pour ce filtre. Une liste filtrée qui ne contient rien indique « Aucune session ne correspond au filtre. » et propose **Afficher toutes les sessions**. L’interrupteur **Regrouper par dossier ou par projet** active ou désactive les groupes pour vos projets et vos dossiers (voir [La liste des sessions](#the-session-list)). Voir [Trouver les sessions d’un agent](/guide/agents#find-an-agents-sessions) et [Projets et connaissances](/guide/projects).

### La liste des sessions

Sous **Nouvelle session** se trouvent toutes les sessions, en groupes :

- **Actives** : toutes les sessions qui ont eu de l’activité au cours des cinq dernières minutes, ici ou dans VS Code ou un terminal, y compris celles qui sont terminées. Après cinq minutes sans activité, elles retournent dans leur groupe habituel, même si leur agent est toujours ouvert. Les sessions arrêtées par une limite d’utilisation restent ici tant qu’une reprise automatique est planifiée ; si vous annulez cette reprise, la règle des cinq minutes s’applique de nouveau. Les sessions dont des agents, des commandes ou des moniteurs en arrière-plan sont encore en cours d’exécution restent aussi ici, même si elles sont silencieuses, jusqu’à ce qu’ils se terminent. Une session qui se trouve dans un projet, dans un dossier que vous avez créé ou dans le groupe d’un dossier sous **Projets** y apparaît aussi tant qu’elle est active, en plus d’ici : deux lignes pour la même session, qui l’ouvrent toutes les deux et montrent où elle en est. Lorsqu’elle n’est plus active, seule sa ligne d’ici disparaît. Une session épinglée apparaît aussi dans **Épinglées** tant qu’elle est active, au lieu de son projet ou de son dossier ; une session qui n’est dans aucun projet ni aucun dossier n’apparaît qu’ici (elle n’est pas placée en plus dans **Aujourd’hui** et les groupes semblables) ; une session reportée n’apparaît que dans **Reportées**. Les lignes gardent leur place tant qu’elles sont listées ; faites-en glisser une pour la déplacer, ou sur un dossier de son projet ou sur le titre d’un autre projet pour l’y mettre (voir [Déplacer une session vers un autre projet](#move-a-session-to-another-project)) ; elle reste aussi dans **Actives**.
- **Épinglées** : les sessions que vous avez épinglées, dans l’ordre où vous les y faites glisser. Faites glisser une session des groupes ci-dessous sur ce groupe pour l’épingler (les lignes de **Épinglées** peuvent aussi être glissées sur un dossier de leur projet ou sur le titre d’un autre projet, et restent épinglées). Cliquez sur le titre pour replier le groupe ; tant qu’il est replié, faire glisser une session affiche sous le titre une zone **Déposer ici pour épingler** où la déposer.
- **Dossiers** : les dossiers que vous avez créés vous-même pour les sessions qui ne sont dans aucun projet, si vous en avez créé (voir [Ranger les sessions dans des dossiers](#sort-sessions-into-folders)). Ce groupe est au-dessus de **Projets**.
- **Projets** : un groupe pour chacun de vos projets qui a des sessions, et pour chacun de vos dossiers dans lequel travaillent deux sessions ou plus, sous son nom ; celui utilisé en dernier vient en premier, jusqu’à ce que vous les mettiez dans un ordre à vous : faites glisser un groupe par son titre vers un autre endroit parmi eux (sur un téléphone, maintenez d’abord le titre un instant). Cet ordre est le même sur tous les appareils, et un groupe que vous n’avez jamais déplacé (un projet créé depuis) vient en premier. Chacun affiche ses cinq sessions les plus récentes ; **Afficher 12 de plus** (ou autant qu’il y en a) liste le reste, et **En afficher moins** revient en arrière. Les dossiers propres à un projet (voir [Ranger les sessions dans des dossiers](#sort-sessions-into-folders)) viennent en premier sous son titre.
- **Aujourd’hui**, **Hier**, **Cette semaine**, puis les noms de mois et les années : le reste, selon la date de leur dernière activité.
- **Reportées** : tout en bas, jusqu’à ce que leur heure arrive.

Seuls les dossiers que vous avez choisis obtiennent un groupe. Le dossier personnel, le dossier par défaut, les nouveaux dossiers de tâches, les dossiers dans lesquels s’exécutent les apps et les dossiers temporaires n’en obtiennent aucun : leurs sessions sont donc classées par jour. Une session dans un worktree va dans le groupe du dossier à partir duquel le worktree a été créé, et toute session qui travaille dans le dossier d’un projet, ou dans un dossier à l’intérieur de celui-ci, va dans le groupe du projet, où qu’elle ait été démarrée : dans Hydor, Claude Code ou Codex. Un dossier d’un projet Codex apparaît sous le nom du projet. Les dossiers que l’app Codex crée pour vos projets ChatGPT ne sont désignés que par un identifiant ; sauf si Codex connaît le nom du projet, ils n’obtiennent donc pas de groupe non plus, et leurs sessions affichent **Projet ChatGPT** comme dossier. Donnez-leur un nom avec **Renommer le dossier** dans le menu d’une de leurs sessions, et ils obtiennent un groupe sous ce nom. Deux dossiers du même nom s’affichent avec autant de dossiers parents qu’il en faut pour les distinguer (« client/app », « server/app »).

Sous **Dossiers** et **Projets**, la liste est un arbre : chaque titre commence par sa flèche (cliquez dessus pour replier), les sessions d’un projet ou d’un dossier sont en retrait sous son titre le long d’un fin trait, et un titre replié indique à son extrémité droite le nombre de sessions qu’il contient. Les titres **Actives**, **Épinglées**, **Dossiers** et **Projets** se replient : cliquez sur l’un d’eux pour masquer tout ce qu’il contient, et de nouveau pour l’afficher. Repliés, **Actives** et **Épinglées** indiquent le nombre de sessions qu’ils contiennent, et un point lorsque l’une d’elles s’est terminée depuis votre dernier coup d’œil. La session que vous avez ouverte reste visible sous son titre, même lorsque sa section est repliée. Ils restent tels que vous les avez laissés sur cet ordinateur, hormis le repliage de chaque projet ou dossier à l’intérieur de **Projets**. Le **+** au bout du titre **Projets** est toujours visible : **Nouveau projet…**, **Nouveau groupe de projets…** (voir [Créer un projet](/guide/projects#make-a-project)) et **Nouveau dossier…**.

Cliquez sur le titre d’un dossier pour le replier sur une seule ligne, avec le nombre de sessions qu’il contient et un point lorsque l’une d’elles s’est terminée depuis votre dernier coup d’œil ; cliquez de nouveau pour l’ouvrir. Le titre d’un projet fonctionne autrement : cliquez sur son nom pour ouvrir ses détails dans une fenêtre (voir [Ouvrir les détails d’un projet](/guide/projects#open-a-projects-details)), et utilisez la flèche devant le nom pour replier ses sessions. Chaque groupe commence replié, avec son titre et le nombre de sessions qu’il contient ; ouvrez ceux que vous voulez et ils restent tels que vous les avez laissés. La session ouverte reste visible dans son groupe, replié ou non. La façon dont vous repliez les groupes est conservée dans ce navigateur. Les boutons au bout d’un titre (sur un ordinateur, au-dessus de l’extrémité du titre quand vous le pointez ; sur un écran tactile, ils sont toujours là) sont le crayon, qui démarre une nouvelle session dans ce dossier ou ce projet, et le **⋯**, qui ouvre son menu (un clic droit sur le titre l’ouvre aussi) : pour un projet, **Détails du projet**, **Renommer** et **Nouveau dossier** ; pour un dossier sur votre ordinateur, **Renommer**, **Utiliser le nom du dossier** (une fois qu’il a été renommé), **En faire un projet** et **Ouvrir dans Fichiers**. Pour renommer un dossier, vous pouvez aussi double-cliquer sur son nom : saisissez le nouveau et appuyez sur Entrée (Échap le laisse tel qu’il était). Un projet se renomme avec son ⋯ → **Renommer** (ou un clic droit sur son titre). Le nouveau nom d’un projet est son nom partout ; celui d’un dossier est le nom que lui donne l’app, dans la barre latérale, sous chaque session et dans les menus de dossiers, sur tous les appareils (le dossier lui-même garde son nom sur le disque). Videz le nom pour redonner à un dossier le sien.

Les sessions que vous avez eues dans Claude Code ou Codex en dehors de Hydor (dans VS Code, un terminal, l’app de bureau de Claude ou l’app Codex) sont listées aussi. Les exécutions ponctuelles qu’un script ou une commande d’un agent lance avec `claude -p`, ou avec `codex exec` en mode non interactif (une traduction rapide ou une vérification), sont écartées : ce ne sont pas des sessions dans lesquelles quelqu’un travaille. Les dossiers dans lesquels vous travaillez avec eux deviennent des projets d’eux-mêmes (voir [Projets trouvés dans Claude Code et Codex](/guide/projects#projects-found-in-claude-code-and-codex)) ; leur groupe est donc celui du projet, avec la marque de Claude Code ou de Codex après son nom (ou les deux). Un dossier dont les sessions viennent de l’extérieur mais qui n’est pas un projet (il a une seule session venue de l’extérieur, ou Hydor l’a écarté) garde son groupe de dossier, comme tout autre dossier. Un dossier dont la première session a été démarrée en dehors de Hydor indique d’où viennent ses sessions : la marque de Claude Code ou de Codex après son nom, ou les deux quand il a des sessions de chacun. Pointez le nom, ou ouvrez le **⋯** du titre, pour voir les apps dans lesquelles elles ont été démarrées, par exemple **From Codex: VS Code, Terminal**, avec le nom du compte lorsqu’elles sont dans un compte que vous avez ajouté dans [Paramètres → Agents → Comptes](/settings?s=accounts&find=Accounts). La marque reste lorsque vous continuez à y travailler depuis Hydor : elle indique où le travail du dossier a commencé.

Pour lister les sessions uniquement par jour, comme avant, décochez **Regrouper par dossier ou par projet** dans le menu du bouton de filtre, ou cherchez **Regrouper les sessions par dossier ou par projet** dans la zone de recherche ; on revient en arrière de la même façon. Lorsque la liste affiche un seul projet, ses sessions sont classées par jour.

Les sessions archivées ne sont pas listées, mais la zone de recherche (Ctrl+K) les trouve encore, marquées **Archivée**. « Aucune session pour l’instant. » s’affiche avant votre première session.

Chaque ligne affiche l’icône de l’agent avec un point d’état, le titre de la session et une seconde ligne. Tant que l’agent s’exécute, la seconde ligne dit ce qu’il fait (« Working · 2m 10s », avec la durée totale de travail après les tours précédents, « Working · 2m 10s (47m) » ; « Needs you », « Ready », « Working · 1 in background », « Open in VS Code »). Sinon, elle affiche le dossier (« Home folder » pour le vôtre), depuis combien de temps la session a été active, et combien de lignes elle a ajoutées et supprimées. Une session démarrée avec un autre agent que l’agent habituel (l’agent propre du projet pour une session dans un projet qui en a un, Général pour toutes les autres sessions) commence sa seconde ligne par l’icône et le nom de cet agent : « Planner · web-agent · 5d » à l’arrêt, « Researcher · Working · 2m 10s » pendant qu’il travaille. L’agent habituel, les sessions démarrées en dehors de Hydor et un agent que vous avez supprimé depuis ne sont pas nommés, si bien que la plupart des lignes ressemblent à ce qu’elles étaient : dans un projet dont l’agent propre est Développeur, les sessions Développeur ne sont pas nommées, mais une session Chercheur l’est, et une session Général aussi. Sous **Projets**, où le nom du groupe désigne déjà le dossier, une session tient sur une seule ligne : le titre, puis depuis combien de temps elle a été active (après la branche d’un worktree). Pendant que l’agent travaille, a besoin de vous ou s’arrête, ce qu’il fait s’affiche sur une seconde ligne sous le titre, comme partout ailleurs ; une session démarrée avec un autre agent que l’agent habituel y garde aussi une seconde ligne, qui le nomme (« Planner · 5d »). De petites marques peuvent suivre le titre :

- un point de la couleur d’accentuation : la session s’est terminée depuis votre dernier coup d’œil (sa seconde ligne indique « Done · 5m ago ») ; l’ouvrir la marque comme lue sur tous les appareils ;
- un badge de pull request avec son état ;
- une cible : la session a un objectif ;
- une épingle : elle est épinglée (dans le groupe **Épinglées**, qui l’indique déjà, il n’y en a pas).

Pendant que Custom travaille ou démarre, son indicateur d’activité utilise l’animation de chargement de Hydor (un filet d’eau lumineux qui coule à travers son Ω) au lieu d’une icône d’agent qui tourne. Les marques de chargement sont centrées verticalement à côté de leur texte.

Le point d’état indique où en est une session :

| Point | Ce que cela signifie |
| --- | --- |
| Bleu, qui pulse | En cours de travail : un tour est en cours, ou des tâches ou des jobs en arrière-plan qu’elle a démarrés le sont |
| Ambre | A besoin de vous : une approbation, une question ou un formulaire attend |
| Vert | Prête : l’agent s’exécute et attend votre prochain message |
| Gris | Ouverte dans VS Code ou un terminal, et inactive là-bas |
| Pas de point | Arrêtée : l’agent ne s’exécute pas ; votre prochain message le redémarre |

L’onglet du navigateur indique combien de sessions vous attendent, comme dans « (2) Hydor ».

Les sous-agents, les sessions qu’un agent a démarrées pour des parties de son travail (les sous-agents Hydor) et celles que son programme a exécutées dans la session (les propres sous-agents de Claude Code et de Codex), sont repliés sous lui tant qu’ils travaillent ou qu’ils vous attendent, avec une ligne comme « 3 subagents · 1 needs you » ; cliquez dessus pour les voir. Une fois qu’un sous-agent a terminé, il quitte la barre latérale, sauf si vous l’avez ouvert : il reste dans la carte des sous-agents de la conversation et dans la ligne au-dessus de la zone de message. Voir [Sous-agents](/guide/sessions#subagents). Archiver ou supprimer une session, ou la déplacer vers un autre projet, emporte avec elle ses sessions de sous-agents Hydor (voir [Renommer, épingler, reporter, régler, archiver ou supprimer](/guide/sessions#rename-pin-snooze-settle-archive-or-delete)).

Chaque session a un menu dans la liste : pointez sa ligne et cliquez sur **⋯** à son extrémité, ou faites un clic droit sur la ligne (sur un téléphone, touchez son **⋯**). Il contient **Sélectionner** (voir [Sélectionner plusieurs sessions](#select-several-sessions)), **Renommer**, **Renommer le dossier** (pour une session qui n’est pas dans un projet), **Épingler** (ou **Désépingler**), **Déplacer vers un dossier** (voir [Ranger les sessions dans des dossiers](#sort-sessions-into-folders)), **Déplacer vers un projet** (dès que vous avez des projets ; voir [Déplacer une session vers un autre projet](#move-a-session-to-another-project)), **Reporter**, **Clore**, **Archiver** et **Supprimer**. **Supprimer** demande d’abord confirmation, et indique combien de sessions de sous-agents sont supprimées avec la session (« Its 3 subagent sessions are deleted with it. »). Double-cliquez sur un titre, ou appuyez sur F2 sur une ligne sélectionnée, pour le renommer. Tout cela est expliqué dans [Renommer, épingler, reporter, régler, archiver ou supprimer](/guide/sessions#rename-pin-snooze-settle-archive-or-delete).

### Déplacer une session vers un autre projet

Une session appartient au projet dans lequel elle travaille, mais vous pouvez la placer dans un autre sans changer l’endroit où elle travaille. Ouvrez son menu (**⋯** ou un clic droit) → **Déplacer vers un projet**, puis choisissez le projet : vos projets sont listés, avec celui de la session coché (une zone de recherche apparaît au-delà de huit), et **Aucun projet** la retire de son projet. Une ligne en dessous indique « Elle continue de travailler dans son dossier : seul son projet change. » Vous pouvez aussi faire glisser la ligne sur le titre d’un projet dans la liste ; le titre est mis en évidence quand la ligne passe dessus (sur un téléphone, maintenez d’abord la ligne un instant pour la saisir).

Seul le projet change : dès son message suivant, la session reçoit les consignes, la mémoire et les documents du nouveau projet, et elle continue de travailler dans le dossier où elle se trouvait. Elle quitte le dossier de la barre latérale où elle était (un dossier appartient à son projet), et ses sessions de sous-agent Hydor se déplacent avec elle. Un message indique où elle est allée, avec **Annuler**. Voir [Projets et connaissances](/guide/projects#move-a-session-to-another-project).

### Sélectionner plusieurs sessions

Pour faire une même action sur plusieurs sessions à la fois, commencez par les sélectionner :

- **Ctrl+clic** (⌘+clic sur un Mac) sur une ligne la sélectionne sans l’ouvrir ; cliquez de nouveau dessus avec Ctrl ou ⌘ pour la désélectionner.
- **Maj+clic** sélectionne toutes les lignes depuis la dernière que vous avez choisie (ou la session ouverte) jusqu’à celle-ci ; **Ctrl+Maj+clic** (⌘+Maj+clic) ajoute cette plage à ce qui est déjà sélectionné.
- Placez le pointeur sur l’icône d’une ligne : elle se transforme en case à cocher. Cliquez dessus pour sélectionner cette ligne seule. Dès qu’une ligne est sélectionnée, toutes les lignes affichent leur case à cocher.
- Un simple clic sur une ligne efface la sélection et ouvre cette ligne. **Esc** l’efface aussi, et **Espace** sur une ligne ayant le focus la sélectionne ou la désélectionne.
- Sur un téléphone, ouvrez le menu **⋯** d’une ligne → **Sélectionner**, puis touchez des lignes pour en ajouter ou en retirer. Le menu d’une ligne propose aussi **Sélectionner** sur ordinateur.

Les sessions qui sont encore en cours de démarrage et les lignes de sous-agents sous une session ne peuvent pas être sélectionnées.

Tant que des sessions sont sélectionnées, une barre remplace **Nouvelle session** et les puces de filtre : « 3 sessions sélectionnées », avec **Effacer la sélection** (le ✕), et un bouton pour chaque action :

- **Archiver** : les archive, avec leurs sessions de sous-agents Hydor.
- **Reporter** : les horaires proposés par le menu, ou **Choisir une date et une heure** de votre choix.
- **Déplacer vers un dossier** : les dossiers de leur projet quand elles sont toutes dans un même projet, ou toutes dans aucun, avec une coche quand elles sont toutes dans ce dossier, **Sortir de leurs dossiers** et **Nouveau dossier…**, qui crée un dossier et y déplace toutes les sessions. Quand elles sont dans des projets différents, un message l’indique à la place : un dossier n’accepte que les sessions de son propre projet.
- **Déplacer vers un projet** : comme pour une seule session ; leurs sessions de sous-agents Hydor les suivent.
- **Clore** : pour celles qui sont terminées.
- **Supprimer** : demande d’abord confirmation (« Supprimer 3 sessions ? »), indique combien de leurs sessions de sous-agents sont supprimées avec elles et que cette action est irréversible.

Après une action, un message indique ce qui a été fait, avec les sessions de sous-agents concernées, et propose **Annuler** pour l’archivage, le report et les déplacements. Une session qu’une action n’a pas pu traiter est citée avec la raison, dans le message quand il y en a une ou deux, sinon dans une fenêtre, **Laissées telles quelles** : par exemple, une session en cours d’exécution ne peut pas être réglée, et un dossier n’accepte que les sessions de son propre projet.

### Classer les sessions dans des dossiers

Les dossiers sont à vous, pour classer vos sessions comme vous les pensez : « Voyages », « Impôts », « À lire ». Ils n’existent que dans la barre latérale : rien ne change sur votre ordinateur, et tous vos appareils affichent les mêmes. À ne pas confondre avec les dossiers dans lesquels vos sessions travaillent sur l’ordinateur, qui ont leur propre groupe sous **Projets**.

Un dossier est de l’un de ces deux types :

- **Hors de tout projet** : il apparaît dans la section **Dossiers**, au-dessus de **Projets**, et accueille les sessions qui ne sont dans aucun projet.
- **Dans un projet** : il apparaît sous le titre de ce projet, avant les autres sessions du projet, et accueille les sessions de ce projet.

Pour en créer un :

- Cliquez sur le **+** du titre **Dossiers**, ou sur le **+** du titre **Projets** → **Nouveau dossier…**. Ces deux gestes créent un dossier hors de tout projet.
- Pour un dossier dans un projet, ouvrez le menu **⋯** du projet dans la barre latérale → **Nouveau dossier**.
- Ouvrez le menu d’une session (⋯ ou clic droit) → **Déplacer vers un dossier** → **Nouveau dossier…** : le dossier est créé et la session y est placée (le bouton indique **Créer et déplacer**). Sous un projet, le dossier est créé dans ce projet.
- Le menu du bouton de filtre (**Filtrer et regrouper les sessions**) propose aussi **Nouveau dossier…**, tant que la liste est regroupée.

Donnez-lui un nom (60 caractères au maximum ; deux dossiers au même endroit ne peuvent pas porter le même nom) et appuyez sur **Créer**.

Pour placer une session dans un dossier, ouvrez son menu → **Déplacer vers un dossier** et choisissez le dossier ; celui où se trouve la session est coché, et **Retirer du dossier** l’en sort. Vous pouvez aussi faire glisser la session sur le titre du dossier (sur un téléphone, maintenez d’abord la session un instant pour la saisir). Cela fonctionne aussi depuis **Actives** et **Épinglées** : une session en cours de travail peut donc être placée tout de suite dans un dossier. Pour en placer plusieurs d’un coup, voir [Sélectionner plusieurs sessions](#select-several-sessions). Une session est dans un seul dossier au plus, et une session d’un projet ne peut aller que dans les dossiers de ce projet.

Le titre d’un dossier le replie, comme tous les autres titres ; les dossiers sont repliés au départ et indiquent le nombre de sessions qu’ils contiennent. Les dossiers sont classés par nom. Pour renommer un dossier, double-cliquez sur son nom, ou ouvrez son menu **⋯** → **Renommer**. **⋯** → **Supprimer le dossier** le supprime : ses sessions ne sont pas supprimées, elles restent dans la liste là où elles étaient (une confirmation est demandée quand le dossier en contient). Supprimer un projet retire ses dossiers de la même façon ; ses sessions restent.

Pour démarrer une session dans un dossier, cliquez sur le crayon à la fin de son titre (**Nouvelle session dans** suivi du nom du dossier), ou ouvrez son menu **⋯**, qui commence par **Nouvelle session**. La page de démarrage s’ouvre dans le projet du dossier (pour un dossier hors de tout projet, dans un emplacement hors de tout projet), avec une pastille « Dans le dossier » et son nom : la session démarre dans ce dossier, et la × de la pastille l’en détache. Si vous choisissez sur la page de démarrage l’emplacement d’un autre projet, le dossier ne peut plus s’appliquer et la pastille disparaît.

Une session en cours de travail apparaît toujours sous **Actives** en plus de son dossier, et une session épinglée sous **Épinglées** tant qu’elle est épinglée (voir [La liste des sessions](#the-session-list)). Les dossiers ne s’affichent que lorsque **Regrouper par dossier ou par projet** est activé dans le menu du bouton de filtre.

### La page de démarrage

**Nouvelle session** ouvre la page de démarrage. Elle demande « Sur quoi travaillons-nous ? », indique « Demandez ce que vous voulez : recherche, documents, plans, code. », et contient une grande zone de message avec une rangée de choix en dessous :

- **Fonctionne avec** : le programme qui fait le travail (Claude Code, Codex, Custom, ou un autre agent que vous avez ajouté).
- **Modèle** : le modèle de cet agent.
- **Dossier** : l’endroit où l’agent travaille, ou un projet, ou un nouveau dossier créé pour la tâche.
- **Agent** : l’agent avec lequel la session travaille (Général, Chercheur, Rédacteur, Développeur, Tuteur, Planificateur, Analyste, Créateur d’apps, ou l’un des vôtres ; voir [Agents](/guide/agents)).
- **Options** : effort, autorisations, mémoire, plafond de dépenses et plus encore. La pastille nomme celles que vous avez réglées autrement que par défaut.

Sur un ordinateur, une ligne sous la zone vous le rappelle : « Entrée pour démarrer · Maj+Entrée pour un retour à la ligne ». Lorsque le forfait d’un agent a épuisé son utilisation, une bannière au-dessus de la zone l’indique, ainsi que le moment de la réinitialisation.

Lorsqu’il s’est passé quelque chose depuis votre dernière visite, **Pendant votre absence** s’affiche sous la zone sur une seule ligne : ce qui s’est terminé, ce qui vous attend, ce qui s’est exécuté tout seul et ce qui s’exécute ensuite (voir [Pendant votre absence](#while-you-were-away)). Sinon, il n’apparaît pas.

Tant que la zone est vide, des **idées pour démarrer** s’affichent dessous : trois exemples de demandes, deux de vos apps et une automatisation.

- Cliquez sur un exemple pour le placer dans la zone. Modifiez-le comme vous voulez, puis envoyez-le : rien n’est envoyé tant que vous ne le faites pas. Là où il y a « … », mettez vos propres mots. Les exemples changent chaque jour, et dans un dossier contenant du code, ils portent sur le code.
- Cliquez sur une app pour ouvrir son formulaire : les deux apps que vous exécutez le plus, ou **Rapport de recherche approfondie** et **Planificateur de voyage** tant que vous n’en avez pas exécuté (voir [Apps](/guide/apps)).
- Cliquez sur l’automatisation (« Tous les lundis à 8 h 00, envoie-moi … ») pour la placer dans la zone : terminez-la et envoyez-la, et l’agent la configure comme une [tâche planifiée](/guide/tasks).

Les idées disparaissent dès que vous commencez à écrire. **Masquer** les range définitivement, sur tous les appareils ; activez [Idées pour démarrer](/settings?s=general&find=Starter%20ideas) dans Paramètres → App → Général pour les faire revenir. Sur un téléphone, elles forment une seule rangée que l’on fait défiler sur le côté.

En dessous, **Aujourd’hui** résume la journée en une ligne : « Aujourd’hui · 7 sessions · 12 modifications de fichiers · 0,84 $ », en omettant ce qui vaut zéro. L’argent correspond à ce que coûteraient les jetons de la journée aux tarifs de l’API, la même estimation que **Coût API (est.)** sur la page Activité : avec un forfait (Claude Code, Codex), vous payez à la place les frais de votre forfait. Survolez la ligne pour voir les lignes modifiées, les jetons et les requêtes ; cliquez dessus pour ouvrir la page Activité. Sur un téléphone, **Récentes** liste vos six dernières sessions sous la zone.

En haut à droite, **Explorer** ouvre un magazine fait pour vous : des articles et des actualités récentes sur ce sur quoi vous travaillez et ce qui vous intéresse, choisis d’après votre profil et vos dernières sessions (voir [Explorer](/guide/apps#explore)). Un point dessus signale qu’une nouvelle édition est prête et que vous ne l’avez pas encore ouverte.

La page de démarrage conserve séparément ses choix pour chaque projet, chaque dossier et **Nouveau dossier de tâche**, de sorte qu’un projet peut s’ouvrir avec son propre programme, son propre modèle et son propre agent (voir [Ce dont la page de démarrage se souvient](/guide/sessions#what-the-start-page-remembers)). Tout ce qui se trouve sur la page de démarrage est expliqué dans [Démarrer une session](/guide/sessions#start-a-session).

### Pendant votre absence

Quand vous revenez dans l’app, vous voyez au même endroit ce qui s’est passé pendant votre absence, sous la zone de message de la page d’accueil (au-dessus des idées pour démarrer). Le bloc est replié sur une ligne, le plus important d’abord, par exemple « 1 votre intervention est requise · 1 échec · 3 terminées · suivant : Brief du matin à 07 h 30 · Depuis hier 18 h 40 ». Une partie à zéro est omise. Cliquez sur la ligne pour l’ouvrir, ou sur l’une de ses parties : **votre intervention est requise**, **échec** ou **terminées** l’ouvre sur ces seuls éléments (**Tout afficher** ramène le reste), **suivant** ouvre les tâches planifiées, et l’heure affiche tout. Sur un téléphone, toute la ligne est un seul bouton qui l’ouvre, et l’heure figure dans l’en-tête du bloc ouvert.

Ouvert, il affiche jusqu’à six lignes, les plus importantes d’abord (**Afficher … de plus** liste le reste) :

- **Votre intervention est requise** : approbations, questions, formulaires, appels retenus dans la Boîte d’envoi et tout ce qui attend votre réponse, comme dans la [boîte de réception](/guide/inbox). Une approbation, une question, un formulaire ou un appel retenu a un bouton **Répondre ici**, qui ouvre la carte de la boîte de réception sous la ligne ; cliquez sur toute autre ligne pour aller là où l’élément attend.
- **Terminé** et **Échec** : sessions terminées depuis votre dernière visite et que vous n’avez pas ouvertes depuis, chacune avec le début de sa dernière réponse (ou ce qui s’est mal passé) et les fichiers qu’elle a créés. Cliquez sur un fichier pour l’ouvrir dans Fichiers, ou sur la ligne pour ouvrir la session. Une session dont le tour s’est achevé alors que des sous-agents, des tâches en arrière-plan ou des jobs qu’elle a lancés tournent encore n’est pas terminée : elle apparaît ici quand ils ont fini.
- **Exécutées seules** : exécutions de vos [tâches planifiées](/guide/tasks), des plannings de vos agents et de vos apps (lancées depuis la page Apps, un lien, l’API ou une app de discussion), chacune avec son résultat (**Terminé**, **Échec** ou **Rien de nouveau**) et son coût. Cliquez sur une exécution pour ouvrir la session dans laquelle elle s’est déroulée, ou l’exécution de l’app.
- **Prochaines aujourd’hui** : les tâches planifiées prévues plus tard dans la journée, sous les lignes.

Le bloc reste replié tant que vous ne l’ouvrez pas, même quand quelque chose requiert votre intervention. Ouvert ou replié, il reste comme vous l’avez laissé sur cet appareil. **Tout marquer comme vu** le vide : ce qu’il liste compte comme vu, et les sessions qu’il contient comme ouvertes, sur tous les appareils (leurs pastilles dans la barre latérale disparaissent aussi). Ce qui se passe ensuite s’affiche de nouveau. Les exécutions qui n’ont rien trouvé de nouveau, et ce qui s’exécute ensuite, ne le font jamais apparaître d’eux-mêmes.

Votre dernière visite correspond à la fin de la dernière fois où l’app est restée ouverte, au premier plan et utilisée pendant plus d’une minute, sur n’importe lequel de vos appareils : une visite sur votre téléphone compte aussi sur votre ordinateur. Recharger la page, ou un coup d’œil de moins d’une minute, ne la déplace pas, et une fenêtre laissée ouverte pendant que vous êtes loin de l’ordinateur ne compte pas. Ouvrir une session la marque comme vue, comme avant. Avant votre première visite, le bloc remonte à un jour en arrière. La page d’accueil d’une autre machine (Paramètres → Machines) affiche celui de cette machine ; une machine dotée d’une version plus ancienne de Hydor n’en affiche aucun.

Dans un terminal, `hydor away` affiche la même liste et `hydor away seen` la vide (voir [Hydor dans un terminal](/guide/terminal)).

## Démarrer votre première session

1. Vérifiez que l’agent peut travailler. Claude Code, Codex, Grok Build et Antigravity CLI fonctionnent une fois que vous y êtes connecté : ouvrez [Paramètres → Agents → Comptes](/settings?s=accounts&find=Accounts), trouvez le groupe **Comptes**, appuyez sur **Se connecter** à côté de l’agent et suivez les étapes (vous ouvrez un lien, vous approuvez, puis vous collez ou saisissez un code). Custom a besoin d’un modèle : ajoutez-en un dans [Paramètres → Agents → Modèles](/settings?s=models). La visite de bienvenue le fait avec vous la première fois. Voir [Agents, comptes et modèles](/guide/agents-models).
2. Appuyez sur **Nouvelle session** en haut de la barre latérale. L’app s’ouvre aussi sur la page d’accueil.
3. Appuyez sur **Fonctionne avec** sous la zone de message et choisissez le programme. **Modèle**, à côté, choisit son modèle ; celui marqué « par défaut » convient pour commencer.
4. Appuyez sur **Dossier** et choisissez où l’agent travaille :
   - un projet, sous **Projets**, pour travailler dans le dossier de ce projet avec ses documents et ses consignes ;
   - l’un des derniers dossiers que vous avez utilisés, sous **Dossiers**, ou un autre : **Parcourir** vos dossiers, ou saisissez le nom ou le chemin d’un dossier dans **Cherchez un projet ou un dossier, ou saisissez un chemin** ;
   - **Nouveau dossier de tâche**, pour un dossier neuf nommé d’après votre tâche (dans `~/Hydor`, sauf si vous le changez dans [Paramètres → Capacités → Vos agents](/settings?s=assistants&find=Task%20folders)).

   La plupart des agents démarrent dans un nouveau dossier de tâche si vous n’en choisissez pas ; le Développeur travaille dans le dossier que vous choisissez.
5. Saisissez ce que vous voulez obtenir dans la zone de message : décrivez une tâche ou posez une question. Ajoutez des fichiers avec le trombone, ou déposez-les sur la zone. Les fichiers déjà présents sur cet ordinateur arrivent depuis la page Fichiers : **Démarrer une session avec ce fichier** dans le menu d’un fichier (voir [Démarrer une session avec des fichiers](/guide/files-git#start-a-session-with-files)).
6. Appuyez sur Entrée, ou sur **Début**. Sur un téléphone, touchez la flèche ronde.

La session s’ouvre. Vous voyez les étapes de l’agent pendant qu’il travaille, en termes simples, puis sa réponse à la fin. Quand il veut exécuter une commande ou modifier un fichier que ses autorisations ne permettent pas d’elles-mêmes, une carte vous demande de **Autoriser** ou **Refuser**. Écrivez dans la zone de message en bas pour poursuivre la conversation. Vos choix sur la page d’accueil sont conservés pour la session suivante, sur tous les appareils.

Étape suivante : [Sessions](/guide/sessions) explique tout ce que vous pouvez faire dans une session.

## Tout rechercher avec Ctrl+K

La zone de recherche trouve n’importe quoi dans l’app au fil de la saisie, comme Spotlight sur un Mac. Ouvrez-la avec Ctrl+K (⌘K sur un Mac) depuis n’importe quelle page, sauf pendant que vous saisissez du texte dans un éditeur de code ou un terminal. La tuile **Recherche** de la barre d’icônes (sur un téléphone, **Recherche** parmi les outils du tiroir) l’ouvre aussi. Appuyez de nouveau sur Ctrl+K, ou sur Échap, pour la fermer.

### Ce qu’elle trouve

- **Aller à** : les pages de Hydor, comme Nouvelle session, Boîte de réception, Fichiers, Rechercher dans les fichiers, Git, Expériences, Jobs, Terminal, Apps, Nouvelle app, Projets, Connaissances partagées, Publié, Aperçu, Utilisation et limites, Arène de modèles, Activité, Système et Paramètres.
- **Actions** : Faire la visite, Ce que Hydor sait faire, Parler en mains libres, Notes de version, Basculer entre clair et sombre, Afficher ou masquer la barre latérale, Grouper les sessions par dossier ou par projet, Afficher ou masquer le panneau du terminal.
- **Paramètres** : chaque section des Paramètres et les options qu’elle contient. En ouvrir une ouvre sa section et pointe l’option.
- **Thèmes** : les thèmes intégrés et les vôtres. En ouvrir un bascule vers ce thème.
- **Sessions** : par titre, dossier, branche, premier message et agent avec lequel elles ont démarré (Général est omis, puisque c’est le cas de la plupart des sessions), y compris les sessions archivées, marquées **Archivée** et placées après les autres. En ouvrir une l’ouvre. Son aperçu indique son **Agent**.
- **Dans les messages** : les messages qui contiennent les mots saisis. En ouvrir un ouvre sa session à l’endroit de ces mots, avec la barre de recherche prête.
- **Mémoire** : vos notes de mémoire. En ouvrir une ouvre Paramètres → Mémoire à cette note.
- **Projets** : vos projets, par nom et description. En ouvrir un ouvre les détails du projet : dans la section **Projets**, sa propre page ; ailleurs, une fenêtre au-dessus de la page où vous êtes.
- **Apps**, **Tâches planifiées**, **Agents**, **Compétences**, **Pages**, **Images, vidéos et audio** et **Connexions** : les vôtres, et celles prêtes à l’emploi. Chacune s’ouvre là où elle se trouve.
- **Fichiers** : jusqu’à cinq fichiers dont le nom correspond, dans le dossier affiché par la page Fichiers (ou le dossier par défaut de l’app).
- **Historique**, **Favoris**, **Téléchargements** et **Conversations IA** : dans l’app de bureau, les pages que vous avez visitées dans votre propre [navigateur](/guide/web#your-own-browser), vos favoris, les fichiers qu’il a téléchargés et les conversations qu’il conserve depuis les [sites de conversation avec une IA](/guide/web#ai-chat-sites). Ils correspondent par leurs mots et, si la [Recherche par le sens](/settings?s=memory&find=Search%20by%20meaning) est activée, par leur sujet, même quand les mots diffèrent. Ouvrir une page l’ouvre dans un nouvel onglet de la page **Navigateur** ; ouvrir un téléchargement affiche le fichier dans son dossier ; ouvrir une conversation l’affiche à côté de la page. Ils restent sur cet ordinateur, la zone ne retient pas ce que vous avez saisi pour les trouver, et les agents n’ont jamais accès à votre historique, à vos favoris ni à vos téléchargements (les conversations IA que vous conservez, ils peuvent y faire des recherches).

### Choisir où elle cherche

**Rechercher dans**, à la fin du champ, indique où la zone cherche : **Partout** tant que vous ne choisissez pas d’endroits. Cliquez dessus pour voir la liste : **Sessions**, **Messages** (les mots échangés dans les sessions), **Projets**, **Fichiers conservés** (les pages, images, vidéos et sons que les agents ont créés et que vous avez conservés), **Apps**, **Fichiers**, **Mémoire**, **Tâches planifiées**, **Agents**, **Compétences**, **Connexions**, **Paramètres** (avec les thèmes), **Aller à et actions** (les pages et actions propres à l’app), **Guide** et, dans l’app de bureau uniquement, **Navigateur** (votre historique, vos favoris, vos téléchargements et vos conversations IA).

- Cochez-en un ou plusieurs, et la zone ne cherche que là. Le bouton les nomme (« Sessions, Fichiers conservés », ou « 3 endroits ») dans la couleur d’accent. Cliquez de nouveau sur un endroit pour le retirer, ou sur **Partout** pour chercher de nouveau dans tous.
- Sans rien saisir, elle liste ce que contiennent les endroits choisis, ceux que vous utilisez le plus d’abord : vos sessions, projets et pages récents, les sections des Paramètres, les sujets du guide. Les messages, les notes de mémoire et les fichiers attendent vos mots.
- Ce que vous choisissez est conservé sur tous les appareils jusqu’à ce que vous le changiez. Quand rien n’est trouvé, **Rechercher partout**, sous le message, cherche de nouveau dans tous les endroits.
- Sur un téléphone, **Rechercher dans** est l’icône de filtre à côté de **Annuler** (elle nomme les endroits dès que vous en choisissez), et sa liste s’ouvre depuis le bas de l’écran.

### Comment les résultats s’affichent

- La **Meilleure correspondance** vient en premier. Ensuite, chaque type a son groupe de quatre lignes au plus ; « 3 de plus dans Sessions » affiche le reste.
- Les images, vidéos, sons, pages conservées et fichiers s’affichent avec une vignette et leurs détails : ce qu’est chacun (une image, une vidéo, un document, des diapositives, une feuille de calcul, une image PNG…), sa taille ou sa durée, où il se trouve (un élément conservé indique « Fichiers › nom du projet », dans les fichiers du projet) et sa dernière modification. La description d’une page suit.
- Sur un grand écran, un aperçu à côté de la liste en dit plus sur le résultat sélectionné, et sur l’endroit où mène son ouverture. Une image ou une page y apparaît en plus grand (cliquez dessus pour l’ouvrir), et une vidéo ou un son y est lu directement.
- Sur un téléphone, les résultats occupent tout l’écran, sans aperçu : chaque ligne en dit assez pour distinguer les résultats, et elle est assez grande pour être touchée.
- ↑ et ↓ déplacent la sélection, Entrée ouvre. Échap efface ce que vous avez saisi, et un second Échap ferme la zone (si la liste **Rechercher dans** est ouverte, Échap ferme d’abord la liste).
- Sans rien saisir, elle liste les **Sessions récentes** et les **Suggestions** : les endroits que vous utilisez le plus (quelques-uns utiles tant qu’elle ne vous connaît pas). Si des endroits sont choisis dans **Rechercher dans**, elle liste plutôt ce qu’ils contiennent.
- La ligne du bas indique **Mots** ou **Mots et sens**. Avec la [Recherche par le sens](/settings?s=memory&find=Search%20by%20meaning) activée (elle l’est, sauf si vous la désactivez dans Paramètres → Capacités → Mémoire), les résultats correspondent aussi à ce que vous voulez dire avec d’autres mots, et dans d’autres langues.

### Elle apprend ce que vous utilisez

- Ce que vous choisissez, avec ce que vous avez saisi. Saisissez de nouveau les mêmes mots et ce résultat arrive aussitôt en premier.
- Les endroits que vous visitez, quel que soit le chemin pris : pages, sections des Paramètres, sessions, apps, fichiers. Parmi les résultats qui correspondent, ceux que vous utilisez remontent, d’autant plus que leur correspondance avec votre saisie est bonne, et de moins en moins avec le temps.
- L’app le conserve pour vous, si bien que votre téléphone et votre ordinateur apprennent ensemble.

## Utiliser l’app sur un téléphone

Pour accéder à l’app depuis votre téléphone, il lui faut une adresse HTTPS. [Paramètres → App → Utiliser sur votre téléphone](/settings?s=phone) vous en donne une en quelques clics, de façon privée avec Tailscale : seuls vos propres appareils y accèdent, et un code QR l’ouvre sur le téléphone. Un tunnel Cloudflare ou votre propre proxy fonctionne aussi. Voir [Téléphones, autres machines et partage](/guide/devices).

### L’ajouter à votre écran d’accueil

L’app s’installe comme une app et s’ouvre en plein écran :

- **iPhone ou iPad** : ouvrez-la dans Safari, puis Partager → **Ajouter à l’écran d’accueil**.
- **Android** : ouvrez-la dans Chrome, puis ⋮ → **Ajouter à l’écran d’accueil** (ou **Installer l’app**).

Une fois installée sur Android, ou avec Chrome ou Edge sur un ordinateur, Hydor apparaît aussi dans la feuille de partage : partagez une photo, un fichier ou un lien depuis une autre app vers Hydor, et la page d’accueil s’ouvre avec cet élément dans la zone de message. Voir [Partager vers Hydor depuis d’autres apps](/guide/devices#share-to-hydor-from-other-apps).

Sur un iPhone ou un iPad, les notifications ne fonctionnent que dans l’app ajoutée à l’écran d’accueil : ouvrez-la depuis là, puis activez [Notify this device](/settings?s=notifications&find=Notify%20this%20device) dans Paramètres → App → Notifications. Voir [Boîte de réception et notifications](/guide/inbox).

### La barre latérale est un tiroir

- Le bouton **Menu** en haut à gauche de chaque page l’ouvre. Il occupe tout l’écran.
- Les outils, dont **Projets**, sont réunis dans une grille en bas du tiroir.
- Toucher une session ou un outil vous y conduit et ferme le tiroir. **Fermer le menu** (la ×) le ferme aussi.
- Maintenez une session un instant pour la saisir, puis faites-la glisser : pour réorganiser les sessions actives ou épinglées, pour en épingler une, ou sur le titre d’un dossier ou d’un projet pour l’y placer.
- Maintenez un outil en bas un instant pour le saisir, puis faites-le glisser vers un autre emplacement parmi les outils.
- Le bouton **⋯** à la fin de chaque ligne ouvre le menu de la session : **Sélectionner**, **Renommer**, **Renommer le dossier**, **Épingler**, **Déplacer vers un dossier**, **Déplacer vers un projet**, **Reporter**, **Clore**, **Archiver** et **Supprimer**, qui demande d’abord confirmation.
- Pour choisir plusieurs sessions, ouvrez le **⋯** d’une ligne → **Sélectionner**, puis touchez des lignes pour les ajouter ou les retirer ; la barre avec **Archiver**, **Reporter**, les déplacements, **Clore** et **Supprimer** s’affiche en haut du tiroir. Toucher une ligne l’ouvre de nouveau dès qu’aucune n’est choisie (voir [Sélectionner plusieurs sessions](#select-several-sessions)).

### Les menus s’ouvrent en feuilles

Sur un téléphone, les choix sous la zone de message de la page d’accueil (Fonctionne avec, Modèle, Dossier, Agent, Options) s’ouvrent en feuilles depuis le bas de l’écran, sans être cachés par le clavier. Le champ de recherche de la feuille des dossiers attend que vous le touchiez, pour que le clavier ne couvre pas la liste.

### Saisir et envoyer

- La page d’accueil liste vos six dernières sessions sous la zone de message, sous **Récentes** ; **Toutes les sessions** ouvre le tiroir.
- Entrée passe à la ligne. Touchez la flèche ronde pour démarrer une session ou envoyer un message (avec un clavier connecté, Ctrl+Entrée ou ⌘Entrée envoie aussi).
- Dans une session, la zone de message affiche une puce avec le modèle (et l’effort et les autorisations quand ils ne sont pas habituels). Elle ouvre une feuille avec **Modèle**, **Effort**, **Autorisations** et la part de l’espace de la conversation déjà utilisée, avec **Compacter**.
- Pour citer une partie d’une réponse ou de votre propre message, sélectionnez-la : **Devis** apparaît juste sous la sélection.
- **Détails** s’ouvre au-dessus de la conversation, uniquement quand vous le demandez.
- La zone de recherche occupe tout l’écran ; **Annuler** la ferme.
- Le bouton de capture d’écran n’existe que sur les ordinateurs.

## Raccourcis clavier

Sur Mac, utilisez ⌘ là où ce tableau indique Ctrl, sauf pour Ctrl+` et Ctrl+Espace, qui restent Ctrl.

| Touches | Action | Où |
| --- | --- | --- |
| Ctrl+K | Ouvre ou ferme la zone de recherche | Partout, sauf pendant la saisie dans un éditeur de code ou un terminal |
| Ctrl+B | Affiche ou masque la colonne à côté de la barre d’icônes : la barre latérale, ou celle des Apps, des agents, de l’Aide ou des Paramètres (la barre d’icônes reste) | Partout sur un ordinateur, sauf dans un éditeur de code |
| Ctrl+` | Affiche ou masque le panneau du terminal en bas | Sur un ordinateur |
| Ctrl+P | Ouverture rapide : accéder à un fichier à partir d’une partie de son nom, dans le dossier que montre la page Fichiers | Partout |
| Ctrl+Z | Annule un épinglage, un désépinglage, un archivage, un désarchivage ou une mise en veille, dans les 8 secondes | En dehors des champs de texte |
| Entrée | Démarre la session ou envoie le message | La page de démarrage et la zone de message (sur téléphone : un retour à la ligne) |
| Maj+Entrée | Un retour à la ligne | La zone de message |
| Ctrl+Entrée | Pendant que l’agent travaille : l’opposé d’Entrée (mettre en file d’attente au lieu de rejoindre le tour, ou l’inverse). Sur téléphone : envoie | La zone de message |
| Maj+Tab | Passe au mode d’autorisation suivant | La zone de message, sur la page de démarrage ou dans une session |
| ↑ dans une zone vide | Rappelle vos messages précédents dans cette session, un par un (↓ pour revenir en avant) | La zone de message dans une session |
| Ctrl+S | Met le brouillon de côté ; dans une zone vide, le rétablit | La zone de message dans une session |
| @ | Liste les fichiers du dossier de la session à désigner | La zone de message |
| / au début | Liste les commandes et les compétences de l’agent (Claude Code) | La zone de message |
| ↑ ↓, Entrée ou Tab, Échap | Parcourir, insérer ou fermer les listes @ et / | La zone de message |
| Ctrl+F | Recherche du texte dans les messages de cette session | Dans une session |
| Entrée, Maj+Entrée | Résultat plus ancien, résultat plus récent | La barre de recherche |
| 1 à 9 | Choisit une option de la question posée par l’agent | Une carte de question, tant qu’aucun champ de texte n’a le clavier |
| F2 | Renomme la session sélectionnée | La liste des sessions de la barre latérale |
| Ctrl+clic | Sélectionne ou désélectionne une session sans l’ouvrir | La liste des sessions de la barre latérale |
| Maj+clic, Ctrl+Maj+clic | Sélectionne les lignes depuis la dernière sélectionnée jusqu’à celle-ci ; ajoute cette plage à la sélection | La liste des sessions de la barre latérale |
| Espace | Sélectionne ou désélectionne la ligne ayant le focus | La liste des sessions de la barre latérale |
| Échap | Efface la sélection de sessions | La liste des sessions de la barre latérale |
| ↑ ↓, Entrée, Échap | Se déplacer, ouvrir, effacer puis fermer | La zone de recherche |
| ↑ ↓, Entrée, Tab | Se déplacer, choisir, lister les dossiers qu’il contient | Le menu des dossiers sur la page de démarrage |
| Ctrl+S | Enregistre le fichier | L’éditeur de fichiers |
| Ctrl+Espace, → | Liste les suggestions de commandes ; accepte la suggestion grise | Un terminal |

## Obtenir de l’aide

**Aide** dans la barre d’icônes (dans le tiroir sur téléphone) ouvre ce guide. Dans une fenêtre large, elle comporte une colonne du même genre que celle de la barre latérale : le logo et **Masquer la barre latérale** sur une ligne, puis **Accueil de l’aide** et chaque sujet, regroupés comme le fait la première page, chacun avec son icône et celui qui est ouvert signalé. La première page affiche alors sa zone de saisie, quelques questions fréquentes et **Ce que Hydor sait faire** (ci-dessous). Dans une fenêtre plus étroite ou sur téléphone, les cartes de la première page ouvrent les sujets, et **Tous les sujets** en haut d’un sujet permet de revenir en arrière ; dans une fenêtre large où la colonne est masquée, les cartes se trouvent aussi sur la première page. Saisissez une question ou quelques mots dans la zone de la première page :

- **Les sections correspondantes** s’affichent pendant la saisie ; cliquez sur l’une d’elles pour l’ouvrir. La zone de recherche (Ctrl+K) les trouve aussi. Pendant la saisie, les questions et **Ce que Hydor sait faire** s’effacent.
- **Appuyez sur Entrée**, ou cliquez sur **Demander**, et un agent répond dans un panneau à côté du guide, avec des liens vers le bon endroit. Il peut aussi modifier un paramètre ou configurer quelque chose pour vous, une fois que vous avez confirmé le changement sur une carte. La réponse est une session ordinaire, avec l’agent et le modèle que vous avez choisis en dernier sur la page de démarrage : posez d’autres questions dans le panneau, ou ouvrez-la sur sa propre page avec la flèche en haut du panneau.

Sous la zone de saisie, la première page présente **Ce que Hydor sait faire**, avec une carte pour chaque fonction qu’on a tendance à manquer : **Importer depuis ChatGPT ou Claude**, **Apps**, **Créer votre propre app**, **Cartes de réponse**, **Suggestions de mots**, **Documents, diapositives et feuilles de calcul**, **Recherche approfondie**, **Du travail qui s’exécute tout seul**, **Objectifs**, **Expériences**, **Sur votre téléphone** et, dans les apps de bureau, **Un navigateur à part entière**. Chacune indique en une ligne ce qu’elle fait et par quoi commencer : une demande comme « Planifie 4 jours à Lisbonne en mai » qui va dans la zone de message de la page de démarrage (jamais envoyée à votre place, pour que vous puissiez la modifier d’abord), ou un bouton qui ouvre l’endroit concerné (**Ouvrir l’import**, **Créer une app**, **Ouvrir le paramètre**, **Ouvrir Expériences**, **Utiliser sur votre téléphone**, **Ouvrir le navigateur**). **Comment ça marche** ouvre la section du guide correspondante. Cette section a sa propre adresse, [Aide → Ce que Hydor sait faire](/guide#what-hydor-can-do), qu’ouvrent aussi la dernière page de la visite et « Ce que Hydor sait faire » dans la zone de recherche.

Dans une fenêtre étroite ou sur un téléphone, **Demander à un agent** en haut à droite ouvre le même panneau ; « Demander à un agent à propos de l’app » dans la zone de recherche aussi. Les sujets sont regroupés sous la zone de saisie sous forme de cartes, ou dans la colonne dans une fenêtre large. Dans un sujet, la zone en haut à droite trouve des sections et interroge aussi un agent. Chaque sujet ouvre ses sections une à une (**Tout ouvrir** les affiche toutes) et se termine par des idées de questions à poser à un agent : cliquez sur l’une d’elles pour la placer dans la zone du panneau, modifiez-la si vous le souhaitez, puis envoyez-la.

- La visite de bienvenue vous présente l’app et configure les agents que vous voulez utiliser. Lancez-la avec **Faire la visite** en haut de l’Aide, depuis [Faire la visite](/settings?s=general&find=Take%20the%20tour) dans Paramètres → App → Général, ou en tapant « visite » dans le champ de recherche. Tout le monde a droit à une étape sur ce que les autres assistants savent de vous. Si aucun fichier d’un autre agent n’est présent sur cet ordinateur, l’étape s’intitule **Vous venez de ChatGPT ou de Claude ?** : elle explique comment leur demander vos données (l’export qu’ils vous envoient par e-mail, un fichier .zip : dans ChatGPT, Paramètres → Contrôles des données → Exporter les données ; dans Claude, Paramètres → Confidentialité → Exporter les données), et **Importez ce qu’ils savent** ouvre [Importer](/guide/memory#bring-in-from-other-assistants) par-dessus la visite, pour le lire dans des notes que vous choisissez. Si Hydor trouve sur cet ordinateur le dossier d’un autre agent que vous utilisiez avant (Claude Code, Codex ou un autre), l’étape s’intitule **Vous venez d’un autre agent ?** : elle indique ce qu’elle a trouvé, mentionne aussi l’export, et le même bouton importe ce que cet agent sait de vous ainsi que les compétences que vous avez créées. **Suivant** passe à la suite sans rien importer. Après les étapes qui présentent les outils de la barre latérale vient une étape consacrée aux **Apps**, avec trois demandes à essayer, et la dernière page propose **Voir ce que Hydor sait faire**, qui termine la visite et ouvre [Ce que Hydor sait faire](/guide#what-hydor-can-do) dans l’Aide. Dans une app de bureau, lorsque Hydor trouve d’autres navigateurs sur cet ordinateur, une étape supplémentaire suit, **Importer vos favoris et votre historique ?** : elle liste chaque navigateur avec le nombre de ses favoris et de ses pages d’historique, et **Importer** à côté de l’un d’eux importe ce qui est activé, **Favoris** et **Historique** (voir [Importer des favoris](/guide/web#bring-in-bookmarks) et [Historique](/guide/web#history)) ; **Suivant** passe à la suite sans rien importer. Sur un Mac, tant que macOS empêche Hydor de lire Safari, la ligne de ce navigateur affiche **Ouvrir les Réglages Système** à la place de **Importer** ; si Hydor doit redémarrer après que vous l’avez autorisé à cet endroit, la visite reprend à cette étape. Tant qu’un autre navigateur est votre navigateur par défaut, une étape de plus demande **Faire de Hydor votre navigateur par défaut ?**, avec **Définir par défaut** et **Passer** (voir [Faire de Hydor votre navigateur par défaut](/guide/web#make-hydor-your-default-browser)). Dans une app de bureau, une dernière étape demande **L’utiliser aussi sur votre téléphone ?** : **La configurer** termine la visite sur [Utiliser sur votre téléphone](/settings?s=phone), et **Pas maintenant** passe à la suite. Ensuite, des astuces présentent le reste de l’app, une partie à la fois, la première fois que vous y accédez (voir [Faire la visite](/guide/app#take-the-tour)).
- Les **Notes de version** (dans Paramètres → App → Général, ou depuis la zone de recherche) indiquent ce qui a changé dans chaque version. Après une mise à jour, une note « Nouveautés » s’affiche une seule fois.
- Les agents de l’app lisent aussi ce guide : demandez « comment faire pour… » dans n’importe quelle session, et l’agent peut vous répondre, ou le faire à votre place (voir [Laisser les agents piloter l’app à votre place](/guide/ask-agents)).

## Demander à un agent

- « Lesquelles de mes sessions m’attendent en ce moment, et de quoi chacune a-t-elle besoin ? »
- « Démarre une session Codex dans ~/code/shop qui fait passer les tests du paiement. »
- « Trouve la session où nous avons planifié le voyage à Lisbonne et épingle-la. »
- « Pourquoi une session qui attend la réinitialisation de son utilisation est-elle encore dans Actives ? »
- « Affiche mes sessions dans la barre latérale par jour, sans les groupes de dossiers. »
- « Crée un dossier nommé Voyages et mets-y mes sessions sur Lisbonne. »
- « Crée un dossier nommé Relectures dans mon projet Thèse et mets-y cette session. »
- « Déplace mes sessions sur Lisbonne vers le projet Voyages. »
- « Archive toutes mes sessions de la semaine dernière qui sont terminées, avec leurs sous-agents. »
- « Comment sélectionner plusieurs sessions dans la barre latérale et les mettre en veille ensemble ? »
- « La prochaine fois que j’ouvrirai la page de démarrage, règle-la sur Claude Code avec l’agent Chercheur. »
- « Masque les idées de départ sous la zone de message de la page de démarrage. »
- « Que s’est-il passé pendant mon absence ? Y a-t-il eu des échecs ? »
- « Marque tout ce qui se trouve dans Pendant votre absence comme vu. »
- « Combien mes sessions d’aujourd’hui ont-elles coûté aux tarifs de l’API ? »
- « Fais en sorte que ma zone de recherche ne cherche que dans mes sessions et mes pages. »
- « La zone de recherche peut-elle retrouver la page sur les hôtels de Lisbonne que j’ai consultée le mois dernier ? » (dans l’app de bureau : votre historique, vos favoris et vos téléchargements, par leurs mots ou par leur sujet ; les agents ne peuvent pas les consulter, seulement les conversations IA que vous conservez)
- « Place Paramètres en premier parmi les outils en bas de ma barre d’icônes. »
- « Place Projets en premier parmi les sections de ma barre d’icônes. »
- « Place mon projet Thèse en premier parmi les groupes de ma barre latérale. »
- « Lesquels de mes projets Hydor a-t-il créés à partir de mes sessions Claude Code et Codex ? »
- « Que contient ma boîte de réception ? »
- « Configure l’app pour que je puisse l’utiliser sur mon téléphone. »
- « Quelles exécutions Codex depuis le terminal apparaissent dans la barre latérale ? »
