> **Archivio storico fino alla v21.** La configurazione corrente della v22 è nel README. Le API, l’hosting e i flussi dati descritti nelle sezioni storiche appartengono alle versioni precedenti.

> **Cosa c’è nella v22.** Il proxy Worker non esiste più: `src/worker.js`, `wrangler.jsonc`, `deploy.manifest.json` e la dipendenza `wrangler` sono stati rimossi. Il progetto è `public/` (il sito), `scripts/` (la pipeline dei dati) e `.github/workflows/pubblica.yml` (aggiornamento e pubblicazione).

# PienoFVG — come funziona il sito, nel dettaglio

Documento tecnico del comparatore **Italia (Friuli-Venezia Giulia, con sconto regionale) vs Slovenia**, viaggio incluso.

Aggiornato alla versione pubblicata il **24 novembre 2026** (v10, nome **PienoFVG**), dopo la revisione funzionale, i due giri di semplificazione dell'interfaccia, il restyle e l'arrivo del prezzo massimo ufficiale sloveno. Il changelog completo è in fondo.

---

## 1. Cosa fa il sito

Dato un comune di residenza in FVG, il sito risponde a una domanda sola:

> Con la tessera regionale conviene fare il pieno in Italia, oppure conviene attraversare il confine sapendo che il carburante costa meno ma il viaggio si paga?

Tre ingredienti:

1. **il prezzo scontato italiano** alla pompa (prezzo del comune − contributo regionale);
2. **il prezzo sloveno** regolato, fuori autostrada;
3. **il costo del viaggio** A/R fino al distributore sloveno più vicino *su strada*, calcolato col consumo dichiarato.

La pagina si apre con i prezzi già in tabella e una domanda: *"Dove abiti?"*. Appena la risposta c'è, alle due righe iniziali se ne aggiunge una terza con lo sconto della tua area e il prezzo finale. Il verdetto con il risparmio complessivo arriva quando ci sono tutti e tre gli ingredienti: **senza il viaggio non c'è verdetto**.

Sito pubblico: <https://pienofvg.freebuff.page> (ambiente *production* del progetto Sites `994223e5-56bc-4183-b167-ae187d8565cf`; l'indirizzo `site-28ce232aeb…` resta attivo come anteprima)

---

## 2. Architettura

Nessun framework, nessun build step per il frontend: **HTML + CSS + JS puri**. Nella v21 c’era anche un **Cloudflare Worker** (`src/worker.js`) che serviva gli asset e faceva da proxy verso le fonti di prezzo; la v22 lo ha rimosso e precalcola i dati in GitHub Actions.

```
browser
  │
  ├── GET /                 → Worker → env.ASSETS.fetch() → public/index.html
  ├── GET /styles.css       → ASSETS
  ├── GET /app.js           → ASSETS
  ├── GET /data/comuni.json → ASSETS (225 comuni, 20 KB)
  ├── GET /informazioni     → ASSETS (come funziona, fonti, FAQ, privacy)
  │
  ├── GET /api/fvg?carburante=…      → media regionale FVG (MIMIT)
  ├── GET /api/slovenia-ufficiale    → prezzo massimo ufficiale (GOV.SI)
  ├── GET /api/italia?comune=…&prov=…&carburante=…  → mediana del comune (MIMIT)
  └── GET /api/slovenia?lat=…&lng=…&carburante=…  → prezzo regolato + distributore più vicino (goriva.si + OSRM)
```

### File del progetto

| File | Ruolo |
|---|---|
| `src/worker.js` | Worker: routing `/api/*`, tre fonti dati, distanze OSRM, cache in memoria (max 250 voci), validazione parametri |
| `public/index.html` | Struttura: hero col marchio, fascia prezzi con la domanda del comune e le due tabelle, form (carburante / pieno / viaggio), pannello risultati con il link a Maps, menu laterale |
| `public/styles.css` | Design system: variabili colore, card, combobox, tabelle di confronto, barre, sezioni espandibili, evidenza dei campi non validi, menu laterale e pagina Informazioni |
| `public/informazioni.html` | Pagina Informazioni: come funziona, fonti, FAQ, privacy, contatti; stesso hero e stesso CSS della home |
| `public/menu.js` | Apre e chiude il menu laterale (`<dialog>`), chiude con Esc o clic sullo sfondo |
| `public/app.js` | Stato, combobox, chiamate API con contatori anti-race, calcolo, rendering |
| `public/data/comuni.json` | 225 comuni FVG con `{nome, istat, area, prov, lat, lng}` |
| `public/manifest.webmanifest` | Nome, colori e icone dell'app: è il file che rende il sito installabile |
| `public/sw.js` | Service worker: tiene una copia del guscio per l'uso senza rete; `/api/*` mai in cache |
| `public/icons/` | Logo `logo-pienofvg.png` (144 px, 12,9 KB, il disegno originale) e icone PNG 192, 512, 512 maskable, apple-touch 180, favicon 32 |
| `public/icons/emoji/` | 10 icone SVG della famiglia **Fluent Emoji** di Microsoft (licenza MIT): pompa, fusto, segnaposto, trofeo, mappa, libri, fumetto, lucchetto, abaco, busta. Da 0,6 a 5,4 KB l'una, **19 KB in totale**, nel guscio offline |
| `scripts/build-data.mjs` | Pipeline che genera `comuni.json` (aree, nomi, coordinate) |
| `deploy.manifest.json` | Manifest di deploy su Freebuff Sites |
| `wrangler.jsonc` | Config per il dev locale (`wrangler dev`) |
| `package.json` | Script `dev` e `build:data`, unica dipendenza: `wrangler` |

---

## 3. Lo sconto regionale FVG

Il contributo della Regione Autonoma Friuli-Venezia Giulia (LR 14/2010) è **già applicato alla pompa** per i residenti: il cliente paga direttamente il prezzo ridotto, la Regione rimborsa il gestore. Il sito ricostruisce il prezzo che l'utente vede davvero al distributore, non aggiunge uno sconto a un prezzo pieno.

Valori per **area di contribuzione** e carburante (€/litro):

| Area | Benzina | Gasolio |
|---|---|---|
| Area 0 (confine e zone svantaggiate) | 0,39 | 0,30 |
| Area 1 (zone con disagio) | 0,29 | 0,20 |
| Area 2 (resto del territorio) | 0,22 | 0,16 |

Ai veicoli **ibridi o a basse emissioni** spetta un ulteriore **+0,05 €/l** su entrambi i carburanti.

```js
const SCONTI = {
  0: { benzina: 0.39, gasolio: 0.3 },
  1: { benzina: 0.29, gasolio: 0.2 },
  2: { benzina: 0.22, gasolio: 0.16 },
};
const BONUS_IBRIDA = 0.05;
```

```
sconto = SCONTI[area][carburante] + (ibrida ? 0.05 : 0)
```

**L'area arriva solo dal comune**, non si sceglie più a mano: ogni record di `comuni.json` porta il campo `area`, e scegliendo il comune `stato.area = c.area`. La selezione manuale (interruttore "Conosco già la mia area") è stata rimossa in questa versione: era un modo per introdurre un dato scollegato dal comune e rendeva ambigua la riga di confronto.

Ripartizione dei 225 comuni: **76 in Area 0, 83 in Area 1, 66 in Area 2**.

---

## 4. I due prezzi italiani: media regionale e mediana comunale

Sono due statistiche diverse, e il sito le tiene distinte di proposito.

### 4.1 Media regionale — `/api/fvg`

Serve la fascia prezzi **prima** che l'utente scelga il comune: una richiesta sola vale per tutta la regione.

```
POST https://carburanti.mise.gov.it/ospzApi/search/area
{ "region": 15, "province": "", "town": "", "fuelType": "1-x" }
```

Provincia e comune vuoti significano "tutta la regione". Verificato: la risposta contiene **466 impianti**, di cui **411 con un prezzo valido** per la benzina, e la somma delle quattro province (UD 219 + GO 41 + TS 33 + PN 118) dà esattamente 411 con la stessa media — quindi il filtro non tronca e non pagina.

```js
const self = prezzi.filter((f) => f.isSelf);
const usati = self.length >= 2 ? self : prezzi;
return { media: +(usati.reduce((s, f) => s + f.price, 0) / usati.length).toFixed(3), … };
```

Qui si usa la **media aritmetica** (non la mediana) e la risposta lo dichiara: `"fonte": "MIMIT — media aritmetica FVG"`. È una media semplice dei prezzi rilevati, non ponderata sui litri venduti: dichiararlo evita di spacciare un indicatore per un dato di mercato.

### 4.2 Mediana comunale — `/api/italia`

È il prezzo che serve al calcolo e alla riga "il tuo comune":

```js
for (const imp of impianti)
  for (const f of imp.fuels || []) {
    if (f.fuelId !== fuelId || !Number.isFinite(f.price)) continue;
    if (f.price < 0.9 || f.price > 3.5) continue;    // filtro anti-outlier
    prezzi.push({ price: f.price, isSelf: !!f.isSelf, id: imp.id });
  }

const self = prezzi.filter((p) => p.isSelf);
const usati = self.length >= 2 ? self : prezzi;      // preferisce il self service
```

1. si scartano i prezzi fuori da **0,9 – 3,5 €/l**;
2. se ci sono **almeno due prezzi self service** si usa solo quello (modalità più diffusa, confronto omogeneo), altrimenti tutti;
3. il valore è la **mediana** (media dei due centrali se pari);
4. `impianti` conta **gli impianti i cui prezzi sono stati usati**, non tutti quelli restituiti.

> Nel JSON la chiave si chiama ancora `media` per non rompere il contratto dell'API, ma il valore *è* una mediana e l'interfaccia dice "mediana".

**Perché due statistiche.** La media regionale descrive il territorio, la mediana comunale descrive la tua pompa. Metterle una sopra l'altra nella stessa tabella è utile solo se sono etichettate: "media regionale" e "Area 0 − 0,390" sulla riga del comune.

### 4.3 Il prezzo inserito a mano

Nella sezione espandibile *"Inserisci un prezzo italiano diverso"*, ha precedenza sulla mediana:

```js
const prezzoPompa = stato.prezzoManualeErrato
  ? null                                             // valore non valido: blocca tutto
  : Number.isFinite(stato.prezzoManuale) ? stato.prezzoManuale : it?.media ?? null;
```

Un valore fuori da **0,50 – 3,50 €/l** (o non numerico) non ripiega in silenzio sulla mediana: imposta `prezzoManualeErrato`, il campo prende `aria-invalid="true"`, il verdetto diventa *"Controlla i valori"* e i totali spariscono.

### 4.4 Se il comune non ha prezzi: il ripiego provinciale

Quando per il comune non arriva nessun impianto (o nessun prezzo valido), il Worker prova in ordine:

1. **stesso comune nell'elenco regionale**: scarica una volta gli impianti di tutta la regione e li filtra per indirizzo, tenendo quelli la cui località corrisponde al nome del comune (confronto senza accenti, maiuscole e punteggiatura);
2. **media provinciale**: se ancora non c'è niente, calcola la media aritmetica di tutti gli impianti della provincia e la restituisce con un campo in più, `provinciaStima: "GO"`.

Il resto della risposta non cambia (`media`, `min`, `max`, `impianti`), quindi il client non ha un caso speciale: quando vede `provinciaStima` scrive nella nota della card **"Prezzo stimato. Media provinciale di Gorizia: 1,934."** e nella riga del comune **"Media provinciale di Gorizia"**. Verificato: Dolegna del Collio (GO) → 1,934 su 41 impianti; Dogna (UD) → 1,937 su 219.

---

## 5. Il prezzo sloveno

### 5.1 Fonte e natura del prezzo

**goriva.si**. In Slovenia i prezzi di benzina e gasolio **fuori autostrada sono regolati**: identici in tutto il Paese, cambiano per decisione amministrativa (in genere ogni due settimane). Non serve cercare "il distributore più economico".

```js
GET https://goriva.si/api/v1/search/?position=46.0635,13.2358&radius=60000
```

