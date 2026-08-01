<?php
declare(strict_types=1);

/**
 * Prüfseite. Vor allem für den ersten Tag auf einem neuen Hosting gedacht:
 * Läuft PHP in der richtigen Version? Ist pdo_sqlite da? Lässt sich der
 * Datenordner beschreiben?
 *
 * Sobald ein Laden eingerichtet ist, zeigt diese Seite nur noch etwas, wenn
 * man im Ladenbereich angemeldet ist — sonst stünden hier Serverpfade für
 * jeden lesbar herum.
 */

require_once __DIR__ . '/api/bootstrap.php';

$speicher = null;
$speicherFehler = null;
$ordner = null;
$ordnerFehler = null;

try {
    $ordner = sk_datenordner();
} catch (Throwable $e) {
    $ordnerFehler = $e->getMessage();
}

$eingerichtet = false;
try {
    $speicher = sk_speicher();
    $eingerichtet = $speicher->ladenAnzahl() > 0;
} catch (Throwable $e) {
    $speicherFehler = $e->getMessage();
}

$angemeldet = sk_sitzung() !== null;
$offen = !$eingerichtet || $angemeldet;

/** Schreibprobe im Datenordner. */
function sk_schreibprobe(?string $ordner): array
{
    if ($ordner === null || !is_dir($ordner)) {
        return [false, 'Ordner nicht vorhanden'];
    }
    $probe = $ordner . '/.probe';
    $erfolg = @file_put_contents($probe, (string) time()) !== false;
    if ($erfolg) {
        @unlink($probe);
    }
    return [$erfolg, $erfolg ? 'Schreiben und Löschen hat geklappt' : 'Schreiben nicht möglich'];
}

$phpOk = version_compare(PHP_VERSION, '8.0.0', '>=');
$treiber = class_exists('PDO') ? PDO::getAvailableDrivers() : [];
$sqliteOk = in_array('sqlite', $treiber, true);
[$schreibOk, $schreibText] = sk_schreibprobe($ordner);
$uploadOrdner = __DIR__ . '/assets/upload';

function zeichen(bool $gut): string
{
    return $gut ? '<span class="ja">in Ordnung</span>' : '<span class="nein">fehlt</span>';
}

function h(?string $text): string
{
    return htmlspecialchars((string) $text, ENT_QUOTES, 'UTF-8');
}

