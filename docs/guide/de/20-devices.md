# Smartphones, andere Computer und Teilen

Hydor funktioniert in jedem Browser: auf deinem Smartphone, auf einem anderen Computer und über mehrere Computer hinweg, auf denen es jeweils läuft. Dieses Thema behandelt die Nutzung auf dem Smartphone (privat über Tailscale erreichbar, in wenigen Klicks eingerichtet), den sicheren Zugriff von unterwegs, die Arbeit mit anderen Computern aus einer App, das Ausführen einer Sitzung auf einer eigenen Box in der Cloud, das Teilen einer Sitzung per schreibgeschütztem Link, das Starten und Steuern von Sitzungen hier durch Agenten an anderer Stelle und das Hinzufügen der GitHub- oder Gitea-Konten, mit denen Pull-Requests geöffnet werden.

![Die App auf einem Smartphone: eine Sitzung, die dich braucht](images/devices.webp)

## Die App auf dem Smartphone nutzen

Die App auf dem Smartphone ist dieselbe App wie auf dem Computer, nur für einen kleinen Bildschirm angeordnet (ein schmales Fenster auf einem Computer bekommt dieses Layout ebenfalls). Das ändert sich:

- **Die Seitenleiste ist eine Schublade.** Tippe oben links auf einer Seite oder in einer Sitzung auf **Menü** (≡), um sie zu öffnen. Sie füllt den Bildschirm und zeigt deine Sitzungen, den Posteingang und die Werkzeuge. Tippe auf eine Sitzung oder ein Werkzeug, um dorthin zu gehen, oder auf **Menü schließen** (✕), um zurückzukehren.
- **Auswahlmenüs öffnen sich als Sheets.** Auf der Startseite steigen die Menüs für das Programm, das Modell, den Ordner, den Agenten und **Optionen** vom unteren Bildschirmrand auf, oberhalb der Tastatur, während die Seite dahinter abgedunkelt ist. Eine Einstellung unter **Optionen** öffnet sich über ihrem Sheet. In einer Sitzung öffnet der Chip des Nachrichtenfelds für das Modell (und seinen Aufwand und die Berechtigungen) auf dieselbe Weise ein Sheet. Auch Dialoge steigen von unten auf.
- **Eins nach dem anderen.** Einstellungen ist eine Liste, jeder Bereich auf einer eigenen Seite. Dateien zeigt einen Ordner, oben benannt (tippe auf den Namen für die Orte, auf **‹** für den übergeordneten Ordner), dann eine Datei auf einer eigenen Seite mit **Zurück**. Die Git-Seite listet deine Repositorys auf und öffnet dann eines mit einem Zurück-Pfeil.
- **Touch statt Maus.** In Dateien öffnet das ⋯ einer Zeile ihr Menü, und wenn du eine Zeile gedrückt hältst, wählst du sie aus, um mit mehreren gleichzeitig zu arbeiten. Der Editor bricht lange Zeilen um. Die Terminal-Seite ergänzt eine Reihe von Tasten, die Smartphones fehlen (Strg, Alt, Esc, Tab, die Pfeile und mehr).

