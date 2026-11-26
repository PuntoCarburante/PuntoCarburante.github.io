# Benzina FVG — modifiche v9 (bozza locale, 23 novembre 2026)

Base: archivio `benzina-fvg-sorgenti-2026-11-23-v8.zip`.

## Modifiche implementate

1. `public/app.js`: aggiornamento dei risultati **dopo** aver inserito nel modello i chilometri restituiti dalla richiesta slovena. Corretto il rischio di un verdetto basato sulla distanza precedente.
2. `src/worker.js`: endpoint Slovenia ora accetta `carburante=benzina|gasolio`; candidati filtrati per disponibilità del carburante selezionato. Il prezzo sloveno resta una mediana di controllo del carburante regolamentato, non un criterio di scelta dell'impianto.
3. `public/app.js`: al cambio di carburante la distanza automatica viene azzerata e il distributore viene ricercato di nuovo. Le richieste precedenti sono scartate tramite il contatore già esistente.
4. `src/worker.js`: una matrice stradale parziale non viene più trattata come classifica completa. In tal caso viene usata la stima dichiarata, non una falsa certezza sul più vicino.
5. `public/index.html`: limite minimo del prezzo italiano manuale allineato al controllo JavaScript (0,50 €/l).
6. `public/sw.js`: cache aggiornata a `benzina-fvg-v9-20261123` per invalidare la precedente.

## Controlli eseguiti

- `node --check` su `public/app.js`, `src/worker.js`, `public/sw.js`: superati.
- Parsing JSON di comuni e manifest: superato.

## Da verificare prima di un deploy

- API MIMIT, goriva.si, OSRM/Valhalla dal Worker reale.
- Disponibilità dei carburanti e regole effettive dei prezzi fuori autostrada; l'API non espone nel codice un attributo certo per escludere tutti i distributori autostradali.
- Distanza di ritorno: ancora stimata come due volte l'andata (non implementato routing separato).
- Sconti regionali vigenti: non verificati con fonte normativa aggiornata.
- Test browser e mobile, PWA offline e aggiornamenti; non eseguiti.
- Test automatici end-to-end non ancora presenti.

Questa è una versione intermedia migliorata, non un collaudo completo né una pubblicazione online.
