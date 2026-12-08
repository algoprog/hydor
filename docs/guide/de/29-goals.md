# Ziele

Ein Ziel hält einen Agenten Runde für Runde bei der Arbeit, bis Prüfungen erfüllt sind, auf die ihr euch geeinigt habt. Du und der Agent legt zuerst gemeinsam fest, was „fertig“ bedeutet, und zwar als kurze Liste von Prüfungen. Danach führt die App selbst diese Prüfungen nach jeder Runde aus und entscheidet, ob die Runde dem Ziel nähergekommen ist. Wenn der Agent „fertig“ sagt, ändert das also nichts: Nur die Prüfungen können ein Ziel beenden.

Es funktioniert mit jedem Agenten (Claude Code, Codex, Custom und den anderen Agenten, die du hinzufügst), weil die App-eigene Schleife es antreibt.

![Eine Sitzung mit einem Ziel bei der Arbeit: Die Leiste über dem Nachrichtenfeld zeigt die Prüfungen, eine Regel von dir, das verbrauchte Geld und die verbrauchte Zeit sowie die Liste der behaltenen und rückgängig gemachten Runden](images/goals.webp)

## Ziel setzen

Du setzt ein Ziel über das Menü einer Sitzung oder von der Startseite aus. Der Agent entwirft dann die Prüfungen, denen du zustimmen kannst.

![Der Dialog „Ziel setzen“: das Ziel in Worten, „Wie oft es dich fragt“ und „Prüfungen entwerfen“](images/goals-set.webp)

In einer Sitzung:

1. Öffne das Menü der Sitzung (⋯) → **Ziel setzen**.
2. Beschreibe, was gilt, wenn die Arbeit erledigt ist („npm test läuft durch und die Upload-Seite verarbeitet Dateien mit 2 GB“).
3. Wähle **Wie oft es dich fragt**.
4. Drücke **Prüfungen entwerfen** (oder Strg+Enter).

Oder starte eine Sitzung direkt damit: Öffne auf der Startseite **Optionen** → **Ziel** → **Bis es fertig ist**. Deine erste Nachricht ist dann das Ziel.

Ein Ziel kann nicht gesetzt werden in:

- einer Sitzung, die eine andere Sitzung gestartet hat (ein Hydor-Subagent: Sein Menü hat kein **Ziel setzen**);
- einer Sitzung, die in VS Code oder einem Terminal läuft (setze sie zuerst in der App fort);
- einer Sitzung im Plan-Modus, in dem der Agent nichts ändert;
- einer Sitzung, die eine Kampagne, eine Deep Research oder ein Arena-Match leitet („Diese Sitzung leitet eine Kampagne: Ein Ziel funktioniert mit einem Schwarm, noch nicht mit einer Kampagne.“, und ebenso für die anderen);
- einer Sitzung, die ein eigenes `/goal` ihres Programms hat (lösche es zuerst mit `/goal clear`).

Wenn eine Sitzung, die du mit **Ziel** startest, das Ziel nicht haben kann, läuft sie als normale Sitzung weiter, und ein Hinweis nennt den Grund („Das Ziel wurde nicht gesetzt: …“).

Eine Sitzung hat jeweils ein Ziel, und ein Ziel kostet viele Durchgänge: Die Limits, auf die ihr euch unten einigt, halten es im Rahmen. Ein Ziel endet von selbst, wenn seine Sitzung archiviert wird oder durch **Von hier aus bearbeiten** ersetzt wird.

Ein Zielsymbol in der Seitenleiste zeigt, welche Sitzungen ein Ziel haben; fahre mit der Maus darüber, um die Runde und die Zahl der erfüllten Prüfungen zu sehen. Der Optionen-Chip der Sitzung selbst zeigt „Goal mode“. Wenn du ein Ziel zum ersten Mal von der Startseite aus einschaltest, erklärt ein kurzer Hinweis, was es tut und was es kostet.

## Festlegen, was „fertig“ bedeutet

Der Agent liest das Projekt und schlägt die Prüfungen, die Pfade, die er nicht ändern darf, und die Limits vor. Du siehst sie auf einer Karte, **Ist das gemeint mit „fertig“?**, über dem Nachrichtenfeld.

![Die Karte „Ist das gemeint mit „fertig“?“: die Prüfungen unter „Fertig, wenn“, was sicher aufbewahrt wird, die Limits und „Starten“, „Ändern…“ und „Nicht jetzt“](images/goals-checks.webp)

Unter **Fertig, wenn** stehen die Prüfungen, jede mit einem Etikett für ihre Art. Darunter zeigen **Sicher aufbewahrt** und **Grenzen**, was der Agent nicht ändern darf und wie weit er gehen darf.

### Die Arten von Prüfungen

| Art | Was es ist | Wann sie erfüllt ist |
| --- | --- | --- |
| **Befehl** | Ein Befehl, der durchlaufen muss („npm test“). | Der Befehl endet ohne Fehler. |
| **Gemessen** | Ein Befehl, der eine Zahl ausgibt, mit einem Zielwert: mindestens oder höchstens („Suche p95 unter 200 ms“). | Die Zahl erreicht den Zielwert. |
| **Punktzahl** | Die Auswertung des Projekts in [Experimente](/experiments) bewertet die Arbeit auf ihre eigene, versiegelte Weise. | Die Punktzahl übertrifft die Basislinie der Auswertung um den Zuwachs, auf den ihr euch einigt. |
| **Gutachter** | Ein Satz, den ein Prüfer als wahr befinden muss. | Der Prüfer sagt, dass er zutrifft, und nennt seinen Grund. |
| **Du** | Etwas, das nur du bestätigen kannst. | Du bestätigst es, wenn alles andere erfüllt ist. |

