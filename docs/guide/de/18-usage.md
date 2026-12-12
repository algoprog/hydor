# Nutzung, Grenzen und Kosten

Claude Code, Codex, Grok Build und Antigravity CLI (mit deinem Google-AI-Tarif) laufen mit Tarifen, die Nutzungslimits haben, und jeder Modellaufruf hat einen Preis. Dieses Thema zeigt dir, wo du siehst, wie viel du von jedem Tarif verbraucht hast und wann er zurückgesetzt wird, was bei einem Limit passiert (und wie Sitzungen von selbst weiterlaufen), was die Agenten im Lauf der Zeit getan haben und wie die App Kosten schätzt, auch mit Preisen, die du selbst festlegst.

![Nutzung: wie viel du von jedem Tarif verbraucht hast und wann er zurückgesetzt wird](images/usage.webp)

## Die Seite „Nutzung“ öffnen

Öffne **Nutzung** in der Leiste (auf dem Smartphone öffnest du zuerst die Seitenleiste). Ein dünner Balken unter dem Nutzung-Symbol zeigt auf einen Blick, wie viel über alle deine bezahlten Abos von Claude Code, Codex, Grok Build und Antigravity CLI noch übrig ist.

- Jedes Abo wird nach dem Limit gezählt, dem es am nächsten ist. Hast du nur kostenlose Abos, zählen diese; ohne Abo wird der Balken nicht angezeigt.
- Er wird rot, wenn nichts mehr übrig ist.
- Fahre mit der Maus darüber, um zu sehen, was jedes Abo noch übrig hat. Antigravity CLI zählt mit dem Stand der letzten Abfrage.

Die [Seite „Nutzung“](/usage) hat drei Tabs:

- **Grenzen** (`/usage`): wie viel von jedem Tarif übrig ist und wann er zurückgesetzt wird.
- **Aktivität** (`/stats`): geänderte Zeilen, Token und Sitzungen im Zeitverlauf.
- **Arena** (`/arena`): welche Modelle bei deinen eigenen Aufgaben gewinnen.

### Wie oft die Zahlen gelesen werden

Die App liest deine Nutzung, wenn du die Seite öffnest, und alle fünf Minuten, solange die App geöffnet ist. Im Tab **Grenzen** liest **Aktualisieren** sie sofort erneut. Zwischendurch zeigt jede Karte auch, was die Sitzungen dieses Kontos zuletzt vom Anbieter gehört haben, sodass ein Limit, das eine Sitzung gerade erreicht hat, sofort auf ihrer Karte erscheint.

- **Grok Build**: Die Nutzung wird im Abstand weniger Minuten von seinem Agenten gelesen, und **Aktualisieren** liest sie ebenfalls sofort.
- **Antigravity CLI**: Wird gelesen, wenn du den Tab **Grenzen** öffnest (nach zwei Minuten erneut), mit **Aktualisieren** und direkt nach dem Anmelden, nie nach der Uhr: Google bittet Apps, seine Tarife nicht von selbst abzufragen. Die Karte sagt, wie lange das her ist, und ein Limit, dessen Reset inzwischen vorbei ist, wird als unbenutzt angezeigt.
- **Zwei oder mehr Konten eines Agenten**: Die App liest sie auch beim Start und wenn eine Sitzung startet oder eine Nachricht erhält und die Zahlen alt sind.

## Die Limits eines Tarifs lesen

Der Tab **Grenzen** hat eine Karte für Claude Code, eine für Codex, eine für Grok Build und eine für Antigravity CLI (sobald sie eingerichtet sind: unter „Konten“ angemeldet oder in [Einstellungen → Agenten → Weitere Agenten](/settings?s=agents) hinzugefügt) sowie eine für jedes Konto, das du in [Einstellungen → Agenten → Konten](/settings?s=accounts) hinzugefügt hast.

![Der Tab „Grenzen“: die Karten von Claude Code und Codex, jeweils mit ihren Limits, Balken und Reset-Zeiten sowie der zusätzlichen Nutzung, den Limit-Resets, Nutzungsbereichen und täglichen Token](images/usage-limits.webp)

Das eigene Konto eines Programms hat keine Karte, solange es abgemeldet ist und das Programm ein hinzugefügtes Konto hat: Sitzungen verwenden dann dieses. Auf einem breiten Bildschirm stehen die Karten zu zweit in einer Reihe, auf dem Smartphone untereinander.

Jede Karte zeigt die E-Mail-Adresse und den Tarif des Kontos, wie lange das Lesen der Zahlen her ist, und eine Zeile pro Limit (ein Zeitfenster mit einer Obergrenze für die Nutzung). Jede Zeile gibt den verbrauchten Prozentsatz, einen Balken, den verbleibenden Prozentsatz und den Zeitpunkt des Resets an („Reset in 2 h 15 min“; fahre mit der Maus darüber für die genaue Zeit). Ab 90 % erscheint ein Warnzeichen.

Die Zeilen unterscheiden sich je nach Agent:

- **Claude Code**: **Aktuelle Sitzung (5 h)**, **Wöchentlich · alle Modelle** und wöchentliche Limits für ein einzelnes Modell, etwa **Wöchentlich · nur Sonnet**.
- **Codex**: **5-Stunden-Fenster**, **Wöchentlich** oder Fenster anderer Länge. Hat Codex mehrere Limits, beginnt jede Zeile mit dem Namen des Limits.
- **Grok Build**: wie viel von der Nutzung des Tarifs der Zeitraum verbraucht hat, in der Regel **Wöchentlich** (oder **Monatlich** oder **Täglich**, je nach Zeitraum deines Tarifs), mit dem Zeitpunkt des Resets.
  - Die Zahlen stammen von Grok selbst. Die Karte nennt auch den Tarif (zum Beispiel SuperGrok Heavy).
  - Das eigene Konto von Grok Build hat seine Karte, und jedes Grok-Konto, das du hinzugefügt hast, hat eine.
