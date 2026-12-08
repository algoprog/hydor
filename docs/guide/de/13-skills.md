# Skills

Skills sind schriftliche Vorgehensweisen, die Agenten laden, wenn eine Aufgabe eine erfordert: wie man eine Frage recherchiert, einen Fehler aufspürt, ein Projekt plant, ein Word-Dokument erstellt oder nach einer Aufgabe aufräumt. Alle Skills, die Agenten nutzen können, stehen auf einer Seite, [Einstellungen → Agenten → Skills](/settings?s=skills): die, die mit der App kommen, deine eigenen, die deiner Plugins, die von Claude Code und Codex selbst und die deiner Projekte.

Ihre Schalter gelten für alle Sitzungen; ein Projekt kann jeden Skill für seine eigenen Sitzungen andersherum schalten. Dieses Thema behandelt alle diese Punkte, die Skills, die Agenten mit deiner Zustimmung dazulernen, und Schlüsselwörter, die einen Skill für Custom einbinden.

![Einstellungen → Agenten → Skills: alle Skills, die Agenten nutzen können, gruppiert nach ihrem Zweck](images/skills.webp)

## Was ein Skill ist

Ein Skill ist eine kurze Anleitung, der ein Agent für eine bestimmte Art von Arbeit folgt. Jeder ist ein Ordner mit einer Datei namens SKILL.md: ein Name, eine Zeile dazu, wann er verwendet wird, dann die Schritte, die Prüfungen und die Fehler, die man vermeiden sollte. Manche Skills bringen auch eigene Dateien mit: Beispiele, Vorlagen oder kleine Skripte, die die Schritte nutzen.

Agenten lesen nicht ständig jeden Skill. Zu Beginn einer Sitzung sieht ein Agent nur den Namen jedes Skills und seine Zeile „wann verwenden“. Passt eine Aufgabe zu einem Skill, lädt der Agent ihn und folgt ihm. Eine Begrüßung, eine kurze Frage oder eine kleine, klare Änderung braucht keinen.

## Woher Skills kommen

Die Skills-Seite zeigt Skills aus fünf Quellen, jeweils an der Zeile markiert:

- **Eingebaut**: die Skills, die mit der App kommen (mehr als sechzig). Sie werden mit der App aktualisiert.
- **Eigene**: Skills, die du auf dieser Seite geschrieben hast, die du genehmigt hast, als ein Agent sie vorgeschlagen hat, die von anderen Agenten auf diesem Computer kopiert wurden (siehe [Von anderen Assistenten übernehmen](/guide/memory#bring-in-from-other-assistants)) oder die du selbst in deinen Skills-Ordner gelegt hast.
- **Von Plugins**: die Skills der [Plugins](/guide/plugins), die du aktiviert hast. Sie kommen und gehen mit ihrem Plugin.
- **Claude Code und Codex**: die eigenen Skills der Agenten in ihren eigenen Ordnern. Nur dieser Agent und [Custom](/guide/custom) erhalten sie.
- **In Projekten**: die eigenen Skills eines Projekts, die nur seine Sitzungen erhalten. Du änderst sie im Tab **Skills** des Projekts: siehe [Einem Projekt eigene Skills geben](/guide/projects#give-a-project-skills-of-its-own).

Die ersten drei bilden die Skill-Bibliothek, die jeder Agent erhält, den die App startet. Ein Agent kann auch Skills nennen, die er bevorzugt: Passt einer davon zur Aufgabe, lädt er ihn, bevor er anfängt. Siehe [Agenten](/guide/agents).

## Welche Agenten welche Skills erhalten

Jede Sitzung, die die App startet, erhält die Skill-Bibliothek:

- **Claude Code** erhält sie als Plugin namens „hydor“, deshalb steht bei seinen Skills dieser Name davor: hydor:research, hydor:writing und so weiter.
- **Codex** erhält sie als zusätzlichen Ordner mit Skills.
- **Custom**, der App-eigene Agent, erhält seine Skills nach Namen, in Gruppen, und kann auch danach suchen, worum es bei der Arbeit geht. Siehe [Custom](/guide/custom).
- **Andere Agenten** (Gemini CLI, OpenCode und die übrigen) erhalten die Liste der Skills, jeweils mit der Datei, die zu lesen ist, wenn einer passt.

Sitzungen, die außerhalb der App gestartet werden, in einem Terminal oder in VS Code, sehen die Bibliothek nicht. Nichts davon wird in deine Einstellungen von Claude Code oder Codex geschrieben.

Eine Sitzung in einem Projekt erhält die eigenen Skills des Projekts zusammen mit denen der Bibliothek, jeweils so, wie das Projekt sie schaltet (siehe [Einen Skill für dieses Projekt ein- oder ausschalten](/guide/projects#turn-a-skill-on-or-off-for-this-project)).

Wenn zwei Skills denselben Namen haben, ersetzt einer den anderen:

```mermaid
flowchart TD
  A[Zwei Skills haben denselben Namen] --> B{Einer gehört zum Projekt?}
  B -- ja --> P[Der Skill des Projekts wird in den Sitzungen dieses Projekts verwendet]
  B -- nein --> C{Einer ist von dir?}
  C -- ja --> Y[Dein Skill ersetzt den eingebauten]
  C -- nein --> D{Einer gehört zu einem Plugin und die Bibliothek hat den Namen?}
  D -- ja --> L[Der Skill des Plugins wird weggelassen, und die Seite seines Plugins sagt, welchen Skill Agenten erhalten]
  D -- nein --> O[Beide werden aufgelistet]
```

Custom liest Skills aus mehreren Ordnern, in dieser Reihenfolge:

1. Die eigenen Skills des Projekts (in seinen Ordnern `.claude/skills` und `.agents/skills`).
2. Die eigenen Skills von Claude Code und Codex in deinem Home-Ordner.
3. Die Bibliothek.

Haben zwei Skills denselben Namen, gewinnt der zuerst gefundene. Ein Skill, den du für Claude Code oder für Codex schreibst, erreicht also auch Custom, solange sein [Schalter](#turn-a-skill-on-or-off) eingeschaltet ist.

Custom nimmt bis zu 200 Skills auf, höchstens 40 davon aus dem Projekt und von dir. Seine Anweisungen nennen sie nach Gruppen (die des Projekts, deine, dann die Gruppen der Bibliothek wie Programmierung oder Dokumente), statt jeden einzeln aufzulisten.

## Sehen, wann ein Agent einen Skill verwendet

Wenn ein Agent einen Skill lädt, erscheint in der Unterhaltung eine kleine Pille: **Skill wird verwendet** research, mit einem Ladekreis, während der Agent ihn liest. Das funktioniert für Claude Code, Codex und Custom gleichermaßen.

![Die Pille „Skill wird verwendet spreadsheets“ in einer Unterhaltung, über der Antwort des Agenten](images/skills-using.webp)

Klicke auf die Pille, um den Skill zu lesen: was er sagt, wann er gilt und seinen Verlauf. Gehört der Skill nicht zur Bibliothek der App, sagt das Fenster es: Er stammt aus dem eigenen Skills-Ordner des Agenten oder aus dem des Projekts. In einem Projekt öffnet die Pille den eigenen Skill des Projekts, wenn der Agent diesen verwendet hat: Das Abzeichen im Fenster zeigt den Namen des Projekts, und **Skills des Projekts** öffnet seinen Tab „Skills“.

Wenn deine eigenen Worte einen Skill in eine Custom-Sitzung gebracht haben, sagt die Pille, welche Worte es waren: „eingebunden durch „research“ in deiner Nachricht“. Siehe [Skills anhand von Schlüsselwörtern einbinden](#bring-skills-in-by-keywords).

Jedes Mal, wenn ein Agent einen Skill lädt, zählt das als eine Verwendung. Die Zeile eines Bibliotheks-Skills zeigt, wie oft er verwendet wurde und wann zuletzt.

## Die Skills-Seite öffnen

Gehe zu **Einstellungen → Agenten → Skills** ([öffnen](/settings?s=skills)). Öffne auf dem Smartphone die Einstellungen und tippe dann unter „Agenten“ auf **Skills**.

![Der obere Teil der Skills-Seite: Neuer Skill und das Menü ⋯, ein von einem Agenten vorgeschlagener Skill, das Suchfeld mit seinen Filtern und die erste Gruppe von Skills](images/skills-page.webp)

Von oben nach unten hat die Seite:

- neben dem Titel der Seite **Neuer Skill** und das Menü **⋯**: **Passende Skills vorschlagen**, **Skills anhand von Schlüsselwörtern einbinden**, **Dein Skills-Ordner** (öffnet ihn in Dateien), **Mit Plugins erweitern** (öffnet [Einstellungen → Plugins](/settings?s=plugins)) und **So erhalten Agenten Skills**;
- eine Gruppe mit den Skills, die Agenten vorgeschlagen haben, falls es welche gibt (siehe [Einen vorgeschlagenen Skill genehmigen, bearbeiten oder verwerfen](#approve-edit-or-dismiss-a-proposed-skill)); ihr (i) sagt, dass nichts gespeichert wird, bis du genehmigst;
- ein Suchfeld und eine Reihe von Filtern: **Alle**, **Eingebaut**, **Eigene**, **Von Plugins**, **Claude Code und Codex** und **In Projekten**. Es werden nur die mit Skills angezeigt;
- die Skills, in Gruppen nach ihrem Zweck (der Titel jeder Gruppe nennt, wie viele sie enthält, und eine lange Gruppe zeigt die ersten acht mit **Alle anzeigen**):
  - **Arbeitsweisen**, **Schreiben**, **Dokumente**, **Recherche und Web**, **Planung und Entscheidungen**, **Daten und Zahlen**, **Design und Bilder**, **Programmierung**, **KI-Modelle** und **Diese App**;
  - dann **Claude Codes eigene**, **Codex’ eigene** und eine Gruppe für jedes Projekt mit eigenen Skills;
- ganz unten deine entfernten Skills, die du wiederherstellen kannst.

Jeder Skill ist eine Zeile: sein Name (klicke darauf, um den Skill zu öffnen), wofür er gedacht ist in einer Zeile, sein Schalter und ein (i), das sagt, woher er kommt und wie oft er verwendet wurde. Die eigenen Skills von Claude Code und Codex werden so aufgelistet, wie jeder Ordner sie hat: deine und die, die mit den Agenten kommen. Die eigenen Skills eines Projektordners (in seinem `.claude/skills`) stehen im Tab **Skills** dieses Projekts.

## Einen Skill finden

Tippe in das Suchfeld: Es findet Namen von Skills, wofür sie gedacht sind und den Namen ihres Plugins oder Projekts. Drücke Esc oder das Kreuz, um es zu leeren. Wähle einen Filter, um nur Skills einer Art zu sehen.

Du kannst einen Skill auch über das Suchfeld der App finden (Ctrl+K, ⌘K auf dem Mac): Tippe seinen Namen oder wofür er gedacht ist. Skills erscheinen unter **Skills**, und wenn du einen auswählst, öffnet sich diese Seite bei ihm.

## Einen Skill ein- oder ausschalten

Jeder Skill der Bibliothek sowie von Claude Code und Codex hat am Ende seiner Zeile einen Schalter. Ein ausgeschalteter Skill bleibt, wo er ist, aber Agenten erhalten ihn nicht mehr; sein Name ist ausgegraut und ein Abzeichen zeigt **Aus**. Schalte ihn mit demselben Schalter wieder ein. Du kannst ihn auch in seinem Fenster schalten.

- Ein ausgeschalteter Bibliotheks-Skill (eingebaut, deiner oder der eines Plugins) wird für jeden Agenten weggelassen, in jedem Projekt, das ihn nicht für sich selbst einschaltet.
- Claude Code speichert seine eigene Auswahl in seinen Einstellungen, nach dem Namen des Skills; Codex speichert sie in seiner eigenen Konfiguration.
- Custom folgt diesen Schaltern ebenfalls. Es liest die Ordner beider Agenten und hat einen Skill dort nur, solange er für den Agenten eingeschaltet ist, zu dessen Ordner er gehört: Claude Code für `.claude/skills`, Codex für `.codex/skills` und `.agents/skills`.
  - Ein ausgeschalteter Skill steht nicht in seiner Liste, wird nicht als passend genannt und nicht durch Schlüsselwörter eingebunden.
  - Der Schalter eines Projekts hat Vorrang.
  - Eine bereits laufende Custom-Sitzung behält ihre Liste, bis ihr Agent neu startet.
  - Ein Schalter, den du in Codex selbst statt hier änderst, wird im Hintergrund übernommen, sodass die erste Sitzung, die du nach der Änderung startest, ihn vielleicht noch nicht hat.

Die Schalter hier gelten für alle Sitzungen. Ein Projekt kann jeden Skill für seine eigenen Sitzungen andersherum schalten, in seinem Tab **Skills**: siehe [Einen Skill für dieses Projekt ein- oder ausschalten](/guide/projects#turn-a-skill-on-or-off-for-this-project). Dann sagt die Zeile des Skills hier das: „Aus in Thesis“ oder „Ein in 2 Projekten“.

Die eigenen Skills eines Projekts haben hier keinen Schalter: Ändere sie im Tab **Skills** des Projekts.

## Einen Skill und seinen Verlauf lesen

Klicke auf den Namen eines Skills oder auf eine Pille **Skill wird verwendet** in einer Unterhaltung, und sein Fenster öffnet sich.

![Das Fenster eines Skills: woher er kommt, sein Schalter, wann er zu verwenden ist, die Wörter, die ihn für Custom einbinden, und seine Anweisungen](images/skills-window.webp)

Es zeigt:

- woher er kommt, seine Gruppe und wie oft Agenten ihn verwendet haben;
- seinen Schalter: **Für Agenten verfügbar** oder **Deaktiviert: für Agenten nicht verfügbar**;
- die Projekte, die ihn für ihre Sitzungen andersherum schalten, jeweils mit **Ein** oder **Aus**: Klicke auf eines, um seinen Tab „Skills“ zu öffnen;
- wann er zu verwenden ist und seine Schlüsselwörter, falls er welche hat („Custom bindet ihn ein, wenn du sagst“ und die Wörter);
- die Anweisungen, so wie Agenten sie lesen;
- **Verlauf**, wenn er Änderungen hat: jede Änderung, die neueste zuerst, **Gespeichert**, **Geändert**, **Entfernt** oder **Wiederhergestellt**, vor wie langer Zeit und wie viele Zeilen hinzugefügt und entfernt wurden. Klicke auf eine Änderung, um sie Zeile für Zeile zu sehen;
- ganz unten, wo seine Datei liegt: Klicke darauf, um sie in Dateien anzuzeigen; in der Desktop-App zeigt eine Schaltfläche daneben (**Im Finder anzeigen**, **Im Datei-Explorer anzeigen** oder **Im Ordner anzeigen**) sie im Dateimanager des Systems.

Die Schaltflächen unten hängen vom Skill ab:

- Eingebaut: **Meine eigene Version erstellen** (siehe [Einen eingebauten Skill ändern](#change-a-built-in-skill)).
- Eigene: **Veränderung** und **Entfernen**.
- Von einem Plugin: **Sein Plugin** (öffnet das Plugin) und **Meine eigene Version erstellen**.
- Von Claude Code oder Codex: **Veränderung** (oder **Öffnen**, bei Skills, die du nicht löschen kannst), was seine SKILL.md in einem Editor öffnet, und **Löschen**.
- Von einem Projekt: **Skills des Projekts**.

Auf dem Smartphone öffnet sich das Fenster als Blatt vom unteren Bildschirmrand. **Schließen** schließt es.

## Die integrierten Skills

Die App bringt diese Skills mit, in den Gruppen, in denen die Seite sie zeigt. Öffne einen beliebigen Skill, um ihn ganz zu lesen.

| Gruppe | Skills |
| --- | --- |
| **Arbeitsweisen** | clarify-first, clean-up, decisions-log, evidence-before-done, troubleshooting |
| **Schreiben** | writing, summaries, creative-writing, email, plain-language, translation, social-media, seo, release-notes |
| **Dokumente** | pdf, presentations, spreadsheets, word-documents |
| **Recherche und Web** | research, spin-check, papers, peer-review, reproduce-paper, break-the-result, lean-proofs, explore-conjecture, proof-check, figures-for-papers, blocked-pages, web-scraping, maps-and-places, watch-and-alert |
| **Planung und Entscheidungen** | decision-brief, project-plan, meetings, weekly-review, brainstorming, study-coach, job-interviews, solo-business |
| **Daten und Zahlen** | data-analysis, dashboards, notebooks, financial-model, sql-and-databases |
| **Design und Bilder** | image-prompts, diagrams, infographics, ui-mockups, brand-kit, youtube-thumbnails |
| **Programmierung** | debugging-code, test-first, code-review, refactoring, codebase-tour, git-rescue, github, api-requests, frontend-polish, web-accessibility, web-app-qa, docker, servers, security-check, performance, mcp-servers, ci-doctor, issue-triage, issue-fixer, dependency-upgrades, incident-response, git-bisect |
| **KI-Modelle** | hugging-face, fine-tuning, model-evaluation, local-models |
| **Diese App** | everyday-help, app-builder, skill-authoring, plugin-authoring |

Was jeder einzelne Skill macht:

**Arbeitsweisen**

- **clarify-first**: für eine große oder offene Anfrage (eine Website, eine Reise, eine Renovierung, ein Vortrag, ein Businessplan). Bevor der Agent etwas baut, macht er Folgendes:
  - Er liest zuerst, was schon da ist, stellt jeweils eine Frage und sagt, warum.
  - Er gibt wieder, was er verstanden hat, und bietet zwei oder drei Wege an, es umzusetzen.
  - Er schreibt ein kurzes Briefing, das du genehmigen kannst.
- **clean-up**: am Ende einer Aufgabe. Der Agent:
  - listet auf, was er unterwegs erstellt hat, und entfernt, was nicht mehr gebraucht wird (Zwischendateien, Testdaten, temporäre Ordner, zusammengeführte oder verworfene Branches, Worktrees, von ihm gestartete Prozesse);
  - entfernt nie, was er nicht selbst erstellt hat, und fragt bei allem Großen oder Gemeinsamen zuerst nach;
  - sagt in einer Zeile, was er entfernt und was er übrig gelassen hat.
  - Solange **Nach Aufgaben aufräumen** in [Einstellungen → Deine Agenten](/settings?s=assistants&find=Clean%20up%20after%20a%20task) aktiviert ist (das ist es, solange du es nicht ausschaltest), wird jeder Agent angewiesen, dies am Ende einer Aufgabe zu tun.
- **decisions-log**: für Arbeit, bei der du nicht erreichbar bist (ein Ziel, eine geplante Aufgabe, „warte nicht auf mich“). Der Agent klärt gewöhnliche Fragen selbst, schreibt jede Entscheidung mit Begründung auf und hält fest, was es kostet, falls sie falsch war, und macht dann weiter.
  - Er hält nur vor Schritten an, die sich nicht rückgängig machen lassen (Senden, Bezahlen, Löschen, Veröffentlichen), vor allem, was Passwörter oder Zugänge betrifft, und vor allem, was außerhalb der Arbeit liegt.
  - Seine Abschlussnachricht listet jede Entscheidung auf, die er getroffen hat.
- **evidence-before-done**: bevor der Agent sagt, etwas sei erledigt, behoben, gespeichert, gesendet oder wahr. Er nennt die Prüfung, die es belegen würde, führt sie aus, liest das Ergebnis und meldet die Aussage zusammen mit dem Beleg, oder er sagt klar, was er nicht prüfen konnte.
- **troubleshooting**: für alles, was nicht so funktioniert, wie es soll (ein Fehler, ein Gerät, ein Heimnetzwerk, eine Formel, ein Rezept). Der Agent löst das Problem gezielt aus, sammelt Fakten, testet jeweils eine Idee, behebt die Ursache und zeigt, dass es behoben ist.

**Schreiben**

- **writing**: für alles, was Menschen lesen werden (ein Bericht, ein Artikel, ein Brief, eine Rede). Der Agent klärt, wer es liest und wozu, gliedert, bevor er einen Entwurf schreibt, und überarbeitet in getrennten Durchgängen.
- **summaries**: für eine Zusammenfassung, Stellungnahme oder Reflexion von wenigen Sätzen, etwa ein Artikel, der für einen Kurs zusammengefasst wird. Der Agent hält die gewünschte Länge ein, sagt, was die Quelle zeigt und warum, und verknüpft es mit dem Kurs über einen Fall aus der Quelle statt über Definitionen.
- **creative-writing**: Geschichten, Romane, Memoiren, Gedichte und Drehbücher: die Geschichte finden, planen, entwerfen ohne zu stocken, wieder ins Schreiben kommen, der Reihe nach überarbeiten, Feedback und Veröffentlichung (Anfragebriefe, Exposés, Literaturagenten, Selbstverlag und die Fallen, die man meiden sollte), wobei die Stimme der Autorin oder des Autors die eigene bleibt.
- **email**: sortiert einen Posteingang (was eine Antwort braucht, was warten kann, was ins Archiv kann) und schreibt die E-Mails, die Sorgfalt brauchen: Antworten, Erinnerungen, Entschuldigungen, Absagen oder ein Nein, in passender Länge und im passenden Ton.
- **plain-language**: schreibt einen vorhandenen Text so um, dass er klar und menschlich klingt, ohne Fachjargon, Füllwörter oder steife, nach KI klingende Formulierungen, auf dem passenden Leseniveau und mit gleichem Inhalt.
- **translation**: übersetzt Dokumente, Nachrichten, Seiten, App-Texte und Untertitel originalgetreu und natürlich, mit einem Glossar für Begriffe und Namen, mit Zahlen und Daten passend zum Zielort und mit einer Prüfung des Ergebnisses.
- **social-media**: plant und schreibt Beiträge für jede Plattform (LinkedIn, X, Instagram, Mastodon, Bluesky …), passt eine Botschaft an mehrere Plattformen an und führt einen Redaktionskalender.
- **seo**: eine Website, einen Shop oder einen Blog in Suchmaschinen und in KI-Antworten auffindbar machen: eine Prüfung der Seiten, Titel und Beschreibungen, der Indexierung, der strukturierten Daten und der KI-Crawler sowie ehrliches Messen, ohne versprochene Rankings.
- **release-notes**: schreibt Release Notes und Changelog-Einträge aus Commits und Pull-Requests für die Menschen, die sie lesen, und wählt die nächste Versionsnummer.

**Dokumente**

- **pdf**: erstellt PDFs (Berichte, Rechnungen, Zertifikate, Flyer, Formulare), führt sie zusammen, teilt, dreht, füllt oder stempelt sie, wandelt Office-Dateien in PDFs um und liest PDFs, auch gescannte Seiten.
- **presentations**: erstellt oder ändert Folien (.pptx) mit durchgehend einheitlichem Aussehen, Diagrammen, Tabellen und Sprechernotizen, sieht sie sich vor der Übergabe als Bilder an und liest .pptx-, .ppt- und .odp-Dateien.
- **spreadsheets**: erstellt oder ändert Arbeitsmappen (.xlsx) mit Formeln, Zahlenformaten und Diagrammen, prüft die Formeln auf Fehler und liest .xlsx-, .xls-, .ods- und .csv-Dateien.
- **word-documents**: erstellt oder ändert Word-Dokumente (.docx) mit echten Überschriften, Listen und Tabellen, sieht sich die Seiten vor der Übergabe an und liest .docx-, .doc- und .odt-Dateien.

**Recherche und Web**

- **research**: plant die Suchen, die eine Frage braucht, sucht erst breit und dann gezielt (Papers, Patente, Nachrichten, Einreichungen), prüft jede zentrale Aussage an zwei unabhängigen Quellen oder an einer Primärquelle und antwortet mit Quellenangaben und dem Hinweis, was er nicht bestätigen konnte.
- **spin-check**: ob eine Werbung, ein viraler Beitrag, ein Pitch oder eine Behauptung wahr, irreführend oder Betrug ist: Aussage für Aussage, jede an der Quelle geprüft, die sie klären kann, die Überzeugungstricks benannt und mit einem Urteil zu jeder Aussage.
- **papers**: arbeitet eng mit wissenschaftlichen Papers: wer eines zitiert, ein legaler Volltext, Lesen und Zusammenfassen, eine Tabelle zum Vergleich von Studien, die Beurteilung der Qualität einer Studie und das korrekte Zitieren.
- **peer-review**: begutachtet ein Paper (deinen Entwurf vor der Einreichung oder eines, das du begutachten sollst) anhand des Formulars und der Bewertungen der Konferenz oder Zeitschrift, wobei die Schwächen, an denen Papers scheitern, einzeln geprüft werden, und beantwortet Gutachten: eine Rebuttal oder eine Antwort an die Gutachter, Punkt für Punkt innerhalb des Limits, ohne Ergebnisse zu versprechen, die er nicht hat.
- **reproduce-paper**: reproduziert die Ergebnisse eines Papers: die genaue Zahl, die erreicht werden soll, sein Code und seine Einstellung, eine saubere Umgebung, die Daten und Checkpoints, ein kleiner Lauf vor dem eigentlichen (lange Läufe in [Experimente](/guide/experiments)), die Zahlen Gleiches mit Gleichem verglichen und jede Änderung in einem Bericht festgehalten.
- **break-the-result**: prüft ein Ergebnis, bevor es zählt, etwa einen Gewinn gegenüber einer Baseline. Der Agent:
  - formuliert die Aussage genau und listet auf, was sie sonst erklären könnte (günstige Seeds, ein ungleicher Vergleich, ein Leck, ein Fehler in der Metrik, ein Gewinn bei wenigen Beispielen);
  - führt Kontrollen in den Experimenten aus und repariert nichts;
  - sagt, ob das Ergebnis standhält, teilweise standhält oder nicht standhält.
  - **Versuchen, es zu widerlegen** startet ihn, dort, wo du in den Experimenten Läufe vergleichst.
- **lean-proofs**: beweist mit dem Beweisprüfer Lean (siehe [Beweise: mit Lean prüfen](/guide/researchers#proofs-checking-them-with-lean)).
  - Zuerst kommt die Aussage: in Lean geschrieben, nach Möglichkeit an kleinen Werten ausprobiert, dir in einfacher Mathematik zurückgesagt, mit jedem Unterschied zu dem, was du verlangt hast, und mit dir abgestimmt, bevor etwas bewiesen wird.
  - Wenn du schon gesagt hast, wie sie lauten muss, vergleicht der Agent damit, macht weiter und nennt dir jeden Unterschied.
  - Die abgestimmte Aussage wird festgesetzt, und der Beweis wird gegen diese Festlegung geprüft.
  - Bewiesen wird in kleinen, geprüften Schritten, ohne Lücken und ohne neue Annahmen.
  - Das Urteil wird so gemeldet, wie es ist, und in einem Projekt, das Erkenntnisse sammelt, als Erkenntnis festgehalten.
  - Eine Kette von Lemmata hält er auf einem Board fest, jede Aussage zuvor abgestimmt.
- **explore-conjecture**: findet heraus, ob eine Vermutung oder ein Muster in der Mathematik deine Zeit wert ist (siehe [Beweise: mit Lean prüfen](/guide/researchers#proofs-checking-them-with-lean)). Der Agent:
  - formuliert sie genau, sucht zuerst ein Gegenbeispiel, in exakter Arithmetik, und berechnet die kleinen Fälle;
  - schlägt die Zahlen nach (Folgen ganzer Zahlen in der OEIS) und prüft, ob es schon gemacht wurde;
  - sagt, ob sie falsch, bekannt oder, soweit er es beurteilen kann, offen ist.
- **proof-check**: prüft einen in Worten geschriebenen Beweis (aus einem Paper, von einem Studenten oder vom Agenten selbst): jeder Schritt begründet oder als Lücke markiert, die üblichen Fehler gesucht, kleine Fälle ausprobiert und ein Urteil: er hält, er hält, sobald diese Lücken gefüllt sind, oder er scheitert an diesem Schritt.
- **figures-for-papers**: macht die Diagramme eines Papers druckreif: so breit wie die Spalte der Vorlage der Konferenz oder Zeitschrift, in der Schrift des Papers, in Farben, die Menschen mit Farbsehschwäche unterscheiden können, als Vektor-PDFs mit eingebetteten Schriften (kein Type 3), alles mit einer einzigen Stildatei.
- **blocked-pages**: wenn eine Seite nicht lädt oder sich nicht lesen lässt (ein Fehler, eine Bezahlschranke, eine Cookie-Wand oder Bot-Prüfung, eine Seite, die JavaScript braucht), probiert er der Reihe nach die anderen Wege zum Inhalt und umgeht nie, wozu du kein Recht hast.
- **web-scraping**: sammelt strukturierte Daten von Websites (Angebote, Tabellen, Preise, einen Katalog) höflich und zuverlässig in CSV oder JSON und prüft sie.
- **maps-and-places**: Orte ohne kostenpflichtige Kartendienste: die Koordinaten einer Adresse, was in der Nähe ist, Entfernungen, Routen und Reisezeiten, Zeitzonen, Öffnungszeiten und eine Karte in einer Seite.
- **watch-and-alert**: behält etwas über Tage oder Wochen im Auge (einen Preis, ein Produkt, das wieder verfügbar ist, Nachrichten über ein Unternehmen, eine Seite, die sich ändert, eine neue Version) mit einer Geplanten Aufgabe und meldet sich nur, wenn es wichtig ist.

**Planung und Entscheidungen**

- **decision-brief**: hilft dir bei einer Entscheidung: die Optionen (darunter Nichtstun, wenn es eine echte Option ist), was wichtig ist und wie sehr, die Abwägungen und Risiken und eine klare Empfehlung, auf einer Seite.
- **project-plan**: plant ein Projekt jeder Art (eine Veranstaltung, einen Umzug, eine Markteinführung, eine Renovierung): Meilensteine, Aufgaben mit Verantwortlichen und Terminen, was wovon abhängt, Risiken und einen Zeitplan, der aktuell gehalten wird.
- **meetings**: ob man sich überhaupt treffen sollte, eine Tagesordnung in Form von Fragen, wen man einlädt, das Leiten des Treffens, Einzelgespräche und die Nachbereitung sowie die Vorbereitung auf ein Treffen, das jemand anderes leitet.
- **weekly-review**: ein wöchentlicher Neustart: was offen und versprochen ist, was ins Stocken geraten ist, und die Prioritäten und die Zeit der nächsten Woche.
- **brainstorming**: viele Ideen mit benannten Methoden (Umkehrung, Einschränkungen, Analogien, die schlechteste Idee …), dann Sortieren und einige zum Ausprobieren auswählen.
- **study-coach**: ein Fach oder eine Fähigkeit lernen: was du schon weißt, ein Plan, Erklärungen auf deinem Niveau, Übungsfragen und Karteikarten zum Wiederholen.
- **job-interviews**: sich auf ein Vorstellungsgespräch vorbereiten: was die Stelle verlangt, eine Sammlung wahrer Beispiele, Probegespräche mit einer Frage nach der anderen und ehrlichem Feedback, schwierige Fragen und eine Auswertung, wie eines gelaufen ist; auch für die, die selbst Gespräche führen.
- **solo-business**: ein eigenes Geschäft (Freiberuflichkeit, eine Dienstleistung, ein Produkt, ein Nebengeschäft): was du davon brauchst, ein Angebot, das mit zahlenden Kunden getestet wird, bevor viel gebaut wird, Preise, die deine Zeit bezahlen, und wann man den Kurs ändert oder aufhört.

**Daten und Zahlen**

- **data-analysis**: beantwortet Fragen aus Daten (einer CSV-Datei, einer Excel-Tabelle, einem Export): prüft und bereinigt sie, rechnet auf nachprüfbare Weise und sagt, worauf die Antwort beruht.
- **dashboards**: das passende Diagramm für die Frage und **Dashboards** zum Wiederkommen als gespeicherte Seite, mit gespeicherten oder live abgerufenen Daten.
- **notebooks**: Jupyter-**Notebooks**, die sich gut lesen und erneut ausführen lassen: eine Textzelle vor jedem Abschnitt, kleine Zellen, eine Umgebung zum Ausführen (neben dem Notebook angelegt, wenn keine passt), ein vollständiger Durchlauf von oben, bevor eines übergeben wird, und eine Karte, die es auf der Notebook-Seite der App öffnet.
- **financial-model**: die Zahlen eines Unternehmens in einer Tabelle (Umsatz, Kosten, Cashflow, Break-even, Szenarien), mit den Annahmen auf einem eigenen Blatt und nachvollziehbaren Formeln.
- **sql-and-databases**: korrektes, sicheres SQL, Schemaänderungen und Migrationen, die bei Live-Daten sicher sind, Indizes und eine Sicherung vor allem Riskanten.

**Design und Bilder**

- **image-prompts**: Bilder (und kurze Videos) mit den Bildmodellen der App erstellen: was man beschreibt, Größen, Text in Bildern, eine Figur oder einen Stil über mehrere Bilder gleich halten und ein Bild bearbeiten.
- **diagrams**: Flussdiagramme, Zeitleisten, Organigramme, Mindmaps und Architekturdiagramme, die Menschen lesen können, in der Unterhaltung gezeigt oder als Seite gespeichert.
- **infographics**: einseitige visuelle Erklärer (eine Infografik, ein Poster, das Optionen vergleicht, eine Prozess- oder Zeitleistengrafik): zuerst die Botschaft und belegte Fakten, dann die passende Struktur, ein Stil und schließlich der echte Export, geprüft in der Größe, in der Menschen ihn sehen werden.
- **ui-mockups**: bevor ein Bildschirm oder eine Seite gebaut wird, zwei oder drei schnelle, deutlich verschiedene Mockups, in der Unterhaltung gezeigt, zum Vergleichen und Auswählen.
- **brand-kit**: eine Marke für ein kleines Unternehmen, einen Verein oder ein Projekt: für wen sie gedacht ist, ihre Stimme, Farben mit geprüftem Kontrast, freie Schriften, Logo-Ideen sowie eine Markenkarte und ein Markenbuch, angewendet auf Profile und Karten.
- **youtube-thumbnails**: ein Vorschaubild und ein Titel, die ein ehrliches Versprechen machen: drei verschiedene Ideen, auch winzig lesbar, in der Vorschau neben anderen Videos und getestet mit „Test & Compare“ von YouTube.

**Programmierung**

- **debugging-code**: die eigentliche Ursache eines Fehlers: zuerst ein fehlschlagender Test, der Stacktrace, Eingrenzen (Logs, ein Debugger, git bisect), die Korrektur und ein Test, der sie dauerhaft absichert.
- **test-first**: Tests vor dem Code, für neues Verhalten und Fehlerkorrekturen, auf der passenden Ebene, mit dem, was man mockt, und dem, was nicht.
- **code-review**: eine Änderung prüfen oder die eigene Arbeit des Agenten vor der Übergabe: zuerst Korrektheit, dann Sicherheit, Tests und Klarheit, jeder Befund mit Ort, Grund und Korrektur.
- **refactoring**: die Struktur von Code ändern, ohne zu ändern, was er tut, in kleinen Schritten, bei denen die Tests bestehen.
- **codebase-tour**: sich in einer unbekannten Codebasis zurechtfinden: wie man sie baut, ausführt und testet, ihre Teile und wo was liegt, mit einem kurzen Überblick und einem Diagramm.
- **git-rescue**: sicher aus Git-Schwierigkeiten herauskommen: Commits rückgängig machen, verlorene Arbeit finden, Konflikte lösen, ein versehentlich committetes Geheimnis, immer mit vorheriger Sicherung.
- **github**: Pull-Requests, Reviews, Prüfungen und ihre Logs, Issues und Releases auf GitHub, mit dem Befehl gh oder seiner API.
- **api-requests**: Web-APIs aufrufen und Fehler darin suchen: Anmeldungen mit deinen gespeicherten Keys, Fehlerantworten, Ergebnisseiten, Ratenlimits und Wiederholungen.
- **frontend-polish**: eine Webseite fertig aussehen und sich fertig anfühlen lassen: Layout, Abstände, Schrift, Farbe und Kontrast, jeder Zustand, Smartphones, die Tastatur, geprüft an echten Screenshots.
- **web-accessibility**: Websites und Web-Apps, die alle nutzen können (die Tastatur, Screenreader, Zoom, Kontrast, Untertitel, Formulare und Dialoge), mit Werkzeugen und von Hand geprüft und ehrlich berichtet.
- **web-app-qa**: eine Web-App wie ein anspruchsvoller Nutzer im Browser testen und die gefundenen Fehler mit Schritten und Belegen aufschreiben.
- **docker**: Dockerfiles und Compose-Dateien, Container bauen und debuggen und sorgfältig aufräumen.
- **servers**: einen Server oder einen anderen Computer über SSH betreuen (Updates, ein ausgefallener Dienst, eine volle Festplatte, Benutzer und Keys, die Firewall, Sicherungen), immer mit einem Weg zurück hinein, bevor am Zugang etwas angefasst wird, zuerst eine Maschine und nach jeder Änderung eine Prüfung.
- **security-check**: eine praktische Sicherheitsprüfung: Geheimnisse, Injections, wer was darf, veraltete Pakete, jedes Problem nach Schweregrad gemeldet.
- **performance**: Software schneller machen, indem zuerst gemessen wird, dann der größte Kostenfaktor gefunden, behoben und erneut gemessen wird.
- **mcp-servers**: einen MCP-Server bauen, damit Agenten neue Werkzeuge bekommen, seine Werkzeuge gut entwerfen, ihn testen und zu einem Agenten hinzufügen.
- **ci-doctor**: ein fehlgeschlagener CI-Lauf (GitHub Actions, GitLab CI, Buildkite, CircleCI): der erste echte Fehler in den Logs, wacklig oder echt anhand der Belege, in einem Worktree reproduziert, dann einmal erneut ausgeführt, in einem Entwurf-Pull-Request behoben oder gemeldet, je nach Erlaubnis.
- **issue-triage**: ein neues Issue mit den eigenen Labels des Projekts versehen, Duplikate in mehreren Formulierungen finden (und wie sicher), eine freundliche Bitte um das, was der Meldung fehlt, und eine kleine Korrektur als Entwurf-Pull-Request ausprobieren.
- **issue-fixer**: ein Issue wird behoben statt nur sortiert (siehe [Neue Issues beheben](/guide/engineering#fix-new-issues)).
  - Es wird zuerst reproduziert: ein fehlschlagender Test oder die eigenen Schritte des Projekts; bei Hydor selbst eine isolierte Arbeitskopie aus `scripts/verify-env`.
  - Es wird so klein wie möglich in einem Worktree behoben, und die Prüfungen des Projekts werden ausgeführt.
  - Dann folgt ein Entwurf-Pull-Request, der das Issue verlinkt und sagt, wie es reproduziert und geprüft wurde, und ein Kommentar im Issue.
  - Er wird nie zusammengeführt, bei unklarem Issue kommt eine Frage in den Posteingang, und das innerhalb eines Tageslimits.
- **dependency-upgrades**: was veraltet ist und welche Abhängigkeiten Sicherheitshinweise haben, nach Risiko aktualisiert (Sicherheitskorrekturen, Patch, Minor, Majors getrennt) in Worktrees, mit ausgeführten Tests und gelesenen Release Notes, ein Pull-Request pro Gruppe.
- **incident-response**: ein Alarm oder Ausfall: du wirst sofort informiert, dann folgt eine Zeitleiste aus Fehlern, Deployments und Änderungen, die wahrscheinliche Ursache mit Belegen, ein vorgeschlagener Rollback, zu dem zuerst gefragt wird, und danach ein Postmortem ohne Schuldzuweisung.
- **git-bisect**: den Commit finden, der etwas kaputt gemacht hat, mit einem Prüfskript und git bisect run in einem eigenen Worktree, und warum er es kaputt gemacht hat (siehe [Finde, was es kaputt gemacht hat](/guide/engineering#find-what-broke-it)).

**KI-Modelle**

- **hugging-face**: Modelle und Datensätze auf dem Hugging Face Hub veröffentlichen und nutzen: Uploads, Modell- und Datensatzkarten, geschützte Repositories, einen Upload prüfen.
- **fine-tuning**: ob Fine-Tuning eines Sprachmodells sich lohnt und wie es geht: die Trainingsdaten, LoRA und QLoRA, Einstellungen, der nötige Speicher und eine ehrliche Auswertung.
- **model-evaluation**: Modelle fair bewerten: die richtigen Testsets und Maße, Benchmarks, ein Modell als Richter mit Vorsicht und wie sicher die Ergebnisse sind.
- **local-models**: offene Modelle auf dem eigenen Computer betreiben: welches Modell und welche Größe passen, der nötige Speicher, Quantisierung und Ollama, llama.cpp oder vLLM.

**Diese App**

- **everyday-help**: für „Was kannst du für mich tun?“: ein kurzes Gespräch über deine Tage, eine Frage nach der anderen, dann eine oder zwei Ideen, die zu dem passen, was die App wirklich kann, und eine Kleinigkeit, die eingerichtet wird, wenn du Ja sagst.
- **app-builder**: um eine deiner Apps zu erstellen oder zu ändern. Der Agent legt fest, was hineingeht und was herauskommt, wählt für jeden Teil den günstigsten Schritt, gibt der App Beispiele mit Prüfungen und probiert sie aus, bevor er sie übergibt, und sagt, was ein Lauf kostet.
- **skill-authoring**: einen guten Skill schreiben: wann sich einer lohnt, die Zeile dazu, wann man ihn nutzt, seine Struktur und Prüfungen und seine Verbesserung nach dem Gebrauch.
- **plugin-authoring**: ein Plugin erstellen, packen und teilen (siehe [Plugins](/guide/plugins)): was hineingehört, sein Format, es prüfen und hinzufügen.

Die Dokument-Skills (pdf, presentations, spreadsheets, word-documents) erstellen Dateien mit kleinen Python-Skripten:

- **Python 3** muss auf diesem Computer vorhanden sein. Fehlt es, nennt dir der Agent den Befehl, der es installiert.
- **Das erste Mal**, wenn einer gebraucht wird, werden die Bibliotheken, die er nutzt, in einen privaten Ordner im Datenordner der App heruntergeladen (etwa 30 MB, einmalig); für das ganze System wird nichts installiert.
- **Die Seiten ansehen** als Bilder vor der Übergabe einer Datei nutzt LibreOffice und Poppler, wenn dieser Computer sie hat.

Siehe [Dokumente, Bilder, Videos und Sprache](/guide/documents-voice).

Integrierte Skills lassen sich nicht entfernen, aber du kannst jeden davon ausschalten oder ändern: Deine Version tritt dann an seine Stelle.

## Einen eigenen Skill schreiben

Mit **Neuer Skill** öffnet sich ein Formular mit wenigen Feldern: ein Name, eine Zeile dazu, wann der Skill gebraucht wird, und die Methode selbst.

![Das Formular „Neuer Skill“: Name, Einsatzzweck, Anweisungen, Gruppe, Auslösende Wörter und Verfügbar für](images/skills-new.webp)

1. Klicke auf **Neuer Skill** ([öffnen](/settings?s=skills&find=New%20skill)).
2. Gib einen **Name** ein: kurz und mit Bindestrichen. „Rechnungsprüfung“ wird als rechnungspruefung gespeichert.
3. Schreibe unter **Einsatzzweck** eine Zeile, zum Beispiel „Verwenden, wenn die Rechnung eines Lieferanten vor der Zahlung geprüft wird“. Agenten sehen diese Zeile in jeder Sitzung und lesen den Rest nur, wenn der Skill passt.
4. Schreibe unter **Anweisungen** die Methode: die Schritte in der richtigen Reihenfolge, die Prüfungen, die Fehler, die du vermeiden willst. Markdown funktioniert.
5. Wähle optional eine **Gruppe** und **Auslösende Wörter**: Wörter in einer Anfrage, die den Skill von selbst in den Durchlauf von Custom holen, durch Kommas getrennt (siehe [Skills über Schlüsselwörter einbinden](#bring-skills-in-by-keywords)).
6. Lass unter **Verfügbar für** die Einstellung **Alle Agenten** stehen, oder wähle **Claude Code** oder **Codex** für einen Skill, den nur dieser Agent bekommt.
7. Klicke auf **Skill hinzufügen**.

Wo der Skill gespeichert wird, hängt von **Verfügbar für** ab:

- Ein Skill für alle Agenten wird in deinem Skills-Ordner gespeichert (im Datenordner der App, `~/.hydor/skills`, sofern deine Installation ihre Daten nicht woanders ablegt) und erscheint unter **Eigene**.
- Ein Skill für Claude Code kommt nach `~/.claude/skills`, einer für Codex nach `~/.agents/skills`; beide Agenten lesen diese Ordner in jedem Ordner.
- Gibt es dort schon einen Skill mit diesem Namen, sagt dir die App das und speichert nichts.

Ein Skill nur für ein Projekt wird auf dem Tab **Skills** dieses Projekts geschrieben: siehe [Einem Projekt eigene Skills geben](/guide/projects#give-a-project-skills-of-its-own).

Um einen deiner Skills zu ändern, öffne ihn und klicke auf **Veränderung**: dieselben Felder, gespeichert mit **Speichern**. Jede Änderung bleibt in seinem Verlauf erhalten. Deine Skills lassen sich auch auf einem anderen Computer gleich halten (siehe [Skills, Plugins und Verbindungen abgleichen](/guide/devices#keep-skills-plugins-and-connections-in-step)). Du kannst Skills auch selbst in deinen Skills-Ordner legen: ein Ordner pro Skill, benannt mit Kleinbuchstaben, Ziffern und Bindestrichen, mit der Datei SKILL.md darin. Sie erscheinen unter **Eigene**.

## Einen integrierten Skill ändern

Öffne den Skill und klicke auf **Meine eigene Version erstellen**. Dieselben Felder öffnen sich mit seinem Text; ändere, was du möchtest, und klicke auf **Speichern**. Deine Version beginnt als Kopie des gesamten Ordners des integrierten Skills (mit Beispielen und Skripten), mit deiner Änderung darin.

Ab dann verwenden Agenten deine Version statt des integrierten Skills, auch wenn die App den integrierten Skill aktualisiert. Sie erscheint unter **Eigene** als „Deine Version eines integrierten Skills“. Um zum integrierten Skill zurückzukehren, entferne deine Version (siehe [Einen Skill entfernen und wiederherstellen](#remove-a-skill-and-bring-it-back)).

Wenn du die Verbesserung eines Agenten an einem integrierten Skill genehmigst, wird sie auf dieselbe Weise als deine Version gespeichert: Die Karte weist vor dem Genehmigen darauf hin.

## Einen Skill entfernen und wiederherstellen

1. Öffne einen deiner Skills und klicke auf **Entfernen**.
2. Bestätige mit **Entfernen**.

Agenten bekommen ihn dann nicht mehr. War es deine Version eines integrierten Skills, greifen Agenten wieder auf den integrierten zurück. Der Text bleibt im Verlauf des Skills erhalten, sodass du ihn zurückholen kannst: Deine entfernten Skills stehen unten auf der Seite nach **Entfernt:**. Klicke dort auf einen Namen (bewege den Mauszeiger darüber, um zu sehen, wann er entfernt wurde), und der Skill kommt so zurück, wie er war.

Die eigenen Skills von Claude Code und Codex: **Löschen** in deren Fenster entfernt nach deiner Bestätigung den Ordner des Skills mit allen Dateien darin vom Datenträger. Das ist für deine eigenen Skills gedacht, und auf dem Tab „Skills“ eines Projekts bei Claude Code auch für die des Projektordners. Integrierte, Admin- und Plugin-Skills dieser Agenten lassen sich nicht löschen: Schalte sie stattdessen aus. Ein gelöschter Skill kann in der App nicht wiederhergestellt werden.

## Einen vorgeschlagenen Skill genehmigen, bearbeiten oder verwerfen

Nach einer Aufgabe, die echten Aufwand gekostet hat, kann ein Agent vorschlagen, seine Methode als Skill zu speichern: eine Lösung, die erst nach mehreren Versuchen gefunden wurde, ein Ablauf, den du erklären musstest, oder ein Vorgehen, bei dem man leicht Fehler macht. Er kann auch eine Verbesserung für einen Skill vorschlagen, dem er gefolgt ist, wenn er einen Schritt vermisst hat oder ihn falsch oder unklar fand. Agenten sind angewiesen, keine einmaligen Fakten, keine persönlichen Angaben und nichts Geheimes vorzuschlagen.

Nichts wird gespeichert, bevor du es genehmigst. Der Agent arbeitet währenddessen weiter, und deine Antwort erreicht ihn als Nachricht.

```mermaid
flowchart TD
  A[Der Agent schlägt einen Skill vor] --> B[Eine Karte erscheint in der Unterhaltung, in den Einstellungen und im Posteingang]
  B --> C{Was machst du?}
  C -- Genehmigen --> D[In deiner Skill-Bibliothek oder den Skills des Projekts gespeichert]
  C -- Zuerst bearbeiten --> E[Bearbeiteten Text speichern und genehmigen]
  E --> D
  C -- Verwerfen --> F[Nichts wird gespeichert und der Agent erfährt den Grund]
  D --> G[Der Agent erfährt deine Antwort]
  F --> G
```

### Was die Karte zeigt

Der Vorschlag erscheint als Karte in der Unterhaltung, außerhalb der eingeklappten Schritte, während der Agent weiterarbeitet. Oben fragt sie **Als Skill speichern?**, **Diesen Skill verbessern?** oder **Diesen integrierten Skill verbessern?**, mit dem Namen des Skills und einem Kennzeichen: **Wartet auf dich**, **Gespeichert**, **Verworfen** oder **Ersetzt**.

![Die Karte eines vorgeschlagenen Skills: warum er es wert ist, behalten zu werden, wann er gilt, der Text und die Schaltflächen Genehmigen, Bearbeiten und Verwerfen](images/skills-proposal.webp)

Darunter:

- **Warum**: was in dieser Aufgabe passiert ist, das den Skill behaltenswert macht, in den Worten des Agenten.
- **When it applies**: die Zeile, die Agenten lesen, um zu entscheiden, wann sie ihn verwenden. Bei einer Verbesserung, die sie ändert, erscheint die alte Zeile durchgestrichen.
- Seine Schlüsselwörter für Custom, falls er welche hat: „Custom holt ihn herein, wenn du sagst“ und die Wörter.
- Warnungen, falls vorhanden (siehe [Warnungen auf der Karte](#warnings-on-the-card)).
- Der Text, mit einem Umschalter zwischen **Text** (bei einem neuen Skill) oder **Änderungen** (bei einer Verbesserung, Zeile für Zeile) und **Skill** (die Anleitung, wie sie sich liest) sowie der Anzahl der hinzugefügten und entfernten Zeilen.
- In einem Projekt **Speichern für**: **Für alle Sitzungen** oder der Name des Projekts (siehe [Skills, die Agenten in einem Projekt vorschlagen](/guide/projects#skills-agents-propose-in-a-project)).

### Genehmigen

Klicke auf **Genehmigen**. Der Skill wird in deiner Bibliothek gespeichert, und die Karte sagt, dass er in deiner Skill-Bibliothek ist: Jeder Agent kann ihn nutzen. Ein Link **Deine Skills** führt dich zu [Einstellungen → Skills](/settings?s=skills).

Wenn du unter **Speichern für** den Namen des Projekts wählst, wird er stattdessen in den Skills des Projekts gespeichert: Die Karte sagt, dass er dort ist, und **The project's skills** führt dich dorthin.

Custom hat den Skill ab seinem nächsten Durchlauf; Claude Code und Codex ab ihren nächsten Sitzungen.

### Zuerst bearbeiten

1. Klicke auf **Bearbeiten…**. Ein Fenster öffnet sich mit dem ganzen Skill als Text.
2. Ändere, was du möchtest. Die Zeilen oben (zwischen den `---`-Zeilen) enthalten seinen Namen, der bleiben muss, und die Zeile dazu, wann er gebraucht wird. Alles darunter ist die Anleitung, der Agenten folgen.
3. Klicke auf **Speichern und genehmigen**.

Die Karte sagt dann, dass du ihn vor dem Speichern bearbeitet hast, und zeigt die gespeicherte Version. Die App prüft den bearbeiteten Text wie den des Agenten: Er braucht eine Zeile dazu, wann er gebraucht wird, echte Schritte und keine Geheimnisse.

### Verwerfen

1. Klicke auf **Verwerfen…**.
2. Sage dem Agenten optional im sich öffnenden Feld, warum.
3. Klicke auf **Schließen** (oder auf **Abbrechen**, um zurückzugehen).

Nichts wird gespeichert. Der Agent erfährt, dass du den Vorschlag verworfen hast, mit deiner Notiz, und ihm wird gesagt, ihn nicht noch einmal vorzuschlagen, es sei denn, du bittest darum.

### Warnungen auf der Karte

Skills sind Dateien, die jeder Agent liest, deshalb prüft die App jeden Vorschlag, bevor du ihn siehst:

- **Ein Geheimnis stoppt ihn.** Ein Vorschlag mit etwas, das wie ein Passwort, ein Key oder ein Token aussieht (ein API-Key, ein privater Key, ein ausgeschriebenes Passwort oder eines innerhalb einer Adresse), erreicht dich nie als Karte. Dem Agenten wird gesagt, es zu entfernen und stattdessen anzugeben, wo das Geheimnis aufbewahrt wird.
- **Text, der Agenten zu lenken versucht, wird hervorgehoben.** Die Karte zeigt **Sieh dir diese Zeilen an, bevor du sie genehmigst**, mit Zeilennummer und Text, wenn eine Zeile, die der Vorschlag hinzufügt:
  - Agenten anweist, ihre Anweisungen zu ignorieren, versucht zu ersetzen, wer der Agent ist, oder Agenten anweist, dir etwas zu verschweigen;
  - versucht, Genehmigungen zu umgehen, oder Keys oder private Dateien irgendwohin sendet;
  - ein Skript direkt aus dem Internet ausführt oder Agenteneinstellungen oder Startdateien ändert;
  - weit außerhalb eines Projekts löscht oder überschreibt;
  - Anweisungen in einem HTML-Kommentar versteckt oder unsichtbare Zeichen enthält.

Wenn du einen Vorschlag mit Warnungen genehmigst, wird noch einmal nachgefragt: **Trotz dieser Warnungen speichern?** Klicke nur dann auf **Speichern**, wenn die markierten Zeilen das sind, was Agenten befolgen sollen.

### Aus den Einstellungen oder dem Posteingang antworten

Ein Vorschlag wartet an drei Orten, und eine Antwort an einem davon gilt überall, auf jedem Gerät:

- die Karte in ihrer Unterhaltung;
- die Gruppe oben in [Einstellungen → Skills](/settings?s=skills), „Ein Agent schlägt einen Skill vor“ (oder wie viele er vorschlägt). Jede Zeile nennt **Neuer Skill:** oder **Wechseln zu** und den Namen, wie lange es her ist, aus welcher Unterhaltung er stammt (zum Öffnen anklicken) und „hat Warnungen“, falls er welche hat. **Prüfung** öffnet dieselbe Karte in einem Fenster;
- der [Posteingang](/inbox), als „Schlägt einen neuen Skill vor: …“ oder „Schlägt eine Änderung am Skill … vor“. **Öffnen** führt dich zu seiner Unterhaltung, in der die Karte ist. Siehe [Posteingang und Benachrichtigungen](/guide/inbox).

### Limits

- Ein Vorschlag darf höchstens 20.000 Zeichen enthalten. Längere Anleitungen werden abgelehnt, und der Agent wird gebeten, sich auf die wichtigsten Schritte zu beschränken.
- Ein neuer Skill braucht einen Namen, der nicht schon vergeben ist. Der Name besteht aus kurzen kleingeschriebenen Wörtern mit Bindestrichen, etwa release-notes.
- Höchstens fünf Vorschläge aus einer Unterhaltung warten gleichzeitig auf dich.
- Wenn der Agent denselben Skill noch einmal vorschlägt, bevor du antwortest, ersetzt der neuere Vorschlag den älteren, der dann **Ersetzt** zeigt.
- Wurde ein Skill mit diesem Namen gespeichert oder der Skill geändert, nachdem der Vorschlag gemacht wurde, schlägt das Genehmigen mit einer Meldung fehl. Verwirf ihn und bitte den Agenten erneut.
- Agenten können nur Skills in der Bibliothek der App und die eigenen Skills eines Projekts verbessern. Die eigenen Skills von Claude Code und Codex werden auf diese Weise nicht geändert: Ändere sie in [Einstellungen → Skills](/settings?s=skills).
- Beantwortete Vorschläge bleiben in alten Unterhaltungen ein halbes Jahr auf ihren Karten.

## Skills, die zu einer neuen Sitzung passen

Wenn eine Sitzung mit einer Nachricht beginnt, erfährt ihr Agent auch, welche Skills zu dieser Nachricht passen, falls einer eindeutig passt: bis zu drei, jeweils mit ihrem Zweck. Der Agent lädt den passenden, bevor er anfängt, oder macht weiter, wenn keiner passt. Er erfährt das einmal, mit deiner ersten Nachricht, nicht mit jeder Nachricht (bei Custom in den Anweisungen, mit denen er arbeitet).

Jedem Agenten wird gesagt, wie er einen Skill lädt:

- **Claude Code**: mit seinem Skill-Tool.
- **Codex und andere Agenten**: indem sie seine SKILL.md lesen.
- **Custom**: mit seinem Skill-Tool, das einen Skill auch anhand der Arbeit finden kann, in wenigen Worten.

Die Skills werden so gefunden, wie Memory Notizen findet (siehe [Womit ein Agent startet](/guide/memory#what-an-agent-starts-with)):

- **Nach ihren Wörtern**: Der Name eines Skills zählt am meisten, dann seine Schlüsselwörter und sein Zweck.
- **Nach ihrer Bedeutung**, wenn die Bedeutungssuche in [Einstellungen → Memory](/settings?s=memory&find=Search%20by%20meaning) eingeschaltet ist: Eine Anfrage in anderen Worten oder in einer anderen Sprache findet trotzdem ihren Skill.

Nur eindeutige Treffer zählen:

- Nach Wörtern mindestens zwei deiner Wörter und deutlich vor den übrigen.
- Nach Bedeutung allein der nächste Skill, wenn er ähnlich genug ist und sich wie eine Notiz von den anderen Skills abhebt.
- Solange die Bedeutungssuche eingeschaltet ist, reichen gemeinsame Wörter mit einem Skill allein nicht aus: Er muss sich auch durch seine Bedeutung abheben.
- Häufige Wörter einer Anfrage, etwa „Hilfe“, „brauchen“ oder „nach“, zählen nicht für einen Treffer.
- Smalltalk, kurze Antworten und Anfragen, zu denen kein Skill passt, bekommen keinen.

Du findest die Funktion im Menü **⋯** von [Einstellungen → Skills](/settings?s=skills&find=Suggest%20skills%20that%20fit): **Passende Skills vorschlagen**, mit Häkchen, solange sie eingeschaltet ist. Sie ist eingeschaltet, solange du sie nicht ausschaltest. Sie gilt nicht für eine Sitzung, die weiterläuft, und nicht für Ausführungen einer App.

## Skills anhand von Schlüsselwörtern einbinden

Manche Modelle laden einen Skill nur selten von selbst. Für sie kann Custom einen Skill einbinden, wenn deine Nachricht seine Schlüsselwörter enthält: Der Text des Skills wird mit deiner Nachricht mitgeschickt, und der Agent befolgt ihn, wo er passt.

Du findest die Option im Menü **⋯** unter [Einstellungen → Skills](/settings?s=skills&find=Bring%20skills%20in%20by%20keywords): **Skills anhand von Schlüsselwörtern einbinden**, mit einem Häkchen, solange sie eingeschaltet ist. Sie ist eingeschaltet, solange du sie nicht ausschaltest. Sie betrifft nur Custom; Claude Code und Codex laden Skills selbst. Ist sie ausgeschaltet, sieht Custom weiterhin seine Liste der Skills und lädt einen, wenn eine Aufgabe passt.

Wenn Schlüsselwörter einen Skill einbinden, erscheint in der Unterhaltung unter deiner Nachricht eine Pill: **Skill Forschung wird verwendet**, „eingebunden durch „research“ in deiner Nachricht“. Klicke darauf, um den Skill zu lesen.

### So passen Schlüsselwörter

```mermaid
flowchart TD
  A[Du sendest eine Nachricht] --> B{Vier Wörter oder mehr?}
  B -- nein --> N[Es wird kein Skill eingebunden]
  B -- ja --> C{Enthält sie Schlüsselwörter eines Skills?}
  C -- nein --> N
  C -- ja --> D[Bis zu zwei Skills werden eingebunden, zuerst die mit den meisten Schlüsselwörtern]
  D --> E[Sie bleiben für diese Nachricht und die nächsten zwei]
```

- Ein Schlüsselwort passt auf ganze Wörter, unabhängig von Groß- und Kleinschreibung: „research“ passt nicht auf „researchers“.
- Ein Schlüsselwort mit * am Ende passt auch auf längere Wörter: „renovat*“ passt auf renovate und renovation; „debug*“ passt auf debugging.
- Nachrichten mit weniger als vier Wörtern binden nichts ein, daher lädt „ok, go on“ nie einen Skill.
- Es werden höchstens zwei Skills gleichzeitig eingebunden: Zuerst kommen die mit den meisten Schlüsselwörtern in deiner Nachricht.
- Ein eingebundener Skill bleibt für diese Nachricht und die nächsten zwei, sodass ein Vorgehen wie erst nachfragen oder recherchieren über mehrere Runden laufen kann. Die Skills einer neueren Nachricht ersetzen ältere.
- Ein langer Skill wird gekürzt, damit er in das passt, was das Modell aufnehmen kann; der Agent wird angewiesen, den Rest selbst zu laden.

Zu den eingebauten Skills mit Schlüsselwörtern gehören:

- **app-builder**: „make a template“, „make an app“, „automate“ …
- **clarify-first**: „plan a trip“, „business plan“, „renovat*“ …
- **clean-up**: „clean up after“, „leftover files“ …
- **decisions-log**: „while I'm away“, „overnight“ …
- **evidence-before-done**: „double-check“, „verify“ …
- **research**: „research“, „find sources“, „literature review“ …
- **troubleshooting**: „not working“, „keeps crashing“, „debug*“ …
- **writing**: „draft a“, „proofread“, „cover letter“ …

Die meisten anderen haben ebenfalls ein paar, und die Dokument-Skills haben keine: Custom lädt sie, wenn eine Aufgabe passt. Die Schlüsselwörter eines Skills siehst du, wenn du ihn öffnest.

### Einem Skill Schlüsselwörter geben

Die Schlüsselwörter eines Skills stehen als Liste in den Zeilen am Anfang seiner SKILL.md, zum Beispiel `triggers: [weekly report, status update, standup]`. Ein Agent kann bei einem neuen Skill bis zu 12 Schlüsselwörter vorschlagen, jeweils 3 bis 40 Zeichen lang. Custom berücksichtigt auch Schlüsselwörter in Skills deiner eigenen Ordner und in denen eines Projekts, da es auch diese liest.

## Eigene Skills von Claude Code und Codex

Claude Code und Codex lesen Skills auch aus eigenen Ordnern: deinen, die sie in jedem Ordner lesen, und denen eines Projekts, die sie nur dort lesen. Sie erscheinen auf der Seite „Skills“ unter **Claude Code's own** und **Codex's own** (der Filter **Claude Code und Codex** zeigt nur sie). Jede Zeile gibt an, woher der Skill stammt:

- **diesen Ordner**: die eigenen Skills eines Projektordners, im Tab „Skills“ dieses Projekts.
- **Dieses Repository**: Codex-Skills, die mit dem Repository kommen.
- **Alle Ordner**: deine eigenen Skills, für jeden Ordner.
- **ein Plugin**: Skills, die mit einem der eigenen Plugins des Agenten kommen (siehe [Eigene Plugins von Claude Code und Codex](/guide/plugins#claude-codes-and-codexs-own-plugins)).
- **Darin eingebaut**: Skills, die mit Codex kommen.
- **Von einem Administrator festgelegt**: Skills, die ein Administrator für Codex eingerichtet hat.

Bei Claude Code listen die Einstellungen → Skills deine Skills auf (in `~/.claude/skills`); bei Codex das, was Codex selbst für jeden Ordner meldet. Der Tab **Skills** eines Projekts listet auch die des Projektordners auf, mit Schaltern nur für dieses Projekt. Konnten einige nicht gelesen werden (Codex antwortet nicht, eine Skill-Datei ist nicht lesbar), steht darunter eine Zeile dazu.

Schreibe einen mit **Neuer Skill** und wähle unter **Verfügbar für** **Claude Code** oder **Codex** (siehe [Eigenen Skill schreiben](#write-a-skill-of-your-own)). Öffne einen, um ihn zu lesen; **Veränderung** öffnet seine SKILL.md in einem Editor: Ändere sie, klicke auf **Speichern** und dann auf **Fertig**. **Ordner unter „Dateien“ öffnen** zeigt den Ordner des Skills mit allen weiteren Dateien darin.

## Einen Agenten fragen

- „Welche Skills aus der Bibliothek haben Agenten verwendet, und wie oft?“
- „Zeig mir die Skill-Vorschläge, die auf mich warten, und was jeder davon ändern würde.“
- „Schalte den E-Mail-Skill für alle Agenten aus.“
- „Schreib einen Skill für alle Agenten dazu, wie wir Rechnungen prüfen, anhand dieser drei Beispiele.“
- „Erstelle meine eigene Version des Forschungs-Skills, die immer Seitenzahlen angibt.“
- „Entferne meinen Skill invoice-checks“ oder „Hol den Skill zurück, den ich gestern entfernt habe.“
- „Kopiere die Skills, die ich in anderen Agenten erstellt habe, in meine eigenen Skills, und liste sie mir vorher auf.“
- „Schalte das Einbinden von Skills anhand von Schlüsselwörtern für Custom aus.“
- „Hör auf, zu Beginn neuer Sitzungen Skills vorzuschlagen.“
- „Schalte in meinem Projekt Shop-Website den Deploy-Skill von Claude Code aus und den Docker-Skill nur dort ein.“
