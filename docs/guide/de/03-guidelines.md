# Agentenrichtlinien

Agentenrichtlinien legen fest, woran sich jeder Agent hier halten soll: wie du gern arbeitest, was er immer oder nie tun soll und wie er mit dir sprechen soll. Ein Text gilt für jeden Agenten (Claude Code, Codex, Custom und die Agenten, die ACP sprechen). Du kannst ihn für alle Sitzungen, für ein Projekt oder für eine einzelne Sitzung schreiben.

![Einstellungen → Agentenrichtlinien: woran sich jede Sitzung hält, und die Richtlinien jedes Projekts](images/guidelines.webp)

## Was Richtlinien sind

Richtlinien sind einfache Sätze, die die App dem Agenten beim Start einer Sitzung mitgibt, noch vor deiner ersten Nachricht: „Antworte in verständlichem Deutsch und erkläre Fachbegriffe“, „Frag nach, bevor du etwas löschst“, „Speichere alles, was du erstellst, in ~/Work“, „Schreibe in neuer Rechtschreibung“. Der Agent hält sich während der ganzen Sitzung daran.

Du musst nicht wissen, wie jeder Agent seine Anweisungen liest. Claude Code und Codex haben dafür jeweils eigene Dateien (CLAUDE.md und AGENTS.md), und andere Agenten haben wieder ihre eigenen Wege. Die App gibt deine Richtlinien selbst an jeden von ihnen weiter, deshalb reicht ein Text für alle.

Was du in der Unterhaltung verlangst, hat immer Vorrang: Wenn in deinen Richtlinien „kurze Antworten“ steht und du einen ausführlichen Bericht anforderst, bekommst du den Bericht.

## Die drei Ebenen

Richtlinien gibt es auf drei Ebenen, von der allgemeinsten bis zur spezifischsten:

1. **Für alle Sitzungen**: jeder Agent, in jeder Sitzung. Festgelegt unter [Einstellungen → Agenten → Agentenrichtlinien](/settings?s=guidelines).
2. **Für ein Projekt**: jede Sitzung in diesem [Projekt](/guide/projects). Festgelegt in den Projektdetails (Tab **Einstellungen**), im Feld **Agentenrichtlinien**.
3. **Für eine Sitzung**: nur diese Sitzung. Festgelegt auf der Startseite (**Optionen → Richtlinien**), bevor sie beginnt, oder später über das Menü der Sitzung (⋯) → **Sitzungseinstellungen → Richtlinien**.

Ein Agent bekommt alle Ebenen, die für seine Sitzung gelten, in dieser Reihenfolge. Wenn zwei sich widersprechen, gewinnt die spezifischere: die Richtlinien einer Sitzung vor denen ihres Projekts, die eines Projekts vor denen für alle Sitzungen. (Das (i) neben **Für eine Sitzung** in den Einstellungen sagt dasselbe.)

```mermaid
flowchart TD
  A[Richtlinien für alle Sitzungen] --> D[Woran sich der Agent in einer Sitzung hält]
  B[Richtlinien des Projekts] --> D
  C[Richtlinien dieser Sitzung] --> D
  D --> E[Bei Widerspruch: die Sitzung vor dem Projekt vor allen Sitzungen]
  F[Was du in der Unterhaltung verlangst] --> G[Hat immer Vorrang]
```

## Richtlinien für alle Sitzungen schreiben

1. Öffne [Einstellungen → Agenten → Agentenrichtlinien](/settings?s=guidelines).
2. Schreibe unter **Für alle Sitzungen**, was jeder Agent über dich und deine Arbeitsweise wissen soll.
3. Klicke auf **Speichern**.

