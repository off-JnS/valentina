/* ==========================================================================
   Was im Browser liegen bleibt.

   Die Karte gehört dem Gerät, nicht einem Konto. Hier steht, was dafür
   gespeichert wird — und mehr wird nicht gespeichert.

   Im Demobetrieb läuft alles unter einem eigenen Präfix, damit eine Vorführung
   niemals echte Karten überschreibt oder löscht.
   ========================================================================== */

let praefix = 'sk.';

export function namensraumDemo(an) {
  praefix = an ? 'skdemo.' : 'sk.';
}

function lies(schluessel, ersatz) {
  try {
    const roh = window.localStorage.getItem(praefix + schluessel);
    return roh === null ? ersatz : JSON.parse(roh);
  } catch (_) {
    // Privater Modus, volle Platte, kaputter Eintrag: die App läuft weiter,
    // nur ohne Gedächtnis.
    return ersatz;
  }
}

function schreib(schluessel, wert) {
  try {
    window.localStorage.setItem(praefix + schluessel, JSON.stringify(wert));
    return true;
  } catch (_) {
    return false;
  }
}

/* --- Karten ---------------------------------------------------------------
   Eine Karte im Speicher:
   { token, code, slug, name, ziel, stempel, status, farbe, zuletzt }
   `zuletzt` ist ein Zeitstempel in Millisekunden; danach wird sortiert. */

export function alleKarten() {
  const liste = lies('karten', []);
  if (!Array.isArray(liste)) return [];
  return liste.slice().sort((a, b) => (b.zuletzt || 0) - (a.zuletzt || 0));
}

export function karteHolen(token) {
  return alleKarten().find((k) => k.token === token) || null;
}

export function karteMerken(karte) {
  const liste = lies('karten', []).filter((k) => k.token !== karte.token);
  liste.push({ ...karte, zuletzt: karte.zuletzt || Date.now() });
  schreib('karten', liste);
  return karte;
}

export function karteAktualisieren(token, teil) {
  const liste = lies('karten', []);
  const treffer = liste.find((k) => k.token === token);
  if (!treffer) return null;
  Object.assign(treffer, teil);
  schreib('karten', liste);
  return treffer;
}

export function karteVergessen(token) {
  schreib(
    'karten',
    lies('karten', []).filter((k) => k.token !== token)
  );
}

export function karteBenutzt(token) {
  karteAktualisieren(token, { zuletzt: Date.now() });
}

export function alleKartenVergessen() {
  schreib('karten', []);
}

/* --- Einstellungen --------------------------------------------------------- */

export function tonAn() {
  return lies('ton', true) !== false;
}

export function tonSetzen(an) {
  schreib('ton', !!an);
}

export function tippGesehen() {
  return lies('tippWeg', false) === true;
}

export function tippWegklicken() {
  schreib('tippWeg', true);
}

/** Letzte offene Karte, damit die App dort wieder aufmacht. */
export function zuletztOffen() {
  return lies('zuletztOffen', null);
}

export function zuletztOffenSetzen(token) {
  schreib('zuletztOffen', token);
}
