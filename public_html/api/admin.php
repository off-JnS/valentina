<?php
declare(strict_types=1);

/**
 * Der Ladenbereich: einrichten, anmelden, Einstellungen, Logo, Zahlen.
 *
 * Alles läuft über eine Datei mit einem Parameter `aktion`, weil die Aktionen
 * sich Prüfungen und Hilfsfunktionen teilen und es auf dem Hosting weniger
 * Dateien zu pflegen gibt.
 *
 *   GET  ?aktion=zustand     Wie steht es? (offen)
 *   POST  aktion=einrichten  Erster Start: Laden und Passwort anlegen
 *   POST  aktion=anmelden
 *   POST  aktion=abmelden
 *   POST  aktion=speichern   Einstellungen ändern
 *   POST  aktion=logo        Logo hochladen (multipart)
 *   POST  aktion=logoWeg
 *   POST  aktion=passwort    Passwort ändern
 *   GET  ?aktion=zahlen      Übersicht
 */

require_once __DIR__ . '/bootstrap.php';

$speicher = sk_speicher();
$aktion = sk_feld('aktion', 'zustand');

/* --- Hilfsmittel ----------------------------------------------------------- */

/** Ladenobjekt für den Ladenbereich. Das Passwort taucht hier nie auf. */
function sk_laden_intern(array $laden): array
{
    return [
        'id'              => (int) $laden['id'],
        'slug'            => $laden['slug'],
        'name'            => $laden['name'],
        'logo'            => $laden['logo'] !== '' ? sk_basis_url() . '/assets/upload/' . $laden['logo'] : null,
        'logoDatei'       => $laden['logo'],
        'farbe'           => $laden['farbe'],
        'ziel'            => (int) $laden['ziel'],
        'lohn'            => $laden['lohn'],
        'kleingedrucktes' => $laden['kleingedrucktes'],
        'sperre'          => (int) $laden['sperre'],
    ];
}

/** Nimmt die Einstellungsfelder entgegen und prüft sie. */
function sk_einstellungen_lesen(): array
{
    $name = sk_feld('name');
    if ($name === '') {
        sk_fehler('pflichtfeld', ['feld' => 'name']);
    }

    $ziel = sk_zahl('ziel', SK_ZIEL_STANDARD);
    if ($ziel < 2 || $ziel > 40) {
        sk_fehler('zielBereich', ['feld' => 'ziel']);
    }

    $farbe = strtoupper(sk_feld('farbe', '#4A3E8F'));
    if (!preg_match('/^#[0-9A-F]{6}$/', $farbe)) {
        $farbe = '#4A3E8F';
    }

    $sperre = sk_zahl('sperre', SK_SPERRE_STANDARD);
    $sperre = max(0, min(3600, $sperre));

    return [
        'name'            => mb_substr($name, 0, 60),
        'ziel'            => $ziel,
        'farbe'           => $farbe,
        'lohn'            => mb_substr(sk_feld('lohn'), 0, 120),
        'kleingedrucktes' => mb_substr(sk_feld('kleingedrucktes'), 0, 240),
        'sperre'          => $sperre,
    ];
}

/** Ordner für hochgeladene Logos, gegen Ausführung gesichert. */
function sk_upload_ordner(): string
{
    $ordner = dirname(__DIR__) . '/assets/upload';
    if (!is_dir($ordner)) {
        @mkdir($ordner, 0775, true);
    }
    $htaccess = $ordner . '/.htaccess';
    if (is_dir($ordner) && !is_file($htaccess)) {
        @file_put_contents(
            $htaccess,
            "# Hier liegen nur Bilder. Nichts davon wird ausgeführt.\n"
            . "php_flag engine off\n"
            . "<FilesMatch \"\\.(php|phtml|php[0-9]|phar|cgi|pl)$\">\n"
            . "  <IfModule mod_authz_core.c>\n    Require all denied\n  </IfModule>\n"
            . "  <IfModule !mod_authz_core.c>\n    Order allow,deny\n    Deny from all\n  </IfModule>\n"
            . "</FilesMatch>\n"
            . "Options -Indexes\n"
        );
    }
    return $ordner;
}

