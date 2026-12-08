# Nutzung, Limits und Kosten

Claude Code, Codex, Grok Build und Antigravity CLI (mit deinem Google-AI-Tarif) laufen mit Tarifen, die Nutzungslimits haben, und jeder Modellaufruf hat einen Preis. Dieses Thema zeigt, wo du siehst, wie viel du von jedem Tarif verbraucht hast und wann er zurückgesetzt wird, was bei einem Limit passiert (und wie Sitzungen von selbst weiterlaufen), was die Agenten im Lauf der Zeit getan haben und wie die App Kosten schätzt, auch mit Preisen, die du selbst festlegst.

![Nutzung: wie viel du von jedem Tarif verbraucht hast und wann er zurückgesetzt wird](images/usage.webp)

## Die Seite „Nutzung“ öffnen

Öffne **Nutzung** in der Leiste (auf einem Smartphone öffnest du zuerst die Seitenleiste). Ein dünner Balken unter dem Nutzung-Symbol zeigt auf einen Blick, wie viel über alle deine bezahlten Claude-Code-, Codex-, Grok-Build- und Antigravity-CLI-Abos hinweg noch übrig ist, jeweils nach dem Limit gezählt, dem es am nächsten ist; hast du nur kostenlose Abos, zählt er diese, und ohne Abo wird er nicht angezeigt. Er wird rot, wenn nichts mehr übrig ist. Fahre mit der Maus darüber, um zu sehen, was jedes Abo noch übrig hat. Antigravity CLI zählt so, wie es zuletzt gelesen wurde.

Die [Seite „Nutzung“](/usage) hat drei Tabs:

- **Grenzen** (`/usage`): wie viel von jedem Tarif noch übrig ist und wann er zurückgesetzt wird.
- **Aktivität** (`/stats`): geänderte Zeilen, Token und Sitzungen im Lauf der Zeit.
- **Arena** (`/arena`): welche Modelle bei deinen eigenen Aufgaben gewinnen.

Die App liest deine Nutzung, wenn du die Seite öffnest, und alle fünf Minuten, solange die App geöffnet ist; im Tab Grenzen liest **Aktualisieren** sie sofort erneut. Dazwischen zeigt jede Karte außerdem, was die Sitzungen dieses Kontos zuletzt vom Anbieter erfahren haben, sodass ein Limit, das eine Sitzung gerade erreicht hat, sofort auf ihrer Karte erscheint. Die Nutzung von Grok Build wird in Abständen von einigen Minuten von seinem Agenten gelesen, und **Aktualisieren** liest sie ebenfalls sofort. Die von Antigravity CLI wird gelesen, wenn du den Tab Grenzen öffnest (nach zwei Minuten erneut), mit **Aktualisieren** und gleich nach der Anmeldung, nie in festen Abständen: Google bittet Apps, seine Tarife nicht von sich aus auszulesen. Seine Karte sagt, wie lange das her ist, und ein Limit, dessen Zurücksetzung seitdem vergangen ist, erscheint als unbenutzt. Bei zwei oder mehr Konten eines Agenten liest die App sie außerdem beim Start sowie dann, wenn eine Sitzung startet oder eine Nachricht erhält und die Zahlen veraltet sind.

## Die Limits eines Tarifs lesen

Der Tab **Grenzen** hat eine Karte für Claude Code, eine für Codex, eine für Grok Build und eine für Antigravity CLI (sobald sie eingerichtet sind: unter Konten angemeldet oder in [Einstellungen → Agents → Weitere Agenten](/settings?s=agents) hinzugefügt) sowie eine für jedes Konto, das du in [Einstellungen → Agents → Konten](/settings?s=accounts) hinzugefügt hast. Das eigene Konto eines Programms hat keine Karte, solange es abgemeldet ist und das Programm ein hinzugefügtes Konto hat: Sitzungen verwenden dieses. Auf einem breiten Bildschirm stehen sie zu zweit in einer Zeile; auf einem Smartphone untereinander.

Jede Karte zeigt die E-Mail-Adresse und den Tarif des Kontos, wie lange es her ist, dass die Zahlen gelesen wurden, und eine Zeile pro Limit (ein Zeitfenster mit einer Obergrenze für die Nutzung):

- Claude Code: **Current session (5 h)**, **Weekly · all models** und wöchentliche Limits für ein Modell, etwa **Weekly · Sonnet only**.
- Codex: **5-hour window**, **Weekly** oder Zeitfenster anderer Länge. Hat Codex mehrere Limits, beginnt jede Zeile mit dem Namen des Limits.
- Grok Build: wie viel von der Nutzung des Tarifs der Zeitraum verbraucht hat, in der Regel **Wöchentlich** (oder **Monatlich** oder **Täglich**, je nach Zeitraum deines Tarifs), mit dem Zeitpunkt des Zurücksetzens. Die Zahlen stammen von Grok selbst. Die Karte nennt auch den Tarif (zum Beispiel SuperGrok Heavy). Das eigene Konto von Grok Build hat seine Karte, und jedes Grok-Konto, das du hinzugefügt hast, hat eine.
- Antigravity CLI: **5 hours · Gemini models** und **Weekly · Gemini models** sowie dieselben zwei für **Claude and GPT models**, die in den Tarifen von Google eigene Limits haben. Seine Tarife Google AI Pro und Ultra werden alle fünf Stunden bis zu einem Wochenlimit aufgefrischt; Free und Plus haben ein Wochenlimit. Die Zahlen sind die von Google selbst, aus dem Befehl `/usage` der Antigravity CLI, der keine Runde ausführt und nichts vom Tarif verbraucht. Die Karte nennt außerdem den Tarif (etwa Google AI Pro), sobald eine Sitzung geöffnet war.

