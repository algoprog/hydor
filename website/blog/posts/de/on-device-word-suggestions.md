---
title: Wortvorschläge, die deinen Computer nie verlassen
description: Ein Modell mit 49 Millionen Parametern auf deinem Computer lernt, wie du schreibst, und schlägt dir Wörter in rund 200 Sprachen vor.
date: 2026-11-23
tags: Wortvorschläge, Forschung
cover: /img/blog/on-device-word-suggestions/cover.webp
coverAlt: Eine gläserne Tastaturtaste mit der Aufschrift Tab, halb gefüllt mit leuchtendem türkisfarbenem Wasser, lässt Wellen über eine schwarze Oberfläche laufen. Eine Spur kleiner Lichter führt von ihr weg wie Buchstaben, die gleich getippt werden.
og: /img/blog/on-device-word-suggestions/og.jpg
order: 3
---

Tippe in Hydor „Melde dich bitte bei Fra“. In Grau erscheint **gen.** Drücke <kbd>Tab</kbd>, um die Ergänzung zu übernehmen. Manchmal steht dahinter schon das nächste Wort, etwas blasser. Bis zum nächsten Tastendruck kannst du entscheiden, ob dir der Vorschlag hilft. Das Modell hat noch weniger Zeit, ihn zu berechnen.

