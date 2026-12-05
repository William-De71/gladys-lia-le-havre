# LiA Le Havre

## Überblick

Diese Integration bringt **LiA** in Gladys: die Trams A und B, die Busse und die Standseilbahn der Côte von Le Havre Seine Métropole. Sie liefert die **nächsten Abfahrten, in Echtzeit korrigiert, mit ihrer Verspätung**, an den Haltestellen deiner Wahl (drei im Formular, bis zu 10 weitere per Schaltfläche), gefiltert nach Linie und Richtung. Sie verfolgt auch die **Verkehrslage** von bis zu sechs Linien (normal, Verkehrsinformation, gestört, stark gestört) nach den Meldungen von LiA: Umleitungen, nicht bediente Haltestellen, Bauarbeiten, Sonderfahrpläne. Jede Haltestelle und jede Linie wird ein Gerät für das Dashboard und für Szenen.

Die Daten stammen aus den **offiziellen Open Data von LiA** (`opendata.transports-lia.fr`, gelistet auf `transport.data.gouv.fr`), unter der Lizenz ODbL: kein Konto und kein Schlüssel. Der **Fahrplan** (GTFS) wird einmal am Tag heruntergeladen, wenn er sich geändert hat, und von der Integration aufbewahrt. Die **Echtzeit** (GTFS-RT) des ganzen Netzes wird mit **einer einzigen Anfrage für alle verfolgten Haltestellen** gelesen, standardmäßig jede Minute (alle 10 Minuten, solange keine Haltestelle in der nächsten halben Stunde etwas ankündigt, nachts). Die Meldungen werden alle 5 Minuten gelesen.

LiA verfolgt seine Trams und Busse etwa **zwei Stunden im Voraus**: Für diese Abfahrten werden geschätzte Zeit und Verspätung angegeben. Darüber hinaus gilt der **Fahrplan**, gekennzeichnet mit „(Fahrplan)“. **Ausgefallene Fahrten** und **nicht bediente Haltestellen** werden angezeigt.

Es ist eine **Cloud**-Integration: Sie kontaktiert nur `opendata.transports-lia.fr`, das Open-Data-Portal von LiA (Fahrplan, Echtzeit und Meldungen). Sonst verlässt nichts dein Netzwerk.

## Voraussetzungen

- Gladys Assistant 5.3.0 oder neuer.
- Sonst nichts: Die Open Data von LiA brauchen weder Konto noch Schlüssel.

## Konfiguration

| Feld                | Was eingeben                                                                                                  |
| ------------------- | ------------------------------------------------------------------------------------------------------------- |
| Haltestelle 1, 2, 3 | Der Name der Haltestelle, wie er dort steht („Gares“, „Hôtel de Ville“), oder eine Bahnsteigkennung („3959“). |
| Linie               | Nur diese Linie: „A“, „tram A“, „C2“, „9“, „funiculaire“. Leer: alle Linien der Haltestelle.                  |
| Richtung            | Nur die Ziele mit diesen Wörtern: „Grand Hameau“, „La Plage \| Pré Fleuri“. Leer: beide Richtungen.           |
| Verfolgte Linien    | Die Linien, deren Verkehrslage du verfolgst, bis zu sechs: „A, B, C2, FUNI“.                                  |
| Lesen der Echtzeit  | Alle 30 Sekunden, jede Minute, alle 2 Minuten oder alle 5 Minuten.                                            |
| Sprache der Texte   | Gerätenamen, Zusammenfassungen und Ausgaben der Szenen. Haltestellennamen und Meldungen bleiben Französisch.  |

Eine Haltestelle vereint die Bahnsteige eines Namens an einem Ort: „Gares“ vereint die 14 Bahnsteige der Trams und Busse am Bahnhof. Gibt es denselben Namen an mehreren Orten („Mairie“, „Centre“, „Eglise“), sind es mehrere Haltestellen: Gib dann die Kennung eines ihrer Bahnsteige ein. Die Schaltfläche **Haltestelle suchen** listet die Haltestellen mit einigen Wörtern, mit den Kennungen ihrer Bahnsteige und ihren Linien („Mairie [3428, 3429] → 10“). Einige Wörter genügen, wenn nur eine Haltestelle sie enthält („hotel ville“). **Verbindung testen** fragt den Fahrplan erneut ab und liest sofort jede Haltestelle und jede Linie.