- **Antigravity CLI**: **5 Stunden · Gemini-Modelle** und **Wöchentlich · Gemini-Modelle** sowie dieselben zwei für **Claude- und GPT-Modelle**, die in den Google-Tarifen eigene Limits haben.
  - Die Tarife Google AI Pro und Ultra werden alle fünf Stunden bis zu einem Wochenlimit aufgefrischt; Free und Plus haben ein Wochenlimit.
  - Die Zahlen stammen von Google selbst, aus dem Befehl `/usage` von Antigravity CLI, der keinen Durchlauf startet und nichts vom Tarif verbraucht.
  - Die Karte nennt auch den Tarif (zum Beispiel Google AI Pro), sobald eine Sitzung geöffnet wurde.

### Mehr auf einer Karte

Je nach Tarif zeigt die Karte außerdem:

- **Zusätzliche Nutzung** (Claude): ob bezahlte Nutzung über die Limits des Tarifs hinaus aktiviert ist und wie viel von ihrem Monatslimit ausgegeben ist.
- **Credits** (Codex, Grok Build, Antigravity CLI): dein Credit-Guthaben oder „Unbegrenzt“.
  - Bei Grok Build ist es sein Prepaid-Guthaben in Dollar; bei Antigravity CLI die verbleibenden Google-AI-Credits.
