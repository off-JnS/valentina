<?php
declare(strict_types=1);

/**
 * Der Umschaltpunkt für die Datenhaltung.
 *
 * Normalfall: SQLite über PDO, eine einzige Datei.
 * Wenn pdo_sqlite auf dem Hosting fehlt: flache JSON-Datei mit flock().
 *
 * Beide Treiber erfüllen dieselbe Schnittstelle. Wer die Ablage austauschen
 * will, schreibt eine dritte Klasse und ändert unten die Fabrik — sonst nichts.
 */

interface SK_Speicher
{
    /* --- Läden ----------------------------------------------------------- */
    public function ladenAnzahl(): int;
    public function ladenNachSlug(string $slug): ?array;
    public function ladenNachId(int $id): ?array;
    public function ladenAnlegen(array $felder): array;
    public function ladenAendern(int $id, array $felder): array;

    /* --- Karten ---------------------------------------------------------- */
    public function karteAnlegen(int $ladenId, string $tokenHash, string $code): array;
    public function karteNachTokenHash(string $tokenHash): ?array;
    public function karteNachCode(int $ladenId, string $code): ?array;
    public function karteNachId(int $id): ?array;
    public function codeFrei(int $ladenId, string $code): bool;
    /**
     * Erhöht den Zähler serverseitig um genau eins — aber nur, wenn der letzte
     * Stempel spätestens zum Zeitpunkt $nichtVor gesetzt wurde.
     * Liefert null, wenn die Sperrfrist noch läuft.
     */
    public function karteStempeln(int $karteId, int $zeit, int $nichtVor): ?array;
    /**
     * Setzt die Karte zurück und zählt eine eingelöste Belohnung hoch — aber
     * nur, wenn mindestens $ziel Stempel drauf sind. Sonst null.
     */
    public function karteEinloesen(int $karteId, int $zeit, int $ziel): ?array;
    public function karteGesehen(int $karteId, int $zeit): void;

    /* --- Verlauf und Zahlen ---------------------------------------------- */
    public function ereignis(int $ladenId, ?int $karteId, string $typ, int $zeit): void;
    public function statistik(int $ladenId, int $tage, int $jetzt): array;

    /* --- Sitzungen ------------------------------------------------------- */
    public function sitzungAnlegen(int $ladenId, string $tokenHash, int $ablauf): void;
    public function sitzungNachHash(string $tokenHash, int $jetzt): ?array;
    public function sitzungLoeschen(string $tokenHash): void;

    /* --- Takt (Ratenbegrenzung) ------------------------------------------ */
    /** Zählt einen Zugriff und liefert den Stand im laufenden Fenster. */
    public function taktZaehlen(string $eimer, int $fenster, int $jetzt): int;

    /* --- Pflege ---------------------------------------------------------- */
    public function aufraeumen(int $jetzt): void;
    public function art(): string;
}

/**
 * Macht aus gezählten Tagen eine lückenlose Reihe der letzten $tage Tage.
 * Beide Treiber benutzen dieselbe Funktion, damit die Kurve identisch aussieht.
 *
 * @param array<string,int> $eimer  'Y-m-d' => Anzahl
 * @return array<int,array{tag:string,n:int}>
 */
function sk_verlauf_fuellen(array $eimer, int $tage, int $jetzt): array
{
    $reihe = [];
    for ($i = $tage - 1; $i >= 0; $i--) {
        $tag = date('Y-m-d', $jetzt - $i * 86400);
        $reihe[] = ['tag' => $tag, 'n' => $eimer[$tag] ?? 0];
    }
    return $reihe;
}

/**
 * Liefert den passenden Treiber. Einmal pro Anfrage.
 */
function sk_speicher(): SK_Speicher
{
    static $speicher = null;
    if ($speicher !== null) {
        return $speicher;
    }

    $ordner = sk_datenordner();

    if (sk_hat_sqlite()) {
        require_once __DIR__ . '/storage_sqlite.php';
        $speicher = new SK_SpeicherSqlite($ordner . '/' . sk_dateiname('sqlite'));
    } else {
        require_once __DIR__ . '/storage_json.php';
        $speicher = new SK_SpeicherJson($ordner . '/' . sk_dateiname('json'));
    }

    return $speicher;
}

/** Steht pdo_sqlite zur Verfügung? */
function sk_hat_sqlite(): bool
{
    if (defined('SK_ERZWINGE_JSON') && SK_ERZWINGE_JSON) {
        return false; // nur für Tests
    }
    return extension_loaded('pdo_sqlite') && in_array('sqlite', PDO::getAvailableDrivers(), true);
}

/**
 * Dateiname der Ablage. Liegt der Ordner ausnahmsweise im Webverzeichnis,
 * bekommt die Datei ein zufälliges Anhängsel — zusätzlich zum .htaccess, das
 * dort ohnehin alles sperrt. Das Anhängsel wird einmal erzeugt und gemerkt.
 */
function sk_dateiname(string $endung): string
{
    $ordner = sk_datenordner();
    $basis = 'stempelkarte';

    if (sk_ordner_ist_oeffentlich()) {
        $merkzettel = $ordner . '/.suffix';
        if (is_file($merkzettel)) {
            $suffix = trim((string) file_get_contents($merkzettel));
        } else {
            $suffix = bin2hex(random_bytes(6));
            file_put_contents($merkzettel, $suffix, LOCK_EX);
        }
        if ($suffix !== '') {
            $basis .= '-' . preg_replace('/[^a-f0-9]/', '', $suffix);
        }
    }

    return $basis . '.' . $endung;
}
