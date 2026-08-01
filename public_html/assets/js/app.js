/* ==========================================================================
   Kundenseite: Wegführung, Kartenansicht, Stapel, Sichern, Einlösen.

   Es gibt bewusst kein Konto. Die Karte gehört dem Gerät. Alles, was hier
   passiert, hängt an einem Token in der Adresse und im Browserspeicher.
   ========================================================================== */

import { S, f } from './strings.js';
import * as api from './api.js';
import * as speicher from './store.js';
import { karteBauen, karteAuffrischen, qrSetzen } from './card.js';
import { stapelErzeugen } from './wallet.js';
import { qrEinsetzen } from './qr.js';

const suchteil = new URLSearchParams(location.search);
speicher.namensraumDemo(api.istDemo);

const buehne = document.getElementById('buehne');
const meldungsplatz = document.getElementById('meldung');
const aktionsplatz = document.getElementById('aktionen');
const tippplatz = document.getElementById('tipp');
const stirnzahl = document.getElementById('stirnzahl');

let stapel = null;
let aktiverToken = null;
let umfrageUhr = null;
let umfrageRuhe = 0;

/* --- Adressen --------------------------------------------------------------- */

function basisAdresse() {
  const pfad = location.pathname.replace(/index\.html$/, '');
  return location.origin + pfad;
}

/** Der Link, mit dem eine Karte auf einem anderen Gerät wieder aufgeht. */
function linkFuerKarte(token) {
  return api.mitBetrieb(`${basisAdresse()}?c=${encodeURIComponent(token)}`);
}

/** Was im QR-Code der Kundenkarte steht: das nackte Token. */
function qrInhalt(token) {
  return token;
}

/* --- Kleinkram --------------------------------------------------------------- */

function leeren(knoten) {
  while (knoten.firstChild) knoten.removeChild(knoten.firstChild);
}

function meldung(text, art = '') {
  leeren(meldungsplatz);
  if (!text) return;
  const kasten = document.createElement('div');
  kasten.className = `meldung${art ? ' meldung--' + art : ''}`;
  kasten.setAttribute('role', art === 'fehler' ? 'alert' : 'status');
  text.split('\n').forEach((zeile) => {
    const p = document.createElement('p');
    p.textContent = zeile;
    kasten.appendChild(p);
  });
  meldungsplatz.appendChild(kasten);
}

function knopf(text, klasse, beiKlick) {
  const k = document.createElement('button');
  k.type = 'button';
  k.className = `knopf${klasse ? ' ' + klasse : ''}`;
  k.textContent = text;
  k.addEventListener('click', beiKlick);
  return k;
}

/** Server-Antwort in einen Speichereintrag überführen. */
function eintragAus(antwort, token) {
  const { karte, laden } = antwort;
  return {
    token: token || karte.token,
    code: karte.code,
    slug: laden.slug,
    name: laden.name,
    logo: laden.logo,
    farbe: laden.farbe,
    ziel: laden.ziel,
    lohn: laden.lohn,
    kleingedrucktes: laden.kleingedrucktes,
    stempel: karte.stempel,
    status: karte.status,
    eingeloest: karte.eingeloest,
  };
}

/** Aus einem Speichereintrag die Form machen, die card.js erwartet. */
function zustandAus(eintrag) {
  return {
    karte: {
      code: eintrag.code,
      stempel: eintrag.stempel,
      ziel: eintrag.ziel,
      status: eintrag.status,
      eingeloest: eintrag.eingeloest,
    },
    laden: {
      slug: eintrag.slug,
      name: eintrag.name,
      logo: eintrag.logo,
      farbe: eintrag.farbe,
      ziel: eintrag.ziel,
      lohn: eintrag.lohn,
      kleingedrucktes: eintrag.kleingedrucktes,
    },
  };
}

/* --- Ansichten ---------------------------------------------------------------- */

