# Passi — prototipo (app)

PWA statica, zero framework, offline completa. Nome provvisorio: **Passi**.

## Struttura

```
app/
├── index.html            # tutte le schermate (sezioni mostrate dal router hash)
├── css/app.css           # design tokens (tema chiaro/scuro, colori semantici A/B/C/D)
├── js/app.js             # router, prefs leggibilità, dubbi, rendering contenuti, MathJax
├── data/contenuti.json   # i contenuti (procedura, formulario, traduttore, tavole, esempio)
├── sw.js                 # service worker: offline totale (bump VERSION a ogni deploy)
├── manifest.webmanifest
├── vendor/mathjax/       # MathJax 3.2.2 tex-svg, vendorizzato (niente CDN: offline)
└── icons/
```

I contenuti si modificano in `data/contenuti.json`, non nell'HTML («una fonte, molte viste»). Le formule: campo `tex` (LaTeX) + campo `say` (lettura vocale italiana curata a mano → `aria-label`).

## Provare in locale

```bash
python3 -m http.server 8123 --directory "/Users/mattiagavini/PROGETTO DSA/app"
```

poi <http://localhost:8123>. Il service worker gira anche su localhost.

## Installare su iPad

Serve un hosting statico **HTTPS** (es. GitHub Pages). Poi da Safari: Condividi → **Aggiungi a schermata Home**. Da lì funziona senza rete.

## Aggiornamenti / cache-busting

I sottofile sono versionati con una query `?v=N` (in `index.html` per `css/app.css` e `js/app.js`; in `app.js` per il fetch di `data/contenuti.json`; in `sw.js` la stessa `?v=N` è dentro `ASSETS`). **A ogni modifica di HTML/CSS/JS/JSON incrementa insieme:**
1. il numero `?v=N` (nei 3 punti sopra: index.html ×2, app.js ×1, sw.js ×3),
2. `VERSION` in `sw.js` (es. `passi-v0.1.14`).

Così il browser scarica i file nuovi (niente cache vecchia) e i dispositivi installati si aggiornano. `vendor/mathjax` non va versionato (non cambia).
