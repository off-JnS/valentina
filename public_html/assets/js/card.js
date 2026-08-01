/* ==========================================================================
   Die Karte als Bauteil.

   Wird von der Kundenseite und vom Ladenbereich benutzt (dort im Plakat und
   in der Erfolgsmeldung), deshalb kennt diese Datei nichts von Routen oder
   Speicher — sie bekommt Daten und gibt ein Element zurück.
   ========================================================================== */

import { S, f } from './strings.js';
import { abdruckSvg, monogramm, filterEinhaengen, landen } from './stamp.js';
import { qrEinsetzen } from './qr.js';

/**
 * Wie viele Stempel nebeneinander? Teiler bevorzugt, damit die letzte Reihe
 * nicht angebrochen ist.
 */
export function spaltenFuer(ziel) {
  for (const kandidat of [5, 4, 3, 6, 2]) {
    if (ziel % kandidat === 0 && ziel / kandidat <= 8) return kandidat;
  }
  return Math.min(5, Math.max(2, ziel));
}

function el(tag, klasse, text) {
  const knoten = document.createElement(tag);
  if (klasse) knoten.className = klasse;
  if (text !== undefined) knoten.textContent = text;
  return knoten;
}

/**
 * Baut eine vollständige Karte.
 * @param {{karte: object, laden: object}} zustand
 * @param {{knappe?: boolean}} wie  knappe = ohne Abrisskante (fürs Plakat)
 */
export function karteBauen(zustand, wie = {}) {
  filterEinhaengen();

  const { karte, laden } = zustand;
  const wurzel = el('article', 'karte');
  wurzel.dataset.status = karte.status || 'offen';
  wurzel.style.setProperty('--tinte-live', laden.farbe || '#4A3E8F');

  /* Kopf */
  const blatt = el('div', 'karte__blatt');
  const kopf = el('header', 'karte__kopf');

  if (laden.logo) {
    const bild = el('img', 'karte__logo');
    bild.src = laden.logo;
    bild.alt = '';
    bild.width = 40;
    bild.height = 40;
    kopf.appendChild(bild);
  }

  const titel = el('div', 'karte__titel');
  const name = el('h1', 'karte__name');
  name.dataset.text = laden.name;
  name.appendChild(el('span', null, laden.name));
  titel.appendChild(name);
  titel.appendChild(el('p', 'karte__zeile', `${S.karte.zeile} · ${laden.ziel} ${S.karte.standWort}`));
  kopf.appendChild(titel);
  blatt.appendChild(kopf);

  /* Stempelfeld */
  const feld = el('ul', 'karte__feld');
  feld.style.setProperty('--spalten', String(spaltenFuer(laden.ziel)));
  feld.setAttribute('role', 'list');
  for (let i = 1; i <= laden.ziel; i++) {
    feld.appendChild(feldBauen(i, karte, laden));
  }
  blatt.appendChild(feld);

  /* Belohnung */
  const lohn = el('div', 'karte__lohn');
  lohn.appendChild(el('p', 'etikett', S.karte.lohnEtikett));
  lohn.appendChild(el('p', 'karte__lohn-text', laden.lohn || '—'));
  blatt.appendChild(lohn);

  const stand = el('div', 'karte__stand');
  stand.setAttribute('aria-live', 'polite');
  stand.appendChild(el('b', null, String(karte.stempel)));
  stand.appendChild(el('span', null, `${S.karte.standTrenner} ${laden.ziel} ${S.karte.standWort}`));
  blatt.appendChild(stand);

  if (laden.kleingedrucktes) {
    blatt.appendChild(el('p', 'karte__kleingedrucktes', laden.kleingedrucktes));
  }

  wurzel.appendChild(blatt);

  if (!wie.knappe) {
    wurzel.appendChild(el('div', 'karte__perforation'));
    wurzel.appendChild(abrissBauen(zustand));
  }

  return wurzel;
}

