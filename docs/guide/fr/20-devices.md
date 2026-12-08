# Téléphones, autres machines et partage

Hydor fonctionne depuis n’importe quel navigateur : sur votre téléphone, sur un autre ordinateur, et sur plusieurs machines qui l’exécutent chacune. Ce sujet explique comment l’utiliser sur un téléphone (atteint en privé via Tailscale, configuré en quelques clics), y accéder en toute sécurité depuis l’extérieur, travailler avec d’autres machines depuis une seule app, exécuter une session sur une boîte à elle dans le cloud, partager une session avec un lien en lecture seule, laisser des agents situés ailleurs démarrer et piloter des sessions ici, et ajouter les comptes GitHub ou Gitea avec lesquels les pull requests sont ouvertes.

![L’app sur un téléphone : une session qui a besoin de vous](images/devices.webp)

## Utiliser l’app sur un téléphone

L’app sur un téléphone est la même que sur un ordinateur, mais organisée pour un petit écran (une fenêtre étroite sur un ordinateur adopte aussi cette disposition). Voici ce qui change :

- **La barre latérale devient un tiroir.** Touchez **Menu** (≡) en haut à gauche d’une page ou d’une session pour l’ouvrir. Elle occupe tout l’écran, avec vos sessions, la Boîte de réception et les outils ; touchez une session ou un outil pour y aller, ou **Fermer le menu** (✕) pour revenir.
- **Les sélecteurs s’ouvrent en feuilles.** Sur la page de démarrage, les menus du programme, du modèle, du dossier, de l’agent et des **Options** montent depuis le bas de l’écran, au-dessus du clavier, avec la page assombrie derrière ; un réglage sous **Options** s’ouvre par-dessus sa feuille. Dans une session, la pastille du modèle de la zone de message (avec son effort et ses autorisations) ouvre une feuille de la même façon. Les boîtes de dialogue montent aussi depuis le bas.
- **Une seule chose à la fois.** Les Paramètres forment une liste, chaque section sur sa propre page. Les Fichiers affichent un seul dossier, dont le nom figure en haut (touchez le nom pour voir les emplacements, **‹** pour le dossier parent), puis un fichier sur sa propre page avec **Retour**. La page Git liste vos dépôts, puis en ouvre un avec une flèche de retour.
- **Le toucher à la place de la souris.** Dans Fichiers, le ⋯ d’une ligne ouvre son menu, et un appui prolongé sur une ligne la sélectionne, pour agir sur plusieurs à la fois. L’éditeur renvoie les longues lignes à la ligne. La page Terminal ajoute une rangée de touches qui manquent aux téléphones (Ctrl, Alt, Échap, Tab, les flèches et d’autres).

