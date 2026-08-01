<?php
declare(strict_types=1);

/**
 * Gemeinsame Grundlage aller Endpunkte: Konfiguration, Datenordner, Antworten,
 * Zufallswerte, Sitzungen, Ratenbegrenzung.
 *
 * Wird von jedem Endpunkt als Erstes eingebunden.
 */

/* --- Feste Werte ---------------------------------------------------------- */

const SK_VERSION            = '1.0.0';
const SK_SPERRE_STANDARD    = 180;      // Sekunden zwischen zwei Stempeln
const SK_ZIEL_STANDARD      = 10;
const SK_SITZUNG_DAUER      = 43200;    // 12 Stunden
const SK_LOGO_MAX           = 1048576;  // 1 MB
const SK_CODE_LAENGE        = 6;
const SK_KARTE_UNBENUTZT    = 2592000;  // 30 Tage: leere Karten werden entsorgt

/* Crockford-Base32 ohne I, L, O und U — nichts, was am Telefon zu Rückfragen
   führt ("war das eine Null oder ein O?"). */
const SK_ALPHABET = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';

/* Ratenbegrenzung: [Grenze, Fensterlänge in Sekunden] je Endpunkt und IP. */
const SK_TAKT = [
    'anmelden'   => [10, 300],
    'karteNeu'   => [20, 3600],
    'codeSuche'  => [30, 300],
    'allgemein'  => [120, 60],
];

require_once __DIR__ . '/strings.php';
require_once __DIR__ . '/storage.php';

/* Eigene Einstellungen, falls vorhanden. Dort kann z. B.
   define('SK_DATENORDNER', '/home/uXXXX/stempelkarte-data'); stehen. */
if (is_file(__DIR__ . '/config.local.php')) {
    require_once __DIR__ . '/config.local.php';
}

mb_internal_encoding('UTF-8');
date_default_timezone_set('Europe/Berlin');

/* Fehler nie an den Browser durchreichen — sie würden die JSON-Antwort
   zerschießen und im Zweifel Pfade verraten. */
ini_set('display_errors', '0');
error_reporting(E_ALL);

set_exception_handler(function (Throwable $e): void {
    error_log('Stempelkarte: ' . $e->getMessage() . ' @ ' . $e->getFile() . ':' . $e->getLine());
    sk_fehler('unbekannt', [], 500);
});

/* --- Datenordner ----------------------------------------------------------
   Erste Wahl: eine Ebene über dem Webverzeichnis. Auf Hostinger liegt neben
   public_html genug Platz, und was dort liegt, ist über das Netz nicht
   erreichbar. Klappt das nicht, fällt es auf public_html/data zurück — dann
   aber mit .htaccess-Sperre und zufälligem Dateinamen. */

function sk_datenordner(): string
{
    static $pfad = null;
    if ($pfad !== null) {
        return $pfad;
    }

    $kandidaten = [];

    if (defined('SK_DATENORDNER')) {
        $kandidaten[] = rtrim((string) SK_DATENORDNER, '/');
    }

    $wurzel = isset($_SERVER['DOCUMENT_ROOT']) ? rtrim((string) $_SERVER['DOCUMENT_ROOT'], '/') : '';
    if ($wurzel !== '' && $wurzel !== '/' && is_dir($wurzel)) {
        $kandidaten[] = dirname($wurzel) . '/stempelkarte-data';
    }
    // Fällt DOCUMENT_ROOT aus (manche CLI-Aufrufe), gilt der Ordner über /api.
    $kandidaten[] = dirname(dirname(__DIR__)) . '/stempelkarte-data';
    $kandidaten[] = dirname(__DIR__) . '/data';

    foreach ($kandidaten as $kandidat) {
        if (!is_dir($kandidat)) {
            $eltern = dirname($kandidat);
            if (!is_dir($eltern) || !is_writable($eltern)) {
                continue;
            }
            if (!@mkdir($kandidat, 0770, true) && !is_dir($kandidat)) {
                continue;
            }
        }
        if (!is_writable($kandidat)) {
            continue;
        }
        $pfad = $kandidat;
        sk_ordner_absichern($pfad);
        return $pfad;
    }

    // Nichts beschreibbar: sauber melden statt halb zu laufen.
    sk_fehler('speicherWeg', [], 500);
    exit; // wird nie erreicht, beruhigt aber die statische Prüfung
}

