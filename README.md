# Trainingsplaner

Persönliche Web-App zum Planen und Protokollieren von Krafttraining. Alle Trainingsdaten bleiben im Browser des Geräts.

## Befehle

| Befehl | Wirkung |
|---|---|
| `npm install` | Bausteine installieren (einmalig) |
| `npm run dev` | App am PC starten: http://localhost:5173 |
| `npm test` | Automatische Tests der Rechenlogik |
| `npm run build` | Fertige Version bauen |

Jeder Push auf `main` veröffentlicht die App über GitHub Pages. Der Projektname steht als `base` in `vite.config.ts`.

## Aufbau

- `src/db`: Datenbank, Datentypen, Standardwerte
- `src/logic`: Rechenlogik ohne Oberfläche, mit Tests
- `src/pages`: Bildschirme
- `src/components`: gemeinsame Bausteine und Pausentimer
