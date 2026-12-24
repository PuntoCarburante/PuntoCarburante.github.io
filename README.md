# ⛽ PuntoCarburante

**Dove conviene fare il pieno, in Friuli-Venezia Giulia o in Slovenia?**

PuntoCarburante è un sito statico che confronta il costo di un rifornimento in Friuli-Venezia Giulia e in Slovenia. Tiene conto dello sconto regionale FVG, del prezzo di ogni singolo distributore e del carburante consumato per il viaggio di andata e ritorno.

**[🚗 Apri PuntoCarburante](https://puntocarburante.github.io/)**

![Sito statico](https://img.shields.io/badge/sito-statico-137C68)
![PWA installabile](https://img.shields.io/badge/PWA-installabile-6C5BC4)
![GitHub Pages](https://img.shields.io/badge/hosting-GitHub%20Pages-24292F)
![Versione](https://img.shields.io/badge/versione-v67-104C45)

## Novità della v67

La v67 unisce il sito del repository GitHub (v66) con gli aggiornamenti della linea cloud (PienoFVG v29.6). In breve:

- **Prezzi sloveni per singolo distributore.** Dal 16 dicembre 2026 in Slovenia i prezzi sono liberi: ogni distributore fissa il proprio prezzo e può cambiarlo quando vuole, senza scadenze fisse. Il sito non usa più un prezzo regolato unico né i prezzi massimi GOV.SI: legge da **goriva.si** il prezzo di ogni impianto e, per ogni comune, prepara una shortlist di distributori sloveni entro 120 km di strada.
- **Due prezzi scritti a mano.** Nel pannello «Inserisci un prezzo diverso» ci sono due campi indipendenti: prezzo alla pompa in Italia e prezzo alla pompa in Slovenia. Puoi compilarne uno, l'altro o entrambi.
- **Stima Gemini estesa a Italia e Slovenia.** Il riquadro «Stima dei prossimi giorni in Italia e Slovenia con Gemini» copia una domanda già pronta che chiede come cambieranno nei prossimi giorni i prezzi nei due Paesi, di quanto e quale Paese converrà di più. La domanda ricorda che in Slovenia i prezzi sono liberi dal 16 dicembre 2026 e cita goriva.si e MIMIT.
- **Marchio PuntoCarburante.** Nome, testi, icone, manifest e pagine sono quelli di PuntoCarburante.
- **Brand e hosting di GitHub.** Restano il tag di verifica di Google Search Console, Cloudflare Web Analytics e il workflow di GitHub Actions.
- **Privacy aggiornata.** L'informativa dichiara Cloudflare Web Analytics (senza cookie, statistiche aggregate) e i nuovi trattamenti.

## Come si usa

1. **Scegli il comune di residenza** per applicare lo sconto della tua area. Se parti da un altro comune, puoi indicarlo a parte: il confronto ricalcola i distributori consigliati in Italia e in Slovenia.
2. **Imposta il rifornimento** scegliendo benzina o gasolio, i litri e il consumo dell'auto.
3. **Confronta Italia e Slovenia.** Il sito mostra il costo totale, il risparmio stimato e i distributori selezionati. Puoi aprire la destinazione in Google Maps.

Nelle opzioni puoi inserire un prezzo visto alla pompa:

- **Prezzo alla pompa in Italia**: sostituisce il prezzo italiano e non aggiunge il costo del viaggio. Lo sconto della tua area si applica anche a questo prezzo. In questo caso il confronto è sul **solo pieno** per entrambi i Paesi: anche il viaggio in Slovenia resta fuori dal totale.
- **Prezzo alla pompa in Slovenia**: sostituisce il distributore sloveno consigliato e non aggiunge il costo del viaggio per la Slovenia. Il lato italiano resta invariato.

I valori validi vanno da 0,50 a 3,50 €/l. Un valore fuori intervallo blocca il confronto e mostra un avviso sul campo. I due campi si svuotano quando cambi comune o carburante.

## Novità del calcolo

### Italia

Il calcolatore confronta i distributori MIMIT entro **50 km di strada** dalla località di partenza. Sceglie quello che costa meno considerando prezzo scontato, litri e carburante consumato all'andata e al ritorno. Se in zona non ci sono impianti con prezzi, usa la mediana degli impianti del comune e poi la media provinciale, indicando che è una stima. Un distributore più basso di oltre il 15% della media della sua provincia, o con un prezzo fermo da oltre un mese, non diventa il consiglio: compare come **alternativa da verificare** con la data dell'aggiornamento.

### Slovenia

Per la Slovenia il calcolatore confronta una shortlist di distributori entro **120 km di strada** dalla località di partenza. Per ogni distributore usa il prezzo reale letto da goriva.si, i chilometri e i minuti di andata e ritorno preparati in anticipo. Propone quello che costa meno fra quelli confrontati, **viaggio compreso**: prezzo del distributore per i litri da fare, più il carburante consumato all'andata e al ritorno. Se un prezzo è segnalato «da verificare», non diventa il consiglio quando c'è un'alternativa credibile. Pedaggi, vignetta e usura restano fuori dal calcolo. I minuti sono tempi di guida a traffico libero: in ora di punta possono essere più alti.

### Prezzo scritto a mano

Con un prezzo scritto a mano quel Paese usa il tuo valore al posto del distributore consigliato e non aggiunge il costo del viaggio. La stima per l'altro Paese resta quella automatica, salvo che anche l'altro campo sia compilato o che il prezzo italiano renda il confronto un «solo pieno». In quel caso il viaggio è escluso per entrambi.

### Stima dei prossimi giorni con Gemini

Il riquadro «Stima dei prossimi giorni in Italia e Slovenia con Gemini» compare quando ci sono entrambi i totali. Il pulsante «Copia la domanda e apri Gemini» copia negli appunti una domanda in italiano e apre Gemini. La domanda chiede:

- come cambieranno nei prossimi giorni i prezzi di benzina 95 o gasolio in Italia (Friuli-Venezia Giulia) e in Slovenia;
- se salgono, scendono o restano stabili, di quanto circa in €/l e quale dei due Paesi converrà di più;
- di usare notizie recenti, i dati di goriva.si e MIMIT, senza ripetere i prezzi di oggi;
- una risposta in massimo due frasi e 45 parole, con il link diretto alla fonte e la data dei dati, senza inventare fonti o date.

La domanda ricorda che in Slovenia dal 16 dicembre 2026 i prezzi sono liberi e ogni distributore può cambiarli quando vuole. Il calcolatore non invia nulla a Gemini: copia solo il testo.

## Fonti e aggiornamento dei dati

Le fonti del progetto sono:

- **Osservaprezzi carburanti del MIMIT** per i prezzi italiani e per le date di aggiornamento dei gestori;
- **goriva.si**, portale ufficiale dei prezzi carburanti della Repubblica di Slovenia, per il prezzo di ogni singolo distributore. Fonte: goriva.si;
- **GOV.SI** solo per le informazioni sulla regolazione e sulla liberalizzazione dei prezzi in Slovenia: non fornisce più prezzi al sito;
- **OSRM** su dati OpenStreetMap per le distanze e i tempi di percorrenza;
- **Regione autonoma Friuli-Venezia Giulia** per le aree e gli sconti della tessera carburanti;
- **Fluent Emoji di Microsoft** (licenza MIT) per le icone SVG.

GitHub Actions prepara e pubblica i dati **tre volte al giorno** (05:17, 11:17 e 17:17 UTC) con il workflow [`.github/workflows/pubblica.yml`](.github/workflows/pubblica.yml). Il workflow:

1. esegue `node scripts/aggiorna-dati.mjs` con Node 22 e rigenera `public/data/prezzi.json` da MIMIT, goriva.si e OSRM;
2. esegue `node scripts/verifica-dati.mjs`, che controlla il file dei prezzi (225 comuni, candidati italiani e sloveni, anagrafiche, distanze, tempi, marchi «da verificare» e «distanza stimata») e la presenza del tag Google in `index.html` e del beacon Cloudflare in `index.html` e `informazioni.html`. Se il controllo fallisce, il workflow non pubblica;
3. carica `public/` e lo pubblica su GitHub Pages.

Non servono dipendenze npm né secret. Se la rigenerazione dei dati fallisce, il workflow non rimette online dati vecchi: resta l'ultima pubblicazione riuscita. Per il primissimo deploy si può lanciare il workflow a mano con l'opzione `primo_deploy`, che pubblica il JSON già incluso nel repository.

## Struttura del repository

| File o cartella | Ruolo |
|---|---|
| `.github/workflows/pubblica.yml` | Aggiorna i dati, li verifica e pubblica `public/` su GitHub Pages |
| `public/index.html` | Pagina del calcolatore: form, confronto, riquadro Gemini, menu |
| `public/informazioni.html` | Come funziona, fonti, FAQ, privacy |
| `public/app.js` | Stato, combobox, calcolo, rendering |
| `public/styles.css` | Stili del sito |
| `public/menu.js` | Apertura e chiusura del menu laterale |
| `public/sw.js` | Service worker: copia offline di pagine, dati e icone |
| `public/manifest.webmanifest` | Nome, colori e icone della web app installabile |
| `public/data/comuni.json` | 225 comuni FVG con area di sconto, provincia e coordinate |
| `public/data/prezzi.json` | Dati generati: prezzi e candidati per comune, anagrafiche degli impianti |
| `public/icons/` | Logo e icone PuntoCarburante in PNG, più le icone SVG delle emoji |
| `scripts/aggiorna-dati.mjs` | Pipeline dati: MIMIT, goriva.si e OSRM |
| `scripts/verifica-dati.mjs` | Controlli prima della pubblicazione |
| `scripts/build-data.mjs` | Genera `public/data/comuni.json` da Regione FVG (aree di sconto), elenco ISTAT dei comuni e coordinate (Wikipedia, con ripiego su MIMIT) |
| `README.md` | Questo file |
| `SPIEGAZIONE.md` | Documento tecnico storico del progetto fino alla v66 |
| `AGGIORNAMENTO-v67.md` | Cosa c'era su GitHub, cosa è stato unito nella v67 e come funziona la pubblicazione |
| `LICENZA-ICONE.md` | Licenza MIT delle icone Fluent Emoji |
| `CHANGELOG_V9.md` | Archivio storico delle modifiche della v9 |

## Avvio locale

Non servono installazioni: sono file statici e script Node con moduli integrati.

```sh
python3 -m http.server 8000 --directory public
```

Apri `http://localhost:8000`. Per rigenerare e verificare il file dei dati (serve Node 22 o successivo):

```sh
node scripts/aggiorna-dati.mjs
node scripts/verifica-dati.mjs
```

`node scripts/aggiorna-dati.mjs --prova` stampa un riepilogo senza scrivere il file. La pipeline interroga MIMIT, goriva.si e OSRM: serve una connessione a Internet.

## Privacy

Per usare il calcolatore non serve un account. Comune di residenza, comune di partenza, litri, consumo e prezzi digitati restano nel browser e vengono usati per i conti. La web app può salvare una copia offline sul dispositivo. Il sito usa Cloudflare Web Analytics per statistiche aggregate senza cookie e un tag di verifica di Google Search Console. I collegamenti a Google Maps e Gemini aprono servizi esterni solo quando li apri tu. Tutti i dettagli sono nella pagina [Informazioni e privacy](https://puntocarburante.github.io/informazioni.html#privacy).

## Contatti

Sono **Thomas**. Ho creato PuntoCarburante per rispondere a una domanda pratica senza cercare i prezzi su più siti e fare i conti a mente ogni volta.

Hai trovato un prezzo o un percorso che non torna? Scrivimi indicando **comune, carburante e distributore**, così posso verificare.

**[✉️ PuntoCarburante@gmail.com](mailto:PuntoCarburante@gmail.com)** · [FAQ, fonti e privacy](https://puntocarburante.github.io/informazioni.html)
