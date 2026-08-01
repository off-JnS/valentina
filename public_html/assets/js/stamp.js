/* ==========================================================================
   Der Abdruck.

   Das ist der Moment, um den es in dieser App geht: ein Stempel landet auf
   Papier. Er soll Gewicht haben und ein bisschen schief sitzen.

   Wichtig: die Unregelmäßigkeit ist gesät, nicht zufällig. Sie hängt am
   Kartentoken und an der Feldnummer. Sonst mischt sich die Karte bei jedem
   Laden neu — und genau daran merkt man sofort, dass nichts davon echt ist.
   ========================================================================== */

const ANZAHL_VARIANTEN = 6;

/* --- Streuung ------------------------------------------------------------- */

/** FNV-1a. Kurz, stabil, reicht völlig. */
function streuwert(text) {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h >>> 0;
}

/** Aus einem Startwert eine Folge gleichverteilter Zahlen in [0,1). */
function folge(start) {
  let x = start || 1;
  return function naechste() {
    x ^= x << 13;
    x >>>= 0;
    x ^= x >> 17;
    x ^= x << 5;
    x >>>= 0;
    return x / 4294967296;
  };
}

/**
 * Alle Eigenheiten eines einzelnen Abdrucks — immer dieselben für dieselbe
 * Karte und dieselbe Feldnummer.
 */
export function eigenheiten(kartenkennung, feldnummer) {
  const naechste = folge(streuwert(`${kartenkennung}#${feldnummer}`));
  const variante = Math.floor(naechste() * ANZAHL_VARIANTEN);
  return {
    variante,
    winkel: (naechste() * 12 - 6).toFixed(2), // -6° bis +6°
    versatzX: (naechste() * 3.2 - 1.6).toFixed(2), // ±1,6 Einheiten
    versatzY: (naechste() * 3.2 - 1.6).toFixed(2),
    farbdichte: (0.86 + naechste() * 0.1).toFixed(3), // 0,86 bis 0,96
  };
}

/* --- Farbfilter ------------------------------------------------------------
   Sechs Filter, einmal im Dokument, von allen Abdrücken geteilt.
   feTurbulence + feDisplacementMap franst die Kanten aus (Farbe läuft ins
   Papier), das zweite Rauschen knabbert Fehlstellen heraus (Kissen war an der
   Stelle trocken). */

function filterMarkup(nummer) {
  const saat = 11 + nummer * 23;
  return `
    <filter id="tinte-${nummer}" x="-25%" y="-25%" width="150%" height="150%"
            color-interpolation-filters="sRGB">
      <feTurbulence type="fractalNoise" baseFrequency="0.075 0.09" numOctaves="3"
                    seed="${saat}" result="rau"/>
      <feDisplacementMap in="SourceGraphic" in2="rau" scale="2.2"
                         xChannelSelector="R" yChannelSelector="G" result="kante"/>
      <feTurbulence type="fractalNoise" baseFrequency="0.32" numOctaves="2"
                    seed="${saat + 7}" result="fleck"/>
      <feColorMatrix in="fleck" type="matrix" result="maske"
                     values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 -6 4.55"/>
      <feComposite in="kante" in2="maske" operator="in"/>
    </filter>`;
}

let filterStehen = false;

/** Legt die geteilten Filter einmalig ins Dokument. */
export function filterEinhaengen() {
  if (filterStehen || document.getElementById('tinte-filter')) return;
  const halter = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  halter.id = 'tinte-filter';
  halter.setAttribute('width', '0');
  halter.setAttribute('height', '0');
  halter.setAttribute('aria-hidden', 'true');
  halter.style.cssText = 'position:absolute;width:0;height:0;overflow:hidden';
  let inhalt = '';
  for (let i = 0; i < ANZAHL_VARIANTEN; i++) inhalt += filterMarkup(i);
  halter.innerHTML = `<defs>${inhalt}</defs>`;
  document.body.appendChild(halter);
  filterStehen = true;
}

/* --- Das Monogramm --------------------------------------------------------
   Ein echter Handstempel trägt das Zeichen des Ladens. Wir nehmen die
   Anfangsbuchstaben des Namens — dadurch bleibt nichts fest verdrahtet. */

export function monogramm(ladenname) {
  const woerter = String(ladenname || '')
    .trim()
    .split(/\s+/)
    .filter((w) => /[\p{L}\p{N}]/u.test(w));
  if (woerter.length === 0) return '••';
  if (woerter.length === 1) return woerter[0].slice(0, 2).toUpperCase();
  return (woerter[0][0] + woerter[1][0]).toUpperCase();
}

/* --- Der Abdruck als SVG --------------------------------------------------- */

/**
 * Baut einen Abdruck. Die Farbe kommt über `currentColor` aus dem CSS, damit
 * der Laden seine Stempelfarbe frei wählen kann.
 */
export function abdruckSvg(kartenkennung, feldnummer, zeichen) {
  const e = eigenheiten(kartenkennung, feldnummer);
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('class', 'abdruck');
  svg.setAttribute('viewBox', '0 0 60 60');
  svg.setAttribute('aria-hidden', 'true');
  svg.style.setProperty('--farbdichte', e.farbdichte);
  svg.innerHTML = `
    <g filter="url(#tinte-${e.variante})"
       transform="translate(${e.versatzX} ${e.versatzY}) rotate(${e.winkel} 30 30)"
       fill="none" stroke="currentColor">
      <circle cx="30" cy="30" r="25" stroke-width="2.8"/>
      <circle cx="30" cy="30" r="20.2" stroke-width="1.1"/>
      <path d="M5.2 30 8.4 27.4 11.6 30 8.4 32.6Z" fill="currentColor" stroke="none"/>
      <path d="M48.4 30 51.6 27.4 54.8 30 51.6 32.6Z" fill="currentColor" stroke="none"/>
      <text x="30" y="30" fill="currentColor" stroke="none"
            font-family="Archivo, 'Archivo Fallback', system-ui, sans-serif"
            font-weight="700" font-size="15.5" letter-spacing="0.5"
            text-anchor="middle" dominant-baseline="central">${escape(zeichen)}</text>
    </g>`;
  return svg;
}