function feldBauen(nummer, karte, laden) {
  const platz = el('li', 'feld');
  platz.dataset.nr = String(nummer);
  const gestempelt = nummer <= karte.stempel;
  platz.classList.toggle('feld--voll', gestempelt);
  platz.setAttribute(
    'aria-label',
    f(gestempelt ? S.karte.ariaFeldVoll : S.karte.ariaFeldLeer, { n: nummer, m: laden.ziel })
  );
  platz.appendChild(el('span', 'feld__nr', String(nummer)));
  if (gestempelt) {
    platz.appendChild(abdruckSvg(karte.code, nummer, monogramm(laden.name)));
  }
  return platz;
}

function abrissBauen(zustand) {
  const { karte } = zustand;
  const bereit = karte.status === 'bereit';

  const abriss = el('footer', 'karte__abriss');

  const qr = el('div', 'abriss__qr');
  abriss.appendChild(qr);

  const text = el('div', 'abriss__text');
  text.appendChild(el('p', 'etikett', bereit ? S.karte.bereitEtikett : S.karte.codeEtikett));
  text.appendChild(el('p', 'code', karte.code));
  text.appendChild(el('p', 'abriss__hinweis', bereit ? S.karte.bereitHinweis : S.karte.codeHinweis));
  abriss.appendChild(text);

  return abriss;
}

/**
 * Setzt den QR-Code auf einer bereits gebauten Karte.
 * Wird getrennt gemacht, weil dafür das Token gebraucht wird — und das steht
 * nur im Browser der Kundin, nicht in jedem Aufruf.
 */
export function qrSetzen(kartenElement, inhalt) {
  const platz = kartenElement.querySelector('.abriss__qr');
  if (platz) qrEinsetzen(platz, inhalt, { rand: 2, stufe: 'M' });
}

/**
 * Bringt eine gebaute Karte auf einen neuen Stand.
 *
 * @param {Element} kartenElement
 * @param {{karte: object, laden: object}} zustand
 * @param {{ton?: boolean, animieren?: boolean}} wie
 */
export function karteAuffrischen(kartenElement, zustand, wie = {}) {
  const { karte, laden } = zustand;
  const felder = [...kartenElement.querySelectorAll('.feld')];
  const vorher = felder.filter((k) => k.classList.contains('feld--voll')).length;

  kartenElement.dataset.status = karte.status || 'offen';

  felder.forEach((platz, index) => {
    const nummer = index + 1;
    const sollVoll = nummer <= karte.stempel;
    const istVoll = platz.classList.contains('feld--voll');
    if (sollVoll === istVoll) return;

    if (sollVoll) {
      platz.classList.add('feld--voll');
      platz.appendChild(abdruckSvg(karte.code, nummer, monogramm(laden.name)));
    } else {
      platz.classList.remove('feld--voll');
      platz.querySelector('.abdruck')?.remove();
    }
    platz.setAttribute(
      'aria-label',
      f(sollVoll ? S.karte.ariaFeldVoll : S.karte.ariaFeldLeer, { n: nummer, m: laden.ziel })
    );
  });

  const zahl = kartenElement.querySelector('.karte__stand b');
  if (zahl) zahl.textContent = String(karte.stempel);

  const etikett = kartenElement.querySelector('.abriss__text .etikett');
  const hinweis = kartenElement.querySelector('.abriss__hinweis');
  const bereit = karte.status === 'bereit';
  if (etikett) etikett.textContent = bereit ? S.karte.bereitEtikett : S.karte.codeEtikett;
  if (hinweis) hinweis.textContent = bereit ? S.karte.bereitHinweis : S.karte.codeHinweis;

  // Nur der zuletzt dazugekommene Stempel bekommt die volle Choreografie.
  // Kämen fünf auf einmal, wäre ein Trommelfeuer davon nur laut.
  if (wie.animieren !== false && karte.stempel > vorher) {
    const letztes = felder[karte.stempel - 1];
    if (letztes) landen(letztes, { ton: wie.ton });
  }
}
