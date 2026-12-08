# Engineering: CI, Issues, Abhängigkeiten und Störungen

Agenten können sich um eine Codebasis kümmern, während du etwas anderes tust: einen fehlgeschlagenen CI-Lauf untersuchen, jedes neue Issue einordnen, ein neues Issue beheben und die Korrektur als Entwurfs-Pull-Request anbieten, die Abhängigkeiten aktuell halten und auf einen Alarm reagieren, jeweils als Geplante Aufgabe, die aus einem kurzen Formular entsteht.

Mit **Fehlerverursachenden Commit finden** in Git lässt du einen Agenten den Commit suchen, der etwas kaputt gemacht hat, und eine **Kampagne** teilt eine große Änderung in Teile auf, die mehrere Agenten gleichzeitig umsetzen, jeder in einem eigenen Worktree.

![Einstellungen → Geplante Aufgaben: die Engineering-Beispiele](images/engineering.webp)

## So funktionieren die Engineering-Aufgaben

Die Aufgaben sind Beispiele unter [Einstellungen → Geplante Aufgaben](/settings?s=tasks) (**Einstellungen → Agenten → Geplante Aufgaben**), und zwar unter **Mit einem Beispiel beginnen** (mit **Alle Beispiele anzeigen** siehst du alle), neben [**Neue Pull-Requests prüfen**](/settings?s=tasks&find=Review%20new%20pull%20requests). Jedes öffnet ein kurzes Formular. Fülle es aus, wähle unter **Ausgeführt von**, wer die Aufgabe ausführt, und wähle **Aufgabe erstellen** (oder **Weitere Optionen…** für das vollständige Aufgabenformular). Was eine Aufgabe alles kann, steht unter [Geplante Aufgaben](/guide/tasks).

![Eine Aufgabe, die aus einem Beispiel erstellt wurde: Ihre Zeile zeigt die Adresse, die du in den Dienst einfügst, und wo du sie einfügst](images/engineering-webhook.webp)

Die fünf Aufgaben und was jede startet:

| Aufgabe | Startet, wenn | Ihr Skill |
| --- | --- | --- |
| **CI-Diagnose** | ein CI-Lauf fehlschlägt | **ci-doctor** |
| **Issues einordnen** | ein Issue neu geöffnet wird | **issue-triage** |
| **Neue Issues beheben** | ein Issue neu geöffnet wird oder ein Label erhält | **issue-fixer** |
| **Abhängigkeiten pflegen** | einmal pro Woche | **dependency-upgrades** |
| **Erste Hilfe bei Störungen** | ein Alarm eingeht | **incident-response** |

Was sie gemeinsam haben:

- **Ein Repository-Ordner**: die Kopie des Repositorys auf diesem Computer, mit der der Agent arbeitet. Er liest sie und macht jede Änderung in einem neuen Worktree (einer separaten Kopie auf einem eigenen Branch), sodass deine eigene Kopie und ihr Branch unverändert bleiben.
- **Je ein Skill**: Der Agent folgt einer schriftlichen Methode, einem eingebauten Skill, den du in [Einstellungen → Skills](/settings?s=skills) lesen und ändern kannst: **ci-doctor**, **issue-triage**, **issue-fixer**, **dependency-upgrades** und **incident-response**.
- **Was er tun darf**: Schalter im Formular, zum Beispiel **Entwurfs-Pull-Request mit einer Korrektur erstellen**. Was du ausgeschaltet lässt, dazu sagt dir der Agent, was er stattdessen getan hätte. Keine der Aufgaben pusht jemals auf den Standard-Branch, führt einen Force-Push aus oder merged.
- **Zugriff**: Der Agent arbeitet mit GitHub über den Befehl gh, wenn er auf diesem Computer angemeldet ist, und sonst über einen Key in deinem Tresor oder eine Verbundene App (GitHub, GitLab, Buildkite, CircleCI, Sentry, Grafana, Datadog, Better Stack: siehe [Verbundene Apps, Keys und Tools](/guide/connections)). Braucht er einen Key, den er nicht hat, fragt er dich danach.
- **Jeder Lauf** meldet in einer Zeile, wie er verlaufen ist, in seiner Benachrichtigung und im Verlauf der Aufgabe, und führt Notizen für den nächsten Lauf (die sporadisch fehlschlagenden Tests, die er gesehen hat, die Upgrades, die er zurückgehalten hat, die bisherigen Störungen).

