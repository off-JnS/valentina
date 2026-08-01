<?php
declare(strict_types=1);

/**
 * Eine volle Karte einlösen.
 *
 * POST api/redeem.php  {token} oder {code}
 *
 * Auch das kann nur der angemeldete Laden. Die Kundenseite kann das Einlösen
 * anstoßen, aber nie selbst auslösen — sonst wäre die Belohnung ein Knopf.
 * Ob die Karte wirklich voll ist, prüft die Ablage im selben Schreibvorgang.
 */

require_once __DIR__ . '/bootstrap.php';

sk_verlangt('POST');
$laden = sk_verlangt_laden();
sk_takt('allgemein');

$speicher = sk_speicher();
$karte = sk_karte_suchen($laden);

$ziel = (int) $laden['ziel'];
$jetzt = time();

$aktualisiert = $speicher->karteEinloesen((int) $karte['id'], $jetzt, $ziel);

if ($aktualisiert === null) {
    $fehlt = max(1, $ziel - (int) $karte['stempel']);
    sk_fehler('nichtVoll', ['n' => $fehlt], 409);
}

$speicher->ereignis((int) $laden['id'], (int) $aktualisiert['id'], 'eingeloest', $jetzt);

sk_ok([
    'karte' => sk_karte_oeffentlich($aktualisiert, $laden),
    'laden' => sk_laden_oeffentlich($laden),
]);
