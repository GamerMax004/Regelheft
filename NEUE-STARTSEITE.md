# Neue Startseite (9. Dez 2026)

Dateien mit gleichem Pfad ins Repo kopieren: `index.html`, neu `assets/css/rh5.css`, neu `assets/js/home.js`. Worker und index.js bleiben unverändert.

## Aufbau von oben nach unten
- Kopf wie bisher: Marke links, Fach-Pille (Mathematik/Physik/Chemie/Biologie), Konto rechts.
- Begrüßung: Fach · Anzahl Regeln · „Hallo, Name“, darunter eine Überschrift nach Tageszeit.
- Große Suche (56 px), bleibt beim Scrollen oben, Taste „/“ springt hinein.
- Schnellzugriffe: KI-Aufgabenhilfe groß (am PC die breiteste Kachel), daneben Meine Kurse und Glossar. Ohne Konto steht in der KI-Kachel „Bitte anmelden“. Funktionsschalter im Dashboard blenden Kacheln wie bisher aus.
- „Alle Regeln“ mit Trefferzahl, danach unverändert Filterleiste und Regelliste.

## Technik
- Alle IDs bleiben (aiSq, kurseSq, searchInput, clearBtn, searchbar …).
- Heft-Look: alles auf ganzen Kästchen (1,5 rem), Kacheln wie Heft-Knöpfe.
- Keine neuen Farben, nur Aufbau und Abstände. Keine Bottom-Navigation.
- Nach dem Hochladen ggf. Browser-Cache leeren (Versionen ?v=20261209a sind erhöht).
