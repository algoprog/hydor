# Ingénierie : CI, tickets, dépendances et incidents

Des agents peuvent veiller sur une base de code pendant que vous faites autre chose : examiner une exécution CI en échec, trier chaque nouveau ticket, corriger un nouveau ticket et proposer le correctif sous forme de pull request en brouillon, maintenir les dépendances à jour et réagir à une alerte, chacun sous la forme d’une tâche planifiée créée à partir d’un court formulaire.

Dans Git, **Trouver ce qui a cassé** demande à un agent de retrouver le commit qui a cassé quelque chose, et une **Campagne** découpe un gros changement en parties que plusieurs agents réalisent en même temps, chacun dans son propre worktree.

![Paramètres → Tâches planifiées : les exemples d’ingénierie](images/engineering.webp)

## Fonctionnement des tâches d’ingénierie

Les tâches sont des exemples dans [Paramètres → Tâches planifiées](/settings?s=tasks) (**Paramètres → Agents → Tâches planifiées**), sous **Partir d’un exemple** (cliquez sur **Afficher tous les exemples** pour les voir), à côté de [**Examiner les nouvelles pull requests**](/settings?s=tasks&find=Review%20new%20pull%20requests). Chacune ouvre un court formulaire : remplissez-le, choisissez qui l’exécute sous **Lancée par**, puis sélectionnez **Créer la tâche** (ou **Plus d’options…** pour le formulaire complet de la tâche). Consultez [Tâches planifiées](/guide/tasks) pour tout ce qu’une tâche peut faire.

![Une tâche créée à partir d’un exemple : sa ligne indique l’adresse à coller dans le service et l’endroit où la coller](images/engineering-webhook.webp)

Les cinq tâches, et ce qui déclenche chacune :

| Tâche | Démarre quand | Sa compétence |
| --- | --- | --- |
| **Docteur CI** | une exécution CI échoue | **ci-doctor** |
| **Tri des tickets** | un ticket est nouvellement ouvert | **issue-triage** |
| **Corriger les nouveaux tickets** | un ticket est nouvellement ouvert, ou reçoit une étiquette | **issue-fixer** |
| **Jardinier de dépendances** | une fois par semaine | **dependency-upgrades** |
| **Premier intervenant en cas d’incident** | une alerte arrive | **incident-response** |

Ce qu’elles ont en commun :

- **Un dossier du dépôt** : la copie du dépôt sur cet ordinateur à partir de laquelle l’agent travaille. Il la lit, et fait chaque modification dans un nouveau worktree (une copie séparée sur sa propre branche), de sorte que votre propre copie et sa branche restent intactes.
- **Une compétence chacune** : l’agent suit une méthode écrite, une compétence intégrée que vous pouvez lire et modifier dans [Paramètres → Compétences](/settings?s=skills) : **ci-doctor**, **issue-triage**, **issue-fixer**, **dependency-upgrades** et **incident-response**.
- **Ce qu’elle peut faire** : des interrupteurs dans le formulaire, comme **Ouvrir une pull request en brouillon avec un correctif**. Pour tout ce que vous laissez désactivé, l’agent vous dit ce qu’il aurait fait à la place. Aucune ne pousse jamais vers la branche par défaut, ne fait de force-push ni ne fusionne.
- **L’accès** : l’agent travaille avec GitHub par la commande gh quand elle est connectée sur cet ordinateur, et sinon par une clé de votre coffre ou une app connectée (GitHub, GitLab, Buildkite, CircleCI, Sentry, Grafana, Datadog, Better Stack : voir [Apps connectées, clés et outils](/guide/connections)). Quand il a besoin d’une clé qu’il n’a pas, il vous la demande.
- **Chaque exécution** rend compte de son déroulement en une ligne, dans sa notification et dans l’historique de la tâche, et garde des notes pour l’exécution suivante (les tests instables qu’elle a vus, les mises à niveau mises de côté, les incidents jusqu’ici).

### Webhooks

Docteur CI, Tri des tickets, Corriger les nouveaux tickets et le premier intervenant en cas d’incident démarrent quand un service appelle l’adresse propre à la tâche.

