---
title: Und wenn Gutachter 2 für dich arbeiten würde?
description: Bevor du die Zahl ins Abstract schreibst, gib einem unabhängigen KI-Agenten die Chance, sie verschwinden zu lassen.
date: 2026-11-26
tags: Forschung, Experimente, Evaluationen
cover: /img/blog/research-with-agents/cover.webp
coverAlt: Hinter einem leuchtenden Quadrat ziehen sich Reihen türkisfarbener Lichter in Wellen übers dunkle Wasser.
og: /img/blog/research-with-agents/og.jpg
order: 1
---

Du suchst den letzten Zug von Paris nach Lyon. Die Suchmaschine zeigt dir den letzten Zug von Lyon nach Paris. Auf der Seite steht jedes einzelne Wort, das du eingetippt hast.

Stell dir vor, du trainierst diese Suchmaschine. Sie braucht Beispiele für falsche Antworten, aus denen sie lernen kann. Am einfachsten nimmst du Antworten auf andere Fragen aus demselben Trainingsbatch. Der Fahrplan einer Fähre nach Kreta tut’s auch.

Mit einer Stichwortsuche per BM25 findest du womöglich einen viel besseren Fehler. Der Zug in die falsche Richtung ist ein **schwieriges Negativbeispiel**. Um ihn vom richtigen Treffer zu unterscheiden, muss das Modell lernen, was „von“ und „nach“ bedeuten.

In diesem fiktiven Experiment liegt der zweite Ansatz beim nDCG@10 um 0,019 vorn. Das Maß gibt an, wie gut die ersten zehn Treffer sind. In einem anderen Tab hast du schon das Abstract geöffnet.

Bevor du die Zahl einfügst, schau dir den Knopf unter den [beiden Läufen in Hydor](/docs/experiments#compare-runs) an. Darauf steht **Versuchen, es zu widerlegen**.

Hydor gibt einem KI-Agenten, der an keinem der beiden Läufe beteiligt war, eine Kopie deines Codes. Der Agent prüft mit eigenen Experimenten, was den Vorsprung sonst noch erklären könnte. Was würdest du zuerst überprüfen?

<!-- figure: break -->

Über fünf neue Zufalls-Seeds gemittelt liegt der Vorsprung bei +0,018. Ein zweiter Rechenweg bestätigt das Ergebnis. Dann fragt jemand, wie viele Lernraten du für die Baseline ausprobiert hast.

Nur die voreingestellte. Gib der Baseline dieselbe Chance, eine gute Lernrate zu finden, und der Vorsprung schrumpft auf **+0,006**.

Kommt also die kleinere Zahl ins Abstract?

## Das Experiment, das du noch nicht gemacht hast

Lass die Stelle frei. Mit den fünf neuen Seeds hast du den ursprünglichen Vergleich wiederholt. Die +0,018 zeigen dir, wie groß der Vorsprung im Schnitt war, solange die Baseline mit der voreingestellten Lernrate lief. Wie oft die neue Methode gegen die optimierte Baseline gewinnt, verrät dir die Zahl kaum.

Für heute Nacht lohnt es sich, diesen Lauf in die Warteschlange zu stellen. Gib beiden Methoden dasselbe Budget für die Optimierung. Wähle für jede Methode anhand der Entwicklungsdaten eine Lernrate und behalte sie von jetzt an bei. Trainiere beide Methoden mit denselben neuen Seeds. Schau dir für jeden Seed die Differenz zwischen den beiden Ergebnissen an. Zeigt sich der Vorsprung immer wieder oder zieht ein einzelner Glückstreffer den Durchschnitt nach oben?

Hier zahlt sich eine [versiegelte Evaluation](/docs/experiments#evaluations-keeping-score-the-same-way) aus. Hydor führt den Bewertungsbefehl selbst aus. Sobald sich eine geschützte Datei ändert, gibt Hydor keinen Messwert aus. Die Agenten können sich am Ergebnis auf den Entwicklungsdaten orientieren. Nur du kannst den abschließenden Test auf den dafür zurückgehaltenen Daten ausführen.

Probier’s mit zwei deiner eigenen Läufe in Hydor. Fang mit der Aussage an, bei der du am meisten hoffst, dass Gutachter 2 nicht nachhakt.
