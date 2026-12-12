---
title: Das kleine „o“, für das sich Tab lohnt
description: „Docu“ kann so oder so weitergehen. Hydor schlägt dir passend zum Satz den Rest des Wortes vor. Direkt auf deinem Computer.
date: 2026-11-23
tags: Wortvorschläge, Forschung
cover: /img/blog/on-device-word-suggestions/cover.webp
coverAlt: Eine Tab-Taste aus Glas, gefüllt mit türkis leuchtendem Wasser.
og: /img/blog/on-device-word-suggestions/og.jpg
order: 3
---

Rücktaste. O. Leertaste.

Wenn du vormittags auf Englisch schreibst und nachmittags auf Spanisch, kennen deine Finger die Reihenfolge vielleicht auswendig. Du warst mitten in „documento“, wolltest dir ein paar Tastenanschläge sparen und plötzlich stand da „document“ mit einem Leerzeichen dahinter.

Ganz schön viel Aufwand für einen einzigen Vokal.

In [Hydor](/), einer App für die Arbeit mit KI-Agenten, kann der Rest eines Wortes schon beim Tippen einer Nachricht in Grau erscheinen. Achte im spanischen Beispiel darauf, was nach „docu“ passiert. Bis dahin kennt das Modell schon fast den ganzen Satz, angefangen mit „Buenos días“. Da ist es schon, das „mento“ mit dem kleinen o am Ende.

<!-- figure: typing -->

Ein Druck auf <kbd>Tab</kbd> und du bist beim nächsten Wort. Sagen wir, du möchtest noch „por favor“ anhängen. Sobald du das Komma tippst, verschwindet das Leerzeichen, das mit dem Vorschlag kam, ganz von selbst. Da steht „documento, por favor“, ohne dass du ein einziges Mal die Rücktaste brauchst.

## Zur Autovervollständigung gehört auch, mal still zu sein

Nimm einen ganz alltäglichen Satzanfang wie „Thank you for your“. Help? Patience? Time? Dir fällt bestimmt ein Dutzend Möglichkeiten ein. Die Autovervollständigung muss entscheiden, ob auch nur eine davon gut genug ist, um dich beim Schreiben zu unterbrechen.

[Grayling](https://github.com/algoprog/grayling), die Software hinter Hydors Wortvorschlägen, trifft zwei Entscheidungen. Zuerst wählt sie eine Ergänzung aus, die zu den Buchstaben passt, die du schon getippt hast. Dann prüft sie, ob sich das Modell seiner Sache sicher genug ist, um dir die Ergänzung zu zeigen.

In den [Beispielen des kleinen Modells](https://huggingface.co/algoprog/grayling-49m) kommt „mento“ auf **0,77**. Nach „Thank you for your“ kommt der Vorschlag „help.“ auf **0,06**. Wenn das kleine Modell allein arbeitet, liegt die Schwelle standardmäßig bei **0,24**. Beim zweiten Beispiel blinkt also nur der Cursor.

Das kleine Modell hat 48,8 Millionen Parameter. Auf Computern mit genug Platz für ein zweites Modell kann Grayling zusätzlich Qwen3.5-0.8B einsetzen. Beide verwenden denselben Tokenizer. So können sie genau denselben Wortteilen Wahrscheinlichkeiten zuweisen. Kombiniert Grayling die beiden Modelle, entscheidet ein trainiertes Gate bei jedem Schritt, wie viel Gewicht jedes Modell bekommt.

Das alles passiert auf deinem Computer. Du kannst die Bitte noch umformulieren oder ganz verwerfen. Wenn du auf **Senden** drückst, geht deine Nachricht an das Modell deiner Wahl.

Bitte doch mal in zwei Sprachen um denselben kleinen Gefallen. Wie weit kommst du jeweils im Satz, bis sich dein kleiner Finger auf die Suche nach Tab macht?
