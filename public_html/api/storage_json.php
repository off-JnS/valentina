<?php
declare(strict_types=1);

/**
 * Rückfallebene, wenn pdo_sqlite auf dem Hosting fehlt.
 *
 * Alles liegt in einer JSON-Datei. Jeder schreibende Zugriff sperrt die Datei
 * exklusiv mit flock(), liest sie frisch, ändert und schreibt zurück. Dadurch
 * bleiben auch hier "Stempel hochzählen" und "Einlösen" unteilbar — das ist
 * der einzige Grund, warum die Sperre den ganzen Vorgang umschließt und nicht
 * nur das Schreiben.
 *
 * Für einen Laden mit ein paar tausend Karten reicht das gut. Wer echte Last
 * erwartet, nimmt SQLite.
 */
final class SK_SpeicherJson implements SK_Speicher
{
    private string $datei;

    public function __construct(string $datei)
    {
        $this->datei = $datei;
        if (!is_file($datei)) {
            file_put_contents($datei, json_encode($this->leer()), LOCK_EX);
            @chmod($datei, 0660);
        }
    }

    public function art(): string
    {
        return 'json';
    }

    private function leer(): array
    {
        return [
            'naechste' => ['laden' => 1, 'karte' => 1, 'ereignis' => 1],
            'laden'    => [],
            'karte'    => [],
            'ereignis' => [],
            'sitzung'  => [],
            'takt'     => [],
        ];
    }

    /**
     * Führt $arbeit unter exklusiver Sperre aus. Gibt $arbeit true zurück,
     * wird die Datei geschrieben.
     *
     * @param callable(array&):mixed $arbeit
     */
    private function mit(callable $arbeit)
    {
        $griff = fopen($this->datei, 'c+');
        if ($griff === false) {
            throw new RuntimeException('Datenablage nicht zu öffnen');
        }
        try {
            if (!flock($griff, LOCK_EX)) {
                throw new RuntimeException('Datenablage nicht zu sperren');
            }
            $roh = stream_get_contents($griff);
            $daten = ($roh === false || $roh === '') ? $this->leer() : json_decode($roh, true);
            if (!is_array($daten)) {
                $daten = $this->leer();
            }
            $daten += $this->leer();

            $ergebnis = $arbeit($daten);

            if ($ergebnis !== false) {
                $neu = json_encode($daten, JSON_UNESCAPED_UNICODE);
                ftruncate($griff, 0);
                rewind($griff);
                fwrite($griff, (string) $neu);
                fflush($griff);
            }
            return $ergebnis;
        } finally {
            flock($griff, LOCK_UN);
            fclose($griff);
        }
    }

    /** Nur lesen: gemeinsame Sperre, kein Rückschreiben. */
    private function lies(): array
    {
        $griff = @fopen($this->datei, 'r');
        if ($griff === false) {
            return $this->leer();
        }
        try {
            flock($griff, LOCK_SH);
            $roh = stream_get_contents($griff);
            $daten = ($roh === false || $roh === '') ? $this->leer() : json_decode($roh, true);
            return is_array($daten) ? $daten + $this->leer() : $this->leer();
        } finally {
            flock($griff, LOCK_UN);
            fclose($griff);
        }
    }

    private static function suche(array $liste, string $feld, $wert): ?array
    {
        foreach ($liste as $eintrag) {
            if (($eintrag[$feld] ?? null) == $wert) {
                return $eintrag;
            }
        }
        return null;
    }

    /* --- Läden ------------------------------------------------------------ */

    public function ladenAnzahl(): int
    {
        return count($this->lies()['laden']);
    }

    public function ladenNachSlug(string $slug): ?array
    {
        return self::suche($this->lies()['laden'], 'slug', $slug);
    }

    public function ladenNachId(int $id): ?array
    {
        return self::suche($this->lies()['laden'], 'id', $id);
    }

    public function ladenAnlegen(array $felder): array
    {
        return $this->mit(function (array &$daten) use ($felder) {
            $jetzt = time();
            $id = (int) $daten['naechste']['laden']++;
            $eintrag = [
                'id'              => $id,
                'slug'            => (string) $felder['slug'],
                'name'            => (string) $felder['name'],
                'logo'            => (string) ($felder['logo'] ?? ''),
                'farbe'           => (string) ($felder['farbe'] ?? '#4A3E8F'),
                'ziel'            => (int) ($felder['ziel'] ?? SK_ZIEL_STANDARD),
                'lohn'            => (string) ($felder['lohn'] ?? ''),
                'kleingedrucktes' => (string) ($felder['kleingedrucktes'] ?? ''),
                'sperre'          => (int) ($felder['sperre'] ?? SK_SPERRE_STANDARD),
                'passwort'        => (string) ($felder['passwort'] ?? ''),
                'angelegt'        => $jetzt,
                'geaendert'       => $jetzt,
            ];
            $daten['laden'][] = $eintrag;
            return $eintrag;
        });
    }

