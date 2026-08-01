/* ==========================================================================
   Ladenbereich: einrichten, anmelden, stempeln, Zahlen, Plakat.

   Reihenfolge im Kopf des Ladens: erst scannen, dann alles andere. Deshalb
   startet die Ansicht immer beim Scanner, und der Rest liegt hinter Reitern.
   ========================================================================== */

import { S, f } from './strings.js';
import * as api from './api.js';
import * as speicher from './store.js';
import { Sucher } from './scan.js';
import { klang, fehlklang } from './stamp.js';
import { plakatBauen, formatSetzen } from './poster.js';

speicher.namensraumDemo(api.istDemo);

const kopf = document.getElementById('ladenkopf');
const reiterreihe = document.getElementById('reiterreihe');
const tafel = document.getElementById('tafel');
const druckbogen = document.getElementById('druckbogen');

let zustand = { laden: null, eingerichtet: false, angemeldet: false };
let sucher = null;
let plakatFormat = 'A5';

/* Die acht Stempelfarben. Alle geprüft: mindestens 4,5:1 auf Karton, damit
   der Ladenname auf der Karte in jeder Wahl lesbar bleibt. */
const FARBEN = [
  ['#4A3E8F', 'Veilchen'],
  ['#23457E', 'Tinte'],
  ['#1F5563', 'Petrol'],
  ['#2F5D46', 'Tanne'],
  ['#7B2740', 'Bordeaux'],
  ['#A32B2B', 'Karmin'],
  ['#8A4A1E', 'Rost'],
  ['#33383B', 'Graphit'],
];

/* --- Werkzeug ---------------------------------------------------------------- */

function el(tag, klasse, text) {
  const knoten = document.createElement(tag);
  if (klasse) knoten.className = klasse;
  if (text !== undefined) knoten.textContent = text;
  return knoten;
}

function leeren(knoten) {
  while (knoten.firstChild) knoten.removeChild(knoten.firstChild);
}

function tat(text, klasse, beiKlick) {
  const knopf = el('button', `tat${klasse ? ' ' + klasse : ''}`, text);
  knopf.type = 'button';
  knopf.addEventListener('click', beiKlick);
  return knopf;
}

function zeile(beschriftung, feld, hinweis) {
  const halter = el('div', 'zeile');
  const etikett = el('label', null, beschriftung);
  etikett.htmlFor = feld.id;
  halter.append(etikett, feld);
  if (hinweis) halter.appendChild(el('p', 'hinweis', hinweis));
  return halter;
}

function eingabe(id, art = 'text', wert = '') {
  const feld = document.createElement(art === 'textarea' ? 'textarea' : 'input');
  feld.id = id;
  if (art !== 'textarea') feld.type = art;
  feld.value = wert ?? '';
  return feld;
}

function notiz(text, art = '') {
  const kasten = el('div', `notiz${art ? ' notiz--' + art : ''}`);
  kasten.setAttribute('role', art === 'fehler' ? 'alert' : 'status');
  kasten.textContent = text;
  return kasten;
}

function notizZeigen(text, art) {
  const alt = tafel.querySelector('.notiz');
  if (alt) alt.remove();
  if (!text) return;
  const neu = notiz(text, art);
  tafel.insertBefore(neu, tafel.firstChild);
  neu.scrollIntoView({ block: 'nearest' });
}

function farbeAnwenden() {
  document.documentElement.style.setProperty(
    '--tinte-live',
    zustand.laden?.farbe || '#4A3E8F'
  );
}

function basisAdresse() {
  // /business/ liegt eine Ebene unter der Kundenseite.
  const pfad = location.pathname.replace(/business\/(index\.html)?$/, '');
  return location.origin + pfad;
}

/* --- Rahmen ------------------------------------------------------------------- */

const REITER = [
  ['stempeln', S.laden.tabStempeln],
  ['uebersicht', S.laden.tabUebersicht],
  ['laden', S.laden.tabLaden],
  ['plakat', S.laden.tabPlakat],
];