function escape(text) {
  return String(text).replace(/[<>&]/g, (z) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;' })[z]);
}

/* --- Die Choreografie ------------------------------------------------------

   t=0    Karte gibt nach          scale(.994), Schatten zieht sich zusammen
   t=60   Abdruck setzt an         1,14fach, unscharf, unsichtbar
   t=60   … und setzt sich         auf 1, scharf, Farbdichte je nach Saat
   t=110  Papier gibt nach         Hof rund um die Mulde, verläuft
   t=140  Karte wippt aus          0,35° zurück auf 0
   dazu   Haptik und ein kurzer Schlag aus dem Lautsprecher
   -------------------------------------------------------------------------- */

export function willWenigerBewegung() {
  // matchMedia fehlt in sehr alten Browsern und in Testumgebungen. Dann lieber
  // animieren als abstürzen.
  if (typeof window.matchMedia !== 'function') return false;
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/**
 * Lässt einen Abdruck landen.
 * @param {Element} feld    das Feldelement, in dem der Abdruck steckt
 * @param {object}  wie     { ton: boolean }
 */
export function landen(feld, wie = {}) {
  const abdruck = feld.querySelector('.abdruck');
  if (!abdruck) return;
  const karte = feld.closest('.karte');

  if (wie.ton) klang();
  ruettel();

  if (willWenigerBewegung()) {
    abdruck.classList.add('abdruck--einblenden');
    abdruck.addEventListener(
      'animationend',
      () => abdruck.classList.remove('abdruck--einblenden'),
      { once: true }
    );
    return;
  }

  abdruck.classList.add('abdruck--landet');
  feld.classList.add('feld--frisch');

  if (karte) {
    karte.classList.add('karte--druck');
    window.setTimeout(() => {
      karte.classList.remove('karte--druck');
      karte.classList.add('karte--zurueck');
    }, 90);
    window.setTimeout(() => karte.classList.add('karte--kippt'), 140);
    window.setTimeout(() => {
      karte.classList.remove('karte--zurueck', 'karte--kippt');
    }, 620);
  }

  window.setTimeout(() => {
    abdruck.classList.remove('abdruck--landet');
    feld.classList.remove('feld--frisch');
  }, 700);
}

/* --- Haptik und Klang ------------------------------------------------------ */

function ruettel() {
  if (willWenigerBewegung()) return;
  if (typeof navigator.vibrate === 'function') {
    try {
      navigator.vibrate([14, 24, 10]);
    } catch (_) {
      /* Manche Browser melden hier, ohne dass es jemanden stört. */
    }
  }
}

let tonwerk = null;

/**
 * Ein kurzer Schlag, komplett gerechnet — keine Audiodatei, die geladen werden
 * müsste: tiefer Körper (Gummi auf Papier) plus ein Rauschanschlag (Kante des
 * Stempels auf der Tischplatte).
 */
export function klang() {
  const Werk = window.AudioContext || window.webkitAudioContext;
  if (!Werk) return;
  try {
    tonwerk = tonwerk || new Werk();
    if (tonwerk.state === 'suspended') tonwerk.resume();
    const t = tonwerk.currentTime;

    const koerper = tonwerk.createOscillator();
    koerper.type = 'sine';
    koerper.frequency.setValueAtTime(122, t);
    koerper.frequency.exponentialRampToValueAtTime(58, t + 0.05);
    const huelle = tonwerk.createGain();
    huelle.gain.setValueAtTime(0.0001, t);
    huelle.gain.exponentialRampToValueAtTime(0.22, t + 0.005);
    huelle.gain.exponentialRampToValueAtTime(0.0001, t + 0.055);
    koerper.connect(huelle).connect(tonwerk.destination);

    const laenge = Math.floor(tonwerk.sampleRate * 0.05);
    const speicher = tonwerk.createBuffer(1, laenge, tonwerk.sampleRate);
    const werte = speicher.getChannelData(0);
    for (let i = 0; i < laenge; i++) {
      werte[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / laenge, 3);
    }
    const anschlag = tonwerk.createBufferSource();
    anschlag.buffer = speicher;
    const band = tonwerk.createBiquadFilter();
    band.type = 'bandpass';
    band.frequency.value = 1500;
    band.Q.value = 0.8;
    const laut = tonwerk.createGain();
    laut.gain.value = 0.13;
    anschlag.connect(band).connect(laut).connect(tonwerk.destination);

    koerper.start(t);
    koerper.stop(t + 0.06);
    anschlag.start(t);
  } catch (_) {
    /* Ohne Ton ist die App vollständig benutzbar. */
  }
}

/** Ein leiser Fehlton, wenn ein Scan nicht angenommen wurde. */
export function fehlklang() {
  const Werk = window.AudioContext || window.webkitAudioContext;
  if (!Werk) return;
  try {
    tonwerk = tonwerk || new Werk();
    if (tonwerk.state === 'suspended') tonwerk.resume();
    const t = tonwerk.currentTime;
    const o = tonwerk.createOscillator();
    o.type = 'square';
    o.frequency.setValueAtTime(196, t);
    o.frequency.setValueAtTime(147, t + 0.09);
    const g = tonwerk.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.07, t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.19);
    o.connect(g).connect(tonwerk.destination);
    o.start(t);
    o.stop(t + 0.2);
  } catch (_) {
    /* still */
  }
}
