/* ==========================================================================
   Das Plakat für die Theke.

   Wird in Millimetern gesetzt, damit der Ausdruck stimmt. Auf weißem Papier
   gedacht: alles Sichtbare sind Striche und Text in der Stempelfarbe. Wer im
   Druckdialog Hintergrundgrafiken abschaltet, verliert nichts Wichtiges.
   ========================================================================== */

import { S } from './strings.js';
import { qrEinsetzen } from './qr.js';
import { spaltenFuer } from './card.js';

const MASSE = {
  A5: { breite: 148, hoehe: 210 },
  A4: { breite: 210, hoehe: 297 },
};

/** Sorgt dafür, dass der Drucker das richtige Blatt nimmt. */
export function formatSetzen(format) {
  const masse = MASSE[format] || MASSE.A5;
  let stil = document.getElementById('plakat-format');
  if (!stil) {
    stil = document.createElement('style');
    stil.id = 'plakat-format';
    document.head.appendChild(stil);
  }
  stil.textContent = `@page { size: ${masse.breite}mm ${masse.hoehe}mm; margin: 0; }`;
}

/**
 * @param {object} laden    Ladendaten
 * @param {string} adresse  vollständiger Link, der im QR-Code steht
 * @param {string} format   'A5' | 'A4'
 */
export function plakatBauen(laden, adresse, format = 'A5') {
  const masse = MASSE[format] || MASSE.A5;

  const blatt = document.createElement('div');
  blatt.id = 'plakat';
  blatt.dataset.format = format;
  blatt.style.setProperty('--plakat-breite', `${masse.breite}mm`);
  blatt.style.setProperty('--plakat-hoehe', `${masse.hoehe}mm`);
  blatt.style.setProperty('--tinte-live', laden.farbe || '#4A3E8F');

  const kopf = document.createElement('header');
  kopf.className = 'plakat__kopf';

  if (laden.logo) {
    const bild = document.createElement('img');
    bild.className = 'plakat__logo';
    bild.src = laden.logo;
    bild.alt = '';
    kopf.appendChild(bild);
  }

  const name = document.createElement('h1');
  name.className = 'plakat__name';
  name.textContent = laden.name;
  kopf.appendChild(name);

  const ruf = document.createElement('p');
  ruf.className = 'plakat__ruf';
  ruf.textContent = S.laden.plakatAufruf;
  kopf.appendChild(ruf);
  blatt.appendChild(kopf);

  const qr = document.createElement('div');
  qr.className = 'plakat__qr';
  // Q statt M: das Blatt hängt an der Kasse und bekommt Kaffeeflecken ab.
  qrEinsetzen(qr, adresse, { rand: 2, stufe: 'Q', farbe: '#000' });
  blatt.appendChild(qr);

  const anleitung = document.createElement('p');
  anleitung.className = 'plakat__anleitung';
  anleitung.textContent = S.laden.plakatAnleitung;
  blatt.appendChild(anleitung);

  /* Eine angedeutete Karte: leere Kreise in der Stempelfarbe. */
  const reihe = document.createElement('div');
  reihe.className = 'plakat__felder';
  reihe.style.setProperty('--spalten', String(spaltenFuer(laden.ziel)));
  for (let i = 0; i < laden.ziel; i++) {
    reihe.appendChild(document.createElement('span'));
  }
  blatt.appendChild(reihe);

  const lohn = document.createElement('p');
  lohn.className = 'plakat__lohn';
  lohn.textContent = laden.lohn || '';
  blatt.appendChild(lohn);

  const fuss = document.createElement('p');
  fuss.className = 'plakat__fuss';
  fuss.textContent = adresse.replace(/^https?:\/\//, '');
  blatt.appendChild(fuss);

  if (laden.kleingedrucktes) {
    const klein = document.createElement('p');
    klein.className = 'plakat__klein';
    klein.textContent = laden.kleingedrucktes;
    blatt.appendChild(klein);
  }

  formatSetzen(format);
  return blatt;
}