Hinter Hydors Wortvorschlägen steckt [Grayling](https://github.com/algoprog/grayling), eine quelloffene Engine in Rust. Sie führt [`grayling-49m`](https://huggingface.co/algoprog/grayling-49m) auf deinem eigenen Prozessor aus. Das Modell hat 48,8 Millionen Parameter, funktioniert in etwa 200 Sprachen und lernt, wie du schreibst. Für die Vorschläge verlässt kein Text deinen Computer.

Alle Programme auf demselben Computer teilen sich eine laufende Instanz der Engine (AGPL-3.0-only). Grayling gibt es auch als [Desktop-App](https://github.com/algoprog/grayling/releases) für macOS, Windows und Linux sowie als Paket für npm (`grayling`), PyPI (`grayling`) und crates.io. Die folgenden Messwerte gelten für **Version 2** des Modells, die in der [veröffentlichten Modellkarte](https://huggingface.co/algoprog/grayling-49m) beschrieben ist.

## Was du siehst

Während du in einem Nachrichtenfeld, einem Dokument oder einer Notiz tippst, zeigt Hydor den Rest des Wortes in Grau hinter dem Cursor an und das nächste Wort noch etwas blasser. Vier Möglichkeiten reichen dafür:

- <kbd>Tab</kbd> übernimmt das graue Wort und fügt dahinter ein Leerzeichen ein, wie eine Smartphone-Tastatur. Drücke die Taste erneut, um das nächste Wort zu übernehmen.
- <kbd>→</kbd> übernimmt beide Wörter auf einmal, wenn der Cursor am Ende des Textes steht.
- <kbd>Esc</kbd> blendet sie bis zum nächsten Wort aus.
- Tippst du weiter, verschwinden sie von selbst. Tippst du die angezeigten Buchstaben, bleiben sie stehen und werden kürzer.

Drei weitere Dinge passieren ohne Tastendruck:

- Ein **falsch getipptes Wort** wird gepunktet unterstrichen, und das richtige Wort erscheint in einem kleinen Hinweisfeld. <kbd>Tab</kbd> setzt es ein.
- Ein Wort **mitten in einem Text**, bei dem hinter dem Cursor noch weiterer Text steht, erscheint in einem kleinen Hinweisfeld über dem Cursor, damit der Text nicht verrutscht.
- Das von <kbd>Tab</kbd> eingefügte Leerzeichen wird wieder entfernt, wenn du als Nächstes ein Komma, einen Punkt oder ein anderes Satzzeichen tippst.

<!-- figure: typing -->

Das funktioniert in den Nachrichtenfeldern, in **Docs**-Absätzen und auch in den kleineren Feldern: bei Folgefragen, in den Ask-Bereichen, in Memory-Notizen und in deinem Profil. Die Funktion ist von Anfang an eingeschaltet und lässt sich mit einem Schalter ausschalten: **Einstellungen → Funktionen → Wortvorschläge**. Es wird nichts heruntergeladen, bis du zum ersten Mal in einem Nachrichtenfeld oder Dokument tippst. Dann richtet sich die Funktion selbst ein und lädt einmalig etwa 1,2 GB herunter. Solange nichts in Grau angezeigt wird, tut jede Taste das, was sie schon immer getan hat. Alles Weitere steht in der [Anleitung](/docs/documents-voice#word-suggestions-as-you-type).

![Das Nachrichtenfeld mit dem Wortanfang in Weiß, dem Rest in Grau und dem nächsten Wort noch etwas blasser.](/img/app-suggest.webp "Das Nachrichtenfeld in der App: Der Rest des Wortes ist grau, das nächste Wort noch etwas blasser.")

## Warum es auf deinem Computer läuft

Drei Gründe.

**Wortvorschläge bleiben privat.** Um ein Wort zu vervollständigen, muss ein Modell lesen, was du gerade schreibst. Genau das möchtest du vielleicht nicht an einen Server senden. Hydor berechnet die Vorschläge auf deinem Computer. Das Modell, das von dir lernt, bleibt im Datenordner der App und wird mit niemandem geteilt. Für die Vorschläge genügt ein einziger Download. Eine Grafikkarte brauchst du dafür nicht.

**Es hält mit dir Schritt.** Ein Vorschlag, der erst nach deinem nächsten Tastendruck ankommt, ist schlechter als gar keiner. Am längsten dauert der erste Vorschlag für ein neues Wort. Bei jedem weiteren Buchstaben greift die Engine auf das zurück, was sie für das Wort schon berechnet hat.

In einem Test, bei dem die Texte Taste für Taste eingegeben wurden, betrug die Wartezeit mit dem kleinen Modell allein im Median 19 ms. 90 % der Vorschläge erschienen in weniger als 55 ms. Mit Qwen3.5-0.8B an seiner Seite lagen diese Zeiten bei 41 ms und 244 ms. Gemessen wurde das auf einem AMD Ryzen Threadripper PRO 9955WX mit 4 Threads, während der Computer mit anderen Aufgaben beschäftigt war.

**Es funktioniert in der Sprache, in der du schreibst.** Das Modell wurde mit Texten in etwa 200 Sprachen trainiert, nicht mit Englisch und ein paar zusätzlich aufgenommenen Sprachen.

<div class="stats">
<div class="stat"><b data-count-to="48.8" data-suffix="M">48.8M</b><span>Parameter im kleinen Modell</span></div>
<div class="stat"><b data-count-to="202">202</b><span>Sprachen in seinen Trainingstexten</span></div>
<div class="stat"><b data-count-to="19" data-suffix=" ms">19 ms</b><span>mediane Zeit für einen Vorschlag beim Tippen, kleines Modell allein, auf einer CPU</span></div>
<div class="stat"><b>0</b><span>getippte Wörter verlassen für Vorschläge deinen Computer</span></div>
</div>

**Unter der Haube.** Die Gewichte belegen 195 MB (float32). Das kleine Modell läuft in Graylings Rust-Engine auf dem Prozessor: kein Python, kein PyTorch und nichts zu installieren (PyTorch wird nur zum Trainieren gebraucht). Die Zeiten oben wurden beim Eintippen von Texten Taste für Taste gemessen. Der erste Vorschlag für ein neues Wort kostet am meisten Zeit, die Tastendrücke danach deutlich weniger. Im p90 von 55 ms (kleines Modell allein) und 244 ms (mit Qwen3.5-0.8B) machen sich diese ersten Vorschläge bemerkbar.

## Zwei Modelle, eine Vorhersage

Ein Parameter ist eine gelernte Zahl, und 49 Millionen davon sind im Vergleich zu einem Chatmodell winzig. Allein spart das kleine Modell weniger Tipparbeit als ein größeres. Wenn der Computer genug Arbeitsspeicher hat (mindestens 8 GB, davon zu diesem Zeitpunkt 2.5 GB frei), lässt Hydor deshalb ein zweites Modell daneben laufen, [Qwen3.5-0.8B-Base](https://huggingface.co/Qwen/Qwen3.5-0.8B-Base), und mischt die beiden Vorhersagen. Ohne diesen Arbeitsspeicher arbeitet das kleine Modell allein, mit etwas schlechteren Ergebnissen. **Sprachmodell** bietet in den Einstellungen **Automatisch**, **Ein** und **Aus**, und **Größe des Sprachmodells** legt fest, ob 8 Bit (etwa 830 MB, etwas bessere Vorhersagen) oder 4 Bit (etwa 560 MB) verwendet werden.

<!-- figure: pipeline -->

**Unter der Haube.** Das kleine Modell kombiniert kurze Faltungen mit Attention. Qwen3.5-0.8B-Base ist ein Basismodell: Es setzt lediglich Text fort. Graylings Engine startet es als lokalen [llama.cpp](https://github.com/ggml-org/llama.cpp)-`llama-server` mit der 8-Bit-Datei (`Q8_0`) oder der 4-Bit-Datei (`Q4_0`), mit einem Slot und einem Kontext von 2,048 Tokens, und fragt seine besten Vorhersagen ab. Das kleine Modell verwendet den Tokenizer von Qwen3.5 unverändert. Genau das macht die Mischung möglich: Beide Modelle bewerten dieselben Wortteile. Gemischt wird Wortteil für Wortteil:

```text
p = (1 − λ) · p(Qwen3.5) + λ · p(small model)
```

λ gibt an, wie stark dem kleinen Modell bei diesem Schritt vertraut wird. Der Wert stammt aus einem winzigen, erlernten Gate (`gate.json`), nicht aus einer Konstante. Vier weitere Bestandteile entscheiden darüber, was angezeigt wird.

- **Die Spracherkennung.** Die Engine schätzt anhand der Tokens, welche Sprache vorliegt. Dafür nutzt sie für jede Sprache deren 20,000 häufigste Tokens und die Wahrscheinlichkeit jedes einzelnen. Bei den ersten 16 Tokens liegt sie in 88.7% der Fälle richtig. Sie vertraut einer Einschätzung, wenn deren A-posteriori-Wahrscheinlichkeit mindestens 0.9 beträgt. Das trifft auf 87.5% dieser Texte zu, und davon sind 95.3% richtig zugeordnet. Die Fehler betreffen meist eng verwandte Varietäten (arabische Dialekte, Bosnisch und Kroatisch, Malaiisch und Indonesisch, Xhosa und Zulu) und fallen selten ins Gewicht: Bei 99.3% der vollständigen Sätze gilt für die erkannte Sprache dieselbe Entscheidung über die Mischung wie für die tatsächliche.
- **Der Schalter pro Sprache.** Für jede der 204 Sprachvarianten von FLORES-200 legt `switch.json` fest, ob mit Qwen3.5 gemischt wird (bei 104 davon) oder Qwen3.5 allein zum Einsatz kommt – je nachdem, was auf der dev-Hälfte von FLORES-200 genauer war. Englisch, Spanisch, Deutsch und Französisch gehören zu den Sprachen, bei denen Qwen3.5 allein gewinnt, bis das Modell deinen eigenen Schreibstil gelernt hat ([weiter unten](#learning-how-you-write)).
- **Die bereits getippten Buchstaben einhalten.** Wenn du mitten in einem Wort bist, werden nur Fortsetzungen beibehalten, die zu den bereits getippten Buchstaben passen. Daraus wird das Wort vervollständigt.
- **Die Wortliste.** Sobald zwei Buchstaben eines Wortes getippt sind, berücksichtigt die Engine auch die 20 häufigsten Wörter der Sprache, die damit beginnen. Die 23 MB große Liste umfasst 183 Sprachen und beruht auf Worthäufigkeiten in den öffentlichen Texten für das Vortraining. Hydor lädt sie einmalig zusammen mit dem kleinen Modell herunter. Ein Wortkandidat erhält die Bewertung `ln P(word) + 0.25 · ln f(word)`: P ist die von den Modellen ermittelte Wahrscheinlichkeit des ganzen Wortes, und f ist sein Anteil an der Gesamthäufigkeit aller Wörter auf der Liste. Ob ein Wort angezeigt wird, hängt weiterhin allein davon ab, ob die von den Modellen ermittelte Wahrscheinlichkeit den Schwellenwert erreicht. Die Liste ändert also, welches Wort angezeigt wird, nicht wie oft. Auf den zurückgehaltenen Texten des Vergleichs spart sie 3 bis 6 weitere Tastendrücke pro 100.

## Wissen, wann man still bleibt

Ein falscher Vorschlag ist schlechter als gar keiner: Er stört dich. Deshalb hat jede Vorhersage einen Konfidenzwert, und Hydor zeigt sie nur an, wenn dieser hoch genug ist. **Mindestkonfidenz für die Anzeige** legt den Schwellenwert fest. Die drei Optionen geben vor, wie oft ein angezeigter Vorschlag richtig sein soll: **Mehr** (die Standardeinstellung) zielt auf 20%, **Ausgewogen** auf 40% und **Sicherer** auf 50%.

**Unter der Haube.** Eine Konfidenz von 0,8 sagt wenig aus, solange du nicht weißt, wie oft Vorschläge mit diesem Wert richtig sind. Die Datei `calibration.json` der Modellkarte enthält die Schwellenwerte, bei denen auf FLORES-200 jeweils 30 %, 40 % oder 50 % der angezeigten Vorschläge richtig sind, getrennt für die Mischung, Qwen3.5 allein und das kleine Modell allein. Hydor ermittelt den Schwellenwert für 20 % auf dieselbe Weise. Bei anderen Textarten führt derselbe Schwellenwert zu anderen Ergebnissen.

In den Chats einer Person waren beim Schwellenwert für 30 % zwar 41 % der Vorschläge richtig, doch nur bei 46 % der Gelegenheiten erschien überhaupt ein Vorschlag. Beim Schwellenwert für 20 % waren 29 % richtig, und die Abdeckung stieg auf 71 %. Deshalb verwendet **Mehr** den niedrigeren Schwellenwert.

Wie gut eine Konfiguration ist, wird als **eingesparte Tipparbeit** gemessen: der Anteil aller Tastendrücke, die du ohne Hilfe machen würdest und die dir Vorschläge abnehmen. Einen Vorschlag zu übernehmen kostet einen Druck auf <kbd>Tab</kbd>. Ein Vorschlag, der 6 Buchstaben ergänzt, spart also 5 Tastendrücke.

<!-- figure: keystrokes -->

Ein Modell, das bei jedem Tastendruck einen Vorschlag macht, spart immer mehr Tipparbeit. Doch die meisten seiner Vorschläge sind falsch und stören dich. Für einen fairen Vergleich stellt man den Schwellenwert jedes Modells so ein, dass derselbe Anteil seiner Vorschläge richtig ist. Dann zählt man die eingesparten Tastendrücke. Der Test umfasste 193 Sprachen, die Leerzeichen verwenden. Für jede Sprache wurden die ersten 16 Wörter von jeweils 20 Sätzen aus FLORES-200 devtest verwendet. Das Modell hatte keinen der Sätze gesehen. Jedes System erreichte seinen Zielwert.

<!-- figure: threshold -->

Bei **Ausgewogen** spart die gemischte Konfiguration 10.3% der Tastendrücke gegenüber 9.0% mit Qwen3.5 allein, also 1.3 Punkte mehr (95%-Intervall +1.2 bis +1.5). Wird pro Sprache statt pro Satz gemittelt, sind es 10.4% gegenüber 9.1%, und für die Sprache am Median 8.9% gegenüber 6.7%. Das kleine Modell allein spart 5.7%: Seine Aufgabe ist, das größere zu ergänzen, nicht es zu ersetzen.

## Etwa 200 Sprachen

Die meisten Autovervollständigungen funktionieren gut auf Englisch und in ein paar anderen Sprachen. Bei einem großen Modell ist es genauso: In den Sprachen, von denen es wenig gelesen hat, sind seine Vorhersagen am schlechtesten. Das kleine Modell wurde darauf trainiert, genau dort nützlich zu sein.

**Unter der Haube.** Es lernte ausschließlich aus öffentlichen Texten: einem Korpus aus 49,4 Milliarden Tokens in 202 Sprachen, größtenteils [FineWeb-2](https://huggingface.co/datasets/HuggingFaceFW/fineweb-2) und [FineWeb-Edu](https://huggingface.co/datasets/HuggingFaceFW/fineweb-edu), ergänzt um etwas Wikipedia und MADLAD-400 für Sprachen mit wenig Webtext sowie einige Unterhaltungen. Jedes Dokument, das einen Satz aus FLORES-200 enthielt, wurde vorher entfernt, damit die Testsätze für das Modell neu sind. Für die ersten drei Trainingsstufen wurden zunächst etwa 2 Milliarden Tokens verwendet, dann 7,5 Milliarden und schließlich 10 Milliarden.

In der dritten Stufe entfallen 70 % der Texte auf die 141 Sprachen, in denen Qwen3.5-0.8B am schwächsten ist, 27 % auf die übrigen Sprachen und 3 % auf Chats. Für manche Sprachen liest das Modell denselben Text bis zu 10 Mal. Bei einem einzigen Durchlauf durch das gesamte Korpus war der Anteil der kleineren Sprachen nur ein Zehntel so groß. Das so trainierte Modell schnitt im Durchschnitt besser ab, aber genau dort schlechter, wo Qwen3.5 Hilfe braucht.

Die vierte Stufe von Version 2 nutzt 1 Milliarde Tokens. Etwa ein Drittel stammt aus Nachrichten von Menschen an einen Assistenten und aus E-Mails. Bei E-Mails spart das kleine Modell allein 23,4 % der Tastendrücke gegenüber 17,0 % bei Version 1. Auch in Chats spart es mehr. Ein Kontrolllauf nur mit Webtext brachte in beiden Fällen keinen Gewinn.

<!-- figure: languages -->

Diese vier gehören zu den größten Verbesserungen, die die Modellkarte aufführt. Bei nur 20 Sätzen pro Sprache schwanken die Ergebnisse allerdings stark. Die Messgröße für die beste Vorhersage ist stabiler. *acc@1* gibt an, wie oft die beste Vorhersage des Modells für das nächste Token dem tatsächlichen Token entspricht, gemessen über 204 Sprachen mit jeweils 40 Sätzen. Über alle 204 Sprachen erreicht die Mischung 23.0% gegenüber 21.3% mit Qwen3.5 allein; über die 57 Sprachen, in denen Qwen3.5 am schwächsten ist (unter 10%), sind es 8.6% gegenüber 6.6%. Dort schlägt schon das kleine Modell allein mit 8.0% Qwen3.5. Insgesamt schlägt es Qwen3.5 in 75 Sprachen, und die Mischung ist in 84 besser und in 10 schlechter (um mehr als einen halben Punkt).

Die Kehrseite zeigt sich im Englischen. Bei Nachrichten an einen Assistenten und bei E-Mails bringt die Beimischung des kleinen Modells nichts: bei **Ausgewogen** 38.0% gegenüber 38.3% mit Qwen3.5 allein bei Nachrichten und 33.0% gegenüber 33.1% bei E-Mails. Dafür ist der Schalter da.

## Deinen Schreibstil lernen

Standardmäßig lernt das kleine Modell auch deine eigenen Wörter: die Namen, Begriffe und Schreibweisen, die du verwendest. Es liest die Quellen, die du eingeschaltet lässt: deine Nachrichten an Agenten, die Antworten der Agenten, deine selbst geschriebenen Memory-Notizen und deine Dokumente.

Das geschieht, wenn der Computer gerade wenig zu tun hat (du hast seit zehn Minuten nicht getippt, und es ist ausreichend Arbeitsspeicher frei), im Hintergrund und mit niedrigster Priorität – jede Nacht, jede Woche oder nur dann, wenn du **Jetzt neu trainieren** drückst. Beim Training des Modells für Wortvorschläge verlässt kein Text deinen Computer. Das dabei entstehende Modell wird im Datenordner der App gespeichert und mit niemandem geteilt.

<!-- figure: learning -->

Auf einem Computer ohne Grafikkarte kann ein Lauf Stunden dauern. Wenn eine NVIDIA-Karte mit mindestens 4 GB freiem Speicher oder ein Mac mit Apple silicon vorhanden ist, wird diese Hardware zum Lernen genutzt, und es geht um ein Vielfaches schneller. Eine Karte, die kein anderes Programm nutzt, hat Vorrang. Wenn auf jeder Karte ein Modellserver läuft (vLLM, Ollama), teilt sich ein Lauf eine Karte, deren Server gerade untätig ist, und lässt zusätzlich 2 GB frei. Während die Server arbeiten, lernt das Modell auf dem Prozessor.

Einen laufenden Vorgang kannst du **Pausieren**. Dabei bleibt das bisher Gelernte auch über einen Neustart hinweg erhalten, und du kannst anschließend **Fortsetzen**. Mit **Stoppen** verwirfst du dagegen diesen Lauf und behältst dein bisheriges Modell. **Gelerntes vergessen** löscht das aus deinen Texten entstandene Modell und kehrt zu dem Modell zurück, das mit der App geliefert wurde.

**Unter der Haube.** Wer ein Modell mit Texten einer einzigen Person trainiert, riskiert, dass es Gelerntes vergisst. Als jeder kurze nächtliche Lauf auf dem vorherigen aufbaute, wurde das Modell über mehrere Wochen schlechter, erst in anderen Sprachen und schließlich auch bei deinen eigenen Texten. Hydor beugt dem auf zwei Arten vor. **Jeder Lauf beginnt wieder mit dem Modell, das mit der App geliefert wurde**, und nutzt alle von dir ausgewählten Quellen, bis zu den letzten rund drei Millionen Wörtern.

Außerdem werden **neben deinen Texten erneut öffentliche Texte eingespielt**. Mit dem Modell werden 20 Millionen Tokens öffentlicher Texte geliefert. Jeder Lauf verwendet andere Passagen daraus, damit das Modell die anderen Sprachen behält. Was du getippt hast, zählt mehr als der Rest (**Gewichtung meiner eigenen Wörter**, standardmäßig 4, von 1 bis 16).

Die personalisierte Kopie wird dann nur für die Sprachen verwendet, in denen du schreibst (laut Modellkarte, sobald sie mindestens 2,000 Tokens einer Sprache gelernt hat). Für alle anderen Sprachen ist das mit der App gelieferte Modell zuständig. So geht das Lernen nie zulasten einer Sprache, die du nicht verwendest. Das braucht etwa 250 MB zusätzlichen Arbeitsspeicher, während die Vorschläge laufen.

Was bringt das? Die Modellkarte hat es anhand der Chatnachrichten einer Person an KI-Agenten gemessen, überwiegend an Coding-Agenten. Das Modell lernte aus den Nachrichten, die vor dem 28 October 2026 geschrieben wurden, und wurde anschließend mit 673 Nachrichten aus den letzten zwei Wochen dieser Person getestet, die es noch nie gesehen hatte:

<!-- figure: personal -->

Bevor es gelernt hat, würde die Beimischung des kleinen Modells in diesem Chat 2.1 Punkte kosten (28.4% gegenüber 30.5%). Deshalb verwendet Hydor für Englisch zunächst Qwen3.5 allein. Nach der Personalisierung spart die Mischung 0.8 Punkte mehr als Qwen3.5 allein (31.3% gegenüber 30.5%; 95%-Intervall +0.1 bis +1.4). Auf einem Computer ohne genügend Arbeitsspeicher für Qwen3.5 gewinnt das kleine Modell allein 5.7 Punkte hinzu, etwa ein Drittel mehr. Das sind die Nachrichten einer einzelnen Person, größtenteils an Coding-Agenten: Versteh es als Orientierung, nicht als Versprechen. Bei dir kann es anders ausfallen.

## Offen und einfach auszuprobieren

Das Modell `grayling-49m` ist auf [Hugging Face](https://huggingface.co/algoprog/grayling-49m) unter der AGPL-3.0-only verfügbar, genau wie Hydor selbst. Sein Tokenizer stammt von Qwen3.5 und steht unter der Apache-2.0. Das Modell läuft in [Grayling](https://github.com/algoprog/grayling). Jedes Programm auf deinem Computer kann [die in Rust geschriebene Engine](https://github.com/algoprog/grayling/tree/main/crates/grayling) nutzen. Im selben Repository findest du unter [`training`](https://github.com/algoprog/grayling/tree/main/training) das Trainingsrezept und die Testskripte. Für Vorschläge in den Textfeldern beliebiger Programme lade Graylings Desktop-App für macOS, Windows oder Linux aus den [Releases](https://github.com/algoprog/grayling/releases) herunter.

Es ist kein `transformers`-Modell, deshalb kann `AutoModel` es nicht laden. Graylings Python-Paket kann das, ohne PyTorch und ohne etwas kompilieren zu müssen:

```bash
pip install grayling huggingface_hub
```

```python
from huggingface_hub import snapshot_download
from grayling import Engine

path = snapshot_download("algoprog/grayling-49m")  # ~337 MB, once
engine = Engine.load(path, words=path + "/words.bin")  # words= is optional: the word list

texts = ["Buenos días, quería preguntarte si podrías enviarme el docu",
         "Thank you for your "]
for text in texts:
    r = engine.suggest({"surface": "text", "text": text, "precision": 0.3})
    print(repr(text))
    print(f"   word={r['word']!r}  confidence={r['conf']:.2f}  needed={r['theta']:.2f}  show={r['show']}")
```

Der Snapshot enthält auch die Wortliste `words.bin` (23 MB; insgesamt etwa 337 MB). Lässt du `words=` weg, arbeitet die Engine ohne sie. Laut Modellkarte gibt der erste Text `word='mento'` mit einer Konfidenz von 0.77 bei einem erforderlichen Wert von 0.24 aus (`show=True`); der zweite gibt `word='help.'` mit 0.06 aus (`show=False`): Das Modell ist sich nur zu 6% sicher und bleibt deshalb still. `precision` ist der Anteil der angezeigten Vorschläge, der richtig sein soll: **Mehr** entspricht `0.2`, **Ausgewogen** `0.4` und **Sicherer** `0.5`. Die Tabelle der Modellkarte beginnt bei `0.3` (ein niedrigerer Wert erhält dessen Schwellenwert), und Hydor ergänzt den auf dieselbe Weise gemessenen Schwellenwert für `0.2`.

## Im Vergleich mit Smartphone-Tastaturen

Smartphone-Tastaturen machen das seit Jahren. Daher ist die Frage berechtigt, wie ein Vorschlag von Grayling im Vergleich abschneidet. Der Test: dieselben 279 Texte, Taste für Taste in jedes Programm eingegeben. Es sind 60 englische Nachrichten, die Menschen an einen Assistenten geschrieben haben (aus OpenAssistant oasst2), sowie 59 englische Sätze und 160 Sätze in acht anderen Sprachen aus FLORES-200 devtest. Jedes Programm geht auf seine eigene Weise mit dem Leerzeichen um: Grayling mit dem Leerzeichen nach <kbd>Tab</kbd>, die Tastaturen mit ihrem automatischen Leerzeichen. Grayling verwendet seinen Standardschwellenwert (**Mehr**, 20% richtig). Die Tabelle zeigt den Anteil der Tastendrücke, die der erste Vorschlag einspart.

| | Englische Nachrichten | Englische Sätze | 8 weitere Sprachen |
|---|---|---|---|
| Grayling, beide Modelle | 43.4% | 45.3% | 35.0% |
| Grayling, kleines Modell allein | 34.2% | 31.0% | 20.2% |
| Gboard (Android) | 35.0% | 28.3% | 26.9% |
| iPhone-Tastatur (QuickType) | 34.1% | 34.8% | 30.6% |

Mit beiden Modellen spart Graylings einzelnes graues Wort in allen drei Gruppen mehr als der erste Vorschlag jeder der beiden Tastaturen: gegenüber Gboard um 8.4, 16.9 und 8.1 Punkte, gegenüber der iPhone-Tastatur um 9.3, 10.5 und 4.4. Jedes gepaarte 95%-Intervall liegt über null. Die Nachrichten lassen Grayling besser aussehen: Das kleine Modell hat die meisten OpenAssistant-Unterhaltungen während des Trainings gelesen, während die FLORES-200-Sätze vom Training ausgeschlossen waren.

Zum fairen Vergleich gehört auch der Rest. Die Tastaturen zeigen eine Leiste mit drei Wörtern, und das Antippen jedes dieser drei zählt als Hilfe. So gezählt spart Gboard 43.6%, 37.9% und 36.6%, die iPhone-Tastatur 46.5%, 47.4% und 39.1%. Gboards Leiste liegt bei englischen Nachrichten gleichauf mit Grayling, in den anderen Sprachen etwas davor (1.6 Punkte) und bei englischen Sätzen dahinter. Die iPhone-Leiste liegt in allen drei Gruppen um 2 bis 4 Punkte vorn. Das kleine Modell allein liegt in den anderen Sprachen hinter beiden Tastaturen.

**Unter der Haube.** Die Methode und die Zahlen zu jedem getesteten Programm (macOS, Windows, Edge, andere Android-Tastaturen und Linux-Programme) stehen in [`evals/report.md`](https://github.com/algoprog/grayling/blob/main/evals/report.md) im Repository, zusammen mit den Angaben dazu, was sich jeweils messen ließ und was nicht.

## Was es nicht kann

Klein bleibt klein. Ein Modell dieser Größe macht einfache Fehler: falsche grammatische Übereinstimmung, seltene Wörter, Namen. Allein spart es 5.7% der Tastendrücke, wo Qwen3.5 9.0% spart (bei 40% richtigen Vorschlägen, auf FLORES). Sein Wert liegt in der Mischung und in dem, was es von dir lernt.

Es wurde mit FLORES-200-Sätzen (übersetzten Nachrichten-, Reise- und Wiki-Texten), mit zwei öffentlichen Sammlungen von Nachrichten und E-Mails sowie mit den Chats einer einzelnen Person getestet, nicht mit einem breiten Spektrum an Chats oder Dokumenten. Der Schwellenwert stammt aus FLORES und führt deshalb anderswo zu einem anderen Anteil richtiger Vorschläge. Das Modell hat die meisten OpenAssistant-Unterhaltungen im Vortraining gesehen, deshalb lassen seine Zahlen für diese Nachrichten es besser aussehen.

Der Vergleich mit Smartphone-Tastaturen beruht auf einem einzigen Satz von 279 Texten, ausgeführt auf einem Computer, wobei die Tastaturen über ihre Emulatoren und Simulatoren gesteuert wurden. Er gibt eine Orientierung für den Vergleich, misst aber nicht, wie sich die Tastaturen in der Hand anfühlen (der Bericht nennt, was sich jeweils messen ließ und was nicht).

Für etwa ein Drittel der Sprachen gibt es wenig öffentlichen Text, und die Genauigkeit ist selbst mit diesem Modell gering (8.6% in den schwächsten 57). Manche Sprachen lassen sich nicht zuverlässig erkennen, und für einige gibt es überhaupt kein Profil.

Und Webtext bringt die Verzerrungen des Webs mit. Version 2 hat auch aus Nachrichten und E-Mails echter Menschen gelernt. Über die Filterung der Quellen hinaus wird nichts gefiltert, deshalb können beleidigende oder private Texte in einem Vorschlag auftauchen. Ein Vorschlag ist ein einzelnes Wort, das der tippenden Person angezeigt wird. Sie entscheidet, ob sie es übernimmt. Du kannst die Funktion jederzeit unter **Einstellungen → Funktionen → Wortvorschläge** ausschalten.
