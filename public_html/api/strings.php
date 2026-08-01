<?php
declare(strict_types=1);

/**
 * Alle Texte, die der Server ausspuckt.
 * Gegenstück zu assets/js/strings.js. Gleicher Ton: sagen, was passiert ist,
 * und sagen, was jetzt zu tun ist.
 */

function sk_texte(): array
{
    return [
        'unbekannt'      => 'Da ist etwas schiefgegangen. Versuch es noch einmal.',
        'methode'        => 'Diese Anfrage passt hier nicht her.',
        'eingabe'        => 'Die Anfrage war unvollständig.',
        'kartefehlt'     => 'Diese Karte gibt es nicht mehr. Lass dir im Laden eine neue geben.',
        'ladenfehlt'     => 'Diesen Laden gibt es nicht. Prüf den Link oder scan den Code an der Theke noch einmal.',
        'codeFalsch'     => 'Diesen Code gibt es nicht. Tipp ihn noch einmal ein — er steht unten auf der Kundenkarte.',
        'passwortFalsch' => 'Das Passwort stimmt nicht.',
        'zuVieleVersuche' => 'Zu viele Versuche. Warte {sek} Sekunden und versuch es dann noch einmal.',
        'zuVieleAnfragen' => 'Zu viele Anfragen in kurzer Zeit. Warte einen Moment.',
        'sperre'         => 'Diese Karte wurde gerade gestempelt. In {sek} Sekunden geht der nächste Stempel.',
        'schonVoll'      => 'Diese Karte ist schon voll. Lös sie zuerst ein, danach fängt sie wieder bei null an.',
        'nichtVoll'      => 'Diese Karte ist noch nicht voll. Es fehlen noch {n} Stempel.',
        'abgemeldet'     => 'Die Anmeldung ist abgelaufen. Melde dich noch einmal an.',
        'keinLaden'      => 'Es ist noch kein Laden eingerichtet.',
        'ladenDa'        => 'Es ist schon ein Laden eingerichtet.',
        'pruefzeichen'   => 'Die Sitzung passt nicht mehr. Lad die Seite neu und melde dich noch einmal an.',
        'logoZuGross'    => 'Das Bild ist zu groß. Höchstens 1 MB.',
        'logoFormat'     => 'Nur PNG, JPG oder WebP.',
        'logoKaputt'     => 'Das Bild ließ sich nicht lesen. Nimm ein anderes.',
        'pflichtfeld'    => 'Dieses Feld braucht einen Inhalt.',
        'passwortKurz'   => 'Das Passwort braucht mindestens 8 Zeichen.',
        'zielBereich'    => 'Zwischen 2 und 40 Stempeln.',
        'speicherWeg'    => 'Der Datenordner lässt sich nicht beschreiben. Öffne check.php — dort steht, woran es liegt.',
    ];
}

/** Text zu einem Fehlerschlüssel, mit {platzhaltern}. */
function sk_text(string $schluessel, array $werte = []): string
{
    $texte = sk_texte();
    $text = $texte[$schluessel] ?? $texte['unbekannt'];
    foreach ($werte as $name => $wert) {
        $text = str_replace('{' . $name . '}', (string) $wert, $text);
    }
    return $text;
}