**Gemessen**: Eine Runde darf etwas hinter dem bisher besten Wert zurückliegen (um ein Zehntel davon) und zählt trotzdem.

**Gutachter**: Der Prüfer ist ein Modell, das nichts von der Arbeit gemacht hat. Er ist für das da, was kein Befehl zeigen kann, etwa „die Einstellungsseite hat einen dunklen Modus“.

- Er liest, was sich geändert hat, die Dateien oder die Ausgabe, die die Prüfung nennt (ein dort genannter Ordner zeigt seine Dateien), und sagt, ob der Satz zutrifft, mit seinem Grund.
- Wenn er es ohne eine Datei nicht beurteilen kann, sagt er, welche, die App zeigt sie ihm und fragt noch einmal. Eine Datei, die Git ignoriert, wird auf diese Weise nie gezeigt.

**Du**: Die Prüfung wartet auf dich, wenn alles andere erfüllt ist.

### Eine Punktzahl-Prüfung

Eine **Punktzahl**-Prüfung nutzt die Auswertung eines Projekts und hat deshalb eigene Regeln.

- **Der Zuwachs**: Die Punktzahl muss die Basislinie der Auswertung um mindestens den Zuwachs übertreffen, auf den ihr euch einigt („besser als die Basislinie um mindestens 0,02“). Ein Zuwachs von 0 bedeutet jeden Zuwachs, der über dem Rauschen ihrer Seeds liegt.
- **Was die Auswertung braucht**: Sie muss den Ordner der Sitzung bewerten können (ihren eigenen Ordner, einen Ordner darin oder einen Worktree desselben Repositorys) und eine Basislinie haben, die nur du auf der Seite der Auswertung misst.
- **Wenn du „Starten“ drückst**:
  - Der Zielwert wird anhand der Basislinie dieses Moments festgelegt;
  - die Dateien, die die Auswertung schützt, kommen zu den Pfaden hinzu, die der Agent nicht ändern darf.
- **Vor „Starten“ läuft nichts**, egal welche Berechtigungen die Sitzung hat (ihre Läufe können eine GPU beanspruchen). Bis dahin zeigt die Karte „Wird bewertet, sobald du startest · Basislinie 0,412“, und die erste Punktzahl, die direkt nach **Starten** ermittelt wird, ist der Ausgangspunkt.
- **Was zählt**: der Mittelwert der Punktzahl. Bei drei oder mehr Seeds auf beiden Seiten ist ein Zuwachs innerhalb des Rauschens nicht erfüllt („0,431 gegenüber 0,412: innerhalb des Rauschens von 3 Seeds“). Eine Punktzahl, die abgelehnt wird, weil sich die Dateien der Auswertung geändert haben, oder die fehlschlägt, ist nicht erfüllt.
- **Wenn sich die Auswertung ändert, während das Ziel läuft**: Wird sie erneut versiegelt oder bekommt sie eine andere Basislinie, lassen sich ihre Punktzahlen nicht mehr mit der vereinbarten vergleichen. Das Ziel hält dann an und fragt dich, und **Mit dem jetzigen Stand weitermachen** legt die Prüfung anhand der Auswertung, wie sie dann ist, neu fest.
- **Eine auswählen**: **Ändern…** und **Prüfung hinzufügen** → **Ein Score** bieten die Auswertungen des Ordners an, mit einem Link zu einer Auswertung, deren Basislinie noch nicht gemessen ist.
- **Der Abschlusstest**: Das Ziel führt nie den Abschlusstest einer Auswertung aus. Wenn das Ziel erreicht ist, sagt sein Bericht, dass die Auswertung einen hat, und verlinkt ihre Seite, auf der du ihn ausführen kannst.

### Sicher aufbewahrt und Grenzen

**Sicher aufbewahrt** zeigt die Pfade, die der Agent nicht ändern kann (die Tests, die Testdaten, die eigenen Skripte der Prüfungen), und wo er arbeitet.

**Grenzen** sind die höchste Zahl an Runden, das Geld (zu API-Preisen) und die Zeit, die er verbrauchen darf:

- Die Runden stammen aus [Rounds a goal may run](/settings?s=goals&find=Rounds%20a%20goal%20may%20run) (30, solange du es nicht änderst);
- Geld und Zeit sind offen, bis du sie festlegst.

Unter **Wie oft es dich fragt** kannst du noch ändern, wie oft er fragt. Wenn für die Ausgaben der Sitzung kein Preis vorliegt (ein Modell ohne Preis), sagt die Karte, dass das Geldlimit ihn nicht stoppen kann, und die Runden und die Zeit tun es weiterhin.

### Vor der ersten Runde gemessen

Die App misst vor jeder Runde, wo die Dinge stehen, sodass die Karte „vor 3 Min. gemessen · 3 von 5 erfüllt“ zeigt. Direkt nach dem Vorschlag tut sie das nur, wenn beides zutrifft:

- Die Berechtigungen der Sitzung erlauben dem Agenten schon, Befehle ohne Nachfrage auszuführen (das **Bypass** von Claude Code, Antigravity CLI und Grok Build, das **Voller Zugriff** von Codex und Custom);
- die Sitzung ist nicht vertraulich.

Sonst läuft noch nichts, die Karte sagt „noch nicht gemessen“ und „Die Prüfungen laufen zum ersten Mal, wenn du auf „Starten“ drückst“: Die Befehle sind der Vorschlag des Agenten, und du stimmst ihnen zuerst zu. Eine Prüfung, die nicht laufen konnte, zählt als nicht erfüllt; die Karte sagt das, und die Schaltfläche heißt **Trotzdem starten**.

