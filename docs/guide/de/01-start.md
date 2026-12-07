# Erste Schritte

Dieser Beitrag führt dich durch Hydor: was die App ist, wie ihre Oberfläche aufgebaut ist, wie du deine erste Sitzung startest, Inhalte mit der Suche findest und die App auf dem Smartphone verwendest. Am Ende findest du alle Tastenkombinationen in einer Tabelle.

![Die App mit der Werkzeugleiste und deinen Sitzungen links in der Seitenleiste und der Startseite für neue Aufträge](images/start.webp)

## Was Hydor ist

Hydor führt KI-Agenten auf deinem eigenen Computer aus. Du bedienst sie in einem beliebigen Browser, am Schreibtisch oder auf dem Smartphone. Ein Agent arbeitet an deinem Auftrag: Er liest und schreibt Dateien, führt Befehle aus, recherchiert im Web und berichtet über seine Arbeit. Du kannst Claude Code und Codex mit deinen bestehenden Abos nutzen, Custom als eigenen App-Agenten mit beliebigen Modellen einschließlich offener lokaler Modelle sowie weitere Agenten wie Gemini CLI oder OpenCode. Jede Unterhaltung mit einem Agenten ist eine **Sitzung**. Sie läuft auch bei geschlossener Seite weiter. So kannst du am Schreibtisch beginnen und später vom Smartphone antworten. Neben Programmierung unterstützt Hydor Recherche, Schreiben, Dokumente, Planung und alltägliche Aufgaben.

## Die Oberfläche kennenlernen

