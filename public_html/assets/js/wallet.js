/* ==========================================================================
   Mehrere Karten.

   Sobald eine zweite Karte dazukommt, wird aus der Einzelkarte ein Stapel:
   oben eine Reihe Reiter wie an einem Karteikasten, darunter die Karten
   nebeneinander mit Einrastpunkten.

   Das Wischen macht der Browser selbst (scroll-snap). Deshalb funktioniert
   hier auch Tastatur, Trackpad und Vorlesesoftware, ohne dass eine Zeile
   Ziehlogik geschrieben werden müsste.
   ========================================================================== */

import { S, f } from './strings.js';

/**
 * @param {object} wie
 * @param {Array}  wie.eintraege   gespeicherte Karten, zuletzt benutzte zuerst
 * @param {(eintrag:object)=>Element} wie.kartenBau  baut eine Karte
 * @param {(eintrag:object)=>void}    [wie.beiWechsel]
 */
export function stapelErzeugen(wie) {
  const { eintraege, kartenBau, beiWechsel } = wie;

  const reiter = document.createElement('nav');
  reiter.className = 'reiter';
  reiter.setAttribute('aria-label', S.wallet.reiterAria);

  const stapel = document.createElement('div');
  stapel.className = 'stapel';
  stapel.tabIndex = 0;
  stapel.setAttribute('role', 'group');
  stapel.setAttribute('aria-label', S.wallet.stapelAria);

  const plaetze = [];

  eintraege.forEach((eintrag, index) => {
    const platz = document.createElement('div');
    platz.className = 'stapel__platz';
    platz.dataset.token = eintrag.token;
    platz.dataset.aktiv = index === 0 ? 'true' : 'false';
    platz.setAttribute(
      'aria-label',
      f(S.wallet.kartenAria, { name: eintrag.name, n: eintrag.stempel, m: eintrag.ziel })
    );
    platz.appendChild(kartenBau(eintrag));
    stapel.appendChild(platz);
    plaetze.push(platz);

    const blatt = document.createElement('button');
    blatt.type = 'button';
    blatt.className = 'reiter__blatt';
    blatt.setAttribute('aria-current', index === 0 ? 'true' : 'false');

    const name = document.createElement('span');
    name.className = 'reiter__name';
    name.textContent = eintrag.name;

    const balken = document.createElement('span');
    balken.className = 'reiter__balken';
    const fuellung = document.createElement('i');
    const anteil = eintrag.ziel > 0 ? Math.min(100, (eintrag.stempel / eintrag.ziel) * 100) : 0;
    fuellung.style.width = `${anteil}%`;
    balken.appendChild(fuellung);

    blatt.append(name, balken);
    blatt.addEventListener('click', () => zeigen(index));
    reiter.appendChild(blatt);
  });

  function zeigen(index) {
    const platz = plaetze[index];
    if (!platz) return;
    platz.scrollIntoView({ inline: 'center', block: 'nearest', behavior: 'smooth' });
    markieren(index);
  }

  function markieren(index) {
    plaetze.forEach((platz, i) => {
      platz.dataset.aktiv = i === index ? 'true' : 'false';
    });
    [...reiter.children].forEach((blatt, i) => {
      blatt.setAttribute('aria-current', i === index ? 'true' : 'false');
    });
    if (beiWechsel && eintraege[index]) beiWechsel(eintraege[index], index);
  }

  // Welche Karte gerade in der Mitte liegt, beantwortet der Browser.
  if ('IntersectionObserver' in window) {
    const beobachter = new IntersectionObserver(
      (eintraegeSicht) => {
        const sichtbar = eintraegeSicht
          .filter((e) => e.isIntersecting)
          .sort((a, b) => b.intersectionRatio - a.intersectionRatio)[0];
        if (!sichtbar) return;
        const index = plaetze.indexOf(sichtbar.target);
        if (index >= 0) markieren(index);
      },
      { root: stapel, threshold: [0.55, 0.8] }
    );
    plaetze.forEach((platz) => beobachter.observe(platz));
  }

  return {
    reiter,
    stapel,
    zeigen,
    /** Kartenelement einer bestimmten Karte, um es aufzufrischen. */
    kartenElement(token) {
      const platz = plaetze.find((p) => p.dataset.token === token);
      return platz ? platz.querySelector('.karte') : null;
    },
    /** Fortschrittsbalken im Reiter nachziehen. */
    reiterAuffrischen(token, stempel, ziel) {
      const index = eintraege.findIndex((e) => e.token === token);
      if (index < 0) return;
      const fuellung = reiter.children[index]?.querySelector('.reiter__balken i');
      if (fuellung) fuellung.style.width = `${ziel > 0 ? Math.min(100, (stempel / ziel) * 100) : 0}%`;
    },
  };
}
