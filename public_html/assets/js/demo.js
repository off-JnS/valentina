/* ==========================================================================
   Demobetrieb (?demo=1).

   Ersetzt den Server vollständig. Es wird nichts an ein Netz geschickt und
   nichts Echtes angefasst: alles liegt unter dem Präfix "skdemo." im
   Browserspeicher und lässt sich mit einem Knopf wieder wegräumen.

   Zwei Abweichungen vom Ernstfall, beide mit Absicht:
   - Der Ladenbereich verlangt kein Passwort. Sonst könnte man die Vorführung
     nicht auf einem Gerät durchspielen.
   - Die Sperre zwischen zwei Stempeln steht auf 5 Sekunden statt 180. Lang
     genug, um die Meldung zu zeigen, kurz genug, um weiterzumachen.
   ========================================================================== */

import { SKFehler } from './api.js';
import { S, f } from './strings.js';

const SCHRANK = 'skdemo.welt';
const KARTENSCHRANK = 'skdemo.karten'; // dasselbe Format wie in store.js

/* --- Streuung ------------------------------------------------------------- */

/** Immer dieselbe Folge — die Demo sieht bei jedem Start gleich aus. */
function folge(start) {
  let x = start;
  return () => {
    x ^= x << 13;
    x >>>= 0;
    x ^= x >> 17;
    x ^= x << 5;
    x >>>= 0;
    return x / 4294967296;
  };
}

/* --- Die erfundene Welt ---------------------------------------------------- */

function saat() {
  const jetzt = Date.now();
  const tag = 86400000;

  const laeden = [
    {
      id: 1,
      slug: 'cafe-morgenrot',
      name: 'Café Morgenrot',
      logo: null,
      farbe: '#4A3E8F',
      ziel: 10,
      lohn: 'Ein Filterkaffee aufs Haus',
      kleingedrucktes: 'Nicht mit anderen Angeboten kombinierbar.',
      sperre: 5,
    },
    {
      id: 2,
      slug: 'baeckerei-sonnfeld',
      name: 'Bäckerei Sonnfeld',
      logo: null,
      farbe: '#7B2740',
      ziel: 8,
      lohn: 'Ein Laib Bauernbrot',
      kleingedrucktes: '',
      sperre: 5,
    },
  ];

  const karten = [
    {
      id: 1, laden_id: 1, token: 'DEMOKARTEMORGENROT', code: 'K7M2QX',
      stempel: 4, eingeloest: 1, angelegt: jetzt - 26 * tag, gestempelt: jetzt - 2 * tag,
    },
    {
      id: 2, laden_id: 2, token: 'DEMOKARTESONNFELD', code: 'R4TB9C',
      stempel: 7, eingeloest: 0, angelegt: jetzt - 12 * tag, gestempelt: jetzt - tag,
    },
  ];

  /* Ein plausibler Monat: unter der Woche mehr, am Wochenende weniger. */
  const wuerfel = folge(20260731);
  const verlauf = [];
  for (let zurueck = 29; zurueck >= 0; zurueck--) {
    const zeit = jetzt - zurueck * tag;
    const wochentag = new Date(zeit).getDay();
    const grundlast = wochentag === 0 ? 2 : wochentag === 6 ? 5 : 9;
    const anzahl = Math.max(0, Math.round(grundlast + (wuerfel() - 0.5) * 6));
    for (let i = 0; i < anzahl; i++) {
      verlauf.push({ laden_id: 1, typ: 'stempel', zeit: zeit - Math.round(wuerfel() * tag) });
    }
    if (wuerfel() > 0.78) {
      verlauf.push({ laden_id: 1, typ: 'eingeloest', zeit });
    }
  }
  for (let i = 0; i < 46; i++) {
    verlauf.push({ laden_id: 1, typ: 'angelegt', zeit: jetzt - Math.round(wuerfel() * 30 * tag) });
  }

  return { laeden, karten, verlauf, naechsteId: 3 };
}

/* --- Ablage ---------------------------------------------------------------- */

let welt = null;

function holen() {
  if (welt) return welt;
  try {
    const roh = window.localStorage.getItem(SCHRANK);
    welt = roh ? JSON.parse(roh) : null;
  } catch (_) {
    welt = null;
  }
  if (!welt || !Array.isArray(welt.laeden)) {
    welt = saat();
    sichern();
    kartenInsPortemonnaie();
  }
  return welt;
}

function sichern() {
  try {
    window.localStorage.setItem(SCHRANK, JSON.stringify(welt));
  } catch (_) {
    /* Voller Speicher: die Demo läuft dann nur für diese Sitzung. */
  }
}

/**
 * Legt die beiden erfundenen Karten so ab, wie store.js sie erwartet — damit
 * die Kundenseite sofort einen Stapel zeigt statt eines Leerzustands.
 */
