---
title: Découvrez Hydor : un espace pour vos agents IA
description: Utilisez Claude Code et Codex avec vos abonnements actuels. Partagez les notes du projet entre agents et suivez leur travail sur votre téléphone.
date: 2026-10-30
tags: Produit, Présentation
cover: /img/blog/meet-hydor/cover.webp
coverAlt: L’Ω d’Hydor sculpté dans l’eau claire au-dessus d’un bassin sombre.
og: /img/blog/meet-hydor/og.jpg
order: 5
---

Claude Code est ouvert dans un terminal, Codex dans un autre. La conversation où vous avez expliqué le projet se trouve dans un onglet du navigateur. Il suffit d’une seconde pour changer d’agent. Ensuite, il faut tout réexpliquer.

Hydor les réunit au même endroit. Utilisez Claude Code avec votre abonnement Claude, Codex avec votre abonnement ChatGPT ou un autre modèle avec votre propre clé. Les agents partagent une même mémoire, vous demandent votre accord au même endroit et restent accessibles depuis votre téléphone. Hydor est gratuit et open source. Il fonctionne sur un Mac, un PC Windows, une machine Linux ou un serveur que vous louez.

Le nom vient de ὕδωρ, « eau » en grec ancien. L’eau prend la forme de ce qui la contient. C’est elle que vous voyez dans le Ω du logo.

## Un espace commun pour plusieurs agents

Un agent est un programme qui accomplit une tâche pour vous : il lit et écrit des fichiers, exécute des commandes, effectue des recherches sur le Web et vous dit ce qu’il a fait. Hydor en exécute plusieurs sortes, côte à côte :

- **Claude Code et Codex**, les programmes officiels, avec les abonnements que vous payez déjà. Connectez-vous avec un abonnement Claude (Pro, Max ou Team) ou ChatGPT (Plus, Pro, Business ou Enterprise), et Hydor les exécute avec cet abonnement.
- **D’autres agents** comme Gemini CLI, et tous ceux qui utilisent l’Agent Client Protocol, un protocole commun permettant aux apps de communiquer avec des agents de programmation : OpenCode, Qwen Code, Goose, Kimi CLI et Auggie.
- **Custom**, l’agent propre à Hydor, qui donne les mêmes outils à n’importe quel modèle : via OpenRouter, via Ollama ou via vLLM sur votre propre carte graphique.

Chaque conversation avec un agent est une session, et vous choisissez l’agent et le modèle quand vous en démarrez une. Vous pouvez ensuite confier la conversation à un autre agent. Votre façon de travailler reste la même quand l’agent change.

<!-- figure: home -->

## Une demande, du début à la fin

« Depuis la modification d’hier, les tests de validation de commande échouent. Trouve la cause et corrige le problème. »

C’est la demande de la démo ci-dessous. Avant que l’agent commence, Hydor lui fournit les notes du projet qui concernent la demande, dont la marche à suivre pour lancer les tests. Vous pouvez suivre l’agent dans `total.ts` et voir exactement quelles lignes il a modifiées. Ici, il a besoin de votre accord pour exécuter tous les tests. La carte propose **Autoriser**, **Toujours autoriser** et **Refuser**. Vous pouvez ajouter une note pendant que l’agent travaille ou revenir à n’importe quel message et réessayer en restaurant aussi les fichiers.

La réponse explique le problème. Il fallait déduire la remise avant de calculer la taxe. Un graphique montre que les deux tests passent. Hydor conserve dans votre projet la conversation, le relevé des différences et ce que l’agent a appris. Si vous avez quitté votre bureau, vous recevez le résultat sur votre téléphone.

<!-- figure: request -->

![Une session de correction de tests du processus de paiement en échec : ses étapes en termes simples, un fichier modifié avec le décompte de ses changements, et une carte demandant l’autorisation d’exécuter la suite de tests avec Autoriser, Toujours autoriser et Refuser.](/img/app-session.webp "Une véritable session dans Hydor : les étapes, un fichier modifié et la carte qui demande l’autorisation avant l’exécution d’une commande.")

## Une mémoire commune à tous les agents

Dites à un agent que vous êtes végétarien. Dites-lui aussi que votre boutique utilise Stripe. La première information vous sera utile pour préparer un voyage. La seconde concerne la boutique. Hydor conserve un profil personnel et des notes distinctes pour chaque projet. Tous les agents y ont accès. Pour chaque demande, Hydor sélectionne les notes pertinentes en cherchant à la fois par mots et par le sens.

Vous pouvez consulter, modifier ou annuler chaque note. La recherche par le sens s’exécute sur votre propre ordinateur, et les notes y restent. Vos consignes fonctionnent de la même façon : écrites une fois, suivies par tous les agents.

