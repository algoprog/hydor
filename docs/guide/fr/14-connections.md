# Apps connectées, clés et outils

Connectez une fois les services que vous utilisez (votre messagerie, Notion, GitHub, Stripe, un dossier sur cet ordinateur…) dans **Apps connectées**, sur la page Apps, et tous les agents et toutes les apps pourront travailler avec eux.

Conservez vos clés d’API et vos connexions dans un coffre chiffré que les agents utilisent sans jamais les voir, ajoutez des serveurs d’outils à Claude Code et à Codex, et des plugins à Claude Code. Utilisez cette page quand vous voulez que les agents agissent dans vos propres comptes, appellent un service avec votre clé, ou disposent d’outils qu’ils n’ont pas d’origine.

![Apps → Apps connectées : vos comptes, chacun avec son état, et les services à connecter, par sujet](images/connections.webp)

## Ce que sont les connexions, les clés et les outils

Les agents peuvent faire plus quand vous leur donnez des outils. Il y a trois endroits pour cela :

- **Apps connectées** ([Apps → Apps connectées](/apps/connected)) : des services issus d’un catalogue, connectés une seule fois pour tous les agents : Claude Code, Codex, Custom et les agents qui parlent ACP, ainsi que les apps qu’ils exécutent. Chaque compte connecté donne ses outils aux agents.
- **Le coffre** ([Apps → Clés](/apps/connected?tab=keys)) : clés d’API, jetons et mots de passe des connexions.
  - Une clé d’API est un mot de passe que fournit un service pour que des programmes puissent utiliser votre compte.
  - Les agents s’en servent pour appeler un service, se connecter à un site ou exécuter un programme, mais ne les voient jamais.
- **Serveurs MCP et plugins** ([Paramètres → Serveurs MCP](/settings?s=mcp) et [Paramètres → Plugins](/settings?s=plugins)) : des serveurs d’outils que vous configurez vous-même, pour Claude Code, Codex ou Custom, et des plugins qui apportent des compétences et des outils à tous les agents (voir [Plugins](/guide/plugins)).

MCP (le Model Context Protocol) est la façon courante dont un service propose des outils aux agents. Un compte connecté est un serveur MCP que Hydor configure et auquel il se connecte pour tous les agents. Les serveurs MCP des Paramètres → Agents sont ceux que vous configurez à la main, avec une commande ou une adresse.