let offenerReiter = 'stempeln';

function rahmenZeichnen() {
  leeren(kopf);
  leeren(reiterreihe);

  if (!zustand.angemeldet) {
    kopf.hidden = true;
    reiterreihe.hidden = true;
    return;
  }

  kopf.hidden = false;
  reiterreihe.hidden = false;

  if (zustand.laden?.logo) {
    const bild = el('img', 'ladenkopf__zeichen');
    bild.src = zustand.laden.logo;
    bild.alt = '';
    kopf.appendChild(bild);
  }
  kopf.appendChild(el('h1', 'ladenkopf__name', zustand.laden?.name || S.app.name));

  const ton = el('button', 'abmelden', speicher.tonAn() ? S.laden.tonAn : S.laden.tonAus);
  ton.type = 'button';
  ton.setAttribute('aria-pressed', String(speicher.tonAn()));
  ton.addEventListener('click', () => {
    speicher.tonSetzen(!speicher.tonAn());
    ton.textContent = speicher.tonAn() ? S.laden.tonAn : S.laden.tonAus;
    ton.setAttribute('aria-pressed', String(speicher.tonAn()));
    if (speicher.tonAn()) klang();
  });
  kopf.appendChild(ton);

  const raus = el('button', 'abmelden', S.laden.abmelden);
  raus.type = 'button';
  raus.addEventListener('click', abmelden);
  kopf.appendChild(raus);

  reiterreihe.setAttribute('role', 'tablist');
  REITER.forEach(([schluessel, beschriftung]) => {
    const knopf = el('button', null, beschriftung);
    knopf.type = 'button';
    knopf.setAttribute('role', 'tab');
    knopf.setAttribute('aria-selected', String(schluessel === offenerReiter));
    knopf.addEventListener('click', () => reiterOeffnen(schluessel));
    reiterreihe.appendChild(knopf);
  });
}

function reiterOeffnen(schluessel) {
  offenerReiter = schluessel;
  scannerBeenden();
  rahmenZeichnen();
  if (schluessel === 'stempeln') stempelnZeigen();
  else if (schluessel === 'uebersicht') uebersichtZeigen();
  else if (schluessel === 'laden') einstellungenZeigen();
  else if (schluessel === 'plakat') plakatZeigen();
}

/* --- Einrichten ---------------------------------------------------------------- */

function einrichtenZeigen() {
  leeren(tafel);
  tafel.appendChild(el('h2', null, S.laden.einrichtenTitel));
  tafel.appendChild(el('p', 'unter', S.laden.einrichtenText));

  const felder = formularFelder({
    name: '',
    ziel: 10,
    lohn: '',
    kleingedrucktes: '',
    farbe: '#4A3E8F',
    sperre: 180,
  });
  // Das Feld für die Sperre steckt im selben Kasten wie das Ziel und hat
  // deshalb keinen eigenen Knoten.
  felder.forEach((teil) => {
    if (teil.knoten) tafel.appendChild(teil.knoten);
  });

  tafel.appendChild(el('h2', null, S.laden.passwortSetzen));
  tafel.appendChild(el('p', 'unter', S.laden.passwortSetzenText));

  const pass = eingabe('passwort', 'password');
  pass.autocomplete = 'new-password';
  tafel.appendChild(zeile(S.laden.passwort, pass));

  const knopf = tat(S.allgemein.weiter, 'tat--breit', async () => {
    const daten = werteLesen(felder);
    if (!daten.name) return notizZeigen(S.fehler.pflichtfeld, 'fehler');
    if (pass.value.length < 8) return notizZeigen(S.fehler.passwortKurz, 'fehler');

    knopf.disabled = true;
    try {
      const antwort = await api.adminEinrichten({ ...daten, passwort: pass.value });
      zustand.laden = antwort.laden;
      zustand.eingerichtet = true;
      zustand.angemeldet = true;
      farbeAnwenden();
      reiterOeffnen('stempeln');
    } catch (fehler) {
      notizZeigen(fehler.text || S.fehler.unbekannt, 'fehler');
    } finally {
      knopf.disabled = false;
    }
  });
  tafel.appendChild(knopf);
}