/* --- Aktionen -------------------------------------------------------------- */

if ($aktion === 'zustand') {
    sk_verlangt('GET');
    $sitzung = sk_sitzung();
    $laden = null;
    if ($sitzung !== null) {
        $gefunden = $speicher->ladenNachId((int) $sitzung['laden_id']);
        if ($gefunden !== null) {
            $laden = sk_laden_intern($gefunden);
        }
    }
    sk_ok([
        'eingerichtet' => $speicher->ladenAnzahl() > 0,
        'angemeldet'   => $laden !== null,
        'laden'        => $laden,
        'pruef'        => $_COOKIE[SK_KEKS_PRUEF] ?? null,
        'speicher'     => $speicher->art(),
        'version'      => SK_VERSION,
    ]);
}

if ($aktion === 'einrichten') {
    sk_verlangt('POST');
    sk_takt('anmelden');

    if ($speicher->ladenAnzahl() > 0) {
        sk_fehler('ladenDa', [], 409);
    }

    $passwort = sk_feld('passwort');
    if (mb_strlen($passwort) < 8) {
        sk_fehler('passwortKurz', ['feld' => 'passwort']);
    }

    $felder = sk_einstellungen_lesen();
    $felder['slug'] = sk_slug($felder['name']);
    $felder['passwort'] = password_hash($passwort, PASSWORD_DEFAULT);

    $laden = $speicher->ladenAnlegen($felder);
    $pruef = sk_anmelden((int) $laden['id']);

    sk_ok(['laden' => sk_laden_intern($laden), 'pruef' => $pruef]);
}

if ($aktion === 'anmelden') {
    sk_verlangt('POST');
    sk_takt('anmelden');

    if ($speicher->ladenAnzahl() === 0) {
        sk_fehler('keinLaden', [], 404);
    }

    $laden = $speicher->ladenNachId(1);
    if ($laden === null) {
        sk_fehler('keinLaden', [], 404);
    }

    $passwort = sk_feld('passwort');
    if ($passwort === '' || !password_verify($passwort, (string) $laden['passwort'])) {
        // Gleiche Antwortzeit wie bei richtigem Passwort ist hier nicht
        // erreichbar und auch nicht nötig — die Ratenbegrenzung greift vorher.
        sk_fehler('passwortFalsch', [], 401);
    }

    $pruef = sk_anmelden((int) $laden['id']);
    $speicher->aufraeumen(time());

    sk_ok(['laden' => sk_laden_intern($laden), 'pruef' => $pruef]);
}

if ($aktion === 'abmelden') {
    sk_verlangt('POST');
    sk_abmelden();
    sk_ok();
}

if ($aktion === 'speichern') {
    sk_verlangt('POST');
    $laden = sk_verlangt_laden();
    $felder = sk_einstellungen_lesen();
    // Der Slug bleibt, wie er ist: er steckt in gedruckten Plakaten.
    $neu = $speicher->ladenAendern((int) $laden['id'], $felder);
    sk_ok(['laden' => sk_laden_intern($neu)]);
}

