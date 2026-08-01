# Mitgelieferte fremde Bausteine

Beide Dateien liegen hier im Projekt und werden **nie** aus dem Netz nachgeladen. Damit
funktioniert die App auch, wenn ein CDN blockiert ist oder ausfällt — und es geht nichts
über einen fremden Server, was hier passiert.

## qrcode.js — QR Code Generator for JavaScript

- Autor: Kazuhiko Arase
- Herkunft: https://github.com/kazuhikoarase/qrcode-generator (npm: `qrcode-generator`)
- Lizenz: MIT
- Diese Datei ist `dist/qrcode.js` plus `dist/qrcode_UTF8.js`, hintereinandergehängt.
  Der zweite Teil sorgt dafür, dass auch Umlaute im Code sauber kodiert werden.
- Benutzt von: `assets/js/qr.js` (Kundenkarte, Plakat)

```
Copyright (c) 2009 Kazuhiko Arase

Permission is hereby granted, free of charge, to any person obtaining a copy of this
software and associated documentation files (the "Software"), to deal in the Software
without restriction, including without limitation the rights to use, copy, modify, merge,
publish, distribute, sublicense, and/or sell copies of the Software, and to permit persons
to whom the Software is furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all copies or
substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED,
INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR
PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR COPYRIGHT HOLDERS BE LIABLE
FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR
OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER
DEALINGS IN THE SOFTWARE.
```

„QR Code“ ist eine eingetragene Marke von DENSO WAVE INCORPORATED.

## jsQR.js — QR-Codes aus einem Kamerabild lesen

- Autor: Cosmo Wolfe
- Herkunft: https://github.com/cozmo/jsQR (npm: `jsqr`)
- Lizenz: Apache-2.0
- Wird **nur nachgeladen**, wenn der Browser keinen eigenen `BarcodeDetector` mitbringt.
  Die Datei ist gut 250 KB groß; sie ohne Not zu laden wäre auf einem billigen Gerät
  spürbar.
- Benutzt von: `assets/js/scan.js` (Ladenbereich)

Lizenztext: https://www.apache.org/licenses/LICENSE-2.0

## Schriften

Liegen in `assets/fonts/`, jeweils nur der lateinische Ausschnitt als woff2.

- **Archivo** — Omnibus-Type, SIL Open Font License 1.1 (`OFL-Archivo.txt`)
- **IBM Plex Sans / IBM Plex Mono** — IBM, SIL Open Font License 1.1 (`OFL-IBMPlex.txt`)
