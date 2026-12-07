---
title: Découvrez Hydor : un espace pour vos agents IA
description: Ce qu’est Hydor, à quoi ressemble une journée avec lui et comment commencer : Claude Code, Codex ou tout autre modèle sur votre propre ordinateur, avec les abonnements que vous payez déjà, une mémoire commune à tous et chaque session sur votre téléphone.
date: 2026-10-30
tags: Produit, Présentation
cover: /img/blog/meet-hydor/cover.webp
coverAlt: Une arche lumineuse d’eau limpide, en forme de Ω du logo Hydor, se dresse sur un sol sombre réfléchissant tandis que de fins filets de lumière corail, lavande, bleue, verte et ambrée s’y déversent.
og: /img/blog/meet-hydor/og.jpg
order: 5
---

Si vous utilisez des agents IA tous les jours, vous connaissez cet éparpillement. Claude Code dans un terminal, Codex dans un autre, une app de discussion dans un onglet du navigateur. Chacun a sa propre mémoire, ou n’en a aucune, alors vous devez tout réexpliquer à chaque fois. Chacun utilise son propre abonnement. Et quand vous quittez votre bureau, le travail s’arrête ou continue hors de votre vue.

Hydor leur donne un espace commun. Gratuit et open source, il s’exécute sur votre propre ordinateur : un Mac, un PC Windows, une machine Linux ou un serveur que vous louez. Il exécute les agents et les modèles que vous utilisez déjà, avec les abonnements et les clés que vous possédez déjà. Puis il leur donne à tous la même mémoire, la même façon de vous demander votre autorisation et la même app sur votre téléphone.

Son nom est *ὕδωρ*, « eau » en grec ancien : elle prend la forme de ce qui la contient. Le Ω du logo représente cette eau.

## Un espace commun pour plusieurs agents

Un agent est un programme qui accomplit une tâche pour vous : il lit et écrit des fichiers, exécute des commandes, effectue des recherches sur le Web et vous dit ce qu’il a fait. Hydor en exécute plusieurs sortes, côte à côte :

- **Claude Code et Codex**, les programmes officiels, avec les abonnements que vous payez déjà. Connectez-vous avec un abonnement Claude (Pro, Max ou Team) ou ChatGPT (Plus, Pro, Business ou Enterprise), et Hydor les exécute avec cet abonnement.
- **D’autres agents** comme Gemini CLI, et tous ceux qui utilisent l’Agent Client Protocol, un protocole commun permettant aux apps de communiquer avec des agents de programmation : OpenCode, Qwen Code, Goose, Kimi CLI et Auggie.
- **Custom**, l’agent propre à Hydor, qui donne les mêmes outils à n’importe quel modèle : via OpenRouter, via Ollama ou via vLLM sur votre propre carte graphique.

Chaque conversation avec un agent est une session, et vous choisissez l’agent et le modèle quand vous en démarrez une. Vous pouvez ensuite confier la conversation à un autre agent. Votre façon de travailler reste la même quand l’agent change.

<!-- figure: home -->

## Une demande, du début à la fin

Voici à quoi ressemble une demande, à partir d’un exemple tiré de la page d’accueil d’Hydor : des tests du processus de paiement se mettent à échouer, et vous voulez les corriger.

Vous formulez votre demande simplement, comme vous le feriez avec un collègue. Avant que l’agent commence, Hydor ajoute les notes de la mémoire qui concernent la demande. Puis l’agent travaille, et chaque étape s’affiche en termes simples à mesure qu’elle se déroule : ce qu’il a lu, ce qu’il a exécuté, quel fichier il a modifié, avec le décompte des changements. Quand il veut exécuter une commande, une carte vous demande d’abord votre autorisation, avec **Autoriser**, **Toujours autoriser** et **Refuser**. Chaque modification est accompagnée de son relevé des différences, et vous pouvez ajouter une note pendant que l’agent travaille. Si une étape prend la mauvaise direction, revenez à n’importe quel message et réessayez, fichiers compris.

La réponse arrive sous la forme qui lui convient le mieux : une phrase, un tableau, un graphique, un document. Tout est conservé dans le projet, le dossier auquel appartient le travail, qui réunit ses sessions, ses fichiers et sa mémoire. Si vous avez quitté votre bureau, une notification arrive sur votre téléphone.

<!-- figure: request -->

![Une session de correction de tests du processus de paiement en échec : ses étapes en termes simples, un fichier modifié avec le décompte de ses changements, et une carte demandant l’autorisation d’exécuter la suite de tests avec Autoriser, Toujours autoriser et Refuser.](/img/app-session.webp "Une véritable session dans Hydor : les étapes, un fichier modifié et la carte qui demande l’autorisation avant l’exécution d’une commande.")