function leerZeigen() {
  leeren(buehne);
  leeren(aktionsplatz);
  stirnzahl.textContent = '';

  const kasten = document.createElement('div');
  kasten.className = 'leer';
  const titel = document.createElement('h1');
  titel.textContent = S.leer.titel;
  const text = document.createElement('p');
  text.textContent = S.leer.text;
  kasten.append(titel, text);

  if (!api.istDemo) {
    const link = document.createElement('a');
    link.className = 'knopf knopf--stumm';
    link.href = '?demo=1';
    link.textContent = S.leer.demoKnopf;
    kasten.appendChild(link);
  }

  buehne.appendChild(kasten);
}

function karteZeigen(token) {
  const eintraege = speicher.alleKarten();
  const eintrag = eintraege.find((e) => e.token === token) || eintraege[0];
  if (!eintrag) {
    leerZeigen();
    return;
  }

  aktiverToken = eintrag.token;
  speicher.karteBenutzt(aktiverToken);
  speicher.zuletztOffenSetzen(aktiverToken);

  leeren(buehne);
  leeren(aktionsplatz);

  const geordnet = [eintrag, ...eintraege.filter((e) => e.token !== eintrag.token)];
  stirnzahl.textContent =
    geordnet.length === 1 ? S.wallet.zahlEins : f(S.wallet.zahl, { n: geordnet.length });

  if (geordnet.length === 1) {
    const karte = karteBauen(zustandAus(eintrag));
    qrSetzen(karte, qrInhalt(eintrag.token));
    buehne.appendChild(karte);
    stapel = null;
  } else {
    stapel = stapelErzeugen({
      eintraege: geordnet,
      kartenBau: (e) => {
        const karte = karteBauen(zustandAus(e));
        qrSetzen(karte, qrInhalt(e.token));
        return karte;
      },
      beiWechsel: (e) => {
        aktiverToken = e.token;
        speicher.karteBenutzt(e.token);
        speicher.zuletztOffenSetzen(e.token);
        aktionenBauen(speicher.karteHolen(e.token) || e);
        umfrageStarten();
      },
    });
    buehne.append(stapel.reiter, stapel.stapel);
  }

  aktionenBauen(eintrag);
  tippPruefen();
  umfrageStarten();
}

function aktionenBauen(eintrag) {
  leeren(aktionsplatz);
  if (!eintrag) return;

  if (eintrag.status === 'bereit') {
    aktionsplatz.appendChild(
      knopf(S.einloesen.knopf, 'knopf--storno', () => einloesenZeigen(eintrag))
    );
  }
  aktionsplatz.appendChild(
    knopf(S.sichern.knopf, eintrag.status === 'bereit' ? 'knopf--stumm' : '', () => sichernZeigen(eintrag))
  );
}

/* --- Karte sichern ------------------------------------------------------------ */

function sichernZeigen(eintrag) {
  const link = linkFuerKarte(eintrag.token);
  const fenster = dialogBauen(S.sichern.titel, S.sichern.text);

  const feld = document.createElement('input');
  feld.className = 'eingabe';
  feld.readOnly = true;
  feld.value = link;
  feld.setAttribute('aria-label', S.sichern.titel);
  feld.addEventListener('focus', () => feld.select());
  fenster.inhalt.appendChild(feld);

  const reihe = document.createElement('div');
  reihe.className = 'aktionen';
  reihe.style.marginTop = 'var(--s4)';

  if (navigator.share) {
    reihe.appendChild(
      knopf(S.sichern.teilen, '', async () => {
        try {
          await navigator.share({ title: S.app.name, text: eintrag.name, url: link });
        } catch (_) {
          /* Abgebrochen ist kein Fehler. */
        }
      })
    );
  }

  reihe.appendChild(
    knopf(S.sichern.kopieren, navigator.share ? 'knopf--stumm' : '', async () => {
      const geklappt = await inZwischenablage(link, feld);
      hinweisImDialog(fenster, geklappt ? S.sichern.kopiertMeldung : S.sichern.kopierenFehlgeschlagen);
    })
  );

  reihe.appendChild(knopf(S.allgemein.schliessen, 'knopf--stumm', () => fenster.zu()));
  fenster.inhalt.appendChild(reihe);
  fenster.auf();
}