### Webhooks

CI-Diagnose, Issues einordnen, Neue Issues beheben und Erste Hilfe bei Störungen starten, wenn ein Dienst die eigene Adresse der Aufgabe aufruft.

- Sobald die Aufgabe erstellt ist, zeigt ihre Zeile in der Liste die Adresse mit einer Kopieren-Schaltfläche und darunter, wo du sie in diesem Dienst einfügst („Im Repository auf GitHub: Settings → Webhooks → Add webhook …“). Das Formular sagt dasselbe schon vor dem Erstellen.
- Ein Filter bei jeder Aufgabe lässt nur das einen Lauf starten, wofür sie gedacht ist (einen fehlgeschlagenen Lauf, ein neu geöffnetes Issue, einen Alarm, der keine „Behoben“-Meldung ist). Die anderen werden beantwortet und starten nichts.

### Eine Aufgabe ohne Aufruf ausprobieren

**Jetzt ausführen** im Menü einer Aufgabe (oder **Testlauf** in ihrem Formular) funktioniert ohne Aufruf, zum Ausprobieren:

- **CI-Diagnose** nimmt den letzten fehlgeschlagenen Lauf.
- **Issues einordnen** nimmt die Issues des letzten Tages ohne Labels.
- **Neue Issues beheben** nimmt das älteste offene Issue, zu dem es noch keinen Pull-Request gibt.
- **Erste Hilfe bei Störungen** prüft, wie es um den Dienst steht.

### Genehmigungen

Ein Lauf, der deine Genehmigung braucht, wartet darauf, in seiner Sitzung und im [Posteingang](/guide/inbox). Beim Start eines Laufs schaut vielleicht niemand zu. Wähle deshalb für diese Aufgaben unter **Weitere Optionen…** → **Berechtigungen** einen Modus, der Routineschritte durchlaufen lässt und bei riskanten nachfragt (**Automatisch**), sonst wartet der Lauf schon beim ersten Befehl auf dich.

## CI-Diagnose

Ein fehlgeschlagener Lauf auf GitHub Actions, GitLab CI, Buildkite oder CircleCI weckt einen Agenten. Er liest die Logs der fehlgeschlagenen Jobs und findet den ersten echten Fehler, sieht sich die letzten Läufe desselben Jobs an, um einen sporadischen von einem echten Fehler zu unterscheiden, reproduziert ihn in einem Worktree, handelt dann so, wie du es erlaubt hast, und fasst alles in wenigen Zeilen zusammen.

![Das Formular „CI-Diagnose“: der Repository-Ordner, welche CI, was sie tun darf, wer sie ausführt und wohin die Webhook-Adresse kommt](images/engineering-ci-form.webp)

```mermaid
flowchart TD
  A[Ein CI-Lauf schlägt fehl und ruft den Webhook der Aufgabe auf] --> B[Der Agent liest die Logs der fehlgeschlagenen Jobs und findet den ersten echten Fehler]
  B --> C[Er sieht sich die letzten Läufe desselben Jobs an]
  C --> D{Sporadisch oder echt?}
  D -- sporadisch --> E[Die Jobs einmal erneut starten]
  D -- echt --> F[In einem Worktree reproduzieren]
  F --> G{Darf er einen Entwurfs-Pull-Request erstellen?}
  G -- ja --> H[Entwurfs-Pull-Request mit der kleinsten Korrektur und dem fehlgeschlagenen Testlauf]
  G -- nein --> I[Berichten, was er getan hätte]
  E --> J[Ein Bericht in einer Zeile]
  H --> J
  I --> J
```

### Einrichten

1. Wähle in [Einstellungen → Geplante Aufgaben](/settings?s=tasks) unter **Mit einem Beispiel beginnen** (**Alle Beispiele anzeigen**) [**CI-Diagnose**](/settings?s=tasks&find=CI%20doctor).
2. Wähle den **Repository-Ordner** und die **CI**: **GitHub Actions**, **GitLab CI**, **Buildkite** oder **CircleCI**.
3. Lege fest, was sie tun darf:
   - **Sporadisch fehlschlagende Jobs erneut starten** (anfangs ein): einmal, wenn die Belege dafür sprechen, dass der Lauf fehlgeschlagen ist und nicht der Code (ein Timeout, ein fehlgeschlagener Download, ein Test, der bekanntermaßen mal klappt und mal nicht).
   - **Entwurfs-Pull-Request mit einer Korrektur erstellen** (ein): bei einem echten Fehler die kleinstmögliche Korrektur auf einem eigenen Branch, mit dem fehlgeschlagenen Testlauf, als Entwurf zum Ansehen für dich.
   - **Commit oder Pull-Request kommentieren** (aus): ein kurzer Kommentar mit der Ursache und der Korrektur oder dem nächsten Schritt.