## Une mémoire commune à tous les agents

La plupart des agents retiennent des informations sur vous à leur manière, ou pas du tout. Hydor conserve une mémoire commune à tous. Elle contient votre profil et des notes sur vos projets, et chaque session commence avec celles qui concernent votre demande, retrouvées grâce à leurs mots et à leur sens. Dites à un agent que vous êtes végétarien ou que les paiements de votre boutique passent par Stripe, et tous les agents le sauront désormais.

Vous pouvez consulter, modifier ou annuler chaque note. La recherche par le sens s’exécute sur votre propre ordinateur, et les notes y restent. Vos consignes fonctionnent de la même façon : écrites une fois, suivies par tous les agents.

[Comment Hydor se souvient](/blog/how-hydor-remembers) entre dans les détails : comment les notes sont rédigées, comment elles sont retrouvées et ce qui est transmis à un agent. Le [guide de la mémoire](/docs/memory) présente les paramètres.

## De l’aide pour tout, pas seulement pour le code

Si vous programmez, Hydor dispose des outils nécessaires : un terminal à côté de l’agent, des fichiers, Git et un relevé des différences pour chaque modification. Mais vous n’avez pas besoin de programmer pour l’utiliser. Démarrez une session avec un Chercheur, un Rédacteur, un Tuteur, un Planificateur ou un Analyste, et formulez votre demande simplement. L’agent effectue des recherches et lit des contenus sur le Web, cite les pages qu’il a utilisées et vous remet une feuille de calcul ou un document lorsque c’est la réponse adaptée.

Quelques points à connaître :

- **Des réponses sous forme de cartes.** Quand une carte est plus claire qu’un paragraphe, vous en obtenez une : graphiques, cartes géographiques, tableaux, quiz et petits outils, soit 232 types. Épinglez celles que vous voulez conserver sur un **tableau de bord**, et un agent peut les tenir à jour selon un calendrier. [UI dynamiques](/blog/dynamic-uis) les montre en action.
- **Apps.** Pour une tâche que vous répétez régulièrement, comme préparer un voyage, comparer des produits ou faire un quiz, une app pose quelques questions et ouvre sa réponse dans une vue dédiée, avec des cartes, des graphiques et des images. 45 apps prêtes à l’emploi sont fournies avec Hydor. Vous pouvez aussi décrire une tâche, et un agent crée une app pour l’accomplir : d’abord une ébauche, que vous pouvez modifier avant toute création.
- **Des documents que vous conservez.** Pages, diapositives, documents, feuilles de calcul et LaTeX, modifiés directement dans l’app et exportés aux formats PDF, Word, PowerPoint ou Excel. Les images, vidéos, musiques et voix off créées avec l’IA sont elles aussi conservées dans le projet.
- **Recherche approfondie.** Des tours de recherche et de lecture qui aboutissent à un rapport accompagné de ses sources.
- **Un navigateur que vous pouvez observer.** Les agents peuvent travailler dans un navigateur sous vos yeux, et vous pouvez reprendre la main pour vous connecter ou payer. Dans les apps de bureau, Hydor possède son propre navigateur, avec des onglets et un bloqueur de publicités.

<!-- figure: tour -->

Chaque onglet ci-dessus présente une véritable capture d’écran de l’app dans son thème sombre. Le [guide](/docs/) consacre une page à chacune de ses parties.

## Du travail qui s’exécute tout seul

Un agent n’a pas besoin d’attendre que vous ouvriez l’app.

Une **tâche planifiée** est une demande associée à un déclencheur : à une heure de la journée, à quelques minutes ou heures d’intervalle, une seule fois ou lorsque quelque chose change. Un dispositif de surveillance peut observer une page Web, un flux, une valeur, un dossier, la sortie d’une commande ou un nouvel e-mail, et il le fait sans modèle : la vérification ne consomme donc aucun jeton. L’agent ne se réveille que lorsque quelque chose a changé. Un webhook peut aussi déclencher une tâche. Si l’ordinateur était éteint au moment prévu, l’exécution a lieu dès que possible. [Le guide des tâches](/docs/tasks) donne la liste complète.