async function inZwischenablage(text, ersatzfeld) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch (_) {
    try {
      ersatzfeld.focus();
      ersatzfeld.select();
      return document.execCommand('copy');
    } catch (__) {
      return false;
    }
  }
}

/* --- Einlösen ----------------------------------------------------------------- */

function einloesenZeigen(eintrag) {
  const fenster = dialogBauen(S.einloesen.titel, S.einloesen.text);

  const karte = document.createElement('div');
  karte.className = 'abriss__qr';
  karte.style.cssText = 'width:160px;height:160px;margin:0 auto var(--s4)';
  qrEinsetzen(karte, qrInhalt(eintrag.token), { rand: 2, stufe: 'M' });
  fenster.inhalt.appendChild(karte);

  const code = document.createElement('p');
  code.className = 'code';
  code.style.textAlign = 'center';
  code.style.color = 'var(--karton)';
  code.textContent = eintrag.code;
  fenster.inhalt.appendChild(code);

  const wartet = document.createElement('p');
  wartet.textContent = S.einloesen.wartet;
  wartet.style.textAlign = 'center';
  fenster.inhalt.appendChild(wartet);

  const reihe = document.createElement('div');
  reihe.className = 'aktionen';
  reihe.appendChild(knopf(S.allgemein.schliessen, 'knopf--stumm', () => fenster.zu()));
  fenster.inhalt.appendChild(reihe);

  fenster.auf();
  // Sobald der Laden bestätigt, merkt es die Umfrage — und schließt hier.
  fenster.wurzel.dataset.wartetAuf = eintrag.token;
  umfrageStarten(true);
}

/* --- Dialoge ------------------------------------------------------------------ */

function dialogBauen(titel, text) {
  const wurzel = document.createElement('dialog');
  const kopf = document.createElement('h2');
  kopf.textContent = titel;
  wurzel.appendChild(kopf);
  if (text) {
    const p = document.createElement('p');
    p.textContent = text;
    wurzel.appendChild(p);
  }
  const inhalt = document.createElement('div');
  wurzel.appendChild(inhalt);
  document.body.appendChild(wurzel);

  wurzel.addEventListener('close', () => wurzel.remove());

  return {
    wurzel,
    inhalt,
    auf() {
      if (typeof wurzel.showModal === 'function') wurzel.showModal();
      else wurzel.setAttribute('open', '');
    },
    zu() {
      if (typeof wurzel.close === 'function') wurzel.close();
      else wurzel.remove();
    },
  };
}

function hinweisImDialog(fenster, text) {
  let hinweis = fenster.inhalt.querySelector('.meldung');
  if (!hinweis) {
    hinweis = document.createElement('div');
    hinweis.className = 'meldung';
    hinweis.setAttribute('role', 'status');
    hinweis.style.marginTop = 'var(--s3)';
    fenster.inhalt.appendChild(hinweis);
  }
  hinweis.textContent = text;
}

/* --- Hinweis zum Startbildschirm ----------------------------------------------- */

function laeuftAlsApp() {
  if (window.navigator.standalone === true) return true;
  if (typeof window.matchMedia !== 'function') return false;
  return window.matchMedia('(display-mode: standalone)').matches;
}

function tippPruefen() {
  leeren(tippplatz);
  if (laeuftAlsApp() || speicher.tippGesehen() || api.istDemo) return;
  if (speicher.alleKarten().length === 0) return;

  const apfel = /iPhone|iPad|iPod/i.test(navigator.userAgent);
  const kasten = document.createElement('div');
  kasten.className = 'tipp';
  const text = document.createElement('p');
  text.textContent = apfel ? S.tipp.ios : S.tipp.android;
  const zu = document.createElement('button');
  zu.type = 'button';
  zu.className = 'tipp__zu';
  zu.setAttribute('aria-label', S.tipp.schliessen);
  zu.textContent = '×';
  zu.addEventListener('click', () => {
    speicher.tippWegklicken();
    leeren(tippplatz);
  });
  kasten.append(text, zu);
  tippplatz.appendChild(kasten);
}