/** Liegt der Datenordner im Webverzeichnis? */
function sk_ordner_ist_oeffentlich(): bool
{
    static $antwort = null;
    if ($antwort !== null) {
        return $antwort;
    }
    $wurzel = isset($_SERVER['DOCUMENT_ROOT']) ? realpath((string) $_SERVER['DOCUMENT_ROOT']) : false;
    if ($wurzel === false) {
        $wurzel = realpath(dirname(__DIR__));
    }
    $ordner = realpath(sk_datenordner());
    $antwort = $wurzel !== false && $ordner !== false && str_starts_with($ordner . '/', rtrim($wurzel, '/') . '/');
    return $antwort;
}

/** Sperrdateien anlegen, falls der Ordner doch im Web steht. */
function sk_ordner_absichern(string $ordner): void
{
    $htaccess = $ordner . '/.htaccess';
    if (!is_file($htaccess)) {
        @file_put_contents(
            $htaccess,
            "# Hier liegen Kundendaten. Kein Zugriff über das Netz.\n"
            . "<IfModule mod_authz_core.c>\n  Require all denied\n</IfModule>\n"
            . "<IfModule !mod_authz_core.c>\n  Order allow,deny\n  Deny from all\n</IfModule>\n"
            . "Options -Indexes\n"
        );
    }
    $index = $ordner . '/index.html';
    if (!is_file($index)) {
        @file_put_contents($index, '');
    }
}

/* --- Antworten ------------------------------------------------------------- */

function sk_kopfzeilen(): void
{
    header('Content-Type: application/json; charset=utf-8');
    header('Cache-Control: no-store');
    header('X-Content-Type-Options: nosniff');
    header('Referrer-Policy: same-origin');
}