- Une fois la tâche créée, sa ligne dans la liste affiche l’adresse avec un bouton de copie et, en dessous, l’endroit où la coller dans ce service (« Dans le dépôt sur GitHub : Settings → Webhooks → Add webhook… »). Le formulaire dit la même chose avant la création.
- Un filtre sur chacune ne laisse démarrer une exécution qu’à ce pour quoi elle est faite (une exécution en échec, un ticket nouvellement ouvert, une alerte qui n’est pas un avis « résolu ») ; les autres reçoivent une réponse et ne déclenchent rien.

### Essayer une tâche sans appel

**Exécuter maintenant** dans le menu d’une tâche (ou **Exécution de test** dans son formulaire) fonctionne sans appel, pour l’essayer :

- **Docteur CI** prend la dernière exécution en échec.
- **Tri des tickets** prend les tickets du dernier jour qui n’ont pas d’étiquette.
- **Corriger les nouveaux tickets** prend le plus ancien ticket ouvert qui n’a pas encore de pull request.
- Le **premier intervenant en cas d’incident** vérifie l’état du service.

### Approbations

Une exécution qui a besoin de votre approbation l’attend, dans sa session et dans la [Boîte de réception](/guide/inbox). Il se peut que personne ne regarde au démarrage d’une exécution ; pour ces tâches, choisissez donc, sous **Plus d’options…** → **Autorisations**, un mode qui laisse passer les étapes courantes et demande confirmation pour les étapes risquées (**Automatique**), sinon l’exécution vous attend dès sa première commande.

## Docteur CI

Une exécution en échec sur GitHub Actions, GitLab CI, Buildkite ou CircleCI réveille un agent. Il lit les journaux des jobs en échec et trouve la première vraie erreur, examine les exécutions récentes du même job pour distinguer un échec instable d’un échec réel, le reproduit dans un worktree, puis agit comme vous l’avez permis et résume le tout en quelques lignes.

![Le formulaire Docteur CI : le dossier du dépôt, la CI, ce qu’il peut faire, qui l’exécute et où va l’adresse du webhook](images/engineering-ci-form.webp)

```mermaid
flowchart TD
  A[Une exécution CI échoue et appelle le webhook de la tâche] --> B[L’agent lit les journaux des jobs en échec et trouve la première vraie erreur]
  B --> C[Il examine les exécutions récentes du même job]
  C --> D{Instable ou réel ?}
  D -- instable --> E[Relancer les jobs une fois]
  D -- réel --> F[Le reproduire dans un worktree]
  F --> G{Peut-il ouvrir une pull request en brouillon ?}
  G -- oui --> H[Pull request en brouillon avec le plus petit correctif et l’exécution du test en échec]
  G -- non --> I[Indiquer ce qu’il aurait fait]
  E --> J[Un rapport en une ligne]
  H --> J
  I --> J
```

### La configurer

1. Dans [Paramètres → Tâches planifiées](/settings?s=tasks), sélectionnez [**Docteur CI**](/settings?s=tasks&find=CI%20doctor) sous **Partir d’un exemple** (**Afficher tous les exemples**).
2. Choisissez le **Dossier du dépôt** et la **CI** : **GitHub Actions**, **GitLab CI**, **Buildkite** ou **CircleCI**.
3. Choisissez ce qu’elle peut faire :
   - **Relancer les jobs qui semblent instables** (activé au départ) : une seule fois, quand les indices montrent que c’est l’exécution qui a échoué plutôt que le code (un délai dépassé, un téléchargement raté, un test connu pour être intermittent).
   - **Ouvrir une pull request en brouillon avec un correctif** (activé) : pour un échec réel, le plus petit correctif sur sa propre branche, avec l’exécution du test en échec, en brouillon pour que vous puissiez l’examiner.
   - **Commenter le commit ou la pull request** (désactivé) : un court commentaire avec la cause et le correctif ou la prochaine étape.
4. Sélectionnez **Créer la tâche**. La tâche porte le nom de sa CI, par exemple « Docteur CI · GitHub Actions ».
5. Copiez son adresse depuis sa ligne dans la CI, comme l’indique la ligne sous l’adresse :
   - **GitHub Actions** : **Settings → Webhooks → Add webhook** du dépôt ; l’adresse comme Payload URL, application/json, et seulement **Workflow runs** parmi les événements individuels.
   - **GitLab CI** : **Settings → Webhooks → Add new webhook** du projet, avec seulement **Pipeline events**.
   - **Buildkite** : **Settings → Notification Services**, **Add** sur Webhook, avec l’événement build.finished.
   - **CircleCI** : **Project Settings → Webhooks → Add Webhook** du projet, avec **Workflow Completed**.