if ($aktion === 'logo') {
    sk_verlangt('POST');
    $laden = sk_verlangt_laden();

    $datei = $_FILES['logo'] ?? null;
    if (!is_array($datei) || ($datei['error'] ?? UPLOAD_ERR_NO_FILE) !== UPLOAD_ERR_OK) {
        sk_fehler('logoKaputt');
    }
    if ((int) $datei['size'] > SK_LOGO_MAX) {
        sk_fehler('logoZuGross');
    }

    $mass = @getimagesize($datei['tmp_name']);
    if ($mass === false) {
        sk_fehler('logoKaputt');
    }
    $erlaubt = [IMAGETYPE_PNG => 'png', IMAGETYPE_JPEG => 'jpg', IMAGETYPE_WEBP => 'webp'];
    if (!isset($erlaubt[$mass[2]])) {
        sk_fehler('logoFormat');
    }

    $ordner = sk_upload_ordner();
    if (!is_dir($ordner) || !is_writable($ordner)) {
        sk_fehler('speicherWeg', [], 500);
    }

    $name = bin2hex(random_bytes(8));

    if (extension_loaded('gd')) {
        // Neu zeichnen: was danach auf der Platte liegt, ist garantiert ein
        // Bild und trägt nichts mehr aus der Originaldatei mit sich herum.
        $quelle = match ($mass[2]) {
            IMAGETYPE_PNG  => @imagecreatefrompng($datei['tmp_name']),
            IMAGETYPE_JPEG => @imagecreatefromjpeg($datei['tmp_name']),
            IMAGETYPE_WEBP => @imagecreatefromwebp($datei['tmp_name']),
            default        => false,
        };
        if ($quelle === false) {
            sk_fehler('logoKaputt');
        }
        $breite = imagesx($quelle);
        $hoehe = imagesy($quelle);
        $faktor = min(1.0, 512 / max($breite, $hoehe));
        $zielBreite = max(1, (int) round($breite * $faktor));
        $zielHoehe = max(1, (int) round($hoehe * $faktor));

        $ziel = imagecreatetruecolor($zielBreite, $zielHoehe);
        imagealphablending($ziel, false);
        imagesavealpha($ziel, true);
        imagefill($ziel, 0, 0, imagecolorallocatealpha($ziel, 0, 0, 0, 127));
        imagecopyresampled($ziel, $quelle, 0, 0, 0, 0, $zielBreite, $zielHoehe, $breite, $hoehe);

        $dateiname = $name . '.png';
        imagepng($ziel, $ordner . '/' . $dateiname, 6);
        imagedestroy($ziel);
        imagedestroy($quelle);
    } else {
        // Ohne GD bleibt nur: Typ prüfen, Endung selbst vergeben, verschieben.
        $dateiname = $name . '.' . $erlaubt[$mass[2]];
        if (!move_uploaded_file($datei['tmp_name'], $ordner . '/' . $dateiname)
            && !@copy($datei['tmp_name'], $ordner . '/' . $dateiname)) {
            sk_fehler('logoKaputt');
        }
    }
    @chmod($ordner . '/' . $dateiname, 0644);

    $alt = (string) $laden['logo'];
    if ($alt !== '' && is_file($ordner . '/' . $alt)) {
        @unlink($ordner . '/' . $alt);
    }

    $neu = $speicher->ladenAendern((int) $laden['id'], ['logo' => $dateiname]);
    sk_ok(['laden' => sk_laden_intern($neu)]);
}

if ($aktion === 'logoWeg') {
    sk_verlangt('POST');
    $laden = sk_verlangt_laden();
    $alt = (string) $laden['logo'];
    if ($alt !== '') {
        $pfad = sk_upload_ordner() . '/' . $alt;
        if (is_file($pfad)) {
            @unlink($pfad);
        }
    }
    $neu = $speicher->ladenAendern((int) $laden['id'], ['logo' => '']);
    sk_ok(['laden' => sk_laden_intern($neu)]);
}

if ($aktion === 'passwort') {
    sk_verlangt('POST');
    $laden = sk_verlangt_laden();
    sk_takt('anmelden');

    $alt = sk_feld('alt');
    if ($alt === '' || !password_verify($alt, (string) $laden['passwort'])) {
        sk_fehler('passwortFalsch', [], 401);
    }
    $neu = sk_feld('neu');
    if (mb_strlen($neu) < 8) {
        sk_fehler('passwortKurz', ['feld' => 'neu']);
    }
    $speicher->ladenAendern((int) $laden['id'], ['passwort' => password_hash($neu, PASSWORD_DEFAULT)]);
    sk_ok();
}

if ($aktion === 'zahlen') {
    sk_verlangt('GET');
    $laden = sk_verlangt_laden();
    sk_ok([
        'zahlen' => $speicher->statistik((int) $laden['id'], 30, time()),
        'laden'  => sk_laden_intern($laden),
    ]);
}

sk_fehler('eingabe', [], 400);