    public function ladenAendern(int $id, array $felder): array
    {
        return $this->mit(function (array &$daten) use ($id, $felder) {
            $erlaubt = ['slug', 'name', 'logo', 'farbe', 'ziel', 'lohn', 'kleingedrucktes', 'sperre', 'passwort'];
            foreach ($daten['laden'] as &$eintrag) {
                if ((int) $eintrag['id'] !== $id) {
                    continue;
                }
                foreach ($felder as $name => $wert) {
                    if (in_array($name, $erlaubt, true)) {
                        $eintrag[$name] = in_array($name, ['ziel', 'sperre'], true) ? (int) $wert : $wert;
                    }
                }
                $eintrag['geaendert'] = time();
                return $eintrag;
            }
            return [];
        });
    }

    /* --- Karten ----------------------------------------------------------- */

    public function karteAnlegen(int $ladenId, string $tokenHash, string $code): array
    {
        return $this->mit(function (array &$daten) use ($ladenId, $tokenHash, $code) {
            $jetzt = time();
            $eintrag = [
                'id'         => (int) $daten['naechste']['karte']++,
                'laden_id'   => $ladenId,
                'token_hash' => $tokenHash,
                'code'       => $code,
                'stempel'    => 0,
                'eingeloest' => 0,
                'angelegt'   => $jetzt,
                'gestempelt' => 0,
                'gesehen'    => $jetzt,
            ];
            $daten['karte'][] = $eintrag;
            return $eintrag;
        });
    }

    public function karteNachTokenHash(string $tokenHash): ?array
    {
        return self::suche($this->lies()['karte'], 'token_hash', $tokenHash);
    }

    public function karteNachCode(int $ladenId, string $code): ?array
    {
        foreach ($this->lies()['karte'] as $karte) {
            if ((int) $karte['laden_id'] === $ladenId && $karte['code'] === $code) {
                return $karte;
            }
        }
        return null;
    }

    public function karteNachId(int $id): ?array
    {
        return self::suche($this->lies()['karte'], 'id', $id);
    }

    public function codeFrei(int $ladenId, string $code): bool
    {
        return $this->karteNachCode($ladenId, $code) === null;
    }

    public function karteStempeln(int $karteId, int $zeit, int $nichtVor): ?array
    {
        return $this->mit(function (array &$daten) use ($karteId, $zeit, $nichtVor) {
            foreach ($daten['karte'] as &$karte) {
                if ((int) $karte['id'] !== $karteId) {
                    continue;
                }
                if ((int) $karte['gestempelt'] > $nichtVor) {
                    return null; // Sperrfrist läuft noch — nichts ändern
                }
                $karte['stempel'] = (int) $karte['stempel'] + 1;
                $karte['gestempelt'] = $zeit;
                $karte['gesehen'] = $zeit;
                return $karte;
            }
            return null;
        });
    }

    public function karteEinloesen(int $karteId, int $zeit, int $ziel): ?array
    {
        return $this->mit(function (array &$daten) use ($karteId, $zeit, $ziel) {
            foreach ($daten['karte'] as &$karte) {
                if ((int) $karte['id'] !== $karteId) {
                    continue;
                }
                if ((int) $karte['stempel'] < $ziel) {
                    return null;
                }
                $karte['stempel'] = 0;
                $karte['eingeloest'] = (int) $karte['eingeloest'] + 1;
                $karte['gesehen'] = $zeit;
                return $karte;
            }
            return null;
        });
    }

    public function karteGesehen(int $karteId, int $zeit): void
    {
        $this->mit(function (array &$daten) use ($karteId, $zeit) {
            foreach ($daten['karte'] as &$karte) {
                if ((int) $karte['id'] === $karteId) {
                    $karte['gesehen'] = $zeit;
                    return true;
                }
            }
            return false;
        });
    }

    /* --- Verlauf ---------------------------------------------------------- */