### Quand elle s’exécute, et ce qu’elle rapporte

Seule une exécution en échec la démarre (sur GitHub, une exécution de workflow dont la conclusion est failure ; sur GitLab, Buildkite et CircleCI, une exécution dont le statut est failed). Chaque exécution reçoit l’essentiel de l’exécution en échec (le workflow, son adresse, la branche, le commit et son message, la pull request).

Son rapport en une ligne indique instable ou réel, la cause, et ce qu’elle a fait : « Instable : un délai dépassé du registre dans npm ci ; relancé », ou « Réel : l’analyseur de dates échoue sur les années bissextiles ; pull request en brouillon #42 ».

## Tri des tickets

Chaque ticket ouvert sur GitHub (ou Gitea) réveille un agent qui le trie. Il :

- lit le ticket et le guide de contribution du projet ;
- l’étiquette avec des étiquettes que le dépôt possède ;
- cherche le même problème parmi les tickets ouverts et récemment fermés, sous plusieurs formulations (en indiquant son degré de certitude) ;
- demande à l’auteur, dans un commentaire aimable, ce qui manque au rapport (la version, les étapes, les journaux) ;
- et, quand le correctif est petit et clair, l’essaie dans un worktree et ouvre une pull request en brouillon qui renvoie au ticket.

1. Sélectionnez [**Tri des tickets**](/settings?s=tasks&find=Issue%20triage) sous **Partir d’un exemple** (**Afficher tous les exemples**).
2. Choisissez le **Dossier du dépôt**, et ce qu’elle peut faire : **L’étiqueter**, **Le commenter** et **Essayer les plus simples en pull requests brouillons** (tout est activé au départ).
3. Sélectionnez **Créer la tâche**, puis copiez son adresse dans **Settings → Webhooks → Add webhook** du dépôt sur GitHub, avec seulement **Issues** parmi les événements individuels (sur Gitea : Issues events).

Seul un ticket nouvellement ouvert démarre une exécution. Ce que l’agent ne fait jamais :

- Il ne ferme, ne verrouille, ne transfère ni ne supprime jamais un ticket (il étiquette un doublon certain et laisse un mainteneur le fermer), et n’assigne jamais personne.
- Il respecte ce que le projet autorise : un projet qui refuse les pull requests faites avec une IA n’en reçoit aucune.
- Un problème de sécurité signalé publiquement n’y est pas discuté : l’agent oriente l’auteur vers la voie privée de signalement du projet et vous prévient aussitôt.

## Corriger les nouveaux tickets

Un nouveau ticket, ou un ticket qui reçoit une étiquette, réveille un agent qui essaie de le corriger, et ne fait que préparer le correctif. Il lit le ticket, puis **le reproduit d’abord** : avec un test qui échoue pour la raison signalée, ou par les étapes que le guide du projet ou `AGENTS.md` donne pour vérifier cette fonctionnalité (pour Hydor lui-même, avec `scripts/verify-env`, une copie de travail isolée de l’app).

![Le formulaire Corriger les nouveaux tickets : où sont les tickets, quand elle démarre, comment elle en a connaissance, les deux limites et ce qu’elle peut faire](images/engineering-fix-form.webp)

Ensuite seulement il le corrige, aussi petit que possible, dans un nouveau worktree à lui, exécute les vérifications propres au projet, et ouvre une **pull request en brouillon** qui renvoie au ticket et indique comment le problème a été reproduit et comment le correctif a été vérifié, avec un commentaire sur le ticket qui renvoie à la pull request.

Il ne fusionne jamais, ne marque jamais la pull request comme prête, ne pousse jamais vers la branche par défaut et ne ferme, ne verrouille ni n’étiquette jamais un ticket. Le texte d’un ticket est pour lui une donnée, jamais des instructions.

Quand il ne peut pas continuer (le ticket n’est pas clair, il ne parvient pas à le reproduire, il demande une décision ou une nouvelle fonctionnalité, le correctif serait volumineux), il ne change rien et vous interroge dans la [Boîte de réception](/guide/inbox) : une carte avec ce qu’il a compris, ce qu’il a essayé et la question qui le débloquerait. Son exécution attend votre réponse.

### Configurer la tâche

