<?php
declare(strict_types=1);

/**
 * Was ein Laden öffentlich über sich preisgibt: Name, Logo, Farbe, Ziel,
 * Belohnung, Kleingedrucktes. Mehr braucht die Kundenseite nicht.
 *
 * GET api/shop.php            -> der einzige eingerichtete Laden
 * GET api/shop.php?slug=xyz   -> ein bestimmter Laden
 */

require_once __DIR__ . '/bootstrap.php';

sk_verlangt('GET');
sk_takt('allgemein');

$speicher = sk_speicher();
$slug = sk_feld('slug');

if ($slug !== '') {
    $laden = $speicher->ladenNachSlug($slug);
} else {
    // Ein Laden pro Installation ist der Normalfall — dann darf der Slug fehlen.
    $laden = $speicher->ladenAnzahl() === 1 ? $speicher->ladenNachId(1) : null;
    if ($laden === null && $speicher->ladenAnzahl() > 0) {
        // Mehrere Läden: den ersten nehmen, statt gar nichts zu liefern.
        foreach ([1, 2, 3] as $versuch) {
            $laden = $speicher->ladenNachId($versuch);
            if ($laden !== null) {
                break;
            }
        }
    }
}

if ($laden === null) {
    sk_fehler('ladenfehlt', [], 404);
}

sk_ok(['laden' => sk_laden_oeffentlich($laden)]);