La risposta ha `results[]` con `name`, `address`, `zip_code`, `direction`, `lat`, `lng`, `distance` (metri in linea d'aria) e `prices` (chiavi `"95"`, `"dizel"`).

### 5.2 Pulizia dei dati

Filtro **0,5 – 3,5 €/l**: alcune schede contengono valori rotti (per esempio `0.001`). Il prezzo mostrato è la **mediana** di tutti i prezzi validi nel raggio, coerente col fatto che il prezzo regolato è unico.

### 5.3 Raggio progressivo

`radius` = 60 km → 120 km → 250 km: un comune interno (per esempio in Carnia) può non avere distributori sloveni entro 60 km.

### 5.4 Quale distributore?

Il distributore indicato è **il più vicino su strada**, non in linea d'aria: vicino al confine un impianto a 5 km in linea d'aria può essere a 30 km di tornanti.

1. si tengono solo gli impianti che **vendono il carburante selezionato** (`carburante=benzina|gasolio`), con prezzo valido **e** coordinate valide;
2. si **ordinano per distanza in linea d'aria** e si prendono i primi **20**;
3. si chiede a OSRM la matrice delle distanze **stradali** dall'origine a quei 20;
4. si sceglie il **minimo fra i soli valori finiti e positivi**, ma soltanto se OSRM ha risposto per **tutti** i candidati;
5. se la matrice è incompleta o nessuno è raggiungibile su strada, si usa il primo per distanza aerea con stima × 1,4 e `stima: true`. Una matrice parziale non viene più letta come classifica completa: meglio una stima dichiarata che un "più vicino" falso.

```js
const validi = Array.isArray(metri)
  ? metri.map((m, i) => ({ m, i })).filter(({ m }) => Number.isFinite(m) && m > 0)
  : [];

if (validi.length && validi.length === candidati.length) {
  const best = validi.reduce((a, b) => (a.m <= b.m ? a : b));
  scelto = candidati[best.i];
  andataKm = best.m / 1000;
} else { /* primo candidato per distanza aerea, andataKm = distanza × 1,4, stima = true */ }
```

Questo blocco corregge un bug della prima versione: se OSRM restituiva `null` per il primo candidato, il vecchio ciclo confrontava con `null` (che vale 0) e produceva **0 km**, cioè un confronto senza viaggio.

Limite dichiarato: 20 candidati non garantiscono matematicamente il minimo assoluto, ma il più vicino è sempre nei primi 20 per distanza aerea.

### 5.5 Il prezzo massimo ufficiale sloveno (GOV.SI)

Accanto al prezzo dell'API, il sito mostra il **prezzo massimo ufficiale** pubblicato dal governo sloveno, che è il tetto di legge per il fuori autostrada.

`GET /api/slovenia-ufficiale` legge la pagina <https://www.gov.si/teme/cene-naftnih-derivatov/>, tiene solo le tabelle che parlano di **NMB 95** e **dizel**, estrae le righe con tre celle del tipo `od 24. 11. do 30. 11. 2026` e restituisce:

```json
{ "attuale": { "dal": "2026-11-24", "finoAl": "2026-11-30", "benzina": 1.413, "gasolio": 1.738 },
  "prossimo": null }
```

- `attuale` è il periodo che contiene oggi, `prossimo` il primo periodo futuro se il governo lo ha già pubblicato (di norma il giovedì).
- Risposta in cache per **un giorno** (`gov-si:AAAA-MM-GG`): la tabella cambia una volta a settimana.
- Se la tabella non viene riconosciuta l'endpoint risponde `502` e la pagina scrive *"Prezzo e scadenza da verificare su GOV.SI"* col link alla fonte.
- Quando `prossimo` esiste il riquadro lo mostra e nasconde il riquadro Gemini; quando manca compare **"Stima della prossima settimana con Gemini"**, con una domanda già pronta da copiare (nessun dato inventato, obbligo di dichiarare la fonte e la data) e il link a Gemini.

---

## 6. Le distanze (OSRM, con tre ripieghi)

### 6.1 La chiamata

```
GET https://router.project-osrm.org/table/v1/driving/{lng,lat};{lng,lat};…?sources=0&annotations=distance
```

- punti in ordine **longitudine,latitudine** (convenzione GeoJSON di OSRM), 5 decimali;
- `sources=0` limita il calcolo alla prima riga (origine → destinazioni);
- `distances[0]` è un array in **metri**; il primo elemento (origine→origine) viene scartato con `slice(1)`.

### 6.2 L'header User-Agent

```js
const UA = "benzina-fvg/0.1 (confronto prezzi carburanti FVG)";
```

Senza `user-agent` esplicito il runtime Cloudflare viene respinto con **403** dal servizio OSRM pubblico.

### 6.3 Catena di ripiego

1. `router.project-osrm.org`;
2. `routing.openstreetmap.de/routed-car/table/v1/driving/`;
3. **Valhalla** (`sources_to_targets`, POST, `costing: "auto"`, km → ×1000);
4. distanza in linea d'aria × **1,4**, con `stima: true` che l'interfaccia mostra come "(stima approssimativa: verifica i km A/R)".

Tutto tracciato in `diagnostica` con `debug=1`.

### 6.4 Km A/R

```
andataKm  = metri / 1000
ritornoKm = andataKm × 2
```

`ritornoKm` viene arrotondato e **precompilato** nel campo "Viaggio A/R", modificabile.

---

## 7. Il calcolo completo

Prima di ogni formula c'è un **cancello di validità**:

```js
const valido =
  Number.isFinite(stato.litri) && stato.litri >= 1 && stato.litri <= 200 &&
  Number.isFinite(stato.consumo) && stato.consumo >= 3 && stato.consumo <= 40 &&
  !stato.prezzoManualeErrato;
```

```
sconto             = SCONTI[area][carburante] + (ibrida ? 0,05 : 0)
prezzoPompa        = prezzoManuale ?? medianaComune
prezzoEff          = prezzoPompa − sconto
totaleIT           = valido ? prezzoEff × litri : null

prezzoSI           = (carburante == gasolio) ? gasolioSI : benzinaSI
totaleCarburanteSI = valido ? prezzoSI × litri : null
litriViaggio       = valido && km valido ? kmAR / consumo : null
costoViaggio       = litriViaggio × prezzoSI
totaleSI           = (totaleCarburanteSI ≠ null && costoViaggio ≠ null)
                     ? totaleCarburanteSI + costoViaggio
                     : null            ← senza viaggio NON si confronta

differenza          = totaleIT − totaleSI
```

### Il criterio del verdetto

- `differenza > 0,05 €` → **Conviene la Slovenia**, si risparmia `differenza`;
- `differenza < −0,05 €` → **Conviene l'Italia**, si risparmia `−differenza`;
- fra −0,05 e +0,05 → **"Praticamente identici"** (soglia anti-rumore).

### Due esempi con numeri tondi (illustrativi)

**A — il viaggio non si ripaga.** Benzina, Area 0 (sconto 0,39), pompa 1,80 €/l → effettivo **1,41 €/l**; Slovenia 1,44. 50 litri: Italia 70,50 €; Slovenia 72,00 € + viaggio (22 km A/R, 15 km/l → 1,47 l × 1,44 = 2,11 €) = 74,11 € → conviene l'Italia di 3,61 €, e il pareggio non viene mostrato come soglia (il litro sloveno non costa meno).

**B — il viaggio si ripaga col pieno grande.** Pompa 1,95 → effettivo 1,56; Slovenia 1,44; risparmio 0,12 €/l. Italia 78,00 €; Slovenia 72,00 + 2,12 = 74,12 € → conviene la Slovenia di 3,88 €, pareggio a 2,12 / 0,12 ≈ 21,6 litri.

### Il punto di pareggio

```
sogliaLitri = costoViaggio / (prezzoEff − prezzoSI)
```

Espresso come **"la Slovenia conviene oltre N litri"** al decimo, perché al litro esatto di soglia il risparmio è zero. Tre casi: costo viaggio 0 → confronto al litro; risparmio ≤ 0 → "il viaggio non si ripaga"; altrimenti → soglia.

### Il badge del risparmio nelle tabelle

Non è un calcolo a sé: è la differenza fra la riga più economica e la **seconda più economica** fra quelle visibili.

```
risparmio = prezzo(2ª riga) − prezzo(1ª riga)      es. 1,541 − 1,444 = 0,097 €/l
```

Con **tre** righe visibili (comune scelto) il badge compare sulla riga vincente e si sposta su quella del comune se è il comune a vincere. Con **due** righe (nessun comune) non compare: confrontare la media regionale con la Slovenia darebbe un risparmio che nessuno incassa, perché il prezzo di partenza reale è quello del proprio distributore.

---

## 8. L'interfaccia

### 8.1 Struttura della pagina

1. **Hero** compatto col marchio **PienoFVG** (logo + tagline) e il pulsante del menu: titolo e una riga di spiegazione.
2. **Fascia prezzi** ("Prezzi alla pompa, subito ⛽"):
   - **📍 Dove abiti?** con il combobox dei comuni, in cima, prima delle tabelle;
   - due tabelle affiancate, **⛽ Benzina** e **🛢️ Gasolio**, ognuna con tre righe potenziali:
     `🇮🇹 Friuli-Venezia Giulia · media regionale` → `📍 <comune> · Area N − sconto` → `🇸🇮 Slovenia · fuori autostrada`;
     la riga del comune è nascosta finché non c'è un comune;
   - badge con il risparmio in €/l sulla riga più economica, quando ci sono tre righe;
   - riga finale con le fonti.
3. **Form** in due blocchi: **⛽ Carburante** (benzina/gasolio, ibrida, prezzo manuale in `<details>`) e **🧾 Quanti litri devi fare?** (un solo campo, precompilato a **50 litri**, poi **🚗 Il viaggio**: partenza, consumo, km A/R).
4. **Risultati**: verdetto con due barre proporzionali, due card di dettaglio (🇮🇹 **ITALIA** / 🇸🇮 **SLOVENIA** nei bollini, titoli senza icona per simmetria), riga del pareggio, fonti in `<details>`.
5. **Link a Google Maps** sotto la nota della card slovena, quando il distributore è individuato.
6. **Menu laterale** (`<dialog>`): Calcolatore, Scrivimi, Come funziona, Fonti, FAQ, Privacy. Le ultime quattro portano a `/informazioni` con l'ancora giusta.
7. **Pagina `/informazioni`**: come funziona il calcolo, fonti, FAQ, privacy e contatti, con lo stesso hero, lo stesso menu e lo stesso CSS della home.

I numeri dei passi sono stati tolti: con il comune fuori dal form, un "passo 1" che vive altrove confondeva.

### 8.2 Il campo del comune

- prima cosa della pagina, larghezza massima 34rem, icona a segnaposto;
- **selezione automatica del testo al clic**: se il campo contiene già un comune valido, un clic seleziona tutto e la prima lettera digitata lo sostituisce — non serve cancellare "Monfalcone" carattere per carattere. Se invece stai correggendo una lettera, un secondo clic posiziona il cursore;
- la lista si apre al focus con i comuni che **iniziano** col testo, poi quelli che lo **contengono**, massimo **8**, ognuno col badge `Area N`;
- **scegliendo una voce la tastiera virtuale si chiude**: il campo perde il focus (`input.blur()`), altrimenti resterebbe aperta sopra le tabelle appena aggiornate;
- frecce ↑↓, **Invio** per scegliere, **Esc** per chiudere; `mousedown` (non `click`) sulle voci così la scelta precede il `blur`;
- se il testo corrisponde esattamente a un comune viene accettato anche senza scegliere dalla lista;
- `role="combobox"`, `role="listbox"`, `aria-expanded`, `aria-activedescendant`: funziona da tastiera e con screen reader.

### 8.3 "Parti da" e il blocco del viaggio

- È un campo **visibile** dentro 🚗 Il viaggio (non più in *Opzioni avanzate*), prima di consumo e km: la partenza è la causa, i km la conseguenza.
- È **disabilitato** finché non c'è un comune, con placeholder "Come il comune di residenza": senza residenza non ha senso.
- Scegliendo la residenza viene riempito col nome del comune; svuotandolo si torna a partire da casa (`localitaPartenza()` → `stato.partenza ?? stato.comune ?? null`).
- Cambiare la partenza ricalcola **solo** la tratta slovena (`ricaricaSlovenia()`), non il prezzo italiano.
- Svuotare il comune azzera la partenza, la ridisabilita e nasconde la riga locale nelle tabelle.

### 8.4 Residenza vs partenza

| | Residenza | Partenza |
|---|---|---|
| decide | area di contribuzione e sconto | distanza e distributore sloveno |
| default | — | uguale alla residenza |
| cambiandola | si aggiorna lo sconto e la partenza torna a casa | cambia solo la tratta slovena |

### 8.5 Stati e messaggi

| Situazione | Cosa dice |
|---|---|
| litri/consumo/prezzo/km non validi | "Controlla i valori / Correggi i campi evidenziati" |
| nessun comune/prezzo scelto | "Per iniziare / Scrivi il tuo comune" |
| nessun dato e nessun errore | "In attesa dei dati / Sto recuperando i prezzi…" |
| nessun totale e una fonte in errore | "Dati non disponibili / Controlla il comune o scrivi il prezzo" |
| manca il prezzo sloveno perché sta caricando | "In attesa dei dati / Sto recuperando il prezzo sloveno…" |
| prezzo sloveno in errore o assente | "Slovenia non disponibile / Confronto non possibile" |
| prezzo sloveno presente ma **manca il viaggio** | "Manca il viaggio A/R / Scrivi i km del viaggio" |
| manca il prezzo italiano | "Manca il prezzo italiano / Scrivitelo o scegli il comune" |
| differenza entro ±0,05 | "Praticamente identici" |
| altrimenti | "Conviene la Slovenia / Risparmi X €" oppure "Conviene l'Italia / Risparmi X €" |

Nelle tabelle, la riga del comune mostra `…` mentre carica, `Non disponibile` se la fonte risponde con errore, `—` se manca lo sconto.

### 8.6 Design

- **palette**: verde **`--verde #137c68`** e verde profondo **`--verde-scuro #104c45`** per hero, Italia e marchio; verde chiarissimo **`--verde-soft #e3f3ee`** per badge e tinte; blu `--blu #2b4bab` per la Slovenia; fondo **`#f5f8f6`**, linee **`#dbe7e1`** e **`#e6eeea`**. Gli stessi valori stanno in `theme-color`, nel manifest e in `background_color`, così la barra del telefono non stacca dall'intestazione;
- **tabelle leggere**: bordo tenue, nessuna ombra, titoli in minuscolo (`⛽ Benzina`), righe da 0,6rem, numeri a peso 650, riga del comune con tinta appena accennata e barretta verde a sinistra (non più blocco verde pieno);
- **badge** chiaro verde con il risparmio (`− 0,097 €/l`), non più pillola verde piena con "meno cara";
- **marchio**: il **disegno originale** (pompa con display e tastierino, pistola, strada con freccia) in PNG **144×144, 12,9 KB**, su fondo bianco arrotondato accanto a *PienoFVG*: è la versione ottimizzata dei 662 KB del tracciato SVG di partenza, con lo stesso aspetto. Un ridisegno vettoriale a mano è stato provato e scartato perché non identico all'originale; le icone dell'app restano PNG (192, 512, maskable, apple-touch, favicon);
- **icone in SVG, niente emoji**: bandierine Italia/Slovenia disegnate (righe, barre, bollini, verdetto) e tutti i marcatori come file SVG della famiglia **Fluent Emoji** di Microsoft, licenza MIT con credito nella pagina Informazioni: pompa (Benzina e campo litri), fusto (Gasolio), segnaposto (il tuo comune), trofeo (verdetto), mappa (link al percorso), libri, fumetto, lucchetto, abaco, busta (menu). Motivo: su Windows le bandiere emoji diventano le lettere "IT"/"SI" e su alcuni sistemi manca il font emoji, quindi il disegno cambiava o spariva. Ora sono **file serviti dal sito**, identici su ogni dispositivo e disponibili anche offline; i due titoli delle card sono senza icona, per non avere una coppia asimmetrica;
- **scala del sito**: base **16 px** sul telefono, poi **17,5 px da 1280**, **19 px da 1440** e **21 px da 1750** di larghezza (stessa idea usata su PizzaMetria). Tutto ciò che è in `rem` — testi, spaziature, raggio, icone — cresce insieme, quindi su PC la pagina non resta a misura di telefono. Perché funzioni, il `body` è dichiarato in **`1rem`** e non in `16px`: con un valore in px la base crescerebbe ma il testo resterebbe fermo;
- **icone dei marcatori**: `width: max(20px, 1.35em)` — su PC arrivano a **25–28 px** (misurati: 25 px a 1440, 28 px a 1920), sul telefono restano 20–21 px;
- **campi di testo**: le due icone dentro i campi (segnaposto del comune, automobile di "Parti da") sono le stesse icone Fluent del resto della pagina, a 20 px (`1.25rem`), con il padding del campo portato a `2.55rem`; quando "Parti da" è disabilitato l'automobile va in scala di grigi (`filter: grayscale(1)`), così non sembra un campo attivo;
- **responsive**: tabelle affiancate sopra 640 px, impilate sotto; form e risultati in colonna sotto ~980 px;
- **campi non validi**: `input[aria-invalid="true"] { outline: 2px solid #b42318 }`.

### 8.7 Link al percorso su Google Maps

Quando il distributore sloveno è individuato, sotto la nota della card compare **🗺️ Apri il percorso su Google Maps**. L'URL usa l'API ufficiale senza chiave:

```
https://www.google.com/maps/dir/?api=1
  &origin=<lat,lng della partenza>
  &destination=<lat,lng del distributore>
  &travelmode=driving
```

- l'**origine è la località scelta in "Parti da"** (non il comune di residenza): se cambi partenza, il link cambia da solo;
- il link è `<a target="_blank" rel="noreferrer">` e viene nascosto se mancano le coordinate dell'impianto o della partenza;
- per costruirlo servono le coordinate del distributore, che goriva.si fornisce e che il Worker ora restituisce in `impianto.lat` / `impianto.lng`;
- nessuna richiesta parte verso Google finché l'utente non clicca: il sito non carica script o pixel di terze parti.

### 8.8 Accessibilità

- `aria-live="polite"` sul pannello risultati e sulle tabelle prezzi;
- `inputmode` corretto sui campi numerici, `autocomplete="off"` sul form, `submit` intercettato;
- bandiere marcate `aria-hidden="true"`: il nome del Paese è già nel testo.

---

## 9. Il Worker, in dettaglio

### 9.1 Routing e validazione

```js
if (url.pathname === "/api/fvg")      { … }
if (url.pathname === "/api/italia")   { … }
if (url.pathname === "/api/slovenia") { … }
return env.ASSETS.fetch(request);      // tutto il resto: file statici
```

- `/api/fvg`: solo `carburante` (benzina|gasolio), nessun parametro libero;
- `/api/italia`: `comune` non vuoto e ≤ 100 caratteri, `prov` esattamente due lettere (`/^[A-Z]{2}$/i`);
- `/api/slovenia`: `lat`/`lng` numerici **e** dentro il riquadro del confine (lat 44–48, lng 11–17), così il Worker non è un proxy aperto verso goriva.si/OSRM.

### 9.2 Cache

1. **cache in memoria del Worker**: `Map`, TTL **30 minuti**, massimo **250 voci** con sfratto FIFO. Chiavi: `fvg:{fuelType}`, `it:{comune}:{prov}:{fuelType}`, `si:{carburante}:{lat3}:{lng3}` (3 decimali ≈ 100 m; il carburante fa parte della chiave perché cambia il filtro dei candidati).
2. **nessuna cache nel browser**: le risposte API escono con `cache-control: no-store`.

Il frontend appende `&s=<SESSIONE>` (timestamp base36) per invalidare eventuali copie di CDN intermedi.

**Prestazioni misurate.** La query regionale è pesante: la prima chiamata per isolate costa **0,2–17 s** a seconda del freddo (MIMIT impiega 0,8–3,5 s per la query intera, il resto è avvio); a cache calda risponde in **7–400 ms**. L'interfaccia mostra "Caricamento…" in quelle righe, non blocca il resto.

### 9.3 Diagnostica

`/api/slovenia?…&debug=1` salta la cache e restituisce `diagnostica` con l'esito di ogni tentativo (`… -> HTTP 403`, `… -> HTTP 200`). È lo strumento che ha scoperto il 403 da User-Agent mancante.

### 9.4 Errori

| Caso | HTTP | Corpo |
|---|---|---|
| `comune` vuoto/troppo lungo o `prov` non di 2 lettere | 400 | `{ "errore": "comune e provincia sono obbligatori" }` |
| coordinate non numeriche o fuori riquadro | 400 | `{ "errore": "coordinate non valide" }` |
| comune senza impianti con prezzi | 404 | `{ "errore": "nessun impianto con prezzi per questo comune" }` |
| nessun distributore sloveno | 404 | `{ "errore": "nessun distributore trovato" }` |
| prezzi regionali assenti | 503 | `{ "errore": "prezzi regionali non disponibili" }` |
| MIMIT irraggiungibile | 502 | `{ "errore": "fonte MIMIT non raggiungibile" }` |
| goriva.si irraggiungibile | 502 | `{ "errore": "fonte goriva.si non raggiungibile" }` |

`chiediJSON()` legge `errore` e lo mostra: un guasto di una fonte non rompe la pagina.

### 9.5 Richieste asincrone

```js
const richiesta = ++stato.richiestaLocale;          // all'inizio
…
if (richiesta !== stato.richiestaLocale) return;    // risposta superata: si scarta
```

Stessa tecnica con `richiestaItalia`/`richiestaSlovenia`. `ricarica()` incrementa i contatori e azzera gli stati prima di ripartire, così non si vedono numeri vecchi sotto una scelta nuova.

---

## 10. I dati dei comuni (`scripts/build-data.mjs`)

`public/data/comuni.json` è un array di 225 oggetti:

```json
{ "nome": "Monfalcone", "istat": "31012", "area": 0, "prov": "GO",
  "lat": 45.8, "lng": 13.53333 }
```

Le coordinate sono quelle della voce Wikipedia del comune, arrotondate a 5 decimali: per Monfalcone 45,80000 / 13,53333, per Udine 46,06667 / 13,23333.

### 10.1 Le aree

Dalle tre pagine `https://carburanti.regione.fvg.it/riduzioni.asp?txArea=0|1|2` si estraggono il `<select>` con gli ISTAT e l'elenco "Nella Area N ci sono i seguenti comuni:". L'abbinamento avviene **per nome in maiuscolo** fra i due elenchi della stessa pagina.

### 10.2 Nomi ufficiali e sigle

Dal dataset **`matteocontrini/comuni-json`** si filtrano i comuni FVG e si mappa il codice ISTAT a `{ nome, sigla }`. La sigla di provincia si ricava dalle prime tre cifre (`030` UD, `031` GO, `032` TS, `093` PN): è la stessa che serve a MIMIT.

### 10.3 Le coordinate

Da **Wikipedia italiana** (`action=query&prop=coordinates`):

- **batch da 25 titoli** (oltre, l'API risponde 429);
- **retry** con attesa crescente su 429/5xx, 500 ms fra i batch;
- **normalized + redirects** seguiti;
- **secondo passaggio con "(Italia)"** per i comuni con voce disambiguata (`Carlino`, `Medea`, `Vajont`);
- **ricerca mirata** (`generator=search`) per i rimasti, accettando solo titoli che iniziano col nome;
- **fallback sugli impianti MIMIT** (media delle `location`);
- **alias dei comuni soppressi**: `Campolongo Al Torre` → coordinate di **Campolongo Tapogliano**, con `nota` esplicita.

Risultato: **225 comuni su 225 con coordinate** (76/83/66 per area).

---

## 11. Contratti delle API

### `GET /api/fvg?carburante=benzina|gasolio`

```json
{ "media": 1.941, "impianti": 411, "self": true, "fonte": "MIMIT — media aritmetica FVG" }
```

`media` è una **media aritmetica regionale** sui prezzi self service (o su tutti, se i self sono meno di due); `impianti` conta gli impianti usati.

### `GET /api/italia?comune=…&prov=…&carburante=…`

```json
{ "media": 1.931, "min": 1.889, "max": 1.949, "impianti": 10, "self": true,
  "fonte": "Osservaprezzi carburanti — MIMIT" }
```

`media` è il nome storico della chiave: il valore è una **mediana** comunale.

### `GET /api/slovenia?lat=…&lng=…[&carburante=benzina|gasolio][&debug=1]`

```json
{ "benzina": 1.444, "gasolio": 1.798,
  "impianto": { "nome": "BS MOL BRESTOVICA", "indirizzo": "Brestovica 116b, 6223",
                "andataKm": 10.9, "ritornoKm": 21.8, "ariaKm": 7.3,
                "lat": 45.81302, "lng": 13.62228, "stima": false },
  "fonte": "goriva.si (prezzi regolati) · distanze OSRM" }
```

`provinciaStima` (solo nel caso di ripiego provinciale, vedi §4.4) dice da quale provincia arriva la media.

`stima: true` = distanze dal fattore 1,4 e non dal routing. `lat`/`lng` sono le coordinate del distributore scelto: servono al link "Apri il percorso su Google Maps".

`carburante` (default `benzina`, valori ammessi solo `benzina` e `gasolio`) decide **quali impianti sono candidati**: entrano nella lista solo quelli che vendono quel carburante. Non cambia i prezzi di riferimento, che restano le mediane regolate e vengono restituite sempre per entrambi.

### `GET /api/slovenia-ufficiale`

```json
{ "attuale": { "dal": "2026-11-24", "finoAl": "2026-11-30", "benzina": 1.413, "gasolio": 1.738 },
  "prossimo": null }
```

Nessun parametro. `502` se la pagina di GOV.SI non risponde o la tabella non è riconosciuta.

---

## 12. Deploy e ambiente

### Produzione

Worker con asset statici su **Freebuff Sites**. `deploy.manifest.json`:

```json
{
  "entrypoint": "index.js",
  "compatibilityDate": "2026-01-01",
  "modules": [{ "name": "index.js", "type": "esm", "path": "./src/worker.js" }],
  "assetsDirectory": "./public",
  "spa": false
}
```

`spa: false`: nessun client-side routing, il Worker serve `/api/*` e lascia il resto a `env.ASSETS.fetch()`.

Per aggiornare: `sites_deploy` con site id `994223e5-56bc-4183-b167-ae187d8565cf` e `manifestPath: deploy.manifest.json`. Due ambienti:

- **preview** (`28ce232a-…`, pubblicato) → `https://site-28ce232aeb43422ea92b8ca826fcaf16.freebuff.page`
- **production** (`8dde3972-…`, sottodominio `pienofvg`, pubblicato) → **https://pienofvg.freebuff.page**

Un deploy riuscito non pubblica da solo: se l'ambiente era spento serve `sites_set_published` con `published: true`. L'HTML è servito con `cache-control: public, max-age=0, must-revalidate`.

### Sviluppo locale

```bash
npm install
npm run dev          # wrangler dev --port 3000 --ip 0.0.0.0
```

`wrangler.jsonc` dichiara `main: src/worker.js` e `assets.directory: ./public` con `binding: ASSETS`: gira workerd (Miniflare), stesso runtime della produzione, incluse le policy di `fetch` che causano il 403 di OSRM.

### Installazione come app (PWA)

Il sito si può installare come applicazione: su Android/Chrome compare "Installa app", su iPhone da Safari si usa **Condividi → Aggiungi a Home**. Installato si apre a schermo pieno, senza barra del browser, con l'icona della pompa.

**Manifest** (`/manifest.webmanifest`, servito con `content-type: application/manifest+json`):

```json
{ "name": "PienoFVG — Italia o Slovenia?", "short_name": "PienoFVG",
  "display": "standalone", "start_url": "/", "scope": "/",
  "background_color": "#f5f8f6", "theme_color": "#104c45",
  "icons": [ 192 any, 512 any, 512 maskable ] }
```

- `short_name` è quello che sta sotto l'icona nella home: deve restare corto;
- l'icona **maskable** ha la pompa rimpicciolita al 70%, così Android può ritagliarla in cerchio o a goccia senza tagliare il disegno;
- `apple-touch-icon` (180 px) è separato: iOS ignora le icone del manifest e usa quella;
- niente `screenshots` né `prefer_related_applications`: non servono e allungano il file.

**Service worker** (`/sw.js`), strategia in tre righe:

| Richiesta | Strategia | Perché |
|---|---|---|
| navigazione (la pagina) | **rete prima**, copia in cache come riserva | un nuovo deploy si vede subito |
| asset (`styles.css`, `app.js`, `comuni.json`, icone) | **copia subito**, aggiornamento in sottofondo | apertura istantanea |
| `/api/*` | **nessuna intercettazione** | i prezzi cambiano: veri o assenti, mai vecchi |

Registrazione in `app.js` solo all'evento `load`, senza far fallire nulla se il browser non lo supporta:

```js
if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => navigator.serviceWorker.register("/sw.js").catch(() => {}));
}
```

**Verifiche fatte sulla versione pubblicata**

- manifest servito con `content-type: application/manifest+json`, tre icone `200 image/png`;
- service worker registrato e in stato `activated`;
- `Page.getInstallabilityErrors` (Chrome, via CDP): **nessun errore**, quindi Chrome la considera installabile;
- **prova offline**: a rete staccata la pagina si ricarica dalla copia in cache, con titolo, entrambe le tabelle e il campo comune; i prezzi restano vuoti, come deve essere.
- **v9, prova locale del Worker reale** (`wrangler dev`, porta 3100): `/api/slovenia` con `carburante=benzina`, `carburante=gasolio` e con un valore non ammesso (che ricade su benzina) risponde 200 e sceglie l'impianto atteso sia da Monfalcone (BS MOL BRESTOVICA, 10,9 km) sia da Forni Avoltri (PETROL BOVEC, 95,6 km); `debug=1` mostra `OSRM → HTTP 200`.

**Limiti**: se cambiano i file del guscio conviene alzare `CACHE` in `sw.js` (ora `pienofvg-v11`; all'attivazione le cache con altro nome vengono cancellate; il guscio include anche `/informazioni` e `menu.js`); iOS non offre il prompt di installazione, solo "Aggiungi a Home"; l'app installata non è pubblicabile sugli store, è una scorciatoia.

### Rigenerare i comuni

```bash
npm run build:data   # ~2–3 minuti per i rate limit di Wikipedia
```

---

## 13. Limiti e cose da sapere

- **Due statistiche diverse nella stessa tabella**: media regionale (territorio) e mediana comunale (la tua pompa). Sono etichettate, ma non sono lo stesso campione.
- **I prezzi italiani sono una mediana**, non il prezzo del distributore dove andrai: due impianti dello stesso comune possono differire di 10 centesimi. Per un conto puntuale c'è il campo manuale.
- **I prezzi sloveni sono regolati e nazionali**, ma il sito legge il valore dell'API: se goriva.si è indietro, il confronto lo è. La cache di 30 minuti aggiunge al massimo mezz'ora.
- **Il costo del viaggio usa il prezzo sloveno** anche per la parte di strada fatta in Italia: su tratte brevi l'errore è di pochi centesimi.
- **Non si contano pedaggi, tempo e usura.**
- **Il distributore è fra i primi 20** per distanza aerea: euristica, non ricerca esaustiva.
- **Il viaggio è A/R identico**; il campo km è modificabile.
- **Senza viaggio non c'è verdetto.**
- **Il badge del risparmio richiede tre righe**: senza comune non compare, per non mostrare un risparmio teorico.
- **Il prezzo ufficiale è letto da una pagina HTML**: se GOV.SI cambia impaginazione l'endpoint risponde `502` finché non si aggiorna il selettore; il sito lo dice e lascia il link alla fonte, quindi il calcolo continua a funzionare col prezzo dell'API.
- **Il ripiego provinciale è una media**, non il prezzo del tuo comune: la card lo dichiara con "Prezzo stimato" e il nome della provincia.
- **Le aree sono quelle in vigore** (LR 14/2010): se cambiano importi o perimetri vanno aggiornati `SCONTI` e, se cambiano le aree, `comuni.json`.
- **Il link a Maps è un link, non una libreria**: nessuna richiesta verso Google finché non ci si clicca sopra. Se preferisci non usare Google, si può sostituire con un link OpenStreetMap (`openstreetmap.org/?mlat=…&mlon=…#map=17`) cambiando una riga.
- **Nessun dato personale**: niente account, cookie, analytics o storage locale.

---

## 14. Riepilogo delle formule

```
valido                  = litri 1–200 ∧ consumo 3–40 ∧ prezzo manuale assente o 0,50–3,50
sconto                  = SCONTI[area][carburante] + (ibrida ? 0,05 : 0)
prezzoEff               = prezzoPompa − sconto
totaleIT                = valido ? prezzoEff × litri : null
litriViaggio            = valido ∧ km 0–600 ? kmAR / consumo : null
costoViaggio            = litriViaggio × prezzoSI
totaleSI                = prezzoSI × litri + costoViaggio            (solo se entrambi noti)
differenza              = totaleIT − totaleSI
sogliaPareggio(litri)   = costoViaggio / (prezzoEff − prezzoSI)      se prezzoEff > prezzoSI
badgeRisparmio(€/l)     = prezzo(2ª riga più cara fra le visibili) − prezzo(1ª)   (3 righe)
```

---

## 15. Cronologia delle correzioni (23–24 novembre 2026)

**Revisione funzionale**

1. Totale sloveno senza viaggio eliminato (`totaleSI = null` finché manca distanza/consumo) con messaggio dedicato.
2. Race condition fra richieste asincrone risolta con contatori.
3. Validazione dei campi: litri, consumo, km e prezzo manuale fuori intervallo bloccano il verdetto e si evidenziano.
4. Prezzo manuale non valido non ripiega più in silenzio sulla mediana.
5. Pareggio espresso come "oltre N litri" al decimo.
6. "Media" → "mediana"; `impianti` conta solo i prezzi usati.
7. Selezione impianto sloveno: 20 candidati ordinati, minimo solo su valori stradali validi, fallback dichiarato.
8. Worker: cache 250 voci, `prov` con regex, coordinate validate su un riquadro.

**Prima semplificazione**

9. Hero ridotto (via le tre statistiche decorative e la riga "Friuli-Venezia Giulia · contributi carburanti").
10. Fascia prezzi prima del calcolatore, alimentata dalle API.
11. Partenza e area manuale spostate in `<details>`, prezzo manuale in una sezione dedicata.
12. Correzioni fatte in pubblicazione: messaggi del verdetto distinti (caricamento / errore / manca viaggio) e avviso sull'intervallo del prezzo manuale.

**Seconda semplificazione (questa versione)**

13. **Comune in cima alla fascia prezzi**, con selezione automatica del testo al clic: si scrive sopra al nome senza cancellarlo.
14. **Due tabelle per carburante** (benzina, gasolio) con tre righe: media FVG → tuo comune con sconto → Slovenia. Prezzi finali già pronti, via la tabella a quattro colonne e i due numeroni.
15. **Nuova API `/api/fvg`**: media aritmetica regionale con `province`/`town` vuoti. Verificata completa (466 impianti, 411 usati, somma delle quattro province = 411, stessa media).
16. **Badge "meno cara" sostituito dal risparmio in €/l** rispetto alla seconda riga più economica, visibile solo con tre righe.
17. **"Parti da" fuori da Opzioni avanzate**, visibile nel blocco Il viaggio prima dei km e disabilitato finché manca il comune.
18. **Area manuale rimossa**: l'area deriva solo dal comune.
19. Numeri dei passi rimossi dal form.
20. Bandiere 🇮🇹/🇸🇮 (sulle righe e sui bollini delle card) e dieci icone di sezione; tabelle più leggere.
21. Stato d'errore della riga del comune ("Non disponibile" invece di un "…" infinito).
22. Verifica su viewport da 390 px: tabelle impilate, nessun overflow orizzontale.
23. **Link "Apri il percorso su Google Maps"** sotto la nota della card slovena, con origine la località di partenza e destinazione il distributore; per questo il Worker restituisce `impianto.lat`/`impianto.lng`.
24. **Titoli delle due card senza icona** (via 🎫 da "Con la tessera regionale") per evitare la coppia asimmetrica; le bandiere restano sui bollini 🇮🇹/🇸🇮.
25. Meta description che cita anche "diesel" per la ricerca, mentre l'interfaccia continua a usare "gasolio" come le fonti ufficiali.
26. **Tastiera che si chiude alla scelta del comune**: dopo la selezione dalla lista il campo viene sfocato, così la tastiera non copre più le tabelle e si vede subito il prezzo scontato. Riaprendo il campo il comportamento è identico a prima (testo selezionato, lista riaperta).
27. **Blocco litri semplificato**: titolo "Quanti litri devi fare?" al posto di "Quanto fai il pieno" e via i pulsanti rapidi 30/50/70 l; il campo resta precompilato a **50 l**, che era già il valore di partenza, quindi totali e pareggio non cambiano.
28. **Via il richiamo verde con i litri** accanto all'etichetta del campo: era un `<output>` che ripeteva in verde lo stesso numero già scritto nel campo, con "litri" come suffisso. Rimosso anche il codice che lo aggiornava.
29. **Installabile come app (PWA)**: manifest con nome, colori e tre icone (192, 512, 512 maskable) più apple-touch-icon, service worker che conserva il guscio per l'uso senza rete e lascia i prezzi sempre online, registrazione in `app.js`, meta tag `apple-mobile-web-app-*`. Verificato: nessun errore di installabilità in Chrome e pagina funzionante a rete staccata.

**Revisione v9 (dati, distanze, coerenza)**

30. **Verdetto calcolato dopo l'arrivo dei km**: `render()` viene chiamato dopo aver scritto nel modello i chilometri restituiti da `/api/slovenia`, non prima; in precedenza il confronto poteva usare la distanza vecchia o nessuna distanza.
31. **Carburante passato all'endpoint sloveno**: `app.js` invia `carburante=benzina|gasolio`, il Worker filtra i candidati sulla disponibilità reale di quel carburante e la cache è per carburante. I prezzi di riferimento restano le mediane regolate, restituite per entrambi.
32. **Cambio carburante = nuova ricerca**: km azzerati (`stato.kmManuale = null`, campo svuotato) e nuova chiamata a `/api/slovenia`; le risposte vecchie vengono scartate dal contatore `richiestaSlovenia`.
33. **Matrice OSRM incompleta**: se non tutti i candidati hanno una distanza stradale non si proclama più il "più vicino", si passa alla stima dichiarata con `stima: true`.
34. **Prezzo manuale**: il `min` dell'input passa da 0,8 a **0,5 €/l**, allineato al controllo JavaScript che già rifiutava i valori sotto 0,5.
35. **Cache del service worker** portata a `benzina-fvg-v9-20261123`, così il guscio vecchio viene buttato al primo aggiornamento.

**Revisione v10 (nome PienoFVG, restyle, prezzi ufficiali)**

36. **Nome definitivo PienoFVG** in `<title>`, manifest, `apple-mobile-web-app-title`, marchio in testata e menu; tagline "Calcola il costo del carburante".
37. **Restyle** del design system: card più morbide, tabelle più leggere, verdetto e barre rifatti, intestazioni con lo stesso peso, spaziature mobile-first.
38. **Verde definitivo uguale ovunque**: `--verde #137c68`, `--verde-scuro #104c45`, `--verde-soft #e3f3ee`, fondo `#f5f8f6`, linee `#dbe7e1`/`#e6eeea`. Sostituiti i vecchi `#12734a`, `#0b3b2b`, `#104d34`, `#14673f`, `#16935c`, `#f6f4ef`, `#e4e2da`, `#efece4` e i neutri caldi; `theme-color` delle due pagine portato a `#104c45`, come il manifest.
39. **Logo leggero ma identico**: il disegno originale (pompa con tastierino, pistola, strada con freccia) resta com'è, servito in PNG **144×144 da 12,9 KB** invece del tracciato SVG da **662 KB**; via il file pesante dal guscio del service worker. Un ridisegno vettoriale a mano (1,5 KB) è stato provato e scartato: non era uguale all'originale.
40. **Pagina Informazioni** (`/informazioni`, dal vecchio `/informazioni.html` servito con redirect 307): come funziona, fonti, FAQ, privacy, contatti; menu laterale condiviso (`menu.js`) su entrambe le pagine.
41. **Prezzo massimo ufficiale sloveno**: nuovo `GET /api/slovenia-ufficiale` che legge la tabella di GOV.SI (NMB 95 / dizel), restituisce periodo in vigore e prossimo, con cache giornaliera e `502` dichiarato se la pagina cambia.
42. **Ripiego provinciale**: se il comune non ha impianti MIMIT si prova la località nell'elenco regionale e poi la media della provincia, restituita con `provinciaStima`; la card scrive "Prezzo stimato · Media provinciale di …" invece di lasciare il vuoto.
43. **Blocco litri**: titolo **"Quanti litri devi fare?"** (più diretto di "vuoi acquistare" e coerente con "fare il pieno"), campo unico precompilato a 50 l, nessun pulsante rapido.
44. **Icone nuove e guscio leggero**: `pienofvg-192/512/maskable/apple/favicon`, vecchie `icon-*` rimosse perché non più referenziate; cache del service worker a `pienofvg-v11`.
45. **Bandiere in SVG**: 🇮🇹 e 🇸🇮 sostituite da bandierine disegnate in `<svg>` su righe, barre, bollini e verdetto, perché su Windows l'emoji bandiera si vede come "IT"/"SI"; le altre emoji restano dove sono.
46. **Icone al posto delle emoji colorate**: i marcatori (pompa, fusto, segnaposto, trofeo, mappa, libri, fumetto, lucchetto, abaco, busta) sono ora 10 file SVG **Fluent Emoji** di Microsoft, licenza MIT con credito nella pagina Informazioni; 19 KB in totale, nel guscio offline, dimensionati a 1,1–1,2 em. Cache del service worker a `pienofvg-v14`.
47. **Pagina più grande su PC**: base tipografica a scaglioni (17,5 px da 1280, 19 px da 1440, 21 px da 1750) come su PizzaMetria, `body` in `1rem`, e icone dei marcatori portate a `max(20px, 1.35em)` (25–28 px su desktop). Verificato a 390, 1024, 1440 e 1920 px: nessuno scorrimento orizzontale. Cache del service worker a `pienofvg-v15`.
48. **Icone dei campi allineate al resto**: nel campo del comune e in "Parti da" restavano due icone a linea grigie, le uniche fuori famiglia. Ora sono `pushpin` e `automobile` di Fluent (20 px, dentro il campo), con l'automobile in scala di grigi quando il campo è disabilitato. Audit completo: l'unica icona a linea rimasta è il pulsante hamburger del menu (un comando, non un marcatore), ispessito a `stroke-width: 2.2`. Cache del service worker a `pienofvg-v18`.
49. **Campo del comune al centro**: "Comune di residenza" non è più allineato a sinistra ma centrato (`margin-inline: auto`, `max-width: 32rem`, `text-align: center`), con etichetta e riga di aiuto centrate e il testo dentro il campo allineato a sinistra. Ora la pagina si legge come una sola domanda al centro e due tabelle di risposta sotto; misurato a 1440 px: centro del campo a 713 px, centro della sezione a 713 px. Cache del service worker a `pienofvg-v19`.
50. **Sito statico per GitHub Pages**: il browser non chiama più `/api/*`. Un solo file, `public/data/prezzi.json` (127 KB), contiene media regionale, prezzi di tutti i 225 comuni, impianto sloveno più vicino con km A/R e prezzo ufficiale GOV.SI. Lo rigenera `scripts/aggiorna-dati.mjs` in GitHub Actions tre volte al giorno (27 s, zero dipendenze, 225 comuni, nessuna distanza stimata) e il sito lo legge dallo stesso origin. Cache del service worker a `pienofvg-v20`; `/data/prezzi.json` è in rete-prima. Links `/informazioni` → `/informazioni.html`, perché Pages non fa routing senza estensione.
51. **Workflow unico per dati e pubblicazione**: `pages.yml` e `aggiorna-dati.yml` sono diventati `pubblica.yml`, un solo job che aggiorna il JSON, lo committa e pubblica `public/` su Pages. Motivo: un push con `GITHUB_TOKEN` non innesca altri workflow (il deploy non sarebbe mai partito dopo il commit dei prezzi), e anche due job separati non si vedrebbero il commit perché il checkout usa lo SHA dell'evento. Su un push di codice i prezzi non vengono ricalcolati.

---

## 16. Il nome scelto (e i candidati scartati)

Il nome definitivo è **PienoFVG**: sta in `<title>`, nel manifest, in `apple-mobile-web-app-title`, nel marchio in testata e nel menu. Restano qui i candidati valutati, come traccia della scelta.

| Nome | Cosa comunica | Nota |
|---|---|---|
| **Pieno FVG** | chiaro e locale, dice subito dove e cosa | ottimo come `short_name`: "Pieno" |
| **Pieno di Confine** | il tema in due parole, memorabile | un po' lungo sotto l'icona |
| **Qua o Là** | brevissimo, gioca sulla scelta | serve un sottotitolo per capirsi |
| **Sconto Confine** | spiega il meccanismo (sconto regionale) e il luogo | il più esplicito |
| **Il Pieno Giusto** | rassicurante, neutro, non legato alla regione | meno identificabile |
| **Benzina di Confine** | descrittivo, buono per la ricerca | "benzina" esclude il gasolio |
| **Serbatoio Furbo** | simpatico, informale | poco istituzionale per un dato pubblico |
| **Confine Conveniente** | allitterazione, ricorda | lungo da scrivere |
| **Meja** ("confine" in sloveno) | identità bilingue del FVG | opaco per chi non parla sloveno |
| **PienoSmart FVG** | moderno, tecnologico | "smart" è inflazionato |

Preferenza, in ordine: **Pieno FVG** (pragmatico, funziona come nome dell'app), **Pieno di Confine** (identità e memoria), **Sconto Confine** (chiarezza sul meccanismo).

---

*Documento redatto insieme al codice del progetto. I valori di sconto, i prezzi e le distanze sono dati pubblici; il sito è una stima indicativa, non un preventivo.*

## 17. Pubblicazione su GitHub Pages (dati precalcolati)

Il sito può stare interamente su GitHub, senza servizi esterni, perché i prezzi non vengono chiesti dal browser.

**Il vincolo che decide l'architettura.** MIMIT (`carburanti.mise.gov.it`), goriva.si e GOV.SI non mandano `Access-Control-Allow-Origin` (verificato con richiesta da origin esterno): il browser non può leggerne la risposta. OSRM e Valhalla invece mandano `*`, quindi le distanze sarebbero chiamabili, ma a quel punto conviene calcolarle una volta sola.

**La soluzione.** Un unico workflow di GitHub Actions (`.github/workflows/pubblica.yml`, cron 06:17/12:17/18:17 italiane) esegue `node scripts/aggiorna-dati.mjs`, che:
1. scarica gli impianti FVG da MIMIT (due POST, benzina e gasolio) e calcola media regionale, media per comune e, se il comune non ha impianti, media provinciale (`provinciaStima`);
2. scarica tutti gli impianti sloveni da goriva.si (537 impianti, pagine da 25) e ne prende la mediana per i due carburanti;
3. per ognuno dei 225 comuni prende i 20 impianti sloveni più vicini in linea d'aria, chiede a OSRM la matrice stradale, sceglie il minimo e salva nome, indirizzo, coordinate e km A/R (ripiego in linea d'aria ×1,4 se la matrice è incompleta);
4. legge da GOV.SI il periodo ufficiale in vigore e il successivo;
5. scrive `public/data/prezzi.json` e **nello stesso job** pubblica `public/` su Pages: il JSON non viene committato, quindi la copia nel repository resta quella dell’ultimo scarico fatto in locale.

**Cosa cambia per l'utente.** I numeri sono gli stessi di prima (media FVG 1,939/2,199, Slovenia 1,413/1,738, Monfalcone 77,05 € contro 72,72 €) ma aggiornati tre volte al giorno invece che a ogni richiesta. In cambio: nessuna attesa per cambio comune, nessun limite di richieste, nessun proxy da mantenere, e il menu mostra «Prezzi aggiornati al …».

**Il nome del repository non è più vincolante.** I percorsi del sito sono relativi (`./styles.css`, `./icons/…`), quindi funziona sia alla radice di `UTENTE.github.io` sia nella sottocartella di un project site: verificato servendo `public/` da `/sottocartella/PienoFVG/`. Con un dominio proprio basta un file `CNAME`. Le istruzioni passo passo sono nel `README.md`.

**Un workflow solo, e perché.** Aggiornamento e pubblicazione stanno nello stesso job. Un push fatto con il `GITHUB_TOKEN` di Actions non innesca altri workflow, quindi un workflow separato di pubblicazione non partirebbe mai; e nemmeno due job nello stesso workflow bastano, perché il checkout del secondo usa lo SHA dell’evento e non vedrebbe i file rigenerati dal primo. Nella v22 il JSON non viene committato (`contents: read`): si pubblica l’albero di lavoro appena aggiornato, quindi non c’è nulla da spingere e nessun permesso di scrittura da concedere. Se la rigenerazione fallisce il job si ferma — vedi §19 — così non si torna mai a prezzi più vecchi.

**Il proxy Worker non c’è più.** `src/worker.js`, `wrangler.jsonc`, `deploy.manifest.json` e la dipendenza `wrangler` sono stati rimossi nella v22: nel repository restano `public/`, `scripts/`, `.github/` e la documentazione. Il vecchio indirizzo <https://pienofvg.freebuff.page> resta online come anteprima storica, ma non fa parte di questo pacchetto.

---

## 18. Correzioni della v22.1

Tre ritocchi dopo la verifica del candidato v22. Nessuno tocca il calcolo o i dati: il `prezzi.json` è identico (225 comuni, medie 1,939/2,199 e 1,413/1,738, Monfalcone 77,05 € contro 72,72 €).

1. **Privacy senza servizi esterni.** In `public/informazioni.html` la pagina Privacy prometteva ancora «Cloudflare Web Analytics per misurare visite e prestazioni» e Google Search Console «per la versione definitiva»: era l’unico punto che reintroduceva un servizio di terze parti. Ora dichiara che la versione non usa statistica, cookie di misurazione o tag di terze parti.
2. **Workflow più robusto al primo avvio.** Lo step che rigenera i dati ha `continue-on-error: true`: se MIMIT, goriva.si, GOV.SI o OSRM hanno un intoppo, il job non si ferma prima dell’upload e pubblica il `prezzi.json` già presente nel repository. Subito dopo, uno step di controllo verifica che il file da pubblicare abbia i comuni e la media regionale, così non si può mettere online un JSON rotto.
3. **Documentazione allineata.** La §17 parlava ancora della v21: percorsi assoluti («il repository deve chiamarsi `UTENTE.github.io`»), commit dei prezzi con `git push`, vecchio deploy Cloudflare «che resta in piedi». Nella v22 nessuna delle tre cose è più vera: la sezione è stata riscritta e il banner in testa dichiara cosa contiene il pacchetto.

Le risorse cambiano versione (`?v=23`, cache del service worker `pienofvg:…:23`) per far arrivare il testo nuovo anche a chi ha già la web app installata.

**Verificato su questa build:** percorsi relativi serviti da `/sottocartella/PienoFVG/` (tutte le risorse 200), sintassi di `app.js`, `menu.js`, `sw.js` e degli script, YAML del workflow, JSON del sito, service worker registrato con scope di sottocartella, prezzo manuale non valido che blocca il verdetto e che si azzera al cambio comune, finestra GOV.SI «fino al 30 novembre 2026 incluso». **Non verificato:** l’esecuzione reale del workflow su GitHub e il deploy su Pages.

---

## 19. Correzioni della v22.2 — il ripiego sui prezzi

La v22.1 lasciava un buco: lo step dei dati aveva `continue-on-error`, quindi un aggiornamento fallito *dopo* un deploy riuscito ripubblicava il `prezzi.json` del repository. E siccome il workflow non committa mai (`contents: read`), quel file è congelato al primo push: il sito non sarebbe tornato «un po’ indietro», ma ai prezzi del giorno del lancio. In più il controllo che avevo scritto accettava anche un JSON con un solo comune e senza gasolio, prezzi sloveni o distanze.

Tre regole nuove.

1. **Controllo di completezza vero** (`scripts/verifica-dati.mjs`). La lista dei comuni attesi non è un numero scritto a mano: è `public/data/comuni.json`, quindi il controllo non si rompe quando un comune viene aggiunto. Per ogni comune servono `benzina.media`, `gasolio.media`, `si.benzina`, `si.gasolio` e `si.impianto.ritornoKm` positivo; in più medie regionali, prezzi sloveni e periodo GOV.SI. Provato su cinque JSON volutamente incompleti (un solo comune, senza gasolio, senza Slovenia, senza distanze, senza prezzi sloveni): rifiutati tutti, con l’elenco dei comuni mancanti.
2. **Il JSON incluso vale solo per il primo deploy esplicito** (v22.3, vedi §20: il criterio del 404 descritto qui è stato sostituito). Nella v22.2 il ripiego scattava quando l'indirizzo del sito rispondeva 404, ma un sito già pubblicato può restituire 404 su quel file — per esempio dopo una modifica al percorso — e in quel caso il workflow avrebbe ripubblicato i prezzi vecchi.
3. **`configure-pages` spostato prima dei dati**, altrimenti l’indirizzo del sito non sarebbe ancora noto nel momento in cui serve.

Conseguenza da conoscere: se la rigenerazione fallisce mentre il sito è online, anche un push di sole modifiche al codice non viene pubblicato. È il prezzo del «non tornare indietro»; si sblocca rilanciando il workflow a mano quando le fonti rispondono.

**Verificato su questa build:** `node --check` su tutti gli script e sul workflow, parsing YAML, `verifica-dati.mjs` sul JSON buono (225 comuni, exit 0) e su cinque varianti rotte (exit 1). **Non verificato:** l’esecuzione reale su GitHub Actions, che resta l’unico collaudo mancante.

---

## 20. Correzioni della v22.3 — periodo ufficiale, primo deploy, contatti

**Periodo ufficiale GOV.SI.** Il controllo di completezza accettava un periodo con le date impostate a `errato`: bastava che le due stringhe esistessero. Ora `scripts/verifica-dati.mjs` richiede date in formato `YYYY-MM-DD`, l'ordine corretto (`dal <= finoAl`) e i due prezzi ufficiali; se c'è un periodo successivo, verifica anche quello e che non si sovrapponga a quello in vigore. Provato su cinque varianti (date `errato`, ordine invertito, prezzo ufficiale mancante, periodo senza `attuale`, prossimo periodo sovrapposto): rifiutate tutte, il file buono passa.

**Il 404 non dimostra che sia il primo deploy.** La v22.2 ripiegava sul JSON del repository quando `…/data/prezzi.json` rispondeva 404. Ma un sito già pubblicato può rispondere 404 su quel file — un percorso cambiato, un deploy parziale, un artefatto senza `data/` — e in quel caso il workflow avrebbe rimesso online i prezzi del giorno del lancio. Il criterio ora è esplicito: il ripiego esiste **solo** se lanci a mano il workflow con la spunta `primo_deploy`. Su push e su esecuzione pianificata, se le fonti falliscono il job si ferma e resta online l'ultima pubblicazione riuscita. Il controllo via rete è stato tolto del tutto, insieme allo spostamento di `configure-pages` che serviva solo a conoscere l'indirizzo.

**Contatti.** L'indirizzo è `Thomas.PienoFVG@gmail.com`. Nel sito compare solo dentro il pulsante «Scrivimi»: il testo in chiaro sotto il pulsante e il link nella sezione Privacy sono stati rimossi, e la frase che rimandava «allo stesso indirizzo» ora rimanda al pulsante. Risorse a `?v=24` e cache del service worker `pienofvg:…:24`, così la modifica arriva anche a chi ha la web app installata.

**Verificato su questa build:** `node --check`, parsing YAML con gli input di `workflow_dispatch`, `verifica-dati.mjs` sul file buono (exit 0) e su dieci varianti rotte (exit 1), nessun indirizzo vecchio nei file pubblici, risorse servite a `?v=24`. **Non verificato:** l'esecuzione reale su GitHub Actions.

---

## 21. Correzione della v22.4 — date impossibili

La v22.3 controllava il formato con un'espressione regolare e poi `Date.parse`. Sembrava sufficiente, ma JavaScript normalizza le date impossibili invece di rifiutarle: `Date.parse("2026-11-31")` restituisce il 1º dicembre, quindi un periodo con una data inesistente passava il controllo.

Ora la data viene ricostruita con `Date.UTC(anno, mese - 1, giorno)` e confrontata componente per componente: se il giorno o il mese vengono normalizzati, la data non è valida. Casi provati sul pacchetto: `2026-11-31`, `2026-02-30`, `2026-02-29` (2026 non è bisestile), `2026-13-01` e `2026-00-10` vengono rifiutati; `2026-11-30` passa.

Il resto è invariato rispetto alla v22.3: cambia solo `scripts/verifica-dati.mjs`, che non entra in `public/`. Il sito pubblicato è quindi identico byte per byte alla v22.3 e non serve un nuovo deploy.

---

## 22. Versione v23 — il distributore italiano più conveniente

Fino alla v22.4 l'Italia era un prezzo solo: la mediana degli impianti del comune, applicata come se il rifornimento fosse a casa. La v23 porta all'Italia lo stesso meccanismo che la Slovenia aveva già: impianti veri, distanza, tempo e un consiglio su dove andare.

**Dati (GitHub Actions).** `scripts/aggiorna-dati.mjs` legge dall'Osservaprezzi MIMIT i singoli impianti del FVG — 467 con coordinate — e per ognuno salva nome, insegna, indirizzo, coordinate e prezzo (self service quando esiste, altrimenti servito). Per ogni comune e per ogni carburante:

1. scrematura in linea d'aria entro 70 km, per non chiedere alla strada migliaia di tratte;
2. frontiera dei punti non dominati: un impianto più lontano e più caro non può mai convenire, quindi si scarta;
3. distanze **e tempi** di guida con OSRM (`annotations=distance,duration`), una chiamata per comune;
4. restano candidati solo gli impianti entro **50 km di strada** di sola andata;
5. shortlist dei vincitori su una griglia di litri (5-200) e consumi (3-40 km/l), con e senza bonus ibrida: il sito poi ricostruisce il minimo esatto per i valori scelti dall'utente. Al massimo 5 impianti per comune e carburante, sempre compresi il più vicino e il più economico.

Il file passa da 127 KB a 221 KB e da 225 comuni a 225 comuni + 228 impianti + 1.183 candidati.

**Regola di scelta.** Il sito confronta i candidati sul costo totale, non sul prezzo: `(prezzo − sconto della tua area) × litri + carburante del viaggio A/R`. Il prezzo inserito a mano dall'utente resta un'opzione a zero chilometri; se non ci sono impianti con prezzi si torna alla mediana del comune e poi alla media provinciale, come prima.

**Cosa vede l'utente.** La scheda Italia mostra prezzo alla pompa, sconto, prezzo effettivo, viaggio A/R con i minuti, costo del viaggio, totale, e la riga «Da Pordenone al distributore BASILIANO, S.S. 13 Pontebbana … · 37,1 km all'andata · 48 min · self service», con il pulsante «Portami dal distributore» che apre il percorso in Google Maps (stessa destinazione, nessuna posizione personale). Anche la scheda Slovenia guadagna i minuti all'andata.

**Verdetto e soglia.** Il confronto è fra la migliore opzione italiana e la migliore slovena, entrambe con il viaggio incluso. La soglia di convenienza ora confronta i due viaggi: «La Slovenia conviene oltre 23,1 litri. Il viaggio le costa 1,75 € più di quello italiano.»

**Minuti.** Sono tempi OSRM a traffico libero: in ora di punta il viaggio dura di più. È scritto nella pagina «Come funziona». Se OSRM non risponde per un comune, quel comune resta senza candidati italiani e il sito ripiega sulla mediana (nessun dato inventato); per la Slovenia resta la stima in linea d'aria ×1,4 con la velocità di 60 km/h, dichiarata nel campo `stima`.

**Validatore.** `scripts/verifica-dati.mjs` ora pretende: per ogni comune i minuti sloveni, e per ogni candidato italiano anagrafica e coordinate esistenti, prezzo 0,9-3,5 €/l, distanza 0 < km ≤ 50, minuti ≥ 1; più almeno 100 candidati in totale e non più di 15 comuni senza distributori. Al primo giro ha trovato un difetto reale: due impianti a poche decine di metri dal centro comune diventavano «0 km» dopo l'arrotondamento, e il minimo ora è 0,1 km.

**Prova in browser** (Monfalcone, 50 l, 15 km/l): Italia 1,879 → 1,489 €/l, viaggio 3 km A/R in 2 min, totale 74,77 €; Slovenia 72,72 €; verdetto «Conviene la Slovenia, risparmi 2,05 €»; soglia «oltre 23,1 litri». Pordenone, 50 l, 20 km/l: consiglia Basilisano a 37,1 km, totale 75,89 € contro 83,79 € della Slovenia, verdetto «Conviene l'Italia, risparmi 7,90 €».


---

## 23. Versione v23.1 — prezzi implausibili e data di aggiornamento

Nel collaudo della v23 è emerso il caso che il revisore temeva: a Pordenone il distributore più economico nel raggio era Basilisano, **1,633 €/l** contro una mediana provinciale di circa 1,90. Un prezzo così non può guidare un consiglio di viaggio: nella v23.1 non lo fa più, ma non viene nemmeno cancellato.

**Guardia sui prezzi.** Per ogni provincia la pipeline calcola la mediana dei prezzi (self service quando ce ne sono almeno due). Un impianto che sta sotto `0,85 × mediana provinciale` viene marcato `v: 1` in tabella. Il sito sceglie il consiglio solo fra i prezzi credibili; se un prezzo marcato sarebbe comunque più conveniente, compare come **secondo risultato · prezzo da verificare**, con la sua riga completa e il pulsante Maps. Se tutti i candidati fossero marcati, il migliore resta il consiglio (non si resta senza risposta). I candidati marcati sono tenuti nella shortlist in modo esplicito, insieme al migliore credibile e al più comodo sotto 1,5 km.

**Data dell'aggiornamento.** Dal campo `insertDate` dell'Osservaprezzi si salva `u` per ogni impianto: è quando il gestore ha comunicato l'ultimo prezzo. Il sito la mostra in ogni riga («prezzo aggiornato il 25/11/26, 01:40») e aggiunge «(oltre un mese fa)» quando il prezzo è fermo da 30 giorni o più. È l'informazione che rende leggibile il caso Basilisano: il prezzo era del **2 ottobre**, due mesi prima.

**Prova in browser** (Pordenone, 50 l, 20 km/l): consiglio Viale Grigoletti a 1,3 km, 1,899 → 1,679 €/l, totale 84,17 €; secondo risultato «BASILIANO · 37,1 km · 48 min · 1,633 €/l aggiornato il 02/10/26, 22:58 (oltre un mese fa) · oltre il 15% sotto la media provinciale»; verdetto «Conviene la Slovenia, risparmi 0,38 €», soglia «oltre 48,6 litri».

**Validatore.** In più ora pretende, per ogni candidato, il campo `v` in {0,1} e una data di aggiornamento valida per l'impianto citato. Dati: 1.376 candidati su 228 impianti, **193 marcati**, file 281 KB. Asset a `?v=27`, cache del service worker `:27`.


---

## 24. Versione v23.2 — via il campo dei chilometri

Con la v23 i chilometri dei due viaggi arrivano dai dati (OSRM, verificati a mano sul campo), quindi il campo «Viaggio A/R in Slovenia» nel form non serviva più: era l'ultimo residuo di quando si poteva solo regolare a mano il tragitto sloveno.

**Tolto il campo, non il calcolo.** `stato.kmManuale` non esiste più: il viaggio sloveno prende `ritornoKm` dall'impianto scelto e `costoViaggio` si calcola da lì. Cambiare comune, partenza o carburante non deve più azzerare nulla: sono sparite le sei righe che lo facevano. Gli stati di errore restano su litri, consumo e prezzo manuale; il caso «prezzo sloveno ma percorso assente» ora dice «Manca il percorso · Distributore sloveno non disponibile» invece di chiedere di scrivere i km.

**Tolta la riga sotto il form.** Il paragrafo `#hint-viaggio` ripeteva «Da <partenza> al distributore <nome> · 53 km A/R»: identico alla riga che sta già nella scheda Slovenia due centimetri più sotto. Rimosso dal DOM e dal rendering.

**Prova in browser** (Fiumicello Villa Vicentina, 50 l, 15 km/l): nessun campo km e nessun `#hint-viaggio` nel DOM; scheda Slovenia «53 km A/R · 32 min all'andata · 5,01 €»; scheda Italia «1,8 km all'andata · 4 min · prezzo aggiornato il 24/11/26, 16:05»; totale 84,25 € contro 75,66 €, «Conviene la Slovenia, risparmi 8,59 €», soglia «oltre 17,5 litri · il viaggio le costa 4,61 € più di quello italiano».

Asset a `?v=28`, cache del service worker `:28`.


---

## 25. Versione v23.3 — due blocchi leggibili al posto di due righe di testo

Segnalazione dell'utente su Pordenone: la scheda Italia mostrava BASILIANO come «secondo risultato · prezzo da verificare», ma il distributore **consigliato** (Conad Superstore Porcia) era solo dentro una riga piccola che cominciava con «Da Pordenone al distributore…». In pratica il consiglio era meno visibile dell'alternativa.

**Causa.** Il consiglio e l'alternativa erano due cose diverse nella forma: il primo un paragrafo di testo con il nome in mezzo alla frase, il secondo un blocco con titolo in maiuscoletto. Chi legge vede il titolo e non trova il resto.

**Rimedio.** La scheda Italia ora ha due blocchi con la stessa struttura:

- **DISTRIBUTORE CONSIGLIATO** (verde, maiuscoletto) — nome in grande e sottolineato, collegato a Google Maps; sotto, indirizzo · km all'andata · minuti · self service · data dell'ultimo prezzo; poi il pulsante.
- **SECONDO RISULTATO · PREZZO DA VERIFICARE** (ambra, maiuscoletto, separato da una linea tratteggiata) — stessa struttura, più la spiegazione: «oltre il 15% sotto la media provinciale · costerebbe 22,28 € in meno, ma solo se il prezzo fosse confermato».

Il nuovo importo `risparmio` (differenza fra il totale del consigliato e quello del dubbio) è calcolato nel modello, non nel testo. Anche la scheda Slovenia usa lo stesso blocco, così «Da <comune> al distributore…» sparisce da entrambe: il nome del distributore non è più sepolto in una frase. `mostraPercorso` è stata sostituita da `nodoNome` + `riempiDistributore`, e la riga `partenza` rimasta inutilizzata è stata tolta.

**Prova in browser** (Pordenone, gasolio, 50 l, 15 km/l): consigliato «CONAD SUPERSTORE PORCIA · via Lazio 58, 3,9 km · 5 min · self service · aggiornato il 23/11/26, 19:01»; secondo «BASILIANO · 37,1 km · 48 min · 1,564 €/l aggiornato il 02/10/26 (oltre un mese fa) · costerebbe 22,28 € in meno, ma solo se il prezzo fosse confermato»; Slovenia «PETROL VRTOJBA AC - JUG · 93,0 km · 63 min»; «Conviene l'Italia, risparmi 9,02 €».

Asset a `?v=29`, cache del service worker `:29`.

## v23.4 · Confronto e schede distributori

La soglia considera entrambi i viaggi, comprese parità e convenienza sotto una soglia. Vale per le opzioni mostrate. Per la Slovenia si usano i prezzi della pompa proposta, selezionata tra gli impianti con entrambi i carburanti disponibili. Il filtro usa i marcatori autostradali presenti nel feed, che non fornisce una classificazione stradale esplicita. Pedaggi e vignetta restano esclusi. Il prezzo massimo GOV.SI è mostrato separatamente. Il consiglio italiano è il migliore tra gli impianti confrontati. Le schede distinguono l’opzione consigliata e quella da verificare.
