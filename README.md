# Stempelkarte

Eine digitale Stempelkarte für kleine Läden. Kundinnen und Kunden sammeln Stempel auf dem
Handy, der Laden gibt sie an der Theke aus.

Kein Konto, keine E-Mail, kein Passwort auf der Kundenseite: Wer den QR-Code an der Theke
scannt, bekommt eine Karte. Der Ladenbereich ist mit einem Passwort geschützt.

Läuft auf ganz normalem Shared Hosting: **PHP 8 und eine SQLite-Datei**, sonst nichts.
Kein Build, kein npm, keine externen Dienste, kein CDN. Dateien hochladen, fertig.

---

## Inhalt

- [Was wohin gehört](#was-wohin-gehört)
- [Hochladen auf Hostinger](#hochladen-auf-hostinger)
- [Erster Start: Passwort festlegen](#erster-start-passwort-festlegen)
- [check.php: PHP und SQLite prüfen](#checkphp-php-und-sqlite-prüfen)
- [Wo die Daten liegen und wie man sie sichert](#wo-die-daten-liegen-und-wie-man-sie-sichert)
- [Alles zurücksetzen](#alles-zurücksetzen)
- [Demobetrieb](#demobetrieb)
- [Was der Laden einstellen kann](#was-der-laden-einstellen-kann)
- [Sicherheit](#sicherheit)
- [Örtlich entwickeln](#örtlich-entwickeln)
- [Aufbau des Quelltexts](#aufbau-des-quelltexts)

---

## Was wohin gehört

Alles, was ins Netz gehört, liegt in `public_html/`. Der Inhalt dieses Ordners kommt in das
`public_html` auf dem Server — **der Ordner selbst nicht**, nur was drin ist.

```
public_html/
  index.html                 Kundenseite
  business/index.html        Ladenbereich
  check.php                  Prüfseite (nach der Einrichtung löschen)
  manifest.webmanifest       für „Zum Home-Bildschirm“
  sw.js                      Offlinestart
  .htaccess                  Schutzköpfe, Komprimierung, Zwischenspeicher
  api/                       PHP-Endpunkte
  assets/
    css/  js/  vendor/  fonts/  img/  upload/
```

Nach dem Hochladen sieht es auf dem Server so aus:

```
/home/uXXXXXXXX/
  stempelkarte-data/         ← Datenbank, wird von allein angelegt (nicht öffentlich)
  domains/deine-domain.de/
    public_html/
      index.html
      business/
      api/
      assets/
      check.php
      .htaccess
```

## Hochladen auf Hostinger

1. Im hPanel den **Dateimanager** öffnen (oder per FTP verbinden).
2. In `public_html` wechseln.
3. Den **Inhalt** von `public_html/` aus diesem Projekt hochladen.
   Am schnellsten: den Ordner örtlich zippen, die ZIP hochladen und im Dateimanager
   entpacken. Achte darauf, dass danach `index.html` direkt in `public_html` liegt und
   nicht in `public_html/public_html`.
4. Prüfen, dass die versteckte Datei `.htaccess` mitgekommen ist. Im Dateimanager unter
   **Einstellungen → Versteckte Dateien anzeigen**. Per FTP muss der Client versteckte
   Dateien übertragen — sonst fehlen die Schutzköpfe.
5. HTTPS muss an sein (hPanel → SSL). Die Kamera im Ladenbereich funktioniert nur über
   HTTPS, das ist eine Regel der Browser und lässt sich nicht umgehen.
6. `https://deine-domain.de/check.php` aufrufen. Siehe unten.

Die Ordner `assets/upload/` und der Datenordner brauchen Schreibrechte. Normalerweise
passt das von allein. Falls nicht: im Dateimanager Rechtsklick → **Berechtigungen** → `755`
für Ordner.

## Erster Start: Passwort festlegen

Es gibt kein voreingestelltes Passwort und keines in irgendeiner Datei.

1. `https://deine-domain.de/business/` aufrufen.
2. Weil noch kein Laden eingerichtet ist, erscheint direkt das Einrichtungsformular:
   Name, Belohnung, Anzahl Stempel, Farbe — und darunter das Passwort.
3. Auf **Weiter** tippen. Der Laden ist angelegt, das Passwort ist gesetzt (gespeichert
   wird nur ein Hash über `password_hash()`), und du bist angemeldet.

**Schreib dir das Passwort auf.** Es gibt keine Wiederherstellung per E-Mail. Wenn es weg
ist, hilft nur das Zurücksetzen weiter unten — dabei gehen die Karten verloren.

Passwort später ändern: **Ladenbereich → Laden → Passwort ändern**.

## check.php: PHP und SQLite prüfen

`https://deine-domain.de/check.php` zeigt:

- die PHP-Version (nötig ist 8.0 oder neuer),
- welche PDO-Treiber da sind und ob **pdo_sqlite** dabei ist,
- ob **gd** da ist (für das Verkleinern hochgeladener Logos),
- wo der Datenordner liegt, ob er außerhalb des Webverzeichnisses liegt und ob er
  beschreibbar ist,
- welchen Treiber die App tatsächlich benutzt.

Fehlt `pdo_sqlite`, ist nichts kaputt: die App legt dann automatisch eine JSON-Datei an und
sperrt sie beim Schreiben mit `flock()`. Alles funktioniert gleich, nur wird es bei sehr
vielen Karten langsamer.

Sobald ein Laden eingerichtet ist, zeigt `check.php` seine Angaben nur noch nach der
Anmeldung im Ladenbereich — sonst stünden dort Serverpfade für jeden lesbar herum.
**Wenn alles läuft, lösch die Datei vom Server.**

## Wo die Daten liegen und wie man sie sichert

Beim ersten Aufruf sucht die App sich einen Platz für die Datenbank, in dieser Reihenfolge:

1. der Pfad aus `SK_DATENORDNER`, falls gesetzt (siehe unten),
2. `stempelkarte-data/` **eine Ebene über** `public_html` — der Normalfall auf Hostinger.
   Was dort liegt, ist über das Netz nicht erreichbar,
3. `public_html/data/` als letzte Möglichkeit. Dann legt die App dort eine `.htaccess` mit
   `Require all denied` an und hängt an den Dateinamen eine Zufallsfolge.

`check.php` sagt dir, welcher Weg genommen wurde.

Willst du den Ort selbst bestimmen, leg `api/config.local.php` an:

```php
<?php
define('SK_DATENORDNER', '/home/uXXXXXXXX/stempelkarte-data');
```

Diese Datei wird nie überschrieben und gehört nicht ins Backup-Repository.

### Sichern

Es ist eine einzige Datei. Sichern heißt: kopieren.

- **Dateimanager:** in `stempelkarte-data/` gehen, `stempelkarte.sqlite`
  (oder `stempelkarte.json`) markieren, herunterladen. Fertig.
- **Per Kommandozeile**, wenn SSH verfügbar ist:
  ```bash
  cp ~/stempelkarte-data/stempelkarte.sqlite ~/sicherung-$(date +%F).sqlite
  ```
- **Wiederherstellen:** die gesicherte Datei zurückkopieren und wieder so benennen wie die
  Datei, die vorher da war. Der Server darf sie schreiben dürfen.

Sichere am besten einmal pro Woche. Die Datei ist klein — ein paar hundert Karten liegen
deutlich unter einem Megabyte.

Zusätzlich sichern, falls vorhanden: `public_html/assets/upload/` (das Logo).

## Alles zurücksetzen

**Das löscht alle Karten und Stempel. Es gibt keinen Weg zurück.** Vorher sichern, falls
du dir nicht sicher bist.

1. Datenordner öffnen (`stempelkarte-data/`, Pfad steht in `check.php`).
2. `stempelkarte.sqlite` bzw. `stempelkarte.json` löschen. Die Datei `.suffix` gleich mit,
   falls vorhanden.
3. Die Seite neu aufrufen. Die App legt eine leere Datenbank an, und `/business/` fragt
   wieder nach Name und Passwort.

Nur die Kundenkarten auf **einem Gerät** löschen: im Browser die Websitedaten für die
Domain löschen. Serverseitig bleiben die Karten bestehen — wer noch einen
Wiederherstellungslink hat, kommt weiterhin an sie heran.

## Demobetrieb

An jede Adresse `?demo=1` anhängen:

- `https://deine-domain.de/?demo=1` — Kundenseite mit zwei erfundenen Karten
- `https://deine-domain.de/business/?demo=1` — Ladenbereich ohne Anmeldung

Im Demobetrieb wird **nichts** an den Server geschickt. Alles liegt im Browserspeicher unter
dem Präfix `skdemo.` und lässt sich mit **Demo zurücksetzen** im gelben Streifen wieder
wegräumen. Echte Karten werden dabei nicht angefasst.

So zeigst du beide Seiten auf einem Gerät: Ladenansicht öffnen, den Code `K7M2QX`
eintippen, stempeln — und dann über den Streifen zurück zur Kundenansicht. Der Stempel ist
da. (Die Sperre zwischen zwei Stempeln steht in der Demo auf 5 Sekunden statt 180, sonst
ließe sich das nicht vorführen.)

## Was der Laden einstellen kann

Unter **Ladenbereich → Laden**:

| Einstellung | Wirkung |
|---|---|
| Name | steht auf der Karte und auf dem Plakat |
| Logo | PNG, JPG oder WebP, höchstens 1 MB; wird auf 512 px verkleinert |
| Stempelfarbe | acht geprüfte Farben; färbt Abdruck, Name und Plakat |
| Stempel bis zur Belohnung | 2 bis 40 |
| Belohnung | der Text auf der Karte |
| Kleingedrucktes | optionale Zeile unter der Belohnung |
| Sperre | Sekunden zwischen zwei Stempeln derselben Karte, Standard 180 |

Es gibt keinen fest verdrahteten Text: Was auf der Kundenkarte steht, kommt aus diesen
Feldern. Wer die Formulierungen der App selbst ändern will, findet sie an genau zwei
Stellen: `assets/js/strings.js` und `api/strings.php`.

**Plakat:** unter **Ladenbereich → Plakat**. A5 oder A4 wählen, drucken, an die Kasse
stellen. Der QR-Code darauf legt bei jedem Scan eine neue Karte an.

## Sicherheit

- Kartentokens kommen aus `random_bytes()` und liegen nur als SHA-256-Hash in der Datenbank.
  Wer die Datei in die Hände bekommt, hat damit keine benutzbaren Karten.
- Stempel werden **ausschließlich** auf dem Server hochgezählt, um genau eins, in einem
  einzigen `UPDATE` mit Bedingung. Was der Browser über den Stand behauptet, wird ignoriert.
- Die Sperrfrist steckt in derselben Bedingung: zwei gleichzeitige Scans können nicht beide
  durchgehen.
- Stempeln und Einlösen brauchen die Anmeldung des Ladens plus ein Prüfzeichen in der
  Kopfzeile. Eine Kundin kann ihre eigene Karte nicht hochzählen und nicht einlösen.
- Ratenbegrenzung je IP: Anmeldung 10 Versuche in 5 Minuten, neue Karten 20 pro Stunde,
  Kurzcodesuche 30 in 5 Minuten, alles übrige 120 pro Minute.
- Hochgeladene Logos werden geprüft und mit GD neu gezeichnet; im Upload-Ordner liegt eine
  `.htaccess`, die dort jede Ausführung unterbindet.
- Karten ohne einen einzigen Stempel verschwinden nach 30 Tagen wieder. Das hält die Zahlen
  ehrlich, wenn jemand den Theken-QR mehrfach scannt.

## Örtlich entwickeln

Ohne PHP reicht ein statischer Server, solange man im Demobetrieb bleibt:

```bash
cd public_html
python3 -m http.server 8000
# http://localhost:8000/?demo=1
```

Mit PHP läuft auch die echte Schnittstelle:

```bash
php -S 127.0.0.1:8080 -t public_html
# http://127.0.0.1:8080/check.php
```

Der Datenordner landet dabei neben `public_html`. Zum Zurücksetzen einfach löschen.

Erzwingen, dass die JSON-Ablage statt SQLite benutzt wird (zum Ausprobieren des Rückfalls):
`api/config.local.php` mit `define('SK_ERZWINGE_JSON', true);`.

## Aufbau des Quelltexts

**Server** (`public_html/api/`)

| Datei | Aufgabe |
|---|---|
| `bootstrap.php` | Konfiguration, Datenordner, Antworten, Tokens, Sitzungen, Ratenbegrenzung |
| `storage.php` | Schnittstelle der Datenhaltung — der einzige Umschaltpunkt |
| `storage_sqlite.php` | SQLite über PDO |
| `storage_json.php` | Rückfallebene: JSON mit `flock()` |
| `strings.php` | alle Servertexte |
| `shop.php` | öffentliche Ladendaten |
| `card.php` | Karte anlegen und abfragen |
| `stamp.php` | stempeln |
| `redeem.php` | einlösen |
| `admin.php` | einrichten, anmelden, Einstellungen, Logo, Zahlen |

**Browser** (`public_html/assets/js/`)

| Datei | Aufgabe |
|---|---|
| `strings.js` | alle sichtbaren Texte |
| `api.js` | Aufrufe an den Server; schaltet bei `?demo=1` auf `demo.js` um |
| `demo.js` | der erfundene Laden, vollständig im Browser |
| `store.js` | was im Browser liegen bleibt |
| `card.js` | die Karte als Bauteil |
| `stamp.js` | der Abdruck: Aussehen, Saat, Choreografie, Klang |
| `wallet.js` | der Stapel, sobald es mehr als eine Karte gibt |
| `qr.js` | QR-Codes zeichnen |
| `scan.js` | QR-Codes lesen, in drei Stufen |
| `app.js` | Kundenseite |
| `business.js` | Ladenbereich |
| `poster.js` | das Plakat |

Mitgelieferte fremde Bausteine liegen in `assets/vendor/` und werden nie aus dem Netz
nachgeladen: `qrcode.js` (Kazuhiko Arase, MIT) und `jsQR.js` (Cosmo Wolfe, Apache-2.0).
Die Schriften in `assets/fonts/` — Archivo und IBM Plex — stehen unter der SIL Open Font
License; die Lizenztexte liegen daneben.
