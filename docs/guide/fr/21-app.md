# Apparence, langue et mises à jour

Comment l’app s’affiche et se comporte pour vous, et comment elle se tient à jour : mode sombre ou clair, thèmes intégrés et vos propres thèmes, langue, part de mouvement dans l’app, rôle de la touche Entrée pendant qu’un agent travaille, démarrage avec l’ordinateur, maintien en éveil pendant que les agents travaillent, demande rapide à un agent depuis n’importe quelle app, mises à jour et notes de version. Cette page couvre aussi le mot de passe pour les navigateurs et les téléphones, la déconnexion et l’endroit où l’app conserve ses données.

![Paramètres → Général : les thèmes](images/app.webp)

## Choisir le mode sombre, clair ou celui de votre appareil

Ouvrez [Paramètres → App → Général](/settings?s=general&find=Appearance). Le groupe **Apparence** a un sélecteur à côté de son titre :

- **Sombre** : toujours un thème sombre.
- **Clair** : toujours un thème clair.
- **Système** : suit votre appareil, avec un thème sombre quand il est réglé sur sombre (la nuit, par exemple) et un thème clair sinon.

Le mode est conservé dans ce navigateur, donc votre téléphone et votre ordinateur peuvent différer. La zone de recherche (Ctrl+K, ⌘K sur Mac) propose **Basculer entre clair et sombre**, qui passe aussitôt le mode sur clair ou sur sombre.

## Choisir un thème

Sous le titre, dans le cadre du groupe, les thèmes apparaissent sous forme de petites images de l’app dans leurs couleurs, sur deux rangées : **Sombre** et **Clair**. Quatre sont fournis avec l’app :

- **Hydor Sombre** : noir pur derrière vos sessions, panneaux noir-bleu froid et accent bleu pervenche. C’est le thème sombre par défaut.
- **Minuit** : noir pur derrière vos sessions, panneaux presque noirs et chauds, et accent doré.
- **Hydor Clair** : blanc cassé chaud avec un accent doré profond. C’est le thème clair par défaut.
- **Sauge** : un papier gris-vert froid avec un accent bleu-vert profond.

Cliquez sur un thème pour l’utiliser. Il devient le thème de son mode, et le mode bascule dessus (sauf si le mode est **Système**\u00a0: il s’affiche alors chaque fois que votre appareil est dans ce mode). Chaque mode garde son propre choix : vous pouvez avoir Minuit la nuit et Sauge le jour. Avec **Système** activé, les rangées indiquent lequel est « affiché actuellement ». Saisir le nom d’un thème dans la zone de recherche le trouve aussi, et le choisir bascule dessus.

Chaque image a un menu (⋯, visible quand vous la survolez sur un ordinateur) :

- **Créer une copie à modifier** : ouvre l’éditeur de thème avec une copie de celui-ci.
- **Copier pour partager** : copie le thème sous forme de texte, à importer ailleurs.
- **Modifier** et **Supprimer** : uniquement pour les thèmes que vous avez créés. La suppression demande d’abord confirmation, et les appareils qui l’utilisaient reviennent au thème Hydor.

Le thème affiché se choisit dans chaque navigateur. Les thèmes que vous créez sont conservés par l’app et proposés sur chaque appareil que vous utilisez.

## Créer votre propre thème

1. Cliquez sur [**Nouveau thème**](/settings?s=general&find=New%20theme) sous les images. L’éditeur s’ouvre avec une copie du thème actuellement affiché, nommée « Mon thème » (ou utilisez **Créer une copie à modifier** sur n’importe quel thème).
2. Donnez-lui un nom, puis choisissez **Sombre** ou **Clair** comme base. La base définit les couleurs du code et celles que les programmes affichent dans le terminal, et complète toute couleur que le thème ne précise pas.
3. Modifiez les couleurs de votre choix : cliquez sur un échantillon pour en choisir une, ou saisissez un code hexadécimal comme `#1e3a2f`.
4. Cliquez sur **Enregistrer le thème**. L’app l’utilise immédiatement.

Pendant que vous modifiez, toute l’app montre vos changements, ce qui vous permet de voir chaque couleur là où elle est utilisée. Rien n’est conservé tant que vous n’enregistrez pas : **Annuler**, ✕ (**Fermer sans enregistrer**) ou Échap rétablissent le thème que vous aviez. **Copier** copie le thème sous forme de texte, comme **Copier pour partager**. L’éditeur est un panneau à droite sur ordinateur, et une feuille qui monte du bas sur téléphone.

Vous pouvez avoir jusqu’à 40 thèmes à vous ; **Nouveau thème** et **Importer** deviennent alors grisés.

### Les couleurs que vous pouvez régler

- **Arrière-plans** : Page (derrière tout), Barre latérale, Cartes (la zone de message, les cartes de paramètres, les panneaux), Menus et boîtes de dialogue, Champs (zones de saisie et fonds discrets), Survol (lignes sous le pointeur, pastilles), Sélection (la ligne ouverte, les boutons secondaires).
- **Texte** : Texte, Texte secondaire, Texte atténué (indications, heures, libellés).
- **Bordures** : Bordures, Bordures marquées (zones de saisie et boutons à contour).
- **Accent** : Accent (boutons principaux, liens, focus, sélection), Texte sur l’accent.
- **Statut** : En cours ; À vous de jouer, avertissements ; Terminé, lignes ajoutées ; Échec, lignes supprimées ; Information.
- **Agents** : Claude, Codex.
- **Code et terminal** : Blocs de code, Arrière-plan du terminal, Texte du terminal.

Une couleur de texte qui devient difficile à lire sur les arrière-plans où elle se trouve affiche un avertissement, « difficile à lire », avec son contraste (par exemple 2,8:1). Un contraste de 4,5:1 se lit bien, ou 3:1 pour le texte atténué.

## Partager un thème ou en importer un

Pour donner un thème à quelqu’un, ou à un autre de vos Hydor :

1. Dans le menu du thème (⋯), choisissez **Copier pour partager** (ou **Copier** dans l’éditeur). Le thème est copié sous la forme d’un court texte.
2. Envoyez ce texte.

Pour ajouter un thème qu’on vous a donné :

1. Cliquez sur [**Importer**](/settings?s=general&find=Import) sous les images des thèmes.
2. Collez le texte dans **Importer un thème** et cliquez sur **Ajouter un thème**.

Le thème est ajouté aux vôtres et utilisé aussitôt. Si le texte n’est pas un thème, l’app affiche « Ce n’est pas un thème » et demande ce que **Copier pour partager** vous a donné.

## Changer la langue

[Paramètres → App → Général → Apparence → Langue](/settings?s=general&find=Language) est un menu avec les langues dans lesquelles l’app est affichée :

- **English** (anglais)
- **Deutsch** (allemand)
- **Español** (espagnol)
- **Français** (français)
- **Português (Brasil)** (portugais, Brésil)
- **Ελληνικά** (grec)
- **日本語** (japonais)
- **中文（简体）** (chinois simplifié)

Choisir une langue recharge la page dans cette langue. Le choix est conservé dans ce navigateur ; au départ, l’app suit la langue de votre navigateur si elle la gère, et l’anglais sinon.

Seuls les mots de l’app changent, et les dates et heures s’écrivent comme dans cette langue. Ce que les personnes et les agents ont écrit reste tel quel : conversations, notes de mémoire, noms et descriptions que vous avez donnés aux éléments, fichiers, code et terminaux.

Les agents vous écrivent dans la langue que vous choisissez : on le leur demande, sauf si vous leur écrivez dans une autre langue ou en demandez une, et le code, les commandes et les noms de fichiers restent tels quels. Cela parvient à chaque agent quand il démarre ou reprend. Les notifications arrivent aussi dans cette langue, y compris sur votre téléphone. L’app indique sa langue aux agents à chaque ouverture ; si vos appareils sont réglés sur des langues différentes, les agents et les notifications suivent celle ouverte en dernier.

## Choisir la part de mouvement