Eine Linie schreibt man wie am Fahrzeug: „A“, „B“, „C1“ bis „C8“, „9“, „21“… „tram A“ geht auch; die Standseilbahn ist „FUNI“ („funiculaire“ geht auch).

Mehr Haltestellen als die drei des Formulars (Zuhause, Arbeit, Schule…): **Haltestelle hinzufügen** nimmt dieselben drei Felder — Haltestelle, Linie, Richtung — und verfolgt bis zu 10 weitere. **Haltestellen auflisten** zeigt alle verfolgten Haltestellen nummeriert; **Haltestelle entfernen** nimmt diese Nummer (oder den Namen). Die hinzugefügten Haltestellen bleiben in der Gladys-Konfiguration, also in ihren Sicherungen.

## Verwendung

### Geräte

Erstelle im Tab **Entdecken** die gewünschten Geräte:

- **LiA \<Haltestelle\>**: die nächste Abfahrt als Text („A → GRAND HAMEAU · 3 min (+2 min Verspätung)“), die Wartezeit der nächsten und der folgenden Abfahrt (Minuten) und die Verspätung der nächsten (Minuten, nur bei Echtzeit veröffentlicht);
- **LiA Tram A**, **LiA Linie C2**, **LiA Standseilbahn**…: die Verkehrslage als Text („Verkehr gestört: Travaux rue de Paris - Ligne C2“) und die Zahl der laufenden Verkehrsmeldungen.

Die Ziele stehen in Großbuchstaben, wie LiA sie auf seinen Anzeigen schreibt; die Standseilbahn, ohne Ziel veröffentlicht, zeigt ihre letzte Haltestelle („Pl. Thiers“). Nachts, ohne Abfahrt in den nächsten drei Stunden, zeigt das Gerät die erste Abfahrt am Morgen.

### Verkehrslage

LiA veröffentlicht **Meldungen**: einen Titel, einen Text, die betroffenen Linien oder Haltestellen und ihre Zeiträume. Der Zustand einer Linie ergibt sich aus ihrer schwersten laufenden Meldung: **stark gestört** bei einer Unterbrechung oder Schließung, **gestört** bei einer Umleitung, nicht bedienten Haltestellen oder Verspätungen, sonst **Verkehrsinformation**; **normal** ohne Meldung. Eine Meldung zu einem Bahnsteig gilt für die Linien dieses Bahnsteigs. Eine Meldung, die in den nächsten drei Tagen beginnt, erscheint als „demnächst“. Meldungen für das ganze Netz, die weder Linie noch Haltestelle nennen („Je monte, je valide“, Zufriedenheitsumfragen), ändern keine Linie und werden nicht angezeigt. Den Code, den LiA vor den Titel setzt („C10“), entfernt die Integration.

### Dashboard-Widgets