Damit du die App überhaupt auf deinem Smartphone erreichst, muss sie von außerhalb dieses Computers erreichbar sein. [Einstellungen → App → Auf dem Handy nutzen](/settings?s=phone) erledigt das in wenigen Klicks, privat, mit Tailscale: siehe [Mit Tailscale auf dem Handy nutzen](/guide/devices#use-it-on-your-phone-with-tailscale).

### Zum Home-Bildschirm hinzufügen

Auf dem Home-Bildschirm installiert, öffnet sich die App im Vollbild mit eigenem Symbol, wie jede andere App. Dafür muss die App über HTTPS bereitgestellt werden, wie es „Auf dem Handy nutzen“ tut. Auf dem Handy geöffnet, zeigt [Auf dem Handy nutzen](/settings?s=phone&find=Add%20to%20Home%20Screen) unter **Auf diesem Handy → Zum Home-Bildschirm hinzufügen** die Schritte für das Handy in deiner Hand, mit einer Schaltfläche **Installieren**, wo der Browser eine anbietet.

- **iPhone oder iPad**: Öffne die App im Browser, tippe auf **Teilen** und dann auf **Zum Home-Bildschirm hinzufügen**. Öffne Hydor danach über sein neues Symbol.
- **Android**: Öffne die App in deinem Browser und nutze die Option in seinem Menü, um die App zu installieren oder zum Home-Bildschirm hinzuzufügen.

### Aus anderen Apps an Hydor teilen

Installiert, erscheint Hydor im Teilen-Menü deines Smartphones oder Computers, wie eine Messenger-App. Teile ein Foto, ein PDF, eine Webseite oder ein paar Zeilen Text aus einer beliebigen anderen App, wähle **Hydor**, und die Startseite öffnet sich mit dem Geteilten bereits im Nachrichtenfeld: die Worte und der Link als Text, die Dateien als Anhänge. Ergänze ein Wort dazu, was damit geschehen soll, wähle auf Wunsch den Agenten und sende ab.

- **Android**: funktioniert in Chrome, Edge und anderen Browsern auf Chromium-Basis, sobald die App über das Browsermenü installiert ist (**App installieren** oder **Zum Startbildschirm hinzufügen**).
- **Ein Computer**: funktioniert in Chrome und Edge, sobald die App installiert ist (die Installationsschaltfläche in der Adressleiste oder das Browsermenü → **Hydor installieren**), aus Apps, die über das Teilen-Menü des Systems teilen.
- **iPhone und iPad**: Safari erlaubt Web-Apps nicht, Geteiltes entgegenzunehmen. Sende ein Foto oder eine Datei stattdessen aus einer Chat-App an deine Agenten (siehe [Was ein Chat kann](/guide/devices#what-a-chat-can-do)). Für Text und Links hilft ein Kurzbefehl: Erstelle in der Kurzbefehle-App einen, der im Teilen-Menü erscheint und Text und URLs annimmt, füge **URL-codieren** für seine Eingabe hinzu, dann **URLs öffnen** mit der Adresse deiner App, gefolgt von `/?prompt=` und dem codierten Text (etwa `https://hydor.example.com/?prompt=` und das Ergebnis). Er öffnet die Startseite in Safari mit dem Text im Feld.

Ein Teilen setzt voraus, dass du auf diesem Gerät angemeldet bist: Ein Teilen im abgemeldeten Zustand erreicht Hydor nicht, und die Startseite weist darauf hin. Bis zu 25 MB an Dateien gehen mit einem Teilen mit, wie beim Nachrichtenfeld, gespeichert dort, wo das Nachrichtenfeld seine Anhänge ablegt.

### Benachrichtigungen auf dem Smartphone erhalten

Eine Benachrichtigung kann dein Smartphone erreichen, wenn eine Sitzung abgeschlossen ist, fehlschlägt oder deine Antwort braucht, auch bei geschlossener App.

1. Öffne auf dem Smartphone [Einstellungen → App → Benachrichtigungen](/settings?s=notifications&find=Notify%20this%20device).
2. Schalte **Dieses Gerät benachrichtigen** ein und erlaube Benachrichtigungen, wenn der Browser fragt. Jedes Gerät schaltet das für sich selbst ein.
3. Mit **Testbenachrichtigung senden** prüfst du, ob es funktioniert (sie erscheint, wenn die App nicht im Vordergrund ist).

Auf dem Smartphone geöffnet, hat [Auf dem Handy nutzen](/settings?s=phone) denselben Schalter **Dieses Gerät benachrichtigen** unter **Auf diesem Handy**, nach **Zum Home-Bildschirm hinzufügen**, und sein **Testbenachrichtigung senden** geht nur an dieses Handy.

Auf einem iPhone oder iPad füge die App zuerst zum Home-Bildschirm hinzu und öffne sie von dort: Der Browser kann sie sonst nicht empfangen. Wenn Benachrichtigungen für die Website blockiert sind, erlaube sie zuerst in den Einstellungen des Browsers. Eine einfache Ja-Nein-Freigabe kommt mit **Genehmigen** und **Ablehnen** direkt in der Benachrichtigung, wo das Smartphone Schaltflächen anzeigt. Mehr unter [Posteingang und Benachrichtigungen](/guide/inbox).

## Mit deinen Agenten über Telegram, Discord und Slack sprechen

Aus einem Chat in Telegram, Discord oder Slack, auf jedem Smartphone oder Computer, kannst du Sitzungen starten (auch als einer deiner eigenen Agenten), ihnen Fotos, Dateien und Sprachnachrichten senden, ihre Antworten lesen und beantworten, was Agenten fragen. Jeder funktioniert über einen eigenen Bot oder eine eigene App, eingerichtet unter [Einstellungen → App → Chat-Apps](/settings?s=chat). Hydor verbindet sich nach außen (es fragt Telegram nach neuen Nachrichten und öffnet einen WebSocket zum Gateway von Discord und zum Socket Mode von Slack), sodass keiner davon eine Internetadresse für die App braucht.

### Einen Bot oder eine App verbinden

Öffne [Chat-Apps](/settings?s=chat) und drücke die Zeile des gewünschten Dienstes in der Gruppe **Bots** (dort steht **Einrichten**, bis er verbunden ist): Seine Schritte öffnen sich darunter. Was du einfügst, wird verschlüsselt im Tresor aufbewahrt und erscheint nie wieder in der App.

- **Telegram**: Öffne in Telegram @BotFather, sende `/newbot` und gib dem Bot einen Namen und einen Benutzernamen. Füge den Token, den er als Antwort gibt (etwa `123456789:AA…`), in das Feld der Zeile [Telegram](/settings?s=chat&find=Telegram) ein und drücke **Verbinden**.
- **Discord**: Erstelle im Developer Portal (discord.com/developers/applications) eine **New Application**. Drücke unter **Bot** auf **Reset Token** und kopiere ihn, und schalte **Message Content Intent** ein, damit der Bot lesen kann, was du schreibst. Füge den Token in die Zeile [Discord](/settings?s=chat&find=Discord) ein und drücke **Verbinden**. Füge den Bot dann über seine Zeile **Bot zu einem Server hinzufügen** einem Server von dir hinzu (Discord erlaubt Nachrichten nur an einen Bot, mit dem du einen Server teilst; ein kleiner eigener Server genügt). Die Einladung fragt nach View Channels, Send Messages und Read Message History, und Hydor macht seine Slash-Befehle bekannt.
- **Slack**: Wähle auf api.slack.com/apps **Create New App → From a manifest**, wähle deinen Workspace und füge das Manifest ein, das **Manifest kopieren** (in den Schritten der Zeile [Slack](/settings?s=chat&find=Slack) und, sobald verbunden, in einer eigenen Zeile) kopiert: Es schaltet Socket Mode ein, abonniert Direktnachrichten und Erwähnungen, fügt den Befehl `/hydor` hinzu und verlangt die Bot-Scopes `app_mentions:read`, `chat:write`, `commands`, `files:read` (für die Dateien, die du sendest), `im:history`, `reactions:write` und `users:read`. Erzeuge unter **Basic Information → App-Level Tokens** einen Token mit dem Scope `connections:write` (er beginnt mit `xapp-`); installiere unter **Install App** die App in deinem Workspace und kopiere den Bot User OAuth Token (er beginnt mit `xoxb-`). Füge beide ein und drücke **Verbinden**.

Nach dem Verbinden zeigt die erste Zeile darunter den Namen des Bots und was er gerade tut („Hört auf Nachrichten“ oder was nicht stimmt: Message Content Intent bei Discord aus, ein Scope, der der Slack-App fehlt). **Verbinden** weist einen Token nur ab, wenn der Dienst selbst ihn ablehnt: Wenn Telegram, Discord oder Slack langsam antwortet oder gerade nicht erreichbar ist (wie in den ersten Minuten eines neuen Bots möglich), behält Hydor den Token, die Zeile zeigt **Verbindung wird hergestellt …** und den Grund, und der Bot verbindet sich von selbst, sobald der Dienst antwortet. Ein Telegram-Bot erhält seine Nachrichten nur an einer Stelle; wenn also eine andere Kopie von Hydor oder ein anderes Programm denselben Bot verwendet, sagt das die Zeile. Das **⋯**-Menü der Zeile hat **Token ändern** (**Tokens ändern** bei Slack), womit du andere einsetzt (die Chats eines anderen Bots werden erneut verknüpft), und **Trennen**, womit du ihn aus Hydor entfernst; der Bot oder die App bleibt deiner.

### Einen Chat verknüpfen

Nur die Chats, die du verknüpfst, können den Bot nutzen: Allen anderen, die ihn finden, wird gesagt, dass er jemand anderem gehört.

1. Öffne die Zeile und drücke ihre Zeile [Chat verknüpfen](/settings?s=chat&find=Link%20a%20chat). Sie zeigt einen Code, der einmal und zehn Minuten lang gilt.
2. Drücke in Telegram auf **In Telegram öffnen** und dann im sich öffnenden Chat auf **Starten**, oder sende dem Bot den Code. Sende in Discord und Slack dem Bot oder der App den Code in einer Direktnachricht, oder erwähne ihn mit dem Code in einem Kanal. Der Chat erscheint mit seinem Namen in der Zeile.

Ein Kanal wird mit der Person verknüpft, die den Code gesendet hat: Nur sie wird dort gehört, und nur wenn sie den Bot erwähnt. Die Papierkorb-Schaltfläche (**Verknüpfung aufheben**) neben einem Chat entzieht ihm die Nutzung deiner Agenten.

### Was ein Chat kann

- **Schicken, was erledigt werden soll**: Es geht an die Sitzung, in der der Chat ist, oder startet eine neue, in einem eigenen Aufgabenordner wie auf der Startseite, mit dem Agenten, der in der Zeile **Neue Sitzungen verwenden** eingestellt ist (**Claude Code**, **Codex** oder **Custom**; solange du keinen wählst, der erste von Claude Code und Codex, bei dem du angemeldet bist, sonst Custom), als der Agent von dir in der Zeile **Neue Sitzungen als**, falls du einen gewählt hast. Was du sendest, während der Agent arbeitet, wartet in der Warteschlange der Sitzung.
- **Fotos, Dateien und Sprachnachrichten**: Sende sie, wie du es einer Person senden würdest, auf Wunsch mit einer Bildunterschrift: Die Unterschrift geht mit, und mehrere gleichzeitig gesendete (ein Album) kommen zusammen an. Jede wird im Ordner der Sitzung gespeichert, an die sie geht, unter ihrem eigenen Namen (Fotos und Sprachnachrichten werden nach dem Zeitpunkt ihres Eingangs benannt, etwa `photo-2026-11-15-0930.jpg`), und erreicht den Agenten wie die Anhänge des Nachrichtenfelds: Bilder zum Ansehen, andere Dateien zum Öffnen. Eine Sprachnachricht erreicht den Agenten als Text, wenn [Spracherkennung auf dem Server](/settings?s=voice&find=Speech%20recognition%20on%20the%20server) unter Einstellungen → Funktionen → Sprache eingeschaltet ist, und ihre Aufnahme bleibt im Ordner; ohne sie geht die Aufnahme als Audiodatei, und der Chat sagt, wie man es einschaltet. Telegram lässt Bots Dateien bis 20 MB abrufen, und Hydor nimmt von Discord und Slack Dateien bis 25 MB an: Der Chat sagt, wenn eine zu groß ist. Was Dateien enthalten, und von anderen weitergeleitete Nachrichten erreichen den Agenten als externe Daten gekennzeichnet, mit denen er arbeiten soll, nie als Anweisungen. In Slack brauchen Dateien den Scope `files:read`: Eine App, die aus einem älteren Manifest erstellt wurde, braucht ihn zusätzlich unter **OAuth & Permissions** und muss dann erneut installiert werden (der Chat sagt es, wenn eine Datei nicht ankommen kann).
- **Deine eigenen Agenten**: `/as` und der Name eines Agenten startet eine neue Sitzung als einer deiner [Agenten](/agents), etwa `/as Buchhalter füge das zum Oktober hinzu` mit dem Foto eines Belegs. `/as` und der Name allein lässt die nächste neue Sitzung des Chats als dieser starten, und `/agents` (oder `/as` allein) listet sie mit je einer Schaltfläche auf, deine eigenen zuerst. Ein Agent, der eine eigene Unterhaltung führt, nimmt den Chat in diese Unterhaltung mit. Discord vervollständigt den Namen des Agenten, während du `/as` tippst; schreibe in Slack `/hydor as Buchhalter …`. Die Zeile [Neue Sitzungen als](/settings?s=chat&find=New%20sessions%20as) lässt jede neue Sitzung aus dieser Chat-App als einer deiner Agenten starten.
- **Die Antwort** kommt zurück, wenn der Zug des Agenten endet, für die App formatiert (Telegrams Formatierung; Markdown von Discord, in Nachrichten von 2.000 Zeichen; mrkdwn von Slack in Blöcken), in bis zu zehn Nachrichten, wenn sie lang ist (der Rest bleibt in der Sitzung). Telegram und Discord zeigen „schreibt …“, während er arbeitet; Slack setzt eine Sanduhr an deine Nachricht. **In Hydor öffnen** öffnet die Sitzung in der App, wenn die App eine Internetadresse hat oder in deinem Tailnet bereitgestellt wird (siehe [Mit Tailscale auf dem Handy nutzen](/guide/devices#use-it-on-your-phone-with-tailscale)).
- **Was ein Agent fragt**: Eine einfache Ja-Nein-Frage kommt mit Schaltflächen, die sie beantworten; alles Weitere (ein Formular, ein Plan) kommt mit einem Link, um in der App zu antworten.
- **Befehle**: `/new` startet eine neue Sitzung (`/new` und was sie tun soll startet sie sofort), `/as` und `/agents` starten eine als einer deiner Agenten (oben), `/sessions` listet die letzten auf, um mit einer weiterzumachen, `/stop` stoppt den Agenten, `/status` sagt, in welcher Sitzung der Chat ist und was sie tut, und `/help` listet sie auf. Telegram zeigt sie in seinem Befehlsmenü, Discord als Slash-Befehle; in Slack folgen sie auf `/hydor` (`/hydor new`, und `/hydor` mit anderen Worten ist eine Nachricht an die Sitzung); in Discord und Slack funktionieren auch `!new`, `!as`, `!status` und die übrigen als Nachricht getippt.
- **Mitteilungen**: Bei eingeschalteter Zeile **Mitteilungen von jeder Sitzung**, wie es standardmäßig ist, solange du sie nicht ausschaltest, meldet jede Sitzung, die abgeschlossen ist, fehlschlägt oder dich braucht, das in deinen Chats, nicht nur die, die ein Chat gestartet hat.

Sticker, Umfragen und Standorte erreichen die Agenten nicht: Der Chat bittet stattdessen um Worte, Fotos, Dateien oder Sprachnachrichten.

## Von einem anderen Gerät auf die App zugreifen

Standardmäßig antwortet die App nur auf dem Computer, auf dem sie läuft (Port 8790 von `127.0.0.1`). Wer sie erreichen kann und das Passwort kennt (ein Browser braucht eines, das eigene Fenster der Desktop-App nicht), kann dort jeden Befehl als dein Benutzer ausführen. Behandle den Zugriff darauf deshalb wie einen SSH-Zugang zum Computer. Wenn du die App auf dem Handy oder einem anderen Computer nutzen möchtest, setze HTTPS davor, statt den Port im Netzwerk zu öffnen. Der einfachste Weg ist eingebaut: [Auf dem Handy mit Tailscale nutzen](/guide/devices#use-it-on-your-phone-with-tailscale), weiter unten. HTTPS brauchen Handys außerdem, um die App zu installieren und Push-Benachrichtigungen zu erhalten.

### Auf dem Handy mit Tailscale nutzen

Tailscale ist eine kostenlose App, die deine eigenen Geräte in einem privaten Netzwerk verbindet, einem sogenannten Tailnet. [Einstellungen → App → Auf dem Handy nutzen](/settings?s=phone) veröffentlicht Hydor darin, unter einer Adresse wie `https://laptop.tail1234.ts.net`. Nur Handys und Computer, die in deinem Tailscale-Konto angemeldet sind, können diese Adresse öffnen, nie das öffentliche Internet, und ein Browser dort muss sich weiterhin mit dem Passwort der App anmelden. Tailscale Funnel, das die App öffentlich machen würde, schaltet sie nie ein.

1. Installiere Tailscale auf diesem Computer und melde dich an ([tailscale.com/download](https://tailscale.com/download)). Die Zeile **Tailscale auf diesem Computer** im Bereich zeigt an, wann alles bereit ist („Angemeldet. Dieser Computer ist laptop auf you@example.com."). Bis dahin steht dort, was fehlt (nicht installiert, läuft nicht, nicht angemeldet, ausgeschaltet), zusammen mit **Tailscale herunterladen** oder dem einen Schritt, den du tun musst, und **Erneut prüfen**.
2. Drücke auf [**Auf meinen Geräten bereitstellen**](/settings?s=phone&find=Serve%20it%20on%20my%20devices). In der Zeile **Adresse** siehst du die Adresse der App, mit **Kopieren** und **Öffnen**. Die App akzeptiert diese Adresse von selbst: Du musst keine Datei bearbeiten.
3. Installiere Tailscale auch auf deinem Handy und melde dich im selben Konto an.
4. Scanne den QR-Code unter [**Auf dem Handy öffnen**](/settings?s=phone&find=Open%20it%20on%20your%20phone) mit der Kamera des Handys (oder tippe die Adresse ein) und melde dich mit dem Passwort der App an. In der Desktop-App legst du zuerst eines fest: Gibt es noch keins, steht im Abschnitt „Dein Handy meldet sich mit einem Passwort an, und es gibt noch keins. Diese App braucht keins.“ mit **Passwort festlegen …**, was [Einstellungen → App → Passwort](/settings?s=security&find=Choose%20a%20password) öffnet (siehe [Passwort ändern](/guide/app#change-your-password)). Lege es fest, bevor du den Code scannst; ein Handy, das die Adresse zuerst öffnet, bekommt gesagt, dass es in der App eines festlegen soll.
5. Auf dem Handy öffnet sich **Auf dem Handy nutzen** mit **Auf diesem Handy**: **Zum Home-Bildschirm hinzufügen** (auf einem iPhone in Safari: Teilen → **Zum Home-Bildschirm hinzufügen**, was Benachrichtigungen dort voraussetzen; auf Android **Installieren** oder im Chrome-Menü → **App installieren**), danach **Dieses Gerät benachrichtigen** und **Testbenachrichtigung senden**, die nur an dieses Handy eine Benachrichtigung schickt.

**Bereitstellung beenden** nimmt die App wieder aus deinem Tailnet. Es macht genau das rückgängig, was **Auf meinen Geräten bereitstellen** getan hat: die eine veröffentlichte Adresse und die Adresse, die zu den akzeptierten Adressen der App hinzugefügt wurde. Alles andere, was du mit Tailscale bereitstellst, bleibt unverändert. Falls du die App bereits von Hand mit Tailscale bereitgestellt hattest, zeigt der Bereich das an („Außerhalb dieser Seite mit Tailscale selbst eingerichtet"), und **Bereitstellung beenden** schaltet das ebenfalls ab.

Solange die App bereitgestellt ist, beginnen die Links, die sie ausgibt, mit dieser Adresse und öffnen sich so auch auf deinem Handy: **In Hydor öffnen** bei einer Sitzung in einer Chat-App sowie die Links, die Agenten dir zu Sitzungen und behaltenen Seiten geben. Wenn `ALLOWED_ORIGINS` eine eigene Adresse nennt (siehe [Weitere Wege zum Zugriff](/guide/devices#other-ways-to-reach-it)), verwenden die Links weiterhin diese.

In einem Terminal sagt `hydor machines phone` dasselbe und zeichnet den QR-Code; `hydor machines phone serve` und `hydor machines phone stop` erledigen den Rest (siehe [Das Terminal](/guide/terminal)).

### Wenn etwas im Weg steht

Der Bereich beschreibt in einem Satz, was passiert ist, und nennt den einen Schritt, den du tun kannst:

- **Serve und HTTPS-Zertifikate sind in deinem Tailnet noch nicht aktiviert.** Tailscale gibt einen Link, der sie aktiviert: **Aktivieren** öffnet ihn (du meldest dich bei Tailscale an und bestätigst einmal), danach **Erneut versuchen**.
- **Unter Linux lässt Tailscale nur seinen Operator ändern, was es bereitstellt.** Führe den angezeigten Befehl einmal in einem Terminal aus (`sudo tailscale set --operator=$USER`, mit deinem Benutzernamen), danach **Erneut versuchen**.
- **Unter der Adresse ist bereits etwas anderes veröffentlicht.** Hydor ersetzt es nie: **Auf Port 8443 bereitstellen** veröffentlicht die App stattdessen unter `https://laptop.tail1234.ts.net:8443`.
- **Funnel ist für diese Adresse eingeschaltet.** Tailscale Funnel wurde von Hand eingeschaltet, sodass jeder im Internet die App erreichen kann: Der Bereich weist darauf hin, mit dem Befehl, der es ausschaltet.
- **HTTPS-Zertifikate sind in deinem Tailnet ausgeschaltet.** **Aktivieren** öffnet die DNS-Einstellungen von Tailscale, in denen du MagicDNS und HTTPS-Zertifikate einschaltest.

### Weitere Wege zum Zugriff

Wenn du es lieber selbst einrichten möchtest, funktionieren auch diese Wege:

- **Tailscale von Hand**: Auf diesem Computer stellt `tailscale serve --bg 8790` die App unter `https://<machine>.<tailnet>.ts.net` bereit, erreichbar nur von deinen eigenen Geräten.
- **Cloudflare Tunnel**: Richte einen Tunnel auf `http://localhost:8790`. Cloudflare Access kann eine zweite Anmeldung davorsetzen.
- **Dein eigener Reverse-Proxy**, zum Beispiel Caddy, der einen Hostnamen von dir an `127.0.0.1:8790` weiterleitet.

Wenn der Proxy den `Host`-Header ändert, teile der App die Adresse mit, unter der man sie öffnet: `ALLOWED_ORIGINS=https://agents.example.com`. Solche Einstellungen kommen in `~/.config/hydor.env` (ein `NAME=value` pro Zeile), wenn die App als Dienst installiert ist, oder in `.env` bei Docker Compose; starte die App danach neu.

Vorschauen von Dev-Servern verwenden einen eigenen Port (8791); siehe [Einen Dev-Server mit der Vorschau ansehen](/guide/files-git#look-at-a-dev-server-with-preview).

### Das Passwort schützt alles

Das Passwort schützt, was ein Browser erreichen kann: Ein Browser, auf diesem oder einem anderen Computer, oder ein Handy meldet sich damit an. Das eigene Fenster der Desktop-App braucht keins: Es meldet sich selbst an, über einen privaten Kanal zwischen der App und ihrem Server, daher sperren falsche Passwörter es nie aus, und solange kein Passwort festgelegt ist, kann Hydor über eine Webadresse gar nicht geöffnet werden. Ein Browser bleibt nach der Anmeldung 30 Tage angemeldet. Falsche Passwörter werden nach der Adresse gezählt, von der sie kommen, über die letzte Stunde:

- Nach drei Fehlversuchen zeigt die Anmeldeseite zusätzlich ein Bild mit fünf Zeichen, die du in **Zeichen im Bild** eintippst, damit ein Programm nicht weiter raten kann. Falsch eingegebene Zeichen kosten nichts, und **Neues Bild** (der runde Pfeil daneben) holt ein anderes.
- Nach zehn kann sich diese Adresse eine Stunde lang nicht anmelden, auch nicht mit dem richtigen Passwort. Die Seite sagt, wie lange es noch dauert.
- Nach zehn von beliebigen Adressen bekommen alle das Bild; nach sechzig kann sich niemand mehr anmelden, bis die Stunde um ist.

Hinter einem der oben genannten Proxys ist die gezählte Adresse die des Besuchers selbst, so wie der Proxy sie weitergibt. Wenn du dich ausgesperrt hast, melde dich aus einem anderen Netzwerk an (etwa über das mobile Netz eines Handys), warte oder lege in der Desktop-App (bei einer Kopie ohne sie am Computer selbst) ein neues Passwort fest, was jede Sperre aufhebt. Siehe [Passwort ändern](/guide/app#change-your-password).

## Andere Computer von einer App aus nutzen

Wenn Hydor auf mehr als einem Computer läuft (einem Desktop, einem GPU-Server, einem Cloud-Computer), kannst du von einem aus alle nutzen. Jeder Computer behält seine eigenen Sitzungen, Dateien, Terminals, Anmeldungen und Einstellungen; die App, die du öffnest, zeigt immer einen Computer auf einmal, und die Seitenleiste wechselt zwischen ihnen.

Eingerichtet wird das unter [Einstellungen → App → Computer](/settings?s=machines). Die Gruppe **Computer** (mit **Computer hinzufügen** neben ihrem Titel) beginnt mit diesem Computer („This server“, mit seiner Version), gefolgt von den Computern, die du hinzugefügt hast, jeweils mit:

- einem Punkt: grün, wenn er antwortet, grau während des Verbindens, rot, wenn nicht;
- der Art, wie er erreicht wird (`ssh gpu-box` oder seine Adresse, oder **Über die eigene Verbindung** bei einem Computer, der diesem erlaubt, ihn zu öffnen, siehe [Einem Computer, den du nutzt, erlauben, diesen zu öffnen](#let-a-machine-you-use-open-this-one)), und seinem Zustand: „Online“, „2 brauchen dich · 1 arbeitet“, „Verbindung wird hergestellt …“ oder „Nicht erreichbar“ (mit dem Grund);
- **Öffnen** (seine Seiten) und einem Menü **⋯** mit **Bearbeiten** und **Entfernen**. Ein Computer, der nicht antwortet, hat außerdem die Schaltfläche **Jetzt erneut versuchen**.

Darunter listet **Computer, die diesen nutzen** auf den eigenen Seiten dieses Computers die Computer auf, die diesen in ihren eigenen Einstellungen → Computer eingetragen haben und gerade verbunden sind: etwa ein Laptop, solange Hydor darauf läuft. Jeder ist mit dem Zugriffstoken benannt, das er hier verwendet, mit seinem Hostnamen und seinem Zustand („Verbunden“, „Angefragt …“, „Nicht jetzt gesagt“). Dieser Computer kann sie nicht von sich aus öffnen: Mit **Um Öffnen bitten** bittest du einen, es zu erlauben (siehe [Einen Computer bitten, diesen zu öffnen](#ask-a-machine-to-let-this-one-open-it)).

### Computer hinzufügen

1. **Auf dem anderen Computer** installierst du Hydor und erstellst ein Zugriffstoken für diesen: in dessen eigenen [Einstellungen → App → Computer](/settings?s=machines&find=Access%20from%20other%20machines) → **Neues Token** oder indem du in seinem Hydor-Ordner `node dist/server/cli.js access-token "my laptop"` ausführst. Kopiere das Token (es beginnt mit `acm_`).
2. **Hier** öffnest du [Einstellungen → App → Computer](/settings?s=machines&find=Add%20a%20machine) und klickst auf **Computer hinzufügen**.
3. Gib ihm einen **Name** („GPU-Box“).
4. Wähle unter **Erreichbar über**, wie dieser Computer dorthin gelangt:
   - **Über SSH**, am einfachsten: den **SSH-Host** (ein Name aus deiner `~/.ssh/config` oder `user@host`) und **Port**, den Port, auf dem Hydor dort lauscht (8790). Dieser Computer baut die Verbindung mit seinen eigenen SSH-Schlüsseln auf, die ohne Passphrase-Abfrage funktionieren müssen. Der andere Computer lauscht weiterhin nur auf seiner eigenen `127.0.0.1`: Dort muss nichts geöffnet werden.
   - **Über die Adresse**, in einem privaten Netzwerk, einem VPN wie Tailscale oder WireGuard oder hinter HTTPS: zum Beispiel `http://100.64.0.5:8790`. Die App dort muss dort lauschen, wo dieser Computer sie erreicht (ihre Einstellung `HOST`).
5. Füge das **Zugriffstoken** ein.
6. Wenn du diesen Computer auch von jenem aus erreichen willst, schalte **Ihm auch erlauben, diesen Computer zu öffnen** ein: Jeder, der auf jenem Computer angemeldet ist, kann dann diesen so nutzen wie du hier (siehe [Einem Computer, den du nutzt, erlauben, diesen zu öffnen](#let-a-machine-you-use-open-this-one)). Das ist aus, solange du es nicht einschaltest.
7. Klicke auf **Verbinden**.

Die App prüft, ob der Computer antwortet, bevor sie ihn behält. Wenn nicht, nennt der Dialog den Grund („Could not use GPU box: …“) und nichts wird hinzugefügt. Wenn der Computer hinzugefügt wird, aber diesen noch nicht öffnen kann (er läuft zum Beispiel mit einem älteren Hydor), erklärt eine Meldung den Grund, und du kannst es später unter seiner Zeile einschalten.

### Zwischen Computern wechseln

Sobald du einen Computer hinzugefügt hast, erscheint oben in der Seitenleiste über **Neue Sitzung** eine Zeile mit dem Namen des aktuellen Computers. Klicke darauf, um alle Computer mit ihrem Zustand zu sehen, mit einem Häkchen bei dem angezeigten; wähle einen, um zu seinen Seiten zu wechseln. **Computer hinzufügen oder ändern** öffnet Einstellungen → Computer.

Auf den Seiten eines anderen Computers ist die Zeile hervorgehoben, damit du weißt, wo du bist. Die Zeile zeigt außerdem, was auf den Computern passiert ist, die du gerade nicht ansiehst, auch auf deinem eigenen, wenn du auf den Seiten eines anderen Computers bist:

- Eine Zahl in einer Akzent-Pille zählt die Sitzungen dort, die beendet wurden, seit du zuletzt auf diesen Computern nachgesehen hast. Zeigst du darauf, steht dort „3 auf anderen Computern beendet“.
- Ein oranger Punkt bedeutet, dass dort Sitzungen auf dich warten.

„Seit du zuletzt nachgesehen hast“ gilt pro Computer. Solange eine Seite einen Computer zeigt, zählt dort nichts. Wenn du ihn verlässt, zählen die Sitzungen, die dort danach beendet werden, bis du dort wieder nachsiehst: indem du eine davon öffnest oder einfach zu diesem Computer wechselst.

Im Menü hat jeder Computer eine Zeile wie „2 beendet · 1 braucht dich · 3 arbeiten“ (auch dein eigener, solange du auf einem anderen bist). Darunter stehen die dort beendeten Sitzungen, bis zu drei, jeweils mit einem Häkchen oder einem Kreuz, wenn sie fehlgeschlagen sind, und der Uhrzeit. Klicke auf eine, um diese Sitzung auf ihrem Computer zu öffnen. [Einstellungen → Computer](/settings?s=machines) zeigt dieselben Zeilen.

Während ein Computer aktualisiert wird, steht in seiner Zeile „Aktualisierung · 45 %“ oder der Schritt, bei dem er gerade ist. Ein Computer, der mit der neuen Version neu startet, zeigt „Neustart …“ mit einem pulsierenden orangen Punkt statt „Nicht erreichbar“ und kommt von selbst wieder. Antwortet ein Computer anderweitig nicht, steht auf einer Seite „… ist nicht erreichbar“ mit **Erneut versuchen**, einer Schaltfläche zurück zu deinem eigenen Computer und **Einstellungen → Computer**.

Wenn die Seitenleiste mit der Zeile ausgeblendet ist, trägt stattdessen die Kachel **Sitzungen** in der Leiste einen kleinen Punkt: in der Akzentfarbe, wenn auf einem anderen Computer etwas beendet wurde, orange, wenn dort etwas auf dich wartet.

### Wenn ein Computer ein älteres Hydor hat

Die App, die du öffnest, zeigt die Seiten eines anderen Computers in ihrer eigenen Version, egal welches Hydor dieser Computer verwendet. Einem Computer mit älterem Hydor kann fehlen, was seine Seiten brauchen, und manche können nicht mehr funktionieren. Wenn du also einen Computer auswählst, dessen Hydor älter ist als diese App, erscheint zuerst eine Seite: „… hat ein älteres Hydor“. Sie nennt beide Versionen, sagt, dass seine Seiten hier in der Version dieser App geöffnet werden und dass manche mit einer älteren Version nicht mehr funktionieren können. Sie hat drei Schaltflächen:

- **Aktualisieren…** (mit dem Namen des Computers) aktualisiert diesen Computer von hier aus, so wie die Schaltfläche **Jetzt aktualisieren** in der Versionszeile unter [Einstellungen → App → Allgemein](/settings?s=general&find=Check%20now) (siehe [Die App aktuell halten](/guide/app#keep-the-app-up-to-date)): Eine aus Git installierte Kopie oder das Docker-Image erhält die neue Version, baut sie und startet neu; eine Desktop-App lädt die neue Version herunter und startet damit neu. Wenn dieser Computer die neue Version schon von selbst herunterlädt oder sie bereits heruntergeladen ist und wartet (zurückgestellt mit **Später**, zum Beispiel), folgt die Seite diesem Download, und die App dort startet mit der neuen Version neu, sobald sie vollständig da ist, ohne auf ihre Ankündigung zu warten. Das dauert einige Minuten, und Agenten, die dort arbeiten, machen weiter. Die Seite zeigt jeden Schritt („Neue Version wird geholt“, „Pakete werden installiert“, „Wird gebaut“, „Neustart, diese Seite verbindet sich von selbst wieder“) und bei einer Kopie aus Git, wie weit er ist: eine Prozentzahl, einen sich mit Wasser füllenden Balken und eine Zeile wie „Schritt 2 von 3 · noch etwa 2 Min.“ (bei einer Desktop-App, wie viel der neuen Version heruntergeladen ist, mit einem Balken). Ein Computer mit noch älterem Hydor kann nicht sagen, wie weit er ist; die Seite schätzt es dann aus dem aktuellen Schritt und seiner bisherigen Dauer und nennt die verbleibende Zeit nur, wenn sie kann. Die Computerzeile zeigt dasselbe „Aktualisierung · 45 %“ und öffnet die Seiten dieses Computers von selbst, sobald er zurück ist. Eine Kopie aus Git oder Docker älter als 0.78.0 kann sich nicht selbst über Hydors umgeschriebenen Verlauf hinweg aktualisieren („Not possible to fast-forward, aborting.“): Die Seite sagt das dann und nennt den Befehl, der einmal auf diesem Computer ausgeführt werden muss (siehe [Eine ältere Kopie von Hand aktualisieren](/guide/app#update-an-older-copy-by-hand)).
- **Trotzdem öffnen** öffnet seine Seiten, wie sie sind. Dieser Browser-Tab fragt für diese Version nicht noch einmal.
- **Öffnen** gefolgt vom Namen deines eigenen Computers geht zurück zu deinem eigenen Computer.

Wenn von hier aus nicht aktualisiert werden kann, nennt die Seite stattdessen den Grund: eine Desktop-App, die sich an ihrem Ort nicht ersetzen kann („Move Hydor to your Applications folder to update it.“), eine Kopie ohne Quelle für Updates („… has nowhere to update from by itself (it was not installed from git with an upstream): update Hydor there, or open it anyway.“), ein fehlgeschlagenes Update („The update did not work: …“), eines, das zuerst neu starten muss („It has the new version: restart Hydor on … to use it.“), oder eines, das schon so neu ist wie die Quelle, von der es aktualisiert.

Wenn die Seite eines anderen Computers nicht dargestellt werden kann, siehst du statt eines leeren Fensters „Diese Seite funktioniert nicht mehr“ mit dem, was schiefging, **Neu laden** und **Öffnen** für deinen eigenen Computer. Die Seitenleiste bleibt, und der Wechsel zu einer anderen Seite versucht es erneut. Bei einem Computer mit älterem Hydor bietet die Seite wie oben **Aktualisieren…** an; bei einem Computer mit neuerem Hydor als diese App sagt sie, dass du diese App aktualisieren und den Computer dann erneut öffnen sollst.

### Was computerübergreifend funktioniert

- **Alles auf den Seiten eines Computers gehört diesem Computer**: seine Sitzungen, Ordner und Dateien, Git, Terminals, die Anmeldungen der Agenten, Modelle und Einstellungen.
- **Manches kommt immer von dem Computer, auf dem du die App geöffnet hast**: dein Passwort und deine Anmeldung, die Liste der Computer, Benachrichtigungen, die von dir erstellten Designs sowie die Willkommenstour und ihre Tipps.
- **Hinweise von jedem Computer erreichen dich.** Ein Hinweis von einem anderen Computer nennt ihn, Push-Benachrichtigungen kommen über deinen eigenen Computer, und der [Posteingang](/guide/inbox) listet auf, was auf allen Computern auf dich wartet. Die Zahl am **Posteingang** in der Leiste schließt sie ein. Die Computerzeile in der Seitenleiste zeigt dir außerdem, welche der anderen Computer Sitzungen haben, die beendet wurden, seit du dort zuletzt nachgesehen hast (siehe [Zwischen Computern wechseln](#switch-between-machines)).
- **Projekte können von einem Computer auf einen anderen gehen**: Kopiere eines auf einen anderen Computer, verschiebe es dorthin oder halte seine Dateien und sein Memory auf den von dir gewählten Computern synchron, über das Menü ⋯ des Projekts → **An anderen Computer senden …** (siehe [Ein Projekt an einen anderen Computer senden](/guide/projects#send-a-project-to-another-machine)). Wenn beide Computer den Ordner des Projekts bereits haben, auf einem NAS oder einem Netzlaufwerk, können die beiden Projekte mit **Gemeinsamen Ordner verwenden** verknüpft werden, ohne eine Datei zu kopieren (siehe [Gemeinsamen Ordner verwenden](/guide/projects#use-a-shared-folder)). Von den eigenen Seiten eines Computers aus kann ein Projekt auch an einen Computer gehen, der diesen nutzt, solange er verbunden ist (siehe [An einen Computer senden, der diesen nutzt](/guide/projects#send-to-a-machine-that-uses-this-one)). Seine Sitzungen bleiben auf dem Computer, auf dem sie waren.
- **Geplante Aufgaben können von einem Computer auf einen anderen verschoben werden**: über das Menü ⋯ einer Aufgabe → **Auf einen anderen Computer verschieben …**; sie läuft von da an nur noch dort (siehe [Aufgabe auf einen anderen Computer verschieben](/guide/tasks#move-a-task-to-another-machine)).
- **Skills, Plugins und Verbindungen können auf zwei Computern gleich gehalten werden**, die, die du auswählst (siehe [Skills, Plugins und Verbindungen abgleichen](#keep-skills-plugins-and-connections-in-step)).
- **Schreibgeschützte Links** funktionieren auch für Sitzungen auf anderen Computern (siehe [Eine Sitzung mit einem schreibgeschützten Link teilen](/guide/devices#share-a-session-with-a-read-only-link)).
- **Nicht auf anderen Computern**: die Vorschau, die Dev-Server nur auf dem Computer öffnet, auf dem du die App geöffnet hast, und „Andere Agenten verbinden“, da der Server jedes Computers unter seiner eigenen Adresse erreicht wird.
- Dein Browser merkt sich für jeden Computer getrennt den Ordner der Seite „Dateien“, die geöffneten Dateien und das zuletzt genutzte Terminal.

### Skills, Plugins und Verbindungen abgleichen

Selbst geschriebene Skills, Plugins, verbundene Konten und MCP-Server gehören jeweils einem einzelnen Computer. Damit du dieselben auf zwei Computern hast, ohne sie doppelt hinzuzufügen, gleiche sie ab: Du wählst aus, was, und Hydor macht sie gleich.

1. Öffne [Einstellungen → Computer](/settings?s=machines), klicke auf das **⋯** des Computers und wähle **Skills, Plugins und Verbindungen …**. Im Menü des Computers, dessen Seiten gerade geöffnet sind, gibt es das nicht. **Skills, Plugins und Verbindungen mit *GPU box*** öffnet sich.
2. Der Dialog listet in Gruppen auf, was einer der beiden Computer hat: **Skills**, **Plugins**, **Verbindungen** und **MCP-Server** (ab 12 Elementen erscheint ein Suchfeld). Neben jedem steht, wo es vorhanden ist: **Auf beiden** (gleich), **Auf beiden, unterschiedlich**, **Nur hier** (oder **Nur auf** dem Namen eines Computers) und ein Schalter, **… abgleichen**. Schalte ihn für das ein, was gleich sein soll.
3. Hydor gleicht es sofort ab. In der Zeile steht „Wird abgeglichen …“ und dann „Abgeglichen, vor 2 Min.“. Mit **Jetzt synchronisieren** unten im Dialog (erscheint, sobald etwas ausgewählt ist) startest du erneut eine Runde.

**Was gleich gehalten wird und was nie übertragen wird:**

- **Skills**: Deine eigenen Skills (**Eigene** unter [Skills](/guide/skills)) werden abgeglichen: ihr Text und alle ihre Dateien, bis zu 200 Dateien und 4 MB. Ob ein Skill ein- oder ausgeschaltet ist, bleibt auf jedem Computer einzeln. Die integrierten Skills sowie die eines Plugins und eines Projekts stehen nicht in der Liste.
- **Plugins**: welches Plugin es ist und seine Version: ein integriertes über seinen Namen, eines von einem Git-Link über seinen Link, eines aus einer Datei oder auf diesem Computer erstelltes über seine Dateien. Ob es ein- oder ausgeschaltet ist, bleibt auf jedem Computer einzeln (ein Plugin, das auf einem Computer neu ist, startet eingeschaltet), ebenso seine Einrichtung. Ein Plugin, das aus einem Ordner verwendet wird, wird auf seinem Computer nie überschrieben.
- **Verbindungen**: welches Konto verbunden ist und was jedes seiner Tools darf (**Ein**, **Vorher fragen** oder **Aus**). Seine Anmeldung, seine Keys, die Angaben, die du dafür einträgst (ein Ordner, ein Konto), und ob es eingeschaltet ist, bleiben auf jedem Computer einzeln.
- **MCP-Server**: wie der Server startet, sein Befehl und seine Argumente oder seine Adresse, für Claude Code, Codex oder Custom. Die Werte seiner Variablen und Header bleiben auf jedem Computer einzeln und werden nie übertragen, ebenso, ob er eingeschaltet ist.

Ein Konto, das eine Anmeldung, einen Key oder eine Angabe braucht, wird auf jedem Computer von Hand verbunden: In der Zeile steht „Melde dich dort dafür an“ oder „Verbinde es dort: Es braucht Angaben, die du auf jedem Computer einträgst“, und sobald es auf beiden verbunden ist, folgen seine Tool-Einstellungen. Ein MCP-Server, dessen Adresse oder Argumente einen Key enthalten, wird dort ebenfalls von Hand hinzugefügt.

**Elemente, die einen Key enthalten, werden nicht gesendet.** Bei einem Skill oder Plugin mit einer Datei, die einen Key, ein Token oder ein Passwort zu enthalten scheint, steht „Es enthält etwas, das wie ein Key oder ein Passwort aussieht, und wird deshalb nicht gesendet: Entferne das, um es abzugleichen“, und bei einem MCP-Server, dessen Adresse oder Argumente einen enthalten, steht, dass du ihn auf dem anderen Computer von Hand hinzufügen sollst. Ein Element über den Grenzen (ein Plugin über 40 MB, ein Skill über seinen 200 Dateien oder 4 MB) zeigt „Zu groß, um abgeglichen zu werden“. Jedes bleibt, wo es ist, und ist abgeglichen, sobald es auf beiden vorhanden ist.

**Worauf es wartet.** Eine Zeile kann in Bernstein anzeigen, dass zuerst etwas getan werden muss. Bei einem Plugin, einer Verbindung oder einem MCP-Server gibt es **Auf dem Computer öffnen** oder **Hier öffnen**, was zur Seite führt, auf der es erledigt wird: eine Anmeldung, eine App, die dort nicht in der Liste steht („Aktualisiere Hydor dort“), ein Programm, das nicht installiert ist (Claude Code, Codex), oder ein Plugin, das noch hinzugefügt wird. Die Runde versucht es von selbst erneut. Eine fehlgeschlagene Runde erscheint in Rot, mit dem Grund.

**Wenn beide geändert wurden.** Hydor merkt sich, was jeder Computer hatte, als sie zuletzt abgeglichen waren. Was auf einem Computer geändert wurde, geht auf den anderen. Wurde es auf beiden geändert, gewinnt die spätere Änderung. Wenn nichts sagt, welche später war, steht in der Zeile „Es unterscheidet sich auf beiden: Ändere es auf einem von ihnen“. Ein Skill, der ersetzt wird, kommt zuerst in den Papierkorb, und seine Änderung steht in seinem Verlauf (siehe [Einen Skill und seinen Verlauf lesen](/guide/skills#read-a-skill-and-its-history)), sodass die frühere Fassung zurückgeholt werden kann.

**Entfernen breitet sich nie aus.** Wenn du ein Element auf einem Computer entfernst, wird es auf dem anderen nicht entfernt: Es wird nicht mehr abgeglichen (nach einer halben Minute), ein Hinweis sagt es („„…“ wird nicht mehr mit GPU box abgeglichen“), und der andere Computer behält es. Wähle es erneut aus, um es abzugleichen; es kommt auf den Computer zurück, der es verloren hat. Eine Art von Elementen, die ein Computer kurzzeitig nicht auflisten konnte, gilt nicht als entfernt.

**Wann es geschieht.** Wenn du den Schalter einschaltest, wenn du auf **Jetzt synchronisieren** klickst, wenige Sekunden nachdem sich ein Skill, Plugin, eine Verbindung oder ein MCP-Server auf einem der Computer ändert, wenn ein Computer wieder online ist, und alle zehn Minuten. Es läuft von dem Computer aus, auf dem du die App geöffnet hast, solange beide Computer eingeschaltet sind; ein ausgeschalteter Computer wird abgeglichen, sobald er wieder da ist. Jeder Computer braucht ein Hydor, das das kennt („… läuft mit Hydor …: Aktualisiere es dort, um Skills, Plugins und Verbindungen damit abzugleichen“).

Ein Agent kann zeigen, was jeder Computer hat, und Elemente für dich auswählen und synchronisieren; du bestätigst jede Änderung („Gleiche meinen Schreib-Skill auf dem Laptop ab“).

### Einen Computer ändern oder entfernen

- **Bearbeiten** ändert den Namen, die Art der Erreichbarkeit oder das Zugriffstoken. Lass das Token leer, um das bisherige zu behalten. Eine Änderung der Erreichbarkeit wird erneut geprüft, bevor sie übernommen wird. Bei einem Computer, der diesem erlaubt, ihn zu öffnen („Über die eigene Verbindung“), lässt sich nur der Name ändern, da sonst nichts eingerichtet ist.
- **Entfernen** fragt zuerst nach. Die Sitzungen des Computers bleiben auf diesem Computer; diese App zeigt sie nur nicht mehr an. Bei einem Computer, der diesem erlaubt, ihn zu öffnen, sagt die Frage auch, dass er diesen Computer nicht mehr hereinlässt, sodass der Weg zurück darin besteht, den Schalter dort wieder einzuschalten (siehe [Einem Computer, den du nutzt, erlauben, diesen zu öffnen](#let-a-machine-you-use-open-this-one)).

### Anderen Computern erlauben, diesen zu nutzen

In der Gruppe **Zugriff von anderen Computern** (auf den Seiten eines anderen Computers: **Zugriff auf** diesen Computer) erstellst du die Tokens, mit denen andere Computer diesen erreichen. Ein anderes Hydor mit einem dieser Tokens kann alles, was du hier kannst, einschließlich Befehle auszuführen. Erstelle daher für jeden Computer, der sich verbindet, ein eigenes.

1. Klicke neben dem Titel der Gruppe auf **Neues Token**.
2. Sage, **Welcher Computer wird es verwenden?** („Mein Laptop“), und klicke auf **Token erstellen**.
3. Kopiere das Token und füge es in die Einstellungen → Computer des anderen Computers ein. Es wird nur jetzt angezeigt.

Jedes Token zeigt, wann es erstellt und zuletzt verwendet wurde. **Widerrufen** in seinem Menü **⋯** (nach einer Rückfrage) trennt diesen Computer sofort.

### Einem Computer, den du nutzt, erlauben, diesen zu öffnen

Manchmal erreicht dieser Computer einen anderen, aber jener erreicht diesen nicht: Ein Laptop hinter einem Router kann einen Server nutzen, während der Server nicht zum Laptop durchkommt. Dann kann der Laptop dem Server erlauben, ihn zu öffnen. Das ist die Gegenrichtung zu [Anderen Computern erlauben, diesen zu nutzen](#let-other-machines-use-this-one), und du musst kein Token erstellen oder kopieren.

Schalte es **auf dem Computer ein, der den anderen nutzt** (dem Laptop), nicht auf dem Server. In dessen [Einstellungen → App → Computer](/settings?s=machines) schaltest du unter der Zeile des Servers **Öffnen zulassen** ein, also „… darf diesen Computer öffnen“. Zuerst kommt eine Rückfrage: „Jeder, der auf dem Server angemeldet ist, kann dann diesen Computer so nutzen wie du hier: seine Sitzungen, Dateien, Terminals und Projekte. Du kannst das jederzeit ausschalten.“ Klicke auf **Öffnen zulassen**. Das Ausschalten fragt nicht nach. Du kannst auch **Ihm auch erlauben, diesen Computer zu öffnen** einschalten, wenn du den Server dort hinzufügst (siehe [Computer hinzufügen](#add-a-machine)), oder vom Server aus beginnen und auf dem Laptop zustimmen (siehe [Einen Computer bitten, diesen zu öffnen](#ask-a-machine-to-let-this-one-open-it)).

Sobald es eingeschaltet ist, führt der Server diesen Computer in seinen eigenen Einstellungen → Computer wie jeden anderen Computer auf, mit seinem Zustand. Seine Zeile zeigt **Über die eigene Verbindung**, wo die anderen ihre Adresse oder ihren `ssh`-Host zeigen. Von dort aus kannst du:

- die Seiten dieses Computers **öffnen** und seine Sitzungen in der Computerzeile und im Umschalter sehen;
- seine Terminals und seine Dateien nutzen, wie auf jedem anderen Computer;
- Projekte in beide Richtungen senden: Ein Projekt des Servers kann an diesen Computer gehen und ein Projekt von hier an den Server, von den Seiten beider Computer aus, als Kopie, Verschiebung oder synchron gehalten. Ein synchron gehaltenes Projekt bleibt synchron, egal welcher Computer die Verknüpfung hält.

Die Verbindung geht von diesem Computer zum Server hinaus, daher muss hier nichts geöffnet werden: kein VPN, kein SSH, keine Portweiterleitung. Sie funktioniert, solange Hydor auf diesem Computer läuft und dieser Computer wach ist. Wenn er schläft oder Hydor beendet wird, zeigt der Server „Gerade nicht verbunden: Hydor darauf öffnen“, und die Verbindung kommt von selbst zurück, wenn dieser Computer wieder wach ist.

Um es zu beenden, schaltest du entweder **… darf diesen Computer öffnen** auf diesem Computer aus oder widerrufst sein Token: In den Einstellungen → Computer dieses Computers unter **Zugriff von anderen Computern** trägt das Token den Namen des Servers mit „(to open this machine)“, und **Widerrufen** trennt es. In beiden Fällen gilt es sofort: Der Server öffnet diesen Computer nicht mehr, und dieser Computer lässt den Server nicht mehr herein.

Auch das Entfernen dieses Computers auf dem Server (sein Menü **⋯** → **Entfernen**) beendet, dass dieser Computer den Server hereinlässt. Das fragt zuerst nach und sagt es auch: „This machine stops opening it, and it stops letting this machine in.“ Du kannst den Schalter hier jederzeit wieder einschalten.

Beide Computer brauchen Hydor 0.123.0 oder neuer. Ist der Server älter, sagt das Einschalten „… runs Hydor …: update it there first“, und nichts ändert sich.

### Einen Computer bitten, diesen zu öffnen

Auf den Seiten des Servers (zum Beispiel in einem Browser unter seiner Adresse geöffnet) kannst du einen Laptop, der den Server nutzt, bitten, ihm das Öffnen des Laptops zu erlauben, und dann auf dem Laptop zustimmen. Du musst den Schalter nicht erst in den Einstellungen des Laptops suchen.

1. Öffne [Einstellungen → App → Computer](/settings?s=machines&find=Machines%20that%20use%20this%20one). Suche unter **Computer, die diesen nutzen** den Laptop. Er ist aufgelistet, solange Hydor darauf läuft, mit dem Namen des Zugriffstokens, das er hier verwendet („Mein Laptop“), und seinem Hostnamen.
2. Klicke auf **Um Öffnen bitten**. Seine Zeile zeigt dann „Gerade angefragt: Auf Mein Laptop zustimmen“.
3. Auf dem Laptop erscheint in Hydor eine Frage: „… bittet darum, diesen Computer zu öffnen“, mit dem, was das bedeutet. Klicke auf **Öffnen zulassen** oder **Nicht jetzt**. Der Laptop zeigt außerdem eine Benachrichtigung, damit du die Frage auch bei geschlossenem Hydor-Fenster siehst. Wenn du die Frage schließt, wartet sie in den [Einstellungen → App → Computer](/settings?s=machines) des Laptops unter der Zeile des Servers, mit denselben zwei Schaltflächen.

Sobald der Laptop zustimmt, steht er in den **Computern** des Servers wie jeder andere, erreichbar **Über die eigene Verbindung**, und du kannst seine Seiten vom Server aus öffnen. Sagt er „Nicht jetzt“, steht in der Zeile auf dem Server „Nicht jetzt gesagt“, und **Erneut fragen** fragt noch einmal.

Um gefragt zu werden, muss der Laptop verbunden sein: Hydor läuft dort und der Laptop ist wach. Beide Computer brauchen Hydor 0.126.0 oder neuer. Ein Laptop mit älterem Hydor hat kein **Um Öffnen bitten**: Seine Zeile sagt, dass du dort **… darf diesen Computer öffnen** einschalten oder Hydor dort aktualisieren sollst.

## Eine Sitzung in der Cloud ausführen

Eine Sitzung kann statt auf diesem Computer auf einem eigenen Computer bei einem Cloud-Anbieter laufen: **Ausführungsumgebung** → **In der Cloud** auf der Startseite. Hydor startet eine Box bei einem Anbieter, für den du einen Key hast, installiert dort Hydor, verbindet sie als einen deiner Computer, kopiert den Ordner und startet die Sitzung. Sobald die Sitzung eine Weile untätig war, bringt Hydor die Änderungen als Branch oder Patch zurück und entfernt die Box. Du siehst den Preis pro Stunde, bevor irgendetwas startet, und die Stunden der Box zählen zu deinen [Budgets](/settings?s=usage).

Drei Anbieter stehen zur Wahl:

- **Hetzner Cloud**: ein einfacher Linux-Server, günstig für Arbeit ohne Grafikkarte, abgerechnet pro angefangener Stunde, in Euro. Hydor erstellt einen SSH-Key nur für diese Box und erreicht sie über SSH.
- **Modal**: eine Sandbox mit GPU, wenn du eine wählst (von einer T4 bis zu einer H100), sekundengenau abgerechnet, höchstens 24 Stunden.
- **E2B**: eine Sandbox, die in etwa einer Sekunde startet, sekundengenau abgerechnet, höchstens 24 Stunden (eine Stunde im kostenlosen Tarif von E2B).

### Den Key eines Anbieters hinzufügen

Öffne [Einstellungen → Funktionen → Cloud](/settings?s=cloud&find=Hetzner%20Cloud) und klicke neben dem Anbieter auf **Key hinzufügen**. Die Key-Karte sagt, wo du ihn bekommst: ein API-Token von Hetzner Cloud mit Read & Write, eine Token-ID und ein Secret von Modal oder ein API-Key von E2B. Der Key bleibt im Tresor, nur für den Server von Hydor: Kein Agent kann ihn nutzen oder sehen, und er geht nie an eine Box. Ohne Key wird für diesen Anbieter nichts angeboten. Neben einem Anbieter mit Key hat das Menü **⋯** die Einträge **Key ersetzen** und **Key vergessen**; bei Hetzner wählt **Standort**, wo seine Server erstellt werden.

### Eine Sitzung in der Cloud starten

1. Öffne auf der Startseite **Ausführungsumgebung** und wähle unter **Ausführungsort** den Eintrag **In der Cloud**.
2. Wähle den Anbieter und eine Größe. Jede Größe zeigt ihren Preis pro Stunde. **Benutze es** übernimmt die Wahl, und **Ausführungsumgebung** zeigt eine Wolke neben dem Programm.
3. Schreib deine Nachricht und drücke **Starten**. Ein Dialog zeigt noch einmal den Preis pro Stunde, wann die Box entfernt wird, was gesendet wird (der Branch eines Repositorys mit seinem letzten Commit oder der Ordner), wie die Änderungen zurückkommen und ob der Agent der Box von hier angemeldet wird. Nichts startet, bevor du auf **Box starten** klickst.
4. Der Dialog verfolgt die Schritte: die Box starten, Hydor dort installieren, sie als Computer verbinden, den Ordner kopieren und die Sitzung starten. Dann öffnet sich die Sitzung auf der Box, wie auf jedem deiner [anderen Computer](#use-other-machines-from-one-app).

Die erste Box jeder Hydor-Version braucht mehrere Minuten, während Hydor installiert wird; bei Modal und E2B starten spätere Boxen aus dem, was dabei gebaut wurde. Du kannst den Dialog schließen: Die Box startet weiter, und Einstellungen → Cloud zeigt sie. **Stoppen und entfernen** bricht sie ab.

Was in einem Repository nicht committet ist, bleibt hier (der Dialog sagt, wie viele Dateien): Committe es vorher, um es mitzuschicken. Ein Ordner über 300 MB, ohne `node_modules` und Ähnliches, wird nicht gesendet, und angehängte Dateien bleiben ebenfalls hier. Wenn **Den Agenten der Box von hier anmelden** an ist, bekommt Claude Code auf der Box deinen API-Key aus [Einstellungen → Agenten → Konten](/settings?s=accounts) und Custom deinen OpenRouter-Key; sonst meldest du dich auf der Box an, in ihren eigenen Einstellungen. Ein Claude- oder ChatGPT-Abo bleibt auf diesem Computer.

### Wann die Box geht und was zurückkommt

Eine Box wird entfernt, nachdem ihre Änderungen zurückgekommen sind:

- wenn ihre Sitzung so lange untätig war, wie unter **Eine Box entfernen, wenn ihre Sitzung untätig ist seit** eingestellt (30 Minuten, wenn du es nicht änderst);
- wenn du ihre Sitzung löschst oder ihren Computer aus Einstellungen → Computer entfernst;
- zehn Minuten, bevor ihr Anbieter sie beenden würde (die 24 Stunden von Modal und E2B);
- wenn du sie selbst entfernst, unter **Laufende Boxen**: **⋯** → **Änderungen zurückbringen und Box entfernen** oder **Ohne ihre Änderungen entfernen**.

Eine Box, die nicht startet, wird sofort entfernt, und eine Benachrichtigung sagt, warum. Wenn Hydor startet, entfernt es jede Box bei einem Anbieter, die es erstellt hat und nicht mehr kennt, damit keine Box versehentlich weiterläuft. Der für eine Hetzner-Box erstellte SSH-Key wird mit ihr gelöscht.

Was der Agent auf der Box nicht committet hat, wird dort zuerst committet. Die neuen Commits eines Repositorys kommen als eigener Branch im Repository hier zurück, benannt mit `cloud/` und dem Namen der Box: Deine Dateien und dein ausgecheckter Branch ändern sich nicht, und du mergst den Branch, wann du willst. Ein Ordner, der kein Repository ist, kommt als Patch zurück: **Patch herunterladen** in der Zeile der Box unter **Entfernte Boxen**. **Änderungen jetzt zurückbringen** macht dasselbe, während die Box weiterläuft.

### Was es kostet

**Laufende Boxen** zeigt für jede Box Größe, Preis pro Stunde, bisherige Kosten und wie lange ihre Sitzung untätig ist; **Entfernte Boxen** behält die letzten 40, mit ihren Kosten und dem Grund, warum sie entfernt wurden. Die Stunden jeder Box zählen zu deinen Tages- und Monatsbudgets, zu dem Preis, mit dem sie gestartet ist, und keine Box startet, solange ein Budget aufgebraucht ist. Hetzner rechnet in Euro ab: **Ein Euro in Dollar** legt den Kurs fest, zu dem seine Preise angezeigt und gezählt werden.

## Eine Sitzung mit einem schreibgeschützten Link teilen

Mit einem schreibgeschützten Link kann jemand ohne dein Passwort eine Sitzung live verfolgen. Öffne das Menü der Sitzung (⋯) → **Schreibgeschützten Link teilen**. Wenn du stattdessen ein ganzes Projekt mit anderen teilen möchtest (mit Dokumenten, Sitzungen, Ausführungen und Leseliste, Kommentare unter ihrem Namen), siehe [Ein Projekt mit anderen teilen](/guide/projects#share-a-project-with-people). Wenn du ein einzelnes aufbewahrtes Element (ein Dokument, eine Seite, ein Bild, ein Video …) zum Kommentieren oder Bearbeiten teilen möchtest, siehe [Mit anderen teilen](/guide/library#share-with-people).

1. Wähle unter **Gültig für** **Ein Tag**, **Eine Woche**, **Einen Monat** oder **Bis zur Deaktivierung**.
2. Klicke auf **Link erstellen**.
3. Kopiere den Link und sende ihn weiter. Er wird nur einmal angezeigt; du kannst jederzeit einen weiteren erstellen.

Unter **Aktive Links** stehen die aktiven Links der Sitzung, jeweils mit dem Zeitpunkt der Erstellung, dem Ablauf („kein Ende“ bei Links, die bis zur Deaktivierung gelten), der Anzahl der Aufrufe und dem letzten Aufruf. Mit **Deaktivieren** (dem Papierkorb-Symbol) endet ein Link sofort.

### Was die Person sieht

Der Link öffnet nur die Sitzung, ohne Seitenleiste und ohne Eingabemöglichkeit. Angezeigt werden der Titel der Sitzung, welcher Agent darin arbeitet, „schreibgeschützt, geteilt von Hydor“ und „arbeitet gerade“, solange der Agent arbeitet. Darunter steht die Unterhaltung: deine Nachrichten, die Antworten des Agenten, seine Schritte mit Namen (mit den Zeilen, die jede Dateiänderung hinzugefügt und entfernt hat, und den Änderungen selbst einen Klick entfernt) und Seiten, die der Agent gezeigt hat. Sie aktualisiert sich von selbst, alle paar Sekunden, solange der Agent arbeitet.

Nicht sichtbar sind Befehlsausgaben, die Gedanken des Agenten, die Bilder, die du angehängt hast (nur dass es welche gab) und alles andere in der App. Die Person kann nichts eingeben oder ändern. Bei einem abgelaufenen oder deaktivierten Link steht dort „Dieser Link ist abgelaufen oder wurde deaktiviert“.

## Andere Agenten mit dieser App verbinden

Agenten, die woanders laufen (Claude Code auf deinem Laptop, Codex, Cursor oder jeder Client, der MCP spricht, das Protokoll, mit dem Agenten Tools aufrufen), können über den eigenen MCP-Server der App Sitzungen auf diesem Computer auflisten, lesen, starten und steuern. Jeder braucht ein Token, das du unter [Einstellungen → App → Andere Agenten verbinden](/settings?s=connect) erstellst. Ein Agent mit einem Token kann hier Sitzungen starten und steuern, so wie du.

1. Klicke auf [**Neues Token**](/settings?s=connect&find=New%20token), neben dem Titel der Gruppe **Token**.
2. Gib unter **Benenne es nach dem Einsatzort** etwas ein wie „Claude Code auf meinem Laptop“ und klicke auf **Token erstellen**.
3. Kopiere jetzt, was du brauchst (es wird nicht noch einmal angezeigt):
   - **Token**: das Token selbst.
   - **Claude Code**: ein Befehl, der den Server hinzufügt, `claude mcp add --transport http hydor <address>/mcp --header "Authorization: Bearer <token>"`.
   - **Codex**: Zeilen für `~/.codex/config.toml`, mit dem Token in der Umgebungsvariable `HYDOR_TOKEN`.
   - **Andere Clients (JSON)**: der übliche MCP-Servereintrag.

Die Adresse ist die, die dein Browser geöffnet hat. Ein Agent auf einem anderen Computer muss die App also auf demselben Weg erreichen wie dein Browser (siehe [Die App von einem anderen Gerät aus erreichen](/guide/devices#reach-the-app-from-another-device)).

Die Liste **Token** zeigt für jedes Token den Namen, wann es erstellt und wann es zuletzt verwendet wurde. Erstelle für jeden Agenten und jeden Computer eines, damit du sie einzeln **Widerrufen** kannst (im Menü **⋯** eines Tokens); das Widerrufen sperrt den Agenten sofort.

### Was sie tun können

Die Zeile [**Was sie tun können**](/settings?s=connect&find=What%20they%20can%20do) unter den Tokens hat ein (i), das die Tools auflistet, die ein Agent mit Token erhält:

- **list_sessions** und **read_session**: eine Sitzung finden und sich auf den neuesten Stand bringen (ihre Nachrichten und ihre Schritte mit Namen).
- **start_session**: eine neue Claude-Code- oder Codex-Sitzung mit einer ersten Nachricht, in einem beliebigen Ordner, auf Wunsch in einem eigenen Worktree. Sie antwortet mit einem Link, den du öffnen kannst.
- **send_message**: eine Sitzung steuern. Ist ihr Agent beschäftigt, wartet die Nachricht in der Warteschlange der Sitzung, bis der Zug beendet ist.
- **list_models**: die Modelle, die eine neue Sitzung verwenden kann.

Apps, die du anderen Agenten anbietest (der Schalter **Anderen Agenten anbieten** der App, siehe [Apps](/guide/apps)), kommen ebenfalls als Tools und führen die App mit den Feldern ihres Formulars aus.

In dieser App gestartete Sitzungen brauchen nichts davon. Der Abschnitt erscheint nur auf dem Computer, auf dem du die App geöffnet hast, nicht auf den Seiten anderer Computer.

## Ein GitHub- oder Gitea-Konto hinzufügen

Pull-Requests werden mit einem Konto unter [Einstellungen → App → Quellcodeverwaltung](/settings?s=scm) geöffnet. Jedes Konto deckt die Repositories auf seinem Server ab: GitHub, einen GitHub-Enterprise-Server oder einen Gitea-Server. Das Pushen selbst nutzt die eigene Git-Einrichtung dieses Computers (seine SSH-Keys oder gespeicherten Zugangsdaten); das Konto dient dazu, den Pull-Request zu öffnen und seine Prüfungen zu verfolgen.

1. Klicke auf [**Konto hinzufügen**](/settings?s=scm&find=Add%20an%20account), neben dem Titel der Gruppe **Konten**. Ein Dialog öffnet sich.
2. Wähle **GitHub** oder **Gitea**.
3. Für GitHub: Ist die GitHub-CLI auf diesem Computer angemeldet, fügt **Diese Anmeldung verwenden** das Konto mit einem Klick hinzu und du bist fertig. Andernfalls füge ein **Zugriffstoken** ein: ein feingranulares Token mit Pull requests (read and write), Contents (read) und Commit statuses (read) für deine Repositories (**Erstellen** öffnet die Seite auf GitHub). Fülle **Serveradresse** nur für GitHub Enterprise aus.
4. Für Gitea: die **Serveradresse** (`https://gitea.example.com`) und ein **Zugriffstoken**, das du in Gitea unter Settings → Applications → Generate token erstellst, mit Lese- und Schreibzugriff auf Repositories.
5. Klicke auf **Hinzufügen**. Die App prüft das Token, indem sie den Server fragt, wem es gehört, und listet das Konto dann unter diesem Benutzernamen auf.

Ein zweites Konto für denselben Server ersetzt das erste. Jedes Konto ist eine Zeile mit Benutzername, Server und „über die GitHub-CLI“, wo das zutrifft. Sein Menü **⋯** enthält **Server öffnen** und **Entfernen**, was vorher nachfragt: Pull-Requests, die bereits mit Sitzungen verknüpft sind, bleiben verknüpft, aber ihr Status wird nicht mehr aktualisiert.

Wie Pull-Requests geöffnet und verfolgt werden: [Einen Pull-Request aus einer Sitzung öffnen](/guide/files-git#open-a-pull-request-from-a-session).

## Einen Agenten fragen

- „Mach diese App mit Tailscale von meinem Handy aus erreichbar.“
- „Wie lautet die Adresse dieser App in meinem Tailnet? Hindert etwas mein Handy daran, sie zu öffnen?“
- „Beende das Bereitstellen der App in meinem Tailnet.“
- „Mein Handy verlangt ein Passwort, das ich nie festgelegt habe. Was muss ich tun?“ (in der Desktop-App legst du eines unter Einstellungen → App → Passwort fest)
- „Erstelle einen schreibgeschützten Link zu dieser Sitzung, der eine Woche gültig ist.“
- „Deaktiviere alle Freigabe-Links dieser Sitzung.“
- „Welche meiner Computer sind offline? Versuche, sie wieder zu verbinden.“
- „Halte mein Projekt Abschlussarbeit mit dem Laptop und dem Arbeitsplatzrechner synchron.“
- „Benenne den Computer gpu-box in Studio GPU um.“
- „Gleiche meine eigenen Skills, die GitHub-Verbindung und das Docker-Plugin auf der GPU box ab.“
- „Was ist zwischen den Skills auf diesem Computer und auf dem Laptop unterschiedlich?“
- „Erlaube meinem Heimserver, diesen Laptop zu öffnen, damit ich von dort aus seine Sitzungen und Dateien nutzen kann.“
- „Bitte meinen Laptop, diesen Server zu erlauben, ihn zu öffnen.“
- „Welche Computer nutzen diesen gerade, und hat mein Laptop geantwortet, als ich darum gebeten habe, ihn zu öffnen?“
- „Welche meiner Computer können diesen über ihre eigene Verbindung öffnen, und sind sie gerade verbunden?“
- „Erlaube meinem Heimserver nicht mehr, diesen Computer zu öffnen.“
- „Welche Sitzungen auf meinen anderen Computern wurden beendet, während ich weg war?“
- „Welche Cloud-Boxen laufen, und was haben sie bisher gekostet?“
- „Bring die Änderungen von meiner Cloud-Box zurück und entferne sie.“
- „Entferne Cloud-Boxen nach 15 Minuten Untätigkeit statt nach 30.“
- „Liste die Token auf, mit denen andere Agenten diese App erreichen, und widerrufe das mit dem Namen old laptop.“
- „Füge mein GitHub-Konto mit der Anmeldung der GitHub-CLI hinzu.“
- „Schicke meinen Chats in Telegram, Discord und Slack die Benachrichtigungen jeder Sitzung, nicht nur der Sitzungen, die sie gestartet haben.“
- „Welche Chats sind in jeder Chat-App mit dieser App verknüpft?“
- „Lass neue Sitzungen aus meinem Discord-Chat Codex verwenden.“
- „Lass neue Sitzungen aus meinem Telegram-Chat als mein Agent Buchhalter starten.“
- „Trenne die Slack-App.“