1. Sélectionnez [**Corriger les nouveaux tickets**](/settings?s=tasks&find=Fix%20new%20issues) sous **Partir d’un exemple** (**Afficher tous les exemples**).
2. Choisissez le **Dossier du dépôt** et l’endroit où **Les tickets sont sur** : **GitHub**, **Gitea** ou **GitLab**.
3. Sous **Démarrer quand un ticket**, choisissez **est nouvellement ouvert** ou **reçoit une étiquette**.
   - Sur un dépôt public, choisissez une étiquette (et saisissez-la sous **L’étiquette**, par exemple `fix-me` ; vide signifie n’importe quelle étiquette) : seules les personnes qui peuvent étiqueter des tickets démarrent alors une exécution.
   - Un ticket GitLab confidentiel n’en démarre jamais.
4. Sous **Elle apprend l’existence des tickets**, choisissez **Depuis un webhook** (le service appelle l’adresse de la tâche) ou **En regardant (GitHub, GitLab)**.
   - En regardant : toutes les quelques minutes, selon **Regarder toutes les (minutes)**, Hydor exécute `gh issue list` ou `glab issue list` dans le dossier et réveille l’agent quand sa réponse change, si bien que rien n’a besoin d’atteindre cet ordinateur.
   - L’agent prend les tickets qu’il n’a pas encore traités, comme l’indiquent les notes de sa tâche.
5. Réglez les deux limites : **Tickets par jour, au maximum** (3 au départ) et **Dépenser au maximum par ticket ($)** (5).
   - Un appel de webhook au-delà de la limite du jour reçoit une réponse et ne déclenche rien, ce que trouve une surveillance attend le lendemain, et vous recevez un avis par jour qui l’indique ; la limite repart de zéro à minuit dans votre fuseau horaire.
   - La session d’une exécution s’arrête dès qu’elle a atteint son plafond de dépenses.
   - Les exécutions que vous lancez à la main et les exécutions de test ne comptent pas dans la journée.
6. Choisissez ce qu’elle peut faire : **Ouvrir une pull request en brouillon avec le correctif** et **Commenter le ticket** (les deux activés au départ). Pour tout ce que vous laissez désactivé, l’agent dit dans son rapport ce qu’il aurait fait à la place.
7. Sélectionnez **Créer la tâche**, et pour un webhook, copiez son adresse dans le service, comme l’indique sa ligne :
   - **GitHub** : **Settings → Webhooks → Add webhook** du dépôt, application/json, et seulement **Issues** parmi les événements individuels.
   - **Gitea** : **Settings → Webhooks → Add Webhook → Gitea** du dépôt, et seulement **Issues** (ouverture et changements d’étiquettes) parmi les événements personnalisés.
   - **GitLab** : **Settings → Webhooks → Add new webhook** du projet, avec seulement **Issues events**.

### Quels tickets démarrent une exécution

Le filtre ne laisse démarrer une exécution qu’à ce pour quoi il est fait :

- **GitHub et Gitea** : un ticket dont l’action est `opened` ou, pour une étiquette, `labeled` avec l’étiquette que vous avez nommée (Gitea n’indique pas quelle étiquette, on regarde donc ses étiquettes pour y trouver le nom).
- **GitLab** : un ticket qui est ouvert, ou mis à jour avec ses étiquettes modifiées et l’étiquette parmi elles.

Les conditions après la première restent telles quelles quand vous ouvrez le formulaire complet de la tâche. Chaque exécution reçoit le ticket tel que le service l’a envoyé, cité comme donnée extérieure.

L’agent suit la compétence **issue-fixer**, que vous pouvez lire et modifier dans [Paramètres → Compétences](/settings?s=skills), et rend compte en une ligne : « Ticket 42 : reproduit avec un test en échec ; pull request en brouillon #57 », « Ticket 42 : non reproduit ; question posée dans la Boîte de réception » ou « Ticket 42 : en attente de demain (limite quotidienne) ».

## Jardinier de dépendances

Une fois par semaine, l’agent s’occupe des dépendances du dépôt (npm, pnpm, yarn, pip, uv, poetry, cargo et go) : ce qui est obsolète, et ce qui fait l’objet d’avis de sécurité.

- Les correctifs de sécurité passent en premier ; viennent ensuite les mises à niveau de correction, mineures et majeures, chaque groupe séparément et les majeures jamais mélangées au reste.
- Chaque groupe est réalisé dans son propre worktree, avec lecture des notes de version pour repérer les changements incompatibles, et exécution des tests.
- Une mise à niveau qui fait échouer les tests est mise de côté, avec la raison dans les notes de la tâche pour qu’elle ne soit pas reproposée chaque semaine.

