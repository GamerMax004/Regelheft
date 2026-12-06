

---

# Dritter Durchgang – Kopfzeile, Heft-Look, Fehlerprüfung (6. Dez 2026)

## 🔴 Fehlerbehebungen
- 🔴 Heft-Look: Kopfzeile war fest 4,5 rem hoch, auf dem Handy ragten Knöpfe und Fachwahl über die Suchleiste bzw. den Seitentitel (alle Seiten) – Höhe passt sich jetzt an, bleibt ein Vielfaches des Karos
- 🔴 Normalansicht: Kopfzeile brach auf dem Handy in drei Zeilen (185 px) – Name und Knöpfe stehen jetzt in einer Zeile, Fachwahl darunter (132 px)
- 🔴 Seitenrand der Kopfzeile war doppelt: Name saß 16 px weiter innen als die Karten – jetzt bündig
- 🔴 Heft-Look: „Eintrag einreichen“ fehlte in der Filterleiste – jetzt da (Stiftlook)
- 🔴 Heft-Look: Advents-Popup hatte blauen Text auf Dunkelgrün – jetzt weiß
- 🔴 Unbehandelter Fehler „Transition was aborted“ beim Wechsel Liste/Kacheln – abgefangen

## 🔄 Feinschliff
- 🔄 Karten und Knöpfe lassen sich nicht mehr versehentlich markieren (Gesten fühlen sich sauberer an), Regeltext bleibt markierbar
- 🔄 Panels und Dialoge ziehen die Seite dahinter nicht mehr mit (Overscroll)
- 🔄 Advents-Animationen aus bei „Bewegung reduzieren“

Neue Datei: assets/css/rh4.css (in allen Seiten nach rh3.css eingebunden).
