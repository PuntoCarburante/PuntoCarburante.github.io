# ⛽ PuntoCarburante

**Dove conviene fare il pieno, in Friuli-Venezia Giulia o in Slovenia?**

PuntoCarburante confronta il costo di un rifornimento tenendo conto dello sconto regionale FVG e, quando i percorsi sono disponibili per entrambi i distributori, del carburante consumato per il viaggio di andata e ritorno.

**[🚗 Apri PuntoCarburante](https://puntocarburante.github.io/)**

![Sito statico](https://img.shields.io/badge/sito-statico-137C68)
![PWA installabile](https://img.shields.io/badge/PWA-installabile-6C5BC4)
![GitHub Pages](https://img.shields.io/badge/hosting-GitHub%20Pages-24292F)

## Come si usa

1. **Scegli il comune di residenza** per applicare lo sconto della tua area. Se parti da un altro comune, puoi indicarlo a parte.
2. **Imposta il rifornimento** scegliendo benzina o gasolio, i litri e il consumo dell’auto.
3. **Confronta Italia e Slovenia**. Il sito mostra il costo totale, il risparmio stimato e i distributori selezionati. Puoi aprire la destinazione in Google Maps.

Puoi anche inserire un prezzo italiano visto alla pompa. Se manca un distributore italiano associato al prezzo, il confronto considera **solo il carburante per entrambi i Paesi**.

## Come funziona

PuntoCarburante è un sito statico in HTML, CSS e JavaScript. Il browser legge i dati pubblicati con il sito e fa i calcoli sul dispositivo, senza bisogno di un account. Puoi anche installarlo come web app da un browser compatibile.

GitHub Actions è programmato per preparare e pubblicare i dati **tre volte al giorno**. Le fonti sono **Osservaprezzi MIMIT** per l’Italia, **goriva.si** e **GOV.SI** per la Slovenia e **OSRM** per le stime dei tragitti. Nel menu trovi la data di preparazione dei dati del confronto.

> Il risparmio è una stima. Il distributore italiano suggerito è il più conveniente tra quelli confrontati. Pedaggi, vignetta e usura dell’auto restano fuori dal calcolo. Prima di partire, verifica il prezzo alla pompa e il percorso.

## Avvio locale

Servi la cartella `public/` con un server HTTP locale.

```sh
python3 -m http.server 8000 --directory public
```

Apri `http://localhost:8000`. Per verificare il file dei dati incluso nel repository, esegui `node scripts/verifica-dati.mjs`.

## Contatti

Sono **Thomas**. Ho creato PuntoCarburante per rispondere a una domanda pratica senza cercare i prezzi su più siti e fare i conti a mente ogni volta.

Hai trovato un prezzo o un percorso che non torna? Scrivimi indicando **comune, carburante e distributore**, così posso verificare.

**[✉️ PuntoCarburante@gmail.com](mailto:PuntoCarburante@gmail.com)** · [FAQ, fonti e privacy](https://puntocarburante.github.io/informazioni.html)
