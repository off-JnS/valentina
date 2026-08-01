<?php
declare(strict_types=1);

/**
 * Karten anlegen und abfragen.
 *
 * POST api/card.php  {slug}    -> legt eine neue Karte an, liefert das Token
 *                                 genau dieses eine Mal zurück
 * GET  api/card.php?token=…    -> Stand einer Karte
 *
 * Das Token ist der ganze Ausweis: wer es hat, hat die Karte. Es wird deshalb
 * aus random_bytes gebildet und liegt nur als Hash in der Ablage.
 */

require_once __DIR__ . '/bootstrap.php';

$speicher = sk_speicher();

if (sk_methode() === 'POST') {
    sk_takt('karteNeu');

    $slug = sk_feld('slug');
    $laden = $slug !== '' ? $speicher->ladenNachSlug($slug) : null;
    if ($laden === null && $speicher->ladenAnzahl() === 1) {
        $laden = $speicher->ladenNachId(1);
    }
    if ($laden === null) {
        sk_fehler('ladenfehlt', [], 404);
    }

    // Gelegenheit zum Aufräumen: alte Sitzungen, alte Zähler, nie benutzte Karten.
    $speicher->aufraeumen(time());

    $token = sk_token();

    // Kurzcode so lange würfeln, bis er im Laden noch frei ist.
    $code = '';
    for ($versuch = 0; $versuch < 12; $versuch++) {
        $kandidat = sk_kurzcode();
        if ($speicher->codeFrei((int) $laden['id'], $kandidat)) {
            $code = $kandidat;
            break;
        }
    }
    if ($code === '') {
        sk_fehler('unbekannt', [], 500);
    }

    $karte = $speicher->karteAnlegen((int) $laden['id'], sk_hash($token), $code);
    $speicher->ereignis((int) $laden['id'], (int) $karte['id'], 'angelegt', time());

    sk_ok([
        'karte' => sk_karte_oeffentlich($karte, $laden, $token),
        'laden' => sk_laden_oeffentlich($laden),
    ]);
}

sk_verlangt('GET');
sk_takt('allgemein');

$token = sk_feld('token');
if ($token === '') {
    sk_fehler('eingabe', [], 400);
}

$karte = $speicher->karteNachTokenHash(sk_hash($token));
if ($karte === null) {
    sk_fehler('kartefehlt', [], 404);
}

$laden = $speicher->ladenNachId((int) $karte['laden_id']);
if ($laden === null) {
    sk_fehler('ladenfehlt', [], 404);
}

$speicher->karteGesehen((int) $karte['id'], time());

sk_ok([
    'karte' => sk_karte_oeffentlich($karte, $laden),
    'laden' => sk_laden_oeffentlich($laden),
]);