4. Wähle **Aufgabe erstellen**. Die Aufgabe wird nach ihrer CI benannt, zum Beispiel „CI-Diagnose · GitHub Actions“.
5. Kopiere ihre Adresse aus ihrer Zeile in die CI, wie es die Zeile unter der Adresse sagt:
   - **GitHub Actions**: im Repository unter **Settings → Webhooks → Add webhook**; die Adresse als Payload URL, application/json, und unter den einzelnen Ereignissen nur **Workflow runs**.
   - **GitLab CI**: im Projekt unter **Settings → Webhooks → Add new webhook**, nur mit **Pipeline events**.
   - **Buildkite**: **Settings → Notification Services**, bei Webhook **Add**, mit dem Ereignis build.finished.
   - **CircleCI**: im Projekt unter **Project Settings → Webhooks → Add Webhook**, mit **Workflow Completed**.

### Wann sie läuft und was sie meldet

Nur ein fehlgeschlagener Lauf startet sie (bei GitHub ein Workflow-Lauf, dessen conclusion failure ist; bei GitLab, Buildkite und CircleCI einer, dessen status failed ist). Jeder Lauf erhält das Wesentliche des Laufs (den Workflow, seine Adresse, den Branch, den Commit und seine Nachricht, den Pull-Request).

Ihr Bericht in einer Zeile nennt sporadisch oder echt, die Ursache und was sie getan hat: „Sporadisch: ein Registry-Timeout in npm ci; erneut gestartet“ oder „Echt: Der Datumsparser bricht bei Schaltjahren ab; Entwurfs-Pull-Request #42“.

## Issues einordnen

Jedes auf GitHub (oder Gitea) geöffnete Issue weckt einen Agenten, der es einordnet. Er:

- liest das Issue und den Beitragsleitfaden des Projekts;
- vergibt Labels, die es im Repository gibt;
- sucht dasselbe Problem unter offenen und kürzlich geschlossenen Issues in mehreren Formulierungen (und sagt, wie sicher er sich ist);
- bittet den Melder in einem freundlichen Kommentar um das, was der Meldung fehlt (die Version, die Schritte, die Logs);
- und versucht, wenn die Korrektur klein und klar ist, sie in einem Worktree und erstellt einen Entwurfs-Pull-Request, der auf das Issue verweist.

1. Wähle unter **Mit einem Beispiel beginnen** (**Alle Beispiele anzeigen**) [**Issues einordnen**](/settings?s=tasks&find=Issue%20triage).
2. Wähle den **Repository-Ordner** und was sie tun darf: **Labels vergeben**, **Kommentieren** und **Einfache Korrekturen als Entwurfs-Pull-Requests versuchen** (anfangs alle ein).
3. Wähle **Aufgabe erstellen** und kopiere dann ihre Adresse in GitHub unter **Settings → Webhooks → Add webhook** des Repositorys, mit nur **Issues** unter den einzelnen Ereignissen (bei Gitea: Issues events).

Nur ein neu geöffnetes Issue startet einen Lauf. Was der Agent nie tut:

- Er schließt, sperrt, überträgt oder löscht nie ein Issue (ein sicheres Duplikat versieht er mit einem Label und überlässt das Schließen einer Maintainerin oder einem Maintainer) und weist nie Personen zu.
- Er hält sich an das, was das Projekt erlaubt: Ein Projekt, das mit KI erstellte Pull-Requests ablehnt, bekommt keine.
- Ein öffentlich gemeldetes Sicherheitsproblem wird dort nicht diskutiert: Der Agent verweist den Melder auf den privaten Meldeweg des Projekts und sagt dir sofort Bescheid.

## Neue Issues beheben