[Comment Hydor se souvient](/blog/how-hydor-remembers) entre dans les détails : comment les notes sont rédigées, comment elles sont retrouvées et ce qui est transmis à un agent. Le [guide de la mémoire](/docs/memory) présente les paramètres.

## De l’aide pour tout, pas seulement pour le code

Si vous programmez, Hydor dispose des outils nécessaires : un terminal à côté de l’agent, des fichiers, Git et un relevé des différences pour chaque modification. Mais vous n’avez pas besoin de programmer pour l’utiliser. Démarrez une session avec un Chercheur, un Rédacteur, un Tuteur, un Planificateur ou un Analyste, et formulez votre demande simplement. L’agent effectue des recherches et lit des contenus sur le Web, cite les pages qu’il a utilisées et vous remet une feuille de calcul ou un document lorsque c’est la réponse adaptée.

Quelques points à connaître :

- **Des réponses sous forme de cartes.** Quand une carte est plus claire qu’un paragraphe, vous en obtenez une : graphiques, cartes géographiques, tableaux, quiz et petits outils, soit 232 types. Épinglez celles que vous voulez conserver sur un **tableau de bord**, et un agent peut les tenir à jour selon un calendrier. [UI dynamiques](/blog/dynamic-uis) les montre en action.
- **Apps.** Pour une tâche que vous répétez régulièrement, comme préparer un voyage, comparer des produits ou faire un quiz, une app pose quelques questions et ouvre sa réponse dans une vue dédiée, avec des cartes, des graphiques et des images. Hydor propose 45 apps prêtes à l’emploi. Décrivez une tâche qui vous est propre et un agent vous proposera une ébauche d’app. Vous pourrez la modifier avant que l’agent commence à créer l’app.
- **Des documents que vous conservez.** Pages, diapositives, documents, feuilles de calcul et LaTeX, modifiés directement dans l’app et exportés aux formats PDF, Word, PowerPoint ou Excel. Les images, vidéos, musiques et voix off créées avec l’IA sont elles aussi conservées dans le projet.
- **Recherche approfondie.** Des tours de recherche et de lecture qui aboutissent à un rapport accompagné de ses sources.
- **Un navigateur que vous pouvez observer.** Les agents peuvent travailler dans un navigateur sous vos yeux, et vous pouvez reprendre la main pour vous connecter ou payer. Dans les apps de bureau, Hydor possède son propre navigateur, avec des onglets et un bloqueur de publicités.

<!-- figure: tour -->

Chaque onglet ci-dessus présente une véritable capture d’écran de l’app dans son thème sombre. Le [guide](/docs/) consacre une page à chacune de ses parties.

## Du travail qui s’exécute tout seul

Un agent n’a pas besoin d’attendre que vous ouvriez l’app.

Une **tâche planifiée** peut s’exécuter une seule fois, à intervalles réguliers ou quand quelque chose change. Hydor peut surveiller une page, un flux, une valeur, un dossier, la sortie d’une commande ou une boîte de réception sans consommer de jetons du modèle. Seul un changement réveille l’agent. Un webhook peut aussi déclencher une tâche. Si votre ordinateur était éteint à l’heure prévue, Hydor exécute la tâche dès que possible. [Le guide des tâches](/docs/tasks) présente les options.

Avec un **objectif**, l’agent poursuit son travail sur plusieurs tours. Convenez d’abord des vérifications avec lui. Une commande doit réussir, un nombre doit atteindre une valeur cible, un relecteur doit confirmer une affirmation ou vous devez approuver le résultat. Hydor exécute les vérifications après chaque tour. Vous fixez les limites de temps, de coût et de nombre de tours (30 par défaut). [Le guide des objectifs](/docs/goals) explique comment configurer un objectif, et [Objectifs et essaims](/blog/goals-and-swarms) montre comment une équipe d’agents peut travailler à un même objectif.

Pour les chercheurs, les **Expériences** sont des exécutions d’entraînement et d’évaluation. Elles démarrent automatiquement dès qu’un GPU se libère. Hydor conserve le code, les paramètres, le journal et les métriques de chaque exécution. Vous pouvez suivre les graphiques en direct, explorer des combinaisons de paramètres et exporter en LaTeX pour votre article un tableau de résultats avec des tests de significativité. Les agents peuvent démarrer et surveiller les exécutions pour vous. Consultez [Expériences](/docs/experiments).

## Sur votre téléphone

Hydor fonctionne dans n’importe quel navigateur, y compris celui de votre téléphone. Ajoutez-le à l’écran d’accueil et il s’ouvre comme une app, avec des notifications. Pour une connexion privée via Tailscale, allez dans **Paramètres → App → Utiliser sur votre téléphone** et scannez le code QR. Le guide de [l’accès à distance](/docs/remote-access) présente d’autres méthodes, dont l’utilisation de votre propre tunnel.