Der Bildschirm besteht aus drei Teilen: der **Werkzeugleiste**, einem schmalen Streifen mit Werkzeugen ganz links, einer **Spalte** daneben, die manche Seiten haben, nämlich der **Seitenleiste** mit deinen Sitzungen auf der Startseite und in einer Sitzung oder der eigenen Liste von Apps, Agenten, Hilfe und Einstellungen, und der geöffneten Seite, etwa Startseite, Sitzung oder Einstellungen. Die Werkzeugleiste ist am Computer immer da. Auf dem Smartphone gibt es sie nicht: Dort lässt sich die Seitenleiste als Menü einblenden und enthält auch die Werkzeuge (siehe [Die App auf dem Smartphone verwenden](#use-the-app-on-a-phone)).

Am Computer kannst du die Spalte zwischen 180 und 560 Pixel breit einstellen: Ziehe ihren rechten Rand oder klicke darauf und verwende die linke und rechte Pfeiltaste. Die Breite ist für alle Spalten gleich, und der Browser merkt sie sich.

### Die Werkzeugleiste

Die Werkzeugleiste ist eine Spalte aus Symbolen; zeigst du auf eines oder gehst mit der Tabulatortaste dorthin, nennt ein Hinweis daneben seinen Namen und, wo es eines gibt, sein Tastenkürzel. Das Symbol der geöffneten Seite ist hervorgehoben, daneben sitzt am Bildschirmrand ein Balken in der Akzentfarbe. Von oben nach unten:

- **Sitzungen**: zeigt deine Sitzungen in der Seitenleiste. Auf der Startseite oder in einer Sitzung blendet die Kachel die Seitenleiste ein oder aus (wie Strg+B). Von jeder anderen Seite zeigt sie die Seitenleiste und bringt dich zur Sitzung, die du zuletzt in diesem Fenster geöffnet hattest, sonst zur Startseite. Solange die Seitenleiste ausgeblendet ist, zeigt ein kleiner Punkt auf dieser Kachel, dass auf einem anderen Computer etwas passiert ist (siehe [Zwischen Computern wechseln](/guide/devices#switch-between-machines)).

Dann die Bereiche der App (die Desktop-App hat acht; in der Web-App und auf dem Smartphone sind es sieben, ohne **Browser**):

- **Browser**: ein eigener Browser, nur in der Desktop-App, mit Tabs, privaten Tabs, einer intelligenten Adressleiste, Seitenübersetzung, Leseansicht, Lesezeichen, Verlauf, einem Werbeblocker und Chrome-Erweiterungen, aus dem du einem Agenten eine Seite übergeben kannst. Siehe [Dein eigener Browser](/guide/web#your-own-browser).
- **Projekte**: jedes Projekt als Karte, mit dem, was es enthält, und wann zuletzt darin gearbeitet wurde; ein Klick auf eine Karte öffnet die Details des Projekts. Siehe [Alle Projekte finden](/guide/projects#find-all-your-projects).
- **Dateien**: die Dateien auf diesem Computer, zum Durchsuchen, Öffnen und Bearbeiten. Siehe [Dateiseite öffnen](/guide/files-git#open-the-files-page).
- **Agenten**: deine und die mitgelieferten Agenten mit Aufgaben, Arbeitsorten, Zeitplänen, Modellen und Zuständigkeiten. Siehe [Agenten](/guide/agents).
- **Apps**: wiederkehrende Aufgaben, für die du ein Formular ausfüllst und ein Agent die Arbeit übernimmt. Siehe [Apps](/guide/apps).
- **Git**: deine Repositorys mit ihren Änderungen, Branches und ihrem Verlauf, mit einem kurzen Rundgang, wenn du die Seite zum ersten Mal öffnest. Siehe [Repositorys auf der Git-Seite](/guide/files-git#see-your-repositories-on-the-git-page).
- **Experimente**: Trainings- und Evaluationsjobs, die auf eine freie GPU warten, selbstständig laufen und als Aufzeichnungen aufbewahrt werden, mit einem kurzen Rundgang, wenn du die Seite zum ersten Mal öffnest. Siehe [Experimente](/guide/experiments).
- **Jobs**: die langwierige Arbeit, die deine Sitzungen im Hintergrund ausführen, mit der verbleibenden Zeit und dem, was worauf wartet. Eine Zahl daran zeigt, wie viele Jobs laufen. Siehe [Jobs](/guide/jobs).

Direkt darunter, immer an dieser Stelle:

- **Posteingang**: alle ausstehenden Freigaben, Fragen und Formulare aus sämtlichen Sitzungen, geplanten Aufgaben und Computern. Die Zahl am Symbol nennt, wie viele Dinge gerade auf dich warten. Siehe [Posteingang und Benachrichtigungen](/guide/inbox).
- **Suchen**: öffnet dieselbe Suche wie Strg+K.

Dann, nach etwas Abstand, die Werkzeuge:

- **Nutzung**: wie viel du vom Kontingent jedes Abos verbraucht hast und wann es zurückgesetzt wird, mit den Tabs **Aktivität** und **Arena**. Ein schmaler Balken unter dem Symbol zeigt das übrige Kontingent deiner bezahlten Abos oder, falls du keine hast, deiner kostenlosen Abos. Ist nichts mehr übrig, wird er rot. Siehe [Nutzung, Limits und Kosten](/guide/usage).
- **System**: dieser Computer mit Tabs für **Übersicht** zu Zustand und aktuellem Inhalt seiner Werkzeuge, **Terminal** für auch nach einem Seitenwechsel weiterlaufende Shells, **Vorschau** für lokale Entwicklungsserver, nur auf den eigenen Seiten dieses Computers und **Überwachen** mit Live-Anzeigen für Prozessoren, Grafikkarten, Arbeitsspeicher, Datenträger und aktive Programme. Siehe [Dateien, Git, Terminal und Vorschau](/guide/files-git).
- **Einstellungen**: sämtliche App-Einstellungen. Ein Punkt zeigt eine verfügbare neue Version an. Siehe [Alle Einstellungen](/guide/settings).
- **Hilfe**: öffnet diesen Leitfaden, in dem du auch einen Agenten zur App befragen kannst. Hier startet auch die Willkommenstour.

Die Bereiche stehen in der Reihenfolge Browser, Projekte, Dateien, Agenten, Apps, Git, Experimente, Jobs, dann Posteingang und Suchen, und die Werkzeuge darunter in der Reihenfolge Nutzung, System, Einstellungen, Hilfe: Das ist die Standardreihenfolge. Zum Ändern ziehst du eine Kachel an eine andere Position innerhalb ihrer Gruppe (der Bereiche oder der Werkzeuge ganz unten); Posteingang und Suchen bleiben direkt unter den Bereichen. Eine Kachel, die eine neuere Version mitbringt, nimmt ihren üblichen Platz in der Reihenfolge ein, die du festgelegt hast (Dateien etwa direkt vor Agenten), nicht das Ende der Liste. Deine Reihenfolge gilt auf allen Geräten und für alle angezeigten Computer. Nach einer Änderung stellt ein Rechtsklick auf eine Kachel und **Standardreihenfolge wiederherstellen** alles zurück. In einem zu niedrigen Fenster lässt sich die Werkzeugleiste scrollen.

Die Seitenleiste mit deinen Sitzungen gibt es nur auf der Startseite, in einer Sitzung und in deren Review. **Apps**, **Agenten**, die **Hilfe** und die **Einstellungen** haben eine Spalte derselben Art, mit dem Logo, ihrer eigenen Liste (die Bereiche der Apps-Seite und der Agenten-Seite, die Themen der Hilfe, die Bereiche der Einstellungen) und **Seitenleiste ausblenden**; die Seite **Browser** zeigt ihre Tabs in einer eigenen Spalte, und die übrigen Seiten (Projekte, Posteingang, Nutzung, System …) nutzen die ganze Breite. **Strg+B** blendet die Spalte der Seite ein oder aus, auf der du bist, und alle Spalten sind gleich breit. Eine Spalte, die mehr enthält, als hineinpasst, zeigt ihre Bildlaufleiste, und ihr unteres Ende blendet aus, solange darunter noch mehr kommt. Während die Seite sich erneut mit der App verbindet, erscheint ein durchgestrichenes WLAN-Symbol neben dem Logo oben in der Spalte oder oben in der Werkzeugleiste, wenn keine Spalte zu sehen ist (sie ist ausgeblendet, oder die Seite hat keine).

### Die Seitenleiste

Die Seitenleiste ist die Spalte neben der Werkzeugleiste. Sie enthält:

- Das **HYDΩR**-Logo, am Ende **Sitzungen filtern und gruppieren** und **Seitenleiste ausblenden** (Strg+B). Bei ausgeblendeter Seitenleiste zeigt die Schaltfläche oben links auf der Seite sie wieder an; die Werkzeugleiste bleibt. Auf dem Smartphone stehen hier stattdessen das Logo, der Posteingang, die Filterschaltfläche und **Menü schließen**.
- Eine Computerauswahl, sobald du unter [Einstellungen → Computer](/settings?s=machines) weitere Computer hinzugefügt hast. Sie nennt den angezeigten Computer und zeigt, was auf den anderen passiert ist: eine Zahl auf einer Akzentfarben-Kapsel für dortige Sitzungen, die seit deinem letzten Blick abgeschlossen wurden, und einen orangefarbenen Punkt, wenn Sitzungen dort deine Antwort benötigen. Siehe [Smartphones, andere Computer und Freigaben](/guide/devices).
- **Neue Sitzung** öffnet die [Startseite](#the-start-page).
- Um eine Sitzung zu finden, nutze die Suche: **Suchen** in der Werkzeugleiste (auf dem Smartphone **Suchen** bei den Werkzeugen unten im Menü) oder Strg+K (⌘K auf dem Mac). Sie sucht nach Titel, Ordner, dem Agenten, als der die Sitzung gestartet wurde (gib Tutor ein, um die als Tutor gestarteten Sitzungen zu finden; General bleibt außen vor), und Nachrichteninhalt, auch in archivierten Sitzungen, die mit **Archiviert** markiert sind und nach den übrigen stehen. Siehe [Alles mit Strg+K durchsuchen](#search-everything-with-ctrlk).
- Die Filterschaltfläche in der Kopfzeile (**Sitzungen filtern und gruppieren**) grenzt die Liste ein. Auf einem Smartphone öffnet sich ihr Menü als Blatt vom unteren Bildschirmrand. Seine Abschnitte sind Reihen von Chips: **Agent** (**Alle**, dann die Agenten, als die deine Sitzungen gestartet wurden, die meistgenutzten zuerst; der Abschnitt erscheint, sobald eine Sitzung als Agent gestartet wurde), **Ausführungsumgebung** (**Alle**, dann jedes Programm, auf dem deine Sitzungen laufen: Claude Code, Codex, Custom, Antigravity CLI, Grok Build oder ein anderer Agent, den du hinzugefügt hast) und, sobald du Projekte hast, **Projekt** (**Alle**, dann deine Projekte mit Sitzungen, die mit den meisten zuerst). Jeder Chip nennt, wie viele der Sitzungen in der Liste er zusammen mit deinen anderen Auswahlen zeigen würde, und ein Chip, der keine zeigen würde, ist ausgegraut. Ein Abschnitt mit mehr als zehn Möglichkeiten zeigt neun und **+N mehr** für den Rest. Eine Auswahl gilt sofort und das Menü bleibt offen, die Filter wirken also zusammen, etwa die Sitzungen eines Agenten auf Antigravity CLI in einem Projekt. Solange ein Filter aktiv ist, nennt die oberste Zeile des Menüs, wie viele Sitzungen passen („12 Sitzungen passen“), mit **Alles löschen**. Auf einem Smartphone schließt die Schaltfläche unten (**12 Sitzungen anzeigen**) das Menü. **Neues Projekt …** legt ein Projekt an, und **Neuer Ordner …** (wird angezeigt, während die Liste gruppiert ist) legt einen Ordner für Sitzungen an (siehe [Sitzungen in Ordner sortieren](#sort-sessions-into-folders)). Die Schaltfläche nimmt die Akzentfarbe an, solange ein Filter aktiv ist, und für jeden aktiven Filter erscheint unter **Neue Sitzung** ein Etikett mit Symbol und Name: Sein × zeigt für diesen Filter wieder alle Sitzungen. Eine gefilterte Liste ohne Treffer meldet „Keine Sitzungen entsprechen dem Filter.“ und bietet **Alle Sitzungen anzeigen** an. Der Umschalter **Nach Ordner oder Projekt gruppieren** schaltet die Gruppen für deine Projekte und Ordner ein oder aus (siehe [Die Sitzungsliste](#the-session-list)). Siehe [Die Sitzungen eines Agenten finden](/guide/agents#find-an-agents-sessions) und [Projekte und Wissen](/guide/projects).

### Die Sitzungsliste

Unter **Neue Sitzung** stehen alle Sitzungen, in Gruppen:

- **Aktiv**: alle Sitzungen mit Aktivität in den letzten fünf Minuten, hier oder in VS Code oder einem Terminal, auch bereits beendete. Nach fünf Minuten ohne Aktivität kehren sie in ihre übliche Gruppe zurück, selbst wenn ihr Agent noch geöffnet ist. Sitzungen, die durch ein Nutzungslimit angehalten wurden, bleiben hier, solange ihre automatische Fortsetzung geplant ist; wird diese Fortsetzung abgebrochen, gilt wieder die Fünf-Minuten-Regel. Sitzungen, deren Hintergrund-Agenten, Befehle oder Monitore noch laufen, bleiben ebenfalls hier, egal wie ruhig sie sind, bis diese enden. Eine Sitzung, die in einem Projekt, in einem von dir angelegten Ordner oder in der Gruppe eines Ordners unter **Projekte** liegt, wird dort zusätzlich angezeigt, solange sie aktiv ist: zwei Zeilen für dieselbe Sitzung, die beide die Sitzung öffnen und zeigen, wie es ihr geht. Sobald sie nicht mehr aktiv ist, verschwindet nur ihre Zeile hier. Eine angeheftete Sitzung erscheint, solange sie aktiv ist, auch unter **Angepinnt** statt in ihrem Projekt oder Ordner; eine Sitzung ohne Projekt und ohne Ordner erscheint nur hier (sie wird nicht zusätzlich unter **Heute** und Ähnlichem einsortiert); eine zurückgestellte erscheint nur unter **Zurückgestellt**. Die Zeilen behalten ihre Plätze, solange sie aufgelistet sind; zieh eine Zeile, um sie zu verschieben, oder auf einen Ordner ihres Projekts oder auf die Überschrift eines anderen Projekts, um sie dort einzuordnen (siehe [Eine Sitzung in ein anderes Projekt verschieben](#move-a-session-to-another-project)); sie bleibt auch unter **Aktiv**.
- **Angepinnt**: die Sitzungen, die du angeheftet hast, in der Reihenfolge, in die du sie ziehst. Zieh eine Sitzung aus den Gruppen darunter darauf, um sie anzuheften (Zeilen unter **Angepinnt** lassen sich ebenfalls auf einen Ordner ihres Projekts oder auf die Überschrift eines anderen Projekts ziehen und bleiben dabei angeheftet). Klick auf die Überschrift, um sie einzuklappen; solange sie eingeklappt ist, zeigt sich beim Ziehen einer Sitzung unter der Überschrift ein Feld **Zum Anheften hier ablegen**, auf das du sie fallen lassen kannst.
- **Ordner**: die Ordner, die du selbst für Sitzungen angelegt hast, die in keinem Projekt liegen, falls du welche angelegt hast (siehe [Sitzungen in Ordnern sortieren](#sort-sessions-into-folders)). Sie steht über **Projekte**.
- **Projekte**: eine Gruppe für jedes deiner Projekte, das Sitzungen hat, und für jeden deiner Ordner, in dem zwei oder mehr Sitzungen arbeiten, unter seinem Namen; die zuletzt verwendete steht zuerst, bis du sie in eine eigene Reihenfolge bringst: Zieh eine Gruppe an ihrer Überschrift an eine andere Stelle (auf dem Smartphone halte die Überschrift zuerst einen Moment gedrückt). Diese Reihenfolge ist auf jedem Gerät dieselbe, und eine Gruppe, die du nie verschoben hast (ein neu angelegtes Projekt), steht zuerst. Jede zeigt ihre fünf neuesten Sitzungen; **12 weitere anzeigen** (oder wie viele es eben sind) listet den Rest auf, und **Weniger anzeigen** geht zurück. Die eigenen Ordner eines Projekts (siehe [Sitzungen in Ordnern sortieren](#sort-sessions-into-folders)) stehen unter seiner Überschrift ganz oben.
- **Heute**, **Gestern**, **Diese Woche**, danach Monatsnamen und Jahre: der Rest, danach sortiert, wann die Sitzungen zuletzt aktiv waren.
- **Zurückgestellt**: ganz unten, bis ihre Zeit kommt.

Nur Ordner, die du ausgewählt hast, bekommen eine Gruppe. Der Home-Ordner, der Standardordner, neue Aufgabenordner, die Ordner, in denen Apps laufen, und temporäre Ordner bekommen keine, daher werden ihre Sitzungen nach Tagen sortiert. Eine Sitzung in einem Worktree kommt in die Gruppe des Ordners, aus dem der Worktree erstellt wurde, und jede Sitzung, die im Ordner eines Projekts oder in einem Ordner darin arbeitet, kommt in die Gruppe des Projekts, egal wo sie gestartet wurde: in Hydor, Claude Code oder Codex. Ein Ordner eines Codex-Projekts erscheint unter dem Namen des Projekts. Die Ordner, die die Codex-App für deine ChatGPT-Projekte anlegt, haben nur eine ID als Namen; solange Codex den Namen des Projekts nicht kennt, bekommen sie also ebenfalls keine Gruppe, und ihre Sitzungen zeigen **ChatGPT-Projekt** als Ordner. Gib einem Ordner mit **Ordner umbenennen** im Menü einer seiner Sitzungen einen Namen, dann bekommt er eine Gruppe unter diesem Namen. Zwei Ordner mit demselben Namen werden mit so vielen der übergeordneten Ordner angezeigt, wie nötig sind, um sie zu unterscheiden („client/app“, „server/app“).

Unter **Ordner** und **Projekte** ist die Liste ein Baum: Jede Überschrift hat zuerst ihren Pfeil (klick darauf, um sie einzuklappen), die Sitzungen eines Projekts oder Ordners sind unter seiner Überschrift entlang einer dünnen Linie eingerückt, und eine eingeklappte Überschrift zeigt an ihrem rechten Ende, wie viele Sitzungen sie enthält. Die Überschriften **Aktiv**, **Angepinnt**, **Ordner** und **Projekte** lassen sich einklappen: Klick auf eine, um alles darunter auszublenden, und noch einmal, um es wieder einzublenden. Eingeklappt zeigen **Aktiv** und **Angepinnt**, wie viele Sitzungen sie enthalten, und einen Punkt, wenn eine davon fertig wurde, seit du zuletzt nachgesehen hast. Die Sitzung, die du geöffnet hast, bleibt unter ihrer Überschrift sichtbar, auch wenn ihr Bereich eingeklappt ist. Sie bleiben auf diesem Computer so, wie du sie verlassen hast, abgesehen vom Einklappen jedes Projekts oder Ordners innerhalb von **Projekte**. Das **+** am Ende der Überschrift **Projekte** ist immer sichtbar: **Neues Projekt …**, **Neue Gruppe von Projekten …** (siehe [Ein Projekt anlegen](/guide/projects#make-a-project)) und **Neuer Ordner …**.

Klick auf die Überschrift eines Ordners, um ihn auf eine Zeile einzuklappen, mit der Anzahl seiner Sitzungen und einem Punkt, wenn eine davon fertig wurde, seit du zuletzt nachgesehen hast; klick noch einmal, um ihn zu öffnen. Die Überschrift eines Projekts funktioniert anders: Klick auf seinen Namen, um seine Details in einem Fenster zu öffnen (siehe [Die Details eines Projekts öffnen](/guide/projects#open-a-projects-details)), und nutze den Pfeil vor dem Namen, um seine Sitzungen einzuklappen. Jede Gruppe ist zu Beginn eingeklappt, als Überschrift mit der Anzahl ihrer Sitzungen; öffne die, die du willst, und sie bleiben so, wie du sie verlassen hast. Die geöffnete Sitzung bleibt in ihrer Gruppe sichtbar, eingeklappt oder nicht. Wie du die Gruppen einklappst, wird in diesem Browser gespeichert. Die Schaltflächen am Ende einer Überschrift (auf einem Computer erscheinen sie über dem Ende der Überschrift, wenn du darauf zeigst; auf einem Touchscreen sind sie immer da) sind der Stift, der eine neue Sitzung in diesem Ordner oder Projekt startet, und das **⋯**, das sein Menü öffnet (ein Rechtsklick auf die Überschrift öffnet es ebenfalls): für ein Projekt **Projektdetails**, **Umbenennen** und **Neuer Ordner**; für einen Ordner auf deinem Computer **Umbenennen**, **Ursprünglichen Ordnernamen verwenden** (sobald du ihn umbenannt hast), **Zum Projekt machen** und **In Dateien öffnen**. Um einen Ordner umzubenennen, kannst du auch doppelt auf seinen Namen klicken: Tippe den neuen ein und drücke die Eingabetaste (Esc lässt ihn, wie er war). Ein Projekt benennst du über sein ⋯ → **Umbenennen** um (oder per Rechtsklick auf seine Überschrift). Der neue Name eines Projekts ist sein Name überall; der eines Ordners ist das, was die App ihn nennt: in der Seitenleiste, unter jeder Sitzung und in den Ordnermenüs, auf jedem Gerät (der Ordner selbst behält seinen Namen auf der Festplatte). Leere den Namen, um einem Ordner seinen eigenen zurückzugeben.

Sitzungen, die du in Claude Code oder Codex außerhalb von Hydor hattest (in VS Code, einem Terminal, der Desktop-App von Claude oder der Codex-App), werden ebenfalls aufgelistet. Einmalige Läufe, die ein Skript oder ein Agentenbefehl mit `claude -p` oder `codex exec` startet (eine schnelle Übersetzung oder eine Prüfung), werden ausgelassen: Es sind keine Sitzungen, in denen jemand arbeitet. Die Ordner, in denen du mit ihnen arbeitest, werden von selbst zu Projekten (siehe [Projekte aus Claude Code und Codex](/guide/projects#projects-found-in-claude-code-and-codex)); ihre Gruppe ist also die des Projekts, mit dem Zeichen von Claude Code oder Codex hinter dem Namen (oder beiden). Ein Ordner, dessen Sitzungen von außen kamen, der aber kein Projekt ist (er hat eine Sitzung von außen, oder Hydor hat ihn ausgelassen), behält seine Ordnergruppe wie jeder andere Ordner. Ein Ordner, dessen erste Sitzung außerhalb von Hydor gestartet wurde, zeigt, woher seine Sitzungen stammen: das Zeichen von Claude Code oder Codex hinter seinem Namen, oder beide, wenn er Sitzungen von jedem hat. Zeig auf den Namen oder öffne das **⋯** der Überschrift, um die Apps zu sehen, in denen sie gestartet wurden, etwa **From Codex: VS Code, Terminal**, mit dem Namen des Kontos, wenn sie in einem Konto liegen, das du unter [Einstellungen → Agents → Accounts](/settings?s=accounts&find=Accounts) hinzugefügt hast. Das Zeichen bleibt, wenn du von Hydor aus dort weiterarbeitest: Es zeigt, wo die Arbeit des Ordners begann.

Um die Sitzungen wie früher nur nach Tag aufzulisten, entferne im Menü der Filterschaltfläche das Häkchen bei **Nach Ordner oder Projekt gruppieren**, oder such im Suchfeld nach **Sitzungen nach Ordner oder Projekt gruppieren**; auf demselben Weg schaltest du zurück. Solange die Liste ein Projekt zeigt, werden seine Sitzungen nach Tag sortiert.

Archivierte Sitzungen werden nicht aufgelistet, aber das Suchfeld (Strg+K) findet sie weiterhin, gekennzeichnet mit **Archiviert**. Vor deiner ersten Sitzung steht dort „Noch keine Sitzungen.“

Jede Zeile zeigt das Symbol des Agents mit einem Statuspunkt, den Titel der Sitzung und eine zweite Zeile. Solange der Agent läuft, sagt die zweite Zeile, was er gerade tut („Arbeitet · 2m 10s“, mit der gesamten Arbeitszeit nach früheren Zügen, „Arbeitet · 2m 10s (47m)“; „Braucht dich“, „Bereit“, „Arbeitet · 1 im Hintergrund“, „In VS Code öffnen“). Sonst zeigt sie den Ordner („Home-Ordner“ für deinen), wie lange die Sitzung zuletzt aktiv war und wie viele Zeilen hinzugefügt und entfernt wurden. Eine Sitzung, die mit einem anderen als dem üblichen Agent gestartet wurde (der eigene Agent des Projekts bei einer Sitzung in einem Projekt, das einen hat, Allgemein bei jeder anderen Sitzung), beginnt ihre zweite Zeile mit dem Symbol und dem Namen dieses Agents: „Planer · web-agent · 5d“, wenn sie ruht, „Forscher · Arbeitet · 2m 10s“, während sie arbeitet. Der übliche Agent, außerhalb von Hydor gestartete Sitzungen und ein inzwischen gelöschter Agent werden nicht genannt, daher sehen die meisten Zeilen aus wie zuvor: In einem Projekt, dessen eigener Agent Programmierer ist, werden Sitzungen mit dem Programmierer nicht genannt, eine Sitzung mit dem Forscher aber schon, ebenso eine mit Allgemein. Unter **Projekte**, wo die Gruppe den Ordner schon nennt, nimmt eine Sitzung nur eine Zeile ein: den Titel, dann wie lange sie zuletzt aktiv war (nach dem Branch eines Worktrees). Solange der Agent arbeitet, dich braucht oder anhält, steht in einer zweiten Zeile unter dem Titel, was er tut, wie überall sonst; eine Sitzung, die mit einem anderen als dem üblichen Agent gestartet wurde, behält dort ebenfalls eine zweite Zeile, die ihn nennt („Planer · 5d“). Kleine Zeichen können dem Titel folgen:

- ein Punkt in der Akzentfarbe: Die Sitzung wurde fertig, seit du zuletzt nachgesehen hast (ihre zweite Zeile lautet „Fertig · vor 5m“); sie zu öffnen markiert sie auf jedem Gerät als gelesen;
- ein Pull-Request-Abzeichen mit seinem Status;
- eine Zielscheibe: Die Sitzung hat ein Ziel;
- eine Stecknadel: Die Sitzung ist angeheftet (in der Gruppe **Angepinnt**, die das schon sagt, gibt es keine).

Solange Custom arbeitet oder startet, nutzt seine Arbeitsanzeige die Hydor-Ladeanimation (ein Strom hellen Wassers, der durch sein Ω fließt) statt eines rotierenden Agent-Symbols. Ladezeichen sitzen senkrecht zentriert neben ihrem Text.

Der Statuspunkt zeigt, wie es einer Sitzung geht:

| Punkt | Was er bedeutet |
| --- | --- |
| Blau, atmend | Arbeitet: Ein Zug läuft, oder Hintergrundaufgaben oder Jobs, die sie gestartet hat |
| Gelb | Braucht dich: Eine Genehmigung, eine Frage oder ein Formular wartet |
| Grün | Bereit: Der Agent läuft und wartet auf deine nächste Nachricht |
| Grau | In VS Code oder einem Terminal geöffnet und dort untätig |
| Kein Punkt | Gestoppt: Der Agent läuft nicht; deine nächste Nachricht startet ihn wieder |

Der Browser-Tab zeigt, wie viele Sitzungen auf dich warten, etwa „(2) Hydor“.

Subagents, die Sitzungen, die ein Agent für Teile seiner Aufgabe gestartet hat (Hydor-Subagents) und die, die sein Programm innerhalb der Sitzung ausgeführt hat (die eigenen von Claude Code und Codex), stehen eingeklappt unter ihr, solange sie arbeiten oder auf dich warten, mit einer Zeile wie „3 Subagents · 1 braucht dich“; klick darauf, um sie zu sehen. Sobald einer fertig ist, verschwindet er aus der Seitenleiste, es sei denn, du hast ihn geöffnet: Er steht weiterhin in der Subagent-Karte in der Unterhaltung und in der Zeile über dem Nachrichtenfeld. Siehe [Subagents](/guide/sessions#subagents). Wenn du eine Sitzung archivierst, löschst oder in ein anderes Projekt verschiebst, nimmt das ihre Hydor-Subagent-Sitzungen mit (siehe [Umbenennen, anheften, zurückstellen, abschließen, archivieren oder löschen](/guide/sessions#rename-pin-snooze-settle-archive-or-delete)).

Jede Sitzung hat in der Liste ein Menü: Zeig auf ihre Zeile und klick am Ende auf **⋯**, oder klick mit der rechten Maustaste auf die Zeile (auf dem Smartphone tippe auf ihr **⋯**). Es enthält **Auswählen** (siehe [Mehrere Sitzungen auswählen](#select-several-sessions)), **Umbenennen**, **Ordner umbenennen** (für eine Sitzung, die in keinem Projekt liegt), **Anheften** (oder **Lösen**), **In Ordner verschieben** (siehe [Sitzungen in Ordnern sortieren](#sort-sessions-into-folders)), **In Projekt verschieben** (sobald du Projekte hast; siehe [Eine Sitzung in ein anderes Projekt verschieben](#move-a-session-to-another-project)), **Zurückstellen**, **Abschließen**, **Archivieren** und **Löschen**. **Löschen** fragt zuerst nach und sagt, wie viele der Subagent-Sitzungen der Sitzung mit ihr gelöscht werden („Ihre 3 Subagent-Sitzungen werden mit ihr gelöscht.“). Doppelklick auf einen Titel oder F2 bei einer ausgewählten Zeile benennt sie um. All das wird unter [Umbenennen, anheften, zurückstellen, abschließen, archivieren oder löschen](/guide/sessions#rename-pin-snooze-settle-archive-or-delete) erklärt.

### Eine Sitzung in ein anderes Projekt verschieben

Eine Sitzung gehört zu dem Projekt, in dem sie arbeitet. Du kannst sie aber in ein anderes Projekt legen, ohne zu ändern, wo sie arbeitet. Öffne ihr Menü (**⋯** oder Rechtsklick) → **In Projekt verschieben** und wähle das Projekt aus: Deine Projekte werden aufgelistet, das aktuelle Projekt der Sitzung ist abgehakt (ab acht Projekten erscheint ein Suchfeld), und mit **Kein Projekt** nimmst du sie aus ihrem Projekt heraus. Darunter steht der Hinweis „Sie arbeitet weiter in ihrem Ordner: Nur ihr Projekt ändert sich.“ Oder zieh die Zeile auf die Überschrift eines Projekts in der Liste; die Überschrift wird hervorgehoben, sobald die Zeile darüber liegt (auf dem Smartphone halte die Zeile kurz gedrückt, um sie aufzunehmen).

Nur das Projekt ändert sich: Ab der nächsten Nachricht bekommt die Sitzung die Agentenrichtlinien, das Memory und die Dokumente des neuen Projekts und arbeitet weiter in dem Ordner, in dem sie vorher gearbeitet hat. Sie verlässt den Ordner in der Seitenleiste, in dem sie lag (ein Ordner gehört zu seinem Projekt), und ihre Hydor-Subagent-Sitzungen ziehen mit um. Eine Meldung zeigt, wohin sie verschoben wurde, mit **Rückgängig machen**. Siehe [Projekte und Wissen](/guide/projects#move-a-session-to-another-project).

### Mehrere Sitzungen auswählen

Um etwas mit vielen Sitzungen auf einmal zu tun, wähle sie zuerst aus:

- **Strg+Klick** (⌘+Klick auf einem Mac) auf eine Zeile wählt sie aus, ohne sie zu öffnen; klicke sie mit Strg oder ⌘ noch einmal an, um sie wieder abzuwählen.
- **Umschalt+Klick** wählt alle Zeilen von der zuletzt ausgewählten (oder der geöffneten Sitzung) bis zu dieser aus; **Strg+Umschalt+Klick** (⌘+Umschalt+Klick) fügt diesen Bereich zu dem hinzu, was schon ausgewählt ist.
- Zeige auf das Symbol einer Zeile, dann wird es zu einem Kontrollkästchen: Klicke darauf, um nur diese Zeile auszuwählen. Solange irgendeine Zeile ausgewählt ist, zeigt jede Zeile ihr Kontrollkästchen.
- Ein einfacher Klick auf eine Zeile hebt die Auswahl auf und öffnet die Zeile. **Esc** hebt sie ebenfalls auf, und die **Leertaste** wählt eine fokussierte Zeile aus oder ab.
- Öffne auf dem Smartphone bei einer Zeile **⋯** → **Auswählen** und tippe dann auf Zeilen, um sie hinzuzufügen oder wieder zu entfernen. Das Zeilenmenü hat **Auswählen** auch auf dem Computer.

Sitzungen, die noch starten, und die Subagent-Zeilen unter einer Sitzung können nicht ausgewählt werden.

Solange Sitzungen ausgewählt sind, ersetzt eine Leiste **Neue Sitzung** und die Filter-Chips: „3 Sitzungen ausgewählt“, mit **Auswahl aufheben** (dem ✕) und je einer Schaltfläche für jede Aktion:

- **Archivieren**: archiviert sie samt ihren Hydor-Subagent-Sitzungen.
- **Zurückstellen**: die Zeiten des Menüs oder ein eigenes Datum mit **Datum und Uhrzeit auswählen**.
- **In Ordner verschieben**: die Ordner ihres Projekts, wenn alle in demselben Projekt oder alle in keinem sind, mit einem Häkchen, wenn alle in diesem Ordner sind, außerdem **Aus ihren Ordnern nehmen** und **Neuer Ordner …**, was einen Ordner anlegt und alle hineinverschiebt. Gehören sie zu verschiedenen Projekten, steht stattdessen ein Hinweis dazu: Ein Ordner nimmt nur Sitzungen seines eigenen Projekts auf.
- **In Projekt verschieben**: wie bei einer einzelnen Sitzung; ihre Hydor-Subagent-Sitzungen werden mitverschoben.
- **Abschließen**: für die Sitzungen, die erledigt sind.
- **Löschen**: fragt zuerst nach („3 Sitzungen löschen?“), nennt, wie viele ihrer Subagent-Sitzungen mitgelöscht werden, und weist darauf hin, dass sich das nicht rückgängig machen lässt.

Nach einer Aktion sagt eine Meldung, was getan wurde, einschließlich der mitgenommenen Subagent-Sitzungen, und bietet bei Archivieren, Zurückstellen und Verschieben **Rückgängig machen** an. Eine Sitzung, bei der eine Aktion nicht möglich war, wird mit Grund genannt: in der Meldung, wenn es eine oder zwei sind, sonst in einem Fenster, **Unverändert gelassen**. Eine laufende Sitzung lässt sich zum Beispiel nicht abschließen, und ein Ordner nimmt nur Sitzungen seines eigenen Projekts auf.

### Sitzungen in Ordnern sortieren

Ordner gehören dir: Du sortierst Sitzungen so, wie du sie dir vorstellst, zum Beispiel „Reisen“, „Steuern“, „Zum Lesen“. Sie gibt es nur in der Seitenleiste: Auf deinem Computer ändert sich nichts, und jedes Gerät zeigt dieselben Ordner. Nicht zu verwechseln mit den Ordnern, in denen deine Sitzungen auf dem Computer arbeiten. Diese haben unter **Projekte** eine eigene Gruppe.

Ein Ordner ist einer von zwei Arten:

- **Außerhalb eines Projekts**: Er erscheint im Bereich **Ordner** über **Projekte** und nimmt Sitzungen auf, die in keinem Projekt sind.
- **Innerhalb eines Projekts**: Er erscheint unter der Überschrift dieses Projekts, vor den übrigen Sitzungen des Projekts, und nimmt die Sitzungen dieses Projekts auf.

So legst du einen an:

- Klicke auf das **+** in der Überschrift **Ordner** oder auf das **+** in der Überschrift **Projekte** → **Neuer Ordner …**. Damit entsteht ein Ordner außerhalb eines Projekts.
- Für einen Ordner innerhalb eines Projekts öffnest du in der Seitenleiste das **⋯**-Menü des Projekts → **Neuer Ordner**.
- Öffne das Menü einer Sitzung (⋯ oder Rechtsklick) → **In Ordner verschieben** → **Neuer Ordner …**: Der Ordner wird angelegt und die Sitzung kommt hinein (die Schaltfläche heißt **Erstellen und verschieben**). Unter einem Projekt wird er innerhalb dieses Projekts angelegt.
- Auch das Menü der Filter-Schaltfläche (**Sitzungen filtern und gruppieren**) enthält **Neuer Ordner …**, solange die Liste gruppiert ist.

Gib ihm einen Namen (bis zu 60 Zeichen; zwei Ordner am selben Ort dürfen nicht denselben Namen haben) und drücke auf **Erstellen**.

Um eine Sitzung in einen Ordner zu legen, öffne ihr Menü → **In Ordner verschieben** und wähle den Ordner aus. Der Ordner, in dem die Sitzung liegt, hat ein Häkchen, und mit **Aus dem Ordner nehmen** nimmst du sie wieder heraus. Oder ziehe die Sitzung auf die Überschrift des Ordners (auf dem Smartphone halte die Sitzung zuerst einen Moment gedrückt, um sie aufzunehmen). Das funktioniert auch aus **Aktiv** und **Angepinnt**, sodass du eine Sitzung, die gerade arbeitet, sofort in einen Ordner legen kannst. Wie du mehrere auf einmal in einen Ordner legst, siehst du unter [Mehrere Sitzungen auswählen](#select-several-sessions). Eine Sitzung liegt höchstens in einem Ordner, und eine Sitzung in einem Projekt kann nur in die Ordner dieses Projekts.

Die Überschrift eines Ordners klappt ihn zu und auf, wie jede andere Überschrift; Ordner sind zu Beginn zugeklappt und zeigen, wie viele Sitzungen sie enthalten. Ordner sind nach Namen sortiert. Um einen Ordner umzubenennen, doppelklicke auf den Namen oder öffne sein **⋯** → **Umbenennen**. Mit **⋯** → **Ordner löschen** löschst du ihn: Seine Sitzungen werden nicht gelöscht, sie bleiben in der Liste dort, wo sie waren (wenn der Ordner Sitzungen enthält, wird vorher nachgefragt). Wenn du ein Projekt löschst, werden seine Ordner auf dieselbe Weise entfernt; die Sitzungen bleiben erhalten.

Um eine Sitzung in einem Ordner zu starten, klicke auf den Stift am Ende seiner Überschrift (**New session in** und der Name des Ordners) oder öffne sein **⋯**-Menü, das mit **Neue Sitzung** beginnt. Die Startseite öffnet sich im Projekt des Ordners (bei einem Ordner außerhalb eines Projekts an einem Ort außerhalb eines Projekts), mit einem Chip „In Ordner“ und seinem Namen: Die Sitzung startet in diesem Ordner, und mit dem × des Chips lässt du ihn weg. Wenn du auf der Startseite den Ort eines anderen Projekts wählst, kann der Ordner nicht gelten und der Chip verschwindet.

Eine Sitzung, die gerade arbeitet, erscheint zusätzlich zu ihrem Ordner weiterhin unter **Aktiv**, eine angeheftete unter **Angepinnt**, solange sie angeheftet ist (siehe [Die Sitzungsliste](#the-session-list)). Ordner werden nur angezeigt, solange im Menü der Filter-Schaltfläche **Nach Ordner oder Projekt gruppieren** aktiviert ist.

### Die Startseite

**Neue Sitzung** öffnet die Startseite mit „Woran sollen wir arbeiten?“ und „Stelle eine Aufgabe: Recherche, Dokumente, Pläne oder Code.“. Unter dem großen Nachrichtenfeld stehen:

- **Ausführungsumgebung**: das Agentenprogramm, etwa Claude Code, Codex, Custom oder ein hinzugefügter Agent.
- **Modell**: dessen Modell.
- **Ordner**: der Arbeitsordner, ein Projekt oder ein neuer Aufgabenordner.
- **Agent**: die Rolle, etwa Allgemein, Forscher, Schriftsteller, Programmierer, Nachhilfelehrer, Planer, Analyst, App builder oder ein eigener Agent. Siehe [Agenten](/guide/agents).
- **Optionen**: Denkaufwand, Berechtigungen, Memory, Ausgabenlimit und mehr. Abweichungen vom Standard werden direkt an der Schaltfläche genannt.

Am Computer steht darunter „Enter zum Starten · Umschalt+Enter für eine neue Zeile“. Ist das Abo-Kontingent des Agenten ausgeschöpft, nennt ein Hinweis über dem Feld das Limit und die Rücksetzzeit.

Gab es seit deinem letzten Besuch neue Ereignisse, steht unter dem Feld **Während du weg warst** mit einer Zusammenfassung: abgeschlossene Arbeit, Rückfragen, automatische Ausführungen und kommende Aufgaben. Siehe [Während deiner Abwesenheit](#while-you-were-away). Ohne neue Ereignisse entfällt der Bereich.

Bei leerem Feld erscheinen **Einstiegsideen**: drei Beispielaufträge, zwei deiner Apps und eine Automation.

- Ein Klick auf ein Beispiel übernimmt es in das Feld. Passe es an und sende es selbst; vorher wird nichts gesendet. „…“ ergänzt du mit deinem Text. Die Beispiele wechseln täglich und beziehen sich in Codeordnern auf Programmierung.
- Ein Klick auf eine App öffnet ihr Formular. Angezeigt werden deine beiden meistverwendeten Apps, anfangs **Bericht der tiefgehenden Recherche** und **Reiseplaner**. Siehe [Apps](/guide/apps).
- Die Automation, etwa „Jeden Montag um 8:00 Uhr sende mir …“, übernimmt ihren Text in das Feld. Ergänze und sende ihn; der Agent richtet eine [geplante Aufgabe](/guide/tasks) ein.

Beim Tippen verschwinden die Ideen. **Ausblenden** verbirgt sie dauerhaft auf allen Geräten. Unter [Einstiegsideen](/settings?s=general&find=Starter%20ideas) in Einstellungen → App → Allgemein aktivierst du sie wieder. Auf dem Smartphone stehen sie in einer horizontal scrollbaren Zeile.

Darunter fasst **Heute** den Tag zusammen, etwa „Heute · 7 Sitzungen · 12 Dateiänderungen · 0,84 $“. Werte von null werden ausgelassen. Der Betrag entspricht den rechnerischen API-Preisen der Tagestokens, derselben Schätzung wie **API-Kosten (geschätzt)** auf der Aktivitätsseite. Bei Claude-Code- und Codex-Abos zahlst du stattdessen die Abogebühr. Beim Darüberfahren siehst du geänderte Zeilen, Tokens und Prompts; ein Klick öffnet die Aktivitätsseite. Auf dem Smartphone stehen unter **Zuletzt** die sechs neuesten Sitzungen.

**Entdecken** oben rechts öffnet ein für dich zusammengestelltes Magazin mit Artikeln und aktuellen Nachrichten zu deinen Interessen und Arbeitsgebieten, ausgewählt anhand deines Profils und deiner letzten Sitzungen. Siehe [Entdecken](/guide/apps#explore). Ein Punkt zeigt eine noch ungelesene neue Ausgabe an.

Die Startseite merkt sich die Auswahl je Projekt, Ordner und **Neuer Aufgabenordner** getrennt. So kann ein Projekt mit eigenem Programm, Modell und Agenten öffnen. Siehe [Was sich die Startseite merkt](/guide/sessions#what-the-start-page-remembers). Alle Startseitenfunktionen erklärt [Eine Sitzung starten](/guide/sessions#start-a-session).

### Während deiner Abwesenheit

Unter dem Nachrichtenfeld und über den Einstiegsideen siehst du nach deiner Rückkehr, was seit dem letzten Besuch passiert ist. Die Zusammenfassung ist zunächst eine Zeile, nach Wichtigkeit sortiert, etwa „1 benötigt dich · 1 fehlgeschlagen · 3 abgeschlossen · Als Nächstes: Morgenüberblick um 07:30 · Seit gestern 18:40“. Leere Kategorien entfallen. Ein Klick auf die Zeile öffnet alles; einzelne Kategorien wie **Benötigt dich**, **Fehlgeschlagen** oder **Abgeschlossen** öffnen nur ihre Einträge. **Alle anzeigen** hebt den Filter auf. **Als Nächstes** öffnet die geplanten Aufgaben, die Zeitangabe alle Ereignisse. Auf dem Smartphone öffnet die gesamte Zeile den Bereich; die Zeit steht in dessen Kopf.

Geöffnet zeigt der Bereich bis zu sechs Einträge, die wichtigsten zuerst. **… weitere anzeigen** öffnet den Rest:

- **Braucht dich**: Freigaben, Fragen, Formulare, im Postausgang zurückgehaltene Aufrufe und weitere Rückfragen wie im [Posteingang](/guide/inbox). Bei Freigaben, Fragen, Formularen und zurückgehaltenen Aufrufen öffnet **Hier antworten** die passende Posteingangskarte unter dem Eintrag. Andere Einträge führen zum jeweiligen Ort.
- **Abgeschlossen** und **Fehlgeschlagen**: seit dem letzten Besuch beendete und noch nicht erneut geöffnete Sitzungen, jeweils mit dem Anfang der letzten Antwort oder Fehlerbeschreibung und erstellten Dateien. Dateien öffnen sich in Dateien, der Eintrag öffnet die Sitzung. Eine Sitzung, deren Durchlauf endete, während noch von ihr gestartete Subagenten, Hintergrundaufgaben oder Jobs laufen, ist noch nicht abgeschlossen: Sie erscheint hier, sobald diese enden.
- **Automatisch ausgeführt**: Läufe deiner [geplanten Aufgaben](/guide/tasks), Agentenzeitpläne und Apps, die über App-Seite, Link, API oder Chat-App gestartet wurden. Angezeigt werden Ergebnis (**Abgeschlossen**, **Fehlgeschlagen** oder **Nichts Neues**) und Kosten. Ein Klick öffnet die ausführende Sitzung beziehungsweise den App-Lauf.
- **Heute als Nächstes**: unter den Ereignissen die für heute noch anstehenden Aufgaben.

Der Bereich öffnet sich nicht selbst, auch bei Rückfragen. Dein Gerät merkt sich den geöffneten oder geschlossenen Zustand. **Alle als gesehen markieren** leert die Anzeige und markiert Einträge und Sitzungen auf allen Geräten als gesehen beziehungsweise geöffnet; auch ihre Punkte in der Seitenleiste verschwinden. Spätere Ereignisse erscheinen neu. Läufe ohne neue Ergebnisse und kommende Aufgaben lösen die Anzeige allein nicht aus.

Als letzter Besuch zählt das Ende deiner letzten aktiven Nutzung von mehr als einer Minute, bei geöffneter App im Vordergrund, auf einem beliebigen Gerät. Ein Smartphonebesuch zählt also auch am Computer. Neuladen, kurze Blicke unter einer Minute und ein unbeaufsichtigt offenes Fenster verschieben den Zeitpunkt nicht. Eine geöffnete Sitzung wird wie gewohnt als gesehen markiert. Vor dem ersten Besuch wird ein Tag zurückgeblickt. Die Startseite eines anderen Computers unter Einstellungen → Computer zeigt dessen Ereignisse. Ältere Hydor-Versionen bieten den Bereich nicht.

Im Terminal listet `hydor away` dieselben Ereignisse auf; `hydor away seen` markiert sie als gesehen. Siehe [Hydor im Terminal](/guide/terminal).

## Deine erste Sitzung starten

1. Stelle sicher, dass der Agent einsatzbereit ist. Melde dich für Claude Code, Codex, Grok Build oder Antigravity CLI unter [Einstellungen → Agenten → Konten](/settings?s=accounts&find=Accounts) im Bereich **Konten** über **Anmelden** beim gewünschten Agenten an. Folge den Schritten: Link öffnen, bestätigen und Code einfügen oder eingeben. Custom benötigt ein Modell aus [Einstellungen → Agenten → Modelle](/settings?s=models). Die Willkommenstour hilft dir beim ersten Mal dabei. Siehe [Agenten, Konten und Modelle](/guide/agents-models).
2. Klicke oben in der Seitenleiste auf **Neue Sitzung**. Auch beim App-Start erscheint die Startseite.
3. Wähle unter dem Nachrichtenfeld über **Ausführungsumgebung** das Programm und daneben über **Modell** sein Modell. Zum Einstieg genügt das als „Standard“ markierte Modell.
4. Wähle unter **Ordner** den Arbeitsort:
   - ein **Projekt**, um in dessen Ordner mit seinen Dokumenten und Richtlinien zu arbeiten;
   - einer der Ordner, die du zuletzt verwendet hast, unter **Ordner**, oder ein anderer: Mit **Durchsuchen** durchsuchst du deine Ordner, oder du gibst den Namen oder Pfad eines Ordners in **Projekt oder Ordner suchen oder Pfad eingeben** ein;
   - **Neuer Aufgabenordner** für einen nach deinem Auftrag benannten Ordner in `~/Hydor`, sofern du den Ort nicht unter [Einstellungen → Funktionen → Deine Agenten](/settings?s=assistants&find=Task%20folders) änderst.

   Die meisten Agenten starten ohne eigene Ordnerauswahl in einem neuen Aufgabenordner. Programmierer arbeitet im gewählten Ordner.
5. Beschreibe im Nachrichtenfeld deinen Auftrag oder stelle eine Frage. Hänge Dateien über die Büroklammer an oder ziehe sie auf das Feld. Bereits lokal vorhandene Dateien übernimmst du auf der Dateien-Seite über **Sitzung damit starten** im Dateimenü. Siehe [Eine Sitzung mit Dateien starten](/guide/files-git#start-a-session-with-files).
6. Drücke Enter oder **Starten**, auf dem Smartphone den runden Pfeil.

Die Sitzung öffnet sich. Du siehst die einzelnen Schritte in verständlicher Form und am Ende die Antwort. Braucht ein Befehl oder eine Dateiänderung eine Freigabe, erscheint eine Karte mit **Erlauben** und **Ablehnen**. Im Nachrichtenfeld unten setzt du die Unterhaltung fort. Deine Startseitenauswahl bleibt geräteübergreifend für die nächste Sitzung gespeichert.

Weiter geht es mit [Sitzungen](/guide/sessions), wo alle Sitzungsfunktionen beschrieben sind.

## Alles mit Strg+K durchsuchen

Die Suche findet beim Tippen Inhalte in der gesamten App, ähnlich wie Spotlight auf dem Mac. Strg+K beziehungsweise ⌘K öffnet sie auf jeder Seite, außer beim Tippen in einem Codeeditor oder Terminal. Auch **Suchen** in der Werkzeugleiste (auf dem Smartphone **Suchen** bei den Werkzeugen im Menü) öffnet sie. Erneutes Strg+K oder Esc schließt sie.

### Was die Suche findet

- **Gehe zu**: App-Seiten wie Neue Sitzung, Posteingang, Dateien, In Dateien suchen, Git, Experimente, Jobs, Terminal, Apps, Neue App, Projekte, Gemeinsames Wissen, Veröffentlicht, Vorschau, Nutzung und Limits, Modell-Arena, Aktivität, System und Einstellungen.
- **Aktionen**: Tour starten, Was Hydor alles kann, Freihändig sprechen, Versionshinweise, Zwischen Hell und Dunkel wechseln, Seitenleiste ein- oder ausblenden, Sitzungen nach Ordner oder Projekt gruppieren, Terminalfenster ein- oder ausblenden.
- **Einstellungen**: alle Einstellungsbereiche und ihre Optionen. Ein Treffer öffnet den Bereich und hebt die Option hervor.
- **Designs**: integrierte und eigene Designs. Die Auswahl aktiviert das Design.
- **Sitzungen**: Titel, Ordner, Branch, erste Nachricht und der Agent, als der sie gestartet wurde (General bleibt außen vor, da es die meisten sind), auch archivierte Sitzungen, mit **Archiviert** markiert und nach den übrigen. Ein Treffer öffnet die Sitzung. Seine Vorschau nennt den **Agent**.
- **In Nachrichten**: Nachrichten mit deinen Suchwörtern. Ein Treffer öffnet die Sitzung an der passenden Stelle mit vorbereiteter Suchleiste.
- **Memory**: deine Memory-Notizen. Ein Treffer öffnet Einstellungen → Memory bei der Notiz.
- **Projekte**: Projektname und Beschreibung. Ein Treffer öffnet die Details des Projekts: im Bereich **Projekte** seine eigene Seite, anderswo ein Fenster über der Seite, auf der du gerade bist.
- **Apps**, **Geplante Aufgaben**, **Agenten**, **Skills**, **Seiten**, **Bilder, Videos und Audio** und **Verbindungen**: eigene und mitgelieferte Einträge. Jeder öffnet seinen jeweiligen Bereich.
- **Dateien**: bis zu fünf passende Dateinamen aus dem auf der Dateien-Seite geöffneten Ordner oder dem Standardordner der App.
- **Verlauf**, **Lesezeichen**, **Downloads** und **KI-Unterhaltungen**: in der Desktop-App die Seiten, die du in deinem eigenen [Browser](/guide/web#your-own-browser) besucht hast, deine Lesezeichen, die Dateien, die er heruntergeladen hat, und die Unterhaltungen, die er von [Seiten für KI-Unterhaltungen](/guide/web#ai-chat-sites) behält. Sie werden über ihre Wörter gefunden und, wenn [Nach Bedeutung suchen](/settings?s=memory&find=Search%20by%20meaning) eingeschaltet ist, über das, worum es in ihnen geht, auch wenn die Wörter abweichen. Eine Seite öffnet sich in einem neuen Tab der **Browser**-Seite; bei einem Download zeigt ein Treffer die Datei in ihrem Ordner; eine Unterhaltung wird neben der Seite angezeigt. Sie bleiben auf diesem Computer, die Suche merkt sich nicht, was du getippt hast, um sie zu finden, und Agenten bekommen nie deinen Verlauf, deine Lesezeichen oder Downloads (die KI-Unterhaltungen, die du behältst, können sie durchsuchen).

### Suchbereiche auswählen

**Suchen in** am Feldende zeigt den Suchbereich an, zunächst **Überall**. Ein Klick öffnet **Sitzungen**, **Nachrichten** für Unterhaltungsinhalte, **Projekte**, **Behaltene Dateien** (die Seiten, Bilder, Videos und Audiodateien, die Agenten erstellt und du behalten hast), **Apps**, **Dateien**, **Memory**, **Geplante Aufgaben**, **Agenten**, **Skills**, **Verbindungen**, **Einstellungen** einschließlich Designs, **Navigation und Aktionen** für App-Seiten und Funktionen, **Hilfe** und, nur in der Desktop-App, **Browser** (dein Verlauf, deine Lesezeichen, Downloads und KI-Unterhaltungen).

- Wähle einen oder mehrere Bereiche. Die Suche beschränkt sich darauf, und die Schaltfläche nennt sie in Akzentfarbe, etwa „Sitzungen, Behaltene Dateien“ oder „3 Bereiche“. Ein erneuter Klick entfernt einen Bereich; **Überall** aktiviert wieder alle.
- Ohne Suchtext siehst du die Inhalte der ausgewählten Bereiche, häufig genutzte zuerst: letzte Sitzungen, Projekte und Seiten, Einstellungsbereiche oder Hilfethemen. Nachrichten, Memory-Notizen und Dateien erscheinen erst nach einer Eingabe.
- Die Auswahl bleibt geräteübergreifend gespeichert. Gibt es keine Treffer, durchsucht **Überall suchen** unter dem Hinweis wieder alle Bereiche.
- Auf dem Smartphone ist **Suchen in** das Filtersymbol neben **Abbrechen**. Nach der Auswahl nennt es die Bereiche; die Liste öffnet sich vom unteren Bildschirmrand.

### Die Ergebnisanzeige

- **Beste Übereinstimmung** steht oben. Danach folgen Kategorien mit bis zu vier Zeilen. „3 weitere in Sitzungen“ zeigt den Rest.
- Bilder, Videos, Töne, behaltene Seiten und Dateien erscheinen mit Vorschaubild und ihren Angaben: was es ist (ein Bild, ein Video, ein Dokument, Folien, eine Tabelle, ein PNG-Bild …), Größe oder Länge, wo es liegt (bei einem behaltenen Element steht „Dateien › Projektname“, in den Dateien des Projekts) und wann es zuletzt geändert wurde. Bei einer Seite folgt ihre Beschreibung.
- Auf breiten Bildschirmen zeigt eine Vorschau neben der Liste weitere Angaben zum ausgewählten Treffer und seinem Ziel. Ein Bild oder eine Seite erscheint dort größer (ein Klick öffnet es), und ein Video oder ein Ton spielt direkt dort.
- Auf dem Smartphone füllen die Treffer den Bildschirm, ohne Vorschau: Jede Zeile sagt genug, um die Treffer auseinanderzuhalten, und ist groß genug zum Antippen.
- Mit ↑ und ↓ wechselst du zwischen den Treffern, mit Enter öffnest du einen. Esc leert, was du eingegeben hast, und ein zweites Esc schließt die Suche (ist die Liste **Suchen in** geöffnet, schließt Esc zuerst die Liste).
- Ohne Eingabe zeigt die Suche **Letzte Sitzungen** und **Vorschläge**: die Orte, die du am häufigsten nutzt (bis sie diese kennt, ein paar nützliche). Sind in **Suchen in** Orte ausgewählt, zeigt sie stattdessen, was diese enthalten.
- Unten steht **Worte** oder **Wörter und Bedeutung**. Mit aktiviertem [Nach Bedeutung suchen](/settings?s=memory&find=Search%20by%20meaning), standardmäßig unter Einstellungen → Funktionen → Memory eingeschaltet, findet die Suche auch sinngleiche Formulierungen und andere Sprachen.

### Die Suche lernt deine Nutzung kennen

- Sie merkt sich ausgewählte Treffer samt Suchtext. Suchst du erneut mit denselben Wörtern, steht der Treffer sofort oben.
- Sie berücksichtigt besuchte Seiten, Einstellungsbereiche, Sitzungen, Apps und Dateien unabhängig vom Zugangsweg. Häufig verwendete passende Treffer rücken nach oben, stärker bei guter Textübereinstimmung und mit der Zeit wieder schwächer.
- Die App speichert dies geräteübergreifend, sodass Smartphone und Computer gemeinsam lernen.

## Die App auf dem Smartphone verwenden

Damit du Hydor auf deinem Smartphone erreichst, braucht die App eine HTTPS-Adresse. [Einstellungen → App → Auf dem Smartphone nutzen](/settings?s=phone) richtet sie mit wenigen Klicks privat über Tailscale ein: Nur deine eigenen Geräte können zugreifen, und ein QR-Code öffnet die App auf dem Smartphone. Ein Cloudflare-Tunnel oder dein eigener Proxy funktioniert ebenfalls. Siehe [Smartphones, andere Computer und Freigaben](/guide/devices).

### Zum Home-Bildschirm hinzufügen

Du kannst Hydor wie eine App installieren und im Vollbild öffnen:

- **iPhone oder iPad**: in Safari öffnen, dann Teilen → **Zum Home-Bildschirm hinzufügen**.
- **Android**: in Chrome öffnen, dann ⋮ → **Zum Home-Bildschirm hinzufügen** oder **App installieren**.

Nach der Installation unter Android sowie mit Chrome oder Edge am Computer erscheint Hydor auch als Teilen-Ziel. Teile ein Foto, eine Datei oder einen Link aus einer anderen App: Die Startseite öffnet sich mit dem Inhalt im Nachrichtenfeld. Siehe [Aus anderen Apps an Hydor teilen](/guide/devices#share-to-hydor-from-other-apps).

Auf iPhone und iPad funktionieren Benachrichtigungen nur in der zum Home-Bildschirm hinzugefügten App. Öffne sie dort und aktiviere unter Einstellungen → App → Benachrichtigungen [Dieses Gerät benachrichtigen](/settings?s=notifications&find=Notify%20this%20device). Siehe [Posteingang und Benachrichtigungen](/guide/inbox).

### Die Seitenleiste als Schublade

- Die Schaltfläche **Menü** oben links auf jeder Seite öffnet sie. Sie füllt den ganzen Bildschirm.
- Die Tools, darunter **Projekte**, befinden sich unten in der Schublade in einem Raster.
- Wenn du auf eine Sitzung oder ein Tool tippst, gelangst du dorthin und die Schublade schließt sich. **Menü schließen** (das ×) schließt sie ebenfalls.
- Halte eine Sitzung einen Moment gedrückt, um sie aufzunehmen, und ziehe sie dann: um aktive oder angeheftete Sitzungen neu anzuordnen, um eine Sitzung anzuheften oder auf die Überschrift eines Ordners oder eines Projekts, um sie dort einzusortieren.
- Halte unten ein Tool einen Moment gedrückt, um es aufzunehmen, und ziehe es dann an eine andere Stelle zwischen den übrigen.
- Das **⋯** am Ende jeder Zeile öffnet das Menü der Sitzung: **Auswählen**, **Umbenennen**, **Ordner umbenennen**, **Anheften**, **In Ordner verschieben**, **In Projekt verschieben**, **Zurückstellen**, **Abschließen**, **Archivieren** und **Löschen**, wobei vorher nachgefragt wird.
- Um mehrere Sitzungen auszuwählen, öffne das **⋯** einer Zeile → **Auswählen** und tippe dann auf Zeilen, um sie hinzuzufügen oder wieder zu entfernen. Die Leiste mit **Archivieren**, **Zurückstellen**, den Verschieben-Aktionen, **Abschließen** und **Löschen** erscheint oben in der Schublade. Ein Tippen auf eine Zeile öffnet sie wieder, sobald keine mehr ausgewählt ist (siehe [Mehrere Sitzungen auswählen](#select-several-sessions)).

### Menüs als Bedienfelder

Auf dem Smartphone öffnen die Startseitenauswahlen für Programm, Modell, Ordner, Agent und Optionen ein Bedienfeld vom unteren Bildschirmrand, oberhalb der Tastatur. Das Suchfeld der Ordnerauswahl erhält erst beim Antippen den Fokus, damit die Tastatur die Liste nicht verdeckt.

### Tippen und Senden

- Unter dem Nachrichtenfeld stehen die sechs neuesten Sitzungen unter **Zuletzt**. **Alle Sitzungen** öffnet das Menü.
- Enter fügt eine neue Zeile ein. Der runde Pfeil startet eine Sitzung oder sendet eine Nachricht. Mit angeschlossener Tastatur senden auch Strg+Enter beziehungsweise ⌘Enter.
- In der Sitzung zeigt eine Schaltfläche das Modell und bei Abweichungen Denkaufwand und Berechtigungen. Sie öffnet ein Bedienfeld mit **Modell**, **Aufwand**, **Berechtigungen**, Kontextauslastung und **Verdichten**.
- Markiere einen Teil einer Antwort oder deiner Nachricht, um darunter **Zitieren** einzublenden.
- **Details** öffnet sich nur auf Anforderung über der Unterhaltung.
- Die Suche füllt den Bildschirm; **Abbrechen** schließt sie.
- Die Screenshot-Funktion gibt es nur am Computer.

## Tastenkürzel

Auf einem Mac verwendest du ⌘, wo in dieser Tabelle Ctrl steht – außer bei Ctrl+` und Ctrl+Leertaste, die bleiben Ctrl.

| Tasten | Was sie bewirken | Wo |
| --- | --- | --- |
| Ctrl+K | Öffnet oder schließt das Suchfeld | Überall, außer beim Tippen in einem Code-Editor oder Terminal |
| Ctrl+B | Blendet die Spalte neben der Leiste ein oder aus: die Seitenleiste oder die von Apps, Agenten, Hilfe oder Einstellungen (die Leiste bleibt) | Überall auf einem Computer, außer in einem Code-Editor |
| Ctrl+` | Blendet das Terminal-Panel unten ein oder aus | Auf einem Computer |
| Ctrl+P | Schnellöffnen: springt anhand eines Teils des Namens zu einer Datei, und zwar im Ordner, den die Seite „Dateien“ zeigt | Überall |
| Ctrl+Z | Macht Anheften, Lösen, Archivieren, Wiederherstellen oder Zurückstellen innerhalb von 8 Sekunden rückgängig | Außerhalb von Textfeldern |
| Enter | Startet die Sitzung oder sendet die Nachricht | Die Startseite und das Nachrichtenfeld (auf dem Handy: neue Zeile) |
| Shift+Enter | Neue Zeile | Das Nachrichtenfeld |
| Ctrl+Enter | Während der Agent arbeitet: das Gegenteil von Enter (in die Warteschlange stellen statt in den laufenden Durchgang einfließen lassen, oder umgekehrt). Auf dem Handy: sendet | Das Nachrichtenfeld |
| Shift+Tab | Wechselt zum nächsten Berechtigungsmodus | Das Nachrichtenfeld, auf der Startseite oder in einer Sitzung |
| ↑ in einem leeren Feld | Holt deine früheren Nachrichten in dieser Sitzung nacheinander zurück (↓ geht wieder vor) | Das Nachrichtenfeld in einer Sitzung |
| Ctrl+S | Legt den Entwurf beiseite; in einem leeren Feld holt es ihn zurück | Das Nachrichtenfeld in einer Sitzung |
| @ | Listet Dateien im Ordner der Sitzung auf, auf die du verweisen kannst | Das Nachrichtenfeld |
| / am Anfang | Listet die Befehle und Skills des Agents auf (Claude Code) | Das Nachrichtenfeld |
| ↑ ↓, Enter oder Tab, Esc | Durch die @- und /-Listen navigieren, etwas einfügen oder sie schließen | Das Nachrichtenfeld |
| Ctrl+F | Sucht Text in den Nachrichten dieser Sitzung | In einer Sitzung |
| Enter, Shift+Enter | Älterer Treffer, neuerer Treffer | Die Suchleiste |
| 1 bis 9 | Wählt eine Option der Frage, die der Agent gestellt hat | Eine Fragenkarte, solange kein Textfeld die Tastatureingabe hat |
| F2 | Benennt die ausgewählte Sitzung um | Die Sitzungsliste der Seitenleiste |
| Ctrl+Klick | Wählt eine Sitzung aus oder hebt die Auswahl auf, ohne sie zu öffnen | Die Sitzungsliste der Seitenleiste |
| Shift+Klick, Ctrl+Shift+Klick | Wählt die Zeilen von der zuletzt gewählten bis zu dieser aus; fügt diesen Bereich zur Auswahl hinzu | Die Sitzungsliste der Seitenleiste |
| Leertaste | Wählt die fokussierte Zeile aus oder hebt die Auswahl auf | Die Sitzungsliste der Seitenleiste |
| Esc | Hebt die Auswahl der Sitzungen auf | Die Sitzungsliste der Seitenleiste |
| ↑ ↓, Enter, Esc | Bewegen, öffnen, leeren und dann schließen | Das Suchfeld |
| ↑ ↓, Enter, Tab | Bewegen, auswählen, die Ordner darin auflisten | Das Ordnermenü auf der Startseite |
| Ctrl+S | Speichert die Datei | Der Datei-Editor |
| Ctrl+Leertaste, → | Listet Befehlsvorschläge auf; übernimmt den grauen Vorschlag | Ein Terminal |

## Hilfe erhalten

**Hilfe** in der Leiste (auf dem Smartphone in der Schublade) öffnet diese Anleitung. In einem breiten Fenster hat sie eine Spalte der gleichen Art wie die der Seitenleiste: das Logo und **Seitenleiste ausblenden** in einer Zeile, dann **Hilfe-Startseite** und alle Themen, gruppiert wie auf der ersten Seite, jeweils mit ihrem Symbol und dem geöffneten Thema markiert. Die erste Seite zeigt dann ihr Feld, ein paar häufig gestellte Fragen und **Was Hydor alles kann** (unten). In einem schmaleren Fenster oder auf dem Smartphone öffnen die Karten der ersten Seite die Themen, und **Alle Themen** oben in einem Thema führt zurück; in einem breiten Fenster mit ausgeblendeter Spalte sind die Karten ebenfalls auf der ersten Seite. Tippe auf der ersten Seite eine Frage oder ein paar Wörter in das Feld:

- **Passende Abschnitte** erscheinen beim Tippen; klicke einen an, um ihn zu öffnen. Das Suchfeld (Ctrl+K) findet sie ebenfalls. Während du tippst, treten die Fragen und **Was Hydor alles kann** zur Seite.
- **Enter** oder **Fragen** lässt einen Agenten in einem Bereich neben dem Leitfaden antworten, mit Links zu passenden Stellen. Nach deiner Freigabe auf einer Karte kann er auch Einstellungen ändern oder etwas einrichten. Die Antwort gehört zu einer normalen Sitzung mit dem auf der Startseite zuletzt gewählten Agenten und Modell. Stelle weitere Fragen im Bereich oder öffne die Sitzung über den Pfeil oben auf ihrer eigenen Seite.

Unter dem Feld hat die erste Seite **Was Hydor alles kann**, eine Karte für jede Sache, die man leicht übersieht: **Aus ChatGPT oder Claude übernehmen**, **Apps**, **Eigene App erstellen**, **Antwortkarten**, **Wortvorschläge**, **Dokumente, Folien und Tabellen**, **Tiefgehende Recherche**, **Arbeit, die von selbst läuft**, **Ziele**, **Experimente**, **Auf deinem Smartphone** und, in den Desktop-Apps, **Ein eigener Browser**. Jede hat eine Zeile dazu, was sie tut und was du zuerst tun kannst: eine Anfrage wie „Plane 4 Tage in Lissabon im Mai“, die in das Nachrichtenfeld der Startseite eingefügt wird (sie wird nie für dich gesendet, du kannst sie also vorher ändern), oder eine Schaltfläche, die den Ort öffnet (**Übernehmen öffnen**, **App erstellen**, **Einstellung öffnen**, **Experimente öffnen**, **Auf dem Handy nutzen**, **Browser öffnen**). **Wie es funktioniert** öffnet den Abschnitt der Anleitung dazu. Der Abschnitt hat eine eigene Adresse, [Hilfe → Was Hydor kann](/guide#what-hydor-can-do), die die letzte Seite der Tour und „Was Hydor kann“ im Suchfeld öffnen.

In einem schmalen Fenster oder auf dem Smartphone öffnet **Agenten fragen** oben rechts denselben Bereich, ebenso „Einen Agenten zur App fragen“ in der Suche. Unter dem Eingabefeld stehen die Themen in Gruppen als Karten, in einem breiten Fenster stattdessen in der Spalte. In einem Thema findet das Feld oben rechts ebenfalls Abschnitte und fragt einen Agenten. Die Abschnitte eines Themas lassen sich einzeln öffnen oder mit **Alle öffnen** gemeinsam anzeigen. Am Ende stehen Beispielaufträge: Ein Klick übernimmt sie in das Agentenfeld, wo du sie anpassen und senden kannst.

- Die Willkommenstour zeigt dir die App und richtet die Agenten ein, die du nutzen möchtest. Starte sie mit **Take a tour** oben in der Hilfe, über [Take a tour](/settings?s=general&find=Take%20the%20tour) unter Einstellungen → App → Allgemein oder indem du „Tour“ in das Suchfeld tippst. Alle durchlaufen einen Schritt dazu, was andere Assistenten über dich wissen. Wenn auf diesem Computer nichts von einem anderen Agenten liegt, heißt er **Du kommst von ChatGPT oder Claude?**: Er erklärt, wie du dort nach deinen Daten fragst (der Export, den sie dir per E-Mail schicken, eine .zip-Datei: in ChatGPT unter Einstellungen → Datenkontrollen → Daten exportieren; in Claude unter Einstellungen → Datenschutz → Daten exportieren), und **Ihr Wissen übernehmen** öffnet über der Tour [Übernehmen](/guide/memory#bring-in-from-other-assistants), um den Export in Notizen einzulesen, die du auswählst. Findet Hydor auf diesem Computer den Ordner eines anderen Agenten, den du früher genutzt hast (Claude Code, Codex oder einen anderen), heißt der Schritt **Nutzt du bereits einen anderen Agenten?**: Er nennt, was er gefunden hat, erwähnt ebenfalls den Export, und dieselbe Schaltfläche übernimmt, was dieser Agent über dich weiß, und die Skills, die du erstellt hast. Mit **Weiter** geht es ohne die Übernahme weiter. Nach den Schritten, die die Werkzeuge der Seitenleiste zeigen, folgt einer für **Apps** mit drei Anfragen zum Ausprobieren, und die letzte Seite hat **Sieh, was Hydor kann**, wodurch die Tour endet und [Was Hydor kann](/guide#what-hydor-can-do) in der Hilfe geöffnet wird. In einer Desktop-App folgt ein weiterer Schritt, wenn Hydor auf diesem Computer andere Browser findet: **Lesezeichen und Verlauf importieren?** Er listet jeden Browser auf, mit der Anzahl seiner Lesezeichen und der Seiten im Verlauf, und **Importieren** neben einem Browser übernimmt, was eingeschaltet ist, **Lesezeichen** und **Verlauf** (siehe [Lesezeichen importieren](/guide/web#bring-in-bookmarks) und [Verlauf](/guide/web#history)); mit **Weiter** geht es ohne Import weiter. Solange macOS auf einem Mac verhindert, dass Hydor Safari liest, hat dessen Zeile **Systemeinstellungen öffnen** statt **Importieren**; wenn Hydor neu geöffnet werden muss, nachdem du es dort erlaubt hast, kehrt die Tour zu diesem Schritt zurück. Solange ein anderer Browser dein Standardbrowser ist, fragt ein weiterer Schritt: **Hydor zu deinem Standardbrowser machen?**, mit **Als Standard festlegen** und **Überspringen** (siehe [Hydor zu deinem Standardbrowser machen](/guide/web#make-hydor-your-default-browser)). In einer Desktop-App fragt ein weiterer Schritt: **Auch auf dem Handy nutzen?** Mit **Einrichten** endet die Tour bei [Auf dem Handy nutzen](/settings?s=phone), und mit **Nicht jetzt** geht es weiter. Danach weisen Tipps auf den Rest der App hin, jeweils einen Teil nach dem anderen, wenn du zum ersten Mal dorthin kommst (siehe [Tour starten](/guide/app#take-the-tour)).
- **Versionshinweise** unter Einstellungen → App → Allgemein oder in der Suche erklären die Änderungen jeder Version. Nach einem Update erscheint einmal „Was ist neu?“.
- Auch die Agenten können diesen Leitfaden lesen. Frage in jeder Sitzung „Wie kann ich…?“. Der Agent kann antworten oder die Aufgabe übernehmen. Siehe [Agenten die App bedienen lassen](/guide/ask-agents).

## Einen Agenten fragen

- „Welche meiner Sitzungen warten gerade auf mich, und was braucht jede davon?“
- „Starte eine Codex-Sitzung in ~/code/shop, die die Checkout-Tests zum Laufen bringt.“
- „Finde die Sitzung, in der wir die Lissabon-Reise geplant haben, und hefte sie an.“
- „Warum steht eine Sitzung, die auf das Zurücksetzen der Nutzung wartet, noch unter „Aktiv“?“
- „Zeige meine Sitzungen in der Seitenleiste nach Tagen sortiert an, ohne die Ordnergruppen.“
- „Erstelle einen Ordner namens Reisen und lege meine Lissabon-Sitzungen darin ab.“
- „Erstelle einen Ordner namens Gutachten in meinem Projekt Abschlussarbeit und lege diese Sitzung darin ab.“
- „Verschiebe meine Lissabon-Sitzungen in das Projekt Reisen.“
- „Archiviere alle meine erledigten Sitzungen von letzter Woche samt ihren Subagents.“
- „Wie wähle ich mehrere Sitzungen in der Seitenleiste aus und stelle sie gemeinsam zurück?“
- „Stelle die Startseite beim nächsten Öffnen auf Claude Code mit dem Agenten Forscher ein.“
- „Blende die Ideenvorschläge unter dem Nachrichtenfeld auf der Startseite aus.“
- „Was ist passiert, während ich weg war? Ist etwas fehlgeschlagen?“
- „Markiere alles unter „Während du weg warst“ als gesehen.“
- „Was haben meine heutigen Sitzungen zu API-Preisen gekostet?“
- „Stelle mein Suchfeld so ein, dass es nur in meinen Sitzungen und Seiten sucht.“
- „Kann das Suchfeld die Seite über Hotels in Lissabon finden, die ich letzten Monat besucht habe?“ (in der Desktop-App: dein Verlauf, deine Lesezeichen und Downloads, nach ihren Wörtern oder danach, worum es geht; Agenten können sie nicht ansehen, nur die KI-Unterhaltungen, die du behältst)
- „Setze Einstellungen an die erste Stelle der Werkzeuge unten in meiner Leiste.“
- „Setze Projekte an die erste Stelle der Bereiche in meiner Leiste.“
- „Setze mein Projekt Abschlussarbeit an die erste Stelle der Gruppen in meiner Seitenleiste.“
- „Welche meiner Projekte hat Hydor aus meinen Claude-Code- und Codex-Sitzungen erstellt?“
- „Was ist in meinem Posteingang?“
- „Richte die App so ein, dass ich sie auf meinem Handy nutzen kann.“
- „Welche Codex-Läufe aus dem Terminal erscheinen in der Seitenleiste?“
