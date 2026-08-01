<?php
declare(strict_types=1);

/**
 * Einen Stempel geben.
 *
 * POST api/stamp.php  {token} oder {code}
 *
 * Nur der angemeldete Laden darf das. Der Zähler wird ausschließlich hier
 * erhöht, um genau eins, und nur wenn die Sperrfrist abgelaufen ist. Was der
 * Browser über den Stand behauptet, spielt keine Rolle.
 */

require_once __DIR__ . '/bootstrap.php';

sk_verlangt('POST');
$laden = sk_verlangt_laden();
sk_takt('allgemein');

$speicher = sk_speicher();
$karte = sk_karte_suchen($laden);

// Eine volle Karte wird nicht weitergestempelt. Der Stempel wäre sonst weg,
// sobald eingelöst wird — und an der Theke soll niemand darüber nachdenken
// müssen. Der Ladenbereich macht aus dieser Antwort direkt das Angebot,
// stattdessen einzulösen.
if ((int) $karte['stempel'] >= (int) $laden['ziel']) {
    sk_fehler('schonVoll', [
        'lohn' => $laden['lohn'],
        'code' => $karte['code'],
        'voll' => true,
    ], 409);
}

$jetzt = time();
$sperre = max(0, (int) $laden['sperre']);

$aktualisiert = $speicher->karteStempeln((int) $karte['id'], $jetzt, $jetzt - $sperre);

if ($aktualisiert === null) {
    // Der Stempel kam zu schnell hinterher. Genau sagen, wie lange noch.
    $rest = max(1, $sperre - ($jetzt - (int) $karte['gestempelt']));
    sk_fehler('sperre', ['sek' => $rest], 409);
}

$speicher->ereignis((int) $laden['id'], (int) $aktualisiert['id'], 'stempel', $jetzt);

sk_ok([
    'karte' => sk_karte_oeffentlich($aktualisiert, $laden),
    'laden' => sk_laden_oeffentlich($laden),
    'voll'  => (int) $aktualisiert['stempel'] >= (int) $laden['ziel'],
]);