function sk_json(array $daten, int $status = 200): void
{
    if (!headers_sent()) {
        http_response_code($status);
        sk_kopfzeilen();
    }
    echo json_encode($daten, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    exit;
}

function sk_ok(array $daten = []): void
{
    sk_json(array_merge(['ok' => true], $daten));
}

/**
 * Fehler mit Schlüssel, deutschem Text und optionalen Zusatzangaben
 * (z. B. verbleibende Sekunden der Sperre).
 */
function sk_fehler(string $schluessel, array $zusatz = [], int $status = 400): void
{
    sk_json(array_merge([
        'ok'     => false,
        'fehler' => $schluessel,
        'text'   => sk_text($schluessel, $zusatz),
    ], $zusatz), $status);
}

/* --- Eingaben -------------------------------------------------------------- */

/** JSON-Rumpf oder Formulardaten, je nachdem was ankam. */
function sk_eingabe(): array
{
    static $daten = null;
    if ($daten !== null) {
        return $daten;
    }
    $daten = [];
    $typ = $_SERVER['CONTENT_TYPE'] ?? '';
    if (str_contains($typ, 'application/json')) {
        $roh = file_get_contents('php://input');
        if (is_string($roh) && $roh !== '') {
            $entpackt = json_decode($roh, true);
            if (is_array($entpackt)) {
                $daten = $entpackt;
            }
        }
    }
    if ($daten === []) {
        $daten = $_POST;
    }
    return $daten;
}

function sk_feld(string $name, string $ersatz = ''): string
{
    $daten = sk_eingabe();
    $wert = $daten[$name] ?? $_GET[$name] ?? $ersatz;
    return is_scalar($wert) ? trim((string) $wert) : $ersatz;
}

function sk_zahl(string $name, int $ersatz = 0): int
{
    $wert = sk_feld($name, (string) $ersatz);
    return is_numeric($wert) ? (int) $wert : $ersatz;
}

function sk_methode(): string
{
    return strtoupper($_SERVER['REQUEST_METHOD'] ?? 'GET');
}

function sk_verlangt(string $methode): void
{
    if (sk_methode() !== strtoupper($methode)) {
        sk_fehler('methode', [], 405);
    }
}

/* --- Zufall und Codes ------------------------------------------------------ */

/** Base32 (Crockford, ohne I/L/O/U) aus echten Zufallsbytes. */
function sk_base32(string $bytes): string
{
    $bits = '';
    for ($i = 0, $n = strlen($bytes); $i < $n; $i++) {
        $bits .= str_pad(decbin(ord($bytes[$i])), 8, '0', STR_PAD_LEFT);
    }
    $ausgabe = '';
    foreach (str_split($bits, 5) as $stueck) {
        if (strlen($stueck) < 5) {
            $stueck = str_pad($stueck, 5, '0');
        }
        $ausgabe .= SK_ALPHABET[bindec($stueck)];
    }
    return $ausgabe;
}

/** Unrateabares Kartentoken. */
function sk_token(int $bytes = 16): string
{
    return sk_base32(random_bytes($bytes));
}

/** Sechs Zeichen zum Ansagen an der Theke. */
function sk_kurzcode(): string
{
    $code = '';
    $max = strlen(SK_ALPHABET) - 1;
    for ($i = 0; $i < SK_CODE_LAENGE; $i++) {
        $code .= SK_ALPHABET[random_int(0, $max)];
    }
    return $code;
}

/** Tokens liegen nur als Hash in der Datenbank. */
function sk_hash(string $wert): string
{
    return hash('sha256', $wert);
}

/** Vereinheitlicht Tippfehler-Klassiker beim Eintippen des Kurzcodes. */
function sk_code_normalisieren(string $code): string
{
    $code = strtoupper(trim($code));
    $code = strtr($code, ['I' => '1', 'L' => '1', 'O' => '0', 'U' => 'V', '-' => '', ' ' => '']);
    return preg_replace('/[^' . SK_ALPHABET . ']/', '', $code) ?? '';
}

function sk_slug(string $text): string
{
    $text = strtolower(strtr($text, [
        'ä' => 'ae', 'ö' => 'oe', 'ü' => 'ue', 'ß' => 'ss',
        'Ä' => 'ae', 'Ö' => 'oe', 'Ü' => 'ue',
        'é' => 'e', 'è' => 'e', 'ê' => 'e', 'á' => 'a', 'à' => 'a', 'â' => 'a',
    ]));
    $text = preg_replace('/[^a-z0-9]+/', '-', $text) ?? '';
    $text = trim($text, '-');
    return $text === '' ? 'laden' : substr($text, 0, 40);
}

/* --- Ratenbegrenzung ------------------------------------------------------- */

function sk_ip(): string
{
    // Bewusst nur REMOTE_ADDR: X-Forwarded-For kann jeder selbst setzen.
    return (string) ($_SERVER['REMOTE_ADDR'] ?? '0.0.0.0');
}

/**
 * Zählt einen Zugriff. Bei Überschreitung endet die Anfrage hier.
 */
function sk_takt(string $name): void
{
    [$grenze, $fenster] = SK_TAKT[$name] ?? SK_TAKT['allgemein'];
    $stand = sk_speicher()->taktZaehlen($name . '|' . sk_ip(), $fenster, time());
    if ($stand > $grenze) {
        $schluessel = $name === 'anmelden' ? 'zuVieleVersuche' : 'zuVieleAnfragen';
        sk_fehler($schluessel, ['sek' => $fenster], 429);
    }
}

/* --- Sitzungen des Ladens --------------------------------------------------
   Zwei Kekse: die Sitzung selbst (HttpOnly, für JavaScript unsichtbar) und ein
   Prüfzeichen, das JavaScript lesen und als Kopfzeile zurückschicken muss.
   Damit läuft kein fremdes Formular eine Aktion aus. */

const SK_KEKS_SITZUNG = 'sk_sitzung';
const SK_KEKS_PRUEF   = 'sk_pruef';

function sk_https(): bool
{
    if (!empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off') {
        return true;
    }
    return ($_SERVER['HTTP_X_FORWARDED_PROTO'] ?? '') === 'https';
}

function sk_keks_setzen(string $name, string $wert, int $dauer): void
{
    setcookie($name, $wert, [
        'expires'  => $dauer > 0 ? time() + $dauer : 1,
        'path'     => '/',
        'secure'   => sk_https(),
        'httponly' => $name === SK_KEKS_SITZUNG,
        'samesite' => 'Lax',
    ]);
}

function sk_anmelden(int $ladenId): string
{
    $token = sk_token(24);
    sk_speicher()->sitzungAnlegen($ladenId, sk_hash($token), time() + SK_SITZUNG_DAUER);
    sk_keks_setzen(SK_KEKS_SITZUNG, $token, SK_SITZUNG_DAUER);
    $pruef = sk_token(12);
    sk_keks_setzen(SK_KEKS_PRUEF, $pruef, SK_SITZUNG_DAUER);
    return $pruef;
}

function sk_abmelden(): void
{
    $token = (string) ($_COOKIE[SK_KEKS_SITZUNG] ?? '');
    if ($token !== '') {
        sk_speicher()->sitzungLoeschen(sk_hash($token));
    }
    sk_keks_setzen(SK_KEKS_SITZUNG, '', -1);
    sk_keks_setzen(SK_KEKS_PRUEF, '', -1);
}

/** Angemeldeter Laden oder null. */
function sk_sitzung(): ?array
{
    $token = (string) ($_COOKIE[SK_KEKS_SITZUNG] ?? '');
    if ($token === '') {
        return null;
    }
    return sk_speicher()->sitzungNachHash(sk_hash($token), time());
}

/**
 * Verlangt eine gültige Anmeldung — und bei schreibenden Anfragen zusätzlich
 * das Prüfzeichen aus der Kopfzeile.
 */
function sk_verlangt_laden(): array
{
    $sitzung = sk_sitzung();
    if ($sitzung === null) {
        sk_fehler('abgemeldet', [], 401);
    }
    if (sk_methode() !== 'GET') {
        $ausKeks = (string) ($_COOKIE[SK_KEKS_PRUEF] ?? '');
        $ausKopf = (string) ($_SERVER['HTTP_X_PRUEF'] ?? '');
        if ($ausKeks === '' || !hash_equals($ausKeks, $ausKopf)) {
            sk_fehler('pruefzeichen', [], 403);
        }
    }
    $laden = sk_speicher()->ladenNachId((int) $sitzung['laden_id']);
    if ($laden === null) {
        sk_fehler('keinLaden', [], 404);
    }
    return $laden;
}

/* --- Karte suchen ----------------------------------------------------------
   Der Scanner liefert ein Token, die Handeingabe einen Kurzcode. Beides führt
   hierher. Kurzcodes sind nur sechs Zeichen, deshalb hängt daran eine eigene,
   engere Ratenbegrenzung. */

function sk_karte_suchen(array $laden): array
{
    $speicher = sk_speicher();

    $token = sk_feld('token');
    if ($token !== '') {
        $karte = $speicher->karteNachTokenHash(sk_hash($token));
        if ($karte === null || (int) $karte['laden_id'] !== (int) $laden['id']) {
            sk_fehler('kartefehlt', [], 404);
        }
        return $karte;
    }

    $code = sk_code_normalisieren(sk_feld('code'));
    if ($code === '') {
        sk_fehler('eingabe', [], 400);
    }
    sk_takt('codeSuche');

    $karte = $speicher->karteNachCode((int) $laden['id'], $code);
    if ($karte === null) {
        sk_fehler('codeFalsch', [], 404);
    }
    return $karte;
}

/* --- Antwortobjekte -------------------------------------------------------- */

/**
 * Adresse der Installation ohne /api — funktioniert auch, wenn die App in
 * einem Unterordner liegt. Wird für Logo-Adressen gebraucht, weil die
 * Kundenseite und der Ladenbereich unterschiedlich tief liegen.
 */
function sk_basis_url(): string
{
    $skript = (string) ($_SERVER['SCRIPT_NAME'] ?? '/api/x.php');
    $ordner = rtrim(str_replace('\\', '/', dirname($skript)), '/');
    return preg_replace('#/api$#', '', $ordner) ?? '';
}

/** Was die Kundenseite über einen Laden erfahren darf. */
function sk_laden_oeffentlich(array $laden): array
{
    return [
        'slug'            => $laden['slug'],
        'name'            => $laden['name'],
        'logo'            => $laden['logo'] !== '' ? sk_basis_url() . '/assets/upload/' . $laden['logo'] : null,
        'farbe'           => $laden['farbe'],
        'ziel'            => (int) $laden['ziel'],
        'lohn'            => $laden['lohn'],
        'kleingedrucktes' => $laden['kleingedrucktes'],
    ];
}

/**
 * Eine Karte, wie sie nach außen aussieht.
 *
 * Die Feldnamen sind bewusst so geschnitten, dass daraus später ohne
 * Umbau ein Apple-Wallet-Pass gebaut werden könnte: Kennung, Hauptfeld
 * (Stand), Nebenfeld (Belohnung), Seriennummer, Strichcode-Inhalt.
 */
function sk_karte_oeffentlich(array $karte, array $laden, ?string $token = null): array
{
    $ziel = (int) $laden['ziel'];
    $stempel = (int) $karte['stempel'];
    return [
        'token'      => $token,                  // nur direkt nach dem Anlegen
        'code'       => $karte['code'],          // Seriennummer
        'slug'       => $laden['slug'],
        'stempel'    => $stempel,
        'ziel'       => $ziel,
        'status'     => $stempel >= $ziel ? 'bereit' : 'offen',
        'eingeloest' => (int) $karte['eingeloest'],
        'angelegt'   => (int) $karte['angelegt'],
    ];
}