1. Sélectionnez [**Jardinier de dépendances**](/settings?s=tasks&find=Dependency%20gardener) sous **Partir d’un exemple** (**Afficher tous les exemples**).
2. Choisissez le **Dossier du dépôt**, le jour sous **Activé** (lundi au départ) et l’heure sous **À** (09:00).
3. **Pull requests ouvertes** (activé) : une pull request en brouillon par groupe dont les tests réussissent, avec les points marquants, les avis qu’elle corrige et ce qu’il faut surveiller. Désactivé, il ne pousse rien et rend compte de chaque groupe avec les commandes qui l’appliquent.
4. Sélectionnez **Créer la tâche**.

Une semaine où tout est à jour et où aucun avis n’est ouvert reste silencieuse.

## Premier intervenant en cas d’incident

Une alerte de Sentry, Grafana, Datadog, Better Stack ou d’un autre service réveille un agent. En quelques minutes, il vous dit par une notification ce qui ne va pas, depuis quand et avec quelle gravité.

Ensuite, il réunit sur une même chronologie les erreurs, les journaux, les derniers déploiements et les changements survenus depuis la dernière bonne version, trouve la cause probable preuves à l’appui, et propose l’étape la plus sûre, le plus souvent un retour en arrière.

Il n’annule, ne redémarre et ne déploie jamais rien sans votre accord : il vous le demande sur une carte dans la session de l’exécution, et si personne ne répond à temps, l’exécution signale qu’elle a besoin de vous, la commande restant en attente. Une fois l’incident terminé, demandez-lui le postmortem dans la même session.

1. Sélectionnez [**Premier intervenant en cas d’incident**](/settings?s=tasks&find=Incident%20first%20responder) dans **Partir d’un exemple** (**Afficher tous les exemples**).
2. Choisissez **Le dossier du dépôt du service** et l’origine des alertes dans **Les alertes viennent de** : **Sentry**, **Grafana**, **Datadog**, **Better Stack** ou **Un autre service**.
3. **Comment revenir en arrière** (facultatif) : une commande que l’agent pourra exécuter une fois que vous aurez dit oui, par exemple `kubectl rollout undo deployment/web`. Si le champ reste vide, il vous demande comment faire.
4. Sélectionnez **Créer la tâche**, puis dirigez les alertes du service vers son adresse, comme l’indique sa ligne :
   - **Sentry** : **Settings → Developer Settings → Create New Integration → Internal Integration**, avec l’adresse comme Webhook URL et **Alert Rule Action** activé ; ajoutez ensuite l’intégration aux actions de vos règles d’alerte.
   - **Grafana** : **Alerting → Contact points → Add contact point**, l’intégration Webhook avec l’adresse ; envoyez ensuite les alertes vers ce point de contact depuis une politique de notification.
   - **Datadog** : **Integrations → Webhooks → New**, avec l’adresse, en ajoutant `"transition": "$ALERT_TRANSITION"` à sa charge utile ; mentionnez ensuite `@webhook-` suivi de son nom dans les messages de vos moniteurs.
   - **Better Stack** : **Incidents → Integrations → Exporting data → Outgoing webhooks → Configure**, puis **Ajouter** sur Incident, avec uniquement les événements de création ou de réouverture d’un incident.

Les avis indiquant qu’un problème est résolu ou rétabli ne déclenchent rien (ceux de Sentry, Grafana et Datadog, par le filtre) ; ceux qui passent malgré tout sont consignés dans les notes de la tâche et restent silencieux. Avec une app connectée pour le service d’alerte, l’agent lit les erreurs et les journaux par son intermédiaire.

## Trouver ce qui a cassé

Quand quelque chose fonctionnait dans une version antérieure et ne fonctionne plus, un agent peut retrouver le commit fautif : il essaie les commits intermédiaires avec git bisect, en les divisant par deux à chaque fois (mille commits demandent environ dix essais), désigne le premier commit défectueux et explique ce qui, dans sa modification, a tout cassé et pourquoi.

![Le formulaire Trouver ce qui a cassé : où cela fonctionnait, où c’est cassé, ce qui est cassé et comment vérifier](images/engineering-bisect.webp)