/* --- Anmelden ------------------------------------------------------------------ */

function anmeldenZeigen() {
  leeren(tafel);
  tafel.appendChild(el('h2', null, S.laden.anmeldenTitel));
  tafel.appendChild(el('p', 'unter', S.laden.anmeldenText));

  const form = document.createElement('form');
  const pass = eingabe('passwort', 'password');
  pass.autocomplete = 'current-password';
  form.appendChild(zeile(S.laden.passwort, pass));

  const knopf = tat(S.laden.anmelden, 'tat--breit', () => form.requestSubmit());
  knopf.type = 'submit';
  form.appendChild(knopf);

  form.addEventListener('submit', async (ereignis) => {
    ereignis.preventDefault();
    knopf.disabled = true;
    try {
      const antwort = await api.adminAnmelden(pass.value);
      zustand.laden = antwort.laden;
      zustand.angemeldet = true;
      farbeAnwenden();
      reiterOeffnen('stempeln');
    } catch (fehler) {
      notizZeigen(fehler.text || S.fehler.unbekannt, 'fehler');
      pass.value = '';
      pass.focus();
    } finally {
      knopf.disabled = false;
    }
  });

  tafel.appendChild(form);
  window.setTimeout(() => pass.focus(), 50);
}

async function abmelden() {
  scannerBeenden();
  try {
    await api.adminAbmelden();
  } catch (_) {
    /* Auch ohne Antwort ist die Sitzung hier zu Ende. */
  }
  zustand.angemeldet = false;
  zustand.laden = null;
  rahmenZeichnen();
  anmeldenZeigen();
}

/* --- Stempeln ------------------------------------------------------------------- */

function stempelnZeigen() {
  leeren(tafel);
  tafel.appendChild(el('h2', null, S.laden.scannenTitel));

  const sucherKasten = el('div', 'sucher');
  const video = document.createElement('video');
  video.setAttribute('playsinline', '');
  video.muted = true;
  sucherKasten.appendChild(video);
  sucherKasten.appendChild(el('div', 'sucher__rahmen'));
  const sucherText = el('p', 'sucher__text', S.laden.kameraStartet);
  sucherKasten.appendChild(sucherText);
  tafel.appendChild(sucherKasten);

  const eingabefeld = document.createElement('input');
  eingabefeld.type = 'text';
  eingabefeld.id = 'kurzcode';
  eingabefeld.placeholder = S.laden.codePlatzhalter;
  eingabefeld.maxLength = 8;
  eingabefeld.autocomplete = 'off';
  eingabefeld.autocapitalize = 'characters';
  eingabefeld.spellcheck = false;
  eingabefeld.inputMode = 'text';
  eingabefeld.setAttribute('aria-label', S.laden.codeTitel);

  const handreihe = el('div', 'handeingabe');
  const senden = tat(S.laden.stempelnKnopf, null, () => {
    const code = eingabefeld.value.trim();
    if (code) {
      stempelnVersuchen({ code });
      eingabefeld.value = '';
    }
  });
  handreihe.append(eingabefeld, senden);

  const gruppe = el('div', 'zeile');
  gruppe.appendChild(el('p', 'beschriftung', S.laden.codeTitel));
  gruppe.appendChild(handreihe);
  gruppe.appendChild(el('p', 'hinweis', S.laden.codeHinweis));
  tafel.appendChild(gruppe);

  eingabefeld.addEventListener('keydown', (ereignis) => {
    if (ereignis.key === 'Enter') senden.click();
  });

  scannerStarten(video, sucherText, sucherKasten);
}

