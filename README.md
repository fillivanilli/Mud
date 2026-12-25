# Mud

Mud ist eine schlanke Nextcloud-App für Notizen im Google-Keep-Stil.

## Funktionen

- Notizen erstellen, bearbeiten und löschen
- Freigabe pro Notiz an Nextcloud-Benutzer oder Gruppen
- Lese- und Bearbeitungsrechte
- Live-Synchronisation zwischen offenen Editoren
- Automatische Drei-Wege-Zusammenführung nicht überlappender Änderungen
- Konfliktdialog bei gleichzeitigen Änderungen an derselben Stelle

## Anforderungen

- Nextcloud 28 bis 35
- PHP 8.1 oder neuer

## Installation

Die App in das Nextcloud-Apps-Verzeichnis kopieren, anschließend `mud` aktivieren. Die Datenbanktabellen werden beim Aktivieren automatisch angelegt.

## Entwicklung

Backend: PHP mit Nextcloud App Framework. Frontend: Vanilla JavaScript ohne Build-Schritt oder npm-Abhängigkeiten.

Frontend-Checks:

```bash
node --check js/merge.js
node --check js/main.js
node tests/merge.test.js
```

## Hinweis

Die Live-Synchronisation verwendet Polling mit einem Intervall von 1,5 Sekunden, nicht WebSockets. Bei überlappenden gleichzeitigen Änderungen wird ein Konfliktdialog angezeigt.
