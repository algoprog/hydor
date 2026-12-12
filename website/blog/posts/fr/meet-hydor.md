---
title: Claude Code a une question. Vous êtes à table.
description: Avec Hydor, Claude Code et Codex continuent de travailler sur votre ordinateur. Les questions à trancher arrivent sur votre téléphone.
date: 2026-10-30
tags: Produit, Introduction
cover: /img/blog/meet-hydor/cover.webp
coverAlt: Le symbole Ω d’Hydor sculpté dans l’eau limpide au-dessus d’un bassin sombre.
og: /img/blog/meet-hydor/og.jpg
order: 5
---

À 12 h 04, vous demandez à Claude Code de corriger un problème au moment de passer commande dans votre boutique en ligne et vous partez déjeuner.

À 12 h 05, il a une question.

> Je peux lancer tous les tests ?

À 13 h 02, vous voilà de retour. Vous cliquez sur « Oui ».

Pour un ordinateur, ça fait une sacrée pause déjeuner.

Nous avons créé Hydor pour que vous puissiez quitter votre bureau tout en gardant votre mot à dire sur ce que font vos agents IA. C’est une app gratuite pour Mac, Windows et Linux. Vous pouvez utiliser Claude Code avec votre abonnement Claude, Codex avec votre abonnement ChatGPT, ou les deux avec une [mémoire partagée](/blog/how-hydor-remembers) pour le projet.

Disons que vous avez autorisé Claude Code à modifier des fichiers, mais que vous lui avez demandé d’attendre votre feu vert avant d’exécuter une commande. Si votre ordinateur ne se met pas en veille et que vous avez [configuré les notifications sur votre téléphone](/docs/remote-access), la question vous parvient pendant que vous faites la queue pour un sandwich.

<!-- figure: phone -->

Vous consultez la session pour voir ce qui a changé. L’agent a-t-il réglé le problème ou simplement supprimé le test qui l’avait repéré ? Vous pouvez lire les lignes exactes qu’il a modifiées. Si la correction vous paraît bonne, vous approuvez l’exécution des tests. Un doute ? Vous pouvez écrire à l’agent sans changer d’écran.

## Que se passe-t-il quand vous fermez l’onglet ?

Essayez de le fermer dès que vous avez approuvé l’exécution des tests. Ils tournent sur l’ordinateur resté au bureau. Vous perdez le réseau en rentrant chez vous ? Les tests continuent.

Tout dépend du programme qui maintient l’agent en activité. Pour chaque [session en cours](/docs/how-it-works#how-a-session-runs), Hydor lance un petit programme distinct. Ce programme auxiliaire garde ouverts les flux d’entrée et de sortie de l’agent. Claude Code lui transmet un flux d’événements au format JSON. Codex communique par l’intermédiaire de `codex app-server`. Votre navigateur vous montre la session en direct grâce à une connexion WebSocket.

Quand vous retrouvez du réseau, comment savoir où en est l’agent ? La transcription de la session peut vous dire ce qu’il a modifié. Mais une commande en cours d’exécution ou une question en attente de votre accord peuvent manquer dans le fichier. Hydor comble les lacunes à partir du flux d’événements en direct. Même si le serveur Hydor redémarre, il peut se reconnecter au programme auxiliaire et rejouer les événements qu’il a manqués.

Le temps de regagner votre bureau, vous aurez peut-être déjà une correction à relire.

Pour un premier essai, choisissez une tâche que vous faites d’habitude après le déjeuner. Lancez-la juste avant de partir.