async function scannerStarten(video, textknoten, kasten) {
  if (!Sucher.kameraMoeglich()) {
    textknoten.textContent = S.laden.kameraFehlt;
    return;
  }
  sucher = new Sucher(video, {
    beiCode: (was) => stempelnVersuchen(was),
    beiFehler: (art) => {
      textknoten.textContent =
        art === 'verweigert' ? S.fehler.kameraVerweigert : S.laden.kameraFehlt;
      kasten.style.aspectRatio = 'auto';
      kasten.style.minHeight = '96px';
    },
  });
  const lief = await sucher.starten();
  if (lief) textknoten.textContent = S.laden.kameraHinweis;
}

function scannerBeenden() {
  if (sucher) {
    sucher.stoppen();
    sucher = null;
  }
}

let amArbeiten = false;

async function stempelnVersuchen(was) {
  if (amArbeiten) return;
  amArbeiten = true;
  try {
    const antwort = await api.stempeln(was);
    ruettel([18, 30, 14]);
    if (speicher.tonAn()) klang();
    if (antwort.voll) {
      echoZeigen({
        art: 'voll',
        wort: S.laden.erfolgVollTitel,
        stand: f(S.laden.erfolgStand, {
          n: antwort.karte.stempel,
          m: antwort.karte.ziel,
        }),
        zeile: f(S.laden.erfolgVoll, { lohn: antwort.laden.lohn || '—' }),
        was,
      });
    } else {
      echoZeigen({
        art: 'gut',
        wort: S.laden.erfolgTitel,
        stand: f(S.laden.erfolgStand, {
          n: antwort.karte.stempel,
          m: antwort.karte.ziel,
        }),
        selbstZu: true,
      });
    }
  } catch (fehler) {
    ruettel([60, 40, 60]);
    if (speicher.tonAn()) fehlklang();
    if (fehler.schluessel === 'schonVoll') {
      echoZeigen({
        art: 'voll',
        wort: S.laden.erfolgVollTitel,
        zeile: f(S.laden.erfolgVoll, { lohn: fehler.zusatz?.lohn || '—' }),
        was,
      });
    } else if (fehler.schluessel === 'abgemeldet') {
      zustand.angemeldet = false;
      scannerBeenden();
      rahmenZeichnen();
      anmeldenZeigen();
      notizZeigen(fehler.text, 'fehler');
    } else {
      echoZeigen({ art: 'fehler', wort: S.laden.fehlerTitel, zeile: fehler.text || S.fehler.unbekannt });
    }
  } finally {
    amArbeiten = false;
  }
}

async function einloesenVersuchen(was) {
  try {
    await api.einloesen(was);
    ruettel([18, 30, 14]);
    if (speicher.tonAn()) klang();
    echoZeigen({
      art: 'eingeloest',
      wort: S.laden.erfolgEingeloest,
      zeile: S.laden.erfolgEingeloestZeile,
      selbstZu: true,
    });
  } catch (fehler) {
    if (speicher.tonAn()) fehlklang();
    echoZeigen({ art: 'fehler', wort: S.laden.fehlerTitel, zeile: fehler.text || S.fehler.unbekannt });
  }
}

function ruettel(muster) {
  if (
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  ) {
    return;
  }
  if (typeof navigator.vibrate === 'function') {
    try {
      navigator.vibrate(muster);
    } catch (_) {
      /* egal */
    }
  }
}

/* --- Vollbild-Rückmeldung -------------------------------------------------------- */

let echoUhr = null;
let echoHerkunft = null;