/* --- Nachfragen beim Server -----------------------------------------------------
   Während die Karte offen ist, fragt die Seite regelmäßig nach. Genau dafür ist
   das da: an der Theke wird gestempelt, und der Abdruck landet auf dem Handy,
   das schon in der Hand liegt.

   Passiert lange nichts, wird der Abstand größer — das schont Akku und Server. */

const UMFRAGE_SCHNELL = 5000;
const UMFRAGE_LANGSAM = 20000;
const UMFRAGE_GEDULD = 20;

function umfrageStarten(sofort = false) {
  umfrageStoppen();
  umfrageRuhe = 0;
  if (!aktiverToken) return;
  if (sofort) nachfragen();
  umfrageUhr = window.setInterval(nachfragen, UMFRAGE_SCHNELL);
}

function umfrageStoppen() {
  if (umfrageUhr) window.clearInterval(umfrageUhr);
  umfrageUhr = null;
}

function umfrageTempo() {
  const soll = umfrageRuhe >= UMFRAGE_GEDULD ? UMFRAGE_LANGSAM : UMFRAGE_SCHNELL;
  if (umfrageUhr) {
    window.clearInterval(umfrageUhr);
    umfrageUhr = window.setInterval(nachfragen, soll);
  }
}

async function nachfragen() {
  if (!aktiverToken || document.hidden) return;
  const token = aktiverToken;
  const vorher = speicher.karteHolen(token);
  if (!vorher) return;

  let antwort;
  try {
    antwort = await api.karteHolen(token);
  } catch (fehler) {
    if (fehler.schluessel === 'kartefehlt') {
      // Die Karte ist serverseitig weg. Sie hier stehen zu lassen wäre gelogen.
      speicher.karteVergessen(token);
      umfrageStoppen();
      meldung(S.fehler.kartefehlt, 'fehler');
      starten();
    }
    return;
  }

  const neu = eintragAus(antwort, token);
  const geaendert =
    neu.stempel !== vorher.stempel ||
    neu.eingeloest !== vorher.eingeloest ||
    neu.status !== vorher.status ||
    neu.name !== vorher.name ||
    neu.ziel !== vorher.ziel;

  if (!geaendert) {
    umfrageRuhe++;
    if (umfrageRuhe === UMFRAGE_GEDULD) umfrageTempo();
    return;
  }

  umfrageRuhe = 0;
  umfrageTempo();
  speicher.karteAktualisieren(token, neu);

  const eingeloestJetzt = neu.eingeloest > vorher.eingeloest;
  const kartenElement = stapel ? stapel.kartenElement(token) : buehne.querySelector('.karte');

  if (kartenElement) {
    // Ziel oder Name geändert? Dann ist der Aufbau anders — neu bauen.
    if (neu.ziel !== vorher.ziel || neu.name !== vorher.name) {
      karteZeigen(token);
      return;
    }
    karteAuffrischen(kartenElement, zustandAus(neu), {
      ton: speicher.tonAn(),
      animieren: !eingeloestJetzt,
    });
  }

  if (stapel) stapel.reiterAuffrischen(token, neu.stempel, neu.ziel);
  aktionenBauen(neu);

  const wartendes = document.querySelector('dialog[data-wartet-auf]');
  if (eingeloestJetzt) {
    if (wartendes) wartendes.close();
    meldung(S.einloesen.fertig, 'gut');
  } else if (neu.status === 'bereit' && vorher.status !== 'bereit') {
    meldung(S.karte.bereitHinweis, 'gut');
  } else {
    meldung('');
  }
}

/* --- Wegführung ----------------------------------------------------------------- */

async function beitreten(slug) {
  // Wer schon eine Karte dieses Ladens hat, bekommt keine zweite.
  const vorhanden = speicher.alleKarten().find((e) => e.slug === slug);
  if (vorhanden) {
    adresseAufraeumen(vorhanden.token);
    karteZeigen(vorhanden.token);
    return;
  }

  meldung(S.allgemein.laden);
  try {
    const antwort = await api.karteAnlegen(slug);
    const eintrag = eintragAus(antwort, antwort.karte.token);
    speicher.karteMerken(eintrag);
    meldung('');
    adresseAufraeumen(eintrag.token);
    karteZeigen(eintrag.token);
  } catch (fehler) {
    meldung(fehler.text || S.fehler.unbekannt, 'fehler');
    starten(true);
  }
}