- **Nach Verbrauch bezahlen** (Grok Build): wenn der Tarif es aktiviert hat, was du diesen Monat dafür ausgegeben hast im Vergleich zum Limit („12,00 $ von 50,00 $ in diesem Monat“).
- **Limit-Resets**: Resets, die du jetzt verwenden kannst (siehe [Einen Limit-Reset verwenden](#use-a-limit-reset)).
- **Diese Woche nach Nutzungsbereich** (Claude): wie sich die Nutzung dieser Woche auf die Orte verteilt, an denen du Claude verwendest.
- **Token pro Tag** (Codex): ein Diagramm der letzten 30 Tage mit deiner Gesamtsumme. Ein Token ist ein Wortstück; Modelle zählen ihr Lesen und Schreiben in Token.

### Wenn etwas nicht stimmt

Die Karte sagt es dir:

- „Nicht angemeldet.“ mit **In den Einstellungen anmelden**, wenn das Konto abgemeldet ist.
- „Für diesen Tarif werden keine Nutzungslimits gemeldet“.
- Ein Fehler mit **Anmeldung in den Einstellungen prüfen**.
- „Es werden die zuletzt bekannten Zahlen angezeigt: …“, wenn das letzte Lesen fehlgeschlagen ist.
- Bei Antigravity CLI „Google bittet dich, dieses Konto zu bestätigen, bevor Antigravity CLI wieder funktioniert.“ mit **Konto bestätigen**, was die Google-Seite zur Bestätigung öffnet, und **Erneut prüfen**, was den Tarif erneut liest, sobald du es getan hast.

## Was passiert, wenn du ein Limit erreichst

Wenn die Nutzung eines Tarifs aufgebraucht ist, stoppt der Durchlauf des Agenten. Ein Hinweis sagt, wessen Limit erreicht wurde, welches Limit es ist und wann es zurückgesetzt wird.

Bei Grok Build bedeutet das, dass das Limit seines Tarifs aufgebraucht ist und weder Prepaid-Credits noch „Nach Verbrauch bezahlen“ übrig sind (der Hinweis sagt „Wochenlimit“ oder „Ausgabenlimit“, wenn dieses Limit aufgebraucht ist). Ein kurzes Ratenlimit (eine Welle von Anfragen) zählt nicht dazu und vergeht von selbst.

![Der Hinweis auf der Startseite: Du hast das Nutzungslimit von Claude Code erreicht, welches Limit es ist, wann es zurückgesetzt wird, und Reset verwenden](images/usage-limit-hit.webp)

Was der Hinweis sagt, hängt von deinen Konten dieses Agenten ab (abgemeldete Konten zählen nicht):

| Deine Konten | Der Hinweis sagt |
| --- | --- |
| Ein angemeldetes Konto | „Du hast das Nutzungslimit von Claude Code erreicht“ (oder von Codex, Grok Build oder Antigravity CLI) |
| Mehrere, keines hat Nutzung übrig | „Alle deine Claude-Code-Konten haben ihr Nutzungslimit erreicht“ |
| Mehrere, ein anderes hat noch etwas | Das Konto mit Namen oder E-Mail: „Work hat sein Nutzungslimit erreicht“ |

Der Hinweis erscheint:

- auf der Startseite über dem Nachrichtenfeld, für den Agenten (und das Konto), den du gewählt hast; bei **Automatisch** nur, wenn jedes angemeldete Konto sein Limit erreicht hat, und zwar für das Konto, das als Erstes wieder verfügbar ist;
- in einer Sitzung über dem Nachrichtenfeld;
- auf der Karte dieses Tarifs auf der Seite „Nutzung“.

Der Hinweis bietet an, was du tun kannst:

- **Beim Zurücksetzen fortsetzen** (in einer Sitzung, solange **Nach dem Zurücksetzen von Nutzungslimits fortsetzen** ausgeschaltet ist): Die Sitzung läuft eine Minute nach dem Zurücksetzen des Limits von selbst weiter, mit der Nachricht „Mach dort weiter, wo du aufgehört hast.“ Der Hinweis sagt dann „Diese Sitzung läuft von selbst weiter, wenn zurückgesetzt wird“, mit **Abbrechen**.
- **Reset verwenden**, wenn das Konto einen Limit-Reset hat, den du jetzt verwenden kannst („2 Resets verfügbar“).

Sobald die Nutzung wieder da ist, eine Sitzung aber noch fortgesetzt werden soll, lautet der Hinweis „Läuft von selbst weiter in …“, mit **Abbrechen**.

### Antigravity CLI am Limit

Antigravity CLI meldet sein Limit auf dieselbe Weise. Wenn sein Kontingent aufgebraucht ist („Individual quota reached… Resets in 2h39m52s“), stoppt der Durchlauf, und der Hinweis sagt, dass es sein Nutzungslimit erreicht hat und wann es zurückgesetzt wird.

- Wie die anderen läuft es nach dem Zurücksetzen von selbst weiter, wenn **Nach dem Zurücksetzen von Nutzungslimits fortsetzen** eingeschaltet ist, oder zu der Zeit, die du mit **Beim Zurücksetzen fortsetzen** festlegst.
- Es hat nur eine Anmeldung, daher wechselt **Bei erreichtem Limit das Konto wechseln** es nie.
- Der Hinweis sagt dir auch, wenn die Google-AI-Credits zu knapp werden („AI credits“).

### Was die App der Reihe nach versucht

Welcher dieser Schritte passiert, hängt von den Einstellungen im nächsten Abschnitt ab:

```mermaid
flowchart TD
  A[Ein Tarif hat keine Nutzung mehr] --> B[Der Durchlauf stoppt und ein Hinweis erscheint]
  B --> C{Hat ein anderes Konto des Agenten noch Nutzung übrig?}
  C -- ja, und Bei erreichtem Limit das Konto wechseln ist an --> D[Die Sitzung läuft mit diesem Konto weiter]
  C -- nein --> E{Claude Code mit eingeschaltetem Bei erreichtem Limit API-Guthaben verwenden?}
  E -- ja --> F[Die Sitzung läuft weiter, abgerechnet über deinen API-Key]
  E -- nein --> G{Nach dem Zurücksetzen von Nutzungslimits fortsetzen an, oder Beim Zurücksetzen fortsetzen gedrückt?}
  G -- ja --> H[Die Sitzung läuft eine Minute nach dem Zurücksetzen weiter]
  G -- nein --> I[Die Sitzung wartet auf dich: Reset verwenden oder eine Nachricht senden]
```

## Sitzungen nach einem Limit automatisch fortsetzen

Damit jede Sitzung, die ein Limit erreicht, von selbst weiterläuft, öffne [Einstellungen → App → Allgemein](/settings?s=general&find=Resume%20after%20usage%20limits) und schalte **Nach dem Zurücksetzen von Nutzungslimits fortsetzen** ein (wenn ein Durchlauf stoppt, weil die Nutzung eines Tarifs aufgebraucht ist, läuft die Sitzung eine Minute nach dem Zurücksetzen des Limits von selbst weiter). Die Option ist ausgeschaltet, bis du sie einschaltest. Sie funktioniert auch, wenn kein Browser geöffnet ist, und gilt für jeden Agenten mit einem Tarif: Claude Code, Codex, Grok Build und Antigravity CLI.

Ist sie eingeschaltet, zeigt eine Sitzung keine Warnung, wenn ein Limit sie stoppt. Eine Zeile über dem Nachrichtenfeld sagt, wessen Limit erreicht wurde (wie der Hinweis), welches Limit und „Läuft von selbst weiter in …“, mit **Reset verwenden**, wenn das Konto einen hat, und **Abbrechen**.

![Eine Sitzung, die das Limit gestoppt hat: wessen Limit erreicht wurde, welches, und Läuft von selbst weiter in 1 h 32 min, mit Reset verwenden und Abbrechen](images/usage-resume.webp)

### Wie das Timing funktioniert

Das gilt mit dem Schalter oder mit **Beim Zurücksetzen fortsetzen**.

- **Wann es weiterläuft.** Die Sitzung ist eine Minute nach dem Zurücksetzen des Limits fällig, so wie der Anbieter es zuletzt gemeldet hat.
  - Die App liest die Nutzung zwischendurch, während eine Sitzung wartet, immer häufiger, je näher das Zurücksetzen rückt, und verschiebt die Zeit, wenn der Anbieter das Zurücksetzen verschiebt.
- **Wenn das Limit früher aufgehoben wird** (du hast einen Reset verwendet oder dich mit einem anderen Konto angemeldet), läuft die Sitzung sofort weiter.
  - Wurde sie in den letzten 15 Minuten auf diese Weise fortgesetzt und hat das Limit erneut erreicht, versucht sie es nach Ablauf dieser 15 Minuten noch einmal (oder beim Zurücksetzen, falls das früher kommt), und der Hinweis sagt, wann.
  - Das Verwenden eines Limit-Resets setzt sie sofort fort.
- **Nur ein Durchlauf, den das Limit wirklich gestoppt hat,** wird fortgesetzt, nicht einer, der gerade endete, als die Nutzung des Tarifs 100 % erreichte.
- **Eine geplante Fortsetzung entfällt,** wenn die Sitzung ohne sie weitergeht: Du sendest eine Nachricht oder drückst **Stoppen**, oder ein Durchlauf läuft normal durch.
  - Ein Durchlauf, den der Agent selbst startet, während er wartet (wenn eine eigene Hintergrundaufgabe oder ein Subagent am selben Limit stoppt), lässt sie nicht entfallen.
  - Eine Sitzung, die du mit **Stoppen** angehalten hast, wird nie von selbst fortgesetzt, auch nicht, wenn der Fehler des Limits zuerst kam, bis du ihr eine Nachricht sendest.
- **Abbrechen** im Hinweis stoppt eine geplante Fortsetzung.

### Stattdessen mit einem anderen Konto weitermachen

Mit mehr als einem Konto für den Agenten (Claude Code, Codex oder Grok Build) führt [**Bei erreichtem Limit das Konto wechseln**](/settings?s=accounts&find=Switch%20accounts%20at%20a%20limit) die Sitzung stattdessen sofort mit einem anderen Konto weiter und wartet nur, wenn jedes Konto sein Limit erreicht hat (siehe [Agenten, Konten und Modelle](/guide/agents-models#use-all-your-accounts-switch-at-a-limit)).

Bei Claude Code kann [**Bei erreichtem Limit API-Guthaben verwenden**](/settings?s=accounts&find=Use%20API%20credit%20at%20a%20limit) sie dann stattdessen weiterführen, abgerechnet über einen von dir gespeicherten Anthropic-API-Key, statt zu warten (siehe [API-Guthaben verwenden, wenn jedes Konto sein Limit erreicht hat](/guide/agents-models#use-api-credit-when-every-account-is-at-its-limit)).

## Einen Limit-Reset verwenden

Manche Tarife geben dir Limit-Resets: Codex-Reset-Credits und Claude-Reset-Gutschriften (Grok Build hat keine). Wenn du einen verwendest, werden die Nutzungslimits des Tarifs sofort gelöscht, statt auf das Zurücksetzen zu warten.

Jede Karte listet sie unter **Limit-Resets** auf, mit der Anzahl, die du hast. Jeder Reset zeigt:

- seinen Namen (und wie viele Verwendungen noch übrig sind);
- „Läuft ab in …“ (in Warnfarbe, wenn es weniger als einen Tag dauert) oder „Läuft nicht ab“;
- Hinweise wie „Funktioniert, sobald du ein Limit erreichst“ oder „Noch nicht verwendbar“.

Ein Reset, den ein anderes Limit zurückhält, sagt, welches, und wann es aufgehoben wird: „Gesperrt, solange dein Wochenlimit aufgebraucht ist (verwendbar in …)“. Manche Claude-Resets löschen nur einen Teil deines Kontingents, sodass sie nicht verwendet werden können, solange dein Wochenlimit aufgebraucht ist; sie werden verwendbar, sobald es zurückgesetzt wird. Wenn es keine gibt: „Derzeit keine Limit-Resets“, mit dem Zeitpunkt des nächsten, wenn der Tarif ihn nennt.

Die App prüft die Resets eines Claude-Kontos etwa alle zehn Minuten, da Anthropic häufigere Prüfungen ablehnt, und zeigt dazwischen die Liste, die sie zuletzt gelesen hat, auch nach einem Neustart der App. Ein Reset kann also einige Minuten brauchen, bis er als verwendbar angezeigt wird. Einer, den du verwendest, verschwindet sofort aus der Liste.

1. Klicke auf **Benutzen** neben einem Reset oder auf **Reset verwenden** in einem Limit-Hinweis (es wird der erste Reset in der Liste genommen, der jetzt funktioniert).
2. Lies die Bestätigung. Sie sagt, welcher Reset verwendet wird, wann er abläuft und wie viele übrig bleiben. Wenn du kein Limit erreicht hast, warnt sie dich („Du hast gerade kein Limit erreicht“).
3. Klicke auf **Reset verwenden**.

![Die Frage, bevor ein Reset verwendet wird: Limit-Reset von Claude Code verwenden?, welcher Reset verwendet wird, wann er abläuft und wie viele übrig bleiben](images/usage-reset.webp)

Die App sagt, wie es gelaufen ist, zum Beispiel „Die Nutzungslimits von Codex wurden zurückgesetzt.“, „Claude hat gerade kein Nutzungslimit erreicht, daher wurde nichts zurückgesetzt.“, „Die Resets pausieren. Versuche es später erneut.“ oder „Dieser Reset wurde bereits verwendet.“ Wenn es klappt, läuft eine Sitzung, die auf das Limit wartet, sofort weiter.

Claude-Resets setzen voraus, dass Claude Code mit einem Claude-Abo angemeldet ist (nicht mit API-Abrechnung).

## Sieh, was die Agenten im Lauf der Zeit getan haben

Der Tab **Aktivität** (`/stats`) zählt, was die Agenten getan haben, anhand der Sitzungen, die die App auf diesem Computer kennt.

![Der Tab Aktivität: die Auswahl für Zeitraum und Agent, die Kacheln mit ihren Summen und das erste Diagramm](images/usage-activity.webp)

### Der obere Teil der Seite

- **Täglich**, **Wöchentlich**, **Monatlich** oder **Jährlich**: der Zeitraum, den die Zahlen zählen, und in den Diagrammen ein Balken pro Tag, Woche, Monat oder Jahr. Die Seite merkt sich deine Auswahl.
- **Alle** oder ein Agent: **Claude**, **Codex**, **Custom** und jeder andere Agent, der hier etwas getan hat (Gemini CLI, OpenCode …).
- Der Chip eines Modells, wenn du unten unter **Nach Modell** ein einzelnes Modell gewählt hast: Die Seite zählt dann nur dieses Modell. Klicke auf den Chip (sein **✕**), um wieder alle Modelle zu sehen.
- Der Chip eines Projekts, wenn du ein Projekt allein anzeigst (mit **Nur dieses Projekt anzeigen** unter **Nach Projekt** weiter unten oder mit **In der Aktivität ansehen** auf der Seite eines Projekts): Die Seite zählt dann nur die Sitzungen dieses Projekts. Klicke auf den Chip (sein **✕**), um wieder alle Projekte zu sehen.
- **Diagramme** oder **Tabelle**.

Die Zeile daneben nennt den Bereich, den die Diagramme und die Tabelle abdecken (die letzten 30 Tage, die letzten 26 Wochen, die letzten 12 Monate oder seit Beginn deines Verlaufs, oder alle Jahre), und deine Zeitzone. Tage, Wochen und Monate richten sich nach deiner Zeitzone, und eine Woche beginnt am Montag.

### Die Kacheln

Darunter steht der bisherige Zeitraum, **Heute**, **Diese Woche**, **Diesen Monat** oder **Dieses Jahr**, mit seinen Daten. Die Kacheln zeigen seine Summen:

- **Agentenzeit**: die Stunden, die die Agenten im Zeitraum gearbeitet haben, vom Beginn jedes Durchgangs bis zu seinem letzten Schritt. Agenten, die gleichzeitig arbeiten, werden addiert, und die Hydor-Subagenten einer Sitzung zählen mit.
- **Arbeit pro Prompt**: die Agentenzeit für jede Nachricht, die du getippt hast, mit der Anzahl der getippten Prompts darunter. Die Aufgabe einer geplanten Ausführung, der Lauf einer App, eine Nachricht aus einer anderen Sitzung, die Antwort eines Subagents und die eigenen Hinweise der App sind keine Prompts, die du getippt hast, und fallen deshalb aus dieser Zählung heraus. Die Zeit, die die Agenten dafür gebraucht haben, zählt aber in **Agentenzeit**. Auch die erste Nachricht einer Sitzung, die ein Subagent, eine App oder eine geplante Aufgabe gestartet hat, gehört ihnen.
- **Zeilen hinzugefügt** und **Zeilen entfernt**
- **Eingabetoken** (was die Modelle gelesen haben: neu und aus dem Cache) und **Ausgabetoken** (was sie geschrieben haben)
- **Ausgabegeschwindigkeit**: Token pro Sekunde, während Antworten geschrieben wurden
- **API-Kosten (geschätzt)**: was dieselben Token über die API kosten würden
- **Prompts** (mit der Anzahl der Durchgänge), **Sitzungen**, **Befehle** (mit der Anzahl der Tool-Aufrufe) und **Dateiänderungen**

**Agentenzeit** und die getippten Prompts zählen ab dem Tag, an dem die App sie zum ersten Mal gelesen hat: Für Sitzungen, die davor gelesen wurden, gibt es Prompts, Zeilen und Token, aber keine Agentenzeit, und eine kurze Zeile unter den Kacheln sagt, ab wann gezählt wird. Für frühere Tage wird nichts nachberechnet.

Der kleine Pfeil auf einer Kachel vergleicht mit dem Zeitraum davor, bis zum selben Zeitpunkt: An einem Mittwoch um 15:00 Uhr wird diese Woche mit der letzten Woche von Montag bis Mittwoch 15:00 Uhr verglichen, heute mit gestern bis zur selben Uhrzeit. Die Zeile neben dem Namen des Zeitraums sagt das („im Vergleich zur letzten Woche bis zum selben Tag und zur selben Uhrzeit“). Er ist neutral: Mehr ist weder besser noch schlechter.

### Pull-Requests

Wenn die App Pull-Requests kennt (solche, die du aus einer Sitzung heraus in der **Quellcodeverwaltung** geöffnet hast), folgt auf die Kacheln für denselben Zeitraum eine Zeile **Pull-Requests**: die Kacheln **Geöffnete Pull-Requests** und **Zusammengeführte Pull-Requests**, die **Merge-Rate** (der Anteil der im Zeitraum geschlossenen, die zusammengeführt wurden) und die **Mediane Zeit bis zum Merge** (von geöffnet bis zusammengeführt, für die im Zeitraum zusammengeführten). Jeder Wert hat den Pfeil für den Zeitraum davor. Die Zeile entfällt, wenn die App keine kennt. Sie verwendet die Daten, die der Host liefert (geöffnet, zusammengeführt, geschlossen), die die App ab dem Moment behält, in dem sie jeden Pull-Request zum ersten Mal liest; ein älterer bekommt seine Daten, wenn die App ihn das nächste Mal prüft. Der Agent, das Modell und das Projekt, die du wählst, gelten auch hier.

### Diagramme und Tabelle

**Diagramme** zeigt geänderte Zeilen (hinzugefügte nach oben, entfernte nach unten), **Agentenzeit**, **Arbeit pro Prompt**, Eingabetoken (neu und aus dem Cache), Ausgabetoken, Ausgabegeschwindigkeit und kleine Diagramme für Prompts, Sitzungen, Befehle und Dateiänderungen, mit einem Balken pro Tag, Woche, Monat oder Jahr im Bereich; der letzte Balken ist der bisherige Zeitraum. **Tabelle** listet dieselben Zahlen pro Zeitraum auf, die neuesten zuerst, mit der Summe für den ganzen Bereich.

### Nach Agent, nach Projekt, nach Modell

Darunter, in beiden Ansichten, noch einmal der bisherige Zeitraum, so wie ihn die Kacheln zählen:

- **Nach Agent**: jeder Agent mit Namen (Claude Code, Codex, Custom, Gemini CLI und die anderen, die etwas getan haben), mit Sitzungen, Prompts, Agentenzeit, Zeilen, Eingabe und Ausgabe.
- **Nach Projekt**: die Sitzungen, die Agentenzeit, die Zeilen, die Eingabe, die Ausgabe und die API-Kosten jedes Projekts, die teuersten zuerst, und zuletzt **Nicht in einem Projekt** für die Sitzungen ohne Projekt.
  - Eine Sitzung zählt für das Projekt, in dem sie ist, und ein Subagent für das Projekt seines Leiters.
  - Klicke auf ein Projekt, um darunter seine Modelle zu sehen, jeweils mit Sitzungen, Eingabe, Ausgabe und API-Kosten. Mit **Nur dieses Projekt anzeigen** darunter zählt die ganze Seite nur dieses Projekt (**Nur diese Sitzungen anzeigen** für die Sitzungen ohne Projekt).
  - Bei mehr als zwölf Projekten listet **Alle anzeigen** die übrigen auf.
- **Nach Modell**: die Sitzungen, Prompts, Eingabe, Eingabe aus dem Cache, Ausgabe und API-Kosten jedes Modells.
  - Es listet die Modelle von Custom (OpenRouter, Ollama, vLLM …) genauso auf wie die von Claude und Codex sowie die von Grok Build und Antigravity CLI, die beim Ende jedes Durchgangs angeben, was er verwendet hat.
  - Klicke auf ein Modell, um die ganze Seite nur für dieses Modell zu sehen.
  - Ein Modell ohne bekannten Preis zeigt stattdessen **einen Preis festlegen**. Fahre mit der Maus über ein Modell, um seinen Preis pro Million Token und seine Herkunft zu sehen („dein Preis“ oder „öffentliche Preistabelle“).

Auf einem Smartphone sitzen die Kacheln zu zweit in einer Reihe, und einige Spalten der Tabelle entfallen.

### Heute auf der Startseite

Die Startseite fasst den heutigen Tag in einer Zeile unter dem Nachrichtenfeld zusammen, sobald die Agenten heute etwas getan haben: „Heute · 7 Sitzungen · 12 Dateiänderungen · 0,84 $“, wobei ein Teil, der null ist, entfällt. Das Geld sind die **API-Kosten (geschätzt)** des Tages: Mit einem Tarif (Claude Code, Codex) zahlst du stattdessen die Gebühr deines Tarifs, wie es in der Hover-Info steht.

Fahre mit der Maus über die Zeile, um die hinzugefügten und entfernten Zeilen, die Eingabe- und Ausgabetoken und die Prompts zu sehen; klicke darauf, um die Aktivität zu öffnen.

## So werden Kosten geschätzt

Claude- und ChatGPT-Tarife sind Pauschaltarife, deshalb zeigt die App, was dieselbe Arbeit zu API-Preisen (Preise nach Verbrauch) kosten würde. So siehst du, wie viel du aus einem Tarif herausholst und was ein Modell über die API kosten würde.

Dieselbe Schätzung erscheint an mehreren Stellen:

- in der Zeile jedes abgeschlossenen Durchgangs in einer Sitzung („≈ 0,12 $“, mit ihren Bestandteilen unter **Zeit und Kosten**);
- in der Zeile **Heute** der Startseite (bei einem Tarif weisen beide darauf hin, wenn du mit der Maus darüberfährst);
- für jedes Projekt: auf seiner Karte auf der Seite „Projekte“ für die letzten vier Wochen und in der Karte **Nutzung** seiner Übersicht (siehe [Übersicht](/guide/projects#overview)).

So werden die Preise berechnet:

- Die Preise stammen aus einer öffentlichen Preistabelle (der von LiteLLM), die die App höchstens einmal am Tag abruft und für den Offline-Betrieb aufbewahrt.
- Preise, die du selbst festlegst, haben Vorrang vor der Tabelle.
- Die Token jeder Sitzung werden zum Preis ihres Modells berechnet; eine Sitzung, die das Modell gewechselt hat, wird zum Preis des zuletzt verwendeten berechnet.
- Eingabe aus dem Cache (Text, den das Modell schon früher gelesen hat und der aus seinem Cache kommt) wird zum Cache-Preis berechnet oder zum Eingabepreis, wenn es keinen gibt.
- Modelle ohne bekannten Preis (ein bloßer Familienname wie „opus“ oder ein Modell, das die Tabelle nicht aufführt) zählen in den Summen als null und zeigen in „Nach Modell“ **einen Preis festlegen**.

Bei OpenRouter-Modellen werden die Preise automatisch von OpenRouter abgerufen, einschließlich der Preise für Eingabe aus dem Cache. Du musst sie nicht eingeben. Wenn OpenRouter keinen Preis hat, zeigt **Nach Modell** einen Strich, statt dich zu bitten, einen festzulegen.

Ausgabenlimits verwenden dieselben Preise, übernehmen aber die eigene Angabe eines Agents, wo er eine meldet: die Kosten von Claude Code oder das, was laut OpenRouter jeder Custom-Aufruf gekostet hat. Ein Modell auf diesem Computer kostet dort nichts.

## Einen eigenen Preis für ein Modell festlegen

1. Klicke im Tab **Aktivität** oben in **Nach Modell** auf **Modellpreise** oder neben einem Modell auf **einen Preis festlegen**.
2. Der Dialog **Modellpreise** listet die Modelle in der Ansicht auf und alle, für die du schon einen Preis festgelegt hast. Jedes hat **Eingabe**, **Aus dem Cache** und **Ausgabe**, in Dollar pro Million Token. Leere Felder verwenden den Preis der öffentlichen Tabelle, der grau angezeigt wird.
3. Gib deine Preise ein. Eingabe und Ausgabe werden beide gebraucht; der Preis aus dem Cache ist optional (er kostet dann den Eingabepreis).
4. Um ein Modell zu bepreisen, das nicht aufgeführt ist, gib seine ID unter **Eine andere Modell-ID** ein und klicke auf **Hinzufügen**.
5. Klicke auf **Preise speichern**.

![Der Dialog Modellpreise: ein Modell mit seinen Preisen für Eingabe, Aus dem Cache und Ausgabe in Dollar pro Million Token, Eine andere Modell-ID und Preise speichern](images/usage-prices.webp)

Das Papierkorb-Symbol in einer Zeile (**Preis aus der Tabelle verwenden**) löscht deinen Preis für dieses Modell. Um ein Modell auf diesem Computer als kostenlos zu zählen, gib bei Eingabe und Ausgabe 0 an.

## Jede Sitzung wird aufbewahrt

Die App behält jede Sitzung und ihre Zahlen, egal was das Programm des Agents selbst tut. Claude Code löscht seine Unterhaltungen nach 30 Tagen, wenn man es nicht anders einstellt, deshalb weist die App es an, sie zu behalten (in jedem Claude-Code-Konto, dessen Einstellungen nicht festlegen, wie lange).

Die App behält außerdem ihren eigenen Link zu jeder Unterhaltungsdatei von Claude Code und Codex: Eine Unterhaltung, die das Programm des Agents (oder irgendjemand) löscht, kommt zurück, aufgelistet und zu öffnen wie zuvor. Der Link ist dieselbe Datei unter einem zweiten Namen und braucht deshalb keinen zusätzlichen Speicherplatz.

Was verschwindet, ist, was niemand nutzt: Sitzungen, die ein Jahr lang inaktiv waren, werden gelöscht, es sei denn, du änderst das unter [Einstellungen → Allgemein → Inaktive Sitzungen löschen](/settings?s=general&find=Delete%20inactive%20sessions) (siehe [Inaktive Sitzungen löschen](/guide/app#delete-inactive-sessions)). Ihre Zahlen bleiben in der Aktivität erhalten.

Unterhaltungen, die Claude Code vorher gelöscht hat, als die App sie noch nicht aufbewahrte, können nicht zurückkommen; der Verlauf der Aktivität beginnt dort, wo die App sie zum ersten Mal gezählt hat.

## Begrenzen, was eine Sitzung ausgibt

Ein Ausgabenlimit stoppt eine Sitzung, sobald sie zu API-Preisen einen festgelegten Betrag ausgegeben hat, egal mit welchem Tarif du zahlst. Subagenten, die sie startet, zählen mit.

- **Für eine neue Sitzung**: auf der Startseite **Optionen** → **Ausgabenlimit**. Wähle 1 $, 5 $, 10 $ oder 25 $, oder gib einen Betrag ein und klicke auf **Set**. **Keine Obergrenze** hebt es auf.
- **Für eine laufende Sitzung**: das Menü der Sitzung (⋯) → **Sitzungseinstellungen** → **Ausgabenlimit**. Der Dialog zeigt, was sie bisher ausgegeben hat. Gib ein Limit ein (ab 0,01 $) und klicke auf **Limit festlegen** oder **Ändern**; **Limit entfernen** hebt es auf.

![Der Dialog Ausgabenlimit einer Sitzung: was sie bisher ausgegeben hat, das Limit mit den Schnellauswahlen von 1,00 $ bis 25,00 $ und die Checkpoints für Mich fragen bei](images/usage-cap.webp)

Solange ein Limit gesetzt ist, zeigt eine Leiste über dem Nachrichtenfeld „1,20 $ von 5,00 $“, mit **Ändern**. Wenn das Limit erreicht ist, stoppt der Agent direkt nach dem Modellaufruf, der es erreicht hat, ein Hinweis unter dem Durchgang sagt „Beim Ausgabenlimit gestoppt“, und neue Nachrichten warten, bis du das Limit erhöhst (**Limit erhöhen …**) oder entfernst. Mehr dazu unter [Sitzungen](/guide/sessions).

### Mich bei Checkpoints fragen

Ein Limit, das nur am Ende stoppt, ist ein grobes Werkzeug, deshalb fragt eine Sitzung mit Limit dich auch unterwegs. Der Dialog **Ausgabenlimit** der Sitzung hat **Mich fragen bei**: die Punkte, an denen der Durchgang pausiert und fragt, standardmäßig bei 50 % und 80 % des Limits.

- Klicke auf einen Punkt, um ihn zu entfernen, oder füge eigene hinzu: einen Anteil („30 %“) oder einen Betrag („2,50 $“).
- Du kannst bis zu acht haben, und gar keinen, wenn du nicht gefragt werden willst.
- **Checkpoints speichern** behält sie.

Wenn die Sitzung einen Checkpoint überschreitet, pausiert sie (ihre laufenden Hydor-Subagenten ebenfalls), und eine Karte nennt die Sitzung und sagt „3,00 $ von 5,00 $ ausgegeben“, mit vier Antworten:

- **Weiterlaufen**: Der Agent macht dort weiter, wo er gestoppt hat.
- **Limit auf 10,00 $ erhöhen**: verdoppelt das Limit und macht dann weiter.
- **Zu Standard wechseln (…)**: wechselt die Sitzung zur nächsten günstigeren [Leistungsstufe](/guide/agents-models#tiers-a-model-for-each-kind-of-job) und macht weiter. Entfällt, wenn es keine gibt oder der Agent sein eigenes Modell behält.
- **Stoppen**: Die Sitzung bleibt gestoppt, und neue Nachrichten warten, bis du das Limit erhöhst oder entfernst.

```mermaid
flowchart TD
  A[Die Sitzung überschreitet einen Checkpoint] --> B[Der Durchgang pausiert und eine Karte fragt]
  B --> C[Weiterlaufen]
  B --> D[Limit auf das Doppelte erhöhen]
  B --> E[Zur nächsten günstigeren Leistungsstufe wechseln]
  B --> F[Stoppen]
  C --> G[Der Agent macht weiter]
  D --> G
  E --> G
  F --> H[Die Sitzung bleibt gestoppt, bis du das Limit erhöhst oder entfernst]
```

Antworte auf der Karte in der Unterhaltung, im [Posteingang](/guide/inbox), mit den Schaltflächen der Benachrichtigung oder in einer verbundenen Chat-App (Telegram, Discord und Slack zeigen alle vier Schaltflächen; die Push-Benachrichtigung eines Smartphones zeigt **Weiterlaufen** und **Stoppen**, der Rest wartet in der App). Eine Nachricht, die du stattdessen an die Sitzung sendest, zählt als **Weiterlaufen**, und die Karte verschwindet.

Jeder Checkpoint fragt einmal. Wenn ein Sprung zwei Checkpoints überschreitet, bekommst du eine Karte. Wenn du das Limit oder die Checkpoints später änderst, fragen die, die schon hinter dem Ausgegebenen liegen, nicht noch einmal. Die Leiste über dem Nachrichtenfeld zeigt die Checkpoints als Striche und „Pausiert: fragt“, solange eine Karte wartet.

Sitzungen, die von selbst laufen (Hydor-Subagenten, Geplante Aufgaben, Apps), haben keine Checkpoints, wenn du sie nicht festlegst, weil niemand da wäre, der antwortet; sie stoppen wie bisher beim Limit selbst.

### Ein Anteil am Fenster deines Tarifs

Bei einem Tarif (Claude, ChatGPT, Grok oder Google) kann ein Checkpoint auch ein Anteil am Nutzungsfenster des Tarifs sein: Gib „w30“ ein, und die Sitzung fragt, sobald sie 30 % zum Beispiel deines 5-Stunden-Fensters verbraucht hat.

- Der Dialog sagt, wie viel davon diese Sitzung verbraucht hat und wie hoch das ganze Fenster steht.
- Hydor zählt den Anstieg, während die Sitzung arbeitet, aber das Fenster ist eine einzige Zahl für dein ganzes Konto, deshalb addieren sich andere Sitzungen, die gleichzeitig laufen, dazu.
- Wenn die Nutzung des Tarifs nicht gelesen werden kann, wird der Checkpoint als nicht gemessen angezeigt und fragt nie.

## Tägliche und monatliche Budgets

Ein Budget ist ein Limit für alle deine Sitzungen: Unter [Einstellungen → Nutzung → Budgets](/settings?s=usage) findest du ein **Tagesbudget** (es beginnt um Mitternacht neu) und ein **Monatsbudget** (es beginnt am Ersten des Monats neu), beide in der Zeitzone deines Computers und zu API-Preisen, wobei jede Sitzung und jeder Subagent mitgezählt wird. Lass eines leer, wenn es kein Budget geben soll.

![Einstellungen → Nutzung → Budgets: das Tages- und das Monatsbudget mit dem bisher Ausgegebenen, den Checkpoints und dem, was am Limit passiert](images/usage-budgets.webp)

Jedes Budget hat:

- **Checkpoints** (**Tägliche Checkpoints**, **Monatliche Checkpoints**): Anteile oder Beträge des Budgets, standardmäßig 50 % und 80 %. Ein Checkpoint legt eine Karte im [Posteingang](/guide/inbox) ab und sendet eine Benachrichtigung; er stoppt nie einen Durchgang, der gerade läuft.
  - Die Antworten auf der Karte sind **Weiterlaufen**, **Heutiges Budget erhöhen auf …** (nur für diesen Zeitraum: es verdoppelt sich), **Sitzungen zu Schnell-Modellen wechseln** (oder zur gewählten Leistungsstufe) und **Neue Durchgänge stoppen**.
- **Am Tageslimit** / **Am Monatslimit**: was passiert, sobald das Budget aufgebraucht ist.
  - **Neue Durchgänge stoppen**: Durchgänge, die schon laufen, werden beendet; neue Nachrichten warten, bis der Zeitraum endet oder du das Budget erhöhst.
  - **Fragen**: Eine Karte im Posteingang fragt, was zu tun ist, und neue Nachrichten warten auf deine Antwort.
  - **Zu einem günstigeren Modell wechseln**: Jede Sitzung läuft bei ihrer nächsten Nachricht auf einer günstigeren Leistungsstufe weiter. **Günstigeres Modell für das Tageslimit** (und **… Monatslimit**) legt die Leistungsstufe fest: standardmäßig Schnell.
- Die Seite zeigt, was im Zeitraum bisher ausgegeben wurde und was noch übrig ist.

Mit **Weiterlaufen** kann jede Sitzung für den Rest des Zeitraums weiterlaufen. Wenn ein neuer Tag oder Monat beginnt, zählen die Ausgaben wieder bei null und das Budget ist wieder offen. Auch wenn du den Betrag, die Checkpoints oder die Aktion eines Budgets änderst, ist es für den aktuellen Zeitraum wieder offen.

## Der Tab „Arena“

Der Tab **Arena** (`/arena`) zeigt, welche Modelle bei deinen eigenen Aufgaben gewinnen. Auf der Startseite sendet **Optionen** → **Arena** deinen Prompt zusätzlich an ein oder zwei weitere Modelle; du behältst die beste Antwort.

Der Tab ordnet die Modelle nach einer Wertung (einer Elo-Wertung, die bei 1000 beginnt) über die Duelle, die du entschieden hast, mit der Angabe, wie oft jedes behalten wurde und wie hoch seine Gewinnquote ist, und listet die letzten Duelle auf, entschieden oder noch offen. Siehe [Deep Research, Zweitmeinungen und mehrere Agenten](/guide/research).

## Kann ich die Zahlen zurücksetzen?

Es gibt keine Schaltfläche, um die Aktivität zu leeren. Wenn du eine Sitzung selbst löschst (ihr Menü → **Sitzung löschen**), verschwinden auch ihre Zahlen aus der Aktivität; Sitzungen, die wegen Inaktivität gelöscht wurden, behalten ihre. Die Limits auf dem Tab „Limits“ gehören zu deinen Tarifen: Sie werden nach dem Zeitplan des Anbieters zurückgesetzt oder mit einem [Limit-Reset](#use-a-limit-reset).

## Einen Agenten fragen

- „Wie viel von meinem Claude-Tarif ist diese Woche noch übrig, und wann wird er zurückgesetzt?“
- „Wie viel von meinem Grok-Tarif ist diese Woche noch übrig?“
- „Wie viel von meinem Antigravity-CLI-Tarif ist noch übrig, und wann wird er zurückgesetzt?“
- „Schalte das Fortsetzen von Sitzungen nach Nutzungslimits ein.“
- „Setze meine Sitzung ‚Refactor auth‘ fort, wenn das Codex-Limit zurückgesetzt wird.“
- „Was hätte die Arbeit des letzten Monats zu API-Preisen gekostet, aufgeschlüsselt nach Modell?“
- „Was hat jedes meiner Projekte diesen Monat zu API-Preisen gekostet, und mit welchen Modellen?“
- „Wie schneidet diese Woche bisher im Vergleich zur letzten Woche ab?“
- „Wie viele Stunden haben die Agenten diese Woche gearbeitet, und wie viel Arbeit hat jeder meiner Prompts gebracht?“
- „Welches Projekt hat diesen Monat die meiste Agentenzeit gebraucht?“
- „Wie viele Pull-Requests wurden diesen Monat gemergt, und wie lange haben sie gedauert?“
- „Warum zeigt die Zeile ‚Heute‘ auf meiner Startseite 3,10 $ an, obwohl ich einen Tarif habe?“
- „Zähle meine Ollama-Modelle in den Kostenschätzungen als kostenlos.“
- „Wie viel hat Custom diesen Monat geleistet, und mit welchen Modellen?“
- „Lösche Sitzungen nach zwei Jahren Inaktivität statt nach einem.“
- „Zeige meine OpenRouter-Nutzung und -Kosten an, ohne Modellpreise einzugeben.“
- „Setze ein Ausgabenlimit von 5 $ für diese Sitzung und frage mich bei 30 %, 60 % und 90 %.“
- „Frage mich, wenn diese Sitzung 30 % meines Claude-5-Stunden-Fensters verbraucht hat.“
- „Lege ein Tagesbudget von 20 $ für alle meine Sitzungen fest und wechsle sie zu Schnell, wenn es aufgebraucht ist.“
- „Lege ein Monatsbudget von 300 $ fest, das mich bei 50 % und 80 % fragt.“
- „Wie viel vom heutigen Budget habe ich ausgegeben?“