function echoZeigen({ art, wort, stand, zeile: text, was, selbstZu }) {
  echoSchliessen();
  // Wohin der Finger danach zurück soll: meistens ins Codefeld, damit die
  // nächste Karte ohne Umweg drankommt.
  echoHerkunft = document.activeElement;

  const schirm = el('div', `echo${art === 'eingeloest' ? ' echo--eingeloest' : ''}${art === 'fehler' ? ' echo--fehler' : ''}`);
  schirm.id = 'echo';
  schirm.setAttribute('role', 'alertdialog');
  schirm.setAttribute('aria-live', 'assertive');
  schirm.setAttribute('aria-label', wort);
  schirm.tabIndex = -1;

  schirm.appendChild(el('p', 'echo__wort', wort));
  if (stand) schirm.appendChild(el('p', 'echo__stand', stand));
  if (text) schirm.appendChild(el('p', 'echo__zeile', text));

  if (art === 'voll' && was) {
    schirm.appendChild(
      tat(S.laden.einloesenKnopf, null, () => {
        echoSchliessen();
        einloesenVersuchen(was);
      })
    );
    schirm.appendChild(tat(S.laden.erfolgSpaeter, 'tat--stumm', echoSchliessen));
  } else {
    schirm.appendChild(tat(S.laden.erfolgWeiter, null, echoSchliessen));
  }

  document.body.appendChild(schirm);
  schirm.focus();

  if (selbstZu) {
    echoUhr = window.setTimeout(echoSchliessen, 2200);
  }
}

function echoSchliessen() {
  if (echoUhr) window.clearTimeout(echoUhr);
  echoUhr = null;
  const schirm = document.getElementById('echo');
  if (!schirm) return;
  schirm.remove();
  if (echoHerkunft && document.contains(echoHerkunft)) {
    echoHerkunft.focus();
  } else {
    document.getElementById('kurzcode')?.focus();
  }
  echoHerkunft = null;
}

document.addEventListener('keydown', (ereignis) => {
  if (ereignis.key === 'Escape') echoSchliessen();
});

/* --- Übersicht -------------------------------------------------------------------- */

async function uebersichtZeigen() {
  leeren(tafel);
  tafel.appendChild(el('h2', null, S.laden.uebersichtTitel));
  const platz = el('div');
  platz.appendChild(el('p', 'unter', S.allgemein.laden));
  tafel.appendChild(platz);

  let antwort;
  try {
    antwort = await api.adminZahlen();
  } catch (fehler) {
    leeren(platz);
    platz.appendChild(notiz(fehler.text || S.fehler.unbekannt, 'fehler'));
    return;
  }

  const z = antwort.zahlen;
  leeren(platz);

  const kacheln = el('div', 'kacheln');
  [
    [z.aktiv, S.laden.aktiveKarten],
    [z.stempel, S.laden.stempelGegeben],
    [z.eingeloest, S.laden.lohnEingeloest],
    [z.karten, S.laden.kartenAusgegeben],
  ].forEach(([wert, beschriftung]) => {
    const kachel = el('div', 'kachel');
    kachel.appendChild(el('b', null, String(wert)));
    kachel.appendChild(el('span', null, beschriftung));
    kacheln.appendChild(kachel);
  });
  platz.appendChild(kacheln);

  platz.appendChild(el('p', 'beschriftung', S.laden.letzte30));
  const hoechst = Math.max(1, ...z.verlauf.map((t) => t.n));
  if (z.verlauf.every((t) => t.n === 0)) {
    platz.appendChild(el('p', 'unter', S.laden.keineDaten));
  } else {
    platz.appendChild(balkenBauen(z.verlauf, hoechst));
  }
}

