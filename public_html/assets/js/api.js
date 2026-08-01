/* ==========================================================================
   Der Draht zum Server.

   Eine Besonderheit: mit ?demo=1 wird derselbe Satz Funktionen von demo.js
   bedient. Dadurch läuft die ganze Oberfläche ohne PHP, ohne Datenbank und
   ohne dass irgendetwas gespeichert wird — praktisch zum Herzeigen und
   praktisch beim Bauen.
   ========================================================================== */

const suchteil = new URLSearchParams(location.search);

/** Läuft die Seite im Demobetrieb? */
export const istDemo = suchteil.get('demo') === '1';

/** Pfad zu den Endpunkten. Steht als data-api am <body> jeder Seite. */
function basis() {
  return document.body?.dataset.api || 'api/';
}

/** Hängt demo=1 an einen internen Link, damit der Betrieb erhalten bleibt. */
export function mitBetrieb(adresse) {
  if (!istDemo) return adresse;
  return adresse + (adresse.includes('?') ? '&' : '?') + 'demo=1';
}

/* --- Fehler ---------------------------------------------------------------- */

export class SKFehler extends Error {
  constructor(schluessel, text, zusatz = {}) {
    super(text || schluessel);
    this.name = 'SKFehler';
    this.schluessel = schluessel;
    this.text = text;
    this.zusatz = zusatz;
  }
}

/* --- Prüfzeichen -----------------------------------------------------------
   Das Sitzungs-Keks ist für JavaScript unsichtbar. Dieses hier nicht — es muss
   bei jedem schreibenden Aufruf als Kopfzeile mitgehen. Ein fremdes Formular
   kann es nicht lesen und deshalb auch nichts auslösen. */

function pruefzeichen() {
  const treffer = document.cookie.match(/(?:^|;\s*)sk_pruef=([^;]*)/);
  return treffer ? decodeURIComponent(treffer[1]) : '';
}

/* --- Rohaufruf -------------------------------------------------------------- */

async function ruf(datei, { methode = 'GET', daten = null, form = null } = {}) {
  const einstellungen = {
    method: methode,
    credentials: 'same-origin',
    headers: {},
  };

  if (methode !== 'GET') {
    einstellungen.headers['X-Pruef'] = pruefzeichen();
  }
  if (form) {
    einstellungen.body = form; // FormData setzt den Content-Type selbst
  } else if (daten) {
    einstellungen.headers['Content-Type'] = 'application/json';
    einstellungen.body = JSON.stringify(daten);
  }

  let antwort;
  try {
    antwort = await fetch(basis() + datei, einstellungen);
  } catch (_) {
    throw new SKFehler('netz', 'Keine Verbindung zum Server. Prüf dein Netz und versuch es noch einmal.');
  }

  let inhalt = null;
  try {
    inhalt = await antwort.json();
  } catch (_) {
    throw new SKFehler('unbekannt', 'Der Server hat unverständlich geantwortet. Versuch es noch einmal.');
  }

  if (!antwort.ok || inhalt.ok === false) {
    throw new SKFehler(inhalt.fehler || 'unbekannt', inhalt.text || '', inhalt);
  }
  return inhalt;
}

function anhaengen(datei, werte) {
  const teile = new URLSearchParams();
  Object.entries(werte).forEach(([name, wert]) => {
    if (wert !== undefined && wert !== null && wert !== '') teile.set(name, String(wert));
  });
  const text = teile.toString();
  return text ? `${datei}?${text}` : datei;
}

/* --- Echter Motor ----------------------------------------------------------- */

const echt = {
  ladenHolen: (slug) => ruf(anhaengen('shop.php', { slug })),
  karteAnlegen: (slug) => ruf('card.php', { methode: 'POST', daten: { slug } }),
  karteHolen: (token) => ruf(anhaengen('card.php', { token })),
  stempeln: (was) => ruf('stamp.php', { methode: 'POST', daten: was }),
  einloesen: (was) => ruf('redeem.php', { methode: 'POST', daten: was }),

  adminZustand: () => ruf(anhaengen('admin.php', { aktion: 'zustand' })),
  adminEinrichten: (daten) => ruf('admin.php', { methode: 'POST', daten: { aktion: 'einrichten', ...daten } }),
  adminAnmelden: (passwort) => ruf('admin.php', { methode: 'POST', daten: { aktion: 'anmelden', passwort } }),
  adminAbmelden: () => ruf('admin.php', { methode: 'POST', daten: { aktion: 'abmelden' } }),
  adminSpeichern: (daten) => ruf('admin.php', { methode: 'POST', daten: { aktion: 'speichern', ...daten } }),
  adminPasswort: (alt, neu) => ruf('admin.php', { methode: 'POST', daten: { aktion: 'passwort', alt, neu } }),
  adminZahlen: () => ruf(anhaengen('admin.php', { aktion: 'zahlen' })),
  adminLogo: (datei) => {
    const form = new FormData();
    form.set('aktion', 'logo');
    form.set('logo', datei);
    return ruf('admin.php', { methode: 'POST', form });
  },
  adminLogoWeg: () => ruf('admin.php', { methode: 'POST', daten: { aktion: 'logoWeg' } }),
};

/* --- Auswahl ---------------------------------------------------------------- */

let motorVersprechen = null;

function motor() {
  if (!motorVersprechen) {
    motorVersprechen = istDemo
      ? import('./demo.js').then((teil) => teil.motor)
      : Promise.resolve(echt);
  }
  return motorVersprechen;
}

/* Die Aufrufe sind einzeln aufgeschrieben statt automatisch weitergereicht —
   so steht in dieser Datei, was es überhaupt gibt. */

export async function ladenHolen(slug) { return (await motor()).ladenHolen(slug); }
export async function karteAnlegen(slug) { return (await motor()).karteAnlegen(slug); }
export async function karteHolen(token) { return (await motor()).karteHolen(token); }
export async function stempeln(was) { return (await motor()).stempeln(was); }
export async function einloesen(was) { return (await motor()).einloesen(was); }

export async function adminZustand() { return (await motor()).adminZustand(); }
export async function adminEinrichten(daten) { return (await motor()).adminEinrichten(daten); }
export async function adminAnmelden(passwort) { return (await motor()).adminAnmelden(passwort); }
export async function adminAbmelden() { return (await motor()).adminAbmelden(); }
export async function adminSpeichern(daten) { return (await motor()).adminSpeichern(daten); }
export async function adminPasswort(alt, neu) { return (await motor()).adminPasswort(alt, neu); }
export async function adminZahlen() { return (await motor()).adminZahlen(); }
export async function adminLogo(datei) { return (await motor()).adminLogo(datei); }
export async function adminLogoWeg() { return (await motor()).adminLogoWeg(); }