Quand vous triez un tableau dans une réponse, les lignes glissent vers leur nouvelle position avec **Pleine** et **Calme**. Sur ordinateur, avec **Pleine**, une épingle rejoint la confirmation qui indique le nom du tableau de bord choisi. Lorsque vous ouvrez ou fermez le résultat d’un outil ou un projet dans la liste des sessions, son contenu se déplie ou se replie sous son en-tête.

[Paramètres → App → Général → Apparence → Animations](/settings?s=general&find=Motion) détermine la part de mouvement de l’app sur cet appareil :

- **Pleine** (par défaut) : tout bouge. Un bouton s’enfonce un peu quand vous appuyez dessus puis revient, une copie se transforme en coche qui se dessine, un interrupteur rebondit, la barre de la barre d’icônes glisse vers la page ouverte, le point d’une session change selon son statut (un anneau s’étend quand le travail se termine, deux pulsations quand elle a besoin de vous), les listes glissent vers leurs nouvelles places et se referment là où un élément a disparu, les nombres comptent jusqu’à leurs nouvelles valeurs, le badge de la Boîte de réception fait un petit saut, l’eau du logo monte une fois quand une session se termine, les images scintillent jusqu’à leur arrivée, et une étape qui se termine dessine sa coche. Cinq autres choses bougent quand vous ouvrez quelque chose : la barre latérale glisse quand vous la masquez ou l’affichez, la colonne à côté d’une page (la colonne de droite du Navigateur, le panneau **Demander à un agent** de la page Fichiers) glisse pour entrer et sortir, les pages s’enchaînent en fondu quand vous passez de l’une à l’autre (sauf vers ou depuis le Navigateur), les aspects clair et sombre se fondent quand vous changez de thème, et les fenêtres apparaissent à l’ouverture, au-dessus d’une page qui s’assombrit derrière elles. Une boîte de dialogue ou une fenêtre (les détails d’un projet, la fenêtre d’un fichier, une page ouverte par-dessus l’app, l’éditeur d’agent) monte un peu en grandissant jusqu’à sa taille, et sur téléphone, où ces fenêtres se tiennent en bas de l’écran, elle monte depuis le bord inférieur comme une feuille. Un panneau latéral (les détails d’une session sur un écran étroit, le panneau d’une tâche en arrière-plan) glisse depuis la droite. La zone de recherche (Ctrl+K) et la visionneuse d’images et de vidéos apparaissent rapidement en fondu. Elles se ferment aussitôt.
- **Calme** : tout cela sauf les cinq derniers éléments. Rien ne glisse ni ne se fond quand vous ouvrez une page ou une fenêtre.
- **Désactivé** : rien de tout cela. Seul le travail en cours continue de bouger : le flot d’eau qui parcourt le Ω pendant un chargement, et les points des sessions au travail.

Chacun de ces mouvements dure moins d’une demi-seconde, ne retarde jamais ce que vous ouvrez et ne se répète jamais, sauf le travail en cours. Le réglage **Réduire les animations** de votre appareil l’emporte toujours : s’il est activé, l’app se comporte comme si **Désactivé** était choisi, quoi que dise ce paramètre. Le choix est conservé dans ce navigateur. Sur téléphone, les glissements de la barre latérale et des colonnes et les fondus entre pages ne se jouent pas, mais les fenêtres montent toujours depuis le bas.

## Agrandir le texte

Si le texte est trop petit à lire, par exemple sur un téléphone, [Paramètres → App → Général → Apparence → Taille du texte](/settings?s=general&find=Text%20size) l’agrandit sur cet appareil : **Par défaut**, **Grand** (environ 15 % plus grand) ou **Plus grand** (environ 30 % plus grand). Il agrandit ce que vous lisez et écrivez : les messages d’une conversation (les réponses de l’agent et les vôtres), les pages d’Aide et la zone de saisie. Les menus, la barre latérale, les éditeurs et les cartes qu’un agent affiche gardent leur taille. Le choix est conservé dans ce navigateur : votre téléphone et votre ordinateur peuvent donc différer.

## Décider du rôle d’Entrée pendant qu’un agent travaille

Dans le groupe **Sessions**, [**Envoi pendant qu’un agent travaille**](/settings?s=general&find=Sending%20while%20an%20agent%20works) décide de ce qui se passe quand vous envoyez un message alors que l’agent est au milieu d’un tour :

- **Rejoindre le tour** (par défaut) : Entrée ajoute votre message au tour en cours, de sorte que l’agent en tient compte tout de suite. Ctrl+Entrée (⌘Entrée sur Mac) attend plutôt la fin du tour.
- **Attendre qu’il se termine** : Entrée met votre message dans la file d’attente, et il part à la fin du tour. Ctrl+Entrée (⌘Entrée sur Mac) l’ajoute plutôt au tour en cours.

Le choix est conservé dans ce navigateur. Pour en savoir plus sur la file d’attente, voir [Sessions](/guide/sessions).

## Activer ou désactiver les suggestions du terminal