/** Balken von Hand als SVG. Kein Diagrammpaket, keine 200 KB dafür. */
function balkenBauen(verlauf, hoechst) {
  const NS = 'http://www.w3.org/2000/svg';
  const breite = 300;
  const hoehe = 100;
  const boden = hoehe - 14;
  const spalte = breite / verlauf.length;

  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('class', 'balkenfeld');
  svg.setAttribute('viewBox', `0 0 ${breite} ${hoehe}`);
  svg.setAttribute('role', 'img');
  svg.setAttribute(
    'aria-label',
    `${S.laden.letzte30}: ${verlauf.map((t) => t.n).join(', ')}`
  );

  const grund = document.createElementNS(NS, 'line');
  grund.setAttribute('x1', '0');
  grund.setAttribute('x2', String(breite));
  grund.setAttribute('y1', String(boden));
  grund.setAttribute('y2', String(boden));
  svg.appendChild(grund);

  verlauf.forEach((tag, index) => {
    if (tag.n === 0) return;
    const h = Math.max(1.5, (tag.n / hoechst) * (boden - 6));
    const stab = document.createElementNS(NS, 'rect');
    stab.setAttribute('x', String(index * spalte + spalte * 0.18));
    stab.setAttribute('y', String(boden - h));
    stab.setAttribute('width', String(spalte * 0.64));
    stab.setAttribute('height', String(h));
    svg.appendChild(stab);
  });

  [0, verlauf.length - 1].forEach((index, i) => {
    const beschriftung = document.createElementNS(NS, 'text');
    beschriftung.setAttribute('x', String(i === 0 ? 0 : breite));
    beschriftung.setAttribute('y', String(hoehe - 2));
    beschriftung.setAttribute('text-anchor', i === 0 ? 'start' : 'end');
    const [, monat, tag] = verlauf[index].tag.split('-');
    beschriftung.textContent = `${tag}.${monat}.`;
    svg.appendChild(beschriftung);
  });

  const spitze = document.createElementNS(NS, 'text');
  spitze.setAttribute('x', '0');
  spitze.setAttribute('y', '9');
  spitze.textContent = `max ${hoechst}`;
  svg.appendChild(spitze);

  return svg;
}

/* --- Einstellungen ----------------------------------------------------------------- */

function formularFelder(werte) {
  const name = eingabe('name', 'text', werte.name);
  name.placeholder = S.laden.namePlatzhalter;
  name.maxLength = 60;

  const ziel = eingabe('ziel', 'number', String(werte.ziel));
  ziel.min = '2';
  ziel.max = '40';
  ziel.inputMode = 'numeric';

  const lohn = eingabe('lohn', 'text', werte.lohn);
  lohn.placeholder = S.laden.lohnPlatzhalter;
  lohn.maxLength = 120;

  const klein = eingabe('kleingedrucktes', 'textarea', werte.kleingedrucktes);
  klein.placeholder = S.laden.kleingedrucktesPlatzhalter;
  klein.maxLength = 240;

  const sperre = eingabe('sperre', 'number', String(werte.sperre));
  sperre.min = '0';
  sperre.max = '3600';
  sperre.inputMode = 'numeric';

  /* Farbwahl */
  const farbkasten = el('div', 'farbwahl');
  FARBEN.forEach(([wert, beschriftung]) => {
    const etikett = document.createElement('label');
    etikett.style.background = wert;
    etikett.title = beschriftung;
    const punkt = document.createElement('input');
    punkt.type = 'radio';
    punkt.name = 'farbe';
    punkt.value = wert;
    punkt.checked = wert.toUpperCase() === String(werte.farbe).toUpperCase();
    const flaeche = document.createElement('span');
    flaeche.className = 'farbwahl__flaeche';
    flaeche.style.background = wert;
    const versteckt = el('span', 'nur-vorlesen', beschriftung);
    etikett.append(punkt, flaeche, versteckt);
    farbkasten.appendChild(etikett);
  });
  const farbgruppe = el('div', 'zeile');
  farbgruppe.appendChild(el('p', 'beschriftung', S.laden.farbe));
  farbgruppe.appendChild(farbkasten);

  const paar = el('div', 'paar');
  paar.append(zeile(S.laden.ziel, ziel), zeile(S.laden.sperre, sperre, S.laden.sperreHinweis));

  return [
    { schluessel: 'name', feld: name, knoten: zeile(S.laden.name, name) },
    { schluessel: 'lohn', feld: lohn, knoten: zeile(S.laden.lohn, lohn) },
    { schluessel: 'ziel', feld: ziel, knoten: paar },
    { schluessel: 'sperre', feld: sperre, knoten: null },
    { schluessel: 'kleingedrucktes', feld: klein, knoten: zeile(S.laden.kleingedrucktes, klein) },
    { schluessel: 'farbe', feld: farbkasten, knoten: farbgruppe },
  ].filter((teil) => teil.knoten !== null || teil.schluessel === 'sperre');
}