async function karteLaden(token) {
  const vorhanden = speicher.karteHolen(token);
  if (vorhanden) {
    adresseAufraeumen(token);
    karteZeigen(token);
    return;
  }

  // Wiederherstellungslink auf einem fremden Gerät.
  meldung(S.allgemein.laden);
  try {
    const antwort = await api.karteHolen(token);
    speicher.karteMerken(eintragAus(antwort, token));
    meldung('');
    adresseAufraeumen(token);
    karteZeigen(token);
  } catch (fehler) {
    meldung(fehler.text || S.fehler.unbekannt, 'fehler');
    starten(true);
  }
}

/** Token aus der sichtbaren Adresse nehmen, aber im Verlauf erreichbar lassen. */
function adresseAufraeumen(token) {
  const ziel = api.mitBetrieb(basisAdresse().replace(location.origin, ''));
  try {
    history.replaceState({ token }, '', ziel);
  } catch (_) {
    /* Ohne History-API bleibt der Link stehen — auch das schadet nicht. */
  }
}

function starten(ohneAdresse = false) {
  const slug = ohneAdresse ? null : suchteil.get('s');
  const token = ohneAdresse ? null : suchteil.get('c');

  if (slug) {
    beitreten(slug);
    return;
  }
  if (token) {
    karteLaden(token);
    return;
  }

  const karten = speicher.alleKarten();
  if (karten.length === 0) {
    leerZeigen();
    return;
  }
  const zuletzt = speicher.zuletztOffen();
  karteZeigen(karten.find((k) => k.token === zuletzt)?.token || karten[0].token);
}

/* --- Demostreifen ---------------------------------------------------------------- */

function demostreifen() {
  if (!api.istDemo) return;
  const streifen = document.getElementById('demostreifen');
  if (!streifen) return;

  const wort = document.createElement('strong');
  wort.textContent = S.demo.wort;
  const text = document.createElement('span');
  text.textContent = S.demo.text;

  const zumLaden = document.createElement('a');
  zumLaden.href = 'business/?demo=1';
  zumLaden.textContent = S.demo.zumLaden;

  const zurueck = document.createElement('button');
  zurueck.type = 'button';
  zurueck.textContent = S.demo.zuruecksetzen;
  zurueck.addEventListener('click', async () => {
    const teil = await import('./demo.js');
    teil.zuruecksetzen();
    location.reload();
  });

  streifen.className = 'demo';
  streifen.append(wort, text, zumLaden, zurueck);
}

/* --- Start ------------------------------------------------------------------------ */

document.addEventListener('visibilitychange', () => {
  if (document.hidden) {
    umfrageStoppen();
  } else if (aktiverToken) {
    umfrageStarten(true);
  }
});

// Service Worker nur im sicheren Kontext — und beim Entwickeln auf localhost.
const sichererOrt =
  location.protocol === 'https:' ||
  location.hostname === 'localhost' ||
  location.hostname === '127.0.0.1';

if ('serviceWorker' in navigator && sichererOrt) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('sw.js').catch(() => {
      /* Ohne Service Worker fehlt nur der Offlinestart. */
    });
  });
}

(async function los() {
  // Im Demobetrieb muss die erfundene Welt stehen, bevor zum ersten Mal in
  // den Speicher geschaut wird — sonst zeigt der erste Aufruf einen
  // Leerzustand, obwohl es Startkarten gibt.
  if (api.istDemo) {
    try {
      const teil = await import('./demo.js');
      teil.vorbereiten();
    } catch (_) {
      /* Ohne Demodaten läuft die Seite als leeres Portemonnaie weiter. */
    }
  }
  demostreifen();
  starten();
})();