Un **objectif** est destiné au travail qui demande de nombreux tours. Vous et l’agent convenez d’abord de ce que signifie « terminé », sous la forme d’une courte liste de vérifications : une commande qui doit réussir, un nombre à atteindre, une phrase qu’un relecteur doit juger vraie ou quelque chose que vous seul pouvez confirmer. Après chaque tour, l’app elle-même exécute les vérifications et détermine si le travail s’est rapproché de l’objectif. Que l’agent affirme avoir terminé ne change rien : seules les vérifications peuvent mettre fin à un objectif. Vous fixez les limites : le nombre de tours (30 sauf si vous le modifiez), l’argent et le temps. [Le guide des objectifs](/docs/goals) explique comment faire, et pour un problème difficile, un objectif peut mobiliser tout un essaim d’agents : [Objectifs et essaims](/blog/goals-and-swarms) explique comment, et ce que montrent les rapports de cette année sur les essaims d’agents.

Pour les chercheurs, les **Expériences** sont des exécutions d’entraînement et d’évaluation qui attendent qu’un GPU se libère, puis s’exécutent seules et sont conservées : leur code, leurs paramètres, leur journal et leurs métriques. Vous disposez de graphiques en direct, d’explorations de combinaisons de paramètres et d’un tableau de résultats avec des tests de significativité pour votre article, également disponible en LaTeX. Les agents peuvent démarrer et surveiller les exécutions pour vous. Consultez [Expériences](/docs/experiments).

## Sur votre téléphone

Hydor fonctionne depuis n’importe quel navigateur, donc aussi sur votre téléphone. Ajoutez-le à l’écran d’accueil et il s’ouvre comme une app, avec des notifications. **Paramètres → App → Utiliser sur votre téléphone** permet d’y accéder de manière privée via Tailscale et affiche un code QR à scanner ; [l’accès à distance](/docs/remote-access) présente d’autres méthodes, comme votre propre tunnel.

Les sessions continuent de s’exécuter lorsque vous fermez l’onglet. Une notification arrive lorsqu’une session se termine, échoue ou attend votre réponse, et pour une simple réponse par oui ou non, elle propose directement **Approuver** et **Refuser**. Une seule boîte de réception rassemble tout ce qui attend votre intervention, dans l’ensemble des sessions, des tâches et des machines. Vous pouvez parler à un agent et écouter ses réponses, et ajouter vos autres ordinateurs pour passer de l’un à l’autre. Vous pouvez aussi envoyer des messages à vos agents depuis Telegram, Discord ou Slack.

<!-- figure: phone -->

## Des mots au fil de la saisie

Pendant que vous écrivez, la suite du mot apparaît en gris après le curseur, et le mot suivant dans une teinte encore plus pâle. <kbd>Tab</kbd> accepte la suggestion. Cela fonctionne dans la zone de message, dans les documents et dans les notes, quelle que soit la langue dans laquelle vous écrivez.

Un petit modèle sur votre propre ordinateur propose les suggestions et apprend votre façon d’écrire. Rien de ce que vous saisissez ne quitte votre ordinateur. La fonction est activée dès le départ, avec un seul interrupteur pour la désactiver. [Des suggestions de mots qui ne quittent jamais votre ordinateur](/blog/on-device-word-suggestions) explique comment le modèle est conçu.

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

Téléchargez l’app pour [Mac, Windows ou Linux](/#download) ; elle inclut tout le nécessaire et se met à jour automatiquement. Sous Windows, installez aussi [Git for Windows](https://git-scm.com/download/win), car les agents y exécutent leurs commandes. Il existe également une image Docker et un programme d’installation pour serveur Linux, et le [guide d’installation](/docs/install) donne les détails. Un court parcours configure ensuite les abonnements ou les modèles que vous souhaitez utiliser.

Si vous venez de ChatGPT ou de Claude, conservez votre abonnement et importez ce qu’ils savent de vous. Demandez-leur un export de vos données, puis ajoutez le fichier dans **Paramètres → Capacités → Mémoire → Importer…**. Hydor lit vos instructions personnalisées ou votre mémoire et ce que vous avez écrit dans vos conversations, mais pas les réponses ni les fichiers joints, puis propose des notes. Vous choisissez celles à conserver. [Le fonctionnement](/docs/memory#bring-in-from-other-assistants) et [la comparaison entre Hydor](/compare/chatgpt-and-claude) et leurs apps, avec les sources, vous permettent de voir les points forts de chacun.

Regardez ensuite la visite guidée de deux minutes pour découvrir ces éléments en action.

<!-- figure: film -->

Tout ce que fait l’app est répertorié dans [Fonctionnalités](/docs/features), et [son fonctionnement](/docs/how-it-works) explique comment elle est conçue. Les questions et les signalements de bugs se font sur [GitHub](https://github.com/algoprog/hydor/issues).