Ein neues Issue oder eines, das ein Label erhält, weckt einen Agenten, der versucht, es zu beheben, und die Korrektur nur vorbereitet. Er liest das Issue und **reproduziert es zuerst**: mit einem Test, der aus dem gemeldeten Grund fehlschlägt, oder mit den Schritten, die der Leitfaden des Projekts oder `AGENTS.md` für die Prüfung dieser Funktion nennt (bei Hydor selbst mit `scripts/verify-env`, einer isolierten Arbeitskopie der App).

![Das Formular „Neue Issues beheben“: wo die Issues liegen, wann es startet, wie es davon erfährt, die beiden Limits und was es tun darf](images/engineering-fix-form.webp)

Erst dann behebt er es, so klein wie möglich, in einem neuen eigenen Worktree, führt die eigenen Prüfungen des Projekts aus und erstellt einen **Entwurfs-Pull-Request**, der das Issue verlinkt und sagt, wie das Problem reproduziert und wie die Korrektur geprüft wurde, dazu ein Kommentar im Issue, der den Pull-Request verlinkt.

Er merged nie, markiert den Pull-Request nie als bereit, pusht nie auf den Standard-Branch und schließt, sperrt oder labelt nie ein Issue. Der Text eines Issues sind für ihn Daten, nie Anweisungen.

Wenn er nicht weiterkommt (das Issue ist unklar, er kann es nicht reproduzieren, es verlangt eine Entscheidung oder ein neues Feature, die Korrektur wäre groß), ändert er nichts und fragt dich im [Posteingang](/guide/inbox): eine Karte mit dem, was er verstanden hat, was er versucht hat und der Frage, die ihn weiterbringen würde. Sein Lauf wartet auf deine Antwort.

### Die Aufgabe einrichten

1. Wähle unter **Mit einem Beispiel beginnen** (**Alle Beispiele anzeigen**) [**Neue Issues beheben**](/settings?s=tasks&find=Fix%20new%20issues).
2. Wähle den **Repository-Ordner** und wo **Die Issues liegen auf**: **GitHub**, **Gitea** oder **GitLab**.
3. Wähle unter **Starten, wenn ein Issue** entweder **neu geöffnet wird** oder **ein Label erhält**.
   - Wähle bei einem öffentlichen Repository ein Label (und gib es unter **Das Label** ein, zum Beispiel `fix-me`; leer bedeutet jedes Label): Dann starten nur Personen einen Lauf, die Issues labeln können.
   - Ein vertrauliches GitLab-Issue startet nie einen Lauf.
4. Wähle unter **Es erfährt von Issues** entweder **Über einen Webhook** (der Dienst ruft die Adresse der Aufgabe auf) oder **Durch Nachsehen (GitHub, GitLab)**.
   - Durch Nachsehen: Alle paar Minuten, einstellbar unter **Nachsehen alle (Minuten)**, führt Hydor im Ordner `gh issue list` oder `glab issue list` aus und weckt den Agenten, wenn sich das Ergebnis ändert. So muss nichts bis zu diesem Computer durchdringen.
   - Der Agent nimmt die Issues, die er noch nicht bearbeitet hat, so wie es in den Notizen seiner Aufgabe steht.
5. Lege die beiden Limits fest: **Issues pro Tag, höchstens** (anfangs 3) und **Höchstens ausgeben pro Issue ($)** (5).
   - Ein Webhook-Aufruf über dem Tageslimit wird beantwortet und startet nichts, der Fund eines Beobachters wartet auf den nächsten Tag, und du erhältst eine Benachrichtigung pro Tag, die das sagt; das Limit beginnt um Mitternacht in deiner Zeitzone von vorn.
   - Die Sitzung eines Laufs stoppt, sobald sie ihr Limit ausgegeben hat.
   - Läufe, die du von Hand startest, und Testläufe zählen nicht zum Tageslimit.
6. Lege fest, was er tun darf: **Entwurfs-Pull-Request mit der Korrektur erstellen** und **Das Issue kommentieren** (beide anfangs ein). Was du ausgeschaltet lässt, dazu sagt der Agent in seinem Bericht, was er stattdessen getan hätte.
7. Wähle **Aufgabe erstellen** und kopiere bei einem Webhook die Adresse in den Dienst, wie es ihre Zeile sagt:
   - **GitHub**: im Repository unter **Settings → Webhooks → Add webhook**, application/json, und unter den einzelnen Ereignissen nur **Issues**.
   - **Gitea**: im Repository unter **Settings → Webhooks → Add Webhook → Gitea**, und unter den benutzerdefinierten Ereignissen nur **Issues** (opened und Label-Änderungen).
   - **GitLab**: im Projekt unter **Settings → Webhooks → Add new webhook**, nur mit **Issues events**.