Pour atteindre l’app sur votre téléphone, elle doit être accessible depuis l’extérieur de cet ordinateur. [Paramètres → App → Utiliser sur votre téléphone](/settings?s=phone) le fait en quelques clics, en privé, avec Tailscale : voir [Utiliser l’app sur votre téléphone avec Tailscale](/guide/devices#use-it-on-your-phone-with-tailscale).

### L’ajouter à votre écran d’accueil

Une fois installée sur votre écran d’accueil, l’app s’ouvre en plein écran avec sa propre icône, comme n’importe quelle autre app. Cela exige que l’app soit servie en HTTPS, comme le fait Utiliser sur votre téléphone. Ouvert sur le téléphone, [Utiliser sur votre téléphone](/settings?s=phone&find=Add%20to%20Home%20Screen) affiche les étapes pour le téléphone que vous tenez, sous **Sur ce téléphone → Ajouter à l’écran d’accueil**, avec un bouton **Installer** lorsque le navigateur en propose un.

- **iPhone ou iPad** : ouvrez l’app dans le navigateur, touchez **Part**, puis **Ajouter à l’écran d’accueil**. Ouvrez ensuite Hydor depuis sa nouvelle icône.
- **Android** : ouvrez l’app dans votre navigateur et utilisez l’option de son menu pour installer l’app ou l’ajouter à l’écran d’accueil.

### Partager vers Hydor depuis d’autres apps

Une fois installé, Hydor apparaît dans la feuille de partage de votre téléphone ou de votre ordinateur, comme une app de messagerie. Partagez une photo, un PDF, une page web ou quelques lignes de texte depuis n’importe quelle autre app, choisissez **Hydor**, et la page de démarrage s’ouvre avec ce que vous avez partagé déjà dans sa zone de message : les mots et le lien sous forme de texte, les fichiers en pièces jointes. Ajoutez un mot sur ce qu’il faut en faire, choisissez l’agent si vous le souhaitez, puis envoyez.

- **Android** : fonctionne dans Chrome, Edge et les autres navigateurs fondés sur Chromium, une fois l’app installée depuis le menu du navigateur (**Install app** ou **Add to Home screen**).
- **Un ordinateur** : fonctionne dans Chrome et Edge une fois l’app installée (le bouton d’installation dans la barre d’adresse, ou le menu du navigateur → **Install Hydor**), depuis les apps qui partagent via la feuille de partage du système.
- **iPhone et iPad** : Safari ne permet pas aux apps web de recevoir des partages. Envoyez plutôt une photo ou un fichier à vos agents depuis une app de discussion (voir [Ce que peut faire une discussion](/guide/devices#what-a-chat-can-do)). Pour le texte et les liens, un raccourci fait l’affaire : dans l’app Raccourcis, créez-en un qui apparaît dans la feuille de partage et accepte le texte et les URL, ajoutez **URL Encode** pour son entrée, puis **Open URLs** avec l’adresse de votre app suivie de `/?prompt=` et du texte encodé (comme `https://hydor.example.com/?prompt=` et le résultat). Il ouvre la page de démarrage dans Safari avec le texte dans la zone de message.

Un partage exige que vous soyez connecté sur cet appareil : un partage fait sans être connecté n’arrive pas jusqu’à Hydor, et la page de démarrage vous le dit. Jusqu’à 25 Mo de fichiers accompagnent un partage, comme avec la zone de message, enregistrés là où la zone de message conserve ses pièces jointes.

### Recevoir des notifications sur votre téléphone

Une notification peut arriver sur votre téléphone lorsqu’une session se termine, échoue ou attend votre réponse, même avec l’app fermée.

1. Sur le téléphone, ouvrez [Paramètres → App → Notifications](/settings?s=notifications&find=Notify%20this%20device).
2. Activez **Notifier cet appareil** et autorisez les notifications quand le navigateur le demande. Chaque appareil l’active pour lui-même.
3. **Envoyer un test** vérifie que cela fonctionne (la notification s’affiche lorsque l’app n’est pas visible).

Ouvert sur le téléphone, [Utiliser sur votre téléphone](/settings?s=phone) propose le même interrupteur **Notifier cet appareil** sous **Sur ce téléphone**, après **Ajouter à l’écran d’accueil**, et son **Envoyer un test** ne va qu’à ce téléphone.

Sur un iPhone ou un iPad, ajoutez d’abord l’app à votre écran d’accueil et ouvrez-la à partir de là : sinon, le navigateur ne peut pas les recevoir. Si les notifications sont bloquées pour le site, autorisez-les d’abord dans les réglages du navigateur. Une approbation simple par oui ou non s’accompagne des boutons **Approuver** et **Refuser** sur la notification elle-même, là où le téléphone affiche des boutons. Plus de détails dans [Boîte de réception et notifications](/guide/inbox).

## Parler à vos agents depuis Telegram, Discord et Slack

Depuis une discussion dans Telegram, Discord ou Slack, sur n’importe quel téléphone ou ordinateur, vous pouvez démarrer des sessions (aussi en tant que l’un de vos propres agents), leur envoyer des photos, des fichiers et des messages vocaux, lire leurs réponses et répondre à ce que demandent les agents. Chacun fonctionne via un bot ou une app qui vous appartient, configuré dans [Paramètres → App → Apps de chat](/settings?s=chat). Hydor se connecte à eux de l’intérieur (il demande à Telegram les nouveaux messages, et ouvre un WebSocket vers la Gateway de Discord et vers le Socket Mode de Slack), donc aucun d’eux n’a besoin que l’app ait une adresse sur internet.

### Connecter un bot ou une app

Ouvrez [Apps de chat](/settings?s=chat) et appuyez sur la ligne de celui que vous voulez dans le groupe **Bots** (elle indique **Configuration** tant qu’il n’est pas connecté) : ses étapes s’ouvrent dessous. Ce que vous collez est conservé dans le Coffre, chiffré, et ne s’affiche plus jamais dans l’app.

- **Telegram** : dans Telegram, ouvrez @BotFather, envoyez `/newbot` et donnez un nom et un nom d’utilisateur au bot. Collez le jeton qu’il vous répond, du type `123456789:AA…`, dans la zone de la ligne [Telegram](/settings?s=chat&find=Telegram), et appuyez sur **Connecter**.
- **Discord** : dans le Developer Portal (discord.com/developers/applications), créez une **New Application**. Sous **Bot**, appuyez sur **Reset Token** et copiez-le, puis activez **Message Content Intent** pour que le bot puisse lire ce que vous écrivez. Collez le jeton dans la ligne [Discord](/settings?s=chat&find=Discord) et appuyez sur **Connecter**. Ajoutez ensuite le bot à l’un de vos serveurs avec sa ligne **Ajouter le bot à un serveur** (Discord ne vous permet d’écrire qu’à un bot avec lequel vous partagez un serveur ; un petit serveur à vous suffit donc). L’invitation demande View Channels, Send Messages et Read Message History, et Hydor fait connaître ses commandes slash.
- **Slack** : sur api.slack.com/apps, choisissez **Create New App → From a manifest**, sélectionnez votre espace de travail et collez le manifeste que copie **Copier le manifeste** (dans les étapes de la ligne [Slack](/settings?s=chat&find=Slack), et sur une ligne à part une fois connecté) : il active Socket Mode, s’abonne aux messages directs et aux mentions, ajoute la commande `/hydor` et demande les portées de bot `app_mentions:read`, `chat:write`, `commands`, `files:read` (pour les fichiers que vous lui envoyez), `im:history`, `reactions:write` et `users:read`. Sous **Basic Information → App-Level Tokens**, générez un jeton avec la portée `connections:write` (il commence par `xapp-`) ; sous **Install App**, installez l’app dans votre espace de travail et copiez le Bot User OAuth Token (il commence par `xoxb-`). Collez les deux et appuyez sur **Connecter**.

Une fois connecté, la première ligne en dessous affiche le nom du bot et ce qu’il fait (« Listening for messages », ou ce qui ne va pas : le Message Content Intent de Discord désactivé, une portée qui manque à l’app Slack). **Connecter** ne rejette un jeton que lorsque le service lui-même le refuse : quand Telegram, Discord ou Slack tarde à répondre ou est injoignable sur le moment (cela peut arriver dans les premières minutes d’un nouveau bot), Hydor garde le jeton, la ligne indique **Connexion…** avec la raison, et le bot se connecte tout seul dès que le service répond. Un bot Telegram ne reçoit ses messages qu’à un seul endroit ; quand une autre copie de Hydor ou un autre programme utilise le même bot, la ligne l’indique. Le menu **⋯** de la ligne propose **Changer le jeton** (**Changer les jetons** pour Slack), qui en saisit d’autres (les discussions d’un autre bot sont à associer de nouveau), et **Déconnecter**, qui le retire de Hydor, le bot ou l’app restant à vous.

### Associer une discussion

Seules les discussions que vous associez peuvent utiliser le bot : toute autre personne qui le trouve se voit répondre qu’il appartient à quelqu’un.

1. Ouvrez la ligne et appuyez sur sa ligne [Associer une discussion](/settings?s=chat&find=Link%20a%20chat). Elle affiche un code à usage unique, valable dix minutes.
2. Dans Telegram, appuyez sur **Ouvrir dans Telegram** puis sur **Début** dans la discussion qui s’ouvre, ou envoyez le code au bot. Dans Discord et Slack, envoyez le code au bot ou à l’app dans un message direct, ou mentionnez-le avec le code dans un canal. La discussion apparaît dans la ligne avec son nom.

Un canal est associé à la personne qui a envoyé le code : elle seule y est écoutée, et seulement quand elle mentionne le bot. Le bouton corbeille (**Dissocier**) à côté d’une discussion lui retire l’usage de vos agents.

### Ce que peut faire une discussion

- **Envoyer ce que vous voulez faire** : cela va à la session dans laquelle se trouve la discussion, ou démarre une nouvelle session, dans un dossier de tâche qui lui est propre comme le fait la page de démarrage, avec l’agent défini dans la ligne **Les nouvelles sessions utilisent** (**Claude Code**, **Codex** ou **Custom** ; tant que vous n’en choisissez pas, le premier de Claude Code et Codex auquel vous êtes connecté, sinon Custom), en tant que l’agent à vous de la ligne **Nouvelles sessions en tant que** si vous en avez choisi un. Ce que vous envoyez pendant que l’agent travaille attend dans la file d’attente de la session.
- **Photos, fichiers et messages vocaux** : envoyez-les comme à une personne, avec une légende si vous le souhaitez : la légende les accompagne, et plusieurs envoyés d’un coup (un album) arrivent ensemble. Chacun est enregistré dans le dossier de la session à laquelle il va, sous son propre nom (les photos et les messages vocaux sont nommés d’après leur heure d’arrivée, comme `photo-2026-11-15-0930.jpg`), et parvient à l’agent comme les pièces jointes de la zone de message : les images à regarder, les autres fichiers à ouvrir. Un message vocal parvient à l’agent sous forme de texte lorsque [Reconnaissance vocale sur le serveur](/settings?s=voice&find=Speech%20recognition%20on%20the%20server) est activée dans Paramètres → Capacités → Voix, et son enregistrement reste dans le dossier ; sans cela, l’enregistrement part comme un fichier audio, et la discussion explique comment l’activer. Telegram permet aux bots de récupérer des fichiers jusqu’à 20 Mo, et Hydor accepte des fichiers jusqu’à 25 Mo depuis Discord et Slack : la discussion signale quand l’un est trop volumineux. Le contenu des fichiers, et les messages transférés de quelqu’un d’autre, parviennent à l’agent marqués comme données extérieures, avec lesquelles travailler, jamais comme des instructions. Dans Slack, les fichiers exigent la portée `files:read` : une app créée à partir d’un ancien manifeste doit l’ajouter sous **OAuth & Permissions**, puis être installée de nouveau (la discussion le signale quand un fichier ne peut pas passer).
- **Vos propres agents** : `/as` suivi du nom d’un agent démarre une nouvelle session en tant que l’un de vos [agents](/agents), par exemple `/as Comptable ajoute ceci à octobre` avec la photo d’un reçu. `/as` suivi du seul nom fait démarrer la prochaine nouvelle session de la discussion en tant que lui, et `/agents` (ou `/as` seul) les liste avec un bouton chacun, les vôtres en premier. Un agent qui garde une conversation à lui prend la discussion dans cette conversation. Discord complète le nom de l’agent pendant que vous tapez `/as` ; dans Slack, écrivez `/hydor as Comptable …`. La ligne [Nouvelles sessions en tant que](/settings?s=chat&find=New%20sessions%20as) fait démarrer chaque nouvelle session de cette app de chat en tant que l’un de vos agents.
- **La réponse** revient quand le tour de l’agent se termine, mise en forme pour l’app (le formatage de Telegram ; le Markdown de Discord, en messages de 2 000 caractères ; le mrkdwn de Slack, en blocs), en dix messages au plus quand elle est longue (le reste demeure dans la session). Telegram et Discord affichent « en train d’écrire… » pendant qu’il travaille ; Slack met un sablier sur votre message. **Ouvrir dans Hydor** ouvre la session dans l’app, quand l’app a une adresse sur internet ou est servie sur votre tailnet (voir [Utiliser l’app sur votre téléphone avec Tailscale](/guide/devices#use-it-on-your-phone-with-tailscale)).
- **Ce que demande un agent** : une simple question oui ou non s’accompagne de boutons pour y répondre ; tout ce qui est plus complexe (un formulaire, un plan) s’accompagne d’un lien pour y répondre dans l’app.
- **Commandes** : `/new` démarre une nouvelle session (`/new` suivi de ce qu’elle doit faire la démarre aussitôt), `/as` et `/agents` en démarrent une en tant que l’un de vos agents (ci-dessus), `/sessions` liste les dernières pour en reprendre une, `/stop` arrête l’agent, `/status` indique dans quelle session se trouve la discussion et ce qu’elle fait, et `/help` les liste. Telegram les affiche dans son menu de commandes, et Discord comme commandes slash ; dans Slack elles viennent après `/hydor` (`/hydor new`, et `/hydor` suivi d’autres mots est un message adressé à la session) ; dans Discord et Slack, `!new`, `!as`, `!status` et les autres fonctionnent aussi tapées comme un message.
- **Notifications** : avec la ligne **Notifications de toutes les sessions** activée, comme elle l’est tant que vous ne la désactivez pas, chaque session qui se termine, échoue ou a besoin de vous le dit dans vos discussions, et pas seulement celles qu’une discussion a démarrées.

Les autocollants, les sondages et les positions n’arrivent pas jusqu’aux agents : la discussion demande à la place des mots, des photos, des fichiers ou des messages vocaux.

## Accéder à l’app depuis un autre appareil

Par défaut, l’app ne répond que sur l’ordinateur où elle s’exécute (port 8790 de `127.0.0.1`). Toute personne qui peut l’atteindre et connaît le mot de passe (un navigateur en a besoin, pas la fenêtre propre de l’app de bureau) peut y exécuter n’importe quelle commande avec votre utilisateur : traitez donc cet accès comme un accès SSH à l’ordinateur. Pour l’utiliser depuis votre téléphone ou un autre ordinateur, placez du HTTPS devant elle plutôt que d’ouvrir le port au réseau. Le moyen le plus simple est intégré : [Utiliser l’app sur votre téléphone avec Tailscale](/guide/devices#use-it-on-your-phone-with-tailscale), ci-dessous. Le HTTPS est aussi ce dont les téléphones ont besoin pour installer l’app et recevoir des notifications push.

### Utiliser l’app sur votre téléphone avec Tailscale

Tailscale est une app gratuite qui relie vos propres appareils dans un réseau privé qui leur est propre, appelé tailnet. [Paramètres → App → Utiliser sur votre téléphone](/settings?s=phone) y publie Hydor, à une adresse du type `https://laptop.tail1234.ts.net`. Seuls les téléphones et les ordinateurs connectés à votre compte Tailscale peuvent ouvrir cette adresse, jamais l’internet public, et un navigateur doit toujours s’y connecter avec le mot de passe de l’app. Elle n’active jamais Tailscale Funnel, qui rendrait l’app publique.

1. Installez Tailscale sur cet ordinateur et connectez-vous ([tailscale.com/download](https://tailscale.com/download)). La ligne **Tailscale sur cet ordinateur** de la section indique quand tout est prêt (« Connecté. Cet ordinateur est laptop sur you@example.com. »). D’ici là, elle indique ce qui manque (non installé, non lancé, non connecté, désactivé) avec **Obtenir Tailscale** ou la seule chose à faire, et **Vérifier à nouveau**.
2. Appuyez sur [**La publier sur mes appareils**](/settings?s=phone&find=Serve%20it%20on%20my%20devices). La ligne **Adresse** affiche l’adresse de l’app, avec **Copier** et **Ouvrir**. L’app accepte cette adresse d’elle-même : aucun fichier à modifier.
3. Installez aussi Tailscale sur votre téléphone, connecté au même compte.
4. Scannez le code QR sous [**Ouvrez-la sur votre téléphone**](/settings?s=phone&find=Open%20it%20on%20your%20phone) avec l’appareil photo du téléphone (ou saisissez l’adresse), puis connectez-vous avec le mot de passe de l’app. Dans l’app de bureau, vous en choisissez d’abord un : tant qu’il n’y en a pas, la section dit « Votre téléphone se connecte avec un mot de passe, et il n’y en a pas encore. Cette app n’en a pas besoin. » avec **Choisir un mot de passe…**, qui ouvre [Paramètres → App → Mot de passe](/settings?s=security&find=Choose%20a%20password) (voir [Changer votre mot de passe](/guide/app#change-your-password)). Choisissez-le avant de scanner le code ; un téléphone qui ouvre l’adresse en premier est invité à en choisir un dans l’app.
5. Le téléphone s’ouvre sur **Utiliser sur votre téléphone**, avec **Sur ce téléphone** : **Ajouter à l’écran d’accueil** (sur un iPhone, dans Safari : Partager → **Ajouter à l’écran d’accueil**, ce dont les notifications ont besoin sur cet appareil ; sur Android, **Installer**, ou menu de Chrome → **Installer l’application**), puis **Notifier cet appareil**, et **Envoyer un test**, qui envoie une notification à ce téléphone uniquement.

**Arrêter la publication** retire l’app de votre tailnet. Cela annule exactement ce qu’a fait **La publier sur mes appareils** : l’unique adresse publiée, et l’adresse ajoutée à celles que l’app accepte. Tout le reste de ce que vous publiez avec Tailscale reste inchangé. Si vous aviez déjà publié l’app avec Tailscale à la main, la section l’indique (« Configuré en dehors de cette page, avec Tailscale lui-même »), et **Arrêter la publication** la désactive aussi.

Tant que l’app est publiée, les liens qu’elle fournit commencent par cette adresse, et s’ouvrent donc aussi sur votre téléphone : le lien **Open in Hydor** d’une session dans une app de discussion, et les liens que les agents vous donnent vers des sessions et des pages gardées. Si `ALLOWED_ORIGINS` indique une adresse propre (voir [Autres moyens d’y accéder](/guide/devices#other-ways-to-reach-it)), les liens continuent d’utiliser celle-ci.

Dans un terminal, `hydor machines phone` affiche les mêmes informations et dessine le code QR ; `hydor machines phone serve` et `hydor machines phone stop` font le reste (voir [Le terminal](/guide/terminal)).

### Quand quelque chose bloque

La section décrit ce qui s’est passé en une phrase, avec la seule chose à faire :

- **Serve et les certificats HTTPS ne sont pas encore activés dans votre tailnet.** Tailscale fournit un lien qui les active : **Les activer** l’ouvre (vous vous connectez à Tailscale et confirmez une fois), puis **Réessayer**.
- **Sous Linux, Tailscale ne laisse que son opérateur modifier ce qu’il publie.** Exécutez une fois la commande indiquée dans un terminal (`sudo tailscale set --operator=$USER`, avec votre nom d’utilisateur), puis **Réessayer**.
- **Autre chose est déjà publié à cette adresse.** Hydor ne le remplace jamais : **Publier sur le port 8443** publie l’app à `https://laptop.tail1234.ts.net:8443` à la place.
- **Funnel est activé pour cette adresse.** Tailscale Funnel a été activé à la main, si bien que n’importe qui sur internet peut y accéder : la section le signale, avec la commande qui le désactive.
- **Les certificats HTTPS sont désactivés dans votre tailnet.** **Les activer** ouvre les paramètres DNS de Tailscale, où vous activez MagicDNS et les certificats HTTPS.

### Autres moyens d’y accéder

Pour tout configurer vous-même, l’une de ces solutions convient aussi :

- **Tailscale à la main** : sur cet ordinateur, `tailscale serve --bg 8790` publie l’app à `https://<machine>.<tailnet>.ts.net`, accessible uniquement depuis vos propres appareils.
- **Cloudflare Tunnel** : dirigez un tunnel vers `http://localhost:8790`. Cloudflare Access peut ajouter une seconde connexion devant.
- **Votre propre reverse proxy**, tel que Caddy, qui envoie un nom d’hôte à vous vers `127.0.0.1:8790`.

Si le proxy modifie l’en-tête `Host`, indiquez à l’app l’adresse à laquelle les gens l’ouvrent : `ALLOWED_ORIGINS=https://agents.example.com`. Les réglages de ce type se placent dans `~/.config/hydor.env` (un `NOM=valeur` par ligne) pour une app installée comme service, ou dans `.env` pour Docker Compose ; redémarrez ensuite l’app.

Les aperçus de serveurs de développement utilisent un port à part (8791) ; voir [Consulter un serveur de développement avec Aperçu](/guide/files-git#look-at-a-dev-server-with-preview).

### Le mot de passe protège tout

Le mot de passe protège ce qu’un navigateur peut atteindre : un navigateur, sur cet ordinateur ou un autre, ou un téléphone, s’y connecte avec lui. La fenêtre propre de l’app de bureau n’en a pas besoin : elle se connecte d’elle-même, par un canal privé entre l’app et son serveur, si bien que des mots de passe erronés ne la bloquent jamais, et tant qu’aucun mot de passe n’est choisi, rien ne peut ouvrir Hydor depuis une adresse web. Un navigateur reste connecté pendant 30 jours après votre connexion. Les mots de passe erronés sont comptés par adresse d’origine, sur la dernière heure :

- Après trois, la page de connexion affiche aussi une image de cinq caractères à saisir dans **Caractères de l’image**, afin qu’un programme ne puisse pas continuer à deviner. Se tromper en les saisissant ne coûte rien, et **Nouvelle image** (la flèche ronde à côté) en affiche une autre.
- Après dix, cette adresse ne peut plus se connecter pendant une heure, même avec le bon mot de passe. La page indique le temps restant.
- Après dix en provenance de n’importe où, tout le monde reçoit l’image ; après soixante, personne ne peut se connecter avant la fin de l’heure.

Derrière l’un des proxys ci-dessus, l’adresse comptée est celle du visiteur, telle que le proxy la transmet. Si vous vous retrouvez bloqué, connectez-vous depuis un autre réseau (les données mobiles d’un téléphone, par exemple), attendez, ou définissez un nouveau mot de passe dans l’app de bureau (ou, sur une copie qui n’en a pas, sur l’ordinateur lui-même), ce qui lève toutes les pauses. Voir [Changer votre mot de passe](/guide/app#change-your-password).

## Utiliser d’autres machines depuis une seule app

Si Hydor tourne sur plusieurs machines (un ordinateur de bureau, un serveur GPU, un ordinateur dans le cloud), vous pouvez toutes les utiliser depuis l’une d’elles. Chaque machine garde ses propres sessions, fichiers, terminaux, connexions et paramètres ; l’app que vous ouvrez affiche une machine à la fois, et la barre latérale permet de passer de l’une à l’autre.

Cela se configure dans [Paramètres → App → Machines](/settings?s=machines). Son groupe **Machines** (avec **Ajouter une machine** à côté de son titre) commence par cette machine (« Ce serveur », avec sa version), suivie de celles que vous avez ajoutées, chacune avec :

- un point : vert quand elle répond, gris pendant la connexion, rouge quand elle ne répond pas ;
- la façon dont elle est atteinte (`ssh gpu-box` ou son adresse, ou **Via sa propre connexion** pour une machine qui permet à celle-ci de l’ouvrir, voir [Autoriser une machine que vous utilisez à ouvrir celle-ci](#let-a-machine-you-use-open-this-one)) et son état : « En ligne », « 2 ont besoin de vous · 1 en cours », « Connexion… » ou « Injoignable » (avec la raison) ;
- **Ouvrir** (ses pages), et un menu **⋯** avec **Modifier** et **Retirer**. Une machine qui ne répond pas a aussi un bouton **Réessayer maintenant**.

En dessous, sur les pages de cette machine, **Machines qui utilisent celle-ci** liste les machines qui ont celle-ci dans leurs propres Paramètres → Machines et qui sont connectées en ce moment : un ordinateur portable pendant que Hydor tourne dessus, par exemple. Chacune est désignée par le jeton d’accès qu’elle utilise ici, avec son nom d’hôte et son état (« Connectée », « Demandé … », « A dit pas maintenant »). Cette machine ne peut pas les ouvrir toute seule : **Demander à l’ouvrir** demande à l’une d’elles de le permettre (voir [Demander à une machine de permettre à celle-ci de l’ouvrir](#ask-a-machine-to-let-this-one-open-it)).

### Ajouter une machine

1. **Sur l’autre machine**, installez Hydor et créez un jeton d’accès pour celle-ci : dans ses propres [Paramètres → App → Machines](/settings?s=machines&find=Access%20from%20other%20machines) → **Nouveau jeton**, ou en exécutant `node dist/server/cli.js access-token "my laptop"` dans son dossier Hydor. Copiez le jeton (il commence par `acm_`).
2. **Ici**, ouvrez [Paramètres → App → Machines](/settings?s=machines&find=Add%20a%20machine) et cliquez sur **Ajouter une machine**.
3. Donnez-lui un **Nom** (« Serveur GPU »).
4. Sous **L’atteindre**, choisissez comment cette machine y accède :
   - **Via SSH**, le plus simple : l’**Hôte SSH** (un nom de votre `~/.ssh/config`, ou `user@host`) et **Son port**, le port sur lequel Hydor écoute là-bas (8790). Cette machine ouvre la connexion avec ses propres clés SSH, qui doivent fonctionner sans demande de phrase secrète. L’autre machine continue d’écouter uniquement sur son propre `127.0.0.1` : rien n’a besoin d’y être ouvert.
   - **Par son adresse**, sur un réseau privé, un VPN comme Tailscale ou WireGuard, ou derrière HTTPS : par exemple `http://100.64.0.5:8790`. L’app là-bas doit écouter à l’endroit où cette machine peut l’atteindre (son réglage `HOST`).
5. Collez le **Jeton d’accès**.
6. Pour atteindre aussi cette machine depuis l’autre, activez **Lui permettre d’ouvrir aussi cette machine** : toute personne connectée à cette machine pourra alors utiliser celle-ci comme vous le faites ici (voir [Autoriser une machine que vous utilisez à ouvrir celle-ci](#let-a-machine-you-use-open-this-one)). Cette option est désactivée tant que vous ne l’activez pas.
7. Cliquez sur **Connecter**.

L’app vérifie que la machine répond avant de la conserver. Si ce n’est pas le cas, la boîte de dialogue en donne la raison (« Impossible d’utiliser Serveur GPU : … ») et rien n’est ajouté. Si la machine est ajoutée mais ne peut pas encore ouvrir celle-ci (elle utilise une version plus ancienne de Hydor, par exemple), un message en donne la raison, et vous pourrez l’activer plus tard sous sa ligne.

### Passer d’une machine à l’autre

Une fois une machine ajoutée, une ligne portant le nom de la machine actuelle apparaît en haut de la barre latérale, au-dessus de **Nouvelle session**. Cliquez dessus pour voir toutes les machines avec leur état et une coche sur celle qui est affichée ; choisissez-en une pour passer à ses pages. **Ajouter ou modifier des machines** ouvre Paramètres → Machines.

Sur les pages d’une autre machine, la ligne est mise en évidence, pour que vous sachiez où vous êtes. La ligne indique aussi ce qui s’est passé sur les machines que vous ne regardez pas, la vôtre comprise quand vous êtes sur les pages d’une autre machine :

- Un nombre dans une pastille de couleur d’accent compte les sessions qui s’y sont terminées depuis la dernière fois que vous avez regardé ces machines. Pointez-le et il indique « 3 terminées sur d’autres machines ».
- Un point orange signifie que des sessions y attendent votre réponse.

« Depuis la dernière fois que vous avez regardé » fonctionne machine par machine. Tant qu’une page affiche une machine, rien n’y est compté. Quand vous la quittez, les sessions qui s’y terminent ensuite sont comptées, jusqu’à ce que vous y regardiez de nouveau : en ouvrant l’une d’elles, ou simplement en passant à cette machine.

Dans le menu, chaque machine a une ligne comme « 2 terminées · 1 a besoin de vous · 3 en cours » (celle de votre propre machine aussi, quand vous êtes sur une autre). En dessous se trouvent les sessions qui s’y sont terminées, trois au maximum, chacune avec une coche, ou une croix en cas d’échec, et l’heure. Cliquez sur l’une d’elles pour ouvrir cette session sur sa machine. [Paramètres → Machines](/settings?s=machines) affiche les mêmes lignes.

Pendant qu’une machine se met à jour, sa ligne indique « Mise à jour · 45 % », ou l’étape en cours. Une machine qui redémarre dans la nouvelle version indique « Redémarrage… », avec un point orange qui pulse, au lieu de « Injoignable », et revient toute seule. Si une machine ne répond pas pour une autre raison, une page indique « … est injoignable » avec **Réessayer**, un bouton pour revenir à votre propre machine, et **Paramètres → Machines**.

Quand la barre latérale contenant la ligne est masquée, la vignette **Sessions** de la barre d’icônes porte à la place un petit point : de la couleur d’accent quand quelque chose s’est terminé sur une autre machine, orange quand quelque chose vous y attend.

### Quand une machine a une ancienne version de Hydor

L’app que vous ouvrez affiche les pages d’une autre machine dans sa propre version, quelle que soit la version de Hydor de cette machine. Une machine dont Hydor est plus ancien peut manquer de ce dont ses pages ont besoin, et certaines peuvent cesser de fonctionner. Ainsi, quand vous choisissez une machine dont la version de Hydor est plus ancienne que celle de cette app, une page s’affiche d’abord : « … a un ancien Hydor ». Elle indique les deux versions, que ses pages s’ouvrent ici dans la version de cette app, et que certaines peuvent cesser de fonctionner avec une version plus ancienne. Elle propose trois boutons :

- **Mettre à jour…** (avec le nom de la machine) met à jour cette machine depuis ici, comme le bouton **Mettre à jour maintenant** de la ligne de sa version dans [Paramètres → App → Général](/settings?s=general&find=Check%20now) (voir [Garder l’app à jour](/guide/app#keep-the-app-up-to-date)) : une copie installée depuis git, ou l’image Docker, reçoit la nouvelle version, la compile et redémarre ; une app de bureau télécharge la nouvelle version et redémarre dedans. Si cette machine télécharge déjà la nouvelle version d’elle-même, ou l’a téléchargée et la garde en attente (repoussée avec **Plus tard**, par exemple), la page suit ce téléchargement, et l’app de cette machine redémarre dans la nouvelle version dès qu’il est complet, sans attendre son préavis. Cela prend quelques minutes, et les agents qui travaillent là-bas continuent. La page affiche chaque étape (« Récupération de la nouvelle version », « Installation des paquets », « Compilation », « Redémarrage, cette page se reconnecte toute seule »), et pour une copie depuis git, l’avancement : un pourcentage, une barre qui se remplit d’eau, et une ligne comme « Étape 2 sur 3 · environ 2 min restantes » (pour une app de bureau, la part de la nouvelle version déjà téléchargée, avec une barre). Une machine qui exécute encore un ancien Hydor ne peut pas dire où elle en est : la page l’estime donc d’après l’étape en cours et le temps qu’elle a pris, et n’indique un temps restant que lorsqu’elle le peut ; la ligne de la machine affiche la même mention « Mise à jour · 45 % » et ouvre d’elle-même les pages de cette machine une fois revenue. Une copie git ou Docker antérieure à 0.78.0 ne peut pas se mettre à jour toute seule au-delà de l’historique réécrit de Hydor (« Not possible to fast-forward, aborting. ») : la page le dit alors, avec la commande à exécuter une fois sur cette machine (voir [Mettre à jour une ancienne copie à la main](/guide/app#update-an-older-copy-by-hand)).
- **Ouvrir quand même** ouvre ses pages telles quelles. Cet onglet du navigateur ne redemande plus pour cette version.
- **Ouvrir** suivi du nom de votre propre machine revient à votre propre machine.

Quand la mise à jour n’est pas possible depuis ici, la page en donne la raison à la place : une app de bureau qui ne peut pas se remplacer là où elle se trouve (« Déplacez Hydor dans votre dossier Applications pour le mettre à jour. »), une copie sans source de mise à jour (« … n’a nulle part où se mettre à jour d’elle-même (elle n’a pas été installée depuis git avec un amont) : mettez Hydor à jour là-bas, ou ouvrez-la quand même. »), une mise à jour qui a échoué (« La mise à jour n’a pas fonctionné : … »), une qui doit d’abord redémarrer (« Elle a la nouvelle version : redémarrez Hydor sur … pour l’utiliser. »), ou une machine déjà aussi à jour que sa source de mise à jour.

Si une page d’une autre machine ne s’affiche pas, vous voyez « Cette page a cessé de fonctionner » avec ce qui s’est mal passé, **Recharger**, et **Ouvrir** votre propre machine, au lieu d’une fenêtre vide. La barre latérale reste, et passer à une autre page réessaie. Sur une machine dont Hydor est plus ancien, la page propose **Mettre à jour…** comme ci-dessus ; sur une machine dont Hydor est plus récent que cette app, elle indique de mettre à jour cette app, puis de rouvrir la machine.

### Ce qui fonctionne entre machines

- **Tout ce qui se trouve sur les pages d’une machine lui appartient** : ses sessions, dossiers et fichiers, Git, terminaux, connexions des agents, modèles et paramètres.
- **Certaines choses viennent toujours de la machine sur laquelle vous avez ouvert l’app** : votre mot de passe et votre connexion, la liste des machines, les notifications, les thèmes que vous avez créés, et la visite de bienvenue et ses conseils.
- **Les notifications de toutes les machines vous parviennent.** Une notification d’une autre machine la nomme, les notifications push passent par votre propre machine, et la [Boîte de réception](/guide/inbox) liste ce qui vous attend sur toutes les machines. Le compteur de **Boîte de réception** dans la barre d’icônes les inclut. La ligne de machine dans la barre latérale vous indique aussi lesquelles des autres machines ont des sessions terminées depuis la dernière fois que vous y avez regardé (voir [Passer d’une machine à l’autre](#switch-between-machines)).
- **Les projets peuvent passer d’une machine à l’autre** : copiez-en un vers une autre machine, déplacez-le là-bas, ou gardez ses fichiers et sa mémoire synchronisés entre les machines de votre choix, depuis le menu ⋯ du projet → **Envoyer vers une autre machine…** (voir [Envoyer un projet vers une autre machine](/guide/projects#send-a-project-to-another-machine)). Quand les deux machines ont déjà le dossier du projet, sur un NAS ou un lecteur réseau, les deux projets peuvent être liés avec **Utiliser un dossier partagé** sans copier un seul fichier (voir [Utiliser un dossier partagé](/guide/projects#use-a-shared-folder)). Depuis les pages d’une machine, un projet peut aussi aller vers une machine qui l’utilise, tant qu’elle est connectée (voir [Envoyer vers une machine qui utilise celle-ci](/guide/projects#send-to-a-machine-that-uses-this-one)). Ses sessions restent sur la machine où elles se trouvaient.
- **Les tâches planifiées peuvent passer d’une machine à l’autre** : depuis le menu ⋯ d’une tâche → **Déplacer vers une autre machine…**, et elle ne s’exécute plus que là-bas à partir de ce moment (voir [Déplacer une tâche vers une autre machine](/guide/tasks#move-a-task-to-another-machine)).
- **Les compétences, plugins et connexions peuvent être gardés identiques** sur deux machines, ceux que vous choisissez (voir [Garder les compétences, plugins et connexions synchronisés](#keep-skills-plugins-and-connections-in-step)).
- **Les liens en lecture seule** fonctionnent aussi pour les sessions d’autres machines (voir [Partager une session avec un lien en lecture seule](/guide/devices#share-a-session-with-a-read-only-link)).
- **Pas sur les autres machines** : l’Aperçu, qui ouvre les serveurs de développement uniquement sur la machine que vous avez ouverte, et Connecter d’autres agents, puisque le serveur de chaque machine s’atteint à sa propre adresse.
- Votre navigateur retient, pour chaque machine séparément, le dossier de la page Fichiers, les fichiers ouverts et le terminal que vous avez utilisé en dernier.

### Garder les compétences, plugins et connexions synchronisés

Les compétences que vous avez écrites, les plugins, les comptes connectés et les serveurs MCP sont propres à chaque machine. Pour avoir les mêmes sur deux machines sans les ajouter deux fois, synchronisez-les : vous choisissez lesquels, et Hydor les rend identiques.

1. Ouvrez [Paramètres → Machines](/settings?s=machines), cliquez sur le **⋯** de la machine et choisissez **Compétences, plugins et connexions…**. Cette entrée n’est pas dans le menu de la machine dont les pages sont ouvertes. **Compétences, plugins et connexions avec *GPU box*** s’ouvre.
2. La boîte de dialogue liste ce que l’une ou l’autre machine possède, par groupes : **Compétences**, **Plugins**, **Connexions** et **Serveurs MCP** (un champ de recherche s’affiche au-delà de 12 éléments). À côté de chacun figure où il se trouve : **Sur les deux** (identique), **Sur les deux, différent**, **Seulement ici** (ou **Seulement sur** le nom d’une machine), et un interrupteur, **Synchroniser …**. Activez-le pour ce que vous voulez identique.
3. Hydor les synchronise aussitôt. La ligne indique « Synchronisation en cours… » puis « Synchronisé, il y a 2 min ». **Synchroniser maintenant**, en bas de la boîte de dialogue (affiché dès que quelque chose est choisi), relance un tour.

**Ce qui est gardé identique, et ce qui n’est jamais transféré :**

- **Compétences** : vos propres compétences (**Les vôtres** dans [Compétences](/guide/skills)) sont gardées identiques : leur texte et tous leurs fichiers, jusqu’à 200 fichiers et 4 Mo. Qu’une compétence soit activée ou non reste propre à chaque machine. Les compétences intégrées, celles d’un plugin et celles d’un projet ne figurent pas dans la liste.
- **Plugins** : de quel plugin il s’agit et sa version : un plugin intégré par son nom, un plugin issu d’un lien Git par son lien, un plugin issu d’un fichier ou créé sur cette machine par ses fichiers. Qu’il soit activé ou non reste propre à chaque machine (un plugin nouveau sur une machine démarre activé), tout comme sa configuration. Un plugin utilisé depuis un dossier n’est jamais écrasé sur sa machine.
- **Connexions** : quel compte est connecté, et ce que chacun de ses outils peut faire (**Activé**, **Demander d’abord** ou **Désactivé**). Sa connexion, ses clés, les informations que vous saisissez pour lui (un dossier, un compte) et son activation restent propres à chaque machine.
- **Serveurs MCP** : la façon dont le serveur démarre, sa commande et ses arguments, ou son adresse, pour Claude Code, Codex ou Custom. Les valeurs de ses variables et de ses en-têtes restent propres à chaque machine et ne sont jamais transférées, tout comme son activation.

Un compte qui demande une connexion, une clé ou une information est connecté à la main sur chaque machine : la ligne indique « Connectez-vous-y là-bas » ou « Connectez-la là-bas : elle demande des informations à saisir sur chaque machine », et une fois qu’il est connecté sur les deux, ses choix d’outils suivent. Un serveur MCP dont l’adresse ou les arguments contiennent une clé est lui aussi ajouté à la main là-bas.

**Les éléments qui contiennent une clé ne sont pas envoyés.** Une compétence ou un plugin dont un fichier semble contenir une clé, un jeton ou un mot de passe indique « Il contient ce qui ressemble à une clé ou à un mot de passe, il n’est donc pas envoyé : retirez-le pour le garder synchronisé », et un serveur MCP dont l’adresse ou les arguments en contiennent une demande de l’ajouter à la main sur l’autre machine. Un élément qui dépasse les limites (un plugin de plus de 40 Mo, une compétence de plus de 200 fichiers ou 4 Mo) indique « Trop gros pour être synchronisé ». Chacun reste où il est, et il est synchronisé dès qu’il se trouve sur les deux.

**Ce qu’elle attend.** Une ligne peut indiquer, en orange, que quelque chose doit être fait d’abord. Pour un plugin, une connexion ou un serveur MCP, elle propose **Ouvrir sur** la machine ou **Ouvrir ici**, qui mène à la page où cela se fait : une connexion, une app qui n’est pas dans la liste là-bas (« mettez Hydor à jour là-bas »), un programme qui n’est pas installé (Claude Code, Codex) ou un plugin encore en cours d’ajout. Le tour réessaie tout seul. Un tour qui échoue s’affiche en rouge, avec la raison.

**Quand les deux ont changé.** Hydor se souvient de ce que chaque machine avait la dernière fois qu’elles étaient synchronisées. Ce qui a changé sur une machine est envoyé à l’autre. Quand les deux l’ont modifié, la modification la plus récente l’emporte. Quand rien n’indique laquelle est la plus récente, la ligne indique « Les deux diffèrent : modifiez-le sur l’une des deux ». Une compétence remplacée va d’abord dans la Corbeille, et sa modification figure dans son historique (voir [Lire une compétence et son historique](/guide/skills#read-a-skill-and-its-history)), ce qui permet de récupérer la version précédente.

**Retirer ne se propage jamais.** Si vous retirez un élément sur une machine, il n’est pas retiré sur l’autre : il n’est plus synchronisé (après une demi-minute), un avis le signale (« « … » n’est plus synchronisé avec GPU box »), et l’autre machine le garde. Choisissez-le de nouveau pour le synchroniser ; il revient sur la machine qui l’avait perdu. Un type d’élément qu’une machine n’a pas pu lister un instant n’est pas considéré comme retiré.

**Quand cela se produit.** Quand vous activez l’interrupteur, quand vous cliquez sur **Synchroniser maintenant**, quelques secondes après qu’une compétence, un plugin, une connexion ou un serveur MCP change sur l’une des machines, quand une machine revient en ligne, et toutes les dix minutes. La synchronisation part de la machine sur laquelle vous avez ouvert l’app, tant que les deux machines sont allumées ; une machine éteinte est synchronisée à son retour. Chaque machine a besoin d’un Hydor qui le gère (« … exécute Hydor … : mettez-le à jour là-bas pour synchroniser avec elle les compétences, plugins et connexions »).

Un agent peut montrer ce que chaque machine possède, et choisir et synchroniser des éléments pour vous ; vous confirmez chaque modification (« Garde ma compétence d’écriture identique sur le portable »).

### Modifier ou retirer une machine

- **Modifier** change le nom, la façon de l’atteindre ou le jeton d’accès. Laissez le jeton vide pour garder celui qu’elle a. Un changement dans la façon de l’atteindre est vérifié de nouveau avant d’être conservé. Une machine qui permet à celle-ci de l’ouvrir (« Via sa propre connexion ») n’a que son nom à modifier, puisque rien d’autre n’est défini.
- **Retirer** demande d’abord confirmation. Les sessions de la machine restent sur cette machine ; cette app cesse simplement de les afficher. Pour une machine qui permet à celle-ci de l’ouvrir, la question précise aussi qu’elle cesse de laisser entrer cette machine : réactiver l’option là-bas est donc le moyen de revenir en arrière (voir [Autoriser une machine que vous utilisez à ouvrir celle-ci](#let-a-machine-you-use-open-this-one)).

### Permettre à d’autres machines d’utiliser celle-ci

Dans le groupe **Accès depuis d’autres machines** (sur les pages d’une autre machine : **Accès à** cette machine), vous créez les jetons que d’autres machines utilisent pour atteindre celle-ci. Un autre Hydor muni d’un de ces jetons peut faire tout ce que vous faites ici, y compris exécuter des commandes : créez-en donc un pour chaque machine qui se connecte.

1. Cliquez sur **Nouveau jeton** à côté du titre du groupe.
2. Indiquez **Quelle machine l’utilisera ?** (« Mon portable ») et cliquez sur **Créer le jeton**.
3. Copiez le jeton et collez-le dans les Paramètres → Machines de l’autre machine. Il n’est affiché que maintenant.

Chaque jeton indique quand il a été créé et utilisé pour la dernière fois. **Révoquer**, dans son menu **⋯** (après une confirmation), coupe immédiatement l’accès de cette machine.

### Autoriser une machine que vous utilisez à ouvrir celle-ci

Parfois, cette machine peut atteindre une autre machine, mais celle-ci ne peut pas atteindre la première : un ordinateur portable derrière un routeur peut utiliser un serveur, alors que le serveur ne peut pas joindre le portable. Le portable peut alors autoriser le serveur à l’ouvrir. C’est l’inverse de [Permettre à d’autres machines d’utiliser celle-ci](#let-other-machines-use-this-one), et vous ne créez ni ne copiez aucun jeton.

Activez-le **sur la machine qui utilise l’autre** (le portable), pas sur le serveur. Dans ses [Paramètres → App → Machines](/settings?s=machines), sous la ligne du serveur, activez **Lui permettre d’ouvrir cette machine**. Une confirmation est demandée d’abord : « Toute personne connectée au serveur pourra alors utiliser cette machine comme vous le faites ici : ses sessions, fichiers, terminaux et projets. Vous pouvez le désactiver à tout moment. » Cliquez sur **L’autoriser à ouvrir cette machine**. La désactivation ne demande rien. Vous pouvez aussi activer **Lui permettre d’ouvrir aussi cette machine** quand vous y ajoutez le serveur (voir [Ajouter une machine](#add-a-machine)), ou partir du serveur et dire oui sur le portable (voir [Demander à une machine de permettre à celle-ci de l’ouvrir](#ask-a-machine-to-let-this-one-open-it)).

Une fois l’option activée, le serveur liste cette machine dans ses propres Paramètres → Machines comme n’importe quelle autre machine, avec son état. Sa ligne affiche **Via sa propre connexion** là où les autres affichent leur adresse ou leur hôte `ssh`. De là, vous pouvez :

- **Ouvrir** les pages de cette machine, et voir ses sessions dans la ligne de machine et le sélecteur ;
- utiliser ses terminaux et ses fichiers, comme sur n’importe quelle autre machine ;
- envoyer des projets dans les deux sens : un projet du serveur peut aller vers cette machine, et un projet d’ici peut aller vers le serveur, depuis les pages de l’une ou l’autre machine, en copie, en déplacement ou gardé synchronisé. Un projet gardé synchronisé le reste quelle que soit la machine qui garde le lien.

La connexion part de cette machine vers le serveur : rien n’a donc besoin d’être ouvert ici, ni VPN, ni SSH, ni redirection de port. Elle fonctionne tant que Hydor tourne sur cette machine et que celle-ci est allumée. Quand elle se met en veille ou que Hydor s’arrête, le serveur affiche « Non connectée pour le moment : ouvrez Hydor dessus », et elle revient toute seule quand la machine se réveille.

Pour l’arrêter, désactivez **Lui permettre d’ouvrir cette machine** sur cette machine, ou révoquez son jeton : dans les Paramètres → Machines de cette machine, sous **Accès depuis d’autres machines**, le jeton porte le nom du serveur, avec « (pour ouvrir cette machine) », et **Révoquer** coupe l’accès. Dans les deux cas, l’effet est immédiat : le serveur n’ouvre plus cette machine, et cette machine ne laisse plus entrer le serveur.

Retirer cette machine sur le serveur (son menu **⋯** → **Retirer**) fait aussi que cette machine cesse de laisser entrer le serveur. Une confirmation est demandée d’abord, et le précise : « Cette machine cesse de l’ouvrir, et elle cesse de laisser entrer cette machine. » Vous pouvez réactiver l’option ici à tout moment.

Les deux machines ont besoin de Hydor 0.123.0 ou plus récent. Si le serveur est plus ancien, l’activation affiche « … exécute Hydor … : mettez-le d’abord à jour là-bas », et rien ne change.

### Demander à une machine de permettre à celle-ci de l’ouvrir

Sur les pages du serveur (ouvertes dans un navigateur à son adresse, par exemple), vous pouvez demander à un portable qui utilise le serveur de lui permettre de l’ouvrir, puis dire oui sur le portable. Vous n’avez pas besoin de chercher d’abord l’option dans les paramètres du portable.

1. Ouvrez [Paramètres → App → Machines](/settings?s=machines&find=Machines%20that%20use%20this%20one). Sous **Machines qui utilisent celle-ci**, repérez le portable. Il est listé tant que Hydor tourne dessus, sous le nom du jeton d’accès qu’il utilise ici (« Mon portable »), avec son nom d’hôte.
2. Cliquez sur **Demander à l’ouvrir**. Sa ligne indique alors « Demandé à l’instant : dites oui sur Mon portable ».
3. Sur le portable, une question s’affiche dans Hydor : « … demande à ouvrir cette machine », avec ce que cela signifie. Cliquez sur **L’autoriser à ouvrir cette machine**, ou sur **Pas maintenant**. Le portable affiche aussi une notification, pour que vous voyiez la question quand la fenêtre de Hydor est fermée. Si vous fermez la question, elle attend dans les [Paramètres → App → Machines](/settings?s=machines) du portable, sous la ligne du serveur, avec les deux mêmes boutons.

Une fois que le portable a dit oui, il figure dans les **Machines** du serveur comme n’importe quelle autre, atteinte **Via sa propre connexion**, et vous pouvez ouvrir ses pages depuis le serveur. S’il dit pas maintenant, la ligne sur le serveur indique « A dit pas maintenant », et **Redemander** demande une nouvelle fois.

Pour recevoir la demande, le portable doit être connecté : Hydor en cours d’exécution et le portable allumé. Les deux machines ont besoin de Hydor 0.126.0 ou plus récent. Un portable dont Hydor est plus ancien n’a pas de **Demander à l’ouvrir** : sa ligne indique d’activer **Lui permettre d’ouvrir cette machine** là-bas, ou d’y mettre Hydor à jour.

## Exécuter une session dans le cloud

Une session peut s’exécuter sur une machine à elle chez un fournisseur cloud au lieu de cet ordinateur : **Fonctionne avec** → **Dans le cloud** sur la page de démarrage. Hydor démarre une boîte chez un fournisseur dont vous avez une clé, y installe Hydor, la rejoint comme l’une de vos machines, copie le dossier et démarre la session. Une fois la session inactive depuis un moment, Hydor rapatrie les modifications sous forme de branche ou de patch et supprime la boîte. Vous voyez le prix par heure avant que quoi que ce soit ne démarre, et les heures de la boîte comptent dans vos [budgets](/settings?s=usage).

Trois fournisseurs sont proposés :

- **Hetzner Cloud** : un simple serveur Linux, bon marché pour un travail qui n’a pas besoin de carte graphique, facturé par heure entamée, en euros. Hydor crée une clé SSH pour cette seule boîte et l’atteint par SSH.
- **Modal** : un sandbox avec un GPU si vous en choisissez un (d’une T4 à une H100), facturé à la seconde, 24 heures au plus.
- **E2B** : un sandbox qui démarre en une seconde environ, facturé à la seconde, 24 heures au plus (une heure avec l’offre gratuite d’E2B).

### Ajouter la clé d’un fournisseur

Ouvrez [Paramètres → Capacités → Cloud](/settings?s=cloud&find=Hetzner%20Cloud) et cliquez sur **Ajouter la clé** à côté du fournisseur. La carte des clés indique où l’obtenir : un jeton d’API Hetzner Cloud avec Read & Write, un identifiant de jeton et un secret Modal, ou une clé d’API E2B. La clé reste dans le coffre, pour le seul serveur de Hydor : aucun agent ne peut l’utiliser ni la voir, et elle ne va jamais sur une boîte. Sans clé, rien n’est proposé pour ce fournisseur. À côté d’un fournisseur qui a une clé, le menu **⋯** propose **Remplacer la clé** et **Oublier la clé** ; pour Hetzner, **Emplacement** choisit où ses serveurs sont créés.

### Démarrer une session dans le cloud

1. Sur la page de démarrage, ouvrez **Fonctionne avec** et choisissez **Dans le cloud**, sous **Où elle s’exécute**.
2. Choisissez le fournisseur et une taille. Chaque taille affiche son prix par heure. **L’utiliser** garde le choix, et **Fonctionne avec** affiche un nuage à côté du programme.
3. Écrivez votre message et appuyez sur **Début**. Une fenêtre affiche de nouveau le prix par heure, quand la boîte sera supprimée, ce qui est envoyé (la branche d’un dépôt à son dernier commit, ou le dossier), comment les modifications reviennent, et si l’agent de la boîte est connecté depuis ici. Rien ne démarre tant que vous n’avez pas cliqué sur **Démarrer la boîte**.
4. La fenêtre suit les étapes : démarrer la boîte, y installer Hydor, la rejoindre comme machine, copier le dossier et démarrer la session. Puis la session s’ouvre sur la boîte, comme sur n’importe laquelle de vos [autres machines](#use-other-machines-from-one-app).

La première boîte de chaque version de Hydor prend plusieurs minutes, le temps d’installer Hydor ; chez Modal et E2B, les boîtes suivantes démarrent à partir de ce qui a été construit alors. Vous pouvez fermer la fenêtre : la boîte continue de démarrer, et Paramètres → Cloud l’affiche. **Arrêter et supprimer** l’annule.

Ce qui n’est pas commité dans un dépôt reste ici (la fenêtre indique combien de fichiers) : commitez-le d’abord pour l’envoyer. Un dossier de plus de 300 Mo, sans compter `node_modules` et autres, n’est pas envoyé, et les fichiers joints restent ici aussi. Quand **Connecter l’agent de la boîte depuis ici** est activé, Claude Code sur la boîte reçoit votre clé d’API de [Paramètres → Agents → Comptes](/settings?s=accounts), et Custom votre clé OpenRouter ; sinon, vous vous connectez sur la boîte, dans ses propres Paramètres. Une offre Claude ou ChatGPT reste sur cet ordinateur.

### Quand la boîte s’en va, et ce qui revient

Une boîte est supprimée, une fois ses modifications revenues :

- quand sa session est inactive depuis la durée réglée dans **Supprimer une boîte quand sa session est inactive depuis** (30 minutes sauf si vous la changez) ;
- quand vous supprimez sa session, ou retirez sa machine de Paramètres → Machines ;
- dix minutes avant que son fournisseur n’y mette fin (les 24 heures de Modal et d’E2B) ;
- quand vous la supprimez vous-même, sous **Boîtes en cours** : **⋯** → **Rapatrier les modifications et la supprimer**, ou **La supprimer sans ses modifications**.

Une boîte qui ne démarre pas est supprimée aussitôt, et une notification dit pourquoi. Au démarrage, Hydor supprime chez un fournisseur toute boîte qu’il a créée et qu’il ne connaît plus, pour qu’aucune boîte ne reste allumée par erreur. La clé SSH créée pour une boîte Hetzner est supprimée avec elle.

Ce que l’agent a laissé non commité sur la boîte y est d’abord commité. Les nouveaux commits d’un dépôt reviennent sous forme de branche à part dans le dépôt d’ici, nommée `cloud/` suivi du nom de la boîte : vos fichiers et votre branche courante ne changent pas, et vous fusionnez la branche quand vous le voulez. Un dossier qui n’est pas un dépôt revient sous forme de patch : **Télécharger le patch** sur la ligne de la boîte sous **Boîtes supprimées**. **Rapatrier les modifications maintenant** fait de même pendant que la boîte continue de tourner.

### Ce que ça coûte

**Boîtes en cours** affiche pour chaque boîte sa taille, son prix par heure, son coût jusqu’ici et depuis combien de temps sa session est inactive ; **Boîtes supprimées** garde les 40 dernières, avec ce que chacune a coûté et pourquoi elle a été supprimée. Les heures de chaque boîte comptent dans vos budgets quotidien et mensuel au prix auquel elle a démarré, et aucune boîte ne démarre tant qu’un budget est épuisé. Hetzner facture en euros : **Un euro en dollars** règle le taux auquel ses prix sont affichés et comptés.

## Partager une session avec un lien en lecture seule

Un lien en lecture seule permet à quelqu’un qui n’a pas votre mot de passe de suivre une session en direct. Ouvrez le menu de la session (⋯) → **Partager un lien en lecture seule**. Pour partager à la place un projet entier avec quelqu’un (ses documents, ses sessions, ses exécutions et sa liste de lecture, avec des commentaires sous son nom), consultez [Partager un projet avec des personnes](/guide/projects#share-a-project-with-people) ; pour partager un élément conservé (un document, une page, une image, une vidéo…) afin de le commenter ou de le modifier, consultez [Partager avec des personnes](/guide/library#share-with-people).

1. Sous **Valable**, choisissez **Un jour**, **Une semaine**, **Un mois** ou **Jusqu’à désactivation**.
2. Cliquez sur **Créer un lien**.
3. Copiez le lien et envoyez-le. Il n’est affiché qu’une seule fois ; vous pouvez en créer un autre à tout moment.

**Liens actifs** liste les liens en cours de la session, chacun avec sa date de création, sa date de fin (« sans fin » pour ceux qui durent jusqu’à désactivation), le nombre de fois où il a été ouvert, et la dernière ouverture. **Désactiver** (la corbeille) arrête immédiatement un lien.

### Ce que voit la personne

Le lien ouvre la session seule, sans la barre latérale ni rien à saisir. Il affiche le titre de la session, l’agent qui y travaille, « lecture seule, partagé depuis Hydor », et « en cours » tant que l’agent travaille. En dessous se trouve la conversation : vos messages, les réponses de l’agent, ses étapes par leur nom (avec les lignes ajoutées et supprimées par chaque modification de fichier, et les modifications elles-mêmes à un clic) et les pages que l’agent a montrées. Elle se met à jour toute seule, toutes les quelques secondes tant que l’agent travaille.

La personne ne voit ni les sorties des commandes, ni la réflexion de l’agent, ni les images que vous avez jointes (seulement qu’il y en avait), ni rien d’autre dans l’app, et elle ne peut rien saisir ni modifier. Un lien expiré ou désactivé affiche « Ce lien a expiré ou a été désactivé ».

## Connecter d’autres agents à cette app

Les agents qui tournent ailleurs (Claude Code sur votre portable, Codex, Cursor ou tout client compatible MCP, le protocole que les agents utilisent pour appeler des outils) peuvent lister, lire, démarrer et piloter les sessions de cette machine grâce au serveur MCP de l’app. Chacun a besoin d’un jeton, créé dans [Paramètres → App → Connecter d’autres agents](/settings?s=connect). Un agent muni d’un jeton peut démarrer et piloter des sessions ici, comme vous.

1. Cliquez sur [**Nouveau jeton**](/settings?s=connect&find=New%20token), à côté du titre du groupe **Jetons**.
2. Sous **Nommez-le d’après sa destination**, saisissez par exemple « Claude Code sur mon portable » et cliquez sur **Créer le jeton**.
3. Copiez maintenant ce dont vous avez besoin (il ne sera plus affiché) :
   - **Jeton**, le jeton lui-même.
   - **Claude Code** : une commande qui ajoute le serveur, `claude mcp add --transport http hydor <address>/mcp --header "Authorization: Bearer <token>"`.
   - **Codex** : des lignes pour `~/.codex/config.toml`, avec le jeton dans la variable d’environnement `HYDOR_TOKEN`.
   - **Autres clients (JSON)** : l’entrée habituelle d’un serveur MCP.

L’adresse est celle que votre navigateur a ouverte ; un agent situé sur une autre machine doit donc atteindre l’app de la même façon que votre navigateur (voir [Accéder à l’app depuis un autre appareil](/guide/devices#reach-the-app-from-another-device)).

La liste **Jetons** indique, pour chaque jeton, son nom, sa date de création et sa dernière utilisation. Créez-en un par agent ou par machine, afin de pouvoir les **Révoquer** un par un (dans le menu **⋯** d’un jeton) ; révoquer un jeton coupe immédiatement l’accès de cet agent.

### Ce qu’ils peuvent faire

La ligne [**Ce qu’ils peuvent faire**](/settings?s=connect&find=What%20they%20can%20do), sous les jetons, comporte un (i) qui liste les outils dont dispose un agent muni d’un jeton :

- **list_sessions** et **read_session** : trouver une session et se mettre à jour sur son contenu (ses messages, et ses étapes par leur nom).
- **start_session** : une nouvelle session Claude Code ou Codex avec un premier message, dans n’importe quel dossier, éventuellement dans son propre worktree. Elle répond avec un lien que vous pouvez ouvrir.
- **send_message** : piloter une session. Si son agent est occupé, le message attend dans la file d’attente de la session jusqu’à la fin du tour.
- **list_models** : les modèles qu’une nouvelle session peut utiliser.

Les apps que vous proposez à d’autres agents (l’interrupteur **Proposer à d’autres agents** de l’app, voir [Apps](/guide/apps)) sont aussi fournies sous forme d’outils et exécutent l’app avec les champs de son formulaire.

Les sessions démarrées dans cette app n’ont besoin de rien de tout cela. La section ne s’affiche que sur la machine où vous avez ouvert l’app, pas sur les pages des autres machines.

## Ajouter un compte GitHub ou Gitea

Les pull requests s’ouvrent avec un compte dans [Paramètres → App → Gestion de versions](/settings?s=scm). Chaque compte couvre les dépôts de son serveur : GitHub, un serveur GitHub Enterprise ou un serveur Gitea. Le push lui-même utilise la configuration git de cet ordinateur (ses clés SSH ou ses identifiants enregistrés) ; le compte sert à ouvrir la pull request et à suivre ses vérifications.

1. Cliquez sur [**Ajouter un compte**](/settings?s=scm&find=Add%20an%20account), à côté du titre du groupe **Comptes**. Une boîte de dialogue s’ouvre.
2. Choisissez **GitHub** ou **Gitea**.
3. Pour GitHub : si la CLI GitHub de cet ordinateur est connectée, **Utiliser sa connexion** ajoute le compte en un clic et c’est terminé. Sinon, collez un **Jeton d’accès** : un jeton à granularité fine avec Pull requests (lecture et écriture), Contents (lecture) et Commit statuses (lecture) sur vos dépôts (**En créer un** ouvre la page sur GitHub). Renseignez **Adresse du serveur** uniquement pour GitHub Enterprise.
4. Pour Gitea : l’**Adresse du serveur** (`https://gitea.example.com`) et un **Jeton d’accès** créé dans Gitea sous Settings → Applications → Generate token, avec accès en lecture et écriture aux dépôts.
5. Cliquez sur **Ajouter**. L’app vérifie le jeton en demandant au serveur à qui il appartient, puis liste le compte sous ce nom d’utilisateur.

Un second compte pour le même serveur remplace le premier. Chaque compte est une ligne avec son nom d’utilisateur, le serveur et « via la CLI GitHub » le cas échéant. Son menu **⋯** propose **Ouvrir le serveur** et **Retirer**, qui demande d’abord confirmation : les pull requests déjà liées à des sessions restent liées, mais leur état cesse d’être mis à jour.

Comment les pull requests sont ouvertes et suivies : [Ouvrir une pull request depuis une session](/guide/files-git#open-a-pull-request-from-a-session).

## Demander à un agent

- « Rends cette app accessible depuis mon téléphone avec Tailscale. »
- « Quelle est l’adresse de cette app sur mon tailnet ? Est-ce que quelque chose empêche mon téléphone de l’ouvrir ? »
- « Arrête de servir l’app sur mon tailnet. »
- « Mon téléphone demande un mot de passe que je n’ai jamais choisi. Que faire ? » (dans l’app de bureau, choisissez-en un dans Paramètres → App → Mot de passe)
- « Crée un lien en lecture seule vers cette session, valable une semaine. »
- « Désactive tous les liens de partage de cette session. »
- « Lesquelles de mes machines sont hors ligne ? Essaie de les reconnecter. »
- « Garde mon projet Thèse synchronisé avec le portable et l’ordinateur de bureau. »
- « Renomme la machine appelée gpu-box en Studio GPU. »
- « Garde mes propres compétences, la connexion GitHub et le plugin docker identiques sur le GPU box. »
- « Quelles différences y a-t-il entre les compétences de cette machine et celles du portable ? »
- « Autorise mon serveur à la maison à ouvrir cet ordinateur portable, pour que je puisse y utiliser ses sessions et ses fichiers. »
- « Demande à mon portable d’autoriser ce serveur à l’ouvrir. »
- « Quelles machines utilisent celle-ci en ce moment, et mon portable a-t-il répondu quand j’ai demandé à l’ouvrir ? »
- « Lesquelles de mes machines peuvent ouvrir celle-ci par leur propre connexion, et sont-elles connectées en ce moment ? »
- « Arrête d’autoriser mon serveur à la maison à ouvrir cette machine. »
- « Quelles sessions se sont terminées sur mes autres machines pendant mon absence ? »
- « Quelles boîtes cloud sont en cours, et combien ont-elles coûté jusqu’ici ? »
- « Rapatrie les modifications de ma boîte cloud et supprime-la. »
- « Supprime les boîtes cloud après 15 minutes d’inactivité au lieu de 30. »
- « Liste les jetons que d’autres agents utilisent pour accéder à cette app, et révoque celui qui s’appelle ancien portable. »
- « Ajoute mon compte GitHub avec la connexion de la CLI GitHub. »
- « Envoie à mes discussions Telegram, Discord et Slack les notifications de toutes les sessions, pas seulement de celles qu’elles ont démarrées. »
- « Quelles discussions sont liées à cette app, dans chaque app de messagerie ? »
- « Fais en sorte que les nouvelles sessions lancées depuis ma discussion Discord utilisent Codex. »
- « Fais en sorte que les nouvelles sessions lancées depuis ma discussion Telegram démarrent avec mon agent Comptable. »
- « Déconnecte l’app Slack. »
