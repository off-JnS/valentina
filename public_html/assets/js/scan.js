/* ==========================================================================
   QR-Codes lesen — in drei Stufen, damit an der Theke immer etwas geht:

   1. BarcodeDetector, wenn der Browser ihn mitbringt (Chrome auf Android).
      Das ist die schnellste und sparsamste Variante.
   2. jsQR aus assets/vendor, nachgeladen erst wenn Stufe 1 fehlt. Die Datei
      ist groß; sie ohne Not zu laden wäre auf einem billigen Gerät spürbar.
   3. Wenn gar keine Kamera da ist: der sechsstellige Code von der Karte.
      Diese dritte Stufe steht in der Oberfläche immer sichtbar da — sie ist
      kein Notnagel, sondern der gleichberechtigte zweite Weg.
   ========================================================================== */

const GLEICHER_CODE_SPERRE = 2500; // ms, damit ein Code nicht zweimal auslöst

export class Sucher {
  constructor(videoElement, { beiCode, beiFehler }) {
    this.video = videoElement;
    this.beiCode = beiCode;
    this.beiFehler = beiFehler;
    this.strom = null;
    this.laeuft = false;
    this.uhr = null;
    this.leser = null;
    this.leinwand = null;
    this.zuletzt = { wert: '', zeit: 0 };
  }

  /** Läuft überhaupt eine Kamera? */
  static kameraMoeglich() {
    return !!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia);
  }

  async starten() {
    if (this.laeuft) return true;
    if (!Sucher.kameraMoeglich()) {
      this.beiFehler?.('keineKamera');
      return false;
    }

    try {
      this.strom = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 } },
        audio: false,
      });
    } catch (fehler) {
      this.beiFehler?.(fehler && fehler.name === 'NotAllowedError' ? 'verweigert' : 'keineKamera');
      return false;
    }

    this.video.srcObject = this.strom;
    this.video.setAttribute('playsinline', '');
    this.video.muted = true;
    try {
      await this.video.play();
    } catch (_) {
      /* Manche Browser starten erst nach einer Nutzergeste — das Bild kommt dann. */
    }

    this.laeuft = true;
    await this.leserWaehlen();
    this.schleife();
    return true;
  }

  async leserWaehlen() {
    if ('BarcodeDetector' in window) {
      try {
        const formate = await window.BarcodeDetector.getSupportedFormats();
        if (formate.includes('qr_code')) {
          const erkenner = new window.BarcodeDetector({ formats: ['qr_code'] });
          this.leser = async () => {
            const treffer = await erkenner.detect(this.video);
            return treffer.length ? treffer[0].rawValue : null;
          };
          return;
        }
      } catch (_) {
        /* Weiter zur nächsten Stufe. */
      }
    }

    await jsqrLaden();
    if (!window.jsQR) {
      this.beiFehler?.('keinLeser');
      return;
    }
    this.leinwand = document.createElement('canvas');
    const stift = this.leinwand.getContext('2d', { willReadFrequently: true });
    this.leser = async () => {
      const breite = this.video.videoWidth;
      const hoehe = this.video.videoHeight;
      if (!breite || !hoehe) return null;
      // Halbe Auflösung reicht für einen QR-Code und halbiert die Rechenzeit.
      const w = Math.round(breite / 2);
      const h = Math.round(hoehe / 2);
      this.leinwand.width = w;
      this.leinwand.height = h;
      stift.drawImage(this.video, 0, 0, w, h);
      const punkte = stift.getImageData(0, 0, w, h);
      const treffer = window.jsQR(punkte.data, w, h, { inversionAttempts: 'dontInvert' });
      return treffer ? treffer.data : null;
    };
  }

  schleife() {
    if (!this.laeuft || !this.leser) return;
    // 8 Blicke pro Sekunde: schnell genug für die Hand an der Theke,
    // langsam genug, dass ein altes Gerät nicht heiß wird.
    this.uhr = window.setInterval(() => this.einBlick(), 125);
  }

  async einBlick() {
    if (!this.laeuft || !this.leser || this.video.readyState < 2) return;
    let wert = null;
    try {
      wert = await this.leser();
    } catch (_) {
      return;
    }
    if (!wert) return;

    const jetzt = Date.now();
    if (wert === this.zuletzt.wert && jetzt - this.zuletzt.zeit < GLEICHER_CODE_SPERRE) return;
    this.zuletzt = { wert, zeit: jetzt };

    this.beiCode?.(codeAusInhalt(wert));
  }

  stoppen() {
    this.laeuft = false;
    if (this.uhr) window.clearInterval(this.uhr);
    this.uhr = null;
    if (this.strom) {
      this.strom.getTracks().forEach((spur) => spur.stop());
      this.strom = null;
    }
    if (this.video) this.video.srcObject = null;
  }
}

/**
 * Aus dem gescannten Inhalt das Token holen.
 * Der QR-Code der Kundenkarte enthält nur das Token. Falls jemand doch einen
 * ganzen Link scannt (etwa das Theken-Plakat), holen wir den Parameter heraus.
 */
export function codeAusInhalt(inhalt) {
  const text = String(inhalt || '').trim();
  if (/^https?:\/\//i.test(text)) {
    try {
      const adresse = new URL(text);
      const token = adresse.searchParams.get('c');
      if (token) return { token };
      const slug = adresse.searchParams.get('s');
      if (slug) return { slug };
    } catch (_) {
      /* Kein gültiger Link — dann als Token behandeln. */
    }
  }
  if (text.length <= 8) return { code: text.toUpperCase() };
  return { token: text };
}

/* --- jsQR nachladen --------------------------------------------------------- */

let jsqrVersprechen = null;

function jsqrLaden() {
  if (window.jsQR) return Promise.resolve();
  if (jsqrVersprechen) return jsqrVersprechen;

  jsqrVersprechen = new Promise((fertig) => {
    const script = document.createElement('script');
    script.src = (document.body?.dataset.vendor || '../assets/vendor/') + 'jsQR.js';
    script.onload = () => fertig();
    script.onerror = () => fertig();
    document.head.appendChild(script);
  });
  return jsqrVersprechen;
}
