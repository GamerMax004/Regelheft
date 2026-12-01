/* ============================================================
   EINSTELLUNGEN – hier trägst du alles ein, was sich ändern kann.
   Wird von allen Seiten geladen.
   ============================================================ */

/* ---------- KI-Aufgabenhilfe & Konto ----------
   proxyUrl = Adresse deines Cloudflare-Workers (siehe worker.js).
   Den API-Key (Gemini/Groq) NIE in diese Datei schreiben, nur im Worker. */
const AI_CONFIG = {
  enabled: true,
  proxyUrl: "https://ki-support.doctormaster82.workers.dev/"
};

/* ---------- Rechtliches (Impressum + Datenschutzerklärung) ----------
   Beide Seiten werden aus diesen Angaben erzeugt.
   Nicht ausgefüllte Felder erscheinen gelb markiert als [BITTE EINTRAGEN]. */
const LEGAL = {
  company: "Scherer Development Excellence",   // Anbieter und Vertragspartner (Rechnungsstellung, Zahlungsabwicklung)
  rep:     "Luca Scherer",   // vertreten durch
  street:  "Steinenbühlstrasse 24A",   // Straße und Hausnummer des Anbieters
  city:    "5417 Untersiggenthal",   // PLZ und Ort des Anbieters
  country: "Schweiz",   // Land des Anbieters
  euRep:   "",   // optional: Vertreter in der EU nach Art. 27 DSGVO (Name und Anschrift); leer = wird nicht angezeigt
  email:  "maxgoel2010@gmail.com",   // E-Mail-Adresse (Pflicht)
  phone:  "015203191145",   // Telefonnummer (neben der E-Mail ist ein zweites schnelles Kontaktmittel nötig, z. B. Telefon)
  authority: "Landesbeauftragte für Datenschutz und Informationsfreiheit Nordrhein-Westfalen, Kavalleriestraße 2–4, 40213 Düsseldorf",  // Beispiel für eine Aufsichtsbehörde in Deutschland
  stand: "29.10.2026"
};

/* ---------- Social-Links (erscheinen im Footer) ----------
   Leer lassen ("") = Link wird ausgeblendet.
   Das sind die STANDARD-Werte. Im Dashboard (Einstellungen) kannst du sie ohne Code ändern. */
const SOCIAL = {
  discord:   "https://discord.gg/MQetGYSpur",   // Einladungslink deines Discord-Servers
  instagram: ""                                  // z. B. https://instagram.com/deinname
};

/* ---------- AKTUELLES-POPUP (Startseite) ----------
   Das sind die STANDARD-Werte. Im Dashboard (Einstellungen) kannst du Text und Schalter ohne Code ändern.
   • enabled: true = Popup erscheint beim Öffnen der Startseite, false = aus
   • items:   eine Zeile pro Punkt
   Über den Footer-Link „Aktuelles“ kann man es jederzeit erneut öffnen. */
const NEWS = {
  enabled: true,
  date: "30.11.2026",
  title: "Neu im Regelheft",
  items: [
    "Vier Fächer: Wechsle oben über den Namen zwischen Mathe, Physik, Chemie und Biologie.",
    "Glossar: Eigene Begriffe mit Bildern und Formeln speichern, durchsuchen und filtern.",
    "Meine Kurse: Aus Regeln oder eigenen Unterlagen entstehen Lernpfad, Karteikarten und Podcast.",
    "Eigene Regeln einreichen: Mit dem Plus-Knopf in der Filterleiste, nach Prüfung für alle sichtbar.",
    "Neu gestaltet: Das Layout passt sich Handy, Tablet und großem Monitor an; Dialoge lassen sich nach unten wegwischen.",
    "Kontakt: Bei Problemen melde dich über unseren Discord Server."
  ]
};