function kartenInsPortemonnaie() {
  try {
    if (window.localStorage.getItem(KARTENSCHRANK)) return;
    const jetzt = Date.now();
    const eintraege = welt.karten.map((karte, index) => {
      const laden = welt.laeden.find((l) => l.id === karte.laden_id);
      return {
        token: karte.token,
        code: karte.code,
        slug: laden.slug,
        name: laden.name,
        logo: laden.logo,
        farbe: laden.farbe,
        ziel: laden.ziel,
        lohn: laden.lohn,
        kleingedrucktes: laden.kleingedrucktes,
        stempel: karte.stempel,
        status: karte.stempel >= laden.ziel ? 'bereit' : 'offen',
        eingeloest: karte.eingeloest,
        zuletzt: jetzt - index * 1000,
      };
    });
    window.localStorage.setItem(KARTENSCHRANK, JSON.stringify(eintraege));
  } catch (_) {
    /* dann eben ohne Startkarten */
  }
}

/**
 * Legt die erfundene Welt an, bevor die Oberfläche zum ersten Mal in den
 * Speicher schaut. Ohne das stünde beim ersten Aufruf von ?demo=1 ein
 * Leerzustand da, weil die Startkarten erst beim ersten Serveraufruf
 * entstehen würden.
 */
export function vorbereiten() {
  holen();
}

/** Räumt alles weg, was die Demo angelegt hat. */
export function zuruecksetzen() {
  welt = null;
  try {
    Object.keys(window.localStorage)
      .filter((schluessel) => schluessel.startsWith('skdemo.'))
      .forEach((schluessel) => window.localStorage.removeItem(schluessel));
  } catch (_) {
    /* nichts zu tun */
  }
}

/* --- Umformen -------------------------------------------------------------- */

function ladenNachAussen(laden) {
  return {
    slug: laden.slug,
    name: laden.name,
    logo: laden.logo,
    farbe: laden.farbe,
    ziel: laden.ziel,
    lohn: laden.lohn,
    kleingedrucktes: laden.kleingedrucktes,
  };
}

function karteNachAussen(karte, laden, mitToken = false) {
  return {
    token: mitToken ? karte.token : null,
    code: karte.code,
    slug: laden.slug,
    stempel: karte.stempel,
    ziel: laden.ziel,
    status: karte.stempel >= laden.ziel ? 'bereit' : 'offen',
    eingeloest: karte.eingeloest,
    angelegt: Math.round(karte.angelegt / 1000),
  };
}

function ladenZu(karte) {
  return holen().laeden.find((l) => l.id === karte.laden_id);
}

function karteSuchen(was) {
  const w = holen();
  if (was.token) return w.karten.find((k) => k.token === was.token) || null;
  if (was.code) {
    const code = String(was.code).toUpperCase();
    return w.karten.find((k) => k.code === code) || null;
  }
  return null;
}

/** Kurze Verzögerung, damit sich die Demo wie ein Netzaufruf anfühlt. */
function gleich(wert, ms = 90) {
  return new Promise((fertig) => window.setTimeout(() => fertig(wert), ms));
}

/* --- Der Motor -------------------------------------------------------------- */

