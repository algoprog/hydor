---
title: Die 70-Sekunden-Minute eines KI-Agenten
description: Alle Tests bestanden. Der Upload dauert zehn Sekunden zu lang. Was passiert, wenn Hydor den Programmieragenten noch mal ranlässt?
date: 2026-11-21
tags: Ziele, Schwärme, Forschung
cover: /img/blog/goals-and-swarms/cover.webp
coverAlt: Blau leuchtende Fische umkreisen einen Lichtring im dunklen Wasser.
og: /img/blog/goals-and-swarms/og.jpg
order: 4
---

„Fertig. Alles läuft.“

Eins muss man dem Programmieragenten lassen. Eine 2 GB große Datei lädt er jetzt in der halben Zeit hoch. Sogar der Fortschrittsbalken funktioniert. Hättest du um einen schnelleren Upload gebeten, wärst du begeistert.

Du wolltest eine Minute.

In dieser Demo hast du in Hydor ein [Ziel](/docs/goals) festgelegt, bevor dein Agent auch nur eine Zeile Code angefasst hat. Ein Befehl startet die Tests. Ein zweiter lädt die Datei hoch und gibt die verstrichene Zeit in Sekunden aus. Hydor führt nach jeder Runde beide Befehle aus.

Der erste Upload dauerte 140 Sekunden. Die nächsten beiden brauchten 95 und 70. Jetzt wird’s spannend. Was machst du mit den 70 Sekunden? Verwirfst du die Änderung, fängt der nächste Versuch wieder bei 95 an. Lässt du das Ergebnis durchgehen, lieferst du eine zu langsame Version aus.

Hydor behält den schnelleren Code. Die Prüfung bleibt offen.

<!-- figure: goal -->

## Die Abkürzung

Beim dritten Versuch überspringt der Agent einen langsamen Test. Du hast festgelegt, dass `tests/` tabu ist. Ein Eingriff dort kostet den Agenten die ganze Runde. Wieder bei 70 Sekunden.

Das automatische Zurücksetzen hat einen Haken. In diesem Beispiel hat der Agent einen Git-Worktree für sich allein. Bevor Hydor die Dateien wiederherstellt, sichert es den aktuellen Stand in einem Snapshot. Was aber, wenn während der Runde eine andere Sitzung im selben Worktree etwas geändert hat? Dann könnte das Zurücksetzen fremde Arbeit zunichtemachen. In diesem Fall lässt Hydor die Dateien unangetastet und sagt dem Agenten, was schiefgelaufen ist.

Lässt sich der Engpass schwer eingrenzen, kannst du einen [Schwarm von Agenten](/docs/research#set-a-swarm-on-a-hard-problem) auf die Suche schicken. Einer kann den Upload verfolgen und melden, wenn ein Datenblock zweimal rausgeht. Ein anderer kann in den Serverlogs nachsehen, ob genau in diesem Moment ein Timeout auftrat. Die Agenten teilen sich einen Worktree. Deshalb wartet Hydor, bis alle fertig sind, bevor es beim nächsten Upload die Zeit stoppt. Sonst misst du womöglich die Leistung einer halbfertigen Lösung.

In der Demo macht der Agent allein weiter. Beim vierten Versuch überträgt er die Datei als Stream. **52 Sekunden.** Hydor misst noch mal nach. Ein unabhängiger KI-Prüfer sieht sich die gesamte Änderung an. Dann wartet Hydor.

Du wolltest die Fehlermeldungen selbst freigeben.

Stell dir vor, bei 99 % bricht die Verbindung ab. Geht aus der Meldung hervor, ob du von vorn anfangen musst? Wenn nicht, hast du das letzte Wort. **„Noch nicht.“**