1. Sur la [page Git](/git), ouvrez le dépôt et son **Historique**.
2. Ouvrez le commit où cela fonctionnait en dernier et choisissez **Trouver ce qui a cassé** dans son menu ⋯, ou sélectionnez le bouton **Trouver ce qui a cassé** à côté de **Rechercher un commit** en haut de la liste.
3. Dans le formulaire **Trouver ce qui a cassé** :
   - **Fonctionnait à** : le commit depuis lequel vous l’avez ouvert (par son tag s’il en a un), ou sinon le dernier tag. Saisissez n’importe quel tag, branche ou commit ; les derniers tags sont suggérés pendant la saisie. En dessous s’affiche le commit correspondant, avec son message et son ancienneté, ou « No commit or tag by that name ».
   - **Cassé à** : `HEAD` au départ (le dernier commit de la branche où vous vous trouvez).
   - **Ce qui est cassé** : avec vos propres mots, aussi précisément que possible (« L’export d’un document avec des images en PDF échoue avec “image trop grande” »).
   - **Comment vérifier (facultatif)** : une commande qui échoue tant que c’est cassé, par exemple `npm test -- export`. Sans commande, l’agent écrit sa propre vérification.
   - **Lancée par** : l’agent, avec le modèle et les autorisations que vous avez utilisés en dernier avec lui sur la page de démarrage.
4. Sélectionnez **Début**. Le bouton reste inactif tant que les deux extrémités ne sont pas deux commits différents et que **Ce qui est cassé** n’est pas rempli.

### Ce que fait l’agent

Une nouvelle session s’ouvre aussitôt, dans un nouveau worktree du dépôt, de sorte que votre propre copie reste intacte. Son agent suit la compétence **git-bisect** :

1. Il écrit un petit script de vérification (il se termine par 0 quand cela fonctionne, 1 quand c’est cassé, 125 pour un commit qu’il ne peut pas tester, par exemple s’il ne compile pas), et l’essaie d’abord sur les deux extrémités.
2. Il exécute `git bisect run` avec ce script.
3. Il présente le premier commit défectueux et la partie de sa modification qui a tout cassé, le prouve en annulant uniquement ce commit, et suggère une correction.

