/* ==========================================================================
   Alle sichtbaren Texte an einem Ort.
   Wer die Ansprache ändern will, ändert nur diese Datei (und api/strings.php
   für die Meldungen, die vom Server kommen).

   Ton: warm, aber schlicht. Normale Groß-/Kleinschreibung, aktive Sätze,
   keine Ausrufezeichen, keine Werbefloskeln. Knöpfe sagen, was passiert.
   Fehler sagen, was schiefging und was jetzt zu tun ist.
   ========================================================================== */

export const S = {
  app: {
    name: 'Stempelkarte',
  },

  allgemein: {
    laden: 'Wird geladen',
    schliessen: 'Schließen',
    weiter: 'Weiter',
    speichern: 'Speichern',
  },

  /* --- Kundenseite -------------------------------------------------------- */

  karte: {
    zeile: 'Stempelkarte',
    lohnEtikett: 'Deine Belohnung',
    standTrenner: 'von',
    standWort: 'Stempel',
    codeEtikett: 'Code zum Ansagen',
    codeHinweis: 'Zeig den QR-Code oder sag den Code an der Theke an.',
    bereitEtikett: 'Karte ist voll',
    bereitHinweis: 'Sag im Laden Bescheid — dort wird die Karte eingelöst.',
    ariaFeldLeer: 'Feld {n} von {m}, noch leer',
    ariaFeldVoll: 'Feld {n} von {m}, gestempelt',
  },

  wallet: {
    zahl: '{n} Karten',
    zahlEins: '1 Karte',
    reiterAria: 'Karte wählen',
    stapelAria: 'Deine Karten, zum Blättern seitwärts wischen',
    kartenAria: '{name}, {n} von {m} Stempeln',
  },

  leer: {
    titel: 'Hier ist noch keine Karte',
    text: 'Scan den QR-Code, der im Laden auf der Theke steht. Danach liegt deine Karte hier — ohne Anmeldung, ohne E-Mail.',
    demoKnopf: 'Demo ansehen',
  },

  sichern: {
    knopf: 'Karte sichern',
    titel: 'Karte sichern',
    text: 'Diese Karte liegt nur in diesem Browser, auf diesem Gerät. Wenn du den Browserverlauf löschst oder das Handy wechselst, ist sie weg. Schick dir den Link selbst zu — per Nachricht oder E-Mail —, dann kommst du jederzeit wieder an deine Stempel.',
    kopieren: 'Link kopieren',
    teilen: 'Link teilen',
    kopiertMeldung: 'Der Link liegt in der Zwischenablage. Schick ihn dir am besten gleich selbst zu.',
    kopierenFehlgeschlagen: 'Das Kopieren hat nicht geklappt. Markier den Link und kopier ihn von Hand.',
  },

  einloesen: {
    knopf: 'Einlösen',
    titel: 'Belohnung einlösen',
    text: 'Zeig diesen Bildschirm an der Theke. Der Laden scannt deinen Code und löst die Karte ein — von allein passiert nichts.',
    wartet: 'Warte auf die Bestätigung im Laden.',
    fertig: 'Eingelöst. Deine Karte ist wieder leer und du kannst neu sammeln.',
  },

  tipp: {
    ios: 'Tipp unten auf das Teilen-Zeichen und dann auf „Zum Home-Bildschirm“. Dann liegt die Karte neben deinen Apps.',
    android: 'Öffne das Browsermenü und tipp auf „Zum Startbildschirm hinzufügen“. Dann liegt die Karte neben deinen Apps.',
    schliessen: 'Hinweis ausblenden',
  },

  /* --- Ladenbereich -------------------------------------------------------- */

  laden: {
    anmelden: 'Anmelden',
    abmelden: 'Abmelden',
    passwort: 'Passwort',
    anmeldenTitel: 'Ladenbereich',
    anmeldenText: 'Melde dich an, um zu stempeln und deinen Laden einzurichten.',

    einrichtenTitel: 'Laden einrichten',
    einrichtenText: 'Das hier sehen deine Kundinnen und Kunden auf der Karte. Du kannst später alles ändern.',
    name: 'Name des Ladens',
    namePlatzhalter: 'Café Morgenrot',
    logo: 'Logo',
    logoHinweis: 'PNG oder JPG, quadratisch sieht am besten aus. Höchstens 1 MB.',
    logoEntfernen: 'Logo entfernen',
    farbe: 'Stempelfarbe',
    ziel: 'Stempel bis zur Belohnung',
    lohn: 'Belohnung',
    lohnPlatzhalter: 'Ein Filterkaffee aufs Haus',
    kleingedrucktes: 'Kleingedrucktes',
    kleingedrucktesPlatzhalter: 'Nicht mit anderen Angeboten kombinierbar.',
    sperre: 'Sperre zwischen zwei Stempeln (Sekunden)',
    sperreHinweis: 'Verhindert, dass dieselbe Karte kurz hintereinander mehrfach gestempelt wird.',
    passwortSetzen: 'Passwort festlegen',
    passwortSetzenText: 'Dieses Passwort schützt den Ladenbereich. Es gibt keine Wiederherstellung per E-Mail — schreib es dir auf.',

    tabStempeln: 'Stempeln',
    tabUebersicht: 'Übersicht',
    tabLaden: 'Laden',
    tabPlakat: 'Plakat',

    scannenTitel: 'Karte stempeln',
    kameraStartet: 'Kamera startet',
    kameraHinweis: 'Halt den QR-Code der Kundenkarte vor die Kamera.',
    kameraFehlt: 'Kein Zugriff auf die Kamera. Gib stattdessen den Code von der Karte ein.',
    codeTitel: 'Oder Code eintippen',
    codeHinweis: 'Sechs Zeichen, stehen unten auf der Kundenkarte.',
    codePlatzhalter: 'K7M2QX',
    stempelnKnopf: 'Stempeln',
    einloesenKnopf: 'Belohnung einlösen',
    tonAn: 'Ton an',
    tonAus: 'Ton aus',

    erfolgTitel: 'Gestempelt',
    erfolgStand: '{n} von {m}',
    erfolgVollTitel: 'Karte ist voll',
    erfolgVoll: 'Belohnung: {lohn}',
    erfolgEingeloest: 'Eingelöst',
    erfolgEingeloestZeile: 'Die Karte fängt wieder bei null an.',
    erfolgWeiter: 'Nächste Karte',
    erfolgSpaeter: 'Später einlösen',
    fehlerTitel: 'Ging nicht',
    passwortAendern: 'Passwort ändern',
    passwortAlt: 'Jetziges Passwort',
    passwortNeu: 'Neues Passwort',
    passwortGeaendert: 'Das neue Passwort gilt ab sofort.',
    einstellungenGespeichert: 'Gespeichert. Die Karten der Kundschaft sehen ab sofort so aus.',

    uebersichtTitel: 'Übersicht',
    kartenAusgegeben: 'Karten ausgegeben',
    stempelGegeben: 'Stempel gegeben',
    lohnEingeloest: 'Belohnungen eingelöst',
    letzte30: 'Stempel der letzten 30 Tage',
    keineDaten: 'Noch keine Stempel. Sobald du die erste Karte stempelst, steht hier eine Kurve.',
    aktiveKarten: 'Karten mit mindestens einem Stempel',

    plakatTitel: 'Plakat für die Theke',
    plakatText: 'Druck das aus und stell es an die Kasse. Der QR-Code legt bei jedem Scan eine neue Karte an.',
    plakatDrucken: 'Plakat drucken',
    plakatA5: 'A5',
    plakatA4: 'A4',
    plakatAufruf: 'Sammel Stempel',
    plakatAnleitung: 'Handykamera drauf halten, Karte öffnet sich. Keine App, keine Anmeldung.',
  },

  /* --- Demo ---------------------------------------------------------------- */

  demo: {
    wort: 'Demo',
    text: 'Erfundener Laden, erfundene Daten. Nichts wird gespeichert.',
    zurKunde: 'Kundenansicht',
    zumLaden: 'Ladenansicht',
    zuruecksetzen: 'Demo zurücksetzen',
    keinLogo: 'In der Demo lässt sich kein Logo hochladen.',
  },

  /* --- Fehler --------------------------------------------------------------
     Hier stehen nur die Meldungen, die im Browser entstehen — beim Prüfen von
     Eingaben, bei der Kamera, beim fehlenden Netz und im Demobetrieb.

     Alles, was der Server ablehnt (falsches Passwort, abgelaufene Anmeldung,
     zu viele Versuche, ungültige Werte), bringt seinen deutschen Text selbst
     mit; der steht in api/strings.php. Ihn hier zu wiederholen hieße, zwei
     Fassungen zu pflegen, von denen eine nie jemand zu sehen bekommt.

     Jede Meldung sagt, was passiert ist und was als Nächstes zu tun ist. */

  fehler: {
    netz: 'Keine Verbindung zum Server. Prüf dein Netz und versuch es noch einmal.',
    unbekannt: 'Da ist etwas schiefgegangen. Versuch es noch einmal.',
    kartefehlt: 'Diese Karte gibt es nicht mehr. Lass dir im Laden eine neue geben.',
    ladenfehlt: 'Diesen Laden gibt es nicht. Prüf den Link oder scan den Code an der Theke noch einmal.',
    codeFalsch: 'Diesen Code gibt es nicht. Tipp ihn noch einmal ein — er steht unten auf der Kundenkarte.',
    sperre: 'Diese Karte wurde gerade gestempelt. In {sek} Sekunden geht der nächste Stempel.',
    schonVoll: 'Diese Karte ist schon voll. Lös sie zuerst ein, danach fängt sie wieder bei null an.',
    nichtVoll: 'Diese Karte ist noch nicht voll. Es fehlen noch {n} Stempel.',
    kameraVerweigert: 'Die Kamera wurde blockiert. Erlaub den Zugriff in den Browsereinstellungen oder tipp den Code ein.',
    logoZuGross: 'Das Bild ist zu groß. Höchstens 1 MB.',
    pflichtfeld: 'Dieses Feld braucht einen Inhalt.',
    passwortKurz: 'Das Passwort braucht mindestens 8 Zeichen.',
  },
};

/**
 * Ersetzt {platzhalter} in einem Text.
 * f('{n} von {m}', {n: 3, m: 10})  ->  '3 von 10'
 */
export function f(vorlage, werte) {
  if (!werte) return vorlage;
  return vorlage.replace(/\{(\w+)\}/g, (treffer, name) =>
    Object.prototype.hasOwnProperty.call(werte, name) ? String(werte[name]) : treffer
  );
}

/** Deutsche Pluralform für die häufigsten Fälle im Text. */
export function plural(n, eins, viele) {
  return n === 1 ? eins : f(viele, { n });
}
