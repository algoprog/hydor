---
title: Claude Code hat eine Frage. Du bist gerade essen.
description: Mit Hydor arbeiten Claude Code und Codex auf deinem Computer weiter. Was du entscheiden musst, landet auf deinem Handy.
date: 2026-10-30
tags: Produkt, Einführung
cover: /img/blog/meet-hydor/cover.webp
coverAlt: Über einem dunklen Wasserbecken schwebt das Ω von Hydor, geformt aus klarem Wasser.
og: /img/blog/meet-hydor/og.jpg
order: 5
---

Um 12:04 Uhr bittest du Claude Code, einen Fehler an der Kasse deines Onlineshops zu beheben, und gehst Mittag essen.

Um 12:05 Uhr hat Claude Code eine Frage.

> Darf ich alle Tests laufen lassen?

Um 13:02 Uhr bist du wieder da und klickst auf „Ja“.

Ganz schön lange Mittagspause für einen Computer.

Wir haben Hydor entwickelt, damit du auch unterwegs mitbestimmen kannst, was deine KI-Agenten tun. Die App ist kostenlos und läuft auf Mac, Windows und Linux. Du kannst Claude Code mit deinem Claude-Abo nutzen, Codex mit deinem ChatGPT-Abo oder beide mit einem [gemeinsamen Memory](/blog/how-hydor-remembers) fürs Projekt.

Sagen wir, du hast Claude Code erlaubt, Dateien zu bearbeiten. Vor jedem Befehl soll es dich aber fragen. Wenn dein Computer wach bleibt und du [Benachrichtigungen auf dem Handy eingerichtet hast](/docs/remote-access), erreicht dich die Frage, während du noch für ein Sandwich anstehst.

<!-- figure: phone -->

Du öffnest die Sitzung und siehst nach, was sich geändert hat. Hat der Agent den Fehler an der Kasse behoben oder einfach den Test gelöscht, der ihn aufgedeckt hat? Du siehst genau, welche Zeilen er bearbeitet hat. Sieht die Lösung gut aus, gib den Testlauf frei. Kommt dir etwas komisch vor, schreib ihm gleich dort eine Nachricht.

## Was passiert, wenn du den Tab schließt?

Schließ ihn ruhig, sobald du den Testlauf freigegeben hast. Die Tests laufen an deinem Schreibtisch. Wenn du auf dem Heimweg den Empfang verlierst, laufen sie weiter.

Entscheidend ist, welches Programm den Agenten am Laufen hält. Hydor startet für jede [laufende Sitzung](/docs/how-it-works#how-a-session-runs) ein eigenes kleines Programm. Dieser Runner hält die Ein- und Ausgabekanäle des Agenten offen. Claude Code schickt ihm einen Strom von JSON-Ereignissen. Codex kommuniziert über `codex app-server`. Über eine WebSocket-Verbindung siehst du im Browser live, was passiert.

Sobald du wieder Empfang hast, wird es knifflig. Im Protokoll des Agenten kannst du nachlesen, was er geändert hat. Ein Befehl, der noch läuft, oder eine Frage, die auf deine Freigabe wartet, fehlt aber womöglich in der Datei. Hydor schließt diese Lücken mit den Daten aus dem laufenden Ereignisstrom. Selbst nach einem Neustart kann sich der Hydor-Server wieder mit dem Runner verbinden und die verpassten Ereignisse nachspielen.

Wenn du dich wieder hinsetzt, kannst du vielleicht schon die Lösung prüfen.

Probier’s mit einer Aufgabe, die du sonst bis nach der Mittagspause liegen lässt. Starte sie, kurz bevor du gehst.