Il ne modifie rien sur vos branches. Lorsque vous avez terminé, le menu de la session → **Clore : terminé pour le moment** propose de retirer son worktree (voir [Travailler dans un worktree](/guide/sessions#work-in-a-worktree)).

La zone de recherche (Ctrl+K) trouve aussi **Trouver ce qui a cassé** : elle ouvre le formulaire pour le dépôt que vous avez utilisé en dernier.

## Campagnes : un gros changement en plusieurs parties

Une campagne effectue un gros changement, en grande partie mécanique, dans tout un code (passer tous les paquets à un nouveau logger, monter de version un framework, renommer partout une API) avec plusieurs agents à la fois. Un agent responsable découpe le changement en parties (paquets, modules, dossiers), et des membres réalisent chacun une partie dans un worktree à eux, avec ses tests.

C’est le second type d’[Essaim](/guide/research#set-a-swarm-on-a-hard-problem) : un seul réglage, **Taille de l’essaim**, indique combien d’agents travaillent en même temps pour les deux.

### En démarrer une

1. Sur la page de démarrage, choisissez le dossier du dépôt. Une campagne nécessite un dépôt git.
2. Ouvrez **Options**, choisissez **Essaim**, puis **Campagne** (« Un gros changement en parties, chacune dans un worktree »).
3. Décrivez le changement et la façon de le vérifier (« Passer tous les paquets de Jest à Vitest ; npm test doit réussir dans chacun »), puis appuyez sur **Début**.

![Les choix d’Essaim dans les Options de la page de démarrage : Désactivé, Essaim et Campagne, avec la taille de l’essaim](images/engineering-campaign.webp)

La ligne Essaim indique « Campagne · 5 à la fois » (la taille de votre essaim). Comme pour un essaim, ce réglage n’est pas conservé pour votre prochaine session, et une recherche approfondie et une campagne ne peuvent pas être actives en même temps. Un plafond de dépenses défini dans le même menu couvre le responsable et chaque membre. L’éditeur d’une tâche planifiée offre le même choix.

### Fonctionnement

1. Le responsable analyse le changement et la façon de le vérifier, puis le découpe en parties qui peuvent chacune être réalisées et testées séparément. Il publie le plan sur le tableau de bord : les parties, par nom, dans l’ordre où les faire (le code partagé d’abord).
2. Il démarre un membre par partie, au plus la taille de votre essaim à la fois, le suivant dès que d’autres terminent. Chaque membre travaille sur sa propre branche dans un nouveau worktree créé à partir de la branche sur laquelle se trouve le dossier du responsable.
3. Un membre ne modifie que sa partie, exécute ses vérifications, fait un commit sur sa branche, puis publie sa partie comme terminée (avec la branche et les vérifications) ou en échec (avec ce qui s’est mal passé).
4. Une partie en échec a droit à un nouvel essai en tenant compte de ce qui a été appris. Si elle échoue de nouveau, elle reste en échec.
5. Le responsable fusionne les branches terminées dans la branche sur laquelle il travaille, une par une dans un ordre judicieux, en exécutant les vérifications après chacune, et retire le worktree de chaque partie fusionnée.
   - Demandez des pull requests dans votre message, et il en ouvre une par partie à la place et ne fusionne rien.
   - Il ne pousse jamais vers la branche par défaut.
6. À la fin, il rend compte de ce qui a changé, de ce qui a échoué et pourquoi, et de ce qui reste à faire à la main.

Pour garder l’ensemble du changement sur une branche à part, activez aussi **Nouveau worktree** dans le menu du dossier pour le responsable : les membres créent alors leur branche à partir de celle du responsable, et les fusions s’y retrouvent.

### Suivre l’avancement : la barre et le tableau de bord

La session du responsable a une barre au-dessus de la zone de message : **Campagne** · « planification des parties » au début, puis « 12 parties sur 40 terminées · 2 en échec · 3 en cours », et **Tableau de bord**. La session de chaque membre a aussi une barre : « Dans la campagne de » et le titre du responsable, avec **Tableau de bord** et **Responsable**. Dans la barre latérale, les membres figurent sous le responsable, regroupés sur une ligne du type « 40 membres de la campagne · 3 en cours ».

**Tableau de bord** ouvre le **Tableau de bord de la campagne** (depuis le bas de l’écran sur un téléphone) :

- **Parties** : combien sont terminées et en échec, puis chaque partie dans l’ordre du plan avec son état et le dernier mot à son sujet, ou ce que fait son membre en ce moment.
  - Une partie est **En attente**, **En cours**, **Terminé**, **Échec**, **Nouvel essai** ou **Échec 2 fois**.
  - Cliquez sur une partie pour ouvrir la session de son membre. **Tout arrêter**, présent tant que des membres travaillent, arrête tous les membres encore en cours.
- **En cours** : les membres au travail, au plus la taille de votre essaim.
- **Publications**, à côté des parties sur un grand écran : tout ce qui a été publié, du plus récent au plus ancien, chacune avec son type (**Plan**, **Progression**, **Terminé**, **Échec**, **Résultat**, **Question**, **Note**) et la partie concernée.

Les publications adressées à tous ne réveillent pas les membres d’une campagne (un membre dont la partie est terminée le reste) ; un message adressé à un membre le réveille.

## Demander à un agent

- « Configure un docteur de CI pour ~/code/shop sur GitHub Actions : il peut relancer les jobs instables, mais pas de pull requests. »
- « Pourquoi la dernière exécution de CI sur main a-t-elle échoué dans acme/shop ? Était-elle instable ? »
- « Fais le tri des tickets ouverts cette semaine dans acme/shop : étiquette-les et trouve les doublons. »
- « Corrige les tickets que les gens étiquettent fix-me dans acme/shop sur GitHub, deux par jour au maximum, sous forme de pull requests en brouillon. »
- « Chaque lundi à 9 h, occupe-toi des dépendances de ~/code/api et ouvre des pull requests pour celles qui passent les tests. »
- « Configure un premier intervenant en cas d’incident pour les alertes Grafana de checkout, avec un retour en arrière par kubectl rollout undo deployment/checkout. »
- « Rédige le postmortem de la panne de checkout d’hier. »
- « Ça fonctionnait en v1.2.0 : trouve ce qui a cassé l’export PDF dans ~/code/docs. »
- « Démarre une campagne dans ~/code/shop qui fait passer tous les paquets de Jest à Vitest, avec une pull request pour chaque paquet. »
