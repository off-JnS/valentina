# Notizen

Was ich entschieden habe, wo die Vorgabe offen war — und was ich mit mehr Zeit anders
bauen würde.

---

## Entscheidungen

### Ein zweiter Scan legt keine zweite Karte an

Wer schon eine Karte dieses Ladens hat und den Theken-QR erneut scannt, bekommt die
vorhandene Karte zu sehen. Sonst hätte man nach drei Besuchen drei leere Karten im Stapel.
Der Abgleich läuft über den Slug im Browserspeicher.

### Eine volle Karte lässt sich nicht weiterstempeln

`stamp.php` lehnt eine Karte ab, die schon voll ist (`schonVoll`). Der Ladenbereich macht
daraus sofort das Angebot, stattdessen einzulösen — ein Tipp, fertig. Die Alternative wäre
gewesen, über das Ziel hinaus zu sammeln; dann wären beim Einlösen aber Stempel
verschwunden, und an der Theke müsste jemand darüber nachdenken. Das wollte ich nicht.

### Karten werden angelegt, nicht erst beim ersten Stempel

Die Kundin muss ihren QR-Code vorzeigen können, bevor der erste Stempel drauf ist — also
entsteht die Karte beim Scannen. Damit das niemand zum Aufblähen der Zahlen benutzt:
20 neue Karten pro Stunde und IP, Karten ohne Stempel verschwinden nach 30 Tagen, und in
der Übersicht steht „Karten mit mindestens einem Stempel“ oben.

### Acht Farben statt freier Farbwahl

Ein freier Farbwähler produziert früher oder später Hellgelb auf Karton. Es gibt deshalb
acht Stempelfarben, jede gegen die Kartonfläche gemessen (alle ≥ 4,5:1). Wer wirklich eine
eigene Farbe braucht: die Liste steht in `assets/js/business.js` unter `FARBEN`, der Server
nimmt jeden gültigen Hexwert an.

### Der Kurzcode hat sechs Zeichen

Aus einem Alphabet ohne I, L, O und U — nichts, was am Telefon zu „war das eine Null oder
ein O?“ führt. Sechs Zeichen sind knapp eine Milliarde Möglichkeiten; zusammen mit der
Ratenbegrenzung (30 Suchen in 5 Minuten) und der nötigen Anmeldung des Ladens reicht das.
Beim Eintippen werden I, L, O und U automatisch auf 1, 1, 0 und V gebogen.

### Ein Laden pro Installation, aber `laden_id` überall

Jede Tabelle trägt `laden_id`, und `slug` ist eindeutig. Mehrere Läden sind damit eine
Frage der Wegführung und der Anmeldung, keine Datenwanderung. Heute meldet sich der
Ladenbereich fest an `laden_id = 1` an.

### Die Karte fragt regelmäßig nach

Solange eine Karte offen ist, fragt die Kundenseite alle 5 Sekunden nach dem Stand;
passiert 20-mal nichts, wird der Abstand auf 20 Sekunden gestreckt, und im Hintergrund
läuft gar nichts. Das ist der Grund, warum der Abdruck auf dem Handy landet, das schon in
der Hand liegt — der eigentliche Moment der App. Ein Server-Sent-Event wäre eleganter,
aber auf Shared Hosting hält niemand eine offene Verbindung durch.

### Die Unregelmäßigkeit des Abdrucks ist gesät, nicht zufällig

Winkel, Versatz, Farbdichte und die Filtervariante hängen an `hash(Kartencode + Feldnummer)`.
Beim Neuladen sitzt jeder Stempel wieder genau so schief wie vorher. Mit echtem Zufall
mischt sich die Karte bei jedem Öffnen neu, und man sieht sofort, dass nichts davon echt
ist.

### `check.php` macht nach der Einrichtung zu

Solange kein Laden existiert, zeigt die Prüfseite alles. Danach nur noch nach der
Anmeldung — Serverpfade und Modulliste gehen sonst jeden etwas an, der die Adresse rät.
Im README steht trotzdem, dass man die Datei am Ende löschen soll.

