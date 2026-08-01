/* ==========================================================================
   QR-Codes zeichnen.

   Nutzt vendor/qrcode.js (MIT, Kazuhiko Arase), das als klassisches Script
   eingebunden wird und `window.qrcode` bereitstellt. Ausgabe ist SVG: bleibt
   auf jedem Bildschirm und im Druck scharf und braucht kein Canvas.
   ========================================================================== */

const NS = 'http://www.w3.org/2000/svg';

/**
 * @param {string} inhalt        was im Code steht
 * @param {object} wie
 * @param {number} wie.rand      Ruhezone in Modulen (Norm: 4, wir nehmen 2,
 *                               weil der weiße Kartenrand mitzählt)
 * @param {string} wie.stufe     Fehlerkorrektur 'L' | 'M' | 'Q' | 'H'
 * @param {string} wie.farbe     Farbe der dunklen Module
 * @returns {SVGElement}
 */
export function qrSvg(inhalt, wie = {}) {
  const rand = wie.rand ?? 2;
  const stufe = wie.stufe ?? 'M';
  const farbe = wie.farbe ?? '#000';

  const bauer = window.qrcode(0, stufe); // 0 = Größe automatisch wählen
  bauer.addData(inhalt);
  bauer.make();

  const module = bauer.getModuleCount();
  const kante = module + rand * 2;

  // Waagerechte Läufe zusammenfassen — ein Pfad statt tausend Rechtecke.
  let pfad = '';
  for (let zeile = 0; zeile < module; zeile++) {
    let start = -1;
    for (let spalte = 0; spalte <= module; spalte++) {
      const dunkel = spalte < module && bauer.isDark(zeile, spalte);
      if (dunkel && start < 0) start = spalte;
      if (!dunkel && start >= 0) {
        pfad += `M${start + rand} ${zeile + rand}h${spalte - start}v1h-${spalte - start}z`;
        start = -1;
      }
    }
  }

  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('viewBox', `0 0 ${kante} ${kante}`);
  svg.setAttribute('shape-rendering', 'crispEdges');
  svg.setAttribute('aria-hidden', 'true');
  svg.innerHTML =
    `<rect width="${kante}" height="${kante}" fill="#fff"/>` +
    `<path d="${pfad}" fill="${farbe}"/>`;
  return svg;
}

/** Setzt einen QR-Code in einen Behälter und räumt vorher auf. */
export function qrEinsetzen(behaelter, inhalt, wie) {
  behaelter.textContent = '';
  if (!window.qrcode) return false;
  try {
    behaelter.appendChild(qrSvg(inhalt, wie));
    return true;
  } catch (_) {
    return false;
  }
}