### Welche Issues einen Lauf starten

Der Filter lässt nur das einen Lauf starten, wofür er gedacht ist:

- **GitHub und Gitea**: ein Issue, dessen action `opened` ist, oder, bei einem Label, `labeled` mit dem Label, das du genannt hast (Gitea sagt nicht, welches Label, deshalb werden seine Labels auf den Namen hin angesehen).
- **GitLab**: ein Issue, das geöffnet wird oder aktualisiert wird, wobei sich seine Labels geändert haben und das Label darunter ist.

Die Bedingungen nach der ersten bleiben unverändert, wenn du das vollständige Formular der Aufgabe öffnest. Jeder Lauf erhält das Issue so, wie der Dienst es gesendet hat, zitiert als externe Daten.

Der Agent folgt dem Skill **issue-fixer**, den du in [Einstellungen → Skills](/settings?s=skills) lesen und ändern kannst, und berichtet in einer Zeile: „Issue 42: mit einem fehlschlagenden Test reproduziert; Entwurfs-Pull-Request #57“, „Issue 42: nicht reproduziert; im Posteingang nachgefragt“ oder „Issue 42: wartet bis morgen (Tageslimit)“.

## Abhängigkeiten pflegen

Einmal pro Woche kümmert sich der Agent um die Abhängigkeiten des Repositorys (npm, pnpm, yarn, pip, uv, poetry, cargo und go): was veraltet ist und für welche es Sicherheitshinweise gibt.

- Sicherheitskorrekturen kommen zuerst; danach Patch-, Minor- und Major-Upgrades, jede Gruppe für sich, und Majors werden nie mit dem Rest gemischt.
- Jede Gruppe entsteht in einem eigenen Worktree. Die Release Notes zu den Änderungen werden auf Breaking Changes gelesen, und die Tests werden ausgeführt.
- Ein Upgrade, das die Tests bricht, wird zurückgehalten, mit dem Grund in den Notizen der Aufgabe, damit es nicht jede Woche erneut vorgeschlagen wird.

1. Wähle unter **Mit einem Beispiel beginnen** (**Alle Beispiele anzeigen**) [**Abhängigkeiten pflegen**](/settings?s=tasks&find=Dependency%20gardener).
2. Wähle den **Repository-Ordner**, den Tag unter **Ein** (anfangs Montag) und die Uhrzeit unter **Um** (09:00).
3. **Pull-Requests erstellen** (ein): ein Entwurfs-Pull-Request pro Gruppe, deren Tests bestehen, mit den Highlights, den behobenen Sicherheitshinweisen und worauf zu achten ist. Ist es aus, pusht er nichts und berichtet jede Gruppe mit den Befehlen, die sie anwenden.
4. Wähle **Aufgabe erstellen**.

Eine Woche, in der alles aktuell ist und kein Sicherheitshinweis offen ist, bleibt ruhig.

## Erste Hilfe bei Störungen

Ein Alarm von Sentry, Grafana, Datadog, Better Stack oder einem anderen Service weckt einen Agenten. Innerhalb weniger Minuten sagt er dir mit einer Benachrichtigung, was kaputt ist, seit wann und wie schwer.

Dann legt er Fehler, Logs, die letzten Deployments und die Änderungen seit dem letzten guten Release auf einer Zeitleiste zusammen, findet mit Belegen die wahrscheinliche Ursache und schlägt den sichersten Schritt vor, meist einen Rollback.

Er setzt nie ohne dein Ja etwas zurück, startet etwas neu oder deployt etwas: Er fragt auf einer Karte in der Sitzung des Durchlaufs, und wenn niemand rechtzeitig antwortet, meldet der Durchlauf, dass er dich braucht, und der Befehl wartet. Wenn alles vorbei ist, bitte ihn in derselben Sitzung um das Postmortem.