![Das Widget LiA Abfahrten an Gares und das Widget LiA Verkehrslage der Trams, der Standseilbahn und einiger Buslinien (generierte Illustration, kein Screenshot)](https://raw.githubusercontent.com/William-De71/gladys-lia-le-havre/main/docs/assets/widgets.de.png)

- **LiA Abfahrten**: die nächsten Abfahrten einer Haltestelle, kompakt. Eine Zeile pro Linie und Ziel, mit ihren zwei nächsten Abfahrten, jede mit ihrer Einheit („2 min · 12 min“; ab einer Stunde Wartezeit die Uhrzeit: „23:55 · 00:05“). Eine Abfahrt eines anderen Tages nennt ihren Tag („morgen 05:30“) und steht dann allein. Innerhalb der Stunde ausgefallene Fahrten und nicht bediente Haltestellen werden angezeigt („5 min · entfällt 17:57 · 25 min“) und färben die Zeile orange, wie eine Verspätung ab 5 Minuten. Ist eine Zeile zu lang, fällt zuerst die übernächste Abfahrt weg, dann die Ausfälle: Die nächste Abfahrt bleibt immer. Die Einstellung **Angezeigte Fahrten** legt die Zahl der Zeilen fest. Wähle eine verfolgte Haltestelle oder gib in den Widget-Einstellungen eine beliebige Haltestelle (und eine Linie) ein. Mit **Mehrere Haltestellen** zeigt ein Widget mehrere Haltestellen-Geräte: die einer Haltestelle unter ihrem Namen; bei verschiedenen Haltestellen beginnt jede mit einer Zeile mit ihrem Namen.
- **LiA Verkehrslage**: der Zustand jeder Linie, dann die laufenden Meldungen und die der nächsten drei Tage, mit ihrem Zeitraum. Tippe auf eine Karte für den vollständigen Text. Die verfolgten Linien, die in den Einstellungen eingegebenen oder die beiden Trams und die Standseilbahn, wenn du keine verfolgst.

### Szenen

Auslöser, einmal pro Änderung (die erste Lesung dient nur als Referenz):

- **LiA: Abfahrt bald**: eine Abfahrt an einer verfolgten Haltestelle fährt in 2, 3, 5, 10, 15 oder 20 Minuten ab, gerechnet nach ihrer Echtzeit-Schätzung.
- **LiA: Abfahrt entfällt**: eine Fahrt der nächsten Stunde an einer verfolgten Haltestelle entfällt oder bedient die Haltestelle nicht.
- **LiA: Linie gestört**: eine verfolgte Linie wird gestört oder stark gestört.
- **LiA: wieder normal**: keine laufende Störung mehr auf der Linie.
- **LiA: neue Verkehrsmeldung**: LiA veröffentlicht eine Meldung zu einer verfolgten Linie, aktuell oder demnächst.

Jeder liefert einen fertigen Satz, `{{triggerEvent.data.summary}}`, und seine Werte (Linie, Ziel, Uhrzeit, Verspätung, Titel, Text, Beginn und Ende…). Die Aktionen **LiA: nächste Abfahrten** und **LiA: Verkehrslage einer Linie** liefern dieselbe Art von Werten, für eine Nachricht oder eine Bedingung.

Beispiele:

- Wenn die Tram A Richtung Grand Hameau in 10 Minuten an Hôtel de Ville abfährt → die Lampe im Flur grün schalten.
- Wenn eine Abfahrt deiner Haltestelle entfällt oder die Linie C2 umgeleitet wird → die Zusammenfassung vor dem Losgehen aufs Handy schicken.
- An jedem Wochentag um 7:30 → die nächsten Abfahrten deiner Haltestelle lesen und vom Küchenlautsprecher ansagen lassen.

### Transport

Nur Cloud: Die Daten kommen aus dem Internet. Der Fahrplan einmal am Tag, die Echtzeit des ganzen Netzes in einer Anfrage, die Meldungen alle 5 Minuten.

## Fehlerbehebung

- **„Unbekannt oder mehrdeutig“**: Nutze **Haltestelle suchen** und kopiere den genauen Namen oder eine Bahnsteigkennung (ein Name an mehreren Orten braucht eine Bahnsteigkennung); für eine Linie ihren Namen wie am Fahrzeug („A“, „C2“, „9“, „FUNI“).
- **„(Fahrplan)“ hinter einer Abfahrt**: Die Fahrt liegt mehr als zwei Stunden entfernt oder wird von LiA noch nicht verfolgt; die Uhrzeit ist die des Fahrplans.
- **Keine Abfahrt in der eingegebenen Richtung**: Die Ziele sind die auf den Fahrzeugen („GRAND HAMEAU“, „LA PLAGE“, „PRE FLEURI“); leere die Richtung, um alle zu sehen.
- **„Die Open Data von LiA antworten nicht“**: Die Integration versucht es bei jeder Lesung erneut; bis dahin kommen die Abfahrten aus dem gespeicherten Fahrplan.
- **Ein Problem melden**: Drücke **Diagnose** und kopiere die Zeilen, die mit „LiA diagnostic“ beginnen, aus dem Tab Protokolle in ein GitHub-Issue oder eine Antwort im Forum, mit den Versionen von Gladys und der Integration.