Jede Zeile zeigt den verbrauchten Prozentsatz, einen Balken, den Prozentsatz, der übrig ist, und wann zurückgesetzt wird („wird in 2 h 15 min zurückgesetzt“; fahre mit der Maus darüber für die genaue Zeit). Ab 90 % erscheint ein Warnzeichen.

Je nach Tarif zeigt die Karte außerdem:

- **Zusätzliche Nutzung** (Claude): ob bezahlte Nutzung über die Limits des Tarifs hinaus aktiviert ist und wie viel von ihrem Monatslimit ausgegeben ist.
- **Credits** (Codex, Grok Build, Antigravity CLI): dein Credit-Guthaben (bei Grok Build sein vorausbezahltes Guthaben in Dollar, bei Antigravity CLI die übrigen Google-AI-Credits) oder „Unbegrenzt“.
- **Nach Verbrauch bezahlen** (Grok Build): wenn der Tarif es aktiviert hat, was du diesen Monat dafür ausgegeben hast im Vergleich zur Obergrenze („12,00 $ von 50,00 $ in diesem Monat“).
- **Limit-Resets**: Resets, die du jetzt verwenden kannst (siehe [Einen Limit-Reset verwenden](#use-a-limit-reset)).
- **Diese Woche nach Nutzungsbereich** (Claude): wie sich die Nutzung dieser Woche auf die Orte verteilt, an denen du Claude verwendest.
- **Token pro Tag** (Codex): ein Diagramm der letzten 30 Tage mit deiner Gesamtsumme über die gesamte Zeit. Ein Token ist ein Wortstück; Modelle zählen ihr Lesen und Schreiben in Token.

Wenn etwas nicht stimmt, sagt die Karte es:

- „Nicht angemeldet.“ mit **In den Einstellungen anmelden**, wenn das Konto abgemeldet ist;
- „Für diesen Tarif werden keine Nutzungslimits gemeldet“;
- ein Fehler mit **Anmeldung in den Einstellungen prüfen**;
- „Zuletzt bekannte Zahlen werden angezeigt: …“, wenn das letzte Lesen fehlgeschlagen ist;
- bei Antigravity CLI „Google bittet dich, dieses Konto zu bestätigen, bevor Antigravity CLI wieder funktioniert.“ mit **Konto bestätigen**, das die Seite von Google zum Bestätigen öffnet, und **Erneut prüfen**, das den Tarif danach noch einmal liest.

## Was passiert, wenn du ein Limit erreichst

Wenn die Nutzung eines Tarifs aufgebraucht ist, stoppt der Zug des Agenten. Bei Grok Build bedeutet das, dass das Limit seines Tarifs aufgebraucht ist und weder vorausbezahlte Credits noch Nach-Verbrauch-Bezahlung übrig sind (der Hinweis sagt „Wochenlimit“ oder „Ausgabenlimit“, wenn diese Obergrenze aufgebraucht ist); ein kurzes Ratenlimit (eine Welle von Anfragen) zählt nicht dazu und geht von selbst vorbei. Ein Hinweis sagt, wessen Limit erreicht wurde, welches Limit es ist und wann es zurückgesetzt wird: „Du hast das Nutzungslimit von Claude Code erreicht“ (oder Codex, Grok Build oder Antigravity CLI) bei einem angemeldeten Konto dieses Agenten, „Alle deine Claude-Code-Konten haben ihr Nutzungslimit erreicht“, wenn du mehrere hast und keines mehr Nutzung übrig hat, oder das Konto mit seinem Namen oder seiner E-Mail-Adresse („Work hat sein Nutzungslimit erreicht“), wenn ein anderes noch welche hat. Abgemeldete Konten zählen nicht. Er wird angezeigt:

- auf der Startseite, über dem Nachrichtenfeld, für den Agenten (und das Konto), den du gewählt hast; bei **Automatisch** nur, wenn jedes angemeldete Konto sein Limit erreicht hat, und zwar für das Konto, das als Erstes wieder verfügbar ist;
- in einer Sitzung, über dem Nachrichtenfeld;
- auf der Karte dieses Tarifs auf der Seite „Nutzung“.

Der Hinweis bietet an, was du tun kannst:

- **Beim Zurücksetzen fortsetzen** (in einer Sitzung, solange **Nach dem Zurücksetzen von Nutzungslimits fortsetzen** aus ist): Die Sitzung läuft eine Minute nach dem Zurücksetzen des Limits von selbst weiter, mit der Nachricht „Mach dort weiter, wo du aufgehört hast.“ Der Hinweis sagt dann „Diese Sitzung läuft von selbst weiter, wenn zurückgesetzt wird“, mit **Abbrechen**.
- **Reset verwenden**, wenn das Konto einen Limit-Reset hat, den du jetzt verwenden kannst („2 Resets verfügbar“).

Sobald die Nutzung wieder da ist, eine Sitzung aber noch weiterlaufen soll, lautet der Hinweis „Läuft von selbst weiter in …“, mit **Abbrechen**.

Antigravity CLI meldet sein Limit auf dieselbe Weise. Wenn sein Kontingent aufgebraucht ist („Individual quota reached… Resets in 2h39m52s“), stoppt der Zug, und der Hinweis sagt, dass es sein Nutzungslimit erreicht hat und wann es zurückgesetzt wird. Wie die anderen macht es nach dem Zurücksetzen von selbst weiter, wenn **Nach dem Zurücksetzen von Nutzungslimits fortsetzen** aktiviert ist, oder zu der Zeit, die du mit **Beim Zurücksetzen fortsetzen** festlegst; es hat nur eine Anmeldung, daher wechselt **Konten bei einem Limit wechseln** es nie. Der Hinweis sagt dir auch, wenn Google-AI-Credits zu knapp werden („KI-Guthaben“).

## Sitzungen nach einem Limit automatisch fortsetzen

Damit jede Sitzung, die ein Limit erreicht, von selbst weiterläuft, öffne [Einstellungen → App → Allgemein](/settings?s=general&find=Resume%20after%20usage%20limits) und aktiviere **Nach dem Zurücksetzen von Nutzungslimits fortsetzen** (wenn ein Zug stoppt, weil die Nutzung eines Tarifs aufgebraucht ist, läuft die Sitzung eine Minute nach dem Zurücksetzen des Limits von selbst weiter). Die Option ist aus, bis du sie aktivierst. Sie funktioniert, auch wenn kein Browser geöffnet ist. Sie gilt für jeden Agent mit einem Tarif: Claude Code, Codex, Grok Build und Antigravity CLI. Ist sie aktiviert, zeigt eine Sitzung keine Warnung, wenn ein Limit sie stoppt: Eine Zeile über dem Nachrichtenfeld sagt, wessen Limit erreicht wurde (wie es der Hinweis tut), welches Limit und „Läuft von selbst weiter in …“, mit **Reset verwenden**, wenn das Konto einen hat, und **Abbrechen**.

So funktioniert das Timing, mit dem Schalter oder mit **Beim Zurücksetzen fortsetzen**:

- Die Sitzung ist eine Minute nach dem Zurücksetzen des Limits fällig, so wie der Anbieter es zuletzt gemeldet hat. Die App liest die Nutzung hin und wieder, während eine Sitzung wartet, öfter, je näher das Zurücksetzen rückt, und verschiebt die Zeit, wenn der Anbieter das Zurücksetzen verschiebt.
- Wird das Limit früher aufgehoben (du hast einen Reset verwendet oder dich mit einem anderen Konto angemeldet), läuft die Sitzung sofort weiter. Wurde sie auf diese Weise in den letzten 15 Minuten fortgesetzt und hat das Limit erneut erreicht, versucht sie es noch einmal, sobald diese 15 Minuten vorbei sind (oder beim Zurücksetzen, falls das früher kommt), und der Hinweis sagt, wann das ist. Ein Limit-Reset zu verwenden, setzt sie sofort fort.
- Nur ein Zug, den das Limit wirklich gestoppt hat, wird fortgesetzt, nicht einer, der gerade fertig wurde, als die Nutzung des Tarifs 100 % erreichte. Ein geplantes Fortsetzen entfällt, wenn die Sitzung ohne es weitergeht: Du sendest eine Nachricht oder drückst **Stoppen**, oder ein Zug läuft normal durch. Ein Zug, den der Agent während des Wartens von selbst startet (wenn eine Hintergrundaufgabe oder ein eigener Subagent am selben Limit stoppt), lässt es nicht entfallen. Eine Sitzung, die du mit **Stoppen** angehalten hast, wird nie von selbst fortgesetzt, auch wenn der Fehler des Limits zuerst kam, bis du ihr eine Nachricht sendest.
- **Abbrechen** im Hinweis stoppt ein geplantes Fortsetzen.

Hast du mehr als ein Konto für den Agenten (Claude Code, Codex oder Grok Build), führt [**Bei erreichtem Limit das Konto wechseln**](/settings?s=accounts&find=Switch%20accounts%20at%20a%20limit) die Sitzung stattdessen sofort mit einem anderen Konto weiter und wartet nur, wenn jedes Konto an seinem Limit ist (siehe [Agents, Konten und Modelle](/guide/agents-models#use-all-your-accounts-switch-at-a-limit)). Bei Claude Code kann [**Bei erreichtem Limit API-Guthaben verwenden**](/settings?s=accounts&find=Use%20API%20credit%20at%20a%20limit) sie dann weiterführen, abgerechnet über einen von dir gespeicherten Anthropic-API-Key, statt zu warten (siehe [API-Guthaben verwenden, wenn jedes Konto an seinem Limit ist](/guide/agents-models#use-api-credit-when-every-account-is-at-its-limit)).

## Einen Limit-Reset verwenden

Manche Tarife geben dir Limit-Resets: Codex-Reset-Credits und Claude-Reset-Gutschriften (Grok Build hat keine). Wenn du einen verwendest, werden die Nutzungslimits des Tarifs sofort gelöscht, statt auf ihr Zurücksetzen zu warten.

Jede Karte listet sie unter **Limit-Resets** auf, mit der Anzahl, die du hast. Jeder Reset zeigt seinen Namen (und wie viele Verwendungen noch übrig sind), „Läuft ab in …“ (in Warnfarbe, wenn es weniger als einen Tag entfernt ist) oder „Läuft nicht ab“ und Hinweise wie „Funktioniert, sobald du ein Limit erreichst“ oder „Noch nicht verwendbar“. Ein Reset, den ein anderes Limit zurückhält, sagt, welches, und wann es aufgehoben wird: „Gesperrt, solange dein Wochenlimit aufgebraucht ist (verwendbar in …)“. Manche Claude-Resets löschen nur einen Teil deines Kontingents, sodass sie nicht verwendet werden können, solange dein Wochenlimit aufgebraucht ist; sie werden verwendbar, sobald es zurückgesetzt wurde. Gibt es keine: „Derzeit keine Limit-Resets“, mit dem Zeitpunkt des nächsten, falls der Tarif ihn nennt. Die App prüft die Resets eines Claude-Kontos etwa alle zehn Minuten, da Anthropic häufigere Prüfungen ablehnt, und zeigt dazwischen die zuletzt gelesene Liste, auch nach einem Neustart der App. Ein Reset kann also einige Minuten brauchen, bis er als verwendbar angezeigt wird. Einer, den du verwendest, verschwindet sofort aus der Liste.

1. Klicke neben einem Reset auf **Benutzen** oder in einem Limit-Hinweis auf **Reset verwenden** (er nimmt den ersten Reset in der Liste, der jetzt funktioniert).
2. Lies die Bestätigung. Sie sagt, welcher Reset verwendet wird, wann er abläuft und wie viele übrig bleiben. Bist du an keinem Limit, warnt sie dich („Du bist gerade an keinem Limit“).
3. Klicke auf **Reset verwenden**.

Die App sagt, wie es gelaufen ist, zum Beispiel „Die Nutzungslimits von Codex wurden zurückgesetzt.“, „Claude ist gerade an keinem Nutzungslimit, daher wurde nichts zurückgesetzt.“, „Die Resets kühlen noch ab. Versuche es später erneut.“ oder „Dieser Reset wurde bereits verwendet.“ Wenn es klappt, läuft eine Sitzung, die auf das Limit wartet, sofort weiter.

Claude-Resets setzen voraus, dass Claude Code mit einem Claude-Abo angemeldet ist (nicht mit API-Abrechnung).

## Sehen, was die Agenten im Lauf der Zeit getan haben

Der Tab **Aktivität** (`/stats`) zählt, was die Agenten getan haben, aus den Sitzungen, die die App auf diesem Computer kennt.

Oben:

- **Täglich**, **Wöchentlich**, **Monatlich** oder **Jährlich**: der Zeitraum, den die Zahlen zählen, und ein Balken pro Tag, Woche, Monat oder Jahr in den Diagrammen. Die Seite merkt sich deine Wahl.
- **Alle** oder ein Agent: **Claude**, **Codex**, **Custom** und jeder andere Agent, der hier etwas getan hat (Gemini CLI, OpenCode …).
- Der Chip eines Modells, wenn du unten unter **Nach Modell** ein Modell gewählt hast: Die Seite zählt dann dieses Modell allein. Klicke auf den Chip (sein **✕**), um wieder alle Modelle zu sehen.
- Der Chip eines Projekts, wenn du ein Projekt allein anzeigst (mit **Nur dieses Projekt anzeigen** unten in **Nach Projekt** oder **In der Aktivität ansehen** auf der Seite eines Projekts): Die Seite zählt dann nur die Sitzungen dieses Projekts. Klicke auf den Chip (sein **✕**), um wieder alle Projekte zu sehen.
- **Diagramme** oder **Tabelle**.

Die Zeile daneben nennt den Bereich, den die Diagramme und die Tabelle abdecken (die letzten 30 Tage, die letzten 26 Wochen, die letzten 12 Monate oder seit Beginn deines Verlaufs, oder jedes Jahr), und deine Zeitzone. Tage, Wochen und Monate folgen deiner Zeitzone, und eine Woche beginnt am Montag.

Darunter steht der bisherige Zeitraum, **Heute**, **Diese Woche**, **Diesen Monat** oder **Dieses Jahr**, mit seinen Daten. Die Kacheln zeigen seine Summen:

- **Zeilen hinzugefügt** und **Zeilen entfernt**
- **Eingabetoken** (was die Modelle gelesen haben: neu und aus dem Cache) und **Ausgabetoken** (was sie geschrieben haben)
- **Ausgabegeschwindigkeit**: Token pro Sekunde, während Antworten geschrieben wurden
- **API-Kosten (geschätzt)**: was dieselben Token über die API kosten würden
- **Prompts** (mit der Anzahl der Züge), **Sitzungen**, **Befehle** (mit der Anzahl der Tool-Aufrufe) und **Dateiänderungen**

Der kleine Pfeil auf einer Kachel vergleicht mit dem Zeitraum davor, bis zum gleichen Punkt: An einem Mittwoch um 15:00 Uhr wird diese Woche mit der letzten Woche von Montag bis Mittwoch 15:00 Uhr verglichen; heute mit gestern bis zur gleichen Uhrzeit. Die Zeile neben dem Namen des Zeitraums sagt das („verglichen mit letzter Woche bis zum selben Tag und zur selben Uhrzeit“). Er ist neutral: Mehr ist weder besser noch schlechter.

**Diagramme** zeigt geänderte Zeilen (hinzugefügte nach oben, entfernte nach unten), Eingabetoken (neu und aus dem Cache), Ausgabetoken, Ausgabegeschwindigkeit und kleine Diagramme für Prompts, Sitzungen, Befehle und Dateiänderungen, einen Balken pro Tag, Woche, Monat oder Jahr über den Bereich; der letzte Balken ist der bisherige Zeitraum. **Tabelle** listet dieselben Zahlen pro Zeitraum auf, den neuesten zuerst, mit der Summe für den gesamten Bereich.

Weiter unten, in beiden Ansichten, noch einmal der bisherige Zeitraum, so wie ihn die Kacheln zählen:

- **Nach Agent**: jeder Agent mit Namen (Claude Code, Codex, Custom, Gemini CLI und die anderen, die etwas getan haben), mit Sitzungen, Prompts, Zeilen, Eingabe und Ausgabe.
- **Nach Projekt**: Sitzungen, Zeilen, Eingabe, Ausgabe und API-Kosten jedes Projekts, die teuersten zuerst, und zuletzt **Nicht in einem Projekt** für die Sitzungen ohne Projekt. Eine Sitzung zählt für das Projekt, in dem sie ist, und ein Subagent für das seines Leiters. Klicke auf ein Projekt, um darunter seine Modelle zu sehen, jeweils mit Sitzungen, Eingabe, Ausgabe und API-Kosten; mit **Nur dieses Projekt anzeigen** darunter zählt die ganze Seite nur dieses Projekt (**Nur diese Sitzungen anzeigen** für die Sitzungen ohne Projekt). Bei mehr als zwölf Projekten listet **Alle anzeigen** den Rest auf.
- **Nach Modell**: Sitzungen, Prompts, Eingabe, Eingabe aus dem Cache, Ausgabe und API-Kosten jedes Modells, bei den Modellen von Custom (OpenRouter, Ollama, vLLM …) ebenso wie bei denen von Claude und Codex sowie bei denen von Grok Build und Antigravity CLI, die am Ende jeder Runde melden, was sie verbraucht hat. Klicke auf ein Modell, um die ganze Seite nur für dieses zu sehen. Bei einem Modell ohne bekannten Preis steht stattdessen **einen Preis festlegen**. Fahre mit der Maus über ein Modell für seinen Preis pro Million Token und woher er stammt („dein Preis“ oder „öffentliche Preistabelle“).

Auf einem Smartphone stehen die Kacheln zu zweit in einer Zeile, und einige Tabellenspalten entfallen.

Die Startseite fasst den heutigen Tag in einer Zeile unter dem Nachrichtenfeld zusammen, sobald die Agenten heute etwas getan haben: „Heute · 7 Sitzungen · 12 Dateiänderungen · 0,84 $“, wobei ein Teil, der null ist, weggelassen wird. Das Geld sind die **API-Kosten (geschätzt)** des Tages: Bei einem Tarif (Claude Code, Codex) zahlst du stattdessen die Gebühr deines Tarifs, wie es der Hover-Text sagt. Fahre mit der Maus über die Zeile, um die hinzugefügten und entfernten Zeilen, die Eingabe- und Ausgabetoken und die Prompts zu sehen; klicke darauf, um Aktivität zu öffnen.

## Wie Kosten geschätzt werden

Claude- und ChatGPT-Tarife sind Pauschaltarife. Deshalb zeigt die App, was dieselbe Arbeit zu API-Preisen (Preisen bei Abrechnung nach Nutzung) kosten würde. So siehst du, wie viel du aus einem Tarif herausholst und was ein Modell über die API kosten würde. Dieselbe Schätzung erscheint in der Zeile jeder abgeschlossenen Runde einer Sitzung („≈ $0,12“, mit den Einzelposten unter **Zeit und Kosten**) und in der Zeile **Heute** auf der Startseite; bei einem Tarif weisen beide darauf hin, wenn du mit der Maus darauf zeigst. Sie steht auch bei jedem Projekt: auf seiner Karte auf der Projekte-Seite, für die letzten vier Wochen, und in der Karte **Nutzung** seiner Übersicht (siehe [Übersicht](/guide/projects#overview)).

- Die Preise stammen aus einer öffentlichen Preistabelle (der von LiteLLM), die die App höchstens einmal am Tag abruft und für den Offline-Fall speichert.
- Preise, die du selbst festlegst, haben Vorrang vor der Tabelle.
- Die Tokens jeder Sitzung werden zum Preis ihres Modells berechnet; bei einer Sitzung, in der das Modell gewechselt wurde, gilt das zuletzt verwendete.
- Eingabe aus dem Cache (Text, den das Modell zuvor schon gelesen hat und der aus seinem Cache kommt) wird zum Cache-Preis berechnet, oder zum Eingabepreis, wenn es keinen gibt.
- Modelle ohne bekannten Preis (ein bloßer Familienname wie „opus“ oder ein Modell, das die Tabelle nicht aufführt) zählen in den Summen nichts und zeigen unter **Nach Modell** **einen Preis festlegen** an.

Bei OpenRouter-Modellen werden die Preise automatisch von OpenRouter abgerufen, auch die Preise für Eingaben aus dem Cache. Du musst sie nicht eingeben. Wenn OpenRouter keinen Preis liefert, zeigt **Nach Modell** einen Strich an, statt dich zu bitten, einen festzulegen.

Ausgabenlimits verwenden dieselben Preise, übernehmen aber den eigenen Wert eines Agents, wenn er einen meldet: die Kosten von Claude Code oder das, was OpenRouter für jeden Custom-Aufruf angibt. Ein Modell auf diesem Computer kostet dort nichts.

## Eigenen Preis für ein Modell festlegen

1. Klicke auf dem Tab **Aktivität** oben bei **Nach Modell** auf **Modellpreise** oder neben einem Modell auf **einen Preis festlegen**.
2. Der Dialog **Modellpreise** listet die angezeigten Modelle auf, dazu alle, für die du schon einmal einen Preis festgelegt hast. Jedes hat **Eingabe**, **Aus dem Cache** und **Ausgabe**, in Dollar pro Million Tokens. Leere Felder verwenden den Preis der öffentlichen Tabelle, der grau angezeigt wird.
3. Gib deine Preise ein. Eingabe und Ausgabe sind beide erforderlich; der Cache-Preis ist optional (dann kostet er den Eingabepreis).
4. Um ein Modell zu bepreisen, das nicht aufgeführt ist, gib seine ID unter **Eine andere Modell-ID** ein und klicke auf **Hinzufügen**.
5. Klicke auf **Preise speichern**.

Das Papierkorb-Symbol in einer Zeile (**Preis aus der Tabelle verwenden**) löscht deinen Preis für dieses Modell. Damit ein Modell auf diesem Computer als kostenlos zählt, gib für Eingabe und Ausgabe 0 an.

## Jede Sitzung bleibt erhalten

Die App behält jede Sitzung und ihre Zahlen, unabhängig davon, was das Programm des Agents selbst tut. Claude Code löscht seine Unterhaltungen nach 30 Tagen, sofern nichts anderes festgelegt ist. Deshalb weist die App es an, sie zu behalten (in jedem Claude-Code-Konto, dessen Einstellungen keine Dauer vorgeben), und legt zu jeder Unterhaltungsdatei von Claude Code und Codex eine eigene Verknüpfung an: Eine Unterhaltung, die das Programm des Agents (oder jemand anderes) löscht, kommt zurück, aufgelistet und wie zuvor zu öffnen. Die Verknüpfung ist dieselbe Datei unter einem zweiten Namen und braucht deshalb keinen zusätzlichen Speicherplatz.

Gelöscht wird, was niemand verwendet: Sitzungen, die ein Jahr lang inaktiv waren, werden gelöscht, es sei denn, du änderst das unter [Einstellungen → Allgemein → Inaktive Sitzungen löschen](/settings?s=general&find=Delete%20inactive%20sessions) (siehe [Inaktive Sitzungen löschen](/guide/app#delete-inactive-sessions)). Ihre Zahlen bleiben in der Aktivität erhalten.

Unterhaltungen, die Claude Code vorher gelöscht hat, als die App sie noch nicht behielt, können nicht zurückkommen; der Verlauf der Aktivität beginnt dort, wo die App sie zum ersten Mal erfasst hat.

## Eine Sitzung mit einem Limit für Ausgaben versehen

Ein Ausgabenlimit stoppt eine Sitzung, sobald sie einen festgelegten Betrag zu API-Preisen ausgegeben hat, unabhängig davon, mit welchem Tarif du bezahlst. Subagents, die sie startet, zählen mit.

- Für eine neue Sitzung: auf der Startseite **Optionen** → **Ausgabenlimit**. Wähle 1 $, 5 $, 10 $ oder 25 $, oder gib einen Betrag ein und klicke auf **Set**. Mit **Keine Obergrenze** nimmst du es weg.
- Für eine laufende Sitzung: das Menü der Sitzung (⋯) → **Sitzungseinstellungen** → **Ausgabenlimit**. Der Dialog zeigt, was bisher ausgegeben wurde. Gib ein Limit ein (ab 0,01 $) und klicke auf **Limit festlegen** oder **Veränderung**; mit **Limit entfernen** nimmst du es weg.

Solange ein Limit gesetzt ist, zeigt eine Leiste über dem Nachrichtenfeld „1,20 $ von 5,00 $“, mit **Veränderung**. Wenn das Limit erreicht ist, stoppt der Agent direkt nach dem Modellaufruf, der es erreicht hat, unter der Runde steht der Hinweis „Am Ausgabenlimit gestoppt“, und neue Nachrichten warten, bis du das Limit erhöhst (**Limit erhöhen …**) oder entfernst. Mehr dazu findest du unter [Sitzungen](/guide/sessions).

### Mich bei Checkpoints fragen

Ein Limit, das erst am Ende stoppt, ist ein grobes Werkzeug. Deshalb fragt eine Sitzung mit Limit dich auch unterwegs. Der Dialog **Ausgabenlimit** der Sitzung hat **Mich fragen bei**: die Punkte, an denen der Durchgang anhält und fragt, standardmäßig bei 50 % und 80 % des Limits. Klicke auf einen Punkt, um ihn zu entfernen, oder füge einen eigenen hinzu: einen Anteil („30%“) oder einen Betrag („$2.50“). Du kannst bis zu acht haben, oder gar keinen, wenn du nicht gefragt werden willst. **Checkpoints speichern** übernimmt sie.

Wenn die Sitzung einen Checkpoint erreicht, hält sie an (ihre laufenden Hydor-Subagenten auch), und eine Karte nennt die Sitzung und sagt „Ausgegeben: 3,00 $ von 5,00 $“, mit vier Antworten:

- **Weiterlaufen**: Der Agent macht dort weiter, wo er angehalten hat.
- **Limit erhöhen auf 10,00 $**: verdoppelt das Limit und macht dann weiter.
- **Auf Standard (…) wechseln**: stellt die Sitzung auf die nächstgünstigere [Leistungsstufe](/guide/agents-models#tiers-a-model-for-each-kind-of-job) um und macht weiter. Sie fehlt, wenn es keine gibt oder der Agent sein eigenes Modell behält.
- **Stoppen**: Die Sitzung bleibt gestoppt, und neue Nachrichten warten, bis du das Limit erhöhst oder entfernst.

Antworte auf der Karte in der Unterhaltung, im [Posteingang](/guide/inbox), mit den Buttons der Benachrichtigung oder in einer verknüpften Chat-App (Telegram, Discord und Slack zeigen alle vier Buttons; die Push-Benachrichtigung eines Smartphones zeigt **Weiterlaufen** und **Stoppen**, der Rest wartet in der App). Eine Nachricht, die du stattdessen an die Sitzung schickst, zählt als **Weiterlaufen**, und die Karte verschwindet.

Jeder Checkpoint fragt nur einmal. Überspringt ein Sprung zwei Checkpoints, bekommst du eine Karte. Änderst du das Limit oder die Checkpoints später, fragen die, die schon hinter dem Ausgegebenen liegen, nicht erneut. Die Leiste über dem Nachrichtenfeld zeigt die Checkpoints als Striche und „Pausiert: fragt nach“, solange eine Karte wartet.

Sitzungen, die von selbst laufen (Hydor-Subagenten, geplante Aufgaben, Apps), haben keine Checkpoints, solange du keine festlegst, weil niemand da wäre, der antwortet; sie stoppen wie bisher am Limit selbst.

**Ein Anteil am Fenster deines Plans.** Bei einem Plan (Claude, ChatGPT, Grok oder Google) kann ein Checkpoint auch ein Anteil am Nutzungsfenster des Plans sein: Gib „w30“ ein, und die Sitzung fragt, sobald sie 30 % von zum Beispiel deinem 5-Stunden-Fenster verbraucht hat. Der Dialog sagt, wie viel davon diese Sitzung verbraucht hat und wie hoch das ganze Fenster steht. Hydor zählt den Anstieg, während die Sitzung arbeitet, aber das Fenster ist eine einzige Zahl für dein ganzes Konto, also zählen andere Sitzungen, die gleichzeitig laufen, mit. Lässt sich die Nutzung des Plans nicht lesen, erscheint der Checkpoint als nicht messbar und fragt nie.

## Tages- und Monatsbudgets

Ein Budget ist ein Limit über alle deine Sitzungen: Unter [Einstellungen → Nutzung → Budgets](/settings?s=usage) gibt es ein **Tagesbudget** (es beginnt um Mitternacht neu) und ein **Monatsbudget** (es beginnt am Ersten des Monats neu), beide in der Zeitzone deines Computers und zu API-Preisen, mit allen Sitzungen und Subagenten gezählt. Lass eines leer, wenn du kein Budget willst.

Jedes Budget hat:

- **Checkpoints** (**Tägliche Checkpoints**, **Monatliche Checkpoints**): Anteile oder Beträge des Budgets, standardmäßig 50 % und 80 %. Ein Checkpoint legt eine Karte in den [Posteingang](/guide/inbox) und sendet eine Benachrichtigung; er stoppt nie einen laufenden Durchgang. Die Antworten der Karte sind **Weiterlaufen**, **Tagesbudget erhöhen auf …** (nur für diesen Zeitraum: es verdoppelt sich), **Sitzungen auf günstigere Modelle umstellen** (oder auf die Stufe, die du gewählt hast) und **Neue Durchgänge stoppen**.
- **Am Tageslimit** / **Am Monatslimit**: Was geschieht, wenn das Budget aufgebraucht ist.
  - **Neue Durchgänge stoppen**: Laufende Durchgänge werden beendet; neue Nachrichten warten, bis der Zeitraum endet oder du das Budget erhöhst.
  - **Fragen**: Eine Karte im Posteingang fragt, was zu tun ist, und neue Nachrichten warten auf deine Antwort.
  - **Zu einem günstigeren Modell wechseln**: Jede Sitzung läuft bei ihrer nächsten Nachricht auf einer günstigeren Stufe weiter. **Günstigeres Modell für das Tageslimit** (und für das Monatslimit) wählt die Stufe: standardmäßig Schnell.
- Die Seite zeigt, was im Zeitraum bisher ausgegeben wurde und was übrig ist.

**Weiterlaufen** lässt alle Sitzungen für den Rest des Zeitraums weiterlaufen. Beginnt ein neuer Tag oder Monat, zählt die Ausgabe wieder bei null und das Budget ist wieder offen. Auch wer den Betrag, die Checkpoints oder die Aktion eines Budgets ändert, öffnet es für den laufenden Zeitraum wieder.

## Der Tab Arena

Der Tab **Arena** (`/arena`) zeigt, welche Modelle bei deinen eigenen Aufgaben gewinnen. Auf der Startseite schickt **Optionen** → **Arena** deinen Prompt zusätzlich an ein oder zwei weitere Modelle; du behältst die beste Antwort. Der Tab ordnet die Modelle nach einer Wertung (einer Elo-Zahl, die bei 1000 beginnt) über die von dir entschiedenen Duelle, mit der Angabe, wie oft jedes behalten wurde und wie hoch seine Gewinnquote ist, und listet die letzten Duelle auf, ob entschieden oder noch offen. Siehe [Tiefe Recherche, Zweitmeinungen und mehrere Agents](/guide/research).

## Kann ich die Zahlen zurücksetzen?

Es gibt keine Schaltfläche, um die Aktivität zu leeren. Wenn du eine Sitzung selbst löschst (ihr Menü → **Sitzung löschen**), verschwinden auch ihre Zahlen aus der Aktivität; Sitzungen, die wegen Inaktivität gelöscht wurden, behalten ihre. Die Limits auf dem Tab „Limits“ sind die deiner Tarife: Sie werden nach dem Zeitplan des Anbieters zurückgesetzt oder mit einem [Limit-Reset](#use-a-limit-reset).

## Einen Agent fragen

- „Wie viel von meinem Claude-Tarif ist diese Woche noch übrig, und wann wird er zurückgesetzt?“
- „Wie viel von meinem Grok-Tarif ist diese Woche noch übrig?“
- „Wie viel von meinem Antigravity-CLI-Tarif ist noch übrig, und wann wird er zurückgesetzt?“
- „Schalte das Fortsetzen von Sitzungen nach Nutzungslimits ein.“
- „Setze meine Sitzung ‚Auth überarbeiten‘ fort, wenn das Codex-Limit zurückgesetzt wird.“
- „Was hätte die Arbeit des letzten Monats zu API-Preisen gekostet, aufgeschlüsselt nach Modell?“
- „Was hat jedes meiner Projekte diesen Monat zu API-Preisen gekostet, und mit welchen Modellen?“
- „Wie schneidet diese Woche bisher im Vergleich zur letzten ab?“
- „Warum zeigt die Zeile Heute auf meiner Startseite 3,10 $ an, obwohl ich einen Tarif habe?“
- „Zähle meine Ollama-Modelle in den Kostenschätzungen als kostenlos.“
- „Wie viel hat Custom diesen Monat geleistet, und mit welchen Modellen?“
- „Lösche Sitzungen nach zwei Jahren Inaktivität statt nach einem.“
- „Zeig mir meine OpenRouter-Nutzung und -Kosten, ohne Modellpreise einzugeben.“
- „Setze ein Ausgabenlimit von 5 $ auf diese Sitzung und frag mich bei 30 %, 60 % und 90 %.“
- „Frag mich, wenn diese Sitzung 30 % meines 5-Stunden-Fensters bei Claude verbraucht hat.“
- „Lege ein Tagesbudget von 20 $ für alle meine Sitzungen fest und stelle sie auf Schnell um, wenn es aufgebraucht ist.“
- „Lege ein Monatsbudget von 300 $ fest, das mich bei 50 % und 80 % fragt.“
- „Wie viel vom heutigen Budget habe ich schon ausgegeben?“
