<?php
declare(strict_types=1);

/**
 * Datenhaltung in SQLite über PDO. Eine Datei, wird beim ersten Aufruf angelegt.
 *
 * Zwei Dinge laufen absichtlich in der Datenbank statt im PHP-Code, weil sie
 * sonst bei zwei gleichzeitigen Anfragen falsch ausgehen könnten:
 * das Hochzählen eines Stempels samt Sperrfrist und das Einlösen samt Prüfung,
 * ob die Karte überhaupt voll ist. Beides sind einzelne UPDATEs mit Bedingung.
 */
final class SK_SpeicherSqlite implements SK_Speicher
{
    private PDO $db;

    public function __construct(string $datei)
    {
        $neu = !is_file($datei);
        $this->db = new PDO('sqlite:' . $datei, null, null, [
            PDO::ATTR_ERRMODE            => PDO::ERRMODE_EXCEPTION,
            PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
            PDO::ATTR_EMULATE_PREPARES   => false,
        ]);
        $this->db->exec('PRAGMA busy_timeout = 5000');
        $this->db->exec('PRAGMA foreign_keys = ON');
        $this->aufbauen();
        if ($neu) {
            @chmod($datei, 0660);
        }
    }

    public function art(): string
    {
        return 'sqlite';
    }

    /* --- Schema ---------------------------------------------------------- */