Fermez l’onglet et vos sessions continuent de s’exécuter. Vous recevez une notification quand une session se termine, échoue ou attend votre intervention. Si le navigateur le permet, vous pouvez toucher **Approuver** ou **Refuser** directement dans la notification. Une seule boîte de réception rassemble les demandes de toutes vos sessions, tâches et machines. Vous pouvez passer d’un ordinateur à l’autre, parler à un agent, écouter ses réponses ou lui écrire via Telegram, Discord ou Slack.

<!-- figure: phone -->

## Des mots au fil de la saisie

Pendant que vous écrivez, la suite du mot apparaît en gris après le curseur, et le mot suivant dans une teinte encore plus pâle. <kbd>Tab</kbd> accepte la suggestion. Cela fonctionne dans la zone de message, dans les documents et dans les notes, quelle que soit la langue dans laquelle vous écrivez.

Un petit modèle sur votre ordinateur apprend votre façon d’écrire et vous suggère des mots localement. Il ne transmet aucune frappe à un serveur. Les suggestions sont activées par défaut et un seul interrupteur suffit pour les désactiver. L’article [Des suggestions de mots qui ne quittent jamais votre ordinateur](/blog/on-device-word-suggestions) explique comment fonctionne le modèle.

## À vous : votre ordinateur, vos abonnements, vos données

Hydor n’est pas un service auquel vous vous inscrivez. C’est une app qui s’exécute là où vous le choisissez, avec l’IA que vous choisissez.

- **Il s’exécute là où vous êtes.** Vos sessions, fichiers, mémoire et clés sont conservés sur l’ordinateur qui exécute Hydor, pas dans un nuage Hydor.
- **Il utilise ce que vous payez déjà.** Hydor lui-même est gratuit. L’IA qu’il utilise est la vôtre : un abonnement que vous payez déjà, des clés API, des modèles facturés à l’usage ou des modèles gratuits sur votre propre ordinateur.
- **Les clés restent à l’abri des regards.** Les mots de passe et les clés sont conservés dans un coffre chiffré. Les agents les utilisent par leur nom, uniquement sur les sites que vous autorisez.
- **Aucune télémétrie.** Aucune analyse d’utilisation, aucun rapport de plantage, aucun compte chez nous ni identifiant d’installation. Vos conversations sont envoyées uniquement au modèle que vous avez choisi. Les quelques autres connexions qu’Hydor établit, comme les vérifications de mises à jour, les listes de prix et de modèles, les téléchargements ponctuels et les recherches demandées par vos agents, sont répertoriées hôte par hôte dans [Ce qui quitte votre ordinateur](/docs/privacy), avec la manière de désactiver chacune d’elles. Pour le travail qui ne doit pas quitter la machine, une session confidentielle s’exécute avec un modèle sur votre ordinateur et n’envoie rien à l’extérieur.
- **Open source.** Hydor est sous licence GNU AGPL 3.0 : vous pouvez lire chaque ligne et modifier ce que vous voulez, et toute personne qui partage une version modifiée, ou en exécute une pour d’autres, partage également ses modifications. Le code est sur [GitHub](https://github.com/algoprog/hydor).

<!-- figure: plans -->

Hydor est un projet indépendant, sans affiliation avec Anthropic ou OpenAI et sans leur approbation. Il exécute leurs outils officiels en ligne de commande, connectés à votre propre compte.

## Premiers pas

Téléchargez l’app pour [Mac, Windows ou Linux](/#download). Elle inclut tout le nécessaire et se met à jour automatiquement. Sous Windows, installez aussi [Git for Windows](https://git-scm.com/download/win), car les agents y exécutent leurs commandes. Le [guide d’installation](/docs/install) présente aussi l’image Docker et le programme d’installation pour serveur Linux. Une courte visite guidée vous aide à configurer vos abonnements ou vos modèles.

Vous pouvez garder votre abonnement à ChatGPT ou à Claude et importer votre historique. Demandez un export de vos données, puis ajoutez le fichier dans **Paramètres → Capacités → Mémoire → Importer…**. Hydor vous propose des notes à partir de vos instructions personnalisées, des souvenirs enregistrés et de vos messages. Il laisse de côté les réponses et les pièces jointes. Vous choisissez les notes à conserver. Découvrez [comment fonctionne l’importation](/docs/memory#bring-in-from-other-assistants) et [comment Hydor se compare](/compare/chatgpt-and-claude) à ces deux apps.

Regardez ensuite la visite guidée de deux minutes pour découvrir ces éléments en action.

<!-- figure: film -->

Tout ce que fait l’app est répertorié dans [Fonctionnalités](/docs/features), et [son fonctionnement](/docs/how-it-works) explique comment elle est conçue. Les questions et les signalements de bugs se font sur [GitHub](https://github.com/algoprog/hydor/issues).