### Der Demobetrieb verlangt kein Passwort

`?demo=1` schaltet `api.js` auf `demo.js` um; dort ist der Ladenbereich immer angemeldet
und die Sperre steht auf 5 statt 180 Sekunden. Anders ließe sich die Vorführung nicht auf
einem Gerät durchspielen. Beides steht als Kommentar oben in `demo.js`, damit es niemand
für einen Fehler hält.

### Töne werden gerechnet, nicht geladen

Der Schlag beim Stempeln ist ein Sinus mit einem Rauschanschlag aus der Web Audio API.
Keine Audiodatei, kein zusätzlicher Abruf, und die Lautstärke passt überall gleich.

### Alles Fremde liegt im Projekt

Keine Schrift, kein Skript, kein Bild kommt zur Laufzeit von einem fremden Server. Die
`.htaccess` setzt eine Content-Security-Policy, die genau das erzwingt: `default-src 'self'`.

### Die Textbausteine liegen an zwei Stellen

`assets/js/strings.js` für den Browser, `api/strings.php` für den Server. Eine gemeinsame
Datei ginge nur mit einem Bauschritt oder einem zusätzlichen Abruf — beides wollte ich hier
nicht. Fehlerschlüssel wie `sperre` oder `schonVoll` sind in beiden Dateien gleich benannt.

---

## Apple Wallet

Bewusst draußen: ein Pass braucht ein Apple-Developer-Zertifikat für 99 $ im Jahr und einen
Server, der Push verschicken kann. Beides passt nicht zu „Dateien hochladen und es läuft“.

Die Daten sind aber schon so geschnitten, dass ein Pass daraus entstehen könnte. `pass.json`
würde sich direkt aus der Antwort von `card.php` füllen lassen:

| Feld im Pass | kommt aus |
|---|---|
| `organizationName`, `logoText` | `laden.name` |
| `serialNumber` | `karte.code` |
| `barcodes[0].message` | das Kartentoken |
| `primaryFields` (Stand) | `karte.stempel` / `karte.ziel` |
| `secondaryFields` (Belohnung) | `laden.lohn` |
| `backFields` (Kleingedrucktes) | `laden.kleingedrucktes` |
| `foregroundColor` / `labelColor` | `laden.farbe` |

Was zusätzlich nötig wäre:

1. **Zertifikate.** Pass Type ID und das WWDR-Zwischenzertifikat, dazu eine Pass Type ID im
   Developer-Portal. Der private Schlüssel müsste auf dem Server liegen — außerhalb des
   Webverzeichnisses, wie die Datenbank.
2. **Signieren.** Ein `.pkpass` ist eine ZIP aus `pass.json`, den Bildern und einer
   `manifest.json` mit SHA-1-Summen, signiert als PKCS#7. In PHP geht das mit
   `openssl_pkcs7_sign()` und `ZipArchive`; beides ist auf Hostinger üblicherweise da.
   Ein neuer Endpunkt `api/pass.php` würde das Token entgegennehmen und die Datei ausliefern.
3. **Aktualisieren.** Damit sich der Stand auf dem Sperrbildschirm ändert, braucht es die
   Web-Service-Schnittstelle (`webServiceURL`, `authenticationToken`) mit vier weiteren
   Endpunkten für An- und Abmeldung von Geräten — und einen Push über APNs bei jedem
   Stempel. Der Push ist der Teil, der nicht zu Shared Hosting passt: er braucht eine
   dauerhafte HTTP/2-Verbindung zu Apple oder einen Dienst dazwischen.
4. **Bilder.** `icon`, `logo` und `strip` in ein-, zwei- und dreifacher Auflösung.

Ohne Punkt 3 ginge es auch: ein Pass ohne Aktualisierung, der beim Öffnen der Webseite neu
heruntergeladen wird. Das ist deutlich weniger nützlich und wahrscheinlich verwirrender als
gar keiner.

---

## Was ich mit mehr Zeit anders bauen würde

