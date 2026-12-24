# Aggiornamento v67 — unione del repository GitHub (v66) con la linea cloud PienoFVG (v29.6)

Data: 24 dicembre 2026.

La v67 unisce il sito del repository (`PuntoCarburante/PuntoCarburante.github.io`, arrivato alla v66) con gli aggiornamenti della linea cloud PienoFVG (v29.6). Base: la v66 di GitHub. Sopra: le funzioni e i testi della v29.6. Versione del sito: **67**.

## Cosa c'era di diverso su GitHub (v66)

- Marchio **PuntoCarburante**: titolo, testi, icone `puntocarburante-*.png`, manifest, README e SPIEGAZIONE propri.
- Meta tag di verifica **Google Search Console** in `index.html`.
- **Cloudflare Web Analytics** in `index.html` e `informazioni.html`, con controllo in `verifica-dati.mjs`.
- Layout e testi più recenti: sequenza a piena larghezza su desktop, colonne Italia/Slovenia, note sui totali, «Alternativa · prezzo da verificare», «Viaggio escluso per entrambi» e confronto sul **solo pieno** quando c'è un prezzo italiano scritto a mano.
- Soglia di convenienza espressa in litri.
- Service worker con pulizia anche delle vecchie cache `pienofvg:`.
- Workflow GitHub Actions con cron `17 5,11,17 * * *` (05:17, 11:17, 17:17 UTC), Node 22, nessuna dipendenza e nessun secret.
- Dati fermi al 14 dicembre 2026 con lo schema vecchio: prezzi sloveni regolati da GOV.SI (`ufficiale`, 8–14 dicembre), `slovenia.stazioni: 526`, nessun prezzo per singolo distributore, nessun candidato sloveno per comune.

## Cosa è stato unito nella v67

| File | Cosa è cambiato |
|---|---|
| `scripts/aggiorna-dati.mjs` | Pipeline v29.6: MIMIT + **goriva.si per singolo distributore** + OSRM. Shortlist di distributori sloveni entro 120 km per ogni comune (prezzo, km, minuti, «da verificare», «distanza stimata»). Niente GOV.SI come fonte di prezzi. User agent `puntocarburante-dati/1.0`. |
| `public/app.js` | Prezzi sloveni per distributore da shortlist, prezzo sloveno scritto a mano, due prezzi manuali indipendenti (`prezzo-it`, `prezzo-si`), reset al cambio di comune o carburante, riquadro Gemini con il prompt della v29.6. Resta il confronto sul solo pieno della v66. Rimossi `mostraPrezziUfficiali` e i riferimenti a GOV.SI. |
| `public/index.html` | Descrizione aggiornata, `?v=67`, note «media impianti» per la Slovenia, pannello «Inserisci un prezzo diverso» con due campi affiancati, riquadro «Stima dei prossimi giorni in Italia e Slovenia con Gemini». Restano tag Google, beacon Cloudflare e marchio. |
| `public/informazioni.html` | `?v=67`. «Come funziona» con il paragrafo Slovenia v29.6 (120 km, prezzi liberi dal 16 dicembre 2026, goriva.si, prezzo sloveno manuale indipendente). Fonti aggiornate: GOV.SI solo per la liberalizzazione, goriva.si per il prezzo di ogni distributore. Tre FAQ nuove (prezzo per distributore, stima Gemini, prezzi inseriti a mano). Privacy aggiornata: prezzi digitati, GitHub Actions con MIMIT + goriva.si + OSRM, **Cloudflare Web Analytics dichiarato**. |
| `public/styles.css` | Aggiunto lo stile `.advanced__fields`: due colonne su desktop, una colonna sotto i 640 px. |
| `public/sw.js` | Cache `puntocarburante:/:67` e guscio `?v=67`; restano prefisso, icone e pulizia vecchie cache. |
| `scripts/verifica-dati.mjs` | Controlli v29.6 su candidati italiani e sloveni, anagrafiche, distanze, tempi, marchi «da verificare» e «distanza stimata», più i controlli della v66 su tag Google e beacon Cloudflare. |
| `README.md` | Riscritto: novità della v67, come si usa, calcolo in Italia e in Slovenia, prezzi scritti a mano, stima Gemini, fonti, aggiornamento dati, struttura del repository, avvio locale, privacy, contatti. |
| `AGGIORNAMENTO-v67.md` | Questo documento. |
| `SPIEGAZIONE.md` | Resta il documento storico della linea GitHub fino alla v66; la storia della linea cloud e l'unione sono nella versione inclusa in `SPIEGAZIONE-PuntoCarburante-v67-unito.md` (e nello zip `PuntoCarburante-v67-unito-GitHub.zip`). |

Non toccati: `.github/workflows/pubblica.yml`, `public/manifest.webmanifest`, `public/menu.js`, `public/icons/*`, `public/data/comuni.json`, `scripts/build-data.mjs`, `CHANGELOG_V9.md`, `LICENZA-ICONE.md`, `.gitignore`, tag Google e beacon.

**Nota privacy.** Il beacon di Cloudflare era già nel repository, ma la vecchia informativa diceva che il sito non usa statistiche. La v67 dichiara Cloudflare Web Analytics (senza cookie, statistiche aggregate) e lo aggiunge fra i servizi coinvolti.

**Nota dati.** `public/data/prezzi.json` viene rigenerato da GitHub Actions a ogni pubblicazione (MIMIT, goriva.si, OSRM) e pubblicato su GitHub Pages. Il file incluso nel repository resta il vecchio file di ripiego della v66: lo script di aggiornamento lo sovrascrive prima della verifica. La versione aggiornata al 24 dicembre 2026 è nello zip.

## Pubblicazione

- Il workflow `.github/workflows/pubblica.yml` rigenera i dati, esegue `node scripts/verifica-dati.mjs` e pubblica `public/` su GitHub Pages.
- Nessun segreto e nessuna dipendenza npm sono necessari.
- Dopo l'aggiornamento del sito, conviene svuotare la cache del sito o aprire una finestra nuova per vedere subito `?v=67`.
