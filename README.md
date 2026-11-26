# PuntoCarburante

Sito statico. Il browser legge `public/data/comuni.json` e `public/data/prezzi.json` e calcola il confronto in locale. Lo ZIP include una rilevazione pubblicabile.

Contatti: PuntoCarburante@gmail.com

## GitHub Pages

Repository previsto: `PuntoCarburante/puntocarburante.github.io`. Indirizzo dopo la pubblicazione: https://puntocarburante.github.io/.

- Su GitHub, configurare Pages con **Source → GitHub Actions** e usare `main` come branch predefinito.
- Il workflow `pubblica.yml` si avvia su push a main, avvio manuale o alle 05:17, 11:17 e 17:17 UTC. Questi orari corrispondono alle 06:17, 12:17 e 18:17 italiane in inverno e un’ora più tardi in estate. GitHub può ritardare le esecuzioni pianificate.
- Il workflow rigenera i dati, controlla che il JSON sia completo (`scripts/verifica-dati.mjs`) e pubblica `public/`. Se la rigenerazione fallisce il job si ferma e resta online l'ultima pubblicazione riuscita; il `prezzi.json` incluso nel repository si pubblica solo con il primissimo deploy, lanciando a mano il workflow e mettendo la spunta a `primo_deploy`.
- I percorsi relativi supportano sia un dominio dedicato sia la sottocartella di un project site.
- Dopo il primo avvio manuale, confrontare `data/prezzi.json` e la data mostrata sul sito pubblico con il log del job. Configurare i tag visite solo con i valori del sito definitivo e aggiornare la relativa informativa.

## Avvio locale

```sh
python3 -m http.server 8000 --directory public
node scripts/aggiorna-dati.mjs --prova
```

Lo script richiede Node 20+ e rete. Senza `--prova` scrive il JSON.
`SPIEGAZIONE.md` conserva le note storiche sulle versioni precedenti.