Unter dem Feld bietet **Ausgangspunkt …** ein paar fertige Arten an, wie Agenten mit dir sprechen können (**Verständliche Sprache, kurze Antworten, Fachbegriffe erklären**, **Herzlich und ermutigend: Ich bin neu in diesem Bereich**, **Kurz und technisch**). Wenn du eine auswählst, wird sie als Zeile hinzugefügt („So sollst du mit mir sprechen: …“), die du vor dem Speichern noch ändern kannst. **Speichern** bleibt abgeblendet, bis du etwas änderst; **Änderungen rückgängig machen** stellt das zuletzt Gespeicherte wieder her.

Jede Ebene fasst bis zu 20.000 Zeichen. Halte sie möglichst kurz: Jede Sitzung liest alles, und ein paar klare Zeilen wirken besser als ganze Seiten.

## Einem Projekt Richtlinien geben

Jedes Projekt hat eigene Richtlinien für die Arbeit, die du darin aufbewahrst: für wen sie ist, in welchem Stil geschrieben wird und welche Regeln im Projekt gelten.

1. Klicke in der Seitenleiste mit den Sitzungen auf den Namen des Projekts (es öffnen sich die **Projektdetails**) und öffne dann den Tab **Einstellungen**.
2. Schreibe in das Feld **Agentenrichtlinien: Woran sich jeder Agent darin hält**.
3. Speichere das Projekt.

![Der Tab „Einstellungen“ eines Projekts: Das Feld „Agentenrichtlinien“ mit der Überschrift „Woran sich jeder Agent darin hält“ enthält, woran sich jede Sitzung im Projekt hält](images/guidelines-project.webp)

Du kannst sie auch schon beim Anlegen eines Projekts schreiben: Klicke im Fenster **Neues Projekt** auf **Weitere Optionen** und schreibe dann in **Agentenrichtlinien**. Unter **Einstellungen → Agenten → Agentenrichtlinien → Für ein Projekt** siehst du alle Projekte, die Richtlinien haben, jeweils mit der ersten Zeile (**Alle anzeigen**, wenn es viele sind); mit einem Klick öffnest du das Projekt.

In einer Gruppe (einem Projekt, das mehrere Projekte zusammenfasst) halten sich die Sitzungen an die eigenen Richtlinien der Gruppe und lesen, was jedes Projekt in der Gruppe verlangt, als Teil der Arbeit mit diesem Projekt.

## Richtlinien für eine Sitzung

### Bevor sie beginnt

1. Öffne auf der Startseite **Optionen** (neben dem Nachrichtenfeld).
2. Klicke auf **Richtlinien**. Ein Dialog öffnet sich bei **Diese Sitzung**.
3. Schreibe, woran sich nur diese Sitzung halten soll, und klicke auf **Speichern**. Der Optionen-Chip zeigt dann **Für diese Sitzung**.

![Der Dialog „Richtlinien“ auf der Startseite: „Diese Sitzung“ enthält, woran sich nur die Sitzung hält, die du gerade startest, und „Alle Sitzungen“ ist ein Tab daneben](images/guidelines-session.webp)

Derselbe Dialog zeigt auch die Richtlinien des Projekts (wenn du ein Projekt gewählt hast) und die für alle Sitzungen, jeweils auf einem eigenen Tab. So siehst du alles, woran sich der Agent hält, und kannst auch diese ändern. Ein Punkt auf einem Tab bedeutet, dass es auf dieser Ebene Richtlinien gibt.

### In einer laufenden Sitzung

1. Öffne das Menü der Sitzung (⋯) → **Sitzungseinstellungen → Richtlinien**.
2. Ändere **Diese Sitzung** (oder die des Projekts oder die für alle Sitzungen) und klicke auf **Speichern**.

Eine Änderung gilt ab deiner nächsten Nachricht. So übernimmt jeder Agent sie:

- **Claude Code und Codex** lesen ihre Anweisungen beim Start. Wenn du deine nächste Nachricht sendest, startet die App den Agenten deshalb unauffällig mit den neuen Richtlinien neu; die Unterhaltung geht dort weiter, wo sie war.
  - Das wartet, solange der Agent mitten in einem Zug ist, auf ein Ziel hinarbeitet oder im Hintergrund Arbeit läuft: Es geschieht, sobald er im Leerlauf ist.