export const motor = {
  async ladenHolen(slug) {
    const w = holen();
    const laden = slug ? w.laeden.find((l) => l.slug === slug) : w.laeden[0];
    if (!laden) throw new SKFehler('ladenfehlt', S.fehler.ladenfehlt);
    return gleich({ ok: true, laden: ladenNachAussen(laden) });
  },

  async karteAnlegen(slug) {
    const w = holen();
    const laden = slug ? w.laeden.find((l) => l.slug === slug) : w.laeden[0];
    if (!laden) throw new SKFehler('ladenfehlt', S.fehler.ladenfehlt);

    const nummer = w.naechsteId++;
    const karte = {
      id: nummer,
      laden_id: laden.id,
      token: `DEMOKARTE${nummer}${Math.random().toString(36).slice(2, 8).toUpperCase()}`,
      code: Math.random().toString(36).slice(2, 8).toUpperCase(),
      stempel: 0,
      eingeloest: 0,
      angelegt: Date.now(),
      gestempelt: 0,
    };
    w.karten.push(karte);
    w.verlauf.push({ laden_id: laden.id, typ: 'angelegt', zeit: Date.now() });
    sichern();
    return gleich({ ok: true, karte: karteNachAussen(karte, laden, true), laden: ladenNachAussen(laden) });
  },

  async karteHolen(token) {
    const karte = karteSuchen({ token });
    if (!karte) throw new SKFehler('kartefehlt', S.fehler.kartefehlt);
    const laden = ladenZu(karte);
    return gleich({ ok: true, karte: karteNachAussen(karte, laden), laden: ladenNachAussen(laden) }, 40);
  },

  async stempeln(was) {
    const karte = karteSuchen(was);
    if (!karte) throw new SKFehler('codeFalsch', S.fehler.codeFalsch);
    const laden = ladenZu(karte);

    if (karte.stempel >= laden.ziel) {
      throw new SKFehler('schonVoll', S.fehler.schonVoll, { lohn: laden.lohn });
    }

    const jetzt = Date.now();
    const seit = Math.round((jetzt - (karte.gestempelt || 0)) / 1000);
    if (seit < laden.sperre) {
      const rest = laden.sperre - seit;
      throw new SKFehler('sperre', f(S.fehler.sperre, { sek: rest }), { sek: rest });
    }

    karte.stempel += 1;
    karte.gestempelt = jetzt;
    holen().verlauf.push({ laden_id: laden.id, typ: 'stempel', zeit: jetzt });
    sichern();

    return gleich({
      ok: true,
      karte: karteNachAussen(karte, laden),
      laden: ladenNachAussen(laden),
      voll: karte.stempel >= laden.ziel,
    });
  },

  async einloesen(was) {
    const karte = karteSuchen(was);
    if (!karte) throw new SKFehler('codeFalsch', S.fehler.codeFalsch);
    const laden = ladenZu(karte);
    if (karte.stempel < laden.ziel) {
      const fehlt = laden.ziel - karte.stempel;
      throw new SKFehler('nichtVoll', f(S.fehler.nichtVoll, { n: fehlt }), { n: fehlt });
    }
    karte.stempel = 0;
    karte.eingeloest += 1;
    holen().verlauf.push({ laden_id: laden.id, typ: 'eingeloest', zeit: Date.now() });
    sichern();
    return gleich({ ok: true, karte: karteNachAussen(karte, laden), laden: ladenNachAussen(laden) });
  },

  /* --- Ladenbereich ------------------------------------------------------ */

  async adminZustand() {
    const laden = holen().laeden[0];
    return gleich({
      ok: true,
      eingerichtet: true,
      angemeldet: true, // in der Demo ohne Anmeldung, sonst wäre sie nicht vorführbar
      laden: { id: laden.id, ...ladenNachAussen(laden), sperre: laden.sperre, logoDatei: '' },
      pruef: 'demo',
      speicher: 'demo',
      version: 'demo',
    });
  },

  async adminEinrichten() {
    return this.adminZustand();
  },

  async adminAnmelden() {
    return this.adminZustand();
  },

  async adminAbmelden() {
    return gleich({ ok: true });
  },

  async adminSpeichern(daten) {
    const laden = holen().laeden[0];
    Object.assign(laden, {
      name: daten.name || laden.name,
      lohn: daten.lohn ?? laden.lohn,
      kleingedrucktes: daten.kleingedrucktes ?? laden.kleingedrucktes,
      ziel: Number(daten.ziel) || laden.ziel,
      farbe: daten.farbe || laden.farbe,
      sperre: daten.sperre === undefined ? laden.sperre : Number(daten.sperre),
    });
    sichern();
    return gleich({ ok: true, laden: { id: laden.id, ...ladenNachAussen(laden), sperre: laden.sperre } });
  },

  async adminPasswort() {
    return gleich({ ok: true });
  },

  async adminLogo() {
    throw new SKFehler('demo', S.demo.keinLogo);
  },

  async adminLogoWeg() {
    const laden = holen().laeden[0];
    laden.logo = null;
    sichern();
    return gleich({ ok: true, laden: { id: laden.id, ...ladenNachAussen(laden), sperre: laden.sperre } });
  },

  async adminZahlen() {
    const w = holen();
    const laden = w.laeden[0];
    const jetzt = Date.now();
    const seit = jetzt - 30 * 86400000;

    const eimer = new Map();
    let stempel = 0;
    let eingeloest = 0;
    w.verlauf.forEach((eintrag) => {
      if (eintrag.laden_id !== laden.id) return;
      if (eintrag.typ === 'stempel') {
        stempel++;
        if (eintrag.zeit >= seit) {
          const tag = new Date(eintrag.zeit).toISOString().slice(0, 10);
          eimer.set(tag, (eimer.get(tag) || 0) + 1);
        }
      } else if (eintrag.typ === 'eingeloest') {
        eingeloest++;
      }
    });

    const verlauf = [];
    for (let zurueck = 29; zurueck >= 0; zurueck--) {
      const tag = new Date(jetzt - zurueck * 86400000).toISOString().slice(0, 10);
      verlauf.push({ tag, n: eimer.get(tag) || 0 });
    }

    const eigene = w.karten.filter((k) => k.laden_id === laden.id);
    return gleich({
      ok: true,
      zahlen: {
        karten: w.verlauf.filter((e) => e.laden_id === laden.id && e.typ === 'angelegt').length,
        aktiv: eigene.filter((k) => k.stempel > 0 || k.eingeloest > 0).length,
        stempel,
        eingeloest,
        verlauf,
      },
      laden: { id: laden.id, ...ladenNachAussen(laden), sperre: laden.sperre },
    });
  },
};