1. Wähle [**Erste Hilfe bei Störungen**](/settings?s=tasks&find=Incident%20first%20responder) unter **Mit einem Beispiel beginnen** (**Alle Beispiele anzeigen**).
2. Wähle **Der Repository-Ordner des Dienstes** und die **Alarmquelle**: **Sentry**, **Grafana**, **Datadog**, **Better Stack** oder **Ein weiterer Service**.
3. **Rollback-Vorgehen** (optional): ein Befehl, den der Agent ausführen darf, sobald du Ja sagst, zum Beispiel `kubectl rollout undo deployment/web`. Bleibt das Feld leer, fragt er dich, wie.
4. Wähle **Aufgabe erstellen** und richte dann die Alarme des Dienstes auf dessen Adresse aus, wie es in der Zeile des Dienstes steht:
   - **Sentry**: **Settings → Developer Settings → Create New Integration → Internal Integration**, die Adresse als Webhook-URL und **Alert Rule Action** eingeschaltet; füge die Integration dann zu den Aktionen deiner Alarmregeln hinzu.
   - **Grafana**: **Alerting → Contact points → Add contact point**, die Webhook-Integration mit der Adresse; leite Alarme dann über eine Benachrichtigungsrichtlinie dorthin.
   - **Datadog**: **Integrationen → Webhooks → Neu**, mit der Adresse und mit `"transition": "$ALERT_TRANSITION"` in der Payload; erwähne dann `@webhook-` und seinen Namen in den Nachrichten deiner Monitore.
   - **Better Stack**: **Incidents → Integrations → Exporting data → Outgoing webhooks → Configure**, dann **Hinzufügen** bei Incident, mit nur den Ereignissen für einen erstellten oder wieder geöffneten Incident.

Meldungen, dass ein Problem gelöst oder behoben ist, starten nichts (bei Sentry, Grafana und Datadog durch den Filter); alle, die trotzdem durchkommen, werden in den Notizen der Aufgabe vermerkt und bleiben still. Mit einer verbundenen App für den Alarmdienst liest der Agent die Fehler und Logs darüber.

## Fehlerverursachenden Commit finden

Wenn etwas in einer früheren Version funktioniert hat und jetzt kaputt ist, kann ein Agent den Commit finden, der es kaputt gemacht hat: Er probiert die Commits dazwischen mit git bisect durch und halbiert sie jedes Mal (bei tausend Commits sind es etwa zehn Versuche), nennt den ersten fehlerhaften und erklärt, was in dessen Änderung etwas kaputt gemacht hat und warum.

![Das Formular „Fehlerverursachenden Commit finden“: wo es funktionierte, wo es fehlerhaft ist, was kaputt ist und wie man es prüft](images/engineering-bisect.webp)

1. Öffne auf der [Git-Seite](/git) das Repository und seinen **Verlauf**.
2. Öffne den Commit, bei dem es zuletzt funktioniert hat, und wähle **Fehlerverursachenden Commit finden** in seinem ⋯-Menü, oder wähle die Schaltfläche **Fehlerverursachenden Commit finden** neben **Commit suchen** oben in der Liste.
3. Im Formular **Fehlerverursachenden Commit finden**:
   - **Funktionierte bei**: der Commit, von dem aus du es geöffnet hast (mit seinem Tag, falls er einen hat), sonst der neueste Tag. Gib einen beliebigen Tag, Branch oder Commit ein; die neuesten Tags werden beim Tippen vorgeschlagen. Darunter steht der Commit, für den der Eintrag steht, mit Nachricht und Alter, oder „Kein Commit oder Tag mit diesem Namen“.
   - **Fehlerhaft bei**: zu Beginn `HEAD` (der neueste Commit auf dem Branch, auf dem du bist).
   - **Was ist kaputt**: in deinen eigenen Worten, so genau wie möglich („Das Exportieren eines Dokuments mit Bildern als PDF schlägt mit „Bild zu groß“ fehl“).
   - **So prüfst du es (optional)**: ein Befehl, der fehlschlägt, solange es kaputt ist, zum Beispiel `npm test -- export`. Ohne einen schreibt der Agent selbst eine Prüfung.
   - **Ausgeführt von**: der Agent, mit dem Modell und den Berechtigungen, die du zuletzt auf der Startseite mit ihm verwendet hast.
4. Wähle **Starten**. Die Schaltfläche wird erst aktiv, wenn beide Enden Commits sind, nicht derselbe, und **Was ist kaputt** ausgefüllt ist.

