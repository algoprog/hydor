# Projekte und Wissen

Ein Projekt hält eine Arbeit zusammen: ihre Sitzungen, einen Ordner für ihre Dateien (und weitere Ordner von dir, mit denen sie arbeitet), was Agenten sich dazu merken (Notizen, ein Wiki und eigene Dokumente), die Agentenrichtlinien, denen jeder Agent darin folgt, eigene Skills, den Agenten, als der die Sitzungen beginnen, und eigene Agenten. Gemeinsames Wissen enthält die Dokumente und Ordner, die du einmal hinzufügst, damit jede Sitzung sie durchsuchen und die gelesene Datei und Seite zitieren kann. Dieses Thema behandelt die Seite „Projekte“, die Details eines Projekts, das Erstellen und Verwenden von Projekten und Gruppen, ihre eigenen Skills, das Teilen eines Projekts mit anderen, das Senden an einen anderen Computer und die Dokumente, die Agenten durchsuchen.

![Die eigene Seite eines Projekts: seine Sitzungen, seine neuesten Dateien und was jede Sitzung darin bekommt, unter seinen Tabs](images/projects.webp)

## Was ein Projekt ist

Ein Projekt ist eine Arbeit mit allem, was dazugehört, wie Projekte in ChatGPT oder Claude. Eine Steuererklärung, eine Abschlussarbeit, ein Garten, eine Website: Jedes davon kann ein Projekt sein. Auf der Startseite wählst du ein Projekt über seinen Namen statt über einen Ordner, und jede Sitzung, die du darin startest:

- **arbeitet im Ordner des Projekts**. Dem Agenten wird gesagt, dass dieser Ordner die Dateien des Projekts enthält und dass er alles, was er für das Projekt erstellt, dort ablegen soll. Mit deiner ersten Nachricht erfährt er außerdem, was gerade darin liegt (das zuletzt Geänderte zuerst). Sie arbeitet auch mit den anderen Ordnern, mit denen das Projekt arbeitet, wo sie sich befinden: Claude Code arbeitet in ihnen wie im eigenen Ordner, anderen Agenten wird gesagt, wo sie liegen;
- **folgt den Richtlinien des Projekts**: was jeder Agent im Projekt wissen sollte, etwa für wen die Arbeit gemacht ist, wie gearbeitet wird und was zu beachten ist (siehe [Agentenrichtlinien](/guide/guidelines));
- **bekommt die eigenen Skills des Projekts** zusammen mit deiner Skill-Bibliothek: aufgeschriebene Methoden dafür, wie seine Arbeit gemacht wird, die Agenten laden, wenn eine Aufgabe sie erfordert (siehe [Einem Projekt eigene Skills geben](#give-a-project-skills-of-its-own));
- **startet als Agent des Projekts**, wenn das Projekt einen hat (siehe [Agenten](/guide/agents));
- **erinnert sich an das, was frühere Sitzungen im Projekt gelernt haben**: Agenten führen Notizen zu einem Projekt anhand seines Ordners, sodass die Sitzungen eines Projekts sie gemeinsam nutzen (siehe [Memory](/guide/memory));
- **durchsucht die eigenen Dokumente des Projekts** und auch das Gemeinsame Wissen, sofern das Projekt das nicht ausschaltet (siehe [Welche Sitzungen welches Wissen durchsuchen](#which-sessions-search-which-knowledge)).

Sitzungen gehören zu einem Projekt, je nachdem, wo sie arbeiten. Jede Sitzung, die im Ordner des Projekts oder in einem Ordner darin arbeitet, gehört zum Projekt, egal wo sie gestartet wurde: in Hydor, in Claude Code oder in Codex. Liegt der Ordner eines Projekts im Ordner eines anderen, bekommt das innere Projekt die Sitzung. Eine Sitzung in einem Worktree zählt für den Ordner, aus dem der Worktree erstellt wurde, und ein Projekt, dessen Ordner dein Home-Ordner ist, bekommt nur die Sitzungen im Home-Ordner selbst. Wenn du also ein Projekt für einen Ordner anlegst, in dem du schon arbeitest, kommen seine früheren Sitzungen sofort in das Projekt (die Seitenleiste zeigt sie unter dem Projekt, nicht als Ordnergruppe), und eine Sitzung, die Hydor im Ordner eines Projekts startet (von der Startseite, durch eine Geplante Aufgabe, eine App oder die API), startet im Projekt, mit seinen Richtlinien, Skills und seinem Wissen von der ersten Runde an. Du kannst eine Sitzung auch selbst in ein anderes Projekt verschieben, ohne zu ändern, wo sie arbeitet: siehe [Eine Sitzung in ein anderes Projekt verschieben](#move-a-session-to-another-project).

Ein Projekt kann auch andere Projekte zusammenbringen. Das ist eine **Gruppe**: siehe [Projekte in einer Gruppe zusammenbringen](#bring-projects-together-in-a-group).

## Die Details eines Projekts öffnen

Wo die Details eines Projekts erscheinen, hängt davon ab, wo du gerade bist. Im Bereich **Projekte** (auf der Seite „Projekte“ oder auf der Seite eines Projekts) sind sie die eigene Seite des Projekts, anstelle der Liste. Von überall sonst (einer Sitzung, den Einstellungen …) öffnen sie sich in einem Fenster über der Seite, auf der du bist; diese bleibt abgedunkelt dahinter. Es gibt mehrere Wege dorthin:

- **Von der Seite „Projekte“**: Klicke auf die Karte eines Projekts (siehe [Alle Projekte finden](#find-all-your-projects)). Die Seite des Projekts öffnet sich.
- **Aus der Seitenleiste**: Klicke in der Sitzungsliste auf den Namen des Projekts in seiner Überschrift (öffne auf dem Smartphone zuerst die Seitenleiste, denn sie ist ein Menü, das sich einblendet, und tippe dann auf den Namen; das Menü schließt sich und die Details füllen den Bildschirm). Auch sein Menü ⋯ hat **Projektdetails**, als ersten Eintrag. Der kleine Pfeil neben dem Namen klappt die Sitzungen des Projekts ein oder aus.
- **Vom Suchfeld**: Gib den Namen des Projekts in das Suchfeld ein (Ctrl+K oder ⌘K auf dem Mac) und wähle es aus. Im Bereich „Projekte“ öffnet sich seine Seite, anderswo das Fenster. Ein Projekt ohne Sitzungen hat noch keine Überschrift in der Seitenleiste, daher erreichst du es über das Suchfeld und die Seite „Projekte“ (ein gerade erstelltes Projekt öffnet sich von selbst).
- **Von einem Link**: Auch ein Link zu einem Projekt in einer Benachrichtigung oder in der Antwort eines Agenten, dem du von einer anderen Seite aus folgst, öffnet das Fenster darüber.
- **Über die Adresse**: Wenn du `/projects/<id>` eingibst oder neu lädst, auf Wunsch mit einem Tab dahinter, öffnet sich die Seite des Projekts.

Seite und Fenster zeigen dasselbe:

- **Die Kopfzeile**, in der Farbe des Projekts: auf der Seite des Projekts oben links ein Pfeil (**Alle Projekte**); dann sein Zeichen und sein Name und darunter, worum es geht (sein Ordner, wenn es keine Beschreibung hat; bei einer Gruppe steht „Führt zusammen“ und die Namen ihrer Projekte). Rechts startet **Neue Sitzung** eine Sitzung im Projekt (auf dem Handy der Stift), und **Mehr** (⋯) enthält das Menü des Projekts (siehe [Das Menü des Projekts](#the-projects-menu)). Das Fenster hat außerdem ✕, womit du es schließt.
- **Seine Tabs**: **Übersicht**, **Dateien**, **Memory**, **Skills**, **Agenten**, **Regeln** und **Einstellungen** (siehe [Details eines Projekts](#a-projects-details)).

**Auf der Seite des Projekts** führt der Pfeil zurück zur Seite „Projekte“, ebenso die Zurück-Funktion des Browsers; ein ✕ gibt es nicht. Der Tab, auf dem du bist, steht in der Adresse der Seite (`/projects/<id>/files`, `/projects/<id>/memory` …), sodass er beim Neuladen oder über einen Link erhalten bleibt. Das gilt auch für einen Ordner, den du im Tab **Dateien** öffnest, und „Zurück“ führt wieder aus ihm heraus. Ein Link dort zu einem anderen Projekt (einem, das eine Gruppe zusammenführt) öffnet die Seite dieses Projekts. Wenn du das Projekt löschst, kommst du zurück zur Seite „Projekte“.

**Das Fenster** schließt sich mit ✕, mit Esc oder mit einem Klick auf die abgedunkelte Seite außerhalb. Auch der Wechsel zu einer anderen Seite schließt es: etwa wenn du ein Dokument im Tab **Dateien** öffnest oder einem Link folgst. Auf dem Handy füllt das Fenster den Bildschirm. Esc schließt zuerst ein Menü oder einen Dialog über dem Fenster und danach das Fenster.

## Alle Projekte finden

**Projekte** in der Werkzeugleiste (direkt vor **Dateien**; auf dem Smartphone im Raster der Werkzeuge im Menü der Seitenleiste) öffnet die Projekte-Seite, oder gehe zu [/projects](/projects). Sie listet jedes Projekt als Karte auf, über die ganze Breite der Seite, ohne Spalte neben der Werkzeugleiste. Der Titel zeigt, wie viele es sind.

- **Neues Projekt** erstellt eines (siehe [Ein Projekt erstellen](#make-a-project)). Sein ▾ bietet **Neues Projekt** und **Neue Gruppe von Projekten …**, wofür zwei Projekte zum Verbinden nötig sind (siehe [Eine Gruppe erstellen](#make-a-group)).
- **Projekt suchen** filtert die Karten beim Tippen, nach Name, Beschreibung und Ordner.
- Die Schaltfläche daneben sortiert sie: **Letzte Aktivität** (das zuletzt aktive Projekt zuerst, die übliche Reihenfolge), **Name** oder **Meiste Sitzungen**. Dieser Browser merkt sich deine Wahl.

Jede Karte zeigt:

- ein Band in der Farbe des Projekts mit seinem Zeichen und Chips: **Gruppe** für eine Gruppe sowie **Von Claude Code** oder **Von Codex** für ein Projekt, das Hydor gefunden hat (siehe [Aus Claude Code und Codex erkannte Projekte](#projects-found-in-claude-code-and-codex));
- seinen Namen, worum es geht (eine Gruppe sagt „Bringt … zusammen“ und nennt die Namen ihrer Projekte) und seinen Ordner;
- was es enthält: seine Sitzungen, Dokumente, Skills und Dateien, und „Mit 2 Personen geteilt“, sobald du es teilst;
- „In Bearbeitung: 2“, solange seine Sitzungen arbeiten, und einen Punkt, wenn seit deinem letzten Blick eine Sitzung abgeschlossen wurde;
- wann es zuletzt in Arbeit war, kleine Balken für die Nachrichten der letzten vier Wochen und was die Tokens dieser Wochen zu API-Preisen kosten würden, etwa „$12.40“ (zeige darauf, um zu sehen, wie viele Tokens das sind; siehe [Wie Kosten geschätzt werden](/guide/usage#how-costs-are-estimated)).

Zeige mit der Maus auf eine Karte (auf einem Touchscreen sind sie immer da): Mit **Neue Sitzung** startest du eine Sitzung im Projekt, und unter **Mehr** (⋯) findest du das Menü des Projekts: **Ordner unter „Dateien“ öffnen**, in der Desktop-App **Im Finder anzeigen**, **Im Datei-Explorer anzeigen** oder **Im Ordner anzeigen**, **Nur Projektsitzungen in der Seitenleiste**, **Mit anderen teilen**, **An anderen Computer senden …** (sobald du einen weiteren Computer hast; siehe [Ein Projekt an einen anderen Computer senden](#send-a-project-to-another-machine)) und **Projekt löschen** (siehe [Das Menü des Projekts](#the-projects-menu)). Ein Projekt, das mit einer Kopie auf einem anderen Computer synchron gehalten wird, zeigt seinen Stand auf seiner Karte in einer Zeile wie „Synchron mit GPU box · vor 2 Min.“. Klicke irgendwo sonst auf eine Karte, um die eigene Seite des Projekts zu öffnen, mit einem Pfeil zurück zu allen Projekten (siehe [Die Details eines Projekts öffnen](#open-a-projects-details)). Ziehe Dateien von deinem Computer auf eine Karte, um sie in den Ordner des Projekts zu legen.

Unter den Karten listet **Ordner, in denen du arbeitest** die Ordner auf, in denen deine Sitzungen in letzter Zeit gearbeitet haben und die noch kein Projekt hat (siehe [Ordner, in denen du arbeitest, noch ohne Projekt](#folders-you-work-in-not-in-a-project-yet)). **Projekt erstellen** bei einem Ordner öffnet das Fenster **Neues Projekt** mit diesem Ordner; ✕ (**Kein Projekt: nicht mehr vorschlagen**) nimmt ihn für immer aus der Liste. Während einer Suche entfällt die Liste.

Ohne Projekte erklärt die Seite, was ein Projekt ist, und bietet **Neues Projekt** an. Eine Suche ohne Treffer sagt das auch.

## Ein Projekt erstellen

1. Klicke auf der Projekte-Seite auf **Neues Projekt** (siehe [Alle Projekte finden](#find-all-your-projects)). Oder klicke auf das **+** am Ende der Überschrift **Projekte** der Seitenleiste (es erscheint, wenn du über die Überschrift fährst, und ist auf einem Touchscreen immer da) und wähle **Neues Projekt …**. Auch die Filterschaltfläche der Seitenleiste (**Sitzungen filtern und gruppieren**) hat **Neues Projekt …**, ebenso das Ordnermenü der Startseite neben seiner Überschrift **Projekte** (siehe [Eine Sitzung in einem Projekt starten](#start-a-session-in-a-project)). Die Überschrift eines Ordners in der Seitenleiste hat **Zum Projekt machen**, ebenso jeder Ordner unter **Ordner, in denen du arbeitest** auf der Projekte-Seite (siehe [Ordner, in denen du arbeitest, noch ohne Projekt](#folders-you-work-in-not-in-a-project-yet)).
2. Fülle das Fenster aus:
   - **Name**: wie du das Projekt nennst, etwa „Steuern 2026“, „Der Garten“ oder „Abschlussarbeit“. Bis zu 60 Zeichen. Es ist das einzige Feld, das du ausfüllen musst. Das Quadrat daneben ist das Zeichen des Projekts, in der Farbe, die es bekommt: Klicke darauf, um eine andere der acht Farben auszuwählen (Bernstein, Blau, Grün, Rosa, Violett, Türkis, Orange, Schiefergrau). Wenn du keine auswählst, bekommen Projekte die Farben der Reihe nach.
   - **Dateien ablegen**: Wähle eine der beiden Möglichkeiten.
     - **In einem neuen Ordner** ist der Standard. Die App erstellt einen nach dem Projekt benannten Ordner.
     - **In einem Ordner, den ich bereits habe** verwendet einen bestehenden Projekt- oder Dokumentenordner auf diesem Computer unverändert. **Kürzlich verwendet, noch in keinem Projekt** bietet passende Ordner direkt an. **Ordner auswählen …** sucht nach Name oder Pfad. Ist der Name noch leer, wird der Ordnername übernommen. **Ändern** wählt einen anderen Ordner.
3. Optional öffnet **Weitere Optionen** die übrigen Angaben. Ein Punkt zeigt bereits ausgefüllte Optionen an:
   - **Worum es geht**: bis zu 300 Zeichen Beschreibung unter dem Namen.
   - **Agentenrichtlinien**: Zielgruppe, Arbeitsweise und Besonderheiten für jede Projektsitzung, etwa „Beträge in EUR. Ich bin in Griechenland selbstständig.“ Bis zu 20.000 Zeichen. Siehe [Agentenrichtlinien](/guide/guidelines).
   - **Andere Ordner, die es verwendet**: zusätzliche Arbeitsordner, ohne Kopieren der Dateien. **Ordner hinzufügen** erlaubt bis zu zwölf, ✕ entfernt die Zuordnung.
4. Schalte **Ein Agent dafür** ein, um einen Projektagenten erstellen zu lassen; siehe [Agenten](#agents). Anfangs ist es aus.
5. Klicke **Projekt erstellen** oder drücke Enter im Namensfeld.

Ein neuer Ordner kommt in einen Ordner **Projects** dort, wo auch die Aufgabenordner liegen: „Steuern 2026“ bekommt `~/Hydor/Projects/taxes-2026`, sofern du die Aufgabenordner nicht an einen anderen Ort verschoben hast (siehe [Aufgabenordner verschieben](/guide/agents#move-task-folders)). Ist dieser Name schon vergeben, wird `-2`, `-3` und so weiter angehängt. Erstellst du das Projekt auf der Seite „Projekte“, öffnet sich die Seite des neuen Projekts. Erstellst du es über die Seitenleiste, öffnen sich seine Details in einem Fenster über der Seite, auf der du gerade bist. Erstellst du es auf der Startseite, ist das neue Projekt für die Sitzung ausgewählt, die du gleich startest.

Zwei weitere Dinge legst du anschließend im Tab **Einstellungen** des Projekts fest: den Agenten, als den seine Sitzungen starten, und die Projekte, die es zusammenführt. Seine Notizen, sein Wiki und seine Dokumente findest du im Tab **Memory**, seine Skills im Tab **Skills** und weitere Ordner im Tab **Dateien** (siehe [Details eines Projekts](#a-projects-details)).

### Ein Projekt für einen vorhandenen Ordner

Wähle im Fenster **Neues Projekt** unter **Speicherort der Projektdateien** die Option **In einem Ordner, den ich bereits habe** und dann den Ordner: Das Projekt arbeitet darin, und es wird kein neuer Ordner erstellt. Ein Agent kann das auch tun: „Erstelle ein Projekt namens Shop für ~/code/shop“. Der eigene Ordner eines Projekts lässt sich nicht mehr ändern, sobald das Projekt erstellt ist, aber die Ordner, mit denen es arbeitet, schon: siehe [Dateien](#files). Sitzungen, die schon in diesem Ordner gearbeitet haben, gehören sofort zum Projekt. Wenn Hydor aus diesem Ordner schon ein Projekt erstellt hat (siehe [Projekte, die in Claude Code und Codex gefunden wurden](#projects-found-in-claude-code-and-codex)), machst du es mit einem eigenen Projekt für diesen Ordner zu deinem Projekt, so wie du es jetzt erstellst, mit deinem Namen, deiner Farbe, deiner Beschreibung und deinen Richtlinien. Es ist dasselbe Projekt mit seinen Sitzungen, und es sagt nicht mehr, wo es gefunden wurde.

### Aus Claude Code und Codex erkannte Projekte

Hydor listet die Sitzungen auf, die du außerhalb von Hydor in Claude Code und Codex hattest: in einem Terminal, in VS Code, in der Desktop-App von Claude oder in der Codex-App (siehe [Die Sitzungsliste](/guide/start#the-session-list)). Die Ordner, in denen du jetzt mit ihnen arbeitest, werden von selbst zu Hydor-Projekten, sodass deine Arbeit dort als Projekt mit ihren Sitzungen auf dich wartet.

- **Wann ein Ordner zum Projekt wird**: sobald mindestens zwei Sitzungen, die du selbst in Claude Code oder Codex gestartet hast, darin gearbeitet haben, in einem Terminal, in VS Code, in der Desktop-App von Claude oder in der Codex-App. Sitzungen, die ein Skript oder ein anderes Programm ausgeführt hat (etwa `codex exec` oder das Agent SDK), Sitzungen, die ein Agent für einen Teil seiner Arbeit gestartet hat (Subagenten), und Hydors eigene Sitzungen zählen nicht. Eine Sitzung in einem Unterordner eines Git-Repositorys zählt für das ganze Repository.
- **Die eigenen Projekte von Codex**: Die Projekte, die du in der Codex-App führst, einschließlich der Ordner, die sie für deine ChatGPT-Projekte anlegt, werden zu Projekten, sobald eine Sitzung in einem ihrer Ordner gearbeitet hat. Das Projekt übernimmt den Namen, den Codex dafür hat, seinen ersten Ordner als eigenen Ordner des Projekts und seine anderen Ordner als die Ordner, mit denen das Projekt arbeitet.
- **Was ausgenommen ist**: dein persönlicher Ordner; versteckte Ordner (außer den Ordnern der eigenen Projekte von Codex); temporäre Ordner; die Ordner, die die App für sich selbst anlegt (Aufgabenordner, Läufe von Apps, Worktrees und ihre Daten); Ordner, die du als **Kein Projekt** markiert hast; und Ordner, die ein Projekt schon hat: sein eigener Ordner, einer, mit dem es arbeitet, oder ein Ordner darin.
- **Zeitpunkt**: nach dem Einlesen vorhandener Sitzungen beim Hydor-Start, danach etwa innerhalb einer Minute nach neuen Sitzungen.
- **Name**: der Name, den du dem Ordner in der Seitenleiste gegeben hast (**Umbenennen**), sonst der Name des Codex-Projekts, sonst der eigene Name des Ordners. Wenn ein Projekt schon diesen Namen hat, kommt der Name des übergeordneten Ordners davor („client/app“), danach eine Zahl.
- **In der Seitenleiste**: Seine Gruppe ist die Gruppe des Projekts, mit dessen Zeichen und Namen und hinter dem Namen den Zeichen der Programme, in denen es gefunden wurde. Zeige auf den Namen oder öffne das **⋯** der Überschrift, um zu sehen, woher seine Sitzungen kommen (**Außerhalb von Hydor gestartet**), wie bei der Gruppe eines Ordners. Seine Details öffnen sich wie die jedes Projekts (siehe [Die Details eines Projekts öffnen](#open-a-projects-details)); dort steht nicht, wo das Projekt gefunden wurde.
- **Vollständiges Projekt**: Der Arbeitsordner bleibt unverändert, ohne Verschieben oder Kopieren. Dokumente, Skills, Richtlinien, Agenten, Dateien und Freigaben funktionieren wie gewohnt. Du kannst umbenennen, beschreiben und löschen. Claude-Code-Skills aus `.claude/skills` erscheinen weiterhin unter **Skills**; CLAUDE.md und AGENTS.md werden wie bisher gelesen.
- **Nach dem Löschen** erstellt Hydor es nicht erneut automatisch. Du kannst aber selbst wieder ein Projekt anlegen; siehe [Ein Projekt löschen](#delete-a-project).

Welche Projekte so entstanden sind, erkennst du an den Zeichen der Programme nach dem Namen eines Projekts in der Seitenleiste, oder du fragst einen Agenten.

### Arbeitsordner ohne Projekt

Ein Ordner, in dem mindestens zwei deiner Sitzungen arbeiten und den noch kein Projekt hat, bekommt in der Seitenleiste unter **Projekte** eine eigene Gruppe mit dem Namen des Ordners. Fahre über ihre Überschrift und öffne ihr **⋯**, dort steht **Zum Projekt machen**: Das Fenster **Neues Projekt** öffnet sich mit ausgewähltem Ordner und ausgefülltem Namen. Dasselbe Menü hat **Umbenennen**, **Ursprünglichen Ordnernamen verwenden** (sobald du ihn umbenannt hast) und **In Dateien öffnen**.

Wenn du selbst ein Projekt für einen Ordner erstellst (oder im Fenster **Neues Projekt**), erscheinen die Ordner, in denen deine Sitzungen in letzter Zeit, in den letzten 90 Tagen, gearbeitet oder Dateien geändert haben, während sie woanders arbeiteten, und die noch kein Projekt hat, unter **Kürzlich verwendet, noch in keinem Projekt**, sodass ein Tipp genügt, um einen auszuwählen (siehe [Ein Projekt erstellen](#make-a-project)). Die Projekte-Seite listet dieselben Ordner unter ihren Karten auf, als **Ordner, in denen du arbeitest**, jeweils mit **Projekt erstellen** (siehe [Alle Projekte finden](#find-all-your-projects)). Häufig und kürzlich verwendete stehen oben. Unterordner eines Git-Projekts zählen zum gesamten Projekt.

Ordner, in denen du mit Claude Code und Codex arbeitest, werden von selbst zu Projekten, daher sind das vor allem Ordner, in denen du aus Hydor gearbeitet hast. Dein persönlicher Ordner, versteckte Ordner, temporäre Ordner und die Ordner, die die App für sich selbst anlegt (Aufgabenordner, Läufe von Apps, Worktrees), werden nie vorgeschlagen. Sobald ein Projekt einen Ordner hat, als eigenen oder als einen der Ordner, mit denen es arbeitet, verschwindet er aus ihnen. Damit Hydor aus einem Ordner nicht von selbst ein Projekt macht, bitte einen Agenten darum: Er führt eine Liste von Ordnern, die keine Projekte sind, und das Löschen eines Projekts nimmt seinen Ordner dort auf (siehe [Ein Projekt löschen](#delete-a-project)).

## Eine Projektsitzung starten

Dafür gibt es zwei Wege:

- **Vom Projekt aus**: Klicke auf den Stift am Ende seiner Überschrift in der Seitenleiste oder auf **Neue Sitzung** oben in seinen Details (auf dem Telefon auf den Stift). Die Startseite öffnet sich mit ausgewähltem Projekt und mit dem, was du darin zuvor ausgewählt hast; hast du dort noch nichts ausgewählt, mit seinem Agenten, falls es einen hat.
- **Von der Startseite aus**: Öffne den Ordner-Chip in der Zeile unter dem Nachrichtenfeld. Sein Menü hat zwei kurze Listen: **Projekte**, die fünf zuletzt aktiven (und das ausgewählte, falls es nicht darunter ist), jedes mit seinem Zeichen, seinem Namen und seinem Ordner; dann **Ordner**, der verwendete Ordner und die, die du zuletzt verwendet hast; dann **Neuer Aufgabenordner**. **Neu** neben der Überschrift **Projekte** erstellt ein Projekt und wählt es aus. Gib oben im Feld einen Teil eines Namens ein, um ein beliebiges Projekt oder einen beliebigen Ordner zu finden. Der eigene Ordner eines Projekts wird nie als Ordner aufgeführt: Wenn du ihn über seinen Namen oder Pfad findest oder ihn vorher auf der Startseite als Ordner ausgewählt hast, ist er das Projekt, und die Sitzung arbeitet im Projekt.

Wenn du ein Projekt auswählst, zeigt der Chip sein Zeichen und seinen Namen statt eines Ordners, und die Sitzung arbeitet im Ordner des Projekts. In einem Projekt, in dem du noch nichts ausgewählt hast, zeigt der Chip **Agent** den eigenen Agenten des Projekts, wenn es einen hat, mit dem Programm, dem Modell und den Berechtigungen, die dieser Agent vorschlägt, sonst **Allgemein**; in einem, in dem du schon etwas ausgewählt hast, zeigt er, was du dort ausgewählt hast. Du kannst jedes davon vor dem Start noch ändern. Gib dann deine Nachricht ein und klicke auf **Starten**.

Jedes Projekt merkt sich Programm, Modell, Denkaufwand, Berechtigungen, Agent, Memory, Ausgabenlimit, **Vertraulich** und **Neuer Worktree** separat. Siehe [Was sich die Startseite merkt](/guide/sessions#what-the-start-page-remembers). Das gewählte Projekt bleibt geräteübergreifend vorausgewählt. Für Arbeit außerhalb wählst du einen Ordner oder **Neuer Aufgabenordner**. Wird das ausgewählte Projekt gelöscht, bleibt sein Ordner ausgewählt, aber ohne Projektzuordnung.

Auf dem Smartphone öffnet das Menü als Bedienfeld „Projekt oder Arbeitsordner“. Die Tastatur erscheint erst beim Antippen der Suche.

Wenn der Ordner des Projekts ein Git-Repository ist, bietet das Ende des Menüs **Neuer Worktree**, wie bei jedem Ordner in einem Repository: Die Sitzung arbeitet dann auf einem eigenen Branch in einer getrennten Kopie des Repositorys (siehe [Sitzungen](/guide/sessions)). Sitzungen, die du per Sprache im Freisprechmodus startest, beginnen an dem Ort, der zuletzt auf der Startseite ausgewählt wurde, mit seinen Auswahlen (siehe [Dokumente, Bilder, Videos und Sprache](/guide/documents-voice)).

## Eine Sitzung in ein anderes Projekt verschieben

Eine Sitzung, die du in einem Projekt oder in keinem gestartet hast, kann zu einem anderen Projekt gehören. Öffne in der Seitenleiste das Menü der Sitzung (**⋯** oder Rechtsklick) → **In Projekt verschieben** und wähle das Projekt (ab acht Projekten erscheint ein Suchfeld; das Projekt, in dem die Sitzung liegt, ist mit einem Häkchen markiert) oder **Kein Projekt**. Du kannst die Zeile auch auf die Überschrift eines Projekts in der Liste ziehen. Im Menü steht der Hinweis: „Sie arbeitet weiter in ihrem Ordner: Nur ihr Projekt ändert sich.“

Was sich ändert und was nicht:

- **Ihr Projekt ändert sich.** Ab der nächsten Nachricht folgt die Sitzung daher den Richtlinien des neuen Projekts und erhält dessen Dokumente, Skills und das, was frühere Sitzungen des Projekts gelernt haben. Der bisherige Verlauf der Sitzung bleibt unverändert.
- **Ihr Arbeitsordner ändert sich nicht.** Dateien, die sie erstellt, landen weiterhin dort, wo sie bisher gearbeitet hat. Wenn du im Ordner des neuen Projekts arbeiten möchtest, starte stattdessen eine Sitzung in diesem Projekt.
- **Sie verlässt ihren Ordner in der Seitenleiste**, denn ein Ordner gehört zu dem Projekt, in dem er erstellt wurde. Du kannst sie danach in einen der Ordner des neuen Projekts legen (siehe [Sitzungen in Ordnern sortieren](/guide/start#sort-sessions-into-folders)).
- **Ihre Hydor-Subagent-Sitzungen werden mitverschoben**, in jeder Tiefe.

Eine Meldung zeigt, wohin die Sitzung verschoben wurde, mit **Rückgängig machen**. Um mehrere Sitzungen auf einmal zu verschieben, wähle sie zuerst aus (siehe [Mehrere Sitzungen auswählen](/guide/start#select-several-sessions)): Mit **In Projekt verschieben** in der Leiste verschiebst du alle gemeinsam. Auch im Terminal geht das mit `hydor sessions move` (siehe [Das Terminal](/guide/terminal)).

## Details eines Projekts

Öffne sie wie unter [Die Details eines Projekts öffnen](#open-a-projects-details) beschrieben. Ihre Tabs sind **Übersicht**, **Dateien**, **Memory**, **Forschung** (nur in einem Projekt, in dem es Forschung gibt: siehe unten), **Skills**, **Agenten**, **Regeln** und **Einstellungen**. **Memory** und **Skills** haben eine Anzahl, außer auf dem Handy: Dort lassen die Tabs ihre Zahlen weg. Auf dem Handy (oder in einem schmalen Fenster) stehen die Tabs, die nicht mehr passen, unter **Mehr** am Ende der Reihe: Tippe darauf, um ein Menü mit ihnen zu öffnen. Ist einer davon geöffnet, steht dort sein Name anstelle von **Mehr**. Jeder Tab wird sofort angezeigt.

### Das Menü des Projekts

**Mehr** (⋯) in der Kopfzeile enthält:

- **Ordner unter „Dateien“ öffnen**: der Ordner des Projekts auf der Seite Dateien.
- **Im Finder anzeigen**, **Im Datei-Explorer anzeigen** oder **Im Ordner anzeigen**: In der Desktop-App zeigt es den Ordner des Projekts ausgewählt im Dateimanager des Systems (siehe [Mit Dateien und Ordnern arbeiten](/guide/files-git#work-with-files-and-folders)).
- **Nur Projektsitzungen in der Seitenleiste**: Die Sitzungsliste zeigt nur die Sitzungen im Projekt, so wie es der Filter der Seitenleiste selbst tut (siehe [Die Sitzungen eines Projekts in der Seitenleiste zeigen](#show-one-projects-sessions-in-the-sidebar)). Wähle es noch einmal aus, um wieder alle Sitzungen zu sehen.
- **Benachrichtigungen**: **Alle**, **Nur wenn ich gebraucht werde** oder **Keine** für jede Sitzung im Projekt, jeweils für eine Stunde, bis morgen früh oder bis du es änderst (siehe [Eine Sitzung oder ein Projekt stummschalten](/guide/inbox#mute-a-session-or-a-project)). Dasselbe Menü gibt es auf der Überschrift des Projekts in der Seitenleiste.
- **Mit anderen teilen**: Lade jemanden (eine Betreuerin, einen Studenten) ein, das Projekt zu sehen und seine Dokumente über einen eigenen Link zu kommentieren (siehe [Ein Projekt mit anderen teilen](#share-a-project-with-people)).
- **An anderen Computer senden …**: Kopiere das Projekt auf einen anderen Computer, auf dem Hydor läuft, verschiebe es dorthin, halte es mit einer Kopie dort synchron oder verknüpfe es mit dem Projekt desselben Ordners dort, wenn beide Computer diesen Ordner schon haben (siehe [Ein Projekt an einen anderen Computer senden](#send-a-project-to-another-machine)). Der Eintrag erscheint, sobald du in [Einstellungen → Computer](/settings?s=machines) einen weiteren Computer hast, oder, auf den eigenen Seiten dieses Computers, solange ein Computer verbunden ist, der diesen nutzt (siehe [An einen Computer senden, der diesen nutzt](#send-to-a-machine-that-uses-this-one)), und nicht bei einer Gruppe.
- **Memory-Sicherung …** öffnet den Dialog zum Sichern und Wiederherstellen für dieses Projekt.
- **Synchronisierungscomputer hinzufügen …** fügt einen weiteren Computer von dem Hydor aus hinzu, das die Synchronisierung verwaltet. Bei mehreren Kopien kannst du über den Synchronisierungsstatus jeden Computer verwalten.
- **Jetzt synchronisieren** und **Synchronisierung beenden**: nur für ein Projekt, das mit einer Kopie synchron gehalten oder über einen gemeinsamen Ordner verknüpft wird. **Jetzt synchronisieren** erscheint auf dem Computer, der die Verbindung hält (stattdessen **Trotzdem synchronisieren**, wenn eine Runde zurückgehalten wird), und **Synchronisierung beenden** auf beiden (siehe [Zwei Kopien synchron halten](#keep-two-copies-in-sync)).
- **Projekt löschen**; siehe [Ein Projekt löschen](#delete-a-project).

### Übersicht

Karten zeigen das Projekt auf einen Blick:

- **Jobs**, ganz oben, nur solange im Projekt [Jobs](/guide/jobs) laufen oder warten oder Server weiterlaufen: bis zu sechs davon (drei auf dem Handy), mit Fortschritt, verbleibender Zeit und dem, worauf sie warten. Klicke auf einen, um sein Panel mit Details und Ausgabe zu öffnen; sein ⋯-Menü enthält **Details und Ausgabe**, **Sitzung öffnen** (**Lauf öffnen** bei einem Lauf aus Experimente), **Tags bearbeiten …**, bei einem laufenden Job **Zu „Server“ verschieben** (oder **Zu „Läuft“ verschieben**) und **Stoppen**. **Alle Jobs** (**Alle** und ihre Anzahl, wenn es mehr sind, als die Karte zeigt) öffnet Jobs nur mit den Jobs dieses Projekts (siehe [Die Jobs eines Projekts ansehen](/guide/jobs#see-one-projects-jobs)). Die Karte einer Gruppe enthält auch die Jobs ihrer Projekte.
- **Sitzungen**: alle zugehörigen Sitzungen, ob hier oder extern im Projektordner gestartet, zuletzt aktive zuerst. Angezeigt werden Agentensymbol, Titel, am Computer Aktivität wie **In Arbeit**, **Braucht dich** oder **Bereit**, und Zeit seit letzter Aktivität. Ein Klick öffnet die Sitzung; ab mehr als sechs zeigt **Alle** den Rest. Ohne Sitzungen erklärt ein Hinweis die Arbeit mit Projektordner, Richtlinien, Dokumenten und Skills und bietet **Neue Sitzung**.
- **Dateien**: die neuesten Dateien des Projekts, bis zu sechs, als Kacheln mit ihren Bildern: was im Projekt behalten wurde (Seiten, Dokumente, Folien, Bilder …) und die Dateien oben in seinem Ordner, zuletzt geänderte zuerst (die eigene Datei eines behaltenen Inhalts dort erscheint einmal, als der Inhalt). Ein Klick öffnet sie. **Alle Dateien** öffnet den Tab **Dateien**. Die Karte erscheint nur, solange das Projekt Dateien hat.
- **Nutzung** (daneben, ganz oben; auf einem Smartphone darunter), sobald das Projekt Sitzungen hat: was die Tokens seiner Sitzungen zu API-Preisen kosten würden (**API-Kosten (geschätzt)**), wie viele Tokens sie gelesen und geschrieben haben, und bis zu fünf seiner Modelle, das teuerste zuerst, jedes mit seinen Kosten, einem Balken für seinen Anteil und seinen Tokens. **30 Tage** oder **Gesamter Zeitraum** wählt den Zeitraum, und dieser Browser merkt sich deine Wahl. **In der Aktivität ansehen** öffnet die Seite „Aktivität“ nur für dieses Projekt (siehe [Sehen, was die Agenten im Lauf der Zeit getan haben](/guide/usage#see-what-the-agents-did-over-time)).
- **Geteilt mit**, daneben oder auf dem Smartphone darunter: nach erster Freigabe die Personen mit Initialen und letzter Aktivität, etwa „‚Kapitel 3‘ kommentiert · vor 2 Std.“ oder „Noch nicht geöffnet“. Eine Person oder **Teilen** öffnet die Freigabeverwaltung. Siehe [Projektfreigaben](#share-a-project-with-people).
- **Jede Sitzung hier** (daneben, auf dem Smartphone darunter): was jede Sitzung im Projekt bekommt. **Ordner** (sein Ordner und wie viele weitere es nutzt: Klicke darauf, um zum Tab **Dateien** zu gelangen), **Richtlinien** (der Anfang seiner Richtlinien: Klicke darauf, um zu **Einstellungen** zu gelangen), **Memory** (was es sich merkt, in einer Zeile: „12 Notizen · 8 Artikel · 5 Dokumente“, wobei die Artikel nur erscheinen, solange sein Wiki-Memory an ist; klicke darauf, um zum Tab **Memory** zu gelangen), **Skills** (wie viele eigene es hat) und **Beginnt als** (sein Agent).
- **Die Projekte, die es zusammenbringt**, bei einer Gruppe: jedes ihrer Projekte, mit der Anzahl seiner Sitzungen. Klicke eines an, um es zu öffnen.
- **Woher es kam**, unter seinem Ordner in **Jede Sitzung hier**, bei einem von einem anderen Computer gesendeten Projekt: „Kopiert von laptop · 27. Nov.“ oder „Verschoben von laptop · 27. Nov.“. Ein synchron gehaltenes oder über einen gemeinsamen Ordner verknüpftes Projekt sagt das stattdessen unter seinem Namen (siehe [Die Synchronisierung ansehen und steuern](#see-and-control-the-syncing)).

### Dateien

Die Dateien des Projekts: was darin behalten wurde, sein Ordner und die weiteren Ordner, mit denen es arbeitet. Der Tab zeigt einen Ordner wie die [Dateien-Seite](/guide/files-git#browse-a-folder): öffnen, mehrere auswählen, ziehen und das Menü jeder Kachel oder Zeile. Dateien öffnen sich in einem Fenster über der Seite.

- Über dem Inhalt stehen Schaltflächen je Ordner, der Stamm unter dem Projektnamen, weitere unter ihren Ordnernamen. Ein Klick wechselt den angezeigten Ordner.
- **Ordner hinzufügen** fügt per Name oder Pfad einen weiteren Arbeitsordner unverändert hinzu, höchstens zwölf. Es wird nichts kopiert.
- ✕ auf dem Chip eines Ordners nimmt ihn aus dem Projekt heraus; der Ordner selbst bleibt, wie er ist. Der Hinweis bietet **Rückgängig machen**.
- **In Dateien öffnen** öffnet den Ordner auf der Dateien-Seite. In der Desktop-App zeigt **Im Finder anzeigen**, **Im Datei-Explorer anzeigen** oder **Im Ordner anzeigen** (im Menü des Projekts) ihn im Dateimanager des Systems.

**Kacheln und Liste.** Die Dateien erscheinen als Kacheln mit Bildern, es sei denn, du hast selbst **Als Liste** gewählt (der Schalter am Ende der Leiste merkt sich deine Wahl in diesem Browser). Jede Kachel hat oben ein Bild, bei Dokumenten und Ähnlichem ein kleines Kennzeichen mit ihrer Art (PDF, Word, Blatt, Folien, Notebook …), ihren Namen und wann sie geändert wurde („Geändert vor 2 Std.“); ihr ⋯ erscheint, wenn du darauf zeigst. Das Bild ist bei Bildern das Bild selbst, bei Videos ein Einzelbild, bei PDFs die erste Seite, bei Word-, PowerPoint-, Excel- und OpenDocument-Dateien die erste Seite, Folie oder die ersten Zellen, bei Webseiten und Notebooks so, wie sie sich öffnen, und bei Text-, Markdown-, Code-, CSV- und JSON-Dateien die ersten Zeilen. Alles andere zeigt das Symbol seiner Art. Die Liste zeigt Bilder als kleine Vorschaubilder statt Symbolen (siehe [Einen Ordner durchsuchen](/guide/files-git#browse-a-folder)).

**Was das Projekt behält.** Jeder im Projekt behaltene Inhalt ist auch eine eigene Datei im Ordner des Projekts, benannt nach seinem Titel: die Seiten, Designs, Folien, Dokumente, Tabellen, LaTeX-Dokumente, Notebooks und Diagramme, die Agenten erstellt und du behalten hast, gespeicherte Webseiten sowie Bilder, Videos und Audiodateien, die du behalten hast. Er erscheint im Raster zwischen den anderen Dateien, in dem Ordner, in dem seine Datei liegt, mit einem Abzeichen, das sagt, was er ist, und ein Klick öffnet ihn in seinem eigenen Editor oder Viewer (siehe [Auch Behaltenes sind Dateien](/guide/files-git#kept-things-are-files-too)). Boards, deren Karten live sind, und alles andere ohne eigene Datei erscheinen oben im eigenen Ordner des Projekts (nicht in seinen Unterordnern und nicht in den Ordnern, mit denen es arbeitet), nach den Ordnern und vor den Dateien, das Neueste zuerst: Jedes zeigt sein Bild und darauf seine Art, und sein ⋯-Menü enthält, was dazu passt, etwa **Bearbeiten**, **Umbenennen**, **Mit anderen teilen**, **In ein anderes Projekt verschieben**, **Duplizieren** und **Löschen**. Das Feld **Suchen in** darüber filtert sie zusammen mit den Dateien. Was du in einer Sitzung ohne Projekt behältst, bleibt bei dieser Unterhaltung (siehe [Eine Seite behalten](/guide/library#keep-a-page)).

**Dateien hinzufügen.**

- **Hochladen** in der Leiste lädt Dateien unverändert in den angezeigten Ordner hoch; sein Pfeil (**Weitere Möglichkeiten zum Hochladen**) bietet **Dateien hochladen** und **Ordner hochladen**, was den Ordner mit seinen Dateien mitbringt. Eine Word-, Tabellen- oder LaTeX-Datei öffnet sich in den eigenen Editoren der App, wie auf der Dateien-Seite.
- Ziehe Dateien oder Ordner von deinem Computer an eine beliebige Stelle des Tabs: Solange sie darüber sind, steht dort „Zum Hinzufügen zu „Abschlussarbeit“ ablegen“. Auf dem Smartphone bietet das runde **+** unten (**Zu diesem Ordner hinzufügen**) dasselbe.
- **Neu** bietet **Neuer Ordner**, **Neue Datei** und **Neues Notebook**, **Dateien hochladen** und **Ordner hochladen**, darunter die Dinge, die die App erstellt: **Dokument**, **Folien**, **Tabelle**, **Seite**, **Design**, **LaTeX**, **Diagramm**, **Board** und **Bild**. Jedes öffnet den Dialog „Neu“ für diese Art, mit diesem Projekt ausgewählt (siehe [Eine Seite erstellen](/guide/library#make-a-page)). Ist ein Ordner innerhalb des Projektordners geöffnet, wird das Neue in diesem Ordner erstellt.

Um Dateien von anderswo in der App hinzuzufügen, nutze **Zu einem Projekt hinzufügen** auf der Dateien-Seite, im Dateifenster oder auf den Dateikarten eines Agenten: Eine Datei wird in den Projektordner kopiert (oder in einen Ordner darin, den du wählst), ein Ordner kommt zu denen, mit denen es arbeitet (siehe [Dateien zu einem Projekt hinzufügen](/guide/files-git#add-files-to-a-project)).

### Memory

Was das Projekt sich merkt, in einer Liste: seine Notizen, die Artikel seines Wikis, seine Dokumente und seine Erkenntnisse. Ein Suchfeld oben durchsucht alle auf einmal, **Hinzufügen** nimmt eine Notiz, Dateien oder einen Ordner auf, der aktuell gehalten werden soll, und die Chips **Alle**, **Notizen**, **Wiki**, **Dokumente** und **Erkenntnisse** grenzen die Liste ein. Klicke auf eine Zeile, um sie rechts zu öffnen (auf dem Handy nimmt sie den Platz der Liste ein). Ein Link zu einem Chip öffnet das Projekt dort, ebenso die Adressen der früheren Tabs „Knowledge“ und „LLM Wiki“.

- **Notizen**: die Memory-Notizen, die Agenten über das Projekt angelegt haben, so wie [Einstellungen → Memory](/settings?s=memory) sie auflistet, mit dem Profil des Projekts zuerst. Sie sind die kurzen Fakten, mit denen jede Sitzung im Projekt beginnt (siehe [Memory](/guide/memory)).
- **Wiki**: die Artikel und Quellen des Wiki-Memorys des Projekts, zum Lesen. Agenten schreiben es; du liest es hier. Das **⋯**-Menü enthält seine Aufgaben und **Wiki-Updates…** (siehe [Wiki-Memory](/guide/wiki-memory#a-projects-memory-tab)).
- **Dokumente**: die eigenen Dokumente des Projekts, die nur seine Sitzungen durchsuchen, und die Ordner, die es aktuell hält. Siehe [Einem Projekt eigene Dokumente geben](#give-a-project-documents-of-its-own). Neue und geänderte Dokumente aktualisieren auch die Notizen und das Wiki des Projekts, solange Wiki-Memory und **Aus neuen Dokumenten lernen** eingeschaltet sind (siehe [Aus neuen Dokumenten lernen](/guide/wiki-memory#learn-from-new-documents)). Hat ein Projekt mehr Dokumente, als sein Wiki einliest (anfangs 100), liest das Wiki die angehefteten, die von Agenten am häufigsten genutzten und die neuesten bis zu dieser Zahl, und der Chip weist darauf hin: „Sein Wiki liest 100 seiner 240 Dokumente ein: die angehefteten, die am häufigsten genutzten und die neuesten. Agenten durchsuchen alle.“ Klicke auf ein Dokument und schalte **Ins Wiki-Memory einlesen** ein, um es anzuheften (siehe [Wenn ein Projekt zu viele Dokumente hat](/guide/wiki-memory#when-a-project-has-too-many-documents)).
- **Erkenntnisse**: was das Projekt ausprobiert hat und was dabei herauskam, Sackgassen eingeschlossen, jeweils mit Urteil und Belegen (siehe [Erkenntnisse](/guide/memory#findings-what-was-tried-and-what-came-of-it)).

### Forschung

Ein Projekt, in dem es Forschung gibt, hat diesen Tab nach **Memory**, sobald etwas davon vorhanden ist (Probeläufe eines Befehls zählen nicht): Läufe von [Experimente](/guide/experiments), die in seinem Ordner oder darunter gestartet wurden, eine [Erkenntnis](/guide/memory#findings-what-was-tried-and-what-came-of-it) des Projekts oder eine [Evaluation](/guide/experiments#evaluations-keeping-score-the-same-way) in seinem Ordner (eine Evolution gehört zu ihrer Evaluation). Er ist ein Morgenbericht darüber, was deine Agenten getan haben und was dich braucht, von oben nach unten. Er aktualisiert sich von selbst, während du ihn ansiehst: wenn sich Läufe ändern und jede halbe Minute.

- **Wartet auf dich**: Karten, höchstens drei, dann **N mehr**; gibt es nichts, steht dort „Nichts wartet auf dich.“ Was Läufe aufhält (Läufe, die an deinem Limit für die GPU-Stunden von Agenten zurückgehalten werden, dann versiegelte Dateien, die abweichen), kommt zuerst, dann der Rest, das Neueste zuerst.
  - **Läufe, die an deinem [Limit für die GPU-Stunden von Agenten](/guide/experiments#what-agents-may-use-gpu-hours) zurückgehalten werden**: „3 Läufe warten: Agenten haben die 100 GPU-Stunden verbraucht, die du in sieben Tagen erlaubst“, mit **Laufen lassen** (diese Läufe, über das Limit hinaus) und **Limit ändern …**. Eine Suche, die an diesem Limit zurückgehalten wird, hat eine eigene Karte, mit **Laufen lassen** (die ganze Suche) und **Öffnen**.
  - Eine Frage, Genehmigung oder ein Formular, um das ein Agent im Projekt gebeten hat: die Frage, wann sie gestellt wurde und in welcher Sitzung. Eine Frage mit wenigen Einfachauswahlen zeigt diese als Schaltflächen, die sie sofort beantworten; für alles andere öffnet **In der Sitzung antworten** die Sitzung.
  - Ein Ziel, das auf dich wartet (seine Prüfungen sind abzustimmen, etwas, das nur du geben kannst, eine Pause, eine Frage): **In der Sitzung antworten** oder **Sitzung öffnen**.
  - **Die versiegelten Dateien einer Evaluation weichen ab**: wie viele Dateien, mit **Änderungen anzeigen** (die eigene Änderungsliste der Evaluation, in der du sie zurücksetzen oder neu versiegeln kannst).
  - **Die Baseline einer Evaluation messen**, die noch keine hat: **Baseline messen** reiht ihre Läufe ein, wie auf der Seite der Evaluation; **Öffnen** zeigt die Evaluation.
  - **Abschlusstest ausführen?**, wenn ein Ziel seinen Score erreicht hat und der Abschlusstest der Evaluation seitdem nicht gelaufen ist: **Abschlusstest ausführen …** fragt wie die Seite der Evaluation nach, bevor etwas startet; **Noch nicht** blendet die Karte aus, bis die Evaluation einen neuen besten Score hat. Agenten führen den Abschlusstest nie aus und sehen seine Zahlen nie.
  - **Eine Suche, die die App angehalten hat** (eine Evolution, mit ihrem Grund): **Fortsetzen** macht weiter, **Öffnen** zeigt die Suche.
- **Seit deinem letzten Besuch**, rechts mit dem Zeitpunkt dieses Besuchs; beim ersten Besuch **Die letzten sieben Tage**. Das Neueste zuerst, sechs Zeilen, dann **N mehr anzeigen**, unter den Namen der Tage, wenn es mehr als einen Tag umfasst. Seitdem festgehaltene Erkenntnisse (mit ihrem Urteil wie in Memory; klicke auf eine, um sie dort zu lesen), die seitdem beendeten Läufe (eine Zeile je Experiment, benannt nach seinem Titel, wenn es einen hat; und eine weitere mit **Läufe ansehen**, wenn mehrere aus demselben Grund fehlgeschlagen sind: „4 Läufe wegen Speichermangels fehlgeschlagen mit Batches von 4096, jedes Mal mit derselben Einstellung“), Suchen, die weitere Versionen ausprobiert haben, Runden, die ein Ziel abgeschlossen hat, und ein neuer bester Score. Ein fehlgeschlagener Lauf, der von einem dann erfolgreichen Versuch neu gestartet wurde, braucht keinen Blick: Die Zeile seines Experiments sagt „2 sind fehlgeschlagen und wurden neu gestartet“, und er zählt nicht zu den Fehlschlägen. Archivierte Läufe fehlen hier und im übrigen Tab. Neues bleibt für diesen Besuch markiert; dein nächster Besuch beginnt ab jetzt.
- **Wo es steht**, für jede Evaluation des Projekts (Chips wechseln zwischen ihnen, die zuletzt bewertete zuerst): wie ihr bester Stand im Vergleich zur Baseline ist, in den eigenen Worten der Evaluation, und ob der Abschlusstest gelaufen ist, dann ein Diagramm aller Scores im Zeitverlauf: ein Punkt für jeden Score, das bisher Beste als Stufenlinie, die Baseline gestrichelt, fehlgeschlagene Scores als kleine rote Markierungen unten, jede Stufe benannt nach dem, was gemessen wurde (der Titel des Commits, sonst der Branch; auf dem Smartphone nur das aktuell Beste). Klicke auf einen Punkt, um diesen Score zu sehen. Eine Stufe wird nur benannt, wenn ihr Name Platz hat, und ein langer Name wird abgeschnitten. Darunter: **Bestwert**, **Baseline**, **Scores** und **Erkenntnisse** (klicke darauf, um sie in Memory zu öffnen). Ein Projekt ohne Evaluation zeigt „Dieses Projekt hat noch keine Möglichkeit, Scores zu erfassen“, mit **Neue Evaluation …** (der Evaluations-Editor für diesen Ordner) und **Einen Agenten bitten, eine einzurichten** (eine neue Sitzung im Projekt, in der die Anfrage geschrieben, aber nicht gesendet ist).
- **Aktive und wartende Läufe**, mit einem Link zu **Experimente**: die Läufe des Projekts, die laufen (wie weit und etwa wie lange noch, soweit die App das weiß) und warten (auf eine GPU, einen freien Platz, die Warteschlange des Clusters oder die Nacht; „Start etwa 14:20“, wo die App das sagen kann), sowie laufende Suchen und Ziele. Mehr als vier Zeilen werden zu Zählungen zusammengefasst, etwa „9 Läufe warten auf eine GPU“.
- **Diese Woche**: GPU-Stunden der Läufe des Projekts in den letzten sieben Tagen (GPUs mal gelaufene Stunden) und was die Modelle seiner Sitzungen zu API-Preisen gekostet haben, mit der Anzahl der Sitzungen. Wenn du die [GPU-Stunden von Agenten begrenzt](/guide/experiments#what-agents-may-use-gpu-hours), zeigen die Stunden stattdessen, was alle Läufe von Agenten auf diesem Computer von diesem Limit verbraucht haben („61 von 100 GPU-Stunden“), mit einem schmalen Balken.

### Skills

Alle verfügbaren Skills aus Projekt, Bibliothek und den eigenen Beständen von Claude Code und Codex, jeweils mit projektspezifischem Schalter. Siehe [Eigene Projekt-Skills](#give-a-project-skills-of-its-own).

### Agenten

Projektspezifische Agenten erscheinen als Team. Jeder zeigt seine Auslöser wie **Auf Anfrage** und Zeitpläne mit nächstem Lauf; darunter sind delegierte Agenten durch Linien verbunden. Ein Klick öffnet daneben Details zu Arbeitsort, Modell, Berechtigungen, Auftraggebern und Monatskosten sowie **Sitzung starten** im Projekt und **Öffnen** für die Agentenseite. Unter dem Board stehen unter **Hier ebenfalls verfügbar, projektübergreifend** die allgemeinen Agenten. **Neuer Agent hier** erstellt einen Projektagenten. Siehe [Agenten](/guide/agents).

Ein Projekt kann bei Erstellung über **Ein Agent dafür** oder hier über **Einen für dieses Projekt erstellen** einen passenden Agenten erhalten:

- Sagt das Projekt genug über sich selbst (worum es geht und welche Richtlinien es hat, oder eine README oder Agentennotizen in seinem Ordner), entwirft das Hilfsmodell einen Agenten, der zu ihm passt, ausgehend von der Vorlage für seine Art.
- Sagt es wenig, ist der Agent die Vorlage für seine Art, bestimmt nach dem, was sein Ordner enthält, oder nach den Worten, mit denen es beschrieben wurde: ein Entwickler für Software, ein Webentwickler für eine Website, ein ML-Forscher für Experimente mit maschinellem Lernen, ein Analyst für Daten, ein Paper-Autor für ein Paper in LaTeX, ein Forscher für Papers und Berichte zum Lesen, ein Autor für Dokumente, ein Designer für Bilder und Videos oder ein Präsentator für Folien.
- Ohne erkennbare Grundlage verwendet es den Standard-Projektagenten.

Der Agent heißt passend zum Projekt, etwa „Shop-Entwickler“, und arbeitet nur dort und in dessen Ordner. Ohne andere Vorgabe starten Projektsitzungen mit ihm. Du kannst ihn wie andere eigene Agenten bearbeiten. Bei Erstellung von der Startseite wechselt **Agent** nach Fertigstellung auf ihn, sofern du inzwischen keinen anderen ausgewählt hast.

### Regeln

Was jede Sitzung im Projekt tun darf: seine eigenen Regeln, die zusammen mit den Regeln für jede Sitzung gelten (die strengste gewinnt), unter **Regeln**. Schreib unter **Neue Regel** eine neue und drücke **Regel erstellen**: Hydor zeigt sie dir mit Schritten, auf die sie passen würde und auf die nicht, bevor du sie speicherst. **Regel testen** zeigt, was die Regeln mit einem Schritt in diesem Projekt täten. Siehe [Regeln: was Agenten tun dürfen](/guide/sessions#rules-what-agents-may-do).

### Einstellungen

Alles zum Projekt selbst, in acht Teilen, jeweils mit einer Zeile dazu, wofür er da ist:

- **Das Projekt**: **Name** neben dem farbigen Zeichen, **Worum es geht** und **Farbe**. Name, Inhalt und Farbe erscheinen auf Projektkarte, Projektseite und Startseite.
- **Was jeder Agent darin befolgt**: seine **Agentenrichtlinien**, wie bei der Erstellung.
- **Titel seiner Sitzungen**: Regeln in Worten dafür, wie seine Sitzungen benannt werden („Mit der Ticketnummer beginnen, etwa PAY-123.“, „Titel auf Griechisch schreiben.“), zusätzlich zu den Regeln unter [Einstellungen → Allgemein → Titelregeln](/settings?s=general&find=Title%20rules), wenn das Hilfsmodell eine Sitzung des Projekts benennt (siehe [Der Titel einer neuen Sitzung](/guide/sessions#start-a-session)). Sie werden mit dem Rest des Formulars gespeichert.
- **Benachrichtigungen**: **Alle**, **Nur wenn ich gebraucht werde** oder **Keine** für seine Sitzungen und für wie lange (**Eine Stunde lang**, **Bis morgen**, **Bis ich es ändere**). Es wird sofort gespeichert. Die eigene Wahl einer Sitzung hat Vorrang (siehe [Eine Sitzung oder ein Projekt stummschalten](/guide/inbox#mute-a-session-or-a-project)).
- **Agent beim Sitzungsstart**: Unter **Neue Sitzungen starten mit** tippst du eine Auswahl an: **Auf der Startseite ausgewählter Agent** (die Voreinstellung: Die Startseite behält den Agenten, den du im Projekt gewählt hast, Allgemein, bis du einen anderen wählst) oder einen deiner Agenten, ob eingebaut oder selbst erstellt. Ein Projekt, in dem du noch nichts gewählt hast, öffnet sich dann auf der Startseite mit diesem Agenten.
- **Wiki-Memory**: ob das Projekt ein Wiki mit Artikeln aus seinen Dokumenten und seiner Arbeit führt: **Wie in den Einstellungen (ein)** (oder **(aus)**, je nachdem, was gerade die Voreinstellung ist), **Ein** oder **Aus**. Die Auswahl wird sofort gespeichert. [Einstellungen → Memory](/settings?s=memory&find=Wiki%20memory) enthält die Voreinstellung für jedes Projekt (siehe [Wiki-Memory](/guide/wiki-memory#turn-it-on-or-off)). Darunter steht **Höchstzahl der Dokumente für sein Wiki** auf **Wie in den Einstellungen (100)** oder **Eine eigene Zahl**: Hat ein Projekt mehr Dokumente, liest sein Wiki nur so viele ein (die angehefteten, die am häufigsten genutzten und die neuesten), und Agenten durchsuchen alle (siehe [Wenn ein Projekt zu viele Dokumente hat](/guide/wiki-memory#when-a-project-has-too-many-documents)).
- **Für andere Projekte durchsuchbar**: ein Schalter, standardmäßig an, der für ein Projekt angezeigt wird, nicht für eine Gruppe. Ist er an, können Agenten in deinen anderen Projekten die Notizen, das Wiki, die Dokumente und die Unterhaltungen dieses Projekts finden und lesen, wenn sie danach suchen (sie ändern sie nie); ist er aus, hält das Projekt sich für sich, und sie können das nicht. Die eigenen Sitzungen des Projekts sind davon nicht betroffen und können weiterhin in deine anderen Projekte schauen. Die Auswahl wird sofort gespeichert (siehe [Über ein Projekt hinaus suchen](/guide/memory#search-beyond-one-project)).
- **Die Projekte, die es zusammenbringt**: Wähle hier Projekte aus, um dieses Projekt zu einer Gruppe zu machen (siehe [Projekte in einer Gruppe zusammenbringen](#bring-projects-together-in-a-group)).

Nach Änderungen erscheint eine beim Scrollen sichtbare Leiste **Ungespeicherte Änderungen** mit **Änderungen verwerfen** und **Speichern**. Unten erklärt **Projekt löschen**, was erhalten bleibt.

## Eigene Projekt-Skills

Skills beschreiben Arbeitsweisen, die Agenten bei passenden Aufgaben laden. Siehe [Skills](/guide/skills). Deine Skill-Bibliothek gilt überall. Ein Projekt kann zusätzliche, nur dort verfügbare Anleitungen haben, etwa „Nach APA 7 zitieren und jeden DOI prüfen“ für eine Abschlussarbeit oder „Zutaten in Gramm, dann nummerierte Schritte“ für ein Familienkochbuch. Außerdem kann es beliebige Skills für seine Sitzungen ein- oder ausschalten. Beides liegt unter **Skills**.

Der Tab listet jeden Skill, den die Sitzungen des Projekts bekommen, in Gruppen wie unter [Einstellungen → Skills](/settings?s=skills), mit einem Suchfeld, **Neuer Skill**, dem Menü **⋯** und den Filtern **Alle**, **Eigene**, **Eingebaut**, **Eigene**, **Von Plugins**, **Claude Code und Codex** und **Hier geändert**. Die eigenen Skills des Projekts stehen zuerst, unter **Eigene**; solange es noch keine gibt, sagt diese Gruppe, wofür sie da sind, und bietet **Neuer Skill** an.

**Neuer Skill** öffnet ein Fenster mit drei Feldern, danach **Skill hinzufügen**:

- **Name**: Kleinbuchstaben mit Bindestrichen wie `citation-style`. Leerzeichen und Großbuchstaben werden beim Verlassen des Felds umgewandelt. Diesen Namen verwenden Agenten.
- **Wann verwenden**: etwa „Beim Zitieren einer Quelle in der Abschlussarbeit“. Diese Beschreibung erhalten alle Projektsitzungen; den Rest lädt der Agent nur bei Bedarf.
- **Skill**: Arbeitsschritte, Prüfungen und zu vermeidende Fehler in Markdown.

Für eine nur hier geltende Anpassung eines Bibliotheks-Skills öffnest du ihn und wählst **Für dieses Projekt ändern**. Er wird mit Beispielen und Skripten ins Projekt kopiert und im Editor geöffnet. Die Bibliotheksfassung bleibt für andere Sitzungen unverändert.

Ein Skill braucht einen Namen mit 2 bis 64 Zeichen, eine Einsatzbeschreibung mit mindestens zehn Zeichen und eine Anleitung mit mehr als wenigen Wörtern. Insgesamt gelten höchstens 20.000 Zeichen. Erkennbare Passwörter, Keys und Tokens sind nicht erlaubt; beschreibe stattdessen ihren Ablageort.

### Einen Skill nur für dieses Projekt umschalten

Jeder Skill im Tab hat am Ende seiner Zeile einen Schalter: die Skills deiner Bibliothek (eingebaute, eigene und die deiner Plugins), die eigenen des Projekts sowie die eigenen von Claude Code und Codex. Ein Schalter hier gilt nur für die Sitzungen dieses Projekts; die Schalter unter [Einstellungen → Skills](/settings?s=skills) gelten für alle anderen Sitzungen.

- Abweichungen heißen **Hier aktiviert** oder **Hier deaktiviert** und lassen sich mit **Hier geändert** filtern. Global deaktivierte Skills zeigen **Aus** und können nur für dieses Projekt aktiviert werden.
- Im Fenster eines Skills, der hier umgeschaltet wurde, steht, was die Einstellungen für alle anderen Sitzungen festlegen, und **Einstellungen übernehmen** kehrt dorthin zurück. Das Gleiche bewirkt es, ihn von Hand zurückzuschalten.
- Im Menü **⋯** schalten **Alle Skills einschalten** und **Alle Skills ausschalten** nach deiner Bestätigung jeden Skill ein oder aus, den der Tab für dieses Projekt auflistet, und **Standardeinstellungen für alle Skills übernehmen** setzt nach deiner Bestätigung jeden Skill auf das zurück, was die Einstellungen sagen. **Standard-Skill-Einstellungen für alle Projekte ändern** öffnet Einstellungen → Skills. Alles ein- oder auszuschalten betrifft jeden Skill im Tab, auch die, die die Filter ausblenden; später hinzugefügte Skills folgen ihrer üblichen Einstellung, und bereits laufende Sitzungen behalten ihre, bis sie neu starten. Konnten die eigenen Skills von Codex nicht gelesen werden, sagt das die Bestätigung, und sie bleiben, wie sie sind.

Neue Projektsitzungen übernehmen den aktuellen Schaltzustand. Laufende behalten ihre Startauswahl, bei Custom gelten Änderungen an den Skills der Bibliothek und des Projekts ab dem nächsten Durchlauf. Claude-Code- und Codex-Skills werden projektspezifisch geschaltet, ohne die eigenen Programmeinstellungen zu ändern, und Custom folgt diesen Schaltern auch bei ihnen. Globale Skill-Zeilen nennen Projektabweichungen, etwa „In Abschlussarbeit aus“.

### Die projektspezifische Skill-Liste

Jeder eigene Skill des Projekts erscheint als Zeile: sein Name, wann er zu benutzen ist und wie oft Agenten im Projekt (und in Gruppen, die es einbinden) ihn benutzt haben. Ein Skill, der den Namen eines Skills in deiner Skill-Bibliothek trägt, hat das Abzeichen **Ersetzt den Skill aus der Bibliothek**: Die Sitzungen des Projekts bekommen ihn anstelle des Skills aus der Bibliothek.

- Klicke ihn an, um den Skill und seinen **Verlauf** der Änderungen zu lesen. **Veränderung** unten in diesem Fenster bearbeitet seinen Namen, wann er zu benutzen ist und seinen Text: Ein neuer Name behält seine übrigen Dateien, seinen Verlauf und seinen Schalter.
- **Entfernen** im selben Fenster fragt nach. Danach entfällt der Skill oder die gleichnamige Bibliotheksfassung gilt wieder. Entfernte Skills stehen unter der Liste als **Entfernt:** und lassen sich per Klick wiederherstellen.

Gruppen zeigen anschließend die eigenen Skills ihrer Projekte unter deren Namen. Gruppen-Sitzungen erhalten sie ebenfalls; bearbeiten kannst du sie in den Details des jeweiligen Projekts. Agenteneigene Skills werden für den Projektordner aufgeführt: persönliche sowie dort vorhandene, bei Claude Code unter `.claude/skills`.

### Wie Agenten die Skills erhalten

Claude Code, Codex und Custom erhalten beim Projektstart dessen Skills zusammen mit der Bibliothek gemäß den Projektschaltern. Claude Code verwendet dasselbe Plugin „hydor“, etwa hydor:citation-style; Codex denselben zusätzlichen Skill-Ordner; Custom seine Skill-Liste. Agenten erkennen Projekteigene und sollen sie bei passenden Aufgaben nutzen. Custom erhält neue oder geänderte Skills ab dem nächsten Durchlauf, Claude Code und Codex ab der nächsten Sitzung.

Skills liegen im App-Datenordner, nicht im Projektordner; deine Dateien bleiben unberührt. Gruppen-Sitzungen erhalten zusätzlich die Skills aller enthaltenen Projekte. Siehe [Was Gruppen-Sitzungen erhalten](#what-sessions-in-a-group-get).

### Von Agenten vorgeschlagene Projekt-Skills

Nach einer Aufgabe, die viel Mühe gekostet hat, kann ein Agent vorschlagen, seine Methode als Skill zu behalten oder einen Skill zu verbessern, dem er gefolgt ist, und du genehmigst, bearbeitest oder verwirfst den Vorschlag (siehe [Einen vorgeschlagenen Skill genehmigen, bearbeiten oder verwerfen](/guide/skills#approve-edit-or-dismiss-a-proposed-skill)). Ist die Sitzung in einem Projekt, fragt die Karte unter **Speichern für**, wo er bleiben soll:

- **Für alle Sitzungen**: in deiner Skill-Bibliothek, wie außerhalb eines Projekts;
- den Projektnamen für eine nur dort verfügbare Fassung. Bei einer Bibliotheksverbesserung entsteht eine Projektkopie; die allgemeine bleibt unverändert.

Der Agent schlägt einen Bereich vor; du wählst vor der Bestätigung. Verbesserungen eigener Projekt-Skills bleiben ohne Bereichsauswahl im Projekt.

## Ein Projekt ändern

Öffne die Details des Projekts, gehe zu seinem Tab **Einstellungen**, ändere, was du möchtest, und klicke auf **Speichern**. Sitzungen, die du ab dann im Projekt startest, bekommen den neuen Namen, die neue Beschreibung und die neuen Richtlinien. Ein neuer Agent gilt, wenn du das Projekt das nächste Mal auf der Startseite auswählst oder in seinen Details auf **Neue Sitzung** klickst. Der Ordner des Projekts bleibt derselbe: Er lässt sich nicht in einen anderen Ordner verschieben.

## Ein Projekt löschen

1. Öffne die Details des Projekts und klicke oben auf **Mehr** (⋯) oder gehe zu seinem Tab **Einstellungen**.
2. Wähle **Projekt löschen**.
3. Bestätige „Projekt *Name* löschen?“ mit **Löschen**. Bei automatisch erkannten Projekten erklärt die App, dass sie aus Claude-Code-, Codex- oder beiden Sitzungsbeständen stammen und nicht erneut angelegt werden.

Die bisherigen Inhalte bleiben erhalten:

- **Sein Ordner** und die Dateien darin bleiben, wo sie sind, ebenso die Ordner, mit denen es gearbeitet hat.
- **Sein Ordner kommt auf die Liste Kein Projekt**: Hydor schlägt ihn nicht wieder vor und macht ihn nicht von selbst wieder zu einem Projekt. Du kannst selbst weiterhin ein Projekt dafür erstellen (**Neues Projekt** → **In einem Ordner, den ich bereits habe**).
- **Sitzungen** bleiben ohne Projektzuordnung erhalten.
- **Was es behalten hat** (Seiten, Designs, Dokumente, Bilder …) bleibt erhalten, ohne Projektzuordnung: bei der Unterhaltung, die es erstellt hat, und die Suche (Strg+K) findet es weiterhin. Seine eigene Seite hat **In ein Projekt verschieben**, um es in ein anderes zu legen. Die Dateien, die diese im Ordner des Projekts hatten, bleiben dort als gewöhnliche Dateien.
- **Wissensdokumente** wechseln ins gemeinsame Wissen und sind damit allgemein durchsuchbar. Zur Trennung verschiebst du die Wissensdatenbank in ein anderes Projekt; siehe [Wissensdatenbanken verwalten](#rename-move-read-again-or-delete-a-knowledge-base).
- **Seine Skills** wandern in deine Skill-Bibliothek, sodass jede Sitzung sie von da an bekommt. Trägt einer den Namen eines Skills, den die Bibliothek schon hat, hängt er den Namen des Projekts hinter seinen eigenen: Aus `research` des Projekts Thesis wird `research-thesis`.
- **Memory** bleibt beim Ordner, da Notizen nicht an den Projekt-Datensatz gebunden sind.
- Das Projekt verlässt seine Gruppen. Eine dadurch leere Gruppe wird wieder ein gewöhnliches Projekt.

## Projekte zu einer Gruppe verbinden

Eine Gruppe ist ein Projekt, das mehrere andere für übergreifende Arbeit bündelt, etwa „Alles zur Abschlussarbeit“ mit „Abschlussarbeit“ und „Lesenotizen“. Sie besitzt Namen, eigenen Ordner, Richtlinien, Dokumente, Skills und Agenten wie ein Projekt. Ihre Sitzungen verwenden zusätzlich die enthaltenen Projekte.

### Was Gruppen-Sitzungen erhalten

- **Projektordner**: Claude Code kann in allen wie im eigenen Ordner arbeiten, andere Agenten erhalten die Pfade. Neue Ergebnisse werden ohne andere Vorgabe im eigenen Gruppenordner gespeichert.
- **Projektrichtlinien**: Nach den Gruppenrichtlinien folgen je Projekt Name, Beschreibung, Ordner und Richtlinien.
- **Die Dokumente der Projekte**: werden zusammen mit den eigenen Dokumenten der Gruppe und dem gemeinsamen Wissen durchsucht (es sei denn, die Gruppe schaltet das gemeinsame Wissen aus). Der Agent erfährt, aus welchem Projekt jede Wissensdatenbank stammt.
- **Die Skills der Projekte**, zusammen mit den eigenen der Gruppe und deiner Skill-Bibliothek. Haben zwei denselben Namen, kommt zuerst der eigene der Gruppe, dann der des Projekts, das sie zuerst eingebunden hat.
- **Memory** stammt aus dem eigenen Ordner der Gruppe. Die Notizen, die Agenten in jedem Projekt gespeichert haben, bleiben bei diesem Projekt.

### Eine Gruppe erstellen

1. Öffne auf der Projekte-Seite das ▾ neben **Neues Projekt** und wähle **Neue Gruppe von Projekten …** (es braucht zwei Projekte). Oder klicke in der Seitenleiste auf das **+** am Ende der Überschrift **Projekte** und wähle **Neue Gruppe von Projekten …**. Du brauchst mindestens ein Projekt, das du aufnehmen kannst.
2. Gib unter **Neue Gruppe von Projekten** einen **Namen** ein, etwa „Arbeit“ oder „Alles zur Abschlussarbeit“.
3. Tippe unter **Die Projekte, die es zusammenbringt** jedes Projekt an, das aufgenommen werden soll; tippe es noch einmal an, um es wieder herauszunehmen. Wähle mindestens eines aus.
4. Fülle optional **Worum es geht** und die **Agentenrichtlinien** aus und wähle eine Farbe.
5. Klicke auf **Gruppe erstellen**. Wie ein Projekt bekommt sie einen eigenen Ordner für das, was darin entsteht, und ihre Details öffnen sich.

Du kannst auch ein bestehendes Projekt zu einer Gruppe machen: Wähle auf seinem Tab **Einstellungen** unter **Die Projekte, die es zusammenbringt** Projekte aus und klicke auf **Speichern**. Die Projekte einer Gruppe änderst du auf dieselbe Weise. Nimmst du alle heraus, ist es wieder ein gewöhnliches Projekt.

Der Tab **Memory** einer Gruppe listet unter dem Chip **Dokumente** außerdem unter **Ebenfalls durchsucht:** jedes Projekt auf, das sie zusammenbringt, samt der Zahl seiner Dokumente. Klicke auf eines, um die Dokumente dieses Projekts zu öffnen. Ihr Tab **Skills** zeigt **Auch die Skills der Projekte, die sie zusammenbringt** auf dieselbe Weise.

### Grenzen

- Gruppen enthalten nur gewöhnliche Projekte, keine weiteren Gruppen. Ein bereits einer Gruppe zugeordnetes Projekt kann selbst keine Projekte bündeln; seine Einstellungen nennen stattdessen die zugehörige Gruppe.
- Ein Projekt darf mehreren Gruppen angehören.
- Eine Gruppe umfasst höchstens zwölf Projekte. Danach ist keine weitere Auswahl möglich.

## Sitzungen eines Projekts in der Seitenleiste anzeigen

Die Seitenleiste gibt jedem Projekt eine eigene Gruppe mit Namen und Zeichen sowie den neuesten Sitzungen. Eine Sitzung, die gerade arbeitet, erscheint dort ebenfalls, zusätzlich zu **Aktiv**. Mit dem Stift am Ende der Gruppenüberschrift startest du eine neue Sitzung im Projekt. Siehe [Die Sitzungsliste](/guide/start#the-session-list). Ein Projekt kann dort eigene Ordner haben, um seine Sitzungen zu sortieren: über sein **⋯**-Menü → **Neuer Ordner**. Die Ordner erscheinen unter der Überschrift des Projekts, vor den übrigen Sitzungen. Siehe [Sitzungen in Ordnern sortieren](/guide/start#sort-sessions-into-folders). Wenn du ein Projekt löschst, werden seine Ordner entfernt; die Sitzungen bleiben erhalten.

So zeigst du nur die Sitzungen eines Projekts an:

1. Klicke oben in der Seitenleiste auf die Filter-Schaltfläche (**Sitzungen filtern und gruppieren**).
2. Unter **Projekt** hat das Menü für jedes deiner Projekte mit Sitzungen einen Chip, mit der Anzahl der Sitzungen (darüber stehen **Agent** und **Ausführungsumgebung**; **Nach Ordner oder Projekt gruppieren** und **Neues Projekt …** stehen darunter). Wähle ein Projekt aus.

Die Sitzungsliste zeigt dann nur die Sitzungen dieses Projekts, nach Tagen geordnet. Die Filter-Schaltfläche ist farbig, solange ein Filter aktiv ist, und unter **Neue Sitzung** erscheint ein Chip mit dem Namen des Projekts: Klicke auf sein ×, um wieder alle Sitzungen zu sehen. Du kannst unter **Projekt** auch **Alle** wählen oder oben im Menü **Alles löschen**. Die anderen Filter wirken gleichzeitig: Wähle unter **Agent** einen Agenten (oder unter **Ausführungsumgebung** ein Programm), um nur dessen Sitzungen im Projekt anzuzeigen. Wird das Projekt gelöscht, zeigt die Liste wieder alle Sitzungen.

In den Details des Projekts bewirkt **Mehr** (⋯) → **Nur Projektsitzungen in der Seitenleiste** dasselbe, mit einem Häkchen, solange die Option aktiv ist. Wähle sie erneut, um wieder alle Sitzungen zu sehen.

Auf einem Smartphone öffnest du zuerst die Seitenleiste (eine Schublade).

## Ein Projekt mit Personen teilen

Du kannst Personen in ein Projekt einladen, zum Beispiel eine Betreuerin und die Studierenden, die mit dir arbeiten, jeweils mit einem eigenen Link, oder einen einzigen Link für alle erstellen, die ihn haben. Ohne dein Passwort sehen sie die Dokumente des Projekts, seine Sitzungen und, wenn es sie hat, seine Läufe und seine Leseliste sowie, wenn du es willst, die Dateien in seinem Ordner. Mit **Nur ansehen** schauen sie nur zu; mit **Ansehen und kommentieren** kommentieren sie seine Dokumente unter ihrem eigenen Namen; und wenn du es erlaubst, ändern sie auch seine Dokumente. Sie erreichen nie deine Agenten, deine Einstellungen oder deine anderen Projekte, und deine Dateien nur, wenn du die des Projekts einbeziehst. Ein Link kann ein Passwort haben. Nur du und Admin-Konten können Freigabe-Links erstellen. Um nur eine einzelne Sache zu teilen (ein Dokument, eine Seite, ein Bild, ein Video …), siehe [Mit Personen teilen](/guide/library#share-with-people); für eine einzelne Datei oder einen Ordner siehe [Eine Datei oder einen Ordner teilen](/guide/files-git#share-a-file-or-a-folder). Wenn du jemandem, der ein Konto in deinem Hydor hat, statt eines Links Zugriff geben möchtest, siehe [Einem Hydor-Konto Zugriff erteilen](#give-a-hydor-account-access).

### Eine Person einladen

1. Öffne die Details des Projekts und klicke oben auf **Mehr** (⋯), dann auf **Mit anderen teilen**.
2. Wähle unter **Link erstellen** entweder **Bestimmte Person** oder **Jeder mit dem Link**. Gib bei einer bestimmten Person den **Namen der Person** ein: Ihre Kommentare und Änderungen erscheinen unter diesem Namen. Ein Link für jeden, der ihn hat, braucht keinen Namen: Wer ihn öffnet, kann einen eigenen Anzeigenamen eingeben, und Kommentare von jemandem, der das nicht getan hat, erscheinen als **Anonym**.
3. Wähle die Berechtigung:
   - **Nur ansehen**: alles lesen, was das Projekt teilt, aber nichts kommentieren, ändern oder hinzufügen.
   - **Ansehen und kommentieren**: zusätzlich seine Dokumente, LaTeX-Dokumente, Folien, Tabellen und Seiten kommentieren.
   - **Dokumente bearbeiten**: zusätzlich Dokumente, Tabellen, Folien, Seiten und Designs in den eigenen Editoren der App ändern. Bei Seiten gelten Text, Bilder und Layout, nie Code. LaTeX-Dokumente lassen sich nur bearbeiten, wenn dieser Computer sie abgeschirmt kompiliert; siehe [Was nie geteilt wird](#what-is-never-shared). Wenn mehrere dasselbe Dokument geöffnet haben, bearbeiten sie es gemeinsam und live (siehe [Gemeinsam live bearbeiten](/guide/library#edit-together-live)).
4. Wähle **Eine Woche**, **Einen Monat** oder **Bis zur Deaktivierung**.
5. Wenn beim Öffnen des Links ein Passwort verlangt werden soll, gib eines unter **Passwort (optional)** ein. Setze ein Häkchen bei **Dateien des Projektordners einbeziehen**, damit die Personen auch die Dateien im Ordner des Projekts durchsuchen und herunterladen können (siehe [Was sie sehen](#what-they-see)).
6. Klicke auf **Link für diese Person erstellen** (**Link erstellen** bei einem Link für jeden, der ihn hat). Kopiere ihn mit der Schaltfläche zum Kopieren und schicke ihn weiter, oder klicke auf die Schaltfläche für den QR-Code, um ihn als QR-Code für die Kamera eines Smartphones anzuzeigen. Der Link wird nur jetzt angezeigt: Die App behält nur einen Fingerabdruck davon, deshalb kann sie ihn nicht noch einmal anzeigen. Du kannst jederzeit einen neuen erstellen.

Auch Agenten können nach jeweiliger Freigabe Links erstellen: „Teile mein Projekt Abschlussarbeit einen Monat lang mit Maria zum Kommentieren.“

### Was eingeladene Personen sehen

Ihr Link öffnet das Projekt für sich allein, im Design der App, ohne etwas anderes von dir drumherum:

- Oben stehen Zeichen, Name und Beschreibung. Rechts nennt das Menü unter dem eigenen Namen Rechte, Ablauf und freigebende Person und bietet **Sprache** mit Deutsch, Englisch, Chinesisch und Griechisch sowie **Design** mit **Hell**, **Dunkel** oder **Geräteeinstellung übernehmen** für diesen Browser.
- **Dokumente**: die Seiten, Dokumente, Folien, Tabellen, LaTeX-Dokumente und Notebooks des Projekts, jeweils mit ihrem Bild. Eines öffnet sich zum Lesen so, wie es seine eigene Adresse zeigt (ein LaTeX-Dokument als gesetzte Seiten, sein Quelltext einen Klick entfernt), mit **Herunterladen** für seine Dateien: ein PDF, ein Word-Dokument, das LaTeX-Projekt und so weiter. Mit **Dokumente bearbeiten** öffnen sich Dokumente, Tabellen, Folien, Seiten und Designs stattdessen in ihrem Editor.
- **Sitzungen**: die Sitzungen des Projekts, so wie ein [Link zum Lesen](/guide/devices#share-a-session-with-a-read-only-link) eine Sitzung zeigt: die Unterhaltung, die Schritte mit ihren Namen, Dateiänderungen und Seiten, die der Agent gezeigt hat, und man liest live mit, während ein Agent arbeitet. Nie die Ausgabe von Befehlen, das Denken des Agenten oder das, was ein Schritt bekommen hat. Eine vertrauliche Sitzung wird nie angezeigt.
- **Dateien**, wenn du **Dateien des Projektordners einbeziehen** angekreuzt hast: der Ordner des Projekts zum Durchsuchen und Herunterladen. Textdateien lassen sich zum Lesen öffnen, und mit **Dokumente bearbeiten** auch bearbeiten, wobei alle, die eine Datei geöffnet haben, die Änderungen und Cursor der anderen live sehen. Versteckte Dateien und Ordner (solche, die mit einem Punkt beginnen, wie `.git`) und alles außerhalb des Projektordners werden nie angezeigt; eine Datei über 10 MB wird hier nicht geöffnet.
- **Ausführungen**, wenn das Projekt Experimente hat: Name jedes Laufs, wie er verlaufen ist und wann, seine Metriken und seine Einstellungen. Nie sein Befehl, sein Ordner, sein Log oder der Computer, auf dem er lief.
- **Leseliste**, wenn die Reading-list-App zugeordnete Fachartikel enthält: verlinkter Titel, Autoren, Papersort, Jahr, Lesestatus und Tags, niemals private Notizen oder Dateien.

Beim Öffnen eines Links mit Passwort wird zuerst danach gefragt: **Passwort erforderlich**, dann **Link-Passwort eingeben**. Wer einen Link für jeden, der ihn hat, benutzt, findet unter seinem Namen **Dein Anzeigename**, zunächst mit **Anonym**, bis er einen eingibt; unter diesem Namen erscheinen seine Kommentare.

Die Seite aktualisiert sich von selbst, jede Minute, solange sie offen ist. Agenten, die im Projekt arbeiten, erfahren, mit wem es geteilt ist und dass diese Personen seine Sitzungen lesen, sodass sie Keys, Passwörter und private Angaben darin vermeiden.

### Kommentare unter eigenem Namen

**Kommentare** neben einem Dokument, LaTeX, Folien, Tabellen oder einer Seite, auf dem Smartphone darüber, zeigt Kommentare und Antworten mit Urheber. Eigene erscheinen als **Du**, Agenten als **Agent**, deine unter deinem Freigabenamen. Diesen nennt **Deine Kommentare erscheinen für sie unter dem Namen** unten im Freigabedialog, zunächst „Eigentümer“; **Ändern** passt ihn an.

Zum Kommentieren klicken sie auf **Kommentar hinzufügen** und fügen dann die Worte ein, um die es geht, aus dem Dokument kopiert, oder lassen sie weg, um das ganze Dokument zu kommentieren; bei Folien wählen sie die Folie, bei einer Tabelle das Blatt und die Zelle (etwa B4). Sie können jeden Kommentar beantworten und erledigen oder wieder öffnen, aber nur ihre eigenen ändern oder löschen. Mit **Dokumente bearbeiten** kommentieren sie im Editor selbst, so wie du.

In deinem Editor erscheinen Gastkommentare unter deren Namen. Agenten lesen und beantworten sie wie deine, etwa „Beantworte Marias Kommentare zu Kapitel 3“. Sie sollen Kommentare nur als dokumentbezogene Aufträge behandeln und andere verlangte Aktionen wie Befehle, Dateizugriffe oder Nachrichten an Dritte nur auf deinen Auftrag ausführen. Neue Kommentare oder Antworten erzeugen eine Benachrichtigung wie „Maria hat kommentiert: …“ und einen Eintrag im [Posteingang](/inbox), etwa „Maria hat ‚Abschlussarbeit, Kapitel 3‘ kommentiert“. Er bleibt bis zu einer Antwort von dir oder einem Agenten beziehungsweise bis zur Erledigung.

Kommentare werden als Dokumentversion gespeichert, direkt aufeinanderfolgende gebündelt. Speichervorgänge im Editor erhalten währenddessen eingegangene Kommentare an ihren Textstellen.

### Änderungen unter eigenem Namen

Mit **Dokumente bearbeiten** gespeicherte Änderungen erstellen eine neue Version unter dem Gastnamen in **Versionen**. Agenten erfahren den letzten Bearbeiter. Gäste können fremde Kommentarurheber nicht ändern und fremde Kommentare nicht löschen. Bei zwischenzeitlichen Dokumentänderungen fragt die App vor dem Überschreiben; die andere Fassung bleibt im Versionsverlauf.

### Freigaben ändern oder beenden

Im Dialog zum Teilen listet **Geteilt mit** jede Person auf, mit dem, was sie tun darf, bis wann und was sie zuletzt getan hat. Ihr Menü **Mehr** (⋯) bietet:

- **Nur ansehen**, **Ansehen und kommentieren** oder **Dokumente bearbeiten**: was die Person tun darf, wirksam ab ihrem nächsten Klick.
- **Dateien des Projektordners einbeziehen**: ob sie auch die Dateien des Projekts sieht.
- **Passwort festlegen** (oder **Passwort ändern** und **Passwort entfernen**, wenn es eines gibt): Wer den Link öffnet, wird danach gefragt. Eine Zeile zeigt **Jeder mit dem Link**, **Passwortgeschützt** und **Dateien** dafür, was jeder Link hat.
- **Ab jetzt eine Woche lang**, **Ab jetzt einen Monat lang** oder **Bis zur Deaktivierung**;
- **Neuen Link erstellen**: deaktiviert den alten sofort. Sende den neuen Link. Identität und Kommentare bleiben erhalten;
- **Freigabe beenden**: deaktiviert den Link sofort, erhält aber Beiträge unter dem Namen.

Ein Link, der abgelaufen ist, angehalten oder neu erstellt wurde, sagt das beim Öffnen („Dieser Link ist abgelaufen“, „Dieser Link wurde ausgeschaltet“), und die Person kann dich um einen neuen bitten.

### Einem Hydor-Konto Zugriff erteilen

Wenn du [Konten für andere Personen](/guide/app#give-other-people-accounts-of-their-own) angelegt hast, kannst du einer von ihnen das Projekt ohne Link geben. Klicke im Dialog „Teilen“ auf **Hydor-Konten** (neben **Links teilen**; nur du als Admin siehst es), wähle unter **Konto auswählen …** ein Konto aus, lege fest, was es darf, und klicke auf **Zugriff erteilen**:

- **Ansicht**: Die Person öffnet das Projekt und seine Dokumente, nur lesend.
- **Kommentar**: Sie kommentiert zusätzlich.
- **Bearbeiten**: Sie ändert zusätzlich seine Dokumente und die Dateien in seinem Ordner und kann, wenn ihr Konto Agenten nutzen darf, darin den App-eigenen Agenten starten.
- **Verwalten**: Sie teilt und ändert das Projekt zusätzlich wie du.

**Konten mit Zugriff** listet jedes Konto mit seiner Stufe auf, die sich sofort ändern lässt, und mit **Zugriff entziehen** nimmst du ihn wieder weg. Die Personen melden sich mit ihrem eigenen Benutzernamen und Passwort an und finden das Projekt in ihrer Seitenleiste. Gibt es noch kein Konto, steht im Tab „Noch keine Benutzerkonten“ mit einem Link zu **Einstellungen → Benutzer**.

### Was nie geteilt wird

- **Deine Agenten**: Personen mit einem Link können keine Sitzung starten oder steuern und keinen Agenten etwas fragen. Sie lesen Sitzungen und kommentieren Dokumente. (Ein Konto deines Hydor mit **Agenten in der Sandbox nutzen** kann den App-eigenen Agenten abgeschirmt starten; siehe [Anderen Personen eigene Konten geben](/guide/app#give-other-people-accounts-of-their-own).)
- **Deine Dateien**: kein Ordner von dir, und der eigene Ordner des Projekts nur, wenn du **Dateien des Projektordners einbeziehen** angekreuzt hast, und dann ohne seine versteckten Dateien. Sonst zeigen nur das, was das Projekt behält (seine Seiten, Dokumente, Bilder und Ähnliches), und seine Sitzungen als Leselinks etwas davon.
- **Deine Einstellungen, deine anderen Projekte** und alles andere in der App. Der Link einer Gruppe zeigt die eigenen Dinge der Gruppe, nicht die der Projekte, die sie zusammenbringt.
- **Etwas ausführen**: Eine HTML-Seite (eine kleine App, ein Tracker) wird mit ihren Daten so gezeigt, wie sie sind, und was sie ändert, wird nicht gespeichert; mit **Dokumente bearbeiten** ändern sie ihre Worte, Bilder und das Layout, nie ihren Code (ihre Skripte und das, was beim Anklicken läuft); ein Notebook zeigt seine Zellen und Ausgaben und läuft nie. LaTeX-Dokumente werden über einen Link nur dort geändert, wo TeX von bubblewrap abgeschottet läuft (Linux); anderswo lesen und kommentieren die Personen sie.

Jeder lange Zufallscode öffnet ein Projekt für eine Person. Ungültige Codes zählen wie falsche Passwörter derselben Herkunftsadresse: Nach zehn Versuchen pro Stunde sind Links und Anmeldung für diese Adresse eine Stunde gesperrt. Siehe [Zugriff von einem anderen Gerät](/guide/devices#reach-the-app-from-another-device).

## Ein Projekt an einen anderen Computer senden

Wenn Hydor auf mehr als einem Computer läuft (siehe [Andere Computer aus einer App nutzen](/guide/devices#use-other-machines-from-one-app)), kann ein Projekt von einem zum anderen wandern: als **Kopie**, für immer **verschoben** oder als Kopie, die du mit dem Original **synchron hältst**. Haben beide Computer den Ordner des Projekts schon, auf einem NAS oder einem Netzlaufwerk, lassen sich die beiden Projekte stattdessen mit **Gemeinsamen Ordner verwenden** verknüpfen, und es wird keine Datei kopiert. Es ist ein einziger Dialog im Menü des Projekts. Eine Kopie, eine Verschiebung oder eine synchron gehaltene Kopie kommt vollständig auf dem anderen Computer an: seine Dateien mit ihrem Git-Verlauf, seine Skills, was Agenten sich dazu merken, sein Wiki, seine Dokumente, was es behalten hat und seine Agenten.

Auf jedem Computer muss Hydor 0.120.0 oder neuer laufen; für das Verknüpfen eines gemeinsamen Ordners braucht es auf beiden 0.129.0 oder neuer. Ein Computer mit einer älteren Version sagt das („… runs Hydor …: update it there to send projects to it“ oder „… to link a shared folder with it“); aktualisiere ihn von dort aus, wo du gerade bist (siehe [Wenn ein Computer ein älteres Hydor hat](/guide/devices#when-a-machine-has-an-older-hydor)). Eine Gruppe von Projekten lässt sich nicht senden oder verknüpfen: Tu das für ihre Projekte einzeln.

### Den Dialog öffnen und die Art wählen

1. Öffne die Details des Projekts und klicke oben auf **Mehr** (⋯), oder nutze das ⋯ auf der Karte des Projekts auf der Seite „Projekte“. Wähle **An anderen Computer senden …**. Der Eintrag erscheint, sobald es einen anderen Computer als Ziel gibt.
2. Wähle unter **An** den Computer. Jeder zeigt seinen Zustand; einer, der nicht antwortet, ist ausgegraut, mit dem Grund („Nicht erreichbar“, „Startet neu“). Auch der Computer, auf dem du die App geöffnet hast, zählt, wenn das Projekt auf den Seiten eines anderen Computers liegt: Der Dialog sendet von dem Computer, auf dessen Seiten du dich befindest. Auf den eigenen Seiten dieses Computers stehen auch die Computer, die diesen nutzen, solange sie verbunden sind (siehe [An einen Computer senden, der diesen nutzt](#send-to-a-machine-that-uses-this-one)).
3. Wähle unter **Wie** eine Möglichkeit:
   - **Kopieren**: Eine Kopie geht dorthin, und dieses Projekt bleibt, wie es ist.
   - **Synchron halten**: Eine Kopie geht dorthin, und eine Änderung an einem der beiden Projekte erreicht das andere, solange beide Computer eingeschaltet sind (siehe [Zwei Kopien synchron halten](#keep-two-copies-in-sync)). Die Option ist ausgegraut („Einer der beiden muss dieser Computer sein“), wenn das Projekt auf einem deiner anderen Computer liegt und der Zielcomputer ebenfalls ein anderer ist: Der Computer, auf dem du die App geöffnet hast, muss einer der beiden sein, denn er hält die Verbindung.
   - **Gemeinsamen Ordner verwenden**: Es wird nichts kopiert, weil beide Computer den Ordner des Projekts schon haben. Die beiden Projekte werden verknüpft, und was Hydor von einem Projekt speichert, wird abgeglichen (siehe [Gemeinsamen Ordner verwenden](#use-a-shared-folder)). Es ist genauso ausgegraut wie **Synchron halten** („Einer der beiden muss dieser Computer sein“) und bei einem Computer, der nur diesen nutzt („Über Hydor auf … verknüpfen“).
   - **Verschieben**: Das Projekt geht dorthin und verlässt diesen Computer; sein Ordner kommt hier in den Papierkorb (siehe [Ein Projekt verschieben](#move-a-project)). Eine Zeile unter den Optionen weist darauf hin.
4. Bei **Kopieren**, **Synchron halten** und **Verschieben** sieh dir **Was mitgeht** und **Wohin auf …** (unten) an und klicke dann auf die Schaltfläche mit dem Namen der Auswahl. Bei **Gemeinsamen Ordner verwenden** treten **Sein Ordner auf …** und zwei kurze Listen an deren Stelle (siehe [Gemeinsamen Ordner verwenden](#use-a-shared-folder)), und die Schaltfläche heißt **Verknüpfen**. Mit **Abbrechen** verlässt du den Dialog, ohne etwas zu senden oder zu verknüpfen.

Bei einer Kopie, einer Verschiebung und einer synchron gehaltenen Kopie fragt Hydor den Computer, auf dem das Projekt liegt, was er mitschicken würde, bevor du etwas sendest, und fragt den anderen Computer, wohin er es legen würde. So zeigt der Dialog echte Zahlen.

### Was mit einem Projekt mitgeht

Das gilt für **Kopieren**, **Synchron halten** und **Verschieben**: **Gemeinsamen Ordner verwenden** sendet nichts. Unter **Was mitgeht** steht in der ersten Zeile, wie viel von seinem Ordner mitgeht: „1.284 Dateien · 2,3 GB, mit seinem Git-Verlauf“. Eine Zeile darunter, **Auch**, listet auf, was sonst noch mitgeht, nur die Arten, die das Projekt hat: „3 Skills · 42 Memory-Notizen · sein Wiki · 5 Dokumente · 12 behaltene Dinge · sein Agent“. Alles Folgende geht mit:

- **Seine Details**: Name, Farbe, worum es geht, seine Richtlinien, der Agent, als der seine Sitzungen starten (wenn es ein eingebauter Agent oder einer der projekteigenen Agenten ist; jeder andere entfällt), und seine Einstellungen für Wiki-Memory, Gemeinsames Wissen und dafür, ob es aus anderen Projekten durchsuchbar ist.
- **Sein Ordner** mit dem Git-Verlauf (dem Ordner `.git`), sodass er dort ebenfalls ein funktionierendes Repository ist.
- **Seine anderen Ordner**: die Ordner, mit denen es arbeitet, nur wenn du **Auch seine anderen Ordner kopieren** ankreuzt (die Option erscheint, wenn es welche unter deinem Home-Ordner hat, mit ihrer Größe). Sie gehen an dieselbe Stelle unter dem Home-Ordner des anderen Computers, wenn diese Stelle frei ist (fehlt oder leer ist). Liegen dort schon Dateien, wird der Ordner so verwendet, wie er ist, und es wird nichts hineingeschrieben. Ein Ordner außerhalb deines Home-Ordners wird nie kopiert.
- **Seine Skills** und welche davon für das Projekt ein- oder ausgeschaltet sind.
- **Seine Memory-Notizen**: die Notizen, Erkenntnisse und Themen dazu, aufbewahrt für seinen neuen Ordner dort.
- **Sein Wiki**, wenn es eines hat (Wiki-Memory an).
- **Seine Dokumente**: die eigenen Wissensbasen mit den Dateien, die du ihnen hinzugefügt hast. Der andere Computer liest sie neu ein. Ein Ordner, aus dem eine Wissensbasis liest und der im Ordner des Projekts liegt, wird aus dem neuen Ordner gelesen; einer außerhalb kann nicht mitgehen, und der Dialog warnt („Dokumente, die Ordner außerhalb seines Ordners lesen, behalten nur, was darin liegt“).
- **Was es behalten hat**: seine Seiten, Dokumente, Folien, Tabellen, Notebooks, Diagramme, Boards, Bilder, Videos und Töne, so wie sie jetzt sind, sodass jedes dort in seinem eigenen Editor öffnet. Die Dateien, die sie im Ordner des Projekts haben, kommen mit dem Ordner.
- **Seine Agenten**: die projekteigenen Agenten, so wie sie sind, ohne ihre Zeitpläne.

**Auslassen, was neu erzeugt werden kann** ist anfangs angekreuzt: Ordner, die ein Befehl neu erzeugt (wie `node_modules`, Python-Umgebungen und Caches), und Dateien, die das System herumliegen lässt (`.DS_Store`, `Thumbs.db`), bleiben zurück. Der Dialog zeigt, was das spart („node_modules, .venv… 1,9 GB“). Entferne das Häkchen, um alles zu senden. Was du auch wählst, einige Dinge gehen nie mit: Sockets und Ähnliches, die keine Dateien sind, Links, die aus dem Ordner hinausführen, und die Verweisdatei eines Git-Worktrees. Der Dialog warnt, wenn Links zurückbleiben.

Eine Datei, deren Namen das System des anderen Computers nicht haben kann (ein Windows-Computer hat Namen, die er nicht erlaubt, und zwei Namen, die sich nur in der Groß- und Kleinschreibung unterscheiden, sind auf einem Mac- oder Windows-Datenträger ein und derselbe Name), wird ausgelassen, und am Ende des Sendens steht sie unter **Was ausgelassen wurde**.

### Was zurückbleibt

Der Dialog sagt: „Bleibt hier: seine Unterhaltungen, Experimentläufe und Teilen-Links.“ Ebenfalls nicht gesendet werden: die Versionen und Kommentare dessen, was das Projekt behalten hat (nur die aktuelle Version geht mit), die Zeitpläne seiner Agenten, die Auswahl der Startseite für das Projekt und sein Platz in einer Gruppe. Die Kopie beginnt ohne Sitzungen; starte dort neue, und die Agenten dort lesen die Notizen, das Wiki und die Dokumente, die mitgekommen sind.

### Wohin es geht

Unter **Wohin auf** dem Computer steht der Ordner, den das Projekt dort bekommt, den du ändern kannst. Hydor schlägt dieselbe Stelle unter dem Home-Ordner dieses Computers vor, die es hier hat, oder die nächste freie daneben („-2“, „-3“ …); für ein Projekt außerhalb des Home-Ordners den üblichen Ort für neue Projekte dort. Unter dem Ordner steht der freie Platz auf diesem Datenträger: „11,2 GB frei dort“, in Rot, wenn das Projekt mehr braucht („Nur 1,2 GB frei dort; es braucht 2,3 GB“).

Der Ordner muss neu oder leer sein: Liegen dort schon Dateien, wird nichts gesendet, und der Dialog sagt „Dort liegen schon Dateien in …: Wähle einen neuen oder leeren Ordner“. Vorhandene Dateien werden nie überschrieben.

Das Projekt kommt als neues, eigenes Projekt an (mit einer neuen ID). Seine Übersicht sagt unter seinem Ordner, woher es kam: „Kopiert von Laptop · 27. Nov.“ oder „Verschoben von Laptop · 27. Nov.“; bei einer synchron gehaltenen Kopie steht stattdessen ihr Zustand unter ihrem Namen.

### Zusehen und dort öffnen

Sobald du klickst, zeigt der Dialog einen Balken: „Senden · 45 % · 1,0 von 2,3 GB“, darunter die Anzahl der Dateien. Es läuft im Hintergrund weiter: Du kannst den Dialog mit **Schließen** schließen und weiterarbeiten, und ein Hinweis sagt dir, wann es fertig ist („Thesis ist jetzt auf GPU-Box“) oder warum es fehlgeschlagen ist. **Senden abbrechen** stoppt es, und der andere Computer entfernt alles, was er bekommen hatte, sodass dort nichts halb Fertiges bleibt.

Ist es fertig, sagt der Dialog „„Thesis“ ist jetzt auf GPU-Box“, was aus dem Original geworden ist, und zeigt **Dort öffnen**, womit das neue Projekt auf seinem Computer geöffnet wird. Konnte etwas nicht platziert werden (ein Name, den der andere Computer nicht haben kann, der Außenordner eines Dokuments), listet **Was ausgelassen wurde** es auf. Schlägt das Senden fehl, sagt der Dialog warum, mit **Erneut versuchen**.

Eine Datei, die sich ändert, während sie gelesen wird, wird von diesem Senden ausgelassen, statt halb verändert kopiert zu werden; sende erneut oder halte die beiden synchron, um sie herüberzubringen.

### An einen Computer senden, der diesen nutzt

Manche Computer erreichen diesen, aber dieser erreicht sie nicht: Dein Laptop hat diesen Server in seinen [Einstellungen → Computer](/settings?s=machines), doch ein Server kann keine Verbindung zu einem Laptop hinter deinem Router aufbauen. Auf den eigenen Seiten dieses Computers (etwa ein Server, den du im Browser unter seiner Adresse geöffnet hast) stehen deshalb auch die Computer, die diesen nutzen, unter **An**, **solange sie verbunden sind**, also solange Hydor auf ihnen läuft. Jeder heißt so wie das Zugriffstoken, das er hier benutzt (das du unter **Einstellungen → Computer → Zugriff von anderen Computern** erstellt hast, siehe [Anderen Computern Zugriff auf diesen geben](/guide/devices#let-other-machines-use-this-one)), zum Beispiel „My laptop“.

Da dieser Computer ihn nicht erreicht, **sendet der Computer, den du wählst, selbst**: Er liest das Projekt von hier und schreibt es bei sich, genau als hättest du es in Hydor auf diesem Computer gesendet. Der Dialog funktioniert wie sonst: **Was mitgeht**, **Wo auf My laptop** (von diesem Computer erfragt), **Kopieren**, **Synchron halten** oder **Verschieben**, der Balken („Senden · 45 % · …“), **Senden abbrechen** und der Hinweis am Ende. **Dort öffnen** gibt es nicht, denn dieser Computer kann dessen Seiten nicht öffnen: Der Dialog sagt „Öffne es in Hydor auf My laptop: Du findest es dort unter Projekte“, mit **Schließen**.

- **Beide Computer brauchen Hydor 0.122.0 oder neuer.** Einer mit älterem Hydor ist ausgegraut („Aktualisiere zuerst Hydor dort“).
- **Der Ordner dort muss im Home-Ordner des anderen Computers liegen.** Sonst sagt der Dialog „Von hier aus kann ein Projekt nur in einen Ordner im Home-Ordner des anderen Computers gesendet werden: Um es woanders abzulegen, sende es aus Hydor auf dem anderen Computer“.
- **Synchron halten**: Der andere Computer hält die Verbindung (siehe [Zwei Kopien synchron halten](#keep-two-copies-in-sync)), die Runden laufen also, solange Hydor auf ihm läuft. Bei der Kopie auf diesem Computer fehlt **Jetzt synchronisieren**; der Zustand wird wie sonst angezeigt, und **Synchronisierung beenden** funktioniert auch hier.
- **Ist er nicht verbunden**, wenn du sendest, sagt der Dialog „Dieser Computer ist gerade nicht verbunden: Öffne dort Hydor“. Verschwindet er mittendrin (seine App wird beendet oder er geht in den Ruhezustand) und kommt nicht innerhalb von 3 Minuten zurück, endet das Senden hier mit „Lost touch with My laptop: open Hydor there to see whether it arrived“. Es kann trotzdem dort angekommen sein: Sieh in seinen Projekten nach.
- **Nur von den eigenen Seiten dieses Computers.** Ein Projekt auf den Seiten eines anderen Computers kann nicht an einen Computer gesendet werden, der diesen nutzt.

Sobald dieser Computer es diesem erlaubt, ihn zu öffnen (siehe [Einem Computer, den du nutzt, erlauben, diesen zu öffnen](/guide/devices#let-a-machine-you-use-open-this-one)), wird er nicht mehr nur aufgelistet, solange er verbunden ist: Er gehört dann zu den Computern hier unter Einstellungen → Computer, wie jeder andere auch. Projekte können dann in beide Richtungen gesendet werden, auch von seinen Seiten aus, und ein Projekt, das synchron gehalten wird, bleibt synchron, egal welcher Computer die Verbindung hält. Die Auswahlmöglichkeiten im Dialog sind dieselben wie bei jedem anderen Computer.

### Zwei Kopien synchron halten

**Synchron halten** erstellt eine Kopie und überträgt anschließend Änderungen in beide Richtungen, solange die beiden Computer eingeschaltet sind. Um weitere Computer einzubeziehen, wähle **Weiteren Computer hinzufügen**, wenn die Kopie ankommt, oder **Synchronisierungscomputer hinzufügen …** im Menü **Mehr** des Projekts auf dem Computer, der die Synchronisierung verwaltet. Wähle die gewünschten Computer nacheinander aus. Derselbe Computer verbindet alle Kopien, sodass eine Änderung vom Laptop über diesen Computer zum Arbeitsplatzrechner gelangen kann. Eine Kopie, die offline war, holt die Änderungen nach, sobald sie und der Computer, der die Synchronisierung verwaltet, wieder erreichbar sind.

**Was synchron gehalten wird:**

- die **Dateien** des Projekts (sein Ordner),
- seine **Skills** und sein **Wiki** (wenn es eines hat),
- seine **Details**: Name, Farbe, worum es geht und seine Richtlinien,
- seine **Agenten**: die, die im Projekt arbeiten, und der Agent, als der seine Sitzungen starten,
- seine **Einstellungen**: Wiki-Memory und die meisten Dokumente, die sein Wiki liest, ob seine Sitzungen auch das Gemeinsame Wissen durchsuchen, ob andere Projekte es durchsuchen dürfen und welche Skills dafür ein- oder ausgeschaltet sind,
- seine **Memory-Notizen**: die Notizen und Erkenntnisse, die Agenten geschrieben haben. Themen und Profile sind die eigenen Zusammenfassungen jedes Computers und bleiben, wie sie sind.

Etwas, das das Projekt behalten hat (eine Seite, ein Dokument, ein Bild …), ist eine Datei in seinem Ordner und wird deshalb als Datei synchronisiert; das Projekt auf dem anderen Computer liest eine Änderung als neue Version dieser Sache ein.

**Wie Agenten mitgehen.** Ein Agent, der im Projekt arbeitet, wird auch auf dem anderen Computer erstellt und arbeitet dort im Projekt. Die Agenten beider Computer mit demselben Namen gelten als ein Agent. Wird einer von ihnen geändert, geht das Geänderte Feld für Feld auf den anderen über; wurde dasselbe Feld auf beiden geändert, gewinnt der Computer, der die Verbindung hält. Ein Agent, den du auf einem Computer löschst, wird auch auf dem anderen gelöscht, außer er hat dort Zeitpläne: Dann bleibt er. Einer, der dort auch in anderen Projekten arbeitet, wird nur aus diesem Projekt herausgenommen. Einer, der das Projekt nur auf dem anderen Computer verlassen hat und dort noch existiert oder der in jedem Projekt arbeitet, wird nicht gelöscht. Ein integrierter Agent wird auf diese Weise nie geändert oder gelöscht. Was zu einem Computer gehört, bleibt auf ihm: die Zeitpläne eines Agenten, sein Posteingang und seine Ergebnisse, die Seiten, an die seine Ergebnisse gehen, die Projekte, in denen er arbeitet, und woher er importiert wurde. Der Agent, als der die Sitzungen eines Projekts starten, ist auf beiden Computern derselbe Agent: ein integrierter von selbst, einer von dir als der Agent, mit dem er gepaart ist und der zuerst erstellt wird.

**Was nicht:**

- **Der eigene Ordner von Git** (`.git`): Jeder Computer behält seinen eigenen Verlauf. Nutze Git selbst (Push und Pull), um Commits zu teilen; was in den Arbeitsdateien steht, wird wie jede andere Änderung synchronisiert.
- **Was Git ignoriert**: In einem Projekt, dessen Ordner ein Git-Repository ist, bleiben die Dateien, die Git ignoriert, auf ihrem Computer; die Dateien, die es verfolgt, und neue, die es nicht ignoriert, werden synchronisiert. Ein Projekt, das kein Repository ist, synchronisiert alle seine Dateien.
- **Ordner, die ein Befehl neu erzeugt**, wie `node_modules`, Python-Umgebungen und Caches.
- Seine Unterhaltungen, Experimentläufe, **Zeitpläne** und Dokumente, wie bei einer Kopie: Sie bleiben auf dem Computer, auf dem sie sind. Ein Zeitplan lässt sich einzeln auf den anderen Computer verschieben (siehe [Aufgabe auf einen anderen Computer verschieben](/guide/tasks#move-a-task-to-another-machine)). Ein Projekt mit mehr als 200.000 Dateien kann nicht synchron gehalten werden.

**Wann:** Eine Runde findet statt, wenn die Verknüpfung hergestellt wird, danach alle 30 Sekunden bis 5 Minuten (je schneller die letzte Runde war, desto früher kommt die nächste), wenn du auf **Jetzt synchronisieren** klickst, und ein paar Sekunden nach einer Änderung im Ordner des Projekts auf einem der beiden Computer: Der Computer, der die Verknüpfung nicht hält, benachrichtigt den anderen sofort, solange beide eingeschaltet sind. Eine Runde überträgt die Änderungen in beide Richtungen: Eine neue oder geänderte Datei geht an den anderen Computer, und eine Datei, die du löschst, wird dort ebenfalls gelöscht (sie landet im Papierkorb dieses Computers). Seiten, die auf einem der beiden Computer geöffnet sind, etwa ein Ordner in Dateien oder eine geöffnete Datei, zeigen eintreffende Dateien ohne Aktualisieren an.

Ist der andere Computer aus oder nicht erreichbar, sagt das Projekt „Warten auf GPU-Box“, und nichts geht verloren: Es wird wieder synchronisiert, sobald der Computer zurück ist.

**Welcher Computer die Verbindung hält.** Ein Computer übernimmt das Synchronisieren: der, auf dem du die App geöffnet hattest, als du das Projekt gesendet hast (deshalb muss für „Synchron halten“ einer der beiden dieser Computer sein); bei einem Projekt, das an einen Computer gesendet wurde, der diesen nutzt (siehe [An einen Computer senden, der diesen nutzt](#send-to-a-machine-that-uses-this-one)), hält dieser die Verbindung. **Jetzt synchronisieren** gibt es nur dort. Beide Projekte zeigen den Zustand, und **Synchronisierung beenden** funktioniert bei beiden.

### Wenn beide Kopien dieselbe Datei ändern

Hat sich eine Datei seit der letzten Runde auf beiden Computern geändert, behält Hydor beide Versionen. Die später geänderte bleibt unter dem Namen der Datei, und die andere wird daneben aufbewahrt als:

> report (conflict, laptop, 2026-11-27 14.05).docx

also der Name der Datei, dann „conflict“, der Name des Computers, von dem diese Version stammt, und wann sie zuletzt geändert wurde (UTC), dann ihre Endung. Beide Kopien bekommen beide Dateien. Sieh sie dir an, behalte die, die du willst, und lösche die andere. Ein Hinweis sagt dir einmal pro Runde, wenn das passiert ist, und das Panel des Projekts listet sie unter **Auf beiden geändert** auf (siehe unten).

Wurde eine Datei auf einem Computer gelöscht und auf dem anderen geändert, gewinnt die geänderte und kommt auf den Computer zurück, der sie gelöscht hat. Ein Detail (etwa der Name), ein Agent oder eine Einstellung, die auf beiden geändert wurde, richtet sich nach dem Computer, der die Verbindung hält. Eine Memory-Notiz, die ein Computer vergessen hat, wird auch auf dem anderen vergessen, und eine neue Notiz auf einem wird dem anderen hinzugefügt.

### Wenn eine Runde viele Dateien entfernen würde

Das Synchronisieren überträgt auch Löschungen, deshalb könnte sich ein Fehler ausbreiten: Ein geleerter Ordner oder ein nicht eingehängter Datenträger auf einem Computer würde den anderen leeren. Würde eine Runde mehr als 20 Dateien eines Teils des Projekts und mehr als die Hälfte dessen, was sie dort kannte, entfernen, hält Hydor diese Löschungen zurück. Das Projekt sagt „Zurückgehalten“, und das Panel sagt, was es tun würde: „… würde 1.200 Dateien auf GPU-Box entfernen: Trotzdem synchronisieren oder Synchronisierung beenden“. Alles andere wird nicht aufgehalten.

Sieh nach, was auf diesem Computer passiert ist. Sind die Löschungen beabsichtigt, klicke auf **Trotzdem synchronisieren** (im Panel oder im Menü des Projekts); andernfalls stelle die Dateien wieder her oder wähle **Synchronisierung beenden**. Dieselbe Sperre gilt, wenn viele Notizen vergessen oder viele Agenten gelöscht werden sollen. Hat ein Computer alle seine Agenten auf einmal verloren, wird deswegen auf dem anderen nichts gelöscht oder erstellt, bis du auf **Trotzdem synchronisieren** klickst.

### Die Synchronisierung ansehen und steuern

Ein synchron gehaltenes Projekt zeigt seinen Zustand unter seinem Namen auf der Seite des Projekts und auf seiner Karte auf der Seite „Projekte“, mit einem Symbol und einer Zeile:

- **Synchron mit GPU-Box · vor 2 Min.**: Die letzte Runde endete mit allem im Gleichstand.
- **Synchronisierung…**: Eine Runde überträgt gerade Dateien.
- **Warten auf GPU-Box**: Der andere Computer ist gerade nicht erreichbar.
- **Zurückgehalten**: Löschungen warten auf dein Wort (siehe oben).
- **Keine Synchronisierung**: Etwas ist schiefgegangen; das Panel sagt, was.

Klicke auf die Zeile, um **Synchron gehalten** zu öffnen: den Zustand, „Seine Kopie: *Thesis* auf *GPU-Box*“ („Verknüpft mit *Thesis* auf *GPU-Box*“ bei einem gemeinsamen Ordner), die Dateien, die **Auf beiden geändert** wurden, mit dem Namen, unter dem jede behalten wurde, und wann, **Was abgeglichen wird** (öffnet die beiden Listen dessen, was abgeglichen wird und was auf jedem Computer bleibt, wie sie der Dialog zeigt) und die Schaltflächen:

- **Jetzt synchronisieren** startet sofort eine Runde (auf dem Computer, der die Verbindung hält). Wenn Löschungen zurückgehalten werden, heißt sie **Trotzdem synchronisieren**.
- **Synchronisierung beenden** beendet sie. Auf dem Computer, der die Verbindung hält, beendet sie sie für beide Projekte; beide Kopien bleiben, wie sie sind, und nichts wird gelöscht. Auf dem anderen Computer ausgeführt, hört dieses Projekt auf zu synchronisieren, und der Computer, der die Verbindung hält, bemerkt das und beendet die Verbindung, mit einem Hinweis. Wenn du das Projekt auf einem Computer löschst, endet die Verbindung ebenfalls.

Bei mehreren Computern öffnet die Statuszeile eine Liste der Kopien. Bei jeder Kopie siehst du ihren Status und ihre Konflikte. **Jetzt synchronisieren** und **Synchronisierung beenden** gelten für die Kopie dieses Computers. Im Menü des Projekts gibt es diese Aktionen ebenfalls, wenn es nur eine Verbindung hat (siehe [Das Menü des Projekts](#the-projects-menu)). Ein Agent kann beides für dich erledigen („Halte dieses Projekt mit dem Laptop synchron“).

### Gemeinsamen Ordner verwenden

Nutze das, wenn beide Computer den Ordner des Projekts schon haben, jeder über einen eigenen Pfad: ein Ordner auf einem NAS oder einem anderen Netzlaufwerk, das beide einbinden, oder ein Ordner, den ein Container unter einem anderen Pfad sieht als der Computer, auf dem er läuft. Es wird nichts kopiert. **Gemeinsamen Ordner verwenden** verknüpft das Projekt hier mit dem Projekt dieses Ordners auf dem anderen Computer und gleicht ab, was Hydor außer den Dateien von einem Projekt speichert: seine Details, seine Agenten und Einstellungen, seine Skills und seine Notizen. Die Dateien sind ein Ordner, den beide Computer verwenden, deshalb gibt es darin nichts zu synchronisieren.

1. Öffne den Dialog wie unter [Den Dialog öffnen und die Art wählen](#open-the-dialog-and-choose-how) und wähle den Computer unter **An** und **Gemeinsamen Ordner verwenden** unter **Wie**.
2. Unter **Sein Ordner auf** diesem Computer sucht Hydor den Ordner dort selbst („Suche es auf GPU-Box …“) und trägt ihn ein, wenn er ihn findet. Findet es ihn nicht oder den falschen, gib den Pfad so ein, wie Hydor auf diesem Computer ihn sieht, etwa `/volume2/dev/shop`: in einem Container der Pfad darin. Hydor prüft ihn einen Moment, nachdem du aufgehört hast zu tippen, oder wenn du die Eingabetaste drückst oder das Feld verlässt.
3. Hydor stellt sicher, dass die beiden Pfade ein Ordner sind: Es legt von dem Computer, auf dem das Projekt liegt, kurz eine kleine Datei in den Ordner und sucht sie auf dem anderen Computer. Sie wird sofort wieder entfernt; stoppt etwas die Prüfung zwischendurch, entfernt der Computer, der sie angelegt hat, sie nach einer Minute selbst. Kann der Computer des Projekts selbst nicht in den Ordner schreiben, probiert Hydor es andersherum, mit dem Pfad, den du eingegeben hast. „Derselbe Ordner wie dieser“ unter dem Feld bedeutet, dass er es ist.
4. Hat der andere Computer schon ein Projekt dieses Ordners, sagt das der Dialog („Dort gibt es bereits ein Projekt dazu, „Einkaufen“: Die beiden werden verknüpft. Wo sie sich unterscheiden, gelten die Einstellungen dieses Projekts.“), und dieses Projekt wird verknüpft. Hat er keines, legt Hydor dort eines mit Name, Farbe, Beschreibung und Richtlinien dieses Projekts an, das ein Projekt wie jedes andere ist.
5. Sieh dir die beiden Listen unter dem Feld an, **Abgeglichen** und **Auf jedem Computer** (unten), und klicke dann auf **Verknüpfen**. Ist es fertig, sagt der Dialog „„Einkaufen“ ist mit GPU-Box verknüpft“ und „Es ist mit dem Projekt verknüpft, das dort war.“, wenn er eines gefunden hat. Auch eine Benachrichtigung sagt es dir.

**Was abgeglichen wird.** Seine Details (Name, Farbe, Beschreibung und Richtlinien), seine Agenten, der Agent, als der seine Sitzungen starten, und seine Einstellungen, seine Skills und welche davon dafür ein- oder ausgeschaltet sind, sowie seine Notizen, Erkenntnisse und sein Wiki. Wie Agenten und Einstellungen mitgehen, steht unter [Zwei Kopien synchron halten](#keep-two-copies-in-sync). **Was auf jedem Computer bleibt:** seine Unterhaltungen und Experimentläufe, seine Zeitpläne (du kannst sie einzeln verschieben), die Dokumente, die seinem Memory hinzugefügt wurden, und seine Freigabelinks, die anderen Ordner, mit denen es arbeitet, sowie Programme, Anmeldungen und Keys.

**Durch die Verknüpfung wird nichts im Ordner geschrieben, umbenannt oder entfernt**: Die kleine Datei der Prüfung, die sofort wieder verschwindet, ist alles, was Hydor dort je ablegt. Der Ordner wird bei einer Runde weder aufgelistet noch beobachtet oder berührt.

**Wer gewinnt.** Beim ersten Mal gewinnt dort, wo beide Projekte einen Wert haben und sie sich unterscheiden (ein Name, eine Richtlinie, eine Einstellung, ein Feld eines Agenten), das Projekt, von dem aus du verknüpft hast; was nur eines von beiden hat, geht an das andere. Danach geht eine Änderung auf einem auf das andere über, und was auf beiden geändert wurde, richtet sich nach dem Computer, der die Verbindung hält (siehe [Zwei Kopien synchron halten](#keep-two-copies-in-sync)). Runden laufen wie bei einer synchron gehaltenen Kopie: wenn die Verknüpfung entsteht, alle paar Minuten und wenn du auf **Jetzt synchronisieren** klickst. Ein gemeinsamer Ordner wird nicht beobachtet, deshalb startet eine Änderung darin keine Runde.

**Wenn es sich nicht verknüpfen lässt,** sagt der Dialog in Worten, warum, und **Verknüpfen** bleibt grau:

- „Das ist nicht derselbe Ordner: Eine Datei, die in den einen gelegt wurde, erschien nicht im anderen“: Die beiden Pfade sind zwei Ordner.
- „Auf GPU-Box gibt es keinen Ordner unter …“.
- „„Einkaufen“ wird bereits mit … abgeglichen: Beende das zuerst dort“ (oder „… wird dort bereits mit … abgeglichen: Beende das zuerst dort“, wenn es das Projekt des anderen Computers ist): Ein Projekt wird immer nur mit einem Computer verknüpft oder synchron gehalten.
- „Keiner der beiden Computer kann in diesen Ordner schreiben, deshalb kann Hydor nicht feststellen, ob es derselbe ist“: ein Ordner, der auf beiden schreibgeschützt ist.
- „Der Ordner von „Einkaufen“ ist jetzt nicht vorhanden“: ein Laufwerk, das nicht verbunden ist. Verbinde es und versuche es erneut. Eine bereits bestehende Verknüpfung wartet genauso: Solange das Laufwerk fehlt, warten die Notizen.
- „Es ist bereits auf diesem Computer: Wähle einen anderen Computer“: Der gewählte Computer ist dieser unter einem anderen Namen.

Beide Computer brauchen ein Hydor, das gemeinsame Ordner verknüpft: Bei einem, das das nicht kann, sagt der Dialog „… runs Hydor …: update it there to link a shared folder with it“ (siehe [Wenn ein Computer ein älteres Hydor hat](/guide/devices#when-a-machine-has-an-older-hydor)). Ein Computer, der nur diesen nutzt (siehe [An einen Computer senden, der diesen nutzt](#send-to-a-machine-that-uses-this-one)), wird von hier aus nie verknüpft, da das, was er vom Ordner hat (Notizen, Agenten, Skills), ohne das Wort seines Nutzers hierher käme: Die Auswahl ist mit „Über Hydor auf … verknüpfen“ ausgegraut. Verknüpfe ihn über Hydor auf diesem Computer, wo dieser ein Computer wie jeder andere ist, sobald er ihn öffnen lässt (siehe [Einen Computer, den du nutzt, diesen öffnen lassen](/guide/devices#let-a-machine-you-use-open-this-one)).

**Beenden.** **Synchronisierung beenden** beendet die Verknüpfung wie bei einer synchron gehaltenen Kopie (siehe [Die Synchronisierung ansehen und steuern](#see-and-control-the-syncing)): Beide Projekte und der Ordner bleiben, wie sie sind, und nichts wird gelöscht. Ein über einen gemeinsamen Ordner verknüpftes Projekt **lässt sich nicht verschieben** („Sein Ordner wird mit … geteilt: Beende das zuerst“), da das Verschieben die Dateien des anderen Computers in den Papierkorb legen würde. Sein Zustand wird wie bei einer Kopie angezeigt, und sein Panel ergänzt „Ein Ordner, den beide Computer sehen: Seine Dateien werden nicht kopiert.“

### Ein Projekt verschieben

**Verschieben** sendet das Projekt und entfernt es hier samt allem, was es enthielt, sobald es vollständig und geprüft angekommen ist, denn all das liegt jetzt auf dem anderen Computer. Anders als **Projekt löschen** (siehe [Ein Projekt löschen](#delete-a-project)) bleibt davon nichts für deine übrige Arbeit auf diesem Computer zurück: Sein Ordner, seine Skills und die in seine Dokumente gelegten Dateien kommen in den Papierkorb (du kannst sie von dort zurückholen); seine Dokumente, die Dinge, die es behalten hat, und die projekteigenen Agenten werden entfernt (ein Agent, der auch in anderen Projekten arbeitet, bleibt für diese bestehen); und seine Memory-Notizen werden vergessen, was du im Verlauf des Memory noch sehen kannst. Seine Unterhaltungen bleiben auf diesem Computer, in keinem Projekt; ein verschobenes Projekt beginnt ohne welche. Liegt der Papierkorb auf einem anderen Datenträger und kann den Ordner nicht aufnehmen, bleibt der Ordner, wo er war, und der Dialog sagt das.

Nichts wird entfernt, bevor die Kopie dort vollständig ist: Schlägt das Senden fehl oder brichst du es ab, ist das Projekt weiterhin hier. Die Seite eines verschobenen Projekts schließt sich, nachdem du den Dialog geschlossen hast, da es nicht mehr hier ist. Um an beiden weiterzuarbeiten, nutze **Kopieren** oder **Synchron halten**. Ein Projekt, dessen Ordner mit einem anderen Computer geteilt wird, lässt sich nicht verschieben, da die Dateien des anderen Computers in den Papierkorb kämen: Beende zuerst die Verknüpfung (siehe [Gemeinsamen Ordner verwenden](#use-a-shared-folder)).

## Gemeinsames Wissen für alle Sitzungen

Einmal hinzugefügte Verträge, Handbücher, Notizen, Fachartikel und Ordner lassen sich von Agenten nach Wörtern oder Bedeutung durchsuchen. Antworten zitieren Datei und Seite. **Wissensdatenbanken** sind benannte Sammlungen hochgeladener Dateien und lokaler Ordner.

- **Gemeinsames Wissen** ([die Seite Gemeinsames Wissen](/knowledge)) ist für alle Sitzungen verfügbar, auch in Projekten, sofern dort nicht ausgeschaltet.
- **Das eigene Wissen eines Projekts** auf seinem Tab **Memory** (der Chip **Dokumente**): Nur die Sitzungen dieses Projekts durchsuchen es, und die Sitzungen einer Gruppe, die das Projekt einbindet.

Das gemeinsame Wissen ist eine eigene Seite, ohne Projektspalte daneben. Um es zu öffnen, klicke im Text oben in [Einstellungen → Memory](/settings?s=memory) auf **Gemeinsames Wissen** oder tippe „gemeinsames Wissen“ ins Suchfeld (Strg+K).

## Dokumente hinzufügen

Ohne vorhandenes Wissen zeigt die Seite „Dokumente einmal hinzufügen“ über einem großen Ablagefeld. Ziehe Dateien oder einen Ordner hinein, um die Wissensdatenbank „Meine Dokumente“ anzulegen. **Stattdessen mit einem Ordner auf diesem Computer beginnen** erstellt eine leere Datenbank dieses Namens, der du anschließend einen Ordner zuordnest.

Jede Wissensdatenbank hat ein eigenes Ablagefeld und **Ordner auf diesem Computer hinzufügen**. **Neue Wissensdatenbank** oben, auf dem Smartphone **Neu**, legt weitere getrennte Bestände an. Agenten können gezielt nach Namen suchen; zum Einstieg genügt eine.

### Dateien ablegen oder auswählen

Ziehe Dokumente oder Ordner auf das Feld „Dokumente oder Ordner hier ablegen“, oder nutze **Dateien auswählen** beziehungsweise **Ordner**. Dateien werden in den App-Datenordner kopiert und sofort eingelesen. Spätere Änderungen der Originale werden deshalb nicht übernommen. Ein kleiner Bereich zeigt den Upload. Bei gleichen Dateinamen fragt er nach **Ersetzen**, **Vorhandene Dateien überspringen** oder **Abbrechen**.

Uploads kommen vom gerade verwendeten Gerät. Auf dem Smartphone öffnet **Dateien auswählen** dessen Dateiauswahl; ganze Ordner lassen sich nur am Computer auswählen.

### Einen Ordner auf diesem Computer hinzufügen

1. Wähle bei der Wissensdatenbank **Ordner auf diesem Computer hinzufügen**.
2. Tippe im Menü, das sich öffnet („Einen Ordner einlesen und aktuell halten“), den Namen eines Ordners ein, um ihn unter den zuletzt verwendeten Ordnern und denen in deinem Benutzerordner zu finden, oder gib seinen Pfad ein, etwa `~/Documents/Manuals`. Wähle ihn aus.

Der Ordner bleibt an seinem Ort, ohne Kopie. Seine Schaltfläche steht an der Datenbank. Eine Minute nach App-Start und danach stündlich werden neue und geänderte Dateien eingelesen und entfernte aus dem Bestand genommen. Nach einem Start werden auch zuvor nicht lesbare Dokumente erneut versucht, die eine neuere Version vielleicht unterstützt. **Jetzt noch einmal lesen** im Menü startet sofort.

„Dieser Computer“ ist der Hydor-Server und muss nicht das Gerät vor dir sein.

× an der Ordnerschaltfläche beendet die Einbindung und entfernt seine Dokumente aus der Datenbank. Ordner und Dateien selbst bleiben unverändert.

### Unterstützte Inhalte

- **Dokumente**: PDF, Word, Excel, PowerPoint, OpenDocument, EPUB, CSV und RTF, mit installiertem LibreOffice auch alte .doc-, .xls- und .ppt-Dateien.
- **Text**: Klartext, Markdown, Webseiten ohne HTML-Auszeichnung sowie Code- und Datenformate wie JSON, YAML, Python und JavaScript.

Ausgelassen werden Bilder, versteckte Dateien und Ordner mit Punkt am Namensanfang sowie Werkzeugordner wie `node_modules`, `.git`, `dist`, `build`, `target` und `venv`. Pro Ordner gelten höchstens 20.000 Dateien und zwölf Ebenen. Textdateien über 4 MB werden auf die ersten 4 MB gekürzt; die letzte Passage kennzeichnet den Schnitt. Dokumente über 300 MB werden nicht gelesen. Ein gescanntes PDF ohne Textebene enthält keinen durchsuchbaren Text.

Dokumente werden in Passagen von ungefähr höchstens 1.400 Zeichen geteilt, mit Herkunftsseite, Folie, Tabellenblatt oder Überschrift für Quellenangaben.

## Den Inhalt einer Wissensdatenbank ansehen

Jede Datenbank erscheint als Karte. Unter dem Namen stehen Dokument- und Passagenzahl, bei aktivierter semantischer Suche der Vorbereitungsstand als „Semantisch durchsuchbar“ oder wachsender Prozentwert und die letzte Einlesezeit, etwa „Vor 25 Min. eingelesen“. Während der Verarbeitung steht etwa „12 von 40 werden eingelesen…“.

Ist die semantische Suche aktiv, aber noch nicht bereit, erklärt ein Hinweis über den Datenbanken den Grund. Bis dahin suchen Agenten nach Wörtern:

- **Bedeutungssuche wird auf diesem Computer eingerichtet**, mit aktuellem Schritt wie PyTorch-Installation, einmalig beim ersten Mal;
- **Bedeutungssuche wird gestartet** beim Laden und erstmaligen Herunterladen des Modells;
- **Bedeutungssuche wartet auf freien Arbeitsspeicher** mit verfügbarem und benötigtem Speicher. Alle paar Minuten wird erneut versucht; das Schließen anderer Programme kann helfen;
- **Semantische Suche angehalten** mit Grund. Nach Korrektur, etwa Python-Installation, nutze **Erneut versuchen** oder [Einstellungen → Memory](/settings?s=memory&find=Search%20by%20meaning).

- **Dokumente anzeigen** listet Name oder Pfad, Passagenzahl und Größe. Ein Pin-Symbol kennzeichnet ein Dokument, das du für das Wiki-Memory angeheftet hast. Solange Wiki-Memory an ist, bietet das Menü **Mehr** seiner Zeile **Ins Wiki-Memory einlesen** (anheften) oder **Nicht ins Wiki-Memory einlesen** an (siehe [Wenn ein Projekt zu viele Dokumente hat](/guide/wiki-memory#when-a-project-has-too-many-documents)). **Kein Text** kennzeichnet leere Textbestände, **konnte nicht gelesen werden** einen Fehler mit Erklärung beim Darüberfahren. Ein Klick öffnet das Dokument, **Dokumente ausblenden** schließt die Liste.
- Konnten einige Dokumente nicht gelesen werden, sagt eine rote Zeile, wie viele, mit den ersten paar und dem Grund für jedes.
- Hochgeladene Dateien entfernst du über × am Zeilenende, am Computer beim Darüberfahren sichtbar. Gelöscht wird die Datenbankkopie. Dateien eingebundener Ordner haben kein ×; entferne sie im Originalordner oder beende dessen Einbindung.

## Wissensdatenbanken umbenennen, verschieben, neu einlesen oder löschen

Die Schaltfläche ⋯ (**Mehr**) oben rechts an einer Wissensdatenbank öffnet ihr Menü:

- **Jetzt noch einmal lesen**: liest ihre Dateien und Ordner sofort noch einmal, für gerade hinzugefügte Dateien oder einen geänderten Ordner, und versucht es noch einmal mit den Dokumenten, die nicht gelesen werden konnten.
- **Umbenennen**: öffnet **Wissensdatenbank umbenennen**. Gib den neuen Namen ein (bis zu 60 Zeichen) und klicke auf **Speichern**.
- **Verschieben nach** in **Gemeinsames Wissen** oder eines deiner Projekte. Ein Haken markiert den aktuellen Ort. Projektwissen ist nur dort durchsuchbar, gemeinsames Wissen überall. Die Auswahl erscheint ab dem ersten Projekt;
- **Löschen**: fragt „*Name* löschen?“ Ihre Passagen werden entfernt, und die Dateien, die in sie hineingezogen wurden, mit ihnen; Ordner auf diesem Computer bleiben, wie sie sind. Klicke auf **Löschen**, um fortzufahren.

## Eigene Projektdokumente

Öffne die Details des Projekts, gehe zum Tab **Memory** und wähle den Chip **Dokumente**.

- Füge Dokumente mit **Hinzufügen** → **Dateien…** hinzu oder ziehe Dateien oder einen Ordner an eine beliebige Stelle des Tabs: Dafür wird eine nach dem Projekt benannte Wissensdatenbank angelegt, und die Dokumente kommen in die Liste. **Hinzufügen** → **Ein Ordner, der aktuell gehalten wird…** (oder **Ordner hinzufügen** unter dem Chip) liest einen Ordner auf diesem Computer an Ort und Stelle, wie unter [Einen Ordner auf diesem Computer hinzufügen](#add-a-folder-on-this-computer) beschrieben; ein × neben einem Ordner beendet das Lesen, nach einer Rückfrage. Solange es noch keine Dokumente gibt, ist der Chip eine Ablagefläche, mit **Ordner hinzufügen, der aktuell gehalten wird** darunter.
- Jedes Dokument ist eine Zeile („Dokument · 12 Passagen · 2,1 MB · gestern gelesen“). Klicke darauf, um zu sehen, woher es stammt, sein Format, seine Größe und Passagen, wann es gelesen wurde, **Öffnen**, **Entfernen** (bei einer von dir hinzugefügten Datei: Das löscht die Kopie, die Hydor aufbewahrt hat) und **Ins Wiki-Memory einlesen**. **Dokumente erneut lesen** im Menü **⋯** liest die Dateien und Ordner sofort erneut.
- Das Suchfeld über der Liste durchsucht die Dokumente zusammen mit den Notizen und dem Wiki des Projekts (siehe [Selbst eine Suche ausprobieren](#try-a-search-yourself)).
- Ob die Sitzungen des Projekts auch das Gemeinsame Wissen durchsuchen, steuerst du mit einem Schalter im Tab **Einstellungen**: **Auch das geteilte Wissen durchsuchen**. Er ist an, solange du ihn nicht ausschaltest; ausgeschaltet durchsuchen sie nur die eigenen Dokumente des Projekts (und in einer Gruppe die ihrer Projekte). Die Zeile darunter nennt, wie viele gemeinsame Dokumente es gibt, mit einem Link **Gemeinsames Wissen**.

Eine Wissensdatenbank lässt sich über ihr Menü auf der Seite „Gemeinsames Wissen“ in ein Projekt verschieben (**Verschieben nach**) und wieder zurück. Der eigene Suchindex des Wikis, eine Datenbank namens „Project wiki“, wird nicht unter den Dokumenten eines Projekts aufgeführt.

## Wie Agenten deine Dokumente durchsuchen

Sobald es mindestens eine Wissensdatenbank gibt, bekommen Agenten Tools, um die Dokumente zu durchsuchen, die ihre Sitzung durchsuchen darf, um mehr von einem Dokument rund um eine Passage zu lesen und um aufzulisten, was die Wissensdatenbanken enthalten. Claude Code, Codex, Custom und die Agenten, die ACP sprechen und MCP-Server (Tool-Server) annehmen, bekommen sie alle.

Zu Beginn einer Sitzung erfährt der Agent, welche Wissensdatenbanken er durchsuchen kann und wie viele Dokumente jede enthält; in einem Projekt auch, ob jede die eigene des Projekts ist, eine gemeinsame oder aus einem Projekt, das seine Gruppe einbindet. Ihm wird gesagt, dass er zuerst dort suchen soll, vor dem Web oder Memory, wenn sich eine Frage daraus beantworten lässt; dass er aus dem antworten soll, was die Passagen sagen; dass er jede Passage, die er verwendet, mit ihrer Datei und Seite oder ihrem Abschnitt und ihrem Pfad zitieren soll; und dass er es sagen soll, wenn die Dokumente die Frage nicht beantworten.

In der Unterhaltung erscheint eine Suche als Schritt: **Deine Dokumente durchsucht**, wonach gesucht wurde und wie viele Passagen gefunden wurden, oder „nichts gefunden“. Klicke ihn an, um die Passagen zu sehen, jede mit ihrer Datei, Seite und Wissensdatenbank. Klicke eine Passage an, um die Datei zu öffnen.

### Nach Wörtern, Bedeutung oder exaktem Text suchen

Drei Sucharten stehen bereit:

- **Nach Wörtern** für Passagen mit den Suchwörtern, beste Treffer zuerst, immer verfügbar.
- **Nach Bedeutung** für sinngleiche Inhalte, auch anders formuliert oder anderssprachig. Dafür muss **Bedeutungssuche** unter [Einstellungen → Memory](/settings?s=memory&find=Search%20by%20meaning) aktiv sein, standardmäßig eingeschaltet. Das Modell läuft lokal und bereitet alle Datenbanken im Hintergrund vor. Siehe [Memory](/guide/memory#search-by-meaning). Ohne Aktivierung nennen Wissen-Tabs die passende Einstellung; Agenten verwenden Wortsuche.
- **Exakter Text** für Ausdrücke in Anführungszeichen wie „Kündigungsfrist“ oder reguläre Ausdrücke zwischen Schrägstrichen wie `/INV-\d+/`. Wie grep eignet sich das für Namen, Nummern und Codes; Ergebnisse folgen der Dokumentreihenfolge.

Ohne ausdrückliche Einschränkung kombiniert der Agent Wort- und Bedeutungssuche. Anführungszeichen oder Schrägstriche lösen exakte Suche aus. Standardmäßig erhält er acht Passagen, auf Wunsch bis zu 25, und kann einzelne Datenbanken nach Namen auswählen.

### Selbst suchen

Auf der Seite „Gemeinsames Wissen“ steht über den Wissensdatenbanken ein Feld mit „Probiere die Suche wie ein Agent aus: mit einer Frage oder ‚genauen Wörtern‘ in Anführungszeichen“. Tippe etwas ein und drücke die Eingabetaste. Bis zu 10 Passagen kommen zurück, jeweils mit Datei und Seite, ihrer Wissensdatenbank und der Art, wie sie gefunden wurde: **nach Wörtern**, **nach Bedeutung** oder beides, oder **nach genauem Text** für genaue Texte. Klicke auf eine, um die Datei zu öffnen.

Auf der Seite „Gemeinsames Wissen“ durchsucht dieses Feld das, was eine Sitzung außerhalb jedes Projekts durchsucht. In einem Projekt durchsucht das Suchfeld im Tab **Memory** die eigenen Notizen, das Wiki und die Dokumente des Projekts zusammen, aber nie das Gemeinsame Wissen.

## Welche Sitzungen welches Wissen durchsuchen

| Sitzung | Durchsuchbare Inhalte |
|---|---|
| Ohne Projekt | Gemeinsames Wissen |
| in einem Projekt | die eigenen Dokumente des Projekts und das gemeinsame Wissen, es sei denn, das Projekt schaltet es aus |
| in einer Gruppe | die eigenen Dokumente der Gruppe, die Dokumente jedes Projekts, das sie zusammenbringt, und das gemeinsame Wissen, es sei denn, die Gruppe schaltet es aus |
| Von einer anderen Sitzung gestartet, also Hydor-Subagent | Derselbe Bestand wie bei der übergeordneten Sitzung |

Wissenstools liefern nie unzugängliche Projektdokumente, auch nicht bei direkter Pfadanfrage. Nach Löschen eines Projekts wird dessen Wissensdatenbank gemeinsam verfügbar.

## Einen Agenten fragen

- „Erstelle ein Projekt namens Steuern 2026 für meine Belege und meine Steuererklärung. Die Sitzungen darin sollen als Forscher starten, und jeder Agent darin soll wissen, dass Beträge in EUR angegeben sind.“
- „Erstelle ein Projekt namens Shop für meinen Code in ~/code/shop.“
- „Was enthält mein Projekt Abschlussarbeit in seinen Dateien? Verschiebe den Lese-Tracker hinein.“
- „Speichere diesen Bericht in meinem Projekt Abschlussarbeit, in dessen Ordner reports.“
- „In welchen Ordnern habe ich gearbeitet, die noch nicht in einem Projekt sind? Erstelle Projekte für die zwei, die ich am häufigsten benutze.“
- „Welche meiner Projekte stammen aus Claude Code oder Codex?“
- „Verschiebe meine Sitzung zu den Steuerformularen in das Projekt Steuern 2026.“
- „Nimm diese drei Sitzungen aus ihrem Projekt heraus.“
- „Öffne die Seite Projekte und sortiere meine Projekte nach den meisten Sitzungen.“
- „Welches meiner Projekte hatte seit einem Monat keine Sitzung?“
- „Teile mein Projekt Thesis mit jedem, der den Link hat, nur ansehen, für eine Woche.“
- „Gib dem Konto von Maria Bearbeitungszugriff auf mein Projekt Thesis.“
- „Was braucht mich in meinem Projekt Dense Retriever?“
- „Was ist in meinem Projekt Dense Retriever passiert, seit ich zuletzt nachgesehen habe?“
- „Erstelle für ~/code/scratch nicht von selbst ein Projekt.“
- „Kopiere ~/Downloads/contract.pdf in mein Projekt Steuern 2026 und lass es auch mit ~/Documents/Receipts arbeiten.“
- „Fasse meine Projekte Abschlussarbeit und Lesenotizen zu einem Projekt namens Alles für die Abschlussarbeit zusammen.“
- „Gib meinem Projekt Abschlussarbeit einen Skill: nach APA 7 zitieren und prüfen, dass jeder DOI funktioniert, bevor ich ein Kapitel abgebe.“
- „Kopiere den Skill zum Schreiben in mein Projekt Garten und ändere ihn dort so, dass er einfache Wörter für Kinder verwendet.“
- „Schalte in meinem Projekt Shop-Website den Skill docker ein und den Skill deploy von Claude Code aus, nur für dieses Projekt.“
- „Füge den Ordner ~/Documents/Manuals zu meinem Gemeinsamen Wissen hinzu.“
- „Mache mein Projekt Steuern 2026 privat: Andere Projekte sollen es nicht durchsuchen können.“
- „Verschiebe die Wissensdatenbank Verträge in das Projekt Steuern 2026 und verhindere, dass dieses Projekt das Gemeinsame Wissen durchsucht.“
- „Welche Wissensdatenbanken habe ich, und welche Dokumente konnten nicht gelesen werden?“
- „Teile mein Projekt Abschlussarbeit einen Monat lang mit Maria, damit sie kommentieren kann, und mit Nikos, damit er die Dokumente bearbeiten kann.“
- „Mit wem ist mein Projekt Abschlussarbeit geteilt, und was hat jeder von ihnen zuletzt gemacht?“
- „Beantworte Marias Kommentare zu Kapitel 3 und markiere dann die erledigten als gelöst.“
- „Höre auf, mein Projekt Abschlussarbeit mit Nikos zu teilen.“
- „Kopiere mein Projekt Abschlussarbeit auf meinen GPU-Computer, ohne node_modules, und sag mir Bescheid, wenn es dort ist.“
- „Halte dieses Projekt mit dem Laptop und dem Arbeitsplatzrechner synchron.“
- „Mein NAS-Ordner ~/nas/shop ist derselbe Ordner wie /volume2/dev/shop auf dem NAS-Computer. Verknüpfe mein Projekt Shop mit dem dortigen.“
- „Welche meiner Projekte teilen ihren Ordner mit einem anderen Computer?“
- „Mein Laptop erlaubt es diesem Server, auf ihn zuzugreifen. Sende mein Projekt Abschlussarbeit von hier an den Laptop und halte es synchron.“
- „Verschiebe mein Projekt Steuern 2026 auf den Desktop-Computer zu Hause.“
- „Sende das Projekt Abschlussarbeit an meinen Laptop.“
- „Welche meiner Projekte werden mit einem anderen Computer synchron gehalten, und welche warten oder sind zurückgehalten?“
- „Synchronisiere mein Projekt Abschlussarbeit jetzt mit dem Laptop und sag mir, wenn eine Datei auf beiden geändert wurde.“
- „Beende die Synchronisierung meines Projekts Abschlussarbeit mit dem GPU-Computer.“
- „Was hat das Projekt Abschlussarbeit in den letzten 30 Tagen zu API-Preisen gekostet, und welche Modelle hat es verwendet?“