header('Content-Type: text/html; charset=utf-8');
header('X-Robots-Tag: noindex');
?>
<!doctype html>
<html lang="de">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex">
<title>Stempelkarte — Prüfseite</title>
<style>
  :root { color-scheme: light; }
  body {
    margin: 0; padding: 2rem 1rem 4rem;
    background: #f4f2ed; color: #262b2e;
    font: 15px/1.5 ui-monospace, "SF Mono", Menlo, monospace;
  }
  main { max-width: 46rem; margin: 0 auto; }
  h1 { font-size: 1.25rem; letter-spacing: .06em; text-transform: uppercase; margin: 0 0 .25rem; }
  h2 { font-size: .8125rem; letter-spacing: .1em; text-transform: uppercase; color: #6a655c;
       margin: 2rem 0 .5rem; }
  p.unter { margin: 0 0 2rem; color: #6a655c; }
  table { width: 100%; border-collapse: collapse; }
  td { padding: .5rem .5rem .5rem 0; border-bottom: 1px solid #ddd8cd; vertical-align: top; }
  td:first-child { width: 15rem; color: #6a655c; }
  td.wert { word-break: break-all; }
  .ja { color: #2f5d46; font-weight: 500; }
  .nein { color: #9b2c24; font-weight: 500; }
  .kasten { padding: 1rem; background: #fff; border: 1px solid #ddd8cd; border-radius: 6px; }
  .warn { background: #fdf6e6; border-color: #d9c48a; }
  a { color: #23457e; }
  ul { margin: .5rem 0 0; padding-left: 1.2rem; }
  li { margin-bottom: .35rem; }
</style>
</head>
<body>
<main>
  <h1>Stempelkarte — Prüfseite</h1>
  <p class="unter">Version <?= h(SK_VERSION) ?> · <?= h(date('d.m.Y, H:i')) ?> Uhr</p>

<?php if (!$offen): ?>
  <div class="kasten warn">
    <p>Es ist bereits ein Laden eingerichtet. Ab jetzt zeigt diese Seite ihre Angaben nur noch
      nach der Anmeldung — Serverpfade gehen niemanden sonst etwas an.</p>
    <p><a href="business/">Zum Ladenbereich</a></p>
  </div>
<?php else: ?>

  <h2>PHP</h2>
  <table>
    <tr><td>Version</td><td class="wert"><?= h(PHP_VERSION) ?> — <?= zeichen($phpOk) ?><?= $phpOk ? '' : ' (mindestens 8.0 nötig)' ?></td></tr>
    <tr><td>PDO-Treiber</td><td class="wert"><?= $treiber ? h(implode(', ', $treiber)) : '<span class="nein">keine</span>' ?></td></tr>
    <tr><td>pdo_sqlite</td><td class="wert"><?= zeichen($sqliteOk) ?><?= $sqliteOk ? '' : ' — die App nimmt automatisch die JSON-Ablage' ?></td></tr>
    <tr><td>mbstring</td><td class="wert"><?= zeichen(extension_loaded('mbstring')) ?></td></tr>
    <tr><td>gd (Bilder)</td><td class="wert"><?= zeichen(extension_loaded('gd')) ?><?= extension_loaded('gd') ? '' : ' — Logos werden dann ungeprüft übernommen statt neu gezeichnet' ?></td></tr>
    <tr><td>Verbindung</td><td class="wert"><?= sk_https() ? '<span class="ja">HTTPS</span>' : '<span class="nein">nur HTTP</span> — die Kamera im Ladenbereich braucht HTTPS' ?></td></tr>
  </table>

  <h2>Datenablage</h2>
  <table>
    <tr><td>Ordner</td><td class="wert"><?= h($ordner ?? '—') ?><?= $ordnerFehler ? ' <span class="nein">' . h($ordnerFehler) . '</span>' : '' ?></td></tr>
    <tr><td>Liegt im Webverzeichnis</td><td class="wert"><?php
        if ($ordner === null) { echo '—'; }
        elseif (sk_ordner_ist_oeffentlich()) {
            echo '<span class="nein">ja</span> — durch .htaccess gesperrt und mit zufälligem Dateinamen. '
               . 'Besser wäre ein Ordner neben public_html.';
        } else { echo '<span class="ja">nein</span> — genau richtig'; }
    ?></td></tr>
    <tr><td>Beschreibbar</td><td class="wert"><?= zeichen($schreibOk) ?> — <?= h($schreibText) ?></td></tr>
    <tr><td>Verwendeter Treiber</td><td class="wert"><?= $speicher ? h($speicher->art()) : '<span class="nein">keiner</span>' ?><?= $speicherFehler ? ' — <span class="nein">' . h($speicherFehler) . '</span>' : '' ?></td></tr>
    <tr><td>Eingerichtet</td><td class="wert"><?= $eingerichtet ? 'ja, ein Laden' : 'noch nichts' ?></td></tr>
  </table>

  <h2>Bilder</h2>
  <table>
    <tr><td>Ordner für Logos</td><td class="wert"><?= h($uploadOrdner) ?></td></tr>
    <tr><td>Beschreibbar</td><td class="wert"><?= zeichen(is_dir($uploadOrdner) ? is_writable($uploadOrdner) : is_writable(__DIR__ . '/assets')) ?></td></tr>
  </table>

  <h2>Was jetzt</h2>
  <div class="kasten">
    <ul>
      <li>Steht oben überall „in Ordnung“, geht es weiter zum <a href="business/">Ladenbereich</a>.
        Dort wird beim ersten Aufruf der Laden angelegt und das Passwort festgelegt.</li>
      <li>Fehlt <em>pdo_sqlite</em>, ist nichts kaputt: die App legt dann eine JSON-Datei an.</li>
      <li>Ist der Datenordner nicht beschreibbar, im Dateimanager die Rechte auf 755 (Ordner)
        setzen oder den Ordner <code>stempelkarte-data</code> neben <code>public_html</code>
        selbst anlegen.</li>
      <li>Wenn alles läuft: diese Datei (<code>check.php</code>) vom Server löschen.</li>
    </ul>
  </div>
<?php endif; ?>
</main>
</body>
</html>