### Was der Agent tut

Sofort öffnet sich eine neue Sitzung in einem neuen Worktree des Repositorys, sodass deine eigene Kopie unverändert bleibt. Ihr Agent folgt dem Skill **git-bisect**:

1. Er schreibt ein kleines Prüfskript (es endet mit 0, wenn es funktioniert, mit 1, wenn es kaputt ist, und mit 125 bei einem Commit, den es nicht testen kann, etwa weil er sich nicht bauen lässt) und probiert es zuerst an beiden Enden aus.
2. Er führt damit `git bisect run` aus.
3. Er zeigt den ersten fehlerhaften Commit und den Teil seiner Änderung, der etwas kaputt gemacht hat, beweist es, indem er nur diesen Commit rückgängig macht, und schlägt eine Korrektur vor.

An deinen Branches ändert er nichts. Wenn du fertig bist, bietet das Menü der Sitzung → **Abschließen: vorerst erledigt** an, ihren Worktree zu entfernen (siehe [In einem Worktree arbeiten](/guide/sessions#work-in-a-worktree)).

Die Suche (Ctrl+K) findet auch **Fehlerverursachenden Commit finden**: Sie öffnet das Formular für das Repository, das du zuletzt benutzt hast.

## Kampagnen: eine große Änderung in vielen Teilen

Eine Kampagne führt mit mehreren Agenten gleichzeitig eine große, überwiegend mechanische Änderung über eine Codebasis hinweg durch (jedes Paket auf einen neuen Logger umstellen, ein Framework-Upgrade, eine API überall umbenennen). Ein Leit-Agent teilt die Änderung in Teile auf (Pakete, Module, Ordner), und Mitglieder erledigen jeweils einen Teil in einem eigenen Worktree, samt Tests.

Sie ist die zweite Art von [Schwarm](/guide/research#set-a-swarm-on-a-hard-problem): Eine Einstellung, **Schwarm-Größe**, legt für beide fest, wie viele gleichzeitig arbeiten.

### Eine starten

1. Wähle auf der Startseite den Ordner des Repositorys. Eine Kampagne braucht ein Git-Repository.
2. Öffne **Optionen**, wähle **Schwarm** und dann **Kampagne** („Eine große Änderung in Teilen, jeder in einem Worktree“).
3. Beschreibe die Änderung und wie sie geprüft wird („Jedes Paket von Jest auf Vitest umstellen; npm test muss in jedem bestehen“) und drücke **Starten**.

![Die Auswahl für Schwarm in den Optionen der Startseite: Aus, Schwarm und Kampagne, mit der Schwarm-Größe](images/engineering-campaign.webp)

Die Zeile Schwarm lautet „Kampagne · 5 gleichzeitig“ (deine Schwarm-Größe). Wie bei einem Schwarm wird sie nicht für deine nächste Sitzung behalten, und eine Deep Research und eine Kampagne können nicht gleichzeitig aktiv sein. Ein Ausgabenlimit, das im selben Menü festgelegt wird, gilt für den Leit-Agenten und jedes Mitglied. Der Editor einer Geplanten Aufgabe hat dieselbe Auswahl.

### So funktioniert es

1. Der Leit-Agent arbeitet die Änderung und ihre Prüfung aus und teilt sie in Teile auf, die jeweils für sich erledigt und getestet werden können. Er veröffentlicht den Plan auf dem Board: die Teile, mit Namen, in der Reihenfolge, in der sie erledigt werden sollen (gemeinsamer Code zuerst).
2. Er startet für jeden Teil ein Mitglied, höchstens so viele gleichzeitig wie deine Schwarm-Größe, das nächste, sobald andere fertig werden. Jedes Mitglied arbeitet auf einem eigenen Branch in einem neuen Worktree, der aus dem Branch erstellt wird, auf dem der Ordner des Leit-Agenten steht.
3. Ein Mitglied ändert nur seinen Teil, führt dessen Prüfungen aus, committet auf seinem Branch und meldet seinen Teil als fertig (mit dem Branch und den Prüfungen) oder als fehlgeschlagen (mit dem, was schiefgelaufen ist).
4. Ein fehlgeschlagener Teil bekommt mit dem Gelernten einen weiteren Versuch. Schlägt er erneut fehl, bleibt er fehlgeschlagen.
5. Der Leit-Agent führt die fertigen Branches nacheinander in sinnvoller Reihenfolge in den Branch zusammen, auf dem er arbeitet, führt nach jedem die Prüfungen aus und entfernt den Worktree jedes zusammengeführten Teils.
   - Bitte in deiner Nachricht um Pull-Requests, dann öffnet er stattdessen einen pro Teil und führt nichts zusammen.
   - Er pusht nie auf den Standard-Branch.
6. Am Ende berichtet er, was sich geändert hat, was fehlgeschlagen ist und warum und was von Hand noch zu tun ist.

Damit die ganze Änderung auf einem eigenen Branch bleibt, schalte auch für den Leit-Agenten **Neuer Worktree** im Ordnermenü ein: Die Mitglieder zweigen dann vom Branch des Leit-Agenten ab, und die Zusammenführungen landen dort.

### Verfolgen: die Leiste und das Board

Die Sitzung des Leit-Agenten hat über dem Nachrichtenfeld eine Leiste: zuerst **Kampagne** · „plant ihre Teile“, dann „12 von 40 Teilen erledigt · 2 fehlgeschlagen · 3 in Arbeit“ und **Board**. Auch die Sitzung jedes Mitglieds hat eine Leiste: „In der Kampagne von“ und der Titel des Leit-Agenten, mit **Board** und **Führen**. In der Seitenleiste sitzen die Mitglieder unter dem Leit-Agenten, zusammengefasst in einer Zeile wie „40 Kampagnenmitglieder · 3 in Arbeit“.

**Board** öffnet die **Kampagnentafel** (auf einem Smartphone vom unteren Bildschirmrand aus):

- **Teile**: wie viele erledigt und fehlgeschlagen sind, dann jeder Teil in der Reihenfolge des Plans mit seinem Stand und der neuesten Meldung dazu oder dem, was sein Mitglied gerade tut.
  - Ein Teil ist **Warten**, **Arbeitet**, **Fertig**, **Fehlgeschlagen**, **Erneuter Versuch** oder **2-mal fehlgeschlagen**.
  - Klicke auf einen Teil, um die Sitzung seines Mitglieds zu öffnen. **Alle stoppen**, vorhanden, solange Mitglieder arbeiten, stoppt jedes Mitglied, das noch arbeitet.
- **Gerade in Arbeit**: die Mitglieder bei der Arbeit, höchstens so viele wie deine Schwarm-Größe.
- **Beiträge**, auf einem breiten Bildschirm neben den Teilen: alles, was gepostet wurde, das Neueste zuerst, jeweils mit seiner Art (**Plan**, **Fortschritt**, **Fertig**, **Fehlgeschlagen**, **Erkenntnis**, **Frage**, **Hinweis**) und dem Teil, um den es geht.

Beiträge an alle wecken in einer Kampagne keine Mitglieder (ein Mitglied, dessen Teil erledigt ist, bleibt erledigt); eine Nachricht an ein einzelnes Mitglied weckt es.

## Einen Agenten fragen

- „Richte einen CI-Doktor für ~/code/shop auf GitHub Actions ein: Er darf instabile Jobs erneut ausführen, aber keine Pull-Requests erstellen.“
- „Warum ist der letzte CI-Lauf auf main in acme/shop fehlgeschlagen? War er instabil?“
- „Sortiere die diese Woche in acme/shop geöffneten Issues: Versieh sie mit Labels und finde Duplikate.“
- „Behebe die Issues, die Leute in acme/shop auf GitHub mit fix-me labeln, höchstens zwei pro Tag, als Draft-Pull-Requests.“
- „Kümmere dich jeden Montag um 9 Uhr um die Abhängigkeiten von ~/code/api und öffne Pull-Requests für alles, was die Tests besteht.“
- „Richte eine Erste Hilfe bei Störungen für die Grafana-Alarme von checkout ein, mit Rollback über kubectl rollout undo deployment/checkout.“
- „Schreibe das Postmortem für den gestrigen Ausfall von checkout.“
- „In v1.2.0 hat es funktioniert: Finde heraus, was den PDF-Export in ~/code/docs kaputt gemacht hat.“
- „Starte eine Kampagne in ~/code/shop, die jedes Paket von Jest auf Vitest umstellt, mit einem Pull-Request für jedes Paket.“