- **Custom** liest sie ohnehin vor jedem Zug.
- **Andere Agenten** (Gemini CLI, OpenCode und die übrigen) übernehmen geänderte Richtlinien erst in ihrer nächsten Sitzung.

## Was gute Richtlinien ausmacht

- **Sag klar, was du willst**: „Frag mich, bevor du etwas installierst“ ist klarer als „sei vorsichtig“.
- **Das Dauerhafte gehört hierher, die Aufgabe in die Nachricht**: Richtlinien sind für das, was jedes Mal gilt.
- **Nimm die passende Ebene**: Wie du angesprochen werden möchtest, gehört zu den Richtlinien für alle Sitzungen, die Regeln eines Projekts in das Projekt, eine einmalige Vorgabe in die Sitzung.
- **Halte sie aktuell**: Wenn ein Agent immer wieder etwas tut, das du nicht willst, füge eine Zeile hinzu.

Einige Beispiele:

- Für alle Sitzungen: „Antworte in verständlichem Deutsch. Erkläre Fachbegriffe beim ersten Mal. Frag nach, bevor du Dateien löschst oder etwas aus diesem Computer hinaus sendest.“
- Für ein Projekt „Abschlussarbeit“: „Zitiere im APA-Stil. Die Arbeit handelt von der Milchwirtschaft in Griechenland. Lege Entwürfe im Ordner „Entwürfe“ ab.“
- Für eine Sitzung: „Verwende nur die Standardbibliothek von Python.“

## Wie die Agenten mit dir sprechen

Die Einstellung, die früher **Wie die Agenten mit dir sprechen** hieß (unter Einstellungen → Funktionen → Assistenten, jetzt Deine Agenten), ist jetzt Teil der Richtlinien für alle Sitzungen: Was du dort geschrieben hattest, wurde dorthin verschoben, als Zeile, die mit „So sollst du mit mir sprechen:“ beginnt. Ändere oder entferne sie dort.

## CLAUDE.md und AGENTS.md

Claude Code und Codex lesen außerdem eigene Anweisungsdateien: CLAUDE.md (Claude Code) und AGENTS.md (Codex), in deinem Home-Ordner für alle Sitzungen und im Ordner eines Projekts für die Sitzungen, die dort arbeiten. Sie funktionieren weiterhin wie bisher. Wer solche Dateien in einem Repository pflegt, um sie mit allen zu teilen, die daran arbeiten, kann sie hier trotzdem bearbeiten:

1. Öffne [Einstellungen → Agenten → Agentenrichtlinien](/settings?s=guidelines).
2. Öffne **Anweisungsdateien** in der letzten Gruppe, unter **Für eine Sitzung** (der Hinweis lautet „CLAUDE.md und AGENTS.md im Ordner eines Projekts“; das (i) erklärt, warum sie hier stehen).
3. Wähle den Ordner, dann **Claude Code** oder **Codex** und die Datei, die du bearbeiten möchtest (oder **Erstellen** sie).

Die Liste zeigt jede Datei, die der Agent für eine Sitzung in diesem Ordner liest, in der Reihenfolge, in der er sie liest. Für die meisten Menschen sind die Richtlinien einfacher: Sie gelten für jeden Agenten und brauchen keine Dateien.

## Einen Agenten fragen

- „Füge zu meinen Richtlinien hinzu, dass du immer auf Griechisch antworten sollst.“
- „Welche Richtlinien befolgt diese Sitzung?“
- „Gib meinem Projekt Abschlussarbeit die Richtlinie: Zitiere im APA-Stil.“
- „Entferne die Zeile über die neue Rechtschreibung aus meinen Richtlinien.“
- „Verwende nur in dieser Sitzung keine Bibliotheken außerhalb der Standardbibliothek.“