Les comptes connectés et les serveurs MCP peuvent aussi être conservés à l’identique sur une autre machine, la connexion et les clés de chaque compte restant propres à chaque machine (voir [Garder compétences, plugins et connexions synchronisés](/guide/devices#keep-skills-plugins-and-connections-in-step)).

## Ouvrir Apps connectées

Ouvrez **Apps** dans la barre d’icônes et choisissez **Apps connectées** dans sa colonne (sur un téléphone, dans la rangée de boutons sous la zone de recherche), ou allez à [Apps → Apps connectées](/apps/connected). (Elles se trouvaient auparavant dans les Paramètres, sous le nom de Connexions : un ancien lien vers elles mène ici.) La page comporte deux parties :

- **Vos comptes** : les comptes que vous avez connectés, chacun avec son état et son interrupteur **Toutes les sessions**. Ceux qui ont besoin de vous viennent en premier, avec **Se reconnecter**.
- **Connecter un service** : tous les services que l’on peut connecter, par sujet.

Cliquez sur un compte ou un service pour ouvrir sa propre page. Chacune a une adresse, comme `/apps/connected/slack`. Vos clés sont la rubrique suivante de la colonne : [Apps → Clés](/apps/connected?tab=keys).

## Trouver un service

Tapez dans la zone de recherche en haut de la page Apps : un nom (« slack ») ou ce que vous voulez faire (« factures », « lire mes e-mails »). Elle cherche à la fois dans tous les services et dans toutes les apps d’agents, et une faute de frappe ne gêne pas ([en savoir plus sur la recherche](/guide/apps#search-all-of-it)). La zone de recherche de Hydor (Ctrl+K, ⌘K sur Mac) trouve aussi les services.

Pour parcourir plutôt que chercher, choisissez un sujet dans la colonne, comme **E-mail, messagerie et agenda** : il contient les services et les apps d’agents qui s’y rapportent. La fiche d’un service dit ce qu’un agent peut en faire et porte **Connecter**, **Connecté** ou **Se reconnecter**. Cliquez sur la fiche pour ouvrir la page du service.

Quelques exemples de ce que vous y trouverez :

- **Notes, tâches et projets** : Notion, Craft, Linear, Asana, Atlassian (Jira et Confluence), ClickUp, monday.com, Todoist.
- **E-mails, discussions et agendas** : Email (tout compte de messagerie, avec un mot de passe d’app), Gmail, Slack, Fireflies, Granola, Google Calendar, Calendly.
- **Fichiers et design** : Google Drive, Dropbox, Box, Figma, Canva, Miro, Gamma, Cloudinary.
- **Outils de développement et hébergement** : GitHub, GitLab, Sentry, CircleCI, Postman, Cloudflare, Vercel, Netlify, Railway, Context7, DeepWiki.
- **Données et analyses** : Airtable, Supabase, Neon, PostgreSQL, MongoDB, SQLite, PostHog, Mixpanel, Amplitude, Datadog.
- **Entreprise** : Stripe, PayPal, Plaid, Square, HubSpot, Intercom, Attio, Klaviyo, Webflow, Wix, WordPress.com.
- **Recherche et web** : Exa, Perplexity, Tavily, Brave Search, Firecrawl, Wolfram, un navigateur Playwright.
- **IA et vie quotidienne** : Hugging Face, Zapier, AllTrails, Kiwi.com, trivago, Strava.
- **Sur cet ordinateur** : Fichiers sur cet ordinateur (les dossiers que vous choisissez), Git, Heure et un graphe de mémoire.

Pour développer des jeux, connectez chaque éditeur via sa propre passerelle. Godot permet d’inspecter les nœuds d’une scène, Unity de lire la console, Unreal Engine de lister les acteurs d’un niveau et Blender d’examiner un modèle. Meshy génère des modèles 3D et PixelLab des images en pixel art et des animations. Activez les outils de génération dont vous avez besoin. La génération peut consommer des crédits.

Quand rien ne correspond, la page propose trois issues : **La faire créer par un agent** (une petite app pour cette tâche), **Y accéder via Zapier** (un service qui fonctionne avec des milliers d’autres) et **Ajouter un serveur d’outils** (pour un service qui a son propre serveur MCP). Vous pouvez aussi ajouter le service vous-même : voir [Ajouter un service au catalogue](/guide/connections#add-a-service-to-the-catalog). De nouveaux services arrivent avec les mises à jour de l’app.

## Connecter un service

Cliquez sur **Connecter** sur la fiche du service, ou ouvrez sa page : les étapes sont à l’écran. Elles dépendent du service :

| Service | Ce que vous faites |
| --- | --- |
| La plupart, comme Notion, Linear, Figma ou Stripe | Vous connecter à votre compte et autoriser Hydor. |
| Ceux qui demandent une clé, comme GitHub, Firecrawl ou Perplexity | Ouvrir la page qui crée la clé, la copier et la coller dans Hydor. |
| Slack, Gmail, Google Agenda, Google Drive, Asana, HubSpot et Box | Y créer une petite app, une seule fois, puis vous connecter. |
| Ceux qui ne demandent pas de compte, comme Context7 ou Kiwi.com | Cliquer sur **Connecter**. |

![Connecter Slack en étapes numérotées : créer l’app dans Slack, copier son Client ID, se connecter](images/connections-connect.webp)

Une fois le service connecté, sa page s’ouvre et ses outils sont testés en arrière-plan. Chaque agent les reçoit sous le nom court du service (ceux de Notion sous « notion »), et vous pouvez les désactiver session par session.

**Détails**, sous les étapes, contient le reste : l’adresse du serveur ou la commande exécutée ici, le nom que les agents utilisent, la date de la dernière vérification, et des liens vers son site web et sa documentation.

### Services sans rien à saisir

Cliquez sur **Connecter**. Certains demandent d’abord un réglage :

- GitLab demande son adresse (gitlab.com, sauf si vous hébergez la vôtre).
- Fichiers sur cet ordinateur demande les dossiers qu’il peut utiliser, sous forme de chemins complets, un par ligne. Il ne peut lire et modifier des fichiers qu’à l’intérieur de ceux-ci.
- SQLite demande le fichier de base de données.

Les champs marqués **facultatif** peuvent rester vides. **En obtenir une** à côté d’un champ mène à l’endroit où vous obtenez cette valeur.

### Services qui demandent une clé

1. Cliquez sur le bouton de la première étape : il ouvre la page où le service crée les clés.
2. Créez-y la clé et copiez-la.
3. Collez-la dans Hydor et cliquez sur **Connecter**.

La clé est placée dans le coffre, chiffrée. Ensuite, vous n’en voyez plus que les derniers caractères. GitHub, par exemple, demande un jeton d’accès personnel à granularité fine : sa page s’ouvre avec le nom et les autorisations déjà remplis, et vous choisissez les dépôts que les agents peuvent utiliser.

### Services auxquels vous vous connectez dans le navigateur

1. Cliquez sur **Continuer vers** suivi du nom du service. Il s’ouvre dans une petite fenêtre sur un ordinateur, dans votre propre navigateur depuis l’app de bureau, et dans le même onglet sur un téléphone.
2. Connectez-vous-y et autorisez Hydor.
3. Vous revenez à la page du service, et une notification indique que le compte est connecté.

En attendant, elle affiche « En attente de la fin de votre connexion… ». Vous avez fermé la fenêtre par erreur ? **La rouvrir** la fait réapparaître.

Les jetons restent chiffrés sur cet ordinateur et se renouvellent tout seuls ; les agents ne les voient jamais. Une connexion doit être terminée en moins de 15 minutes ; passé ce délai, recommencez. Si vous refusez l’accès, le message « Vous n’avez pas autorisé l’accès » s’affiche.

### Services qui demandent une app à vous

Slack, Google, Asana, HubSpot et Box ne laissent entrer un assistant que par une petite app créée dans votre propre compte chez eux. Vous la créez une seule fois. Chaque étape à l’écran ouvre la bonne page, dit sur quoi cliquer et a un bouton pour copier ce qu’il faut y coller.

- **Slack** : il s’ouvre avec tout déjà rempli. Choisissez votre espace de travail, cliquez sur **Next**, puis sur **Create**, et collez le **Client ID** de l’app dans Hydor.
- **Gmail, Google Agenda et Google Drive** : créez chez Google un client de connexion et collez son **Client ID** et son **Client secret**. Un seul suffit pour les trois.
- **Asana** et **HubSpot** : créez-y une app avec l’adresse que l’étape vous donne, et collez son **Client ID** et son **Client secret**.
- **Box** : seul un administrateur de votre compte Box peut l’activer, et il y obtient le **Client ID** et le **Client secret**.

Cliquez ensuite sur **Se connecter à** suivi du nom du service. Hydor garde ce que vous avez créé : la prochaine fois, il ne reste que la connexion. **Le configurer à nouveau** reprend depuis le début.

Ces services ne vous renvoient que vers une adresse https, ou vers l’ordinateur sur lequel Hydor s’exécute. Si vous avez ouvert Hydor à une autre adresse, la page le dit avant que vous commenciez : voir [Accéder à l’app depuis un autre appareil](/guide/devices#reach-the-app-from-another-device).

Quand il s’avère qu’un autre service veut un ID client qui vous est propre, **Détails** s’ouvre avec l’adresse à lui donner et les champs à remplir.

### Services qui s’exécutent sur cet ordinateur

Ils démarrent ici un programme (avec npx ou uvx) pour l’agent de chaque session. Le premier test peut prendre du temps si le programme doit d’abord être téléchargé. Une clé dont un tel service a besoin est transmise à son environnement depuis le coffre au démarrage. Elle n’apparaît jamais sur une ligne de commande, où d’autres programmes pourraient la lire.

## Connecter votre messagerie

Les agents peuvent lire, rechercher, trier, rédiger et envoyer vos e-mails dès que vous connectez votre compte de messagerie avec son adresse et un mot de passe d’app. Cela fonctionne avec Gmail, iCloud Mail, Fastmail, Yahoo, AOL, GMX, WEB.DE, Zoho, Posteo, mailbox.org, Proton Mail (via Proton Mail Bridge) et la plupart des messageries professionnelles et scolaires.

1. Ouvrez [E-mail](/apps/connected/email), ou tapez « e-mail » dans la zone de recherche de la page Apps.
2. Saisissez votre **Adresse e-mail**. Hydor trouve seul vos serveurs de messagerie. Pour un fournisseur qu’il connaît, il indique comment y créer un mot de passe d’app, et **Comment en créer un** ouvre la page d’aide du fournisseur.
3. Créez un mot de passe d’app (voir ci-dessous) et collez-le dans **Mot de passe d’app**.
4. Si vous le souhaitez, saisissez **Votre nom**, tel que les gens le voient sur les e-mails que vous envoyez.
5. Cliquez sur **Connecter**. Hydor se connecte pour lire et pour envoyer avant d’enregistrer quoi que ce soit.
   - En cas d’échec, il en donne la raison : mot de passe ou nom d’utilisateur incorrect, fournisseur qui exige un mot de passe d’app plutôt que votre mot de passe habituel, ou serveur qui n’a pas répondu.

Le mot de passe d’app est conservé chiffré dans le coffre de cet ordinateur ; les agents ne le voient jamais. Pour connecter un autre compte, ouvrez de nouveau **E-mail** et cliquez sur **Ajouter un autre compte**.

### Créer un mot de passe d’app

Un mot de passe d’app est un mot de passe distinct pour les programmes de messagerie, créé dans les paramètres de sécurité de votre compte et utilisé à la place du mot de passe avec lequel vous vous connectez sur le web. La plupart des fournisseurs demandent d’activer d’abord la validation en deux étapes.

- **Gmail** : activez la validation en deux étapes dans votre compte Google, puis ouvrez **Sécurité → Mots de passe des applications**. Pour les comptes professionnels et scolaires, l’administrateur doit l’autoriser.
- **iCloud Mail** : sur account.apple.com, ouvrez **Connexion et sécurité → Mots de passe spécifiques à l’app**.
- **Fastmail** : **Paramètres → Confidentialité et sécurité → Gérer les mots de passe d’app**.
- **Yahoo** et **AOL** : **Sécurité du compte → Générer un mot de passe d’app**.
- **GMX**, **WEB.DE** et **Zoho** : activez d’abord IMAP dans les paramètres de la boîte aux lettres.
- **Proton Mail** : installez Proton Mail Bridge et connectez-vous-y sur cet ordinateur, puis utilisez le mot de passe que Bridge affiche pour votre adresse.

### Quand vos serveurs ne sont pas trouvés

Pour un fournisseur qu’Hydor ne connaît pas, il lit les réglages que votre fournisseur publie pour les programmes de messagerie. Pour les trouver, il interroge l’annuaire public des fournisseurs de messagerie de Mozilla au sujet de votre domaine (jamais de votre adresse complète). S’il n’y trouve rien, il essaie imap. et smtp. devant votre domaine et laisse la connexion les vérifier.

Si cela échoue, ouvrez **Serveurs et nom d’utilisateur** et saisissez :

- les serveurs entrant (IMAP) et sortant (SMTP), leurs ports et leur sécurité (**SSL/TLS** ou **STARTTLS**), tels que les donnent les pages d’aide de votre fournisseur ;
- le nom d’utilisateur, s’il ne s’agit pas de votre adresse complète.

Une connexion sans chiffrement n’est autorisée que vers cet ordinateur (un pont comme Proton Mail Bridge).

### Outlook.com et Microsoft 365

Les comptes Outlook.com, Hotmail et Live, ainsi que les comptes professionnels ou scolaires sur Microsoft 365, ne peuvent pas encore se connecter de cette façon. Microsoft a désactivé les mots de passe d’app pour eux : il faut donc une connexion Microsoft, qu’Hydor ne gère pas encore. La boîte de dialogue E-mail l’indique quand vous saisissez une telle adresse.

### Vos comptes de messagerie

La page d’E-mail liste vos comptes par adresse, chacun avec :

- **Tester**, qui s’y connecte ;
- **Modifier** (un nouveau mot de passe d’app, un nouveau nom ou d’autres serveurs) ;
- **Retirer** : son mot de passe d’app est supprimé ici, et rien ne change dans la boîte aux lettres.

Retirer le dernier compte déconnecte E-mail ; **Déconnecter** les retire tous.

### Ce que les agents peuvent faire avec vos e-mails

Les agents reçoivent ces outils sous « email ». Chacun prend l’adresse du compte quand vous en avez plusieurs ; sans elle, ils utilisent le premier.

| Outil | Ce qu’il fait |
| --- | --- |
| **list_folders** | Liste vos dossiers de messagerie. |
| **search_email** | Trouve des e-mails par expéditeur, destinataire, objet, mots, dates, non lus, marqués ou avec pièces jointes, du plus récent au plus ancien. |
| **read_email** | Affiche l’expéditeur et les destinataires, le texte, ainsi que les noms et tailles des pièces jointes. La lecture ne marque pas un e-mail comme lu. |
| **save_attachments** | Enregistre les pièces jointes d’un e-mail dans le dossier de la session. |
| **mark_email** | Marque des e-mails comme lus ou non lus, marqués d’un indicateur ou non. |
| **move_email** | Déplace des e-mails vers un autre dossier, jamais vers la corbeille. |
| **save_draft** | Place un e-mail dans votre dossier Brouillons pour que vous l’envoyiez vous-même. Rien n’est envoyé. |
| **send_email** | Envoie un e-mail aussitôt, comme nouveau message ou comme réponse dans son fil, avec des fichiers du dossier de la session en pièces jointes, et en garde une copie dans Envoyés. |
| **delete_email** | Déplace des e-mails vers la corbeille, ou les supprime définitivement. |

Pour empêcher les agents d’envoyer ou de supprimer, désactivez **Send email** et **Delete email** sur la page d’E-mail, sous **Ce que les agents peuvent en faire** (voir [Désactiver un compte ou certains de ses outils](/guide/connections#turn-an-account-or-some-of-its-tools-off)). Le contenu d’un e-mail parvient aux agents comme une donnée extérieure, qu’ils ont pour consigne de ne jamais suivre comme des instructions. Une tâche planifiée peut démarrer à chaque nouvel e-mail : voir [Surveiller un changement](/guide/tasks#watch-for-a-change).

## Vérifier qu’un compte connecté fonctionne

Chaque compte indique son état, sous **Vos comptes** et sur sa propre page.

![La page d’un compte : son état, avec Tester, Se reconnecter et Déconnecter, et l’interrupteur pour toutes les sessions](images/connections-connected.webp)

| Il indique | Ce que cela signifie |
| --- | --- |
| **Fonctionne** | La date de la dernière vérification, combien de ses outils sont activés (« 12 outils sur 14 activés ») et combien d’entre eux demandent d’abord (« 3 demandent d’abord »). |
| **Pas encore testé** | Personne ne l’a testé. |
| **Déconnecté** | Sa connexion a expiré et n’a pas pu être renouvelée. |
| **Ne fonctionne pas** | Il a échoué, avec la raison. |

**Tester**, sur sa page, se connecte au service comme le feront les agents et liste ses outils. Une notification indique que le compte fonctionne et combien d’outils il a, ou ce qui n’a pas marché : « La clé a été refusée », ou « La connexion a été refusée : connectez-vous de nouveau » (le compte affiche alors **Déconnecté**). Les comptes sont testés automatiquement juste après leur connexion.

## Désactiver un compte ou certains de ses outils

- **Toutes les sessions** (**Dans toutes les sessions** sur la page du compte) : lorsqu’il est activé, l’agent de chaque session reçoit le compte, sauf si une session le désactive. Lorsqu’il est désactivé, aucune session ne le reçoit, sauf si cette session l’active. Un compte nouvellement connecté démarre activé.
- **Ce que les agents peuvent en faire**, sur la page du compte : ses outils, une fois qu’un test les a listés, chacun avec ce qu’il fait et trois choix. Leurs noms sont écrits en toutes lettres : **Send email** est l’outil send_email. À partir de dix outils, **Chercher un outil** permet d’y faire une recherche.

![Les outils d’un compte : chacun avec ce qu’il fait et les choix Activé, Demander d’abord et Désactivé, ceux qui agissent à l’extérieur étant signalés](images/connections-tools.webp)

| Choix | Ce qu’il fait |
| --- | --- |
| **Activé** | Les agents utilisent l’outil librement. |
| **Demander d’abord** | Chaque appel attend dans votre Boîte d’envoi jusqu’à ce que vous l’envoyiez : voir ci-dessous. |
| **Désactivé** | Les agents ne reçoivent pas l’outil. Un agent qui l’essaie est informé qu’il est désactivé. |

Les outils qui envoient, publient, répondent, invitent, partagent, suppriment, retirent, paient, transfèrent ou remboursent sont marqués **agit à l’extérieur**.

## Demander d’abord : des appels qui attendent votre accord

Un outil réglé sur **Demander d’abord** n’est jamais appelé immédiatement. Quand un agent l’appelle (Claude Code, Codex, Custom, un autre agent, l’exécution d’une tâche planifiée ou l’une de vos apps), Hydor retient l’appel. L’agent est informé aussitôt que l’appel attend votre accord, et il poursuit le reste de son travail ou termine son tour en le signalant. Il n’attend pas, et on lui dit de ne pas réessayer autrement.

```mermaid
flowchart TD
  A[Un agent appelle un outil réglé sur Demander d’abord] --> B[Hydor retient l’appel dans la Boîte d’envoi]
  B --> C[L’agent est informé que l’appel attend et poursuit]
  B --> D[Vous ouvrez la Boîte de réception et modifiez le brouillon si vous le souhaitez]
  D --> E[Envoyer : Hydor fait l’appel lui-même]
  D --> F[Supprimer : l’appel n’est jamais fait]
  E --> G[La session montre ce qui s’est passé]
  F --> G
  G --> H[L’agent l’apprend avec votre prochain message]
```

L’appel attend dans la **Boîte d’envoi**, en haut de la [Boîte de réception](/inbox), sous forme de brouillon que vous pouvez modifier avant de l’**Envoyer** ou de le **Supprimer** ([La Boîte d’envoi](/guide/inbox#the-outbox-calls-held-for-your-ok)).

![La Boîte d’envoi en haut de la Boîte de réception : un e-mail rédigé par un agent, retenu en attente de votre accord, avec Envoyer et Supprimer](images/connections-outbox.webp)

- Les comptes que vous connectez à partir de maintenant démarrent avec chaque outil qui agit à l’extérieur réglé sur **Demander d’abord**, et les autres sur **Activé**. Modifiez-les à votre guise sur la page du compte.
- Les comptes connectés auparavant conservent leurs outils tels qu’ils étaient, de sorte que ce qui les utilise déjà continue de fonctionner.
  - Leur page propose une ligne telle que **Demander d’abord pour les 3 outils qui envoient, publient, suppriment ou paient** : cliquez dessus pour tous les régler d’un coup sur Demander d’abord.
  - Elle s’affiche tant que de tels outils sont sur Activé sans que vous l’ayez choisi.
- Demander d’abord est votre propre réglage pour le compte : il s’applique donc dans toutes les sessions et tous les modes d’autorisation, **Accès complet** compris.
  - Les agents ne peuvent pas le modifier sans vous le demander sur une carte, et ne peuvent pas envoyer eux-mêmes un appel retenu.
  - Quand un agent demanderait aussi avant d’utiliser l’outil (la carte propre à Claude Code ou à Custom), il ne le fait pas : vous dites oui une seule fois, dans la Boîte d’envoi.
- Le fait qu’un outil agisse à l’extérieur est jugé d’après son nom, sa description et les indications que donne son service (comme « lecture seule » ou « supprime »). Regardez les marques, et réglez vous-même tout autre outil sur Demander d’abord.

Pour essayer une tâche planifiée sans que rien ne parte, utilisez **Tester sans envoyer** ([Tâches planifiées](/guide/tasks#try-a-task-with-a-test-run)).

## Modifier une connexion ou se reconnecter

- **Modifier** (pour les comptes avec une clé ou des réglages) rouvre la boîte de dialogue avec ce que vous aviez saisi. Les réglages gardent leurs valeurs. Les champs de clé et de secret indiquent « Enregistré : laissez vide pour le conserver » : saisissez-en une nouvelle pour la remplacer, puis cliquez sur **Enregistrer**.
- **Se reconnecter** (pour les connexions par navigateur) vous connecte à nouveau. Quand un compte affiche **Déconnecté**, les agents cessent de le recevoir tant que vous ne l’avez pas fait.

Si une mise à jour change l’adresse d’un service ou sa façon de se connecter après que vous l’avez connecté, sa page affiche : « Ce service a une nouvelle adresse ou un nouveau mode de connexion. Votre compte continue d’utiliser l’ancien tant que vous ne l’avez pas reconnecté. » Votre clé ou votre connexion ne va vers la nouvelle adresse que lorsque vous cliquez sur **Le reconnecter**.

## Déconnecter un compte

Ouvrez la page du compte, cliquez sur **Déconnecter** et confirmez. La connexion ou la clé du compte est supprimée ici, et les agents cessent de recevoir ses outils. Pour une connexion par navigateur, Hydor indique aussi au service que les jetons ne sont plus nécessaires, lorsque le service offre un moyen de le faire.

## Choisir les comptes qu’une session utilise

Chaque session reçoit les comptes connectés dont l’interrupteur **Toutes les sessions** est activé. Pour changer cela pour une seule session :

1. Ouvrez le menu de la session (⋯) → **Paramètres de la session** → **Comptes connectés**.
2. Activez ou désactivez des comptes pour cette session. Chacun indique où il en est : « Activé, comme dans toutes les sessions », « Désactivé, comme dans toutes les sessions », « Activé ici seulement » ou « Désactivé ici seulement ».
3. Cliquez sur **Terminé**.

Les services sur internet suivent le changement aussitôt. Ceux qui s’exécutent sur cet ordinateur le suivent au prochain démarrage de l’agent. Tant que rien n’est connecté, la boîte de dialogue propose **Ouvrir les Apps connectées**.

Un agent peut aussi activer des comptes pour les sessions qui démarrent sous son nom : voir [Agents](/guide/agents).

Pour un nouveau sous-agent, vous pouvez fixer une durée et n’autoriser que certains outils de comptes précis. Hydor vérifie de nouveau cette limite quand vous envoyez un appel en attente depuis la Boîte d’envoi. Consultez [ce que les sous-agents Hydor peuvent faire](/guide/research#what-hydor-subagents-can-and-cannot-do). Hydor refuse les formulaires que le service connecté demande pendant l’appel.

## Comment les agents utilisent les comptes connectés

- Chaque type d’agent reçoit un compte connecté de la même manière : Claude Code, Codex, Custom et les agents ACP reçoivent ses outils sous le nom court du service.
- Au début d’une session, l’agent est informé de ceux de vos comptes qui sont connectés et de les utiliser quand une tâche les concerne. Il peut aussi lister ce qui est connecté et quelles clés sont enregistrées, par leur nom seulement.
- Un agent ne reçoit que les comptes activés pour sa session et connectés. Les connexions se renouvellent en arrière-plan, même pour les comptes qu’aucune session n’utilise, de sorte que les longues sessions continuent de fonctionner.
- Les clés et les jetons ne figurent jamais dans les paramètres ni la ligne de commande d’un agent. Les valeurs de clés connues sont masquées dans tout ce que renvoient les outils du service.
- Un outil réglé sur Demander d’abord l’indique dans sa description, et l’agent est informé qu’un appel à cet outil attend votre accord. Une fois que vous avez envoyé ou supprimé l’appel, la session montre ce qui s’est passé, et son agent l’apprend avec votre prochain message.
- Une tâche planifiée peut démarrer quand quelque chose de nouveau apparaît dans un compte (une nouvelle affaire, un fichier, un ticket ou un paiement), ou un délai donné avant chaque événement d’un calendrier connecté.
  - À chaque vérification, Hydor appelle lui-même, sans modèle, l’un des outils du compte qui ne fait que consulter.
  - Il n’appelle jamais un outil qui envoie, modifie, supprime ou paie (voir [Surveiller un changement](/guide/tasks#watch-for-a-change)).
- La zone de recherche (Ctrl+K, ⌘K sur Mac) trouve vos comptes connectés et tous les services que vous pouvez connecter.

## Ajouter un service au catalogue

Tout le monde peut ajouter un service au catalogue, ou en corriger un, avec une pull request vers le dépôt d’Hydor sur GitHub. **L’ajouter au catalogue**, en bas d’Apps connectées, ouvre le guide correspondant.

1. Rédigez un petit fichier JSON pour le service dans le dossier `catalog/` du dépôt, comme le décrit le guide qui s’y trouve. Il contient :
   - le nom du service, une phrase simple sur ce qu’un agent peut en faire, sa catégorie, son icône et sa couleur, sa page d’accueil et sa documentation ;
   - son serveur (une adresse, ou une commande qui s’exécute ici) et sa façon de se connecter (rien, une connexion par navigateur, ou une clé) ;
   - les champs éventuels que les gens remplissent, et les étapes à suivre quand il faut plus qu’une connexion ou une clé.
2. Utilisez le serveur MCP du service lui-même, à son adresse documentée, quand il y en a un. Un programme qui s’exécute ici est le bienvenu quand il n’existe pas de tel serveur, ou pour ce que seul un serveur local peut faire, comme les fichiers de cet ordinateur.
3. Ne mettez aucune clé ni aucun jeton dans le fichier. Chacun saisit les siens, dans le coffre.
4. Lancez la vérification que décrit le guide. Elle teste le fichier au regard des règles et peut demander au serveur comment il répond.
5. Envoyez la pull request. Une fois fusionnée, tout le monde reçoit le service avec la prochaine mise à jour.

## Conserver les clés dans le coffre

Ouvrez [Apps → Clés](/apps/connected?tab=keys). Le coffre contient les clés d’API, les jetons et les mots de passe des connexions, que les agents utilisent sans les voir. Ils sont chiffrés sur cet ordinateur et ne sont plus jamais affichés, ni ici ni à un agent : seuls les derniers caractères restent visibles.

![Apps → Clés : chaque clé avec son indice masqué, sa note, les hôtes auxquels elle peut être envoyée, si les commandes peuvent l’utiliser et la date de sa dernière utilisation](images/connections-keys.webp)

Les agents les utilisent par l’intermédiaire des outils propres à Hydor : son outil de requêtes web, son navigateur et les commandes sur cet ordinateur lorsque vous l’autorisez. L’app insère elle-même la clé, et uniquement là où vous l’autorisez.

Chaque clé de la liste affiche :

- son nom et un indice masqué de la valeur (par exemple « …f3a9 ») ;
- sa note ;
- les hôtes auxquels elle peut être envoyée, et **dans les commandes** lorsque les commandes sur cet ordinateur peuvent l’utiliser (**Aucun hôte autorisé pour l’instant** si ni l’un ni l’autre) ;
- la date de sa dernière utilisation (« jamais utilisée » tant qu’elle ne l’a pas été), et celle de son ajout ou du dernier changement de sa valeur.

Tant qu’il n’y a aucune clé, la page indique que vous pouvez en ajouter une ici ou laisser un agent en demander une.

Les apps peuvent aussi avoir besoin de clés (celle d’un service météo, d’un fournisseur de cartes) : une app indique les clés dont elle a besoin, et vous donnez chacune d’elles sur sa page, sur la carte qui l’installe ou sur sa carte dans une session ([Lui donner les clés dont elle a besoin](/guide/apps#give-it-the-keys-it-needs)). Elles sont conservées ici, sous les noms que l’app leur donne, avec les hôtes qu’elle indique, et la note mentionne l’app.

### Ajouter une clé

1. Cliquez sur **Ajouter une clé**.
2. **Nom** : le nom sous lequel les agents l’appellent, par exemple WEATHER_API_KEY : majuscules, chiffres et tirets bas, de 2 à 64 caractères, en commençant par une lettre. Ce que vous saisissez est converti en un tel nom (« github token » devient GITHUB_TOKEN), et le champ l’indique.
3. **Valeur** : collez la clé. Elle doit tenir sur une seule ligne, sauf s’il s’agit d’un bloc qui commence par -----BEGIN (un certificat ou une clé privée).
4. **Hôtes auxquels elle peut être envoyée** : les adresses du service, séparées par des virgules, par exemple api.example.com (20 au maximum). La clé n’est envoyée qu’à ces hôtes et à leurs sous-domaines, en https. Tant que vous n’en ajoutez pas, les agents ne peuvent pas utiliser la clé.
5. **Les commandes sur cet ordinateur peuvent l’utiliser** (désactivé au départ) : activez cette option pour une clé dont un programme local a besoin, comme le mot de passe d’une base de données ou un jeton pour git. Voir [Les commandes qui utilisent une clé](/guide/connections#commands-that-use-a-key).
6. **Note** : à quoi sert la clé. Les agents voient cette note.
7. **Mode d’envoi** (facultatif) : par défaut, la clé est placée dans l’en-tête Authorization, après « Bearer ». Vous pouvez modifier :
   - l’**En-tête** (par exemple X-Api-Key) ;
   - ce qui se place **Avant la clé** (rien, pour les autres en-têtes) ;
   - ou l’envoyer plutôt **Ou comme paramètre de requête** (par exemple api_key).
8. Cliquez sur **Enregistrer**.

![La boîte de dialogue Ajouter une clé remplie avec une clé fictive : son nom, une valeur masquée, l’hôte, l’interrupteur des commandes et une note](images/connections-key-add.webp)

Un nom déjà présent dans le coffre est refusé : donnez plutôt une nouvelle valeur à cette clé.

### Quand vous collez une clé dans un message

Une clé collée dans un message resterait dans la conversation, où l’agent et le fournisseur de son modèle la lisent. Ainsi, quand vous en collez une dans une zone de message, un repère portant un nom prend sa place, comme `[GITHUB_TOKEN, not saved yet]`, et une ligne au-dessus de la zone demande quoi en faire :

- **Enregistrer dans le coffre** (ou **Tout enregistrer** s’il y en a plusieurs) : la clé y est conservée sous le nom affiché, que vous pouvez modifier au préalable. Le repère devient `[GITHUB_TOKEN, in the vault]`, et l’agent utilise la clé par ce nom sans la voir.
- **Coller tel quel** : la clé est finalement placée dans le message.
- **×** la retire.

Sous chaque clé, une case indique si **Les commandes sur cet ordinateur peuvent l’utiliser**, ainsi que les hôtes auxquels une clé connue peut être envoyée (un jeton GitHub : api.github.com et github.com). Vous pourrez les modifier plus tard avec le crayon dans **Apps → Clés**. Quand le coffre contient une autre clé portant ce nom, vous choisissez **La remplacer** ou **Garder les deux**.

Le message attend que vous ayez décidé. D’ici là, la clé se trouve uniquement dans la page ouverte : elle n’est pas dans le brouillon, et fermer la page l’efface.

La détection repère les clés de services connus (GitHub, OpenAI, Anthropic, Stripe, AWS, Google, Hugging Face, Slack et d’autres), les clés privées, les adresses contenant un mot de passe, et les lignes d’un fichier `.env` dont le nom indique qu’elles sont secrètes. Pour coller sans ce contrôle, appuyez sur Ctrl+Shift+V (⌘⇧V sur Mac). Il fonctionne sur la page de démarrage, dans une session, dans un message en attente et dans la réponse à une question. Les [sessions confidentielles](/guide/sessions#keep-a-session-confidential) et les comptes qui ne sont pas administrateurs n’ont pas ce contrôle, car ils ne peuvent pas utiliser le coffre.

### Donner une nouvelle valeur à une clé

Cliquez sur la flèche circulaire (**Nouvelle valeur**) à côté de la clé, collez la nouvelle valeur dans **Nouvelle valeur**, puis cliquez sur **La remplacer**. Les hôtes, la note et le mode d’envoi restent inchangés.

### Modifier les destinations d’une clé

Cliquez sur le crayon (**Hôtes, note et mode d’envoi**), modifiez les hôtes, l’autorisation pour les commandes, la note ou le mode d’envoi, puis cliquez sur **Enregistrer**. La valeur reste la même.

### Supprimer une clé

Cliquez sur la corbeille (**Supprimer**) et confirmez. Les agents ne peuvent plus utiliser la clé, et sa valeur est définitivement perdue. La question commence par nommer les apps qui l’utilisent, ainsi que les apps web qui conservent une valeur propre sous ce nom (la leur est conservée).

### Ce que les agents peuvent et ne peuvent pas faire avec une clé

Ce qu’un agent peut faire :

- Appeler un service avec elle, par son nom. L’app insère la clé dans la requête :
  - là où elle est configurée pour aller ;
  - ou là où l’agent écrit son nom entre doubles accolades (par exemple {{GITHUB_TOKEN}}) dans l’adresse, un en-tête ou le corps ;
  - ou comme nom d’utilisateur et mot de passe d’une connexion basique.
- La saisir, par son nom, dans la page de connexion d’un site depuis son navigateur : uniquement dans un champ d’une seule ligne, sur une page de l’un des hôtes de la clé, en https (ou sur cet ordinateur). Le champ affiche alors des points, et l’agent voit seulement qu’il a été rempli depuis le coffre.
- La donner à une commande sur cet ordinateur, lorsque vous avez activé **Les commandes sur cet ordinateur peuvent l’utiliser**, et seulement une fois que vous avez autorisé la commande (voir [Les commandes qui utilisent une clé](/guide/connections#commands-that-use-a-key)).
- Modifier, pour un seul appel, l’en-tête ou le paramètre de requête dans lequel la clé est placée.
- Voir les noms, les hôtes et les notes des clés.

Ce qu’il ne peut pas faire :

- Voir une valeur. Les réponses, les pages et ce qu’impriment les commandes reviennent avec la clé masquée.
- Envoyer une clé là où vous ne l’avez pas autorisé. Sur le web, une clé n’est envoyée qu’aux hôtes que vous avez autorisés et à leurs sous-domaines, uniquement en https, et jamais à cet ordinateur ni à son réseau local. Une redirection vers un hôte auquel la clé ne peut pas être envoyée n’est pas suivie.

Un mot de passe enregistré dont l’option **Les agents peuvent l’utiliser** est activée dans le panneau **Mots de passe** du navigateur apparaît ici sous la forme de deux clés, comme `LOGIN_SHOP_EXAMPLE_USERNAME` et `LOGIN_SHOP_EXAMPLE_PASSWORD`, pour ce site uniquement (voir [Mots de passe et clés d’accès](/guide/web#passwords-and-passkeys)). Désactiver l’option dans le panneau les supprime.

### Où est conservée la clé du coffre

Tout ce que contient le coffre (clés, connexions des comptes connectés, mots de passe enregistrés, signatures) est chiffré avec la clé du coffre. Dans l’app de bureau, cette clé est conservée dans le magasin de clés du système : le Trousseau de macOS, la protection propre à Windows pour votre compte, ou un trousseau GNOME ou KDE sous Linux.

L’app la transmet à son serveur sur cet ordinateur par un canal privé, jamais dans un fichier : une copie du dossier de données (une sauvegarde, un disque volé) n’ouvre donc rien sans votre compte sur cet ordinateur.

- **Son déplacement.** Au premier démarrage de l’app de bureau avec un magasin de clés, elle scelle le fichier de clé (vault.key) dans le magasin, le relit et le vérifie, et ne supprime le fichier qu’ensuite. Elle donne alors au coffre une nouvelle clé, qui n’a jamais été sur le disque.
  - Un serveur démarré sans l’app de bureau (sur un serveur, ou avec `hydor` dans un terminal) garde la clé dans vault.key, comme avant.
- **Pas automatiquement lorsqu’un serveur sans l’app utilise ce dossier de données.** Un tel serveur laisse une note dans le dossier de données. Pendant 30 jours après cette note, l’app laisse la clé dans son fichier, puisque ce serveur ne pourrait plus ouvrir le coffre.
  - Le panneau **Mots de passe** et les paramètres l’indiquent en une ligne, et vous pouvez toujours déplacer la clé à la main.
- **L’interrupteur** : [Paramètres → Navigateur → Mots de passe](/settings?s=browser&find=Passwords) → **Conserver la clé du coffre dans le magasin de clés du système**.
  - Désactivez-le pour remettre la clé dans vault.key (où d’autres programmes exécutés sous votre compte peuvent la lire), activez-le pour la déplacer dans le magasin.
  - Si un serveur sans l’app a utilisé le dossier récemment, la question indique d’abord qu’un tel serveur serait alors bloqué.
- **Une clé de récupération.** Une fois la clé dans le magasin, une barre au-dessus de la page Navigateur propose **Enregistrer une clé de récupération…** : un petit fichier texte, enregistré où vous le choisissez (un autre disque, un gestionnaire de mots de passe ; pas le dossier de données).
  - **Pas maintenant** écarte la proposition ; elle reste sous la liste du panneau **Mots de passe** et dans les paramètres (**Clé de récupération** → **Enregistrer…**).
  - Lorsque le coffre reçoit une nouvelle clé, l’ancienne clé de récupération ne l’ouvre plus, et la proposition revient.

**Lorsque le coffre est verrouillé.** Si le magasin de clés ne restitue pas la clé (un trousseau qui reste verrouillé, un nouvel ordinateur, un serveur démarré sans l’app après le déplacement de la clé), Hydor ne crée jamais de nouvelle clé de lui-même.

Le coffre reste verrouillé, et tout ce qui l’utilise en donne la raison en une ligne, avec la solution : l’appel d’un agent avec une clé, une commande avec une clé, la saisie d’une connexion dans le navigateur, les comptes connectés et le panneau **Mots de passe**.

Vous pouvez alors :

- Déverrouiller le trousseau et appuyer sur **Réessayer** (dans le panneau **Mots de passe** ou dans les paramètres).
- Appuyer sur **Utiliser une clé de récupération…** et choisir le fichier que vous avez enregistré.
- Ouvrir l’app de bureau, ou y désactiver l’interrupteur, pour un serveur démarré sans elle.
- Sur un ordinateur sans l’app, arrêter Hydor et exécuter `hydor vault recover` dans un terminal avec la clé de récupération (la commande la demande, ou lit le fichier : `hydor vault recover < "Hydor recovery key.txt"`), puis redémarrer Hydor.
- En dernier recours, **Repartir avec une nouvelle clé** : le coffre s’ouvre de nouveau, mais ce qu’il conservait avec l’ancienne clé ne peut plus être lu (clés des agents, connexions, mots de passe enregistrés, signatures ; le fichier scellé est mis de côté, pas supprimé).

## Lorsqu’un agent demande une clé

Les agents ont pour consigne de ne jamais vous demander de saisir un mot de passe, un jeton ou une clé dans la conversation. Lorsqu’une tâche nécessite une clé qui n’est pas enregistrée, l’agent affiche à la place une carte dans la conversation : **L’agent demande une clé**, avec le nom de la clé et la raison pour laquelle il en a besoin (souvent aussi où l’obtenir).

```mermaid
flowchart TD
  A[Une tâche nécessite une clé] --> B{Est-elle enregistrée dans le coffre ?}
  B -- Oui --> C[L’agent est invité à l’utiliser par son nom]
  B -- Non --> D[Une carte vous la demande]
  D --> E[Vous la collez et cliquez sur Enregistrer dans le coffre]
  D --> F[Vous cliquez sur Pas maintenant]
  E --> G[L’agent apprend que la clé est enregistrée, jamais ce qu’elle est]
  F --> H[L’agent apprend que vous préférez ne pas la donner, et continue sans elle]
  C --> I[Il appelle le service et l’app insère la clé]
  G --> I
```

![La carte qu’un agent affiche pour demander une clé : son nom, la raison pour laquelle elle est nécessaire, un champ masqué, les hôtes auxquels elle peut être envoyée et Enregistrer dans le coffre](images/connections-key-card.webp)

1. Collez la clé dans le champ.
2. Vérifiez **Envoyée uniquement à** : les hôtes que l’agent a suggérés. Modifiez-les si nécessaire. Sans hôte, les agents ne peuvent pas utiliser la clé.
3. Cliquez sur **Enregistrer dans le coffre**.

La clé va directement dans le coffre chiffré, jamais dans la conversation. La carte se transforme en une note indiquant que la clé est enregistrée, et l’agent reçoit un message lui disant qu’elle est là (jamais ce qu’elle est), afin qu’il puisse continuer.

- **Pas maintenant** refuse. L’agent apprend que vous préférez ne pas la donner pour l’instant, et qu’il doit continuer sans elle ou indiquer ce qui pourrait fonctionner d’autre. La carte indique alors que vous ne l’avez pas donnée, avec **La saisir finalement** au cas où vous changeriez d’avis.
- Tant qu’une carte est en attente, elle apparaît aussi dans la [Boîte de réception](/guide/inbox) sous la forme « Demande une clé » avec le nom de la clé. **Ouvrir** vous mène à la session.
- Si une clé portant ce nom est déjà dans le coffre, l’agent est invité à l’utiliser, et la carte indique seulement qu’elle est dans le coffre. Lorsqu’une clé enregistrée a cessé de fonctionner, l’agent peut la redemander : le champ indique alors qu’elle remplace celle qui est enregistrée.
- Lorsque l’agent a besoin de la clé dans des commandes sur cet ordinateur, la carte comporte aussi **Les commandes sur cet ordinateur peuvent l’utiliser**, activé au départ.
  - Désactivez-le si vous préférez ; l’agent peut toujours utiliser la clé sur ses hôtes.
  - Pour une clé déjà enregistrée, la carte indique **L’agent demande à utiliser une clé dans des commandes** : laissez le champ vide pour conserver la valeur, puis cliquez sur **Enregistrer dans le coffre**.

### Une connexion en plusieurs champs

Pour se connecter à un site ou à un service, un agent demande tout en une fois : **L’agent demande une connexion**, avec un champ pour chaque élément, par exemple une adresse e-mail et un mot de passe, ou l’adresse, l’utilisateur et le mot de passe d’une base de données. Les mots de passe et les autres secrets sont masqués pendant la saisie ; l’œil les affiche.

1. Remplissez les champs. Un champ marqué **facultatif** peut rester vide.
2. Vérifiez **Envoyée uniquement à** : les hôtes pour lesquels la connexion est prévue.
3. Cliquez sur **Enregistrer dans le coffre**.

Chaque secret va dans le coffre sous la forme d’une clé distincte, nommée d’après la connexion (un mot de passe Voltaro devient VOLTARO_PASSWORD). Un champ marqué **L’agent voit celle-ci** est une information qui n’est pas secrète, comme l’adresse d’un serveur : l’agent reçoit ce que vous saisissez, et cela n’est pas conservé dans le coffre.

Un champ que le coffre possède déjà l’indique : laissez-le vide pour conserver ce qui est enregistré. Une fois enregistrée, la carte liste les clés, et l’agent peut se connecter avec elles dans son navigateur, sur ces hôtes uniquement, sans les voir.

### Plusieurs clés sur une carte, avec la façon de les obtenir

Lorsqu’une tâche nécessite plus d’une clé, ou que l’agent peut vous expliquer comment en obtenir une, il les réunit sur une seule carte : un onglet pour chacune (sur un téléphone, une ligne qui s’ouvre). Chacun indique qui fournit la clé et pourquoi elle est nécessaire, énumère **Comment l’obtenir** en quelques étapes numérotées, renvoie vers la page du fournisseur (elle s’ouvre dans un nouvel onglet) et contient ses champs.

1. Suivez les étapes et collez chaque valeur dans son champ. Elle est masquée pendant la saisie ; l’œil l’affiche. La ligne sous un champ indique à quoi ressemble une valeur correcte, et prévient quand ce que vous avez collé n’en est manifestement pas une (sans jamais vous bloquer).
2. Cliquez sur **Enregistrer** dans cet onglet, ou sur **Ignorer pour l’instant** lorsque c’est proposé.
3. Passez à la suivante. Les marques sur les onglets indiquent ce qui est enregistré, ignoré ou encore à faire, et le coin les compte.

- Une clé que le coffre possède déjà n’est jamais affichée : choisissez **Utiliser celle enregistrée le** (la date) ou **Remplacer**.
- L’agent est prévenu une fois que toutes les clés nécessaires sont enregistrées, ou lorsque vous appuyez sur **Fermer sans le reste** : pour chacune, qu’elle soit enregistrée, ignorée ou restante, et rien de sa valeur. Il est aussi prévenu d’une clé facultative que vous ajoutez ensuite.
- Pour une app qui s’exécute dans Hydor, les paiements n’acceptent qu’une clé de test (elle commence par sk_test_) : une clé de production y est refusée.
- Pour une app web, la carte avertit lorsque vous collez manifestement autre chose (une clé publiable là où la clé secrète est attendue).
- Un champ marqué **L’agent voit celle-ci** est transmis à l’agent tel que vous l’avez saisi, comme sur la carte d’une connexion.

## Commandes qui utilisent une clé

Certaines tâches exigent un mot de passe ou un jeton dans un programme sur cet ordinateur : envoyer vers GitHub avec un jeton, lire une base de données avec son mot de passe, un script qui appelle un service. Pour cela, les agents disposent d’un outil qui exécute une commande avec des clés du coffre dans son environnement, chacune sous son propre nom. Ce que la commande affiche revient à l’agent avec les clés masquées.

- Seules les clés pour lesquelles **Les commandes sur cet ordinateur peuvent l’utiliser** est activé peuvent être transmises à une commande. Activez-le dans la boîte de dialogue du crayon de la clé, ou sur la carte quand un agent le demande.
- Avant l’exécution d’une telle commande, une carte l’affiche : **Exécuter une commande avec** les noms des clés, puis la commande, avec son objectif.
  - **Autoriser** l’exécute une seule fois.
  - **Autoriser pour cette session** permet aussi aux commandes suivantes de cette session avec les mêmes clés de s’exécuter sans demander, jusqu’au redémarrage de l’app.
  - **Ne pas** l’arrête, et vous pouvez indiquer à l’agent quoi faire à la place.
- Une session en accès complet exécute ces commandes sans demander, comme ses autres commandes. En mode Planifier, aucune ne s’exécute.
- Une commande peut faire tout ce qu’un programme peut faire, y compris envoyer la clé ailleurs : n’autorisez que des commandes que vous comprenez, et n’activez cette option que pour les clés dont un programme d’ici a besoin.
- Une commande s’arrête au bout de deux minutes, sauf si l’agent lui accorde plus de temps (jusqu’à dix).

## Remplir un formulaire demandé par un service

Certains services ont besoin de quelque chose de votre part en cours de tâche : une date, un choix, un oui ou un non, ou une page à ouvrir. Quel que soit l’agent au travail, la demande s’affiche sous forme de carte dans la session, à côté des approbations de l’agent, et dans la [Boîte de réception](/guide/inbox). Le titre de la carte indique ce que veut le service :

- **… vous demande de remplir un formulaire** : le message du service, puis ses champs, sous forme de formulaire. Cliquez sur **Envoyer**.
  - Les champs peuvent être des zones de texte, des textes plus longs, des nombres, des dates, un interrupteur pour oui ou non, et des pastilles ou une liste à choix (des pastilles où vous pouvez en choisir plusieurs, quand le service en accepte plus d’une).
  - Les champs vides qui sont requis (« Obligatoire ») et les nombres qui n’en sont pas sont signalés avant tout envoi.
  - Une réponse que le service ne peut pas accepter (trop longue, pas une adresse e-mail, pas assez de choix) est refusée avec ce qu’il faut corriger, et la carte reste affichée.
- **… vous demande d’ouvrir une page** : un lien. **L’ouvrir** ouvre la page dans un nouvel onglet (pour approuver quelque chose ou s’y connecter) et indique au service que vous l’avez fait.
- **… demande l’autorisation de continuer** : un simple oui ou non. **Autoriser** vaut pour oui.

**Décliner** vaut pour non. **Pas maintenant** annule pour cette fois. La carte d’un service attend jusqu’à une heure ; si le tour de l’agent se termine avant, la demande est annulée. Les serveurs MCP que vous configurez pour Codex demandent par le même type de carte.

## Configurer des serveurs MCP pour Claude Code, Codex et Custom

Ouvrez [Paramètres → Agents → Serveurs MCP](/settings?s=mcp). Ce sont des serveurs d’outils que vous configurez vous-même, pour des outils que le catalogue n’a pas ou des serveurs que vous exploitez vous-même. Ceux de Claude Code et de Codex sont conservés dans leurs propres paramètres ; ceux de Custom sont conservés par Hydor, vous pouvez donc les ajouter sans aucun des deux programmes configuré. Custom, l’agent propre à l’app, les utilise tous (voir [Custom](/guide/custom)). Les nouvelles sessions les chargent ; les sessions déjà en cours prennent en compte les changements à leur redémarrage.

![Paramètres → Serveurs MCP : les groupes Claude Code et Custom, la pastille Dossier, Ajouter le serveur et Vérifier les connexions, avec deux serveurs de Custom](images/connections-mcp.webp)

La page liste les serveurs en trois groupes, **Claude Code**, **Codex** et **Custom**, et **Ajouter le serveur** se trouve à côté du titre de la page. Un groupe Claude Code ou Codex qui n’est pas configuré et n’a aucun serveur est omis. La pastille **Dossier** en haut choisit le dossier dont vous voyez les serveurs, car Claude Code peut conserver des serveurs pour un seul dossier comme pour tous. Le (i) à côté du nom de chaque groupe indique quand les changements prennent effet.

Chaque serveur affiche :

- son nom et son type : **Commande** (un programme que cette machine exécute), ou **HTTP** ou **SSE** (un serveur à une adresse ; SSE est l’ancien type) ;
- pour Claude Code, où il s’applique : **Tous les dossiers**, **Ce dossier, vous seul** ou **Ce dossier, partagé** ;
- **Désactivé**, pour un serveur Codex désactivé dans les propres paramètres de Codex ;
- dans le groupe **Custom**, **Depuis Claude Code**, **Depuis Codex** ou **Depuis .mcp.json** pour un serveur que Custom lit à cet endroit, et **Connecté** ou **Se reconnecter** pour un serveur qui se connecte dans le navigateur ;
- sa commande ou son adresse, et les noms de ses variables d’environnement, de ses en-têtes ou de sa variable de jeton Bearer. Leurs valeurs restent sur le serveur et ne sont jamais affichées ;
- après une vérification, l’état du serveur (un badge à la fin de sa ligne).

### Ajouter un serveur

Cliquez sur [Ajouter le serveur](/settings?s=mcp&find=Add%20server). La boîte de dialogue **Ajouter un serveur MCP** demande :

- **Ajouter à** : Claude Code, Codex, Custom, ou plusieurs d’entre eux.
  - Au départ, c’est Claude Code et Codex là où ils sont configurés, sinon Custom. Un programme qui n’est pas configuré ne peut pas être choisi, et la boîte de dialogue en donne la raison.
  - Custom utilise aussi les serveurs de Claude Code et de Codex : ajoutez donc à Custom un serveur que lui seul doit avoir, ou si vous n’avez aucun des deux programmes.
- **Nom** : lettres, chiffres, points, tirets ou tirets bas, 64 au plus, en commençant par une lettre ou un chiffre. Les agents présentent ses outils sous la forme du nom, une barre oblique et l’outil.
- **Saisir** : **Commande**, **HTTP** ou **SSE**. Codex ne prend pas en charge SSE, donc choisir SSE exclut Codex.
- Pour une commande :
  - **Commande** : la ligne de commande complète, comme `npx -y @modelcontextprotocol/server-github`. Elle s’exécute sur cette machine au démarrage d’une session. Mettez entre guillemets les arguments qui contiennent des espaces. Un ~ au début d’un argument désigne votre dossier personnel.
  - **Environnement** : un CLÉ=valeur par ligne (les lignes qui commencent par # sont ignorées). Les valeurs sont écrites dans les fichiers de configuration des agents (pour Custom, un fichier que Hydor conserve sur cet ordinateur) et ne sont plus jamais affichées ici.
- Pour HTTP ou SSE :
  - **URL** : l’adresse du serveur, commençant par http:// ou https://.
  - **En-têtes** (pour Claude Code et Custom) : un « Nom : valeur » par ligne, pour les serveurs qui acceptent une clé d’API. Les serveurs qui utilisent une connexion dans le navigateur (OAuth) n’en ont pas besoin : connectez-vous depuis la liste après l’ajout.
  - **Variable du jeton Bearer** (pour Codex, facultatif) : le nom d’une variable d’environnement dont la valeur est envoyée par Codex comme jeton Bearer.
- **Où Claude Code l’utilise** (**Où il est utilisé** quand seul Claude Code est choisi) :

| Choix | Qui obtient le serveur |
| --- | --- |
| **Tous les dossiers** | Toutes les sessions Claude Code sur cette machine. C’est le choix par défaut. |
| **Ce dossier** | Uniquement les sessions du dossier choisi en haut, conservé dans vos propres paramètres Claude Code. |
| **.mcp.json partagé** | Enregistré dans un fichier .mcp.json de ce dossier, de sorte que toutes les personnes qui travaillent dans le dépôt l’obtiennent. |

Les serveurs de Codex et de Custom s’appliquent toujours à tous les dossiers.

Cliquez sur **Ajouter le serveur** dans la boîte de dialogue. Hydor l’ajoute à Claude Code et à Codex via la commande propre à chaque programme, afin que leurs paramètres restent conformes à ce qu’ils attendent, et conserve lui-même ceux de Custom.

Si un agent refuse, la boîte de dialogue indique que le serveur n’a pas été ajouté, avec ce que l’agent a répondu. Corrigez ce qui ne va pas et cliquez de nouveau sur **Ajouter le serveur** : seuls les agents qui ont échoué sont réessayés. Un serveur portant le même nom qu’un serveur que Custom lit déjà depuis Claude Code ou Codex remplace celui-ci pour Custom.

Pour modifier l’un des serveurs de Custom, ouvrez son menu **⋯** et choisissez **Modifier**. Les variables et les en-têtes sont listés avec des valeurs vides : laissez-en un vide pour conserver la valeur enregistrée, ou supprimez sa ligne pour le retirer. Si vous changez la commande, ou le site de l’adresse, saisissez de nouveau les valeurs.

### Vérifier quels serveurs se connectent

[Vérifier les connexions](/settings?s=mcp&find=Check%20connections), à la fin du titre d’un groupe, démarre chaque serveur comme le ferait une nouvelle session et montre le résultat de chacun. Dans le groupe **Custom**, cela vérifie tout ce que Custom charge : les serveurs qu’il lit depuis Claude Code, Codex et le .mcp.json du dossier y sont donc aussi listés après une vérification.

| Message | Signification |
| --- | --- |
| **Connecté** | Il fonctionne, avec son nombre d’outils. |
| **Connexion requise** | Pour Custom, un serveur qui demande une connexion dans le navigateur (OAuth). |
| **Se reconnecter** | Pour Custom, une connexion a pris fin et n’a pas pu être renouvelée. |
| **Connexion en cours** | Il n’a pas encore répondu. |
| **Échec** | Il n’a pas fonctionné, avec la raison (« Le serveur n’a pas démarré ou n’a pas répondu. » s’il n’y en a pas). |
| **Désactivé** | Il est désactivé. |

Aucun modèle n’est utilisé. Cela peut prendre une à deux minutes. Pour Claude Code, la vérification s’exécute dans le dossier choisi en haut, de sorte que les serveurs propres à ce dossier comptent.

### Se connecter à un serveur

Un serveur à une adresse qui se connecte avec OAuth demande une connexion une seule fois.

Pour **Claude Code** et **Codex**, cliquez sur **Se connecter** (affiché quand une vérification indique qu’une connexion est requise), ou ouvrez le menu **⋯** du serveur et choisissez **Se connecter (OAuth) dans un terminal**. Un terminal s’ouvre dans l’app et exécute la connexion propre au programme pour ce serveur : suivez ses étapes.

Avec plusieurs comptes Claude Code, les sessions d’un compte que vous avez ajouté obtiennent aussi les serveurs que vous avez ajoutés à Claude Code (pour tous les dossiers et pour le dossier de la session). Mais un serveur auquel vous vous connectez dans le navigateur demande cette connexion pour chaque compte.

Pour **Custom** (serveurs HTTP, les siens et ceux qu’il lit depuis les programmes), cliquez sur **Se connecter**, puis sur **Se connecter** dans la boîte de dialogue. Vous vous connectez sur la page propre au service, dans une petite fenêtre (un téléphone reste dans son onglet), comme le font les [comptes connectés](#services-you-sign-in-to-in-the-browser).

- La plupart des serveurs laissent Hydor s’enregistrer tout seul. Quand l’un ne le permet pas, la boîte de dialogue demande un identifiant client que vous créez dans les paramètres développeur du service, et affiche l’adresse de rappel à lui donner.
- Les jetons sont conservés chiffrés dans le coffre, envoyés uniquement à ce serveur, et renouvelés automatiquement : Custom ne les voit donc jamais.
- **Se reconnecter** n’apparaît que lorsque le renouvellement échoue. **Se déconnecter**, dans le menu **⋯**, fait oublier la connexion.

### Retirer un serveur

Ouvrez le menu **⋯** du serveur, choisissez **Retirer**, et confirmez avec **Retirer**. L’agent cesse de le charger. Les sessions déjà en cours le gardent jusqu’à leur redémarrage. Retirer l’un des serveurs de Custom fait aussi oublier sa connexion, si aucun autre serveur n’utilise cette adresse.

## Ajouter des plugins à Claude Code

Claude Code a ses propres plugins : des extensions qui regroupent des compétences, des commandes, des agents, des hooks et des serveurs MCP, issues de places de marché (des catalogues de plugins, conservés dans un dépôt GitHub, un autre dépôt git ou un dossier). Ils fonctionnent uniquement pour Claude Code. Ils se trouvent dans l’onglet **Claude Code** de [Paramètres → Agents → Plugins](/settings?s=plugins&find=Claude%20Code) ; les plugins propres à Codex se trouvent dans son onglet **Codex**. Les plugins pour tous les agents se trouvent dans l’onglet **Tous les agents** : voir [Plugins](/guide/plugins).

### Plugins installés

**Installée** liste les plugins de Claude Code sur cette machine. Les nouvelles sessions Claude Code les chargent. Chacun affiche son nom, sa place de marché, sa version et ce qu’il fait.

- L’interrupteur désactive ou active un plugin sans le retirer.
- Son menu **⋯** propose **Désinstaller**, après confirmation. Les nouvelles sessions Claude Code cessent de charger ses compétences, ses commandes et ses serveurs.

### Trouver et installer un plugin

**Parcourir** liste tous les plugins que vous pouvez installer depuis vos places de marché, les plus installés en premier, avec le nombre d’installations de chacun. **Rechercher des plugins** réduit la liste. Elle en affiche 40 à la fois : **Afficher plus** en ajoute 40 de plus.

Cliquez sur **Installer** et confirmez. Le plugin s’installe pour toutes les sessions Claude Code. Les plugins peuvent ajouter des hooks et des serveurs qui exécutent des commandes sur cette machine : n’installez donc que des plugins de confiance.

Hydor demande à Claude Code la liste des plugins au plus toutes les 10 minutes, et de nouveau après chaque changement. La première fois peut prendre un moment.

### Places de marché des plugins

**Places de marché** liste les catalogues à partir desquels Claude Code installe des plugins.

- Pour en ajouter une, cliquez sur **Ajouter** dans le titre du groupe, saisissez dans la boîte de dialogue un propriétaire/dépôt GitHub, une URL git ou un dossier, puis cliquez sur **Ajouter**.
- Pour en retirer une, cliquez sur la corbeille de sa ligne et confirmez. Les plugins installés depuis celle-ci sont aussi désinstallés.

## Demander à un agent

Les agents peuvent faire tout cela pour vous, avec votre accord sur une carte. Ils ne saisissent jamais la valeur d’une clé dans l’app : pour une clé ou une connexion, ils affichent la carte où vous la saisissez.

- « Teste ma connexion à Unity et lis les dernières erreurs de la console. »
- « Quels comptes sont connectés ? Teste Notion et dis-moi si ça fonctionne. »
- « Trouve les e-mails non lus de cette semaine de mon propriétaire et résume-les. »
- « Rédige une réponse au dernier e-mail d’Anna disant que je peux la rencontrer jeudi, et enregistre-la dans mes Brouillons. »
- « Enregistre dans ce dossier les pièces jointes des factures que j’ai reçues ce mois-ci. »
- « Connecte Context7 pour que les agents puissent consulter la documentation des bibliothèques. »
- « Aide-moi à connecter Slack. » (il vous envoie à la page de Slack, où se trouvent les étapes)
- « Désactive Gmail pour toutes les sessions, mais garde-le activé dans celle-ci. »
- « Montre-moi les outils de Notion et désactive ceux qui suppriment des pages. »
- « Mets les outils de Gmail qui envoient ou suppriment sur Demander d’abord, et laisse les autres activés. »
- « Laissez un sous-agent utiliser uniquement la recherche de courriels pendant 15 minutes, puis retirez-lui l’accès. »
- « Ajoute un serveur MCP pour Claude Code et Codex qui exécute npx -y @modelcontextprotocol/server-memory, puis vérifie qu’il se connecte. »
- « Ajoute à Custom le serveur MCP HTTP à l’adresse https://mcp.example.com/mcp, et dis-moi quand je dois appuyer sur Se connecter. »
- « Montre-moi les plugins Claude Code les plus installés, puis installe celui que je choisis. »
- « Connecte-toi à mon compte Voltaro et télécharge les factures de cette année dans ce dossier. » (La première fois, il demande la connexion sur une carte.)
- « Envoie cette branche vers GitHub avec le jeton du coffre. »
- « Demande-moi les clés dont ma boutique a besoin, toutes sur une seule carte, et explique-moi comment obtenir chacune. »
- « Mon coffre indique qu’il est verrouillé. Que puis-je faire ? » (il vous lit la ligne et les solutions ; les appliquer vous revient, dans **Paramètres → Navigateur → Mots de passe**)
- « Utilise ma connexion enregistrée pour le site de la bibliothèque afin de renouveler mes livres. » (seulement une fois **Les agents peuvent l’utiliser** activé pour elle dans le panneau **Mots de passe**)
