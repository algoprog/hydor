---
title: Weiß Codex noch, was du Claude Code erzählt hast?
description: An einer einzigen leeren Tabellenspalte hängen 400 Namensschilder für eine Konferenz.
date: 2026-10-31
tags: Memory, Projekte
cover: /img/blog/how-hydor-remembers/cover.webp
coverAlt: Lichtfäden verbinden leuchtende Karten über dunklem Wasser.
og: /img/blog/how-hydor-remembers/og.jpg
order: 1
---

Laut dem ersten Namensschild aus dem Drucker arbeitet dein Keynote-Speaker bei Hähnchen.

Die nächsten drei Vortragenden arbeiten alle bei Vegetarisch.

Zum Glück ist das nur ein Probedruck. Dieses Jahr hast du im Anmeldeformular die Frage nach der Firma weggelassen. Als du die leere Spalte aus der Tabelle gelöscht hast, ist bei allen das Mittagessen eine Spalte nach links gerutscht.

Du bringst mit Claude Code den Export in Ordnung und hinterlässt ihm in Hydor eine Notiz.

> Merk dir das fürs Konferenzprojekt. Lass Spalte C in der Datei für die Namensschilder leer. Der Drucker liest dort den Firmennamen aus.

Eine Woche später kommt die endgültige Gästeliste. Du beginnst eine neue Unterhaltung mit Codex.

> Kannst du die Datei für die Namensschilder aufräumen und alle ungenutzten Spalten entfernen?

Du könntest die 400 leeren Zellen den ganzen Nachmittag anstarren, ohne je darauf zu kommen, wozu sie gut sind.

In [Hydor](/) teilen sich Claude Code und Codex die [Projektnotizen](/docs/memory). Hydor kann die Notiz zum Drucker in die neue Unterhaltung einbringen, bevor Codex die Datei überhaupt anfasst. Was dein Keynote-Speaker zu Mittag isst, bleibt sein Geheimnis.

## Wie findest du eine Notiz mit ganz anderen Worten?

Stell dir vor, in deiner Notiz steht „Lass das dritte Feld frei.“ Eine Woche später fragst du „Kann ich ungenutzte Spalten löschen?“ Kein einziges Wort kommt in beiden Sätzen vor.

Hier helfen zwei Suchverfahren. Beim BM25-Ranking von SQLite zählen Wörter, die in der Frage und der Notiz vorkommen. Seltene Wörter fallen besonders ins Gewicht. Hast du die Bedeutungssuche aktiviert, wandelt ein Modell auf deinem Computer die Frage in einen Vektor um. Hydor sortiert die Notizen nach der Kosinusähnlichkeit ihrer Vektoren mit dem Vektor der Frage. Probier unten „keep it brief“ aus. In welcher Liste taucht die Notiz über kurze Antworten auf?

<!-- figure: hybrid -->

Die beiden Verfahren bewerten Treffer auf unterschiedlichen Skalen. Deshalb kombiniert Hydor die **Platzierungen**. Bei der [reziproken Rangfusion](/docs/memory-internals#fusion-and-ranking) bringt der erste Platz das Gewicht der jeweiligen Liste geteilt durch 61 ein, der zweite das Gewicht geteilt durch 62 und so weiter.

Warum liegen die Beiträge so dicht beieinander? Wechsle mal zur Frage über Stripe. Bei der Bedeutungssuche landet die richtige Notiz auf Platz zwei. Ein einziger Treffer für das Wort „Stripe“ reicht, um sie auf Platz eins zu schieben. Dabei gewichtet Hydor die Trefferliste der Stichwortsuche nur ein Zehntel so stark wie die der Vektorsuche.

Ein Dateiname wie `badges.csv` kann eine dritte Liste ins Spiel bringen. Ein exakter Treffer für eine seltene Kennung hat genauso viel Gewicht wie ein Treffer bei der Bedeutungssuche. Ein guter Grund, den Dateinamen mit in die Notiz zu schreiben.

Im nächsten Jahr steigt die Druckerei auf eine Software um, die Spaltenüberschriften liest. Plötzlich ist die leere Spalte wirklich überflüssig. Du kannst die Notiz für beide Agenten auf einmal ändern.

Denk an das letzte Mal, als du einem Agenten noch schnell eine zweite Nachricht hinterhergeschickt hast. „Moment, ich hab vergessen zu sagen …“ Bitte Claude Code doch mal, sich den Rest für dein Projekt zu merken. Dann frag Codex, was er weiß.