    public function ereignis(int $ladenId, ?int $karteId, string $typ, int $zeit): void
    {
        $this->mit(function (array &$daten) use ($ladenId, $karteId, $typ, $zeit) {
            $daten['ereignis'][] = [
                'id'       => (int) $daten['naechste']['ereignis']++,
                'laden_id' => $ladenId,
                'karte_id' => $karteId,
                'typ'      => $typ,
                'zeit'     => $zeit,
            ];
            return true;
        });
    }

    public function statistik(int $ladenId, int $tage, int $jetzt): array
    {
        $daten = $this->lies();
        $seit = $jetzt - $tage * 86400;

        $karten = 0;
        $aktiv = 0;
        foreach ($daten['karte'] as $karte) {
            if ((int) $karte['laden_id'] !== $ladenId) {
                continue;
            }
            $karten++;
            if ((int) $karte['stempel'] > 0 || (int) $karte['eingeloest'] > 0) {
                $aktiv++;
            }
        }

        $stempel = 0;
        $eingeloest = 0;
        $eimer = [];
        foreach ($daten['ereignis'] as $ereignis) {
            if ((int) $ereignis['laden_id'] !== $ladenId) {
                continue;
            }
            if ($ereignis['typ'] === 'stempel') {
                $stempel++;
                if ((int) $ereignis['zeit'] >= $seit) {
                    $tag = date('Y-m-d', (int) $ereignis['zeit']);
                    $eimer[$tag] = ($eimer[$tag] ?? 0) + 1;
                }
            } elseif ($ereignis['typ'] === 'eingeloest') {
                $eingeloest++;
            }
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
        $this->mit(function (array &$daten) use ($ladenId, $tokenHash, $ablauf) {
            $daten['sitzung'][$tokenHash] = ['laden_id' => $ladenId, 'ablauf' => $ablauf];
            return true;
        });
    }

    public function sitzungNachHash(string $tokenHash, int $jetzt): ?array
    {
        $daten = $this->lies();
        $eintrag = $daten['sitzung'][$tokenHash] ?? null;
        if (!is_array($eintrag) || (int) $eintrag['ablauf'] <= $jetzt) {
            return null;
        }
        return ['token_hash' => $tokenHash, 'laden_id' => (int) $eintrag['laden_id'], 'ablauf' => (int) $eintrag['ablauf']];
    }

    public function sitzungLoeschen(string $tokenHash): void
    {
        $this->mit(function (array &$daten) use ($tokenHash) {
            unset($daten['sitzung'][$tokenHash]);
            return true;
        });
    }

    /* --- Takt ------------------------------------------------------------- */

    public function taktZaehlen(string $eimer, int $fenster, int $jetzt): int
    {
        return (int) $this->mit(function (array &$daten) use ($eimer, $fenster, $jetzt) {
            $eintrag = $daten['takt'][$eimer] ?? null;
            if (!is_array($eintrag) || (int) $eintrag['start'] <= $jetzt - $fenster) {
                $daten['takt'][$eimer] = ['start' => $jetzt, 'anzahl' => 1];
                return 1;
            }
            $stand = (int) $eintrag['anzahl'] + 1;
            $daten['takt'][$eimer]['anzahl'] = $stand;
            return $stand;
        });
    }

    /* --- Pflege ----------------------------------------------------------- */

    public function aufraeumen(int $jetzt): void
    {
        $this->mit(function (array &$daten) use ($jetzt) {
            foreach ($daten['sitzung'] as $hash => $eintrag) {
                if ((int) ($eintrag['ablauf'] ?? 0) < $jetzt) {
                    unset($daten['sitzung'][$hash]);
                }
            }
            foreach ($daten['takt'] as $eimer => $eintrag) {
                if ((int) ($eintrag['start'] ?? 0) < $jetzt - 86400) {
                    unset($daten['takt'][$eimer]);
                }
            }
            $daten['karte'] = array_values(array_filter(
                $daten['karte'],
                fn(array $k) => (int) $k['stempel'] > 0
                    || (int) $k['eingeloest'] > 0
                    || (int) $k['angelegt'] >= $jetzt - SK_KARTE_UNBENUTZT
            ));
            // Der Verlauf wächst sonst ewig. 40 000 Einträge decken jede
            // sinnvolle Auswertung ab.
            if (count($daten['ereignis']) > 40000) {
                $daten['ereignis'] = array_slice($daten['ereignis'], -40000);
            }
            return true;
        });
    }
}