    private function aufbauen(): void
    {
        $this->db->exec('
            CREATE TABLE IF NOT EXISTS laden (
                id              INTEGER PRIMARY KEY AUTOINCREMENT,
                slug            TEXT    NOT NULL UNIQUE,
                name            TEXT    NOT NULL,
                logo            TEXT    NOT NULL DEFAULT "",
                farbe           TEXT    NOT NULL DEFAULT "#4A3E8F",
                ziel            INTEGER NOT NULL DEFAULT 10,
                lohn            TEXT    NOT NULL DEFAULT "",
                kleingedrucktes TEXT    NOT NULL DEFAULT "",
                sperre          INTEGER NOT NULL DEFAULT 180,
                passwort        TEXT    NOT NULL DEFAULT "",
                angelegt        INTEGER NOT NULL,
                geaendert       INTEGER NOT NULL
            )');

        // laden_id steht überall dabei — mehrere Läden sind später nur noch
        // eine Frage der Wegführung, keine Datenwanderung.
        $this->db->exec('
            CREATE TABLE IF NOT EXISTS karte (
                id         INTEGER PRIMARY KEY AUTOINCREMENT,
                laden_id   INTEGER NOT NULL,
                token_hash TEXT    NOT NULL UNIQUE,
                code       TEXT    NOT NULL,
                stempel    INTEGER NOT NULL DEFAULT 0,
                eingeloest INTEGER NOT NULL DEFAULT 0,
                angelegt   INTEGER NOT NULL,
                gestempelt INTEGER NOT NULL DEFAULT 0,
                gesehen    INTEGER NOT NULL DEFAULT 0
            )');
        $this->db->exec('CREATE UNIQUE INDEX IF NOT EXISTS karte_code ON karte (laden_id, code)');

        $this->db->exec('
            CREATE TABLE IF NOT EXISTS ereignis (
                id       INTEGER PRIMARY KEY AUTOINCREMENT,
                laden_id INTEGER NOT NULL,
                karte_id INTEGER,
                typ      TEXT    NOT NULL,
                zeit     INTEGER NOT NULL
            )');
        $this->db->exec('CREATE INDEX IF NOT EXISTS ereignis_zeit ON ereignis (laden_id, zeit)');

        $this->db->exec('
            CREATE TABLE IF NOT EXISTS sitzung (
                token_hash TEXT    PRIMARY KEY,
                laden_id   INTEGER NOT NULL,
                ablauf     INTEGER NOT NULL
            )');

        $this->db->exec('
            CREATE TABLE IF NOT EXISTS takt (
                eimer  TEXT    PRIMARY KEY,
                start  INTEGER NOT NULL,
                anzahl INTEGER NOT NULL
            )');
    }

    private function eine(string $sql, array $werte = []): ?array
    {
        $s = $this->db->prepare($sql);
        $s->execute($werte);
        $zeile = $s->fetch();
        return $zeile === false ? null : $zeile;
    }

    /* --- Läden ------------------------------------------------------------ */

    public function ladenAnzahl(): int
    {
        return (int) $this->db->query('SELECT COUNT(*) FROM laden')->fetchColumn();
    }

    public function ladenNachSlug(string $slug): ?array
    {
        return $this->eine('SELECT * FROM laden WHERE slug = ?', [$slug]);
    }

    public function ladenNachId(int $id): ?array
    {
        return $this->eine('SELECT * FROM laden WHERE id = ?', [$id]);
    }

    public function ladenAnlegen(array $felder): array
    {
        $jetzt = time();
        $s = $this->db->prepare('
            INSERT INTO laden (slug, name, logo, farbe, ziel, lohn, kleingedrucktes, sperre, passwort, angelegt, geaendert)
            VALUES (:slug, :name, :logo, :farbe, :ziel, :lohn, :kleingedrucktes, :sperre, :passwort, :angelegt, :geaendert)');
        $s->execute([
            ':slug'            => $felder['slug'],
            ':name'            => $felder['name'],
            ':logo'            => $felder['logo'] ?? '',
            ':farbe'           => $felder['farbe'] ?? '#4A3E8F',
            ':ziel'            => (int) ($felder['ziel'] ?? SK_ZIEL_STANDARD),
            ':lohn'            => $felder['lohn'] ?? '',
            ':kleingedrucktes' => $felder['kleingedrucktes'] ?? '',
            ':sperre'          => (int) ($felder['sperre'] ?? SK_SPERRE_STANDARD),
            ':passwort'        => $felder['passwort'] ?? '',
            ':angelegt'        => $jetzt,
            ':geaendert'       => $jetzt,
        ]);
        return $this->ladenNachId((int) $this->db->lastInsertId()) ?? [];
    }

    public function ladenAendern(int $id, array $felder): array
    {
        $erlaubt = ['slug', 'name', 'logo', 'farbe', 'ziel', 'lohn', 'kleingedrucktes', 'sperre', 'passwort'];
        $teile = [];
        $werte = [];
        foreach ($felder as $name => $wert) {
            if (!in_array($name, $erlaubt, true)) {
                continue;
            }
            $teile[] = "$name = ?";
            $werte[] = $wert;
        }
        if ($teile !== []) {
            $teile[] = 'geaendert = ?';
            $werte[] = time();
            $werte[] = $id;
            $s = $this->db->prepare('UPDATE laden SET ' . implode(', ', $teile) . ' WHERE id = ?');
            $s->execute($werte);
        }
        return $this->ladenNachId($id) ?? [];
    }

    /* --- Karten ----------------------------------------------------------- */

    public function karteAnlegen(int $ladenId, string $tokenHash, string $code): array
    {
        $jetzt = time();
        $s = $this->db->prepare('
            INSERT INTO karte (laden_id, token_hash, code, stempel, eingeloest, angelegt, gestempelt, gesehen)
            VALUES (?, ?, ?, 0, 0, ?, 0, ?)');
        $s->execute([$ladenId, $tokenHash, $code, $jetzt, $jetzt]);
        return $this->karteNachId((int) $this->db->lastInsertId()) ?? [];
    }

    public function karteNachTokenHash(string $tokenHash): ?array
    {
        return $this->eine('SELECT * FROM karte WHERE token_hash = ?', [$tokenHash]);
    }

    public function karteNachCode(int $ladenId, string $code): ?array
    {
        return $this->eine('SELECT * FROM karte WHERE laden_id = ? AND code = ?', [$ladenId, $code]);
    }

    public function karteNachId(int $id): ?array
    {
        return $this->eine('SELECT * FROM karte WHERE id = ?', [$id]);
    }

    public function codeFrei(int $ladenId, string $code): bool
    {
        return $this->karteNachCode($ladenId, $code) === null;
    }

    /**
     * Ein Stempel. Der Zähler wird ausschließlich hier erhöht, um genau eins,
     * und nur wenn der letzte Stempel lange genug her ist. Läuft alles in einem
     * UPDATE, damit zwei gleichzeitige Scans nicht beide durchgehen.
     */
    public function karteStempeln(int $karteId, int $zeit, int $nichtVor): ?array
    {
        $s = $this->db->prepare('
            UPDATE karte SET stempel = stempel + 1, gestempelt = ?, gesehen = ?
            WHERE id = ? AND gestempelt <= ?');
        $s->execute([$zeit, $zeit, $karteId, $nichtVor]);
        if ($s->rowCount() === 0) {
            return null; // Sperrfrist läuft noch
        }
        return $this->karteNachId($karteId);
    }

    /** Einlösen nur, wenn die Karte wirklich voll ist. Auch das in einem Zug. */
    public function karteEinloesen(int $karteId, int $zeit, int $ziel): ?array
    {
        $s = $this->db->prepare('
            UPDATE karte SET stempel = 0, eingeloest = eingeloest + 1, gesehen = ?
            WHERE id = ? AND stempel >= ?');
        $s->execute([$zeit, $karteId, $ziel]);
        if ($s->rowCount() === 0) {
            return null;
        }
        return $this->karteNachId($karteId);
    }

    public function karteGesehen(int $karteId, int $zeit): void
    {
        $s = $this->db->prepare('UPDATE karte SET gesehen = ? WHERE id = ?');
        $s->execute([$zeit, $karteId]);
    }

    /* --- Verlauf ---------------------------------------------------------- */

    public function ereignis(int $ladenId, ?int $karteId, string $typ, int $zeit): void
    {
        $s = $this->db->prepare('INSERT INTO ereignis (laden_id, karte_id, typ, zeit) VALUES (?, ?, ?, ?)');
        $s->execute([$ladenId, $karteId, $typ, $zeit]);
    }

    public function statistik(int $ladenId, int $tage, int $jetzt): array
    {
        $seit = $jetzt - $tage * 86400;

        $karten = (int) $this->eine('SELECT COUNT(*) AS n FROM karte WHERE laden_id = ?', [$ladenId])['n'];
        $aktiv  = (int) $this->eine('SELECT COUNT(*) AS n FROM karte WHERE laden_id = ? AND (stempel > 0 OR eingeloest > 0)', [$ladenId])['n'];
        $stempel = (int) $this->eine('SELECT COUNT(*) AS n FROM ereignis WHERE laden_id = ? AND typ = "stempel"', [$ladenId])['n'];
        $eingeloest = (int) $this->eine('SELECT COUNT(*) AS n FROM ereignis WHERE laden_id = ? AND typ = "eingeloest"', [$ladenId])['n'];

        $s = $this->db->prepare('
            SELECT zeit FROM ereignis
            WHERE laden_id = ? AND typ = "stempel" AND zeit >= ?');
        $s->execute([$ladenId, $seit]);

        $eimer = [];
        foreach ($s->fetchAll() as $zeile) {
            $tag = date('Y-m-d', (int) $zeile['zeit']);
            $eimer[$tag] = ($eimer[$tag] ?? 0) + 1;
        }

        return [
            'karten'     => $karten,
            'aktiv'      => $aktiv,
            'stempel'    => $stempel,
            'eingeloest' => $eingeloest,
            'verlauf'    => sk_verlauf_fuellen($eimer, $tage, $jetzt),
        ];
    }

    /* --- Sitzungen -------------------------------------------------------- */

    public function sitzungAnlegen(int $ladenId, string $tokenHash, int $ablauf): void
    {
        $s = $this->db->prepare('INSERT OR REPLACE INTO sitzung (token_hash, laden_id, ablauf) VALUES (?, ?, ?)');
        $s->execute([$tokenHash, $ladenId, $ablauf]);
    }

    public function sitzungNachHash(string $tokenHash, int $jetzt): ?array
    {
        return $this->eine('SELECT * FROM sitzung WHERE token_hash = ? AND ablauf > ?', [$tokenHash, $jetzt]);
    }

    public function sitzungLoeschen(string $tokenHash): void
    {
        $s = $this->db->prepare('DELETE FROM sitzung WHERE token_hash = ?');
        $s->execute([$tokenHash]);
    }

    /* --- Takt ------------------------------------------------------------- */

    public function taktZaehlen(string $eimer, int $fenster, int $jetzt): int
    {
        $this->db->beginTransaction();
        try {
            $zeile = $this->eine('SELECT * FROM takt WHERE eimer = ?', [$eimer]);
            if ($zeile === null || (int) $zeile['start'] <= $jetzt - $fenster) {
                $s = $this->db->prepare('INSERT OR REPLACE INTO takt (eimer, start, anzahl) VALUES (?, ?, 1)');
                $s->execute([$eimer, $jetzt]);
                $stand = 1;
            } else {
                $stand = (int) $zeile['anzahl'] + 1;
                $s = $this->db->prepare('UPDATE takt SET anzahl = ? WHERE eimer = ?');
                $s->execute([$stand, $eimer]);
            }
            $this->db->commit();
            return $stand;
        } catch (Throwable $e) {
            $this->db->rollBack();
            throw $e;
        }
    }

    /* --- Pflege ----------------------------------------------------------- */

    public function aufraeumen(int $jetzt): void
    {
        $this->db->prepare('DELETE FROM sitzung WHERE ablauf < ?')->execute([$jetzt]);
        $this->db->prepare('DELETE FROM takt WHERE start < ?')->execute([$jetzt - 86400]);
        // Karten, die nie einen Stempel bekommen haben, verschwinden wieder.
        // Sonst bläht jeder Scherzscan die Zahlen auf.
        $this->db->prepare('
            DELETE FROM karte
            WHERE stempel = 0 AND eingeloest = 0 AND angelegt < ?')
            ->execute([$jetzt - SK_KARTE_UNBENUTZT]);
    }
}