### Wo die Prüfungen laufen

Die Prüfungen laufen so, wie die eigenen Befehle der Sitzung laufen würden, nie freier, mit der Umgebung, die Agenten bekommen.

| Sitzung | Wo die Prüfungen laufen |
| --- | --- |
| Vertraulich | Immer in der Sandbox der App, ohne Netzwerk. Auf einem Computer ohne Sandbox können sie gar nicht laufen („Keine Sandbox auf diesem Computer, um sie dort auszuführen“). |
| Custom im Automatik-Modus mit eingeschalteter Sandbox | In der Sandbox, auf den Ordner beschränkt. |
| Codex unterhalb von **Voller Zugriff** | In der Sandbox, auf den Ordner beschränkt und ohne Netzwerk, sofern die eigene Sandbox-Richtlinie von Codex es nicht erlaubt. |
| Jede andere | Direkt. |

### Starten, ändern oder stoppen

- **Starten**: stimmt den Prüfungen zu. Wenn alle schon erfüllt sind, ist das Ziel sofort erreicht; andernfalls beginnt Runde 1.
- **Ändern…**: macht aus den Zeilen Felder. Entferne eine Prüfung, bearbeite ihre Bezeichnung, ihren Befehl, ihren Zielwert oder ihren Satz, füge mit **Prüfung hinzufügen** eine Prüfung einer Art hinzu, bearbeite die geschützten Pfade (einen pro Zeile) und die Grenzen, dann **Starten**. **Änderungen verwerfen** stellt die Karte wieder her.
- **Nicht jetzt**: beendet das Ziel.

Wenn der Agent nach zweimaliger Aufforderung nichts vorschlägt, schlägt die App selbst eine Prüfung vor: einen Gutachter, der die Änderung an deinem Ziel misst.

## Runden: behalten oder rückgängig gemacht

In einer Runde bekommt der Agent mitgeteilt, woran er arbeiten soll:

- wo jede Prüfung steht und was die letzte Runde getan hat;
- was schon versucht und vom Startpunkt aus rückgängig gemacht wurde;
- was du von ihm verlangt hast und was er nicht ändern soll;
- dass eine Prüfung, die durch ein vorgetäuschtes Ergebnis erfüllt wird, weniger wert ist als ein ehrliches „Noch nicht“.

Er arbeitet wie bei jeder Nachricht, mit den Berechtigungen der Sitzung, und beendet seinen Zug, nachdem er der App mitgeteilt hat, was er getan hat und was noch offen ist. Deine eigenen Nachrichten kommen weiterhin zuerst: Sie sind ganz normale Züge innerhalb der Runde.

```mermaid
flowchart TD
  A[Du setzt das Ziel] --> B[Der Agent schlägt die Prüfungen vor]
  B --> C[Du stimmst mit Starten zu]
  C --> D[Eine Runde: Der Agent arbeitet]
  D --> E[Die App führt jede Prüfung aus]
  E --> F{Näher dran, und nichts kaputtgegangen?}
  F -- ja --> G[Runde behalten]
  F -- nein --> H[Runde rückgängig gemacht]
  G --> I{Sind alle Prüfungen erfüllt?}
  H --> I
  I -- nein --> J{Ein Limit erreicht?}
  J -- nein --> D
  J -- ja --> L[Am Limit gestoppt]
  I -- ja --> K[Abschlussprüfung: Befehle noch einmal, dann liest ein Prüfer die Änderung]
  K -- bestanden --> M[Ziel erreicht]
  K -- nicht bestanden --> D
```

### Wann die Prüfungen laufen

Wenn der Zug endet (und nichts mehr arbeitet, was der Agent gestartet hat, etwa ein Hydor-Subagent), führt die App jede Prüfung aus.

- Auf **einen weiterlaufenden Befehl**, etwa einen Dev-Server, wird nach dem Ende des Zugs 10 Minuten gewartet, danach laufen die Prüfungen trotzdem. Auf einen Befehl, den einer seiner Hydor-Subagents weiterlaufen ließ, wird genauso gewartet.
- **Ein Score** läuft nach den Befehlen und Zahlen über die Warteschlange der Experimente, wo er auf eine GPU warten und Stunden dauern kann: Die Leiste sagt das („Bewertung: wartet in der Warteschlange“, „Bewertung: 2 von 3 Läufen fertig“).
  - Er wartet höchstens 6 Stunden, sofern die Prüfung nichts anderes festlegt (höchstens 48), und nie über das Zeitlimit des Ziels hinaus: Läuft es ab, während auf einen Score gewartet wird, stoppt das Ziel an seinem Limit.
  - Wenn die App mittendrin neu startet, wartet sie erneut auf denselben Score, statt einen weiteren zu starten.
- **Was du zwischen den Runden in den Dateien geändert hast**, wird nie der Runde zugerechnet und nie mit ihr rückgängig gemacht.

### Behalten oder rückgängig gemacht

Eine Runde ist **Behalten**, wenn es näher ans Ziel ging und nichts kaputtgegangen ist. Sie ist **Rückgängig gemacht**, wenn:

- sie einen Pfad geändert hat, den sie nicht ändern darf;
- sie eine Regel von dir gebrochen hat (siehe [Jederzeit eingreifen](#steer-it-whenever-you-want));
- eine Prüfung, die erfüllt war, nicht mehr erfüllt ist;
- eine gemessene Zahl weit hinter ihren besten Wert zurückgefallen ist; oder
- nichts näher gekommen ist.

Eine rückgängig gemachte Runde setzt die Dateien auf den Stand zurück, den sie beim Start hatten (die bisher beste Runde, die in der Liste mit **Bisher am besten** markiert ist, außer du hast zwischen den Runden etwas geändert).

Dafür braucht es eine Sitzung, die in einem Worktree arbeitet (**Neuer Worktree** auf der Startseite); die Karte sagt dir, was du hast: „Sie arbeitet auf einem eigenen Branch“ oder „Sie arbeitet in deinem Ordner, wo eine Runde nicht rückgängig gemacht werden kann“. In deinem eigenen Ordner wird eine schlechtere Runde mit **So belassen** markiert, und der nächsten Runde wird gesagt, was schlechter wurde, damit sie es in Ordnung bringt.

### Wann die Dateien zurückgesetzt werden

Die App setzt die Dateien nur dann von selbst zurück, wenn seit dem Start der Runde niemand sonst im Ordner gearbeitet hat (eine andere Sitzung im selben Ordner, zum Beispiel ein Fork) und diese Sitzung seit dem Ende der Runde ruhig war.

```mermaid
flowchart TD
  A[Eine Runde gilt als rückgängig gemacht] --> B{Arbeitet die Sitzung in einem Worktree?}
  B -- nein --> C[Mit So belassen markiert, und die nächste Runde erfährt, was schlechter wurde]
  B -- ja --> D{Hat eine andere Sitzung im Ordner gearbeitet, oder wurde ein Commit gemacht?}
  D -- ja --> E[Nicht rückgängig gemacht: mit So belassen und dem Grund markiert, das Ziel geht weiter]
  D -- nein --> F{War die Sitzung seit dem Ende der Runde ruhig?}
  F -- nein --> G[Die Runde wird erneut geprüft, wenn die Sitzung ruhig ist]
  F -- ja --> H[Alles im Ordner wird als eigene Dateien der Runde gespeichert]
  H --> I[Die Dateien werden auf die beste Runde zurückgesetzt]
  I -- nicht abgeschlossen --> J[Das Ziel pausiert einmal und sagt das]
```

- **Bevor sie die Dateien zurücksetzt**, speichert die App alles, was im Ordner liegt, einschließlich der Ausgaben der Prüfungen und jeder Änderung von dir, als eigene Dateien der Runde. Mit **Trotzdem behalten …** bei dieser Runde kommt also alles zurück.
- **Wenn eine andere Sitzung im Ordner gearbeitet hat oder ein Commit gemacht wurde**, wird die Runde **nicht rückgängig gemacht**: Sie bleibt, mit **So belassen** und dem Grund markiert („Sie wurde nicht rückgängig gemacht: Eine andere Sitzung („…“), das Ziel geht weiter, und der nächsten Runde wird gesagt, dass die Dateien nicht zurückgesetzt wurden.
- **Wenn es deine eigene Nachricht war, die während der Prüfungen eintraf**, wird die Runde einfach erneut geprüft, sobald die Sitzung ruhig ist. Nach dreimal pausiert das Ziel: „Runde 4 konnte nicht geprüft werden: Die Sitzung hat im Ordner weitergearbeitet, während ihre Prüfungen liefen. Setze fort, um sie erneut zu prüfen.“
- **Wenn das Zurücksetzen nicht abgeschlossen wird** (es schlägt fehl, oder die App startet mittendrin neu), versucht die App es nie ein zweites Mal. Das Ziel pausiert einmal und sagt:
  - „Das Zurücksetzen der Dateien von Runde 4 wurde nicht abgeschlossen, daher sind die Dateien möglicherweise nur teilweise zurückgesetzt.“
  - „Alles, was im Ordner lag, ist gesichert: **Trotzdem behalten …** bei Runde 4 holt es zurück. **Fortsetzen** macht mit den Dateien weiter, wie sie sind.“
- **Eine Datei, die eine behaltene Runde gelöscht hat**, bleibt auch nach einem späteren Rückgängigmachen gelöscht.

### Die Leiste und die Liste der Runden

Eine Leiste über dem Nachrichtenfeld zeigt:

- das Ziel und was es gerade tut („round 7 of 12 · working“, „führt die Prüfungen aus“, „fragt dich“, „paused“);
- eine Pille für jede Prüfung: ein Häkchen, wenn sie erfüllt ist, „0.73 / 0.80“ mit einer kleinen Anzeige bei einer Zahl, einen hohlen Punkt bei einer, die noch nicht erfüllt ist, eine bernsteinfarbene Markierung bei einer, die nicht laufen konnte;
- das Geld und die Zeit im Verhältnis zu ihren Limits;
- **Runden · 3 behalten · 2 rückgängig gemacht**.

Das Letzte öffnet die Liste der Runden: was jede getan hat, was sich bewegt hat („Relevance 0.61 → 0.68“), ob sie **Behalten** oder **Rückgängig gemacht** wurde, was sie gekostet hat und wie lange sie gedauert hat. Öffne eine Runde, um zu sehen, was der Agent gemeldet hat, das Ergebnis jeder Prüfung und warum sie so endete. Die Nachrichten, die die Schleife an den Agent schickt, erscheinen in der Unterhaltung als eine ruhige Zeile, „Goal · round 5 of 12“; klicke darauf, um die Nachricht zu lesen.

### Die Karte der Runden

Dieselben Runden lassen sich auch als **Karte** ansehen: Wechsle oben auf der Karte zwischen **Liste** und **Karte** (jede Sitzung merkt sich deine Wahl auf diesem Gerät).

![Die Karte der Runden: die behaltenen Runden als eine Linie ab Start, eine rückgängig gemachte Runde darunter hängend und das Ziel am rechten Ende mit der Anzahl der erfüllten Prüfungen](images/goals-map.webp)

- Sie liest sich von links nach rechts nach Rundennummer: **Starten**, die behaltenen Runden als eine Linie verbunden, und jede Runde, die rückgängig gemacht (oder so belassen) wurde, hängt unter der Runde, von der sie ausging, an einer gestrichelten Linie.
- **Von hier aus ein anderer Weg** erscheint als zweite Linie, die von der früheren Runde abgeht.
- Die Runde in Arbeit und die **Bisher am besten** sind markiert, und am rechten Ende steht das Ziel mit der Anzahl der erfüllten Prüfungen.
- Jedes Kästchen sagt, was die Runde versucht hat, mit der Zahl, die sich am meisten bewegt hat, oder warum sie nicht behalten wurde.
- Tippe auf eine Runde, um unter der Karte zu sehen, was ihre Zeile in der Liste öffnet, einschließlich deiner Anmerkung dazu.
- Eine lange Karte scrollt seitlich innerhalb der Karte und beginnt bei der neuesten Runde.

### Der Plan zeigt auch die Runden

Der [Plan](/guide/sessions#the-plan) der Sitzung über der Unterhaltung zeigt die Runden ebenfalls: Jede beendete Runde ist ein Schritt (**Fertig**, oder **Fehlgeschlagen**, wenn sie zurückgenommen wurde), und die Runde in Arbeit ist **Arbeitet**, oder **Braucht dich**, solange das Ziel auf dich wartet. Das Ziel verwaltet diese Schritte, du kannst sie also nicht bearbeiten.

### Eine Prüfung, die nicht laufen kann

Eine Prüfung, die erfüllt war und jetzt nicht laufen kann (ein Gutachter, der nicht erreichbar ist, ein Timeout, ein fehlendes Werkzeug), gilt nicht als nicht mehr erfüllt: Sie läuft noch einmal, und wenn sie dann immer noch nicht laufen kann, pausiert das Ziel („„Tests laufen durch“ konnte nicht laufen: … Setze fort, um die Runde erneut zu prüfen“) und die Runde wird weder behalten noch rückgängig gemacht. Wenn der Gutachter deine Regeln nicht lesen kann, läuft die Runde weiter, und ihre Zeile sagt „Deine Regeln konnten in dieser Runde nicht geprüft werden“.

### Die Abschlussprüfung

Wenn jede Prüfung erfüllt ist, traut die App dem nicht sofort. Sie tut zwei Dinge, bevor das Ziel erreicht ist:

1. Sie führt die Befehle und Zahlen ein zweites Mal aus. Einen Score führt sie nicht noch einmal aus: Seine Seeds sprechen schon für das Rauschen, daher zählt der Score derselben Dateien.
2. Ein Prüfer liest die gesamte Änderung (und die Dateien, die die Prüfungen nennen oder die ihre Prüfer angefordert haben), um sicherzugehen, dass kein Test abgeschwächt oder übersprungen wurde, keine Antwort in den Code geschrieben wurde, keine Zahl vom geänderten Code selbst ausgegeben oder geschrieben wurde und das Ziel wirklich erreicht ist.

Erst dann ist das Ziel erreicht. Schlägt das fehl, wird der nächsten Runde gesagt, was die Abschlussprüfung gefunden hat, und von da an wird eine Runde behalten, wenn nichts kaputtgegangen ist und sich die Dateien geändert haben, und als „No change“ rückgängig gemacht, wenn nicht. Eine **Du**-Prüfung fragt dich dann: **Es trifft zu** oder **Noch nicht**, mit einer Notiz, und „Noch nicht“ wirkt genauso.

## Wie oft es dich fragt

**Wie oft es dich fragt** hat drei Einstellungen, auf der Startseite, im Dialog **Ziel setzen**, auf der Karte und im Chip der Leiste:

| Einstellung | Der Chip zeigt | Es fragt dich |
| --- | --- | --- |
| **Von allein** | „Arbeitet von allein“ | Nur wenn es ohne dich nicht weiterkommt (etwas, das nur du geben kannst, oder eine Prüfung, die nur du bestätigen kannst). |
| **An Wendepunkten** (Standard) | „Fragt an Wendepunkten“ | Wenn es kurz davor ist, seinen Ansatz zu ändern, was es nach zwei Runden in Folge ohne Fortschritt tut. |
| **Jede Runde** | „Fragt jede Runde“ | Nach jeder Runde zeigt es, was es gefunden hat, und seine Wahl für die nächste. |

Wenn es fragt, zeigt eine Fragekarte zwei bis vier Wege, wie es weitergehen kann, jeweils mit dem Grund, was er bringen soll, was er kostet und **Seine Wahl** beim Weg, den der Agent selbst vorschlägt.

![Eine Fragekarte: drei Wege, wie es weitergehen kann, jeweils mit Grund, erwartetem Nutzen und Kosten, Seine Wahl markiert, und Diesen Weg gehen](images/goals-ask.webp)

- Hake einen Weg an, oder mehrere, dann werden sie nacheinander in der Reihenfolge verfolgt, in der du sie angehakt hast.
- **Etwas anderes: Sag, welchen Weg** nimmt einen eigenen Weg von dir an, und **Eine Notiz für den Agent (optional)** fließt in die nächste Runde ein.
- Der Hauptbutton heißt **Diesen Weg gehen** oder „Follow these 2, in this order“; **Nur seine Wahl** nimmt die Wahl des Agents.
- Die Tasten 1 bis 4 haken einen Weg an.

Ohne Antwort macht es nach 10 Minuten mit seiner Wahl weiter (eine ganze Zahl von Minuten, 0 bis 1.440, wobei 0 wartet) oder wartet auf dich: **Wenn du nicht antwortest** bietet beides. Die Karte zählt herunter („macht in 9 Min. mit seiner Wahl weiter“), und **Warte auf mich** hält die Uhr an. Eine Prüfung, die nur du bestätigen kannst, oder etwas, das nur du geben kannst, wartet immer auf dich.

Wovon ein neues Ziel ausgeht (seine Runden, wie viel es dich fragt und die Minuten, bis es mit seiner Wahl weitermacht), legst du für jedes neue Ziel unter [Einstellungen → Funktionen → Ziele](/settings?s=goals) fest; hier änderst du es für ein einzelnes Ziel.

## Jederzeit eingreifen

Du kannst ein Ziel jederzeit steuern.

- **Schreibe dem Agent** wie gewohnt: Deine Nachricht kommt zuerst, und die Runde läuft von dort aus weiter.
- **Pausieren** und **Fortsetzen** in der Leiste: siehe [Pausieren, fortsetzen und stoppen](#pause-resume-and-stop).
- **Regel hinzufügen …** im ⋯-Menü der Leiste heftet etwas für jede Runde ab jetzt an („Keine neuen Abhängigkeiten“). Der Gutachter prüft jede Runde anhand deiner Regeln; eine Runde, die eine bricht, wird rückgängig gemacht. Regeln erscheinen unter **Von dir**, jede mit einem × zum Entfernen.
- **Prüfungen ändern …** im selben Menü bearbeitet Prüfungen, Pfade und Limits, während das Ziel läuft: siehe [Prüfungen während der Ausführung ändern](#change-the-checks-while-it-runs).
- **Deine Entscheidung** zu einer Runde, wenn die Sitzung in einem Worktree arbeitet und das Ziel nicht mitten in einer Runde steckt (pausiere es oder warte): siehe [Deine Entscheidung zu einer Runde](#your-say-on-a-round).

### Pausieren, fortsetzen und stoppen

Eine laufende Runde wird wie jede andere Runde zuerst beendet und geprüft. Die Leiste zeigt „Pausiert nach dieser Runde“, und mit **Fortsetzen** dort nimmst du die Pause zurück. Dann wartet das Ziel, und es wird nichts mehr gesendet, bis du fortsetzt. Das ist der Moment für deine Entscheidung zu einer Runde (siehe unten).

- **Solange auf eine Bewertung gewartet wird**, wartet **Pausieren** nicht darauf: Ihre Läufe stoppen sofort, das Ziel pausiert mit der ungeprüften Runde, und **Fortsetzen** bewertet sie erneut. **Stoppen** stoppt auch die Läufe einer Bewertung.
- **Um stattdessen den Agenten sofort anzuhalten**, stoppe ihn in der Sitzung: Das Ziel pausiert mit dieser ungeprüften Runde, und **Fortsetzen** prüft, was er getan hat.
  - Die Hydor-Subagents, die er gestartet hat, stoppen mit ihm.
  - Ein Bericht, den einer noch unterwegs hatte, wartet in der Warteschlange der Sitzung und geht an den Agenten, wenn du das Ziel fortsetzt.
- **Stoppen** beendet das Ziel (siehe [Wenn es stoppt, und mehr geben](#when-it-stops-and-giving-it-more)).

### Prüfungen während der Ausführung ändern

**Prüfungen ändern …** bearbeitet Prüfungen, Pfade und Limits, während das Ziel läuft. Eine Prüfung, die du hinzufügst oder änderst, wird erneut gemessen.

- **Eine Prüfung, bei der du nur den Zielwert änderst** (oder ihre Einheit, ihren Spielraum (slack), ihr Zeitlimit oder ihren Namen), behält ihre Werte: Sie wird erneut am neuen Zielwert beurteilt, nicht erneut gemessen.
- **Eine Änderung an Limits** gilt sofort.
- **Eine Änderung an Prüfungen oder Pfaden während einer laufenden Runde** wartet, bis diese Runde anhand der Prüfungen beurteilt wurde, mit denen sie gestartet ist (die Leiste zeigt „Deine Änderung an den Prüfungen gilt nach dieser Runde.“). Sonst gilt sie ab der nächsten Runde.

### Deine Entscheidung zu einer Runde

Du kannst eine Runde überstimmen, wenn die Sitzung in einem Worktree arbeitet und das Ziel nicht mitten in einer Runde steckt (pausiere es oder warte):

- **Trotzdem behalten …** bei einer Runde, die rückgängig gemacht oder so belassen wurde, behält ihre Dateien und macht sie zur besten. Bei jeder gemessenen Prüfung, die nicht erfüllt ist, kannst du den Zielwert behalten oder auf das ändern, was die Runde erreicht hat, und einen Grund angeben.
- **Rückgängig machen** bei einer behaltenen Runde setzt die Dateien auf die zuvor behaltene Runde zurück, und was sie versucht hat, wird nicht noch einmal versucht.
- **Von hier aus ein anderer Weg** behält die Dateien der Runde und lässt die nächste Runde von dort aus einen anderen Weg gehen; sag, was stattdessen versucht werden soll, wenn du magst.

In diesen Fällen wird es abgelehnt, mit einem Satz, der sagt, was im Weg steht:

- **Der Agent dieser Sitzung arbeitet gerade**: „Der Agent dieser Sitzung arbeitet gerade: Warte, bis sein Zug endet, und versuche es dann erneut.“
- **Eine andere Sitzung arbeitet im Ordner.**
- **Im Ordner wurde ein Commit erstellt**, seit das Ziel die Dateien zuletzt hinterlassen hat (verschiebe ihn zuerst auf einen eigenen Branch).
- **Dateien wurden außerhalb des Ziels geändert**, seit es sie zuletzt hinterlassen hat. Die Meldung nennt diese Dateien (bis zu fünf) und gibt die Befehle an, die du im obersten Ordner des Worktrees ausführst, um deine Änderungen an diesen Dateien in einen Stash beiseitezulegen und die eigene Version des Ziels wiederherzustellen, sodass deine eigenen Änderungen nie verloren gehen:
  - `git stash push --include-untracked -- <files>`, dann `git restore --source=<checkpoint> --worktree -- <files>`;
  - bei mehr als zehn Dateien dasselbe für den ganzen Ordner.

Ein Ziel, das pausiert wurde, während eine Runde lief, hält die ungeprüfte Arbeit dieser Runde im Ordner: Die Meldung sagt das dann, und mit **Fortsetzen** lässt du die App diese Runde zuerst prüfen.

## Ein Ziel für einen Schwarm

Auch eine Sitzung, die einen [Schwarm](/guide/research#set-a-swarm-on-a-hard-problem) leitet, kann ein Ziel haben. Das erreichst du auf einem dieser Wege:

- Schalte auf der Startseite unter **Optionen** sowohl **Ziel** als auch **Schwarm** ein;
- setze ein Ziel in einer Sitzung, die bereits einen Schwarm leitet;
- schalte ihren Schwarm ein, während das Ziel läuft.

Eine Kampagne, eine Tiefenrecherche und die Arena passen nicht zu einem Ziel.

- **Eine Runde ist die Arbeit des ganzen Schwarms.** Die App sendet die Nachricht der Runde an die Leitung, die ihre Mitglieder auf das ansetzt, was noch nicht stimmt: je einen Ansatz oder eine Prüfung. Alle arbeiten im Ordner der Leitung.
- **Eine Runde ist vorbei, wenn alle fertig sind**: Der Zug des Leads ist beendet, kein Mitglied arbeitet noch, und nichts dazwischen ist unterwegs.
  - Bis dahin zeigt die Leiste „Warte auf 2 Mitglieder“.
  - Dann führt die App die Prüfungen im Ordner des Leads aus, wie bei einem einzelnen Agenten, und die Runde wird behalten oder rückgängig gemacht. Eine rückgängig gemachte Runde nimmt die Änderungen der Mitglieder mit.
- **Mitglieder bleiben zwischen den Runden** und erinnern sich an ihre Arbeit: Die Leitung gibt ihnen ihren nächsten Schritt, startet ein neues für einen neuen Ansatz und stoppt eines, dessen Ansatz ausgeschöpft ist. Die Zeile einer Runde sagt, wie viele Mitglieder in ihr gearbeitet haben.
- **Die Limits gelten für das Team.** Das Geld zählt, was der Lead und jedes Mitglied ausgeben, und die Zeit ist die Zeit, in der das Team arbeitet.
  - Ein Limit, das mitten in einer Runde erreicht wird, stoppt die Mitglieder ebenso wie den Lead.
  - Was ein Mitglied nach dem Stopp meldet, wartet in der Warteschlange des Leads, statt ihn zu wecken, und geht an ihn, wenn das Ziel weitergeht.
- **Pausieren** wartet wie immer auf die Runde, hier also auf jedes Mitglied. **Alle stoppen** im Board des Schwarms stoppt die Leitung und ihre Mitglieder sofort, und das Ziel pausiert („Du hast den Schwarm gestoppt. Mit ‚Fortsetzen‘ wird geprüft, was er getan hat.“).
- Nur die Leitung stellt dir eine Frage; ein Mitglied mit einer Frage postet sie ins Board.

Eine Runde eines Schwarms kostet, was alle ihre Mitglieder ausgeben: ein Vielfaches einer Runde eines einzelnen Agents. Setze dem Ziel ein passendes Geldlimit.

## Wann es endet, und mehr geben

Ein Ziel stoppt von selbst, wenn es erreicht ist, wenn du **Stoppen** drückst oder an einem Limit (seine Runden, sein Geld oder seine Zeit). Ein Ziel, das erreicht oder von dir gestoppt wurde, bleibt bestehen.

### Wann es pausiert

Es pausiert außerdem und sagt dir, warum, wenn:

- du den Agenten stoppst oder ein Zug fehlschlägt;
- die App die Dateien nicht speichern kann oder das Zurücksetzen der Dateien einer Runde nicht abgeschlossen wurde (siehe oben);
- eine Prüfung nicht laufen kann oder eine Runde nicht geprüft werden konnte, weil die Sitzung weiterarbeitete;
- seine Nachricht nicht gesendet werden kann;
- ein Neustart der App den Zug des Agenten ein zweites Mal abbricht (beim ersten Mal sendet die App die Nachricht der Runde erneut und sagt das);
- die App genau neu gestartet wurde, als eine Nachricht der Schleife hinausging (nach zwei Minuten ohne Start sendet sie die Nachricht einmal erneut, pausiert dann und sagt das);
- der Agent am Nutzungslimit seines Tarifs gestoppt hat und die App ihn nicht von selbst weiterlaufen lässt.

Wenn die Warteschlange der Sitzung angehalten ist, bittet dich das Ziel, dort **Fortsetzen** zu drücken. Nach einem Neustart der App prüft das Ziel sofort, wo es steht, ohne zu warten.

### Der Bericht

Wenn ein Ziel vorbei ist, zeigt eine Karte den Bericht.

![Der Bericht eines erreichten Ziels: Ziel erreicht, seine Runden, Geld und Zeit, eine Zusammenfassung und jede Prüfung zu Beginn, jetzt und was sie braucht](images/goals-report.webp)

- **Ziel erreicht**, **Am Limit angehalten** oder **Von dir gestoppt**, mit den Runden, dem Geld und der Zeit.
- Eine Zusammenfassung.
- Eine Tabelle mit jeder Prüfung zu Beginn, jetzt und was sie braucht. Eine Prüfung, die du hinzugefügt oder geändert hast, während das Ziel lief, zeigt zu Beginn „—“, mit der Runde, nach der sie zum ersten Mal gemessen wurde, als Titel.
- Die Begründung der abschließenden Prüfung.
- **Änderungen anzeigen** öffnet die Änderungen der Sitzung. **Schließen** entfernt den Bericht, damit du ein neues Ziel setzen kannst.

### Mehr geben

Ein Ziel, das an einem Limit gestoppt hat, zeigt **Mehr geben …**: Erhöhe, was aufgebraucht war (Runden, Geld oder Zeit), und drücke **Fortsetzen**; es macht von den vorhandenen Dateien aus weiter, wie nach jeder Runde.

- Solange es an einem Limit wartet, kannst du noch eine Regel hinzufügen oder entfernen und ändern, wie viel es nachfragt: Sie gelten, wenn es weitergeht.
- Wird ein Limit trotzdem erreicht, sagt der Dialog, was das Ziel verbraucht hat („Es hat 4 Runden gebraucht: Gib mehr als das.“, ebenso bei Geld und Zeit), und nichts ändert sich.

Nach einem Limit wird nichts zurückgesetzt: Eine Runde, die ein Geld- oder Zeitlimit mittendrin gestoppt hat, bleibt im Ordner, wie der Agent sie hinterlassen hat.

- Sie wird als eigene Runde festgehalten (**So belassen**, „Mittendrin am Limit gestoppt“) mit ihren Dateien.
- Der Bericht sagt: „Runde 4 wurde mittendrin gestoppt, und ihre Arbeit liegt noch im Ordner. Mit „Trotzdem behalten …“ bei Runde 3 werden die Dateien auf die beste Runde zurückgesetzt.“
- **Mehr geben …** macht von den Dateien aus weiter, wie sie sind.
- Die Hydor-Subagents, die der Agent gestartet hat, werden mit ihm gestoppt.
  - Einer, der noch arbeitete, als die Dateien der Runde gespeichert wurden, wird im Bericht genannt („Der Subagent „Cache“ arbeitete noch, als die Dateien von Runde 4 gespeichert wurden: Was er danach schreibt, liegt im Ordner, aber nicht in der Runde.“).
  - Was sie nach dem Stopp melden, wartet in der Warteschlange der Sitzung, bis du dem Ziel mehr gibst.

### Benachrichtigungen

Während ein Ziel arbeitet, bekommst du eine Benachrichtigung, wenn:

- die Prüfungen für dich bereit sind oder eine Prüfung nicht laufen konnte;
- es dir eine Frage stellt oder dich braucht;
- es pausiert;
- es an einem Limit stoppt;
- es erreicht ist („Ziel erreicht: …“).

Diese bekommst du anstelle eines „Fertig“ pro Runde. Während es auf dich wartet, werden „Fertig“-Benachrichtigungen nicht zurückgehalten. Siehe [Was jede Benachrichtigung sagt](/guide/inbox#what-each-notification-says).

## Ein in Claude Code oder Codex getipptes /goal

Wenn du in einem Claude-Code- oder Codex-Chat `/goal` gefolgt von einer Bedingung eingibst, ist das das eigene, einfachere Ziel dieses Programms: Das Programm macht weiter, bis es das Ziel für erfüllt hält (Claude Code prüft nach jedem Zug; Codex entscheidet selbst). Es hat keine vereinbarten Prüfungen, Runden oder Rückgängig-Funktion und erscheint in der älteren kleinen Leiste über dem Nachrichtenfeld mit **Pausieren** und **Fortsetzen** (Codex) sowie **Leeren**.

- Der Menüpunkt **Ziel setzen** der Sitzung ist das eigene Ziel der App und funktioniert für jeden Agenten.
- In einer Custom-Sitzung oder der eines anderen Agenten ist `/goal` einfacher Text.
- Eine Sitzung kann nicht beides haben: **Ziel setzen** wird abgelehnt, solange das eigene Ziel des Programms gesetzt ist, und ein `/goal`, das eingegeben wird, während das Ziel der App läuft, geht wie jede Nachricht an das Programm, und niemand bemerkt es.

## Einen Agenten fragen

- „Gib der Sitzung „Upload reparieren“ das Ziel: npm test läuft durch und Uploads von 2 GB funktionieren, und schlage mir die Prüfungen vor."
- „Warum wurde Runde 4 des Ziels in „Upload reparieren“ rückgängig gemacht, und was hat sie versucht?"
- „Frag beim Ziel in „Upload reparieren“ weniger nach: stelle es auf „Eigenständig“ um und füge eine Regel hinzu: keine neuen Abhängigkeiten."
- „Das Ziel in „Upload reparieren“ hat sein Limit erreicht: gib ihm 10 weitere Runden."
- „Gib jedem neuen Ziel höchstens 15 Runden und lass es auf meine Antwort warten, statt mit seiner eigenen Wahl weiterzumachen."
- „Setz ein Ziel: Übertriff die Baseline in meiner Evaluation um 1 Punkt nDCG@10, in höchstens 10 Runden.“