function werteLesen(felder) {
  const daten = {};
  felder.forEach((teil) => {
    if (teil.schluessel === 'farbe') {
      const gewaehlt = teil.feld.querySelector('input:checked');
      daten.farbe = gewaehlt ? gewaehlt.value : '#4A3E8F';
    } else {
      daten[teil.schluessel] = teil.feld.value.trim();
    }
  });
  return daten;
}

function einstellungenZeigen() {
  leeren(tafel);
  tafel.appendChild(el('h2', null, S.laden.einrichtenTitel));
  tafel.appendChild(el('p', 'unter', S.laden.einrichtenText));

  const felder = formularFelder(zustand.laden);
  felder.forEach((teil) => {
    if (teil.knoten) tafel.appendChild(teil.knoten);
  });

  /* Logo */
  const logogruppe = el('div', 'zeile');
  logogruppe.appendChild(el('p', 'beschriftung', S.laden.logo));
  const logoreihe = el('div', 'tatreihe');
  logoreihe.style.marginTop = '0';

  const dateifeld = document.createElement('input');
  dateifeld.type = 'file';
  dateifeld.accept = 'image/png,image/jpeg,image/webp';
  dateifeld.id = 'logo';
  dateifeld.style.maxWidth = '100%';
  logogruppe.appendChild(dateifeld);

  if (zustand.laden?.logo) {
    const bild = document.createElement('img');
    bild.src = zustand.laden.logo;
    bild.alt = '';
    bild.width = 48;
    bild.height = 48;
    bild.style.cssText = 'width:48px;height:48px;object-fit:contain';
    logoreihe.appendChild(bild);
    logoreihe.appendChild(
      tat(S.laden.logoEntfernen, 'tat--stumm', async () => {
        try {
          const antwort = await api.adminLogoWeg();
          zustand.laden = antwort.laden;
          einstellungenZeigen();
        } catch (fehler) {
          notizZeigen(fehler.text || S.fehler.unbekannt, 'fehler');
        }
      })
    );
  }
  logogruppe.appendChild(el('p', 'hinweis', S.laden.logoHinweis));
  if (logoreihe.childNodes.length) logogruppe.appendChild(logoreihe);
  tafel.appendChild(logogruppe);

  dateifeld.addEventListener('change', async () => {
    const datei = dateifeld.files?.[0];
    if (!datei) return;
    if (datei.size > 1048576) return notizZeigen(S.fehler.logoZuGross, 'fehler');
    try {
      const antwort = await api.adminLogo(datei);
      zustand.laden = antwort.laden;
      einstellungenZeigen();
      notizZeigen(S.laden.einstellungenGespeichert, 'gut');
    } catch (fehler) {
      notizZeigen(fehler.text || S.fehler.unbekannt, 'fehler');
    }
  });

  const speichern = tat(S.allgemein.speichern, 'tat--breit', async () => {
    const daten = werteLesen(felder);
    if (!daten.name) return notizZeigen(S.fehler.pflichtfeld, 'fehler');
    speichern.disabled = true;
    try {
      const antwort = await api.adminSpeichern(daten);
      zustand.laden = antwort.laden;
      farbeAnwenden();
      rahmenZeichnen();
      notizZeigen(S.laden.einstellungenGespeichert, 'gut');
    } catch (fehler) {
      notizZeigen(fehler.text || S.fehler.unbekannt, 'fehler');
    } finally {
      speichern.disabled = false;
    }
  });
  tafel.appendChild(speichern);

  /* Passwort ändern */
  tafel.appendChild(el('h2', null, S.laden.passwortAendern));
  const alt = eingabe('alt', 'password');
  alt.autocomplete = 'current-password';
  const neu = eingabe('neu', 'password');
  neu.autocomplete = 'new-password';
  tafel.append(zeile(S.laden.passwortAlt, alt), zeile(S.laden.passwortNeu, neu));
  tafel.appendChild(
    tat(S.laden.passwortAendern, 'tat--stumm', async () => {
      if (neu.value.length < 8) return notizZeigen(S.fehler.passwortKurz, 'fehler');
      try {
        await api.adminPasswort(alt.value, neu.value);
        alt.value = '';
        neu.value = '';
        notizZeigen(S.laden.passwortGeaendert, 'gut');
      } catch (fehler) {
        notizZeigen(fehler.text || S.fehler.unbekannt, 'fehler');
      }
    })
  );
}