Dans le groupe **Terminaux**, [**Suggestions du terminal**](/settings?s=general&find=Terminal%20suggestions) (activées par défaut) affiche du texte gris après le curseur dans les terminaux de l’app, avec la suite la plus probable de la commande ; → l’accepte. La désactiver masque seulement le texte gris : Ctrl+Espace affiche toujours la liste des suggestions. Le réglage est conservé dans ce navigateur. Voir [Suggestions grises](/guide/files-git#grey-suggestions).

## Reprendre les sessions après une limite d’utilisation

[**Reprendre après les limites d’utilisation**](/settings?s=general&find=Resume%20after%20usage%20limits) (désactivé par défaut) : quand un tour s’arrête parce que l’utilisation d’un forfait est épuisée, la session continue d’elle-même une minute après la réinitialisation de la limite. Ce réglage est conservé par l’app, il fonctionne donc sans navigateur ouvert. Pour en savoir plus, voir [Utilisation, limites et coûts](/guide/usage).

## Nommer les nouvelles sessions à votre façon

Les [**Règles de titre**](/settings?s=general&find=Title%20rules) sont des règles en mots sur la façon de nommer les nouvelles sessions : « Commence par la date du jour, comme 2026-12-08. », « Écris les titres en grec. », « Mets le numéro de ticket en premier. » Elles partent au modèle d’appoint avec sa consigne, avec la date du jour, chaque fois qu’il nomme une session ; un projet peut ajouter ses propres règles dans son onglet **Paramètres**, et le modèle reçoit les deux. La réponse reste un titre court sur une ligne.

Une session dont le premier message est trop vague pour la nommer (un lien et rien d’autre, « salut », « continue », une erreur collée sans mots de votre part, moins de quatre mots) est nommée de nouveau une seule fois, après la première réponse de l’agent : une question courte de plus au modèle d’appoint, avec les mêmes règles. Un titre que vous ou l’agent avez donné n’est jamais remplacé. Les sessions confidentielles ne sont jamais nommées une seconde fois. Voir [Le titre d’une nouvelle session](/guide/sessions#start-a-session). Les règles sont conservées par l’app, elles fonctionnent donc sans navigateur ouvert, et jusqu’à 600 caractères y tiennent.

## Supprimer les sessions inactives

L’app conserve chaque session, quoi que fasse le programme propre à l’agent (voir [Chaque session est conservée](/guide/usage#every-session-is-kept)), jusqu’à ce que personne ne l’ait utilisée depuis longtemps. [**Supprimer les sessions inactives**](/settings?s=general&find=Delete%20inactive%20sessions) (activé par défaut) supprime les sessions inactives depuis **1 an**, quelques centaines par jour au maximum.

- Choisissez la durée d’inactivité autorisée dans le menu à côté de l’interrupteur, sur sa ligne : **Après 3 mois**, **Après 6 mois**, **Après 1 an**, **Après 2 ans** ou **Après 5 ans**.
- Désactivez l’interrupteur pour conserver toutes les sessions pour toujours.
- Une session est comptée comme inactive à partir de la dernière fois où quelque chose s’y est passé.
- Certaines sessions restent toujours : celles qui sont épinglées, et celles qui sont au travail, qui vous attendent, qui ont des messages en file d’attente, qui sont en pause, qui doivent reprendre après une limite, qui s’exécutent dans VS Code ou dans un terminal, ou qui ont une pull request ouverte.
- Une session supprimée quitte la liste et sa conversation disparaît, mais ses chiffres restent dans [Activité](/stats).

Ce réglage est conservé par l’app, il fonctionne donc sans navigateur ouvert.

## Limiter chaque session

[**Limiter chaque session**](/settings?s=general&find=Limit%20each%20session) plafonne ce qu’une session peut utiliser : le programme de son agent et tout ce qu’il exécute (les commandes, les serveurs qu’il démarre). Choisissez la mémoire (de **2 Go de mémoire** à **16 Go de mémoire**, ou **Aucune limite de mémoire**) et les processeurs (de **1 processeur** à **8 processeurs**, ou **Aucune limite de processeur**).

- Les limites s’appliquent à partir du prochain démarrage de l’agent d’une session ; les sessions déjà en cours gardent celles avec lesquelles elles ont démarré.
- Au-delà de sa mémoire, le programme qui en a demandé davantage est arrêté, pas l’app ni une autre session : l’agent voit sa commande se terminer et peut continuer. Les Infos de la session et Système → Moniteur l’indiquent : « un a été arrêté à sa limite de mémoire ».
- À sa limite de processeurs, les programmes de la session s’exécutent plus lentement, et le reste de l’ordinateur reste libre.
- Les limites fonctionnent sous Linux, via le systemd de votre utilisateur : chaque session s’exécute dans un scope qui lui est propre. Ailleurs, ou sans systemd utilisateur en cours d’exécution, les menus sont désactivés et le (i) de la ligne en donne la raison ; ce que chaque session utilise reste visible dans [Moniteur](/system/monitor).

## Démarrer l’app avec l’ordinateur

Dans le groupe **Démarrage et mises à jour**, [**Démarrer au démarrage de cet ordinateur**](/settings?s=general&find=Start%20when%20this%20computer%20starts) relance l’app après un redémarrage de l’ordinateur et après un plantage. Il est activé par défaut : l’installateur configure l’app comme un service, et une copie lancée à la main depuis un clone git en configure un la première fois qu’elle s’exécute. Ce que l’interrupteur peut faire dépend de la façon dont l’app s’exécute, et la ligne en dessous (ainsi que son (i)) l’indique :

- **Comme service de votre utilisateur** (l’installation habituelle) : l’interrupteur l’active ou le désactive. L’app démarre au démarrage de l’ordinateur, avant même que quiconque se connecte ; si la ligne dit qu’elle ne démarre qu’une fois que vous êtes connecté, exécutez une fois `sudo loginctl enable-linger $USER` sur l’ordinateur pour changer cela.
- **Comme service système** : le modifier demande des droits d’administrateur sur l’ordinateur.
- **Dans Docker** : sa politique de redémarrage la relance (`restart: unless-stopped`), et l’interrupteur ne peut pas la modifier.
- **Dans une app de bureau** : elle s’ouvre en arrière-plan quand vous vous connectez, avec son icône dans la barre des menus (sous Windows dans la zone de notification de la barre des tâches, sous Linux dans la zone de notification du système) et sa fenêtre fermée. Elle est activée dès la première ouverture (l’app Mac depuis le dossier Applications).
- **Lancée d’une autre façon** : l’activer la configure comme service de votre utilisateur. Là où ce n’est pas possible (pas de systemd pour votre utilisateur), la ligne l’indique.

Pendant que l’app se charge, dans un navigateur ou au démarrage d’une app de bureau, son logo s’affiche avec un flot d’eau lumineuse qui parcourt le Ω. Dès que l’app est prête, elle se trouve sous le logo, qui disparaît en fondu tandis que le Ω s’illumine en entier et que l’écran autour s’éclaircit. Vous pouvez cliquer et saisir du texte tout de suite. Si votre appareil demande de réduire les animations, le logo disparaît simplement.

## Garder l’ordinateur éveillé

Dans les apps de bureau (Mac, Windows et Linux), [**Garder l’ordinateur éveillé**](/settings?s=general&find=Keep%20the%20computer%20awake), sous **Démarrer au démarrage de cet ordinateur**, empêche l’ordinateur de se mettre en veille tout seul tant qu’il y a du travail à faire : une longue exécution n’est pas interrompue en route, et une tâche prévue à 7 h 00 s’exécute à 7 h 00 plutôt qu’à la prochaine ouverture du capot. Trois choix sont proposés :

- **Pendant que les agents travaillent et avant les tâches planifiées** (par défaut) : tant qu’un agent travaille sur cet ordinateur (les exécutions planifiées, les exécutions d’apps, les sous-agents et les expériences en cours comptent aussi), et à partir de quelques minutes avant l’échéance d’une tâche planifiée, d’un planning de vos agents ou d’un planning d’app, jusqu’au début de son exécution.
- **Pendant que les agents travaillent** : uniquement tant que les agents travaillent. Une tâche planifiée s’exécute quand l’ordinateur est éveillé.
- **Jamais** : l’ordinateur se met en veille selon ses propres réglages.

Une session qui attend votre réponse ne compte pas comme du travail. Les veilleurs qui vérifient toutes les quelques minutes (voir [Surveiller un changement](/guide/tasks#watch-for-a-change)) ne gardent pas l’ordinateur éveillé à eux seuls : seule l’exécution qu’un changement déclenche le fait, pendant qu’elle travaille. Seul compte ce qui s’exécute sur cet ordinateur, pas ce qui s’exécute sur vos autres machines. La ligne sous l’option indique quand l’ordinateur est maintenu éveillé et pourquoi (« Éveillé maintenant : les agents travaillent ») ; quelques secondes après la fin du travail, il peut se remettre en veille.

Seul l’ordinateur reste en marche : l’écran peut toujours s’éteindre comme d’habitude. Fermer le capot d’un portable le met toujours en veille, tout comme choisir vous-même la mise en veille : c’est le système d’exploitation qui décide, pas l’app. Un ordinateur déjà en veille ne se réveille pas pour une tâche ; l’exécution démarre dès qu’il est de nouveau éveillé. Pour un travail qui doit s’exécuter à toute heure, utilisez un ordinateur qui reste allumé, comme un ordinateur de bureau ou un serveur, et accédez-y depuis votre portable ou votre téléphone (voir [Utiliser d’autres machines depuis une seule app](/guide/devices#use-other-machines-from-one-app) et [Accéder à l’app depuis un autre appareil](/guide/devices#reach-the-app-from-another-device)).

L’option n’apparaît que dans les apps de bureau. L’app installée comme service (ou dans Docker) ne touche pas à la mise en veille de l’ordinateur.

## Demander depuis n’importe quelle app avec la demande rapide

Dans les apps de bureau (Mac, Windows et Linux), un raccourci qui fonctionne dans toutes les apps ouvre une petite fenêtre par-dessus ce qui est au premier plan, pour que vous puissiez interroger un agent sans ouvrir Hydor. Cela marche avec la fenêtre principale fermée, tant que l’app reste active dans la barre des menus (sous Windows, la zone de notification de la barre des tâches ; sous Linux, la zone de notification du système). Le raccourci est **⇧⌘Espace** sur un Mac et **Ctrl+Maj+Espace** ailleurs ; [Paramètres → App → Général → Demande rapide](/settings?s=general&find=Quick%20ask%20shortcut) le modifie. Le menu de l’icône Hydor propose aussi **Quick Ask**.

La fenêtre contient une zone de message, l’agent et le projet à utiliser (les derniers utilisés ; modifiez-les dans la fenêtre) et des pastilles pour ce qui peut accompagner la demande. Rien n’est joint tant que vous n’activez pas sa pastille :

- **Presse-papiers** : le texte ou l’image que vous avez copiés, visible seulement quand le presse-papiers contient quelque chose. Un long texte est joint sous forme de fichier.
- **Capture d’écran** : une liste de petites images de vos écrans et de vos fenêtres à choisir. La fenêtre d’Hydor s’écarte pour la capture. Sur un Mac, macOS demande une fois si Hydor peut enregistrer l’écran.
- **Fichier sélectionné** : les fichiers sélectionnés dans le Finder ou dans l’Explorateur de fichiers (sur un Mac, macOS demande une fois si Hydor peut piloter le Finder). Les gestionnaires de fichiers de Linux ne peuvent pas dire ce qui est sélectionné ; on y prend donc les fichiers que vous avez copiés avec Ctrl+C. Si rien n’est sélectionné, la pastille ouvre une boîte de dialogue pour choisir un fichier.

Ce que font les touches :

- **Entrée** démarre une session en arrière-plan, et la fenêtre se ferme. Une notification vous dit quand c’est terminé, même si l’exécution a été courte, et un clic dessus ouvre la session. Si la session ne peut pas démarrer (l’agent est déconnecté, par exemple), la fenêtre revient avec ce que vous avez écrit et en donne la raison.
- **Alt+Entrée** (⌥Entrée sur un Mac), ou **Demander**, donne une réponse rapide dans la fenêtre avec le [modèle d’appoint](/settings?s=models&find=Helper%20model) : un seul appel à un petit modèle, sans session, sans outils et sans fichiers à lui, donc il ne peut ni lire vos fichiers ni rien exécuter. Le texte du presse-papiers, les fichiers texte et les images peuvent être joints (une image seulement si le modèle d’appoint voit les images). **Ouvrir comme session** démarre alors une session avec votre question et la réponse jusque-là, et l’ouvre.
- **Maj+Entrée** fait un retour à la ligne. **Échap** ferme la fenêtre, tout comme un nouvel appui sur le raccourci ou un clic dans une autre app.

### Choisir le raccourci

Dans le groupe **Demande rapide** de [Paramètres → App → Général](/settings?s=general&find=Quick%20ask%20shortcut), **Modifier le raccourci** attend les touches que vous appuyez (Échap annule), **Désactiver** retire le raccourci, **Utiliser ⇧⌘Espace** (ou **Utiliser Ctrl+Maj+Espace**) revient au premier, et **Essayer maintenant** ouvre la fenêtre. Un raccourci exige une touche en plus de Maj, comme Ctrl ou Alt, afin de ne jamais prendre une touche seule à vos autres apps. Chaque ordinateur garde son propre raccourci.

Si une autre app utilise déjà le raccourci, la ligne indique qu’il est utilisé par une autre app et en propose un de libre (« Utiliser Ctrl+Alt+Espace »). Quand l’app ne peut pas avoir son raccourci au démarrage, une notification vous le dit une seule fois. Sous Linux avec X11, le raccourci fonctionne dans toutes les apps. Sous Wayland, le bureau peut refuser les raccourcis à l’échelle du système (ou ne les laisser fonctionner que lorsqu’une fenêtre d’Hydor a le clavier) : la ligne l’indique alors, et la demande rapide reste à un clic dans le menu de l’icône Hydor, dans la zone de notification du système.

## Garder l’app à jour

Une copie installée depuis git (celle de l’installateur ou de Docker) cherche une version plus récente quelques minutes après son démarrage, puis une fois par jour ; les apps de bureau cherchent une minute après leur ouverture, puis toutes les 4 heures. La ligne de version, dernière ligne de **Démarrage et mises à jour** dans [Paramètres → App → Général](/settings?s=general&find=Check%20now), porte le nom de la version que vous utilisez (**Hydor…**) et indique où en sont les choses :

- « À jour · vérifié il y a … », avec **Vérifier maintenant** pour revérifier aussitôt.
- Quand une version plus récente est disponible : « … mises à jour disponibles », le titre du dernier changement et **Mettre à jour maintenant**. Cela récupère la nouvelle version, la compile et redémarre l’app ; les agents en cours continuent pendant le redémarrage, et cet onglet se recharge de lui-même dans la nouvelle version. Si l’app ne peut pas redémarrer toute seule, elle récupère et compile la nouvelle version, et c’est à vous de redémarrer l’app pour l’utiliser.
- Pendant la mise à jour d’une copie installée depuis git : l’étape en cours (« Récupération de la nouvelle version », « Installation des paquets », « Compilation ») avec un pourcentage, une barre qui se remplit d’eau et une petite ligne dessous comme « Étape 2 sur 3 · environ 2 min restantes » (ou « moins d’une minute restante »). L’installation des paquets n’est une étape que si la nouvelle version les a changés. Puis « Redémarrage, cette page se reconnecte toute seule… », qui garde ses mots. Le pourcentage est l’avancement réel de chaque étape : le pourcentage de téléchargement de Git lui-même, les paquets déjà récupérés par rapport au nombre de la dernière installation, et les fichiers compilés par rapport au compte de la dernière compilation. Une étape qui n’affiche rien est mesurée à l’horloge, sur une courbe qui continue d’avancer et ne dit jamais « terminé » avant l’heure. Les étapes sont pondérées par le temps qu’elles ont pris la dernière fois sur cet ordinateur (la première fois, par des estimations raisonnables), et le pourcentage ne recule jamais. Quand une telle étape dure une fois et demie le temps prévu, la ligne indique « plus long que d’habitude » à la place du temps restant. Une mise à jour lancée avec **Mettre à jour maintenant** s’affiche aussi dans une note au coin de toutes les autres pages.
- Pendant une semaine ensuite, le déroulement de la dernière mise à jour : quand elle a eu lieu (et de quelle version à quelle version), ou pourquoi elle a échoué.

Quand une version plus récente est disponible, un point apparaît sur **Paramètres** dans la barre d’icônes. Une copie non installée depuis git ne peut pas vérifier : **Vérifier maintenant** l’indique. Le (i) de la ligne explique où s’exécutent les sessions et d’où vient leur historique.

[**Mettre à jour automatiquement**](/settings?s=general&find=Update%20automatically) (activé au départ, la ligne au-dessus de la version) installe tout seul une version plus récente : pour une copie installée depuis git, après 5 heures sans message de votre part, au plus une fois par jour ; pour les apps de bureau, dès qu’une version est disponible, avec une minute de préavis (le .deb Linux demande d’abord votre mot de passe). Les agents en cours continuent. Il faut une app capable de redémarrer toute seule (le service de l’installateur, Docker, ou une app de bureau capable de se remplacer, comme l’app Mac placée dans le dossier Applications) ; sinon, l’interrupteur est désactivé et en donne la raison.

Les autres pages ouvertes sur vos appareils remarquent quand l’app a une version plus récente que la leur, et proposent **Recharger** (« Hydor a été mis à jour »). Une page qui n’arrive pas à s’afficher montre « Cette page a cessé de fonctionner », ce qui s’est passé et **Recharger**, au lieu d’une fenêtre vide ; la barre latérale reste, et passer à une autre page refait un essai.

### Mettre à jour une ancienne copie à la main

L’historique de Hydor sur GitHub a été réécrit dans la version 0.78.0, et une copie installée depuis git ou Docker avant cette version ne peut pas se mettre à jour toute seule au-delà : **Mettre à jour maintenant** s’arrête avec « Not possible to fast-forward, aborting. », et il en va de même pour la mise à jour de cette machine depuis l’app d’une autre machine (voir [Utiliser d’autres machines depuis une seule app](/guide/devices#use-other-machines-from-one-app)), dont la page indique alors quoi faire. Mettez-la à jour une fois sur cette machine même, de la façon dont elle a été installée ; ensuite, elle se met de nouveau à jour toute seule.

- **Avec l’installateur** : relancez-le sur place. Il déplace la copie vers le nouvel historique (les fichiers que vous avez modifiés sont conservés), la compile et redémarre le service, et les agents en cours continuent : `curl -fsSL https://raw.githubusercontent.com/algoprog/hydor/main/install.sh | bash`. Si vous l’avez installée dans un dossier de votre choix, indiquez ce dossier : `curl -fsSL https://raw.githubusercontent.com/algoprog/hydor/main/install.sh | HYDOR_DIR=/that/folder bash`.
- **Dans Docker** : récupérez la nouvelle image et relancez le conteneur à partir d’elle, dans le dossier qui contient votre `compose.yaml` : `docker compose pull && docker compose up -d` (ou `docker pull algoprog/hydor` puis lancez-la comme avant). Ce que l’app conserve se trouve dans son volume, donc rien n’est perdu. Si vous compilez l’image vous-même, mettez d’abord à jour votre clone comme au point suivant, puis `docker compose up -d --build`.
- **Depuis votre propre clone git** : dans son dossier, `git fetch && git reset --keep @{u} && npm ci && npm run build`, puis relancez l’app. `git reset --keep` conserve les fichiers que vous avez modifiés et s’arrête avant d’en écraser un. Si vous avez fait vos propres commits, déplacez-les plutôt sur le nouvel historique avec `git rebase --onto`.

Les copies récentes gèrent seules un historique réécrit : quand la copie n’a pas de commits à elle, **Mettre à jour maintenant** la déplace vers le nouvel historique en conservant les fichiers que vous avez modifiés ; quand elle en a, elle le signale et les laisse tels quels.

### Mises à jour dans les apps de bureau

Les apps de bureau (Mac, Windows et Linux) fonctionnent plutôt par versions publiées. Avec [**Mettre à jour automatiquement**](/settings?s=general&find=Update%20automatically) activé, l’app télécharge une nouvelle version dès sa sortie et vérifie qu’il s’agit bien du build indiqué par la publication, sans attendre que vous soyez absent. Puis elle vous prévient à deux endroits :

- Une notification : « Hydor… est prêt », avec un redémarrage dans une minute pour l’installer. Cliquer dessus ouvre l’app ; son bouton **Redémarrer maintenant** installe aussitôt la nouvelle version.
- Une note dans le coin de chaque page ouverte de l’app, qui décompte les secondes (« Redémarrage dans 42 s pour l’installer »), avec **Redémarrer maintenant** et **Plus tard**.

Quand la minute est écoulée, l’app redémarre dans la nouvelle version : les agents en cours continuent, et sa fenêtre revient toute seule. Pendant l’installation, la fenêtre n’affiche que le logo de Hydor, un flot d’eau qui parcourt son Ω, et « Mise à jour vers Hydor … », jusqu’à ce qu’elle se ferme et se rouvre dans la nouvelle version, sur le même logo (le .deb Linux demande votre mot de passe entre-temps). Si la nouvelle version ne peut pas être mise en place, le logo laisse place à l’app telle qu’elle était, avec une note qui dit pourquoi. **Plus tard** repousse de 4 heures, après quoi la notification et la note reviennent. D’ici là, **Redémarrer pour mettre à jour vers …** dans le menu de l’icône de l’app (dans la barre de menus, la zone de notification ou la barre d’état système, et dans le menu propre à l’app) l’installe quand vous voulez, tout comme **Redémarrer maintenant** dans la ligne de version, qui indique « La version … est prête à être installée » et quand elle redemandera.

Avec **Mettre à jour automatiquement** désactivé, rien ne se télécharge tout seul : la ligne de version indique « La version … est disponible », et **Mettre à jour maintenant** la télécharge, la vérifie et l’ouvre à la place de celle que vous utilisez. Pendant le téléchargement, la ligne de version montre où il en est (« Téléchargement de Hydor … 40 % », une barre qui se remplit d’eau et « 38 sur 94 Mo »), puis « Vérification de la nouvelle version… » ; sur les autres pages, une note dans le coin montre la même chose, puisque l’app redémarre dans la nouvelle version dès qu’elle est en place. Un téléchargement que l’app a lancé toute seule n’affiche sa progression que dans la ligne de version.

Un téléchargement interrompu reprend là où il s’était arrêté : quand l’ordinateur se met en veille, ou que la connexion tombe ou reste muette pendant une minute, il reprend dès que possible. S’il n’avance toujours pas au bout de quelques minutes, il garde ce qu’il a déjà, la ligne sous la ligne de version indique jusqu’où il est allé, et il réessaie une heure plus tard en reprenant à ce point ; **Mettre à jour maintenant** fait de même.

Sous Windows, l’installateur de la nouvelle version s’exécute sans fenêtre, s’installe par-dessus l’app et la rouvre. Le .deb Linux demande votre mot de passe pour s’installer : une version téléchargée automatiquement attend, et **Redémarrer pour mettre à jour** (ou **Redémarrer maintenant**) demande le mot de passe et ouvre la nouvelle version.

Une app de bureau n’a jamais besoin d’être connectée pour se mettre à jour : même une app restée sur la page de connexion se met à jour toute seule (le serveur télécharge et installe selon son propre minuteur, ou **Redémarrer pour mettre à jour** dans le menu de l’icône de l’app), et après la mise à jour elle s’ouvre connectée, avec toutes ses données.

Si la nouvelle version de l’app Mac ou d’un AppImage ne démarre pas, la version précédente revient toute seule et la ligne sous la ligne de version en donne la raison ; cette version ne s’installe alors que si vous appuyez sur **Mettre à jour maintenant**. L’app Mac ne peut se mettre à jour que depuis le dossier Applications (ou un autre dossier où vous pouvez écrire) : ouverte depuis l’image disque, elle vous demande de la déplacer. De même, un AppImage a besoin d’un dossier où vous pouvez écrire, comme votre dossier personnel.

## Lire les notes de version

Chaque version a ses notes de version : ce qui a changé pour les personnes qui l’utilisent.

- Dans la ligne de version, en bas de **Démarrage et mises à jour** dans [Paramètres → App → Général](/settings?s=general), cliquez sur **Notes de version**.
- Ou tapez « notes de version » ou « nouveautés » dans la zone de recherche.

Les notes listent toutes les versions, de la plus récente à la plus ancienne, chacune avec sa date ; celle que vous utilisez est marquée « Cette version », et les Paramètres ouvrent les notes à cet endroit.

Une fois après la mise à jour de l’app, une note dans le coin indique « Mis à jour vers Hydor… » avec **Nouveautés**, qui ouvre les notes à cette version. Chaque navigateur ne la voit qu’une fois, et la première visite d’un navigateur ne la déclenche pas.

## Faire la visite

Le parcours de bienvenue s’adresse aux personnes qui découvrent l’IA. Il s’ouvre sur un court film qui montre une demande en train d’être réalisée (vous demandez avec vos propres mots, l’agent travaille étape par étape, le résultat est prêt), puis il demande qui doit faire le travail : **Claude**, **ChatGPT**, **Grok** ou **Google AI (Gemini)** (avec l’abonnement que vous payez déjà), **Paiement à l’usage** (les modèles de toutes les entreprises via OpenRouter), **Gratuit, sur cet ordinateur** (des modèles qui tournent ici) ou **Autres agents**. Chaque choix est configuré sur des pages qui occupent tout l’écran, avec chacune son image et ses textes toujours au même endroit : se connecter, ajouter votre clé OpenRouter et choisir les modèles de votre agent, puis les modèles qui créent des images, de la musique, des voix et des vidéos, ou encore installer en un clic l’un des modèles suggérés pour cet ordinateur. L’image à côté de chaque page montre ce que vous avez choisi sous la forme de courants qui se jettent dans un bassin autour du Ω, lequel se remplit à mesure que vous choisissez d’autres options ; de petits points en bas indiquent où vous en êtes, au-dessus d’une mer dont les vagues ondulent doucement. Une page de plus s’adresse à tout le monde : **Vous venez de ChatGPT ou de Claude ?** explique que vous pouvez récupérer ce que ces assistants savent de vous, à partir de l’export qu’ils vous envoient par e-mail (un .zip : dans ChatGPT, Paramètres → Contrôle des données → Exporter les données ; dans Claude, Paramètres → Confidentialité → Exporter les données), et ouvre [Importer](/guide/memory#bring-in-from-other-assistants) par-dessus le parcours pour le lire et en faire des notes que vous choisissez. Lorsque le dossier d’un autre agent se trouve sur cet ordinateur (Claude Code, Codex ou un autre), la page devient **Vous venez d’un autre agent ?** : elle indique ce qu’elle a trouvé, mentionne aussi l’export, et le même bouton importe ce que cet agent sait et les compétences que vous avez créées. **Suivant** permet de continuer sans importer. Dans l’app de bureau, lorsque Hydor trouve d’autres navigateurs sur cet ordinateur, la page suivante, **Importer vos favoris et votre historique ?**, dit : « Hydor a son propre navigateur. Importez ce que savent les navigateurs de cet ordinateur : vos sites sont ainsi à portée de clic et la barre d’adresse vous les suggère. Tout reste sur cet ordinateur. » Elle propose deux interrupteurs, **Favoris** et **Historique** (tous deux activés), puis chaque navigateur (et chacun de ses profils) avec son nombre de favoris et de pages d’historique, et **Importer** à côté, qui importe ce qui est activé : les favoris dans un nouveau dossier à la fin de la barre de favoris, « Importé depuis Chrome », comme dans [Importer des favoris](/guide/web#bring-in-bookmarks), et l’historique comme dans [Historique](/guide/web#history). **Importé** s’affiche une fois l’opération terminée ; un problème (l’autorisation de Safari, un fichier verrouillé) apparaît sur la ligne de ce navigateur, avec **Importer** pour réessayer. Sur Mac, tant que macOS empêche Hydor de lire Safari, la ligne de Safari propose **Ouvrir les Réglages Système** à la place d’**Importer** : cela ouvre Réglages Système → Confidentialité et sécurité → Accès complet au disque, où vous activez Hydor, et à votre retour la ligne se vérifie de nouveau. Si Hydor doit d’abord se rouvrir, le parcours revient à cette page. **Suivant** permet de continuer sans importer. Si aucun autre navigateur n’est trouvé, ou en dehors de l’app de bureau, cette page n’apparaît pas. Tant qu’un autre navigateur est celui par défaut de votre ordinateur, la page suivante demande **Faire de Hydor votre navigateur par défaut ?**, avec **Définir par défaut** (votre Mac vous le demande dans sa propre boîte de dialogue ; Windows ouvre sa page Applications par défaut, où vous choisissez Hydor ; Linux le définit aussitôt) et **Passer**, qui ne vous le redemandera plus jamais (voir [Faire de Hydor votre navigateur par défaut](/guide/web#make-hydor-your-default-browser)). Ensuite, le parcours vous fait faire le tour de l’app, partie par partie, avec quelque chose à essayer en chemin : une première tâche que vous pouvez placer en un clic dans la zone de message. Son étape sur la zone de message explique aussi que les mots grisés qui s’affichent pendant que vous écrivez sont une supposition de la suite, et que Tab les accepte ; l’étape sur les outils explique à quoi sert chacun, dont **Fichiers**, **Git** et **Expériences** ; et l’étape suivante met en évidence **Apps** dans la barre latérale, explique ce qu’est une app (un travail que vous refaites sans cesse, qui pose quelques questions et répond dans sa propre vue, que les agents exécutent pour vous dans n’importe quelle conversation et que vous pouvez créer en la décrivant) et propose trois demandes à essayer, comme « Planifie 4 jours à Lisbonne en mai ». Son étape **Être prévenu à la fin** active les notifications pour cet appareil ; dans une app de bureau, **Activer les notifications** affiche une notification de test ou, lorsque votre système n’affiche pas encore les notifications de Hydor, ouvre ses réglages où vous les autorisez (sur Mac, Réglages Système, dans les notifications de Hydor) et vérifie de nouveau à votre retour. Dans une app de bureau, l’étape suivante demande **L’utiliser aussi sur votre téléphone ?** : **La configurer** termine le parcours sur [Paramètres → App → Utiliser sur votre téléphone](/settings?s=phone), pour accéder à l’app depuis votre téléphone en toute confidentialité avec Tailscale, et **Pas maintenant** passe à la suite. La dernière page, **Tout est prêt**, propose les mêmes premières tâches pour commencer et **Voir ce que Hydor sait faire**, qui termine le parcours et ouvre [Aide → Ce que Hydor sait faire](/guide#what-hydor-can-do). Le parcours s’ouvre tout seul la première fois que vous utilisez l’app.

Pour la refaire : [Paramètres → App → Général → **Aide** → Visite de bienvenue → **Faire la visite**](/settings?s=general&find=Take%20the%20tour), **Faire la visite** dans la zone de recherche, ou **Faire la visite** en haut de **Aide** dans la barre d’icônes. Plus de détails dans [Premiers pas](/guide/start).

Après la visite, des astuces vous présentent le reste de l’app au fur et à mesure. La première fois qu’une partie de l’app s’affiche à l’écran (la boîte de réception, le menu d’une session, **Paramètres → Mémoire**…), une petite carte à côté explique à quoi elle sert, et **En savoir plus** ouvre ce guide à l’endroit qui en dit davantage. Les astuces arrivent une à une et à intervalles espacés, jamais pendant que vous écrivez ou qu’un menu est ouvert. Elles signalent aussi des fonctions qui n’apparaissent qu’à l’usage : les **suggestions de mots** grises la première fois que l’une s’affiche dans une zone de message (une supposition faite sur cet ordinateur ; Tab accepte le mot, → accepte les deux, continuer à taper l’ignore), une **carte de réponse** dans une réponse (elles s’ouvrent en plein écran, s’enregistrent comme image et s’épinglent à un tableau de bord), la **carte d’une app** dans une conversation (demandez une modification sur place, ou ouvrez l’app), **Créer une app** sur la page Apps, et le panneau **à côté de la conversation** où les pages et les documents s’ouvrent pendant qu’un agent les écrit. Les pages Git et Expériences affichent plutôt une courte visite la première fois, que **Faire la visite**, en haut à droite de la page, relance (voir [Voir vos dépôts dans la page Git](/guide/files-git#see-your-repositories-on-the-git-page) et [Ouvrir Expériences](/guide/experiments#open-experiments)).

- **Compris**, ou l’utilisation de la partie qu’elle désigne, écarte définitivement une astuce, sur tous les appareils.
- **Ignorer les conseils** les arrête toutes, sur tous les appareils. **Passer la visite** sur la première page de la visite fait de même ; fermer la visite avec ✕ les laisse activées.
- Par ailleurs, la première fois que vous choisissez un mode qui coûte plusieurs fois ce que coûte un seul agent (**Essaim**, **Campagne**, **Recherche approfondie** ou **Arène**), une boîte de dialogue explique à quoi il sert et ce qu’il coûte avant son activation. Elle ne s’affiche qu’une fois pour chaque mode, sur tous les appareils, que les astuces soient activées ou non ; demandez à un agent d’afficher de nouveau les astuces et elle revient aussi.
- Pour les activer ou les désactiver de nouveau : [Paramètres → App → Général → Aide → **Astuces**](/settings?s=general&find=Tips).

## Changer votre mot de passe

Le mot de passe sert uniquement à ouvrir Hydor depuis une adresse web : un navigateur sur cet ordinateur ou un autre, ou votre téléphone (voir [Utiliser l’app sur votre téléphone avec Tailscale](/guide/devices#use-it-on-your-phone-with-tailscale)). **Les apps de bureau (Mac, Windows et Linux) ne le demandent jamais.** L’app connecte elle-même sa propre fenêtre, par un canal privé entre l’app et son serveur : une nouvelle installation de bureau n’a donc aucune étape de mot de passe, sa fenêtre s’ouvre directement sur le parcours de bienvenue, et les mots de passe erronés ne la bloquent jamais. Dans l’app de bureau, il n’y a pas de mot de passe tant que vous n’en choisissez pas un. Les copies installées depuis git, avec le service de l’installateur ou avec Docker sont différentes : leur première page est celle où vous choisissez le mot de passe, avec le lien de configuration que l’installateur affiche.

### Dans l’app de bureau

Ouvrez [Paramètres → App → Mot de passe](/settings?s=security&find=Choose%20a%20password). Le groupe indique : « Uniquement pour ouvrir Hydor dans un navigateur ou sur un autre appareil, comme votre téléphone. Cette app ne le demande jamais. »

- Tant qu’il n’y a pas de mot de passe, la ligne s’appelle **Choisissez un mot de passe**. Cliquez sur **Choisir…** : une boîte de dialogue demande le **Nouveau mot de passe** (au moins 10 caractères) et **Répéter le nouveau mot de passe**, et **Enregistrer le mot de passe** l’enregistre. Faites-le avant d’ouvrir Hydor sur votre téléphone : la page du téléphone le dit quand il n’y en a pas encore.
- Dès qu’il y en a un, la ligne devient [**Changer le mot de passe**](/settings?s=security&find=Change%20password) avec **Changer…**. La boîte de dialogue ne demande pas le mot de passe actuel, seulement le nouveau, deux fois, et son bouton s’appelle **Changer le mot de passe**.

L’enregistrer ou le changer déconnecte tous les navigateurs et lève la pause après des mots de passe erronés ; l’app de bureau, elle, reste connectée. Ce mot de passe est celui du propriétaire. Les comptes des autres personnes ont le leur, défini dans [Paramètres → App → Utilisateurs](#give-other-people-accounts-of-their-own). Si vous avez oublié le mot de passe, c’est la solution : définissez-en un nouveau ici. Rien d’autre n’est perdu : vos sessions, vos paramètres et vos données restent tels quels. L’app de bureau n’a pas de ligne **Se déconnecter de ce navigateur**, puisqu’elle ne se déconnecte jamais.

Un navigateur qui atteint le serveur d’une app de bureau avant qu’un mot de passe ait été choisi voit « Pas encore de mot de passe. » et « Choisissez d’abord un mot de passe dans l’app … Paramètres → Mot de passe … Connectez-vous ensuite ici. » Faites-le dans l’app, puis appuyez sur **Vérifier à nouveau**.

### Dans un navigateur

Ouvrez [Paramètres → App → Mot de passe](/settings?s=security&find=Change%20password) et cliquez sur **Changer…** dans la ligne **Changer le mot de passe**. Une boîte de dialogue s’ouvre :

1. Saisissez votre **Mot de passe actuel**.
2. Saisissez le **Nouveau mot de passe** (au moins 10 caractères) et **Répéter le nouveau mot de passe**.
3. Cliquez sur **Changer le mot de passe** (le bouton reste grisé tant que le mot de passe actuel n’est pas saisi et que le nouveau n’a pas 10 caractères).

Cette opération déconnecte tous les autres navigateurs : téléphones, autres ordinateurs, partout sauf sur celui-ci (l’app de bureau reste connectée). Si le mot de passe actuel est incorrect, ou si les deux nouveaux mots de passe diffèrent, rien ne change et l’app en explique la raison.

Si vous l’avez oublié, ouvrez l’app de bureau sur cet ordinateur et choisissez-en un nouveau comme ci-dessus. Une copie sans app de bureau (un serveur, Docker) se réinitialise depuis un terminal, sur l’ordinateur où elle tourne, dans le dossier de l’app : `node dist/server/cli.js set-password` (`hydor set-password` ; avec Docker : `docker compose exec -it hydor node dist/server/cli.js set-password`). Tous les navigateurs sont déconnectés, et les adresses mises en pause après des mots de passe erronés peuvent se reconnecter.

## Se déconnecter de ce navigateur

Dans un navigateur, [Paramètres → App → Mot de passe → Ce navigateur → Se déconnecter de ce navigateur](/settings?s=security&find=Sign%20out%20of%20this%20browser) → **Se déconnecter** déconnecte ce navigateur, et uniquement celui-ci. Vous aurez besoin du mot de passe pour revenir. L’app de bureau n’a pas de telle ligne : elle ne demande jamais le mot de passe, il n’y a donc rien dont se déconnecter.

## Donner un compte à d’autres personnes

Le mot de passe ci-dessus est le vôtre, celui du propriétaire. Si vous voulez que d’autres personnes utilisent aussi votre Hydor (un directeur de thèse, des étudiants, un collègue, la famille), créez à chacune un compte à part dans [Paramètres → App → Utilisateurs](/settings?s=users) : un nom d’utilisateur et un mot de passe, un rôle, et ce qu’elle peut faire. Ces personnes se connectent avec ces identifiants, ne voient que ce que vous leur donnez, et vos paramètres, la mémoire de vos agents, vos clés et les affaires de tous les autres restent hors de leur portée. Pour les personnes qui n’ont pas besoin d’un compte, un [lien de partage](/guide/projects#share-a-project-with-people) suffit. Seuls vous et les comptes administrateurs pouvez créer des liens de partage.

### Ajouter quelqu’un

1. Ouvrez [Paramètres → App → Utilisateurs](/settings?s=users) et cliquez sur **Ajouter un utilisateur**.
2. Saisissez son **Nom d’utilisateur** (2 à 32 caractères : a–z, 0–9, `.`, `_`, `-` ; il ne pourra plus être changé), son **Nom affiché** (ce que les autres voient sur ses commentaires et ses messages) et un **Mot de passe** (au moins 10 caractères). Communiquez-lui vous-même le mot de passe.
3. Choisissez son **Rôle** :
   - **Admin** : tout ce que vous pouvez faire, y compris cette page. Ne l’accordez qu’à une personne à qui vous confiez toute l’app.
   - **Membre** : seulement ce que vous lui donnez, et un espace de travail à lui.
   - **Lecteur** : accès en lecture seule à ce que vous lui donnez ; ni projets ni agents.
4. Sous **Capacités**, cochez ce qu’elle peut faire. Un rôle remplit ses choix habituels, que vous pouvez modifier :
   - **Créer des projets** : créer de nouveaux projets dans son espace de travail.
   - **Utiliser des agents en bac à sable** : démarrer des sessions avec l’agent propre à l’app (voir [Ce que peuvent faire leurs agents](#what-their-agents-can-do)).
   - **Exécuter des commandes en bac à sable** : laisser cet agent exécuter des commandes shell, en vase clos.
5. Définissez le **Budget IA mensuel (USD)** : le maximum que ses agents peuvent dépenser en un mois ; laissez le champ vide pour ne fixer aucune limite. Un membre commence avec 10 dollars, un lecteur sans rien.
6. Cliquez sur **Créer l’utilisateur**.

La ligne de chaque compte indique son rôle, ce qu’il a dépensé ce mois-ci par rapport à son budget, sa dernière connexion et le nombre d’éléments qui lui ont été donnés. Son menu **Plus** (⋯) propose **Modifier le rôle et les capacités**, **Gérer les droits d’accès**, **Réinitialiser le mot de passe** (un nouveau mot de passe pour la personne ; elle est déconnectée partout), **Désactiver le compte** (ou **Activer le compte** ; la personne ne peut pas se connecter tant qu’il est désactivé) et **Supprimer l’utilisateur** (le compte, ses connexions et ses droits disparaissent ; les projets et les fichiers restent).

### Leur donner quelque chose à ouvrir

Un nouveau compte ne voit encore rien. Donnez-lui des éléments, chacun avec un niveau : **Affichage** (le lire), **Commenter**, **Modifier** ou **Gérer** (changer aussi les personnes avec qui il est partagé).

- **Un projet, une page, un fichier ou un dossier** : dans sa boîte de dialogue **Part**, **Comptes Hydor** (voir [Donner l’accès à un compte Hydor](/guide/projects#give-a-hydor-account-access) et, pour un fichier ou un dossier, [Partager un fichier ou un dossier](/guide/files-git#share-a-file-or-a-folder)). Avec **Modifier**, un document, une feuille de calcul, des diapositives ou un diagramme sont modifiés en direct avec toutes les autres personnes qui l’ont ouvert (voir [Modifier ensemble, en direct](/guide/library#edit-together-live)) ; avec **Consulter**, il suit leurs modifications en direct mais ne peut rien changer.
- **Une session à vous (ou à un administrateur)** : dans la boîte de dialogue de partage de la session, **Partager avec des utilisateurs Hydor** permet à un compte de suivre la conversation pendant qu’elle se déroule (**Voir en direct**). Cette personne peut seulement regarder : personne d’autre que vous n’écrit dans vos sessions. Elle ne peut discuter dans une session que s’il s’agit de la session Custom propre à un compte, ou d’une session que ce compte a partagée avec elle (**Collaborer / discuter**) ; ses messages portent son nom.
- **Tout ce que possède un compte** : **Gérer les droits d’accès** dans le menu du compte les liste, et en ajoute un via le **Type de ressource** (**Projet**, **Page**, **Fichier**, **Dossier** ou **Session**), l’identifiant ou le chemin, et le **Niveau d’autorisation**. Les Apps sont réservées aux administrateurs : un compte ne peut jamais en ouvrir ni en exécuter une.

Un admin voit tout et n’a besoin d’aucun droit.

### Comment ils se connectent

Dès qu’un compte existe, la page de connexion comporte un champ **Nom d’utilisateur**. La personne saisit son nom d’utilisateur et son mot de passe. Vous pouvez toujours vous connecter avec votre seul mot de passe, en laissant ce champ vide (il indique « leave blank for owner ») ; tant qu’aucun compte n’existe, un lien **Se connecter avec un nom d’utilisateur** sous le mot de passe affiche le champ. Après dix mots de passe erronés, une adresse est mise en pause, comme pour le vôtre (voir [Accéder à l’app depuis un autre appareil](/guide/devices#reach-the-app-from-another-device)).

### Ce qu’ils voient

Une personne qui n’est pas admin trouve une app plus restreinte : les projets, pages, fichiers, dossiers et sessions qu’on lui a donnés, et son propre espace de travail. Elle n’a ni paramètres de l’hôte, ni terminal, ni mémoire, ni clés, ni machines, ni apps à vous ou aux autres, ni affaires d’autrui. [Paramètres](/settings) est sa page **Mon compte** : son nom, son nom d’utilisateur et son rôle, ce qu’elle peut faire (**Ce que vous pouvez faire**), ce qu’elle a dépensé ce mois-ci sur son budget, **Changer le mot de passe** (le sien, avec l’actuel), **Se déconnecter**, et **Apparence** (thème et langue pour son navigateur). Un compte admin voit tout ce que vous voyez.

### Ce que peuvent faire leurs agents

Un compte non admin disposant de **Utiliser des agents en bac à sable** peut démarrer uniquement l’agent propre à Hydor, Custom, enfermé de manière stricte : pas le vôtre, et aucun autre programme.

- Il n’utilise que des modèles qui fonctionnent avec une clé d’API (OpenRouter et similaires), que vous ajoutez dans Paramètres → Modèles, facturés sur le budget mensuel du compte. Vos forfaits Claude, ChatGPT et Grok et les modèles présents sur cet ordinateur sont à vous seul ; sans modèle à clé d’API configuré, son agent ne peut pas démarrer.
- Il travaille dans le dossier de l’espace de travail de la personne, ou dans un dossier de projet qu’elle peut modifier, et nulle part ailleurs.
- Il n’a accès à rien de votre mémoire, de vos consignes, de vos outils, de vos apps connectées ou de vos clés.
- Il n’exécute de commandes que si le compte dispose de **Exécuter des commandes en bac à sable**, et alors sans accès au réseau et sans voir vos fichiers.
- Ses dépenses sont décomptées du **Budget IA mensuel (USD)** du compte ; quand il est épuisé, son agent s’arrête avec « Monthly AI budget limit reached » jusqu’au mois suivant, ou jusqu’à ce que vous l’augmentiez.

Quand plusieurs personnes utilisent la même session, chaque message indique qui l’a écrit, sous la forme « [Nom] : … », afin que l’agent sache qui le sollicite.

## Où l’app conserve ses données

L’app conserve ses propres données dans un seul dossier, son dossier de données : `~/.hydor` dans votre dossier personnel (`~/.web-agent` pour les installations antérieures à la version 0.5, ou l’emplacement indiqué par le paramètre `DATA_DIR`). Les fichiers que vous supprimez dans la page Fichiers vont dans la corbeille de ce dossier ; **Corbeille**, parmi les emplacements de la page Fichiers, indique où elle se trouve. Il contient :

- le mot de passe pour les navigateurs, sous forme de hash (le mot de passe lui-même n’est jamais stocké), si vous en avez choisi un ;
- la base de données avec la liste des sessions, la recherche, les paramètres et les autres enregistrements de l’app ;
- les journaux des agents en cours d’exécution ;
- les pièces jointes en attente d’envoi (les copies de l’app sont supprimées après 14 jours et limitées à 2 Go au total) ;
- la corbeille de la page Fichiers ;
- les noyaux des notebooks et le serveur privé dans lequel s’exécutent les terminaux ;
- une fois la Recherche par le sens activée, son environnement Python privé ;
- une fois les [suggestions de mots](/guide/documents-voice#word-suggestions-as-you-type) activées, leur environnement Python privé, llama.cpp et le modèle qui a appris de ce que vous écrivez.

Les conversations elles-mêmes restent là où les agents les écrivent, `~/.claude/projects` pour Claude Code et `~/.codex/sessions` pour Codex : l’app les lit à cet endroit (le (i) à côté de la version dans Paramètres → Général l’indique). Avec Docker, tout cela se trouve dans le dossier `/home/node` du conteneur, conservé dans son volume de données.

### Ce que conserve chaque navigateur

Certains choix appartiennent au navigateur dans lequel vous les faites, si bien que chaque appareil peut avoir les siens :

- le mode (sombre, clair ou système) et le thème sombre et le thème clair affichés ;
- la langue ;
- l’importance des mouvements (**Animations**) ;
- la taille du texte (**Taille du texte**) ;
- l’action de la touche Entrée pendant qu’un agent travaille ;
- le raccourci de la demande rapide de l’app de bureau ;
- les suggestions du terminal, les [suggestions de mots](/guide/documents-voice#word-suggestions-as-you-type), le son des notifications, et si cet appareil reçoit des notifications ;
- le dossier de la page Fichiers, les fichiers ouverts, les fichiers récents et l’affichage des dossiers (liste ou vignettes, et leur ordre) ; les dossiers épinglés sont conservés sur le serveur, les mêmes sur tous les appareils ;
- les fichiers marqués **Vu** lors de la relecture d’une branche ;
- l’affichage ou non de la note « Nouveautés ».

Le reste est conservé par l’app et est identique sur tous les appareils : les thèmes que vous avez créés, **Reprendre après les limites d’utilisation**, **Supprimer les sessions inactives**, **Démarrer au démarrage de cet ordinateur**, **Mettre à jour automatiquement**, si la visite guidée a été faite, et les astuces (activées ou non, et lesquelles ont été affichées).

## Demander à un agent

- « Crée-moi un thème sombre avec un fond vert foncé et une couleur d’accent orange. »
- « Supprime mon thème nommé Test. »
- « Existe-t-il une version plus récente de Hydor ? Qu’est-ce qui a changé ? »
- « Installe maintenant la nouvelle version de Hydor qui est en attente. »
- « Désactive les mises à jour automatiques. »
- « Assure-toi que l’app démarre au démarrage de cet ordinateur. »
- « Garde mon ordinateur éveillé uniquement pendant que les agents travaillent, pas avant les tâches planifiées. »
- « Change le raccourci de la demande rapide en Alt+Espace. » ou « Désactive le raccourci de la demande rapide. »
- « Pourquoi la demande rapide ne s’ouvre-t-elle pas quand j’appuie sur son raccourci ? »
- « Active la reprise des sessions après les limites d’utilisation. »
- « Commence toujours les titres de mes sessions par la date. » ou « Nomme en grec les sessions de mon projet Thèse. »
- « Réactive les astuces et affiche-les toutes à nouveau depuis le début. »
- « J’ai oublié le mot de passe que j’utilise sur mon téléphone. Comment en définir un nouveau ? »
- « Quels comptes y a-t-il sur ce Hydor, et combien chacun a-t-il dépensé ce mois-ci ? »
- « Passe le budget IA mensuel de Maria à 20 dollars, et autorise-la à exécuter des commandes. »
- « Donne au compte de Maria un accès en modification à mon projet Thèse, et un accès en affichage au dossier Notes. »
- « Désactive le compte d’Alex pour l’instant. »
- « Comment une personne qui a un compte se connecte-t-elle, et que peuvent faire ses agents ? »
- « Garde le déplacement des lignes quand je trie un tableau, mais ouvre les résultats des outils instantanément. » ou « Désactive les animations sur cet appareil. »
- « Agrandis le texte sur cet appareil. » ou « Mets la taille du texte sur Plus grand. »
