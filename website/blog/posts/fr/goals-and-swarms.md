---
title: La minute de 70 secondes d’un agent IA
description: Les tests passent. L’envoi du fichier prend dix secondes de trop. Voyez ce qui se passe quand Hydor demande à l’agent qui a écrit le code de s’y remettre.
date: 2026-11-21
tags: Objectifs, Essaims, Recherche
cover: /img/blog/goals-and-swarms/cover.webp
coverAlt: Des poissons bleus lumineux tournent autour d’un anneau de lumière dans l’eau sombre.
og: /img/blog/goals-and-swarms/og.jpg
order: 4
---

« C’est fait. Tout fonctionne. »

Il faut rendre justice à l’agent qui a écrit le code. Il vient de diviser par deux le temps d’envoi d’un fichier de 2 Go. Même la barre de progression fonctionne. Si vous aviez demandé un envoi plus rapide, vous seriez aux anges.

Vous aviez demandé une minute.

Dans cette démo, vous avez fixé un [objectif](/docs/goals) dans Hydor avant même que votre agent touche au code. Une commande lance les tests. Une autre envoie le fichier et affiche le temps écoulé en secondes. Hydor exécute les deux après chaque tour.

Le premier envoi a pris 140 secondes. Les deux suivants, 95 puis 70. Et maintenant, que faire de ces 70 secondes ? Si vous annulez le tour, vous repartez de 95 au prochain essai. Si vous déclarez le test réussi, vous livrez une version trop lente.

Hydor garde le code plus rapide et laisse la vérification en suspens.

<!-- figure: goal -->

## Le raccourci

Au troisième essai, l’agent saute un test qui prend du temps. Vous aviez interdit toute modification de `tests/`. Il y touche et tout le travail de ce tour est annulé. Retour à 70 secondes.

Annuler un tour automatiquement, c’est plus délicat qu’il n’y paraît. Dans cet exemple, l’agent a un worktree Git pour lui tout seul. Hydor enregistre un instantané avant de restaurer les fichiers. Si une autre session a modifié le même worktree pendant le tour, le retour en arrière risquerait d’effacer le travail de quelqu’un d’autre. Dans ce cas, Hydor ne touche pas aux fichiers et explique à l’agent ce qui s’est passé.

Si vous avez du mal à repérer le goulet d’étranglement, vous pouvez mettre un [essaim d’agents](/docs/research#set-a-swarm-on-a-hard-problem) sur le coup. L’un peut suivre l’envoi et signaler qu’un bloc est parti deux fois. Un autre peut vérifier dans les journaux du serveur si un délai d’attente a expiré à cet instant précis. Les agents partagent un worktree. Hydor attend donc que toute l’équipe ait terminé avant de chronométrer l’envoi suivant. Sinon, vous risqueriez de mesurer les performances d’une correction à moitié faite.

Dans la démo, l’agent fait cavalier seul. Au quatrième essai, il envoie le fichier au fur et à mesure qu’il le lit. **52 secondes.** Hydor chronomètre de nouveau l’envoi. Un relecteur IA indépendant passe en revue l’ensemble des modifications. Puis Hydor attend.

Vous teniez à approuver vous-même les messages d’erreur.

Imaginez que votre connexion lâche à 99 %. À la lecture du message, savez-vous s’il faut tout recommencer ? Dans le doute, vous pouvez dire **« Pas encore. »**