/* --- Plakat -------------------------------------------------------------------------- */

function plakatZeigen() {
  leeren(tafel);
  leeren(druckbogen);
  tafel.appendChild(el('h2', null, S.laden.plakatTitel));
  tafel.appendChild(el('p', 'unter', S.laden.plakatText));

  const wahl = el('div', 'plakatwahl');
  ['A5', 'A4'].forEach((format) => {
    const knopf = tat(format === 'A5' ? S.laden.plakatA5 : S.laden.plakatA4, 'tat--stumm', () => {
      plakatFormat = format;
      plakatZeigen();
    });
    knopf.setAttribute('aria-pressed', String(plakatFormat === format));
    wahl.appendChild(knopf);
  });
  tafel.appendChild(wahl);

  const adresse = `${basisAdresse()}?s=${encodeURIComponent(zustand.laden.slug)}`;
  const blatt = plakatBauen(zustand.laden, api.mitBetrieb(adresse), plakatFormat);

  const vorschau = el('div', 'vorschau');
  vorschau.appendChild(blatt);
  // Der Bogen wird in Millimetern gesetzt; für die Vorschau nur skaliert.
  const zoom = plakatFormat === 'A5' ? 0.62 : 0.44;
  vorschau.style.setProperty('--vorschau-zoom', String(zoom));
  vorschau.style.height = `calc(${plakatFormat === 'A5' ? '210mm' : '297mm'} * ${zoom} + 2rem)`;
  tafel.appendChild(vorschau);

  tafel.appendChild(
    tat(S.laden.plakatDrucken, 'tat--breit', () => {
      leeren(druckbogen);
      druckbogen.appendChild(plakatBauen(zustand.laden, api.mitBetrieb(adresse), plakatFormat));
      druckbogen.hidden = false;
      formatSetzen(plakatFormat);
      window.print();
    })
  );
}

/* --- Demostreifen --------------------------------------------------------------------- */

function demostreifen() {
  if (!api.istDemo) return;
  const streifen = document.getElementById('demostreifen');
  if (!streifen) return;
  streifen.className = 'demo';

  const wort = el('strong', null, S.demo.wort);
  const text = el('span', null, S.demo.text);
  const zurKunde = document.createElement('a');
  zurKunde.href = '../?demo=1';
  zurKunde.textContent = S.demo.zurKunde;

  const zurueck = el('button', null, S.demo.zuruecksetzen);
  zurueck.type = 'button';
  zurueck.addEventListener('click', async () => {
    const teil = await import('./demo.js');
    teil.zuruecksetzen();
    location.reload();
  });

  streifen.append(wort, text, zurKunde, zurueck);
}

/* --- Start ------------------------------------------------------------------------------ */

window.addEventListener('pagehide', scannerBeenden);
document.addEventListener('visibilitychange', () => {
  if (document.hidden) scannerBeenden();
});

(async function los() {
  demostreifen();
  leeren(tafel);
  tafel.appendChild(el('p', 'unter', S.allgemein.laden));

  try {
    const antwort = await api.adminZustand();
    zustand = {
      laden: antwort.laden,
      eingerichtet: antwort.eingerichtet,
      angemeldet: antwort.angemeldet,
    };
  } catch (fehler) {
    leeren(tafel);
    tafel.appendChild(notiz(fehler.text || S.fehler.netz, 'fehler'));
    return;
  }

  farbeAnwenden();
  rahmenZeichnen();

  if (!zustand.eingerichtet) einrichtenZeigen();
  else if (!zustand.angemeldet) anmeldenZeigen();
  else reiterOeffnen('stempeln');
})();