**Mehrere Läden richtig zu Ende.** Die Datenstruktur kann es, die Wegführung nicht: der
Ladenbereich meldet sich fest an `laden_id = 1` an. Sauber wäre eine Anmeldung pro Laden mit
`/business/<slug>/` und ein eigenes Passwort je Laden.

**Ein Blick auf eine Karte, bevor gestempelt wird.** Heute erfährt der Laden den Stand erst
aus der Antwort. Ein `GET`-Endpunkt für den Ladenbereich würde erlauben, vor dem Stempeln
kurz Name und Stand anzuzeigen — hilfreich, wenn jemand versehentlich den falschen Code
vorzeigt.

**Der Verlauf als eigene Tabelle mit Tagesbündeln.** `ereignis` wächst mit jedem Stempel um
eine Zeile. Für einen Laden ist das jahrelang egal; ab ein paar hunderttausend Zeilen wäre
eine Tagesaufsummierung beim Schreiben sinnvoller als eine Auswertung beim Lesen.

**Automatische Sicherungen.** Ein kleiner Cron im hPanel, der die SQLite-Datei einmal
täglich mit Datum kopiert und mehr als 30 Kopien wegräumt. Zehn Zeilen, aber es braucht die
Cron-Einstellungen des jeweiligen Hostings — deshalb steht im README erst einmal der
Handbetrieb.

**Eine ehrliche Prüfung auf einem billigen Android-Gerät.** Der Abdruck benutzt SVG-Filter
(`feTurbulence` und `feDisplacementMap`). Sechs Filterdefinitionen werden geteilt, und die
Fläche ist klein — auf dem Papier ist das günstig. Ob es auf einem fünf Jahre alten Gerät
mit vierzig Stempeln auf der Karte immer noch flüssig ist, weiß ich erst, wenn ich es dort
gesehen habe. Falls nicht: die Filter einmal in ein `<canvas>` rastern und als Bild
wiederverwenden.

**Ein Papierkorb für versehentliche Stempel.** Wenn an der Theke zweimal gescannt wird,
hilft heute nur die Sperrfrist. Ein „letzten Stempel zurücknehmen“ direkt in der
Erfolgsmeldung wäre die ehrlichere Lösung — mit einem Eintrag im Verlauf, damit es
nachvollziehbar bleibt.

---

## Geprüft

- **Server:** vollständiger Durchlauf gegen PHP 8.3 — einrichten, zweites Einrichten
  abgelehnt, Karte anlegen, stempeln mit Token und mit Kurzcode, Sperrfrist, volle Karte,
  Weiterstempeln abgelehnt, einlösen, Zahlen, Logo hoch, PHP-Datei als Logo abgelehnt,
  abmelden, Anmeldung ohne Prüfzeichen abgelehnt, Ratenbegrenzung bei Anmeldung und
  Kartenanlage.
- **Rückfallebene:** derselbe Durchlauf noch einmal mit `SK_ERZWINGE_JSON` — gleiches
  Verhalten, gleiche Antworten.
- **Browser:** beide Seiten in einer DOM-Umgebung ausgeführt. Kundenseite mit Stapel aus
  zwei Karten, QR, Perforation, Reitern; Ladenbereich mit allen vier Reitern, Übersicht mit
  Balken, Einstellungsformular, Plakat mit `@page`-Regel, Stempeln über die Handeingabe,
  Sperrmeldung, falscher Code. Der Weg „Laden stempelt → Kundenkarte nimmt es über die
  Umfrage auf → Karte wird voll → Einlösen erscheint“ läuft durch.
- **Choreografie:** Klassen zu den richtigen Zeitpunkten (Anpressen bei 0 ms, Wippen bei
  140 ms, alles wieder abgeräumt nach 700 ms) und die Saat des Abdrucks stabil.
- **Nicht geprüft, weil hier kein Gerät dafür steht:** Kamera und `BarcodeDetector`,
  Haptik, der tatsächliche Ausdruck auf Papier, iOS Safari.
