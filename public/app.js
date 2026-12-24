// Confronto costo carburante: Italia (con sconto regionale FVG) vs Slovenia.

// Contributi regionali in €/litro per area (valori in vigore, LR 14/2010).
const SCONTI = {
  0: { benzina: 0.39, gasolio: 0.3 },
  1: { benzina: 0.29, gasolio: 0.2 },
  2: { benzina: 0.22, gasolio: 0.16 },
};
const BONUS_IBRIDA = 0.05; // €/litro per veicoli ibridi / basse emissioni
// Posizione di ripiego (Udine) per leggere il prezzo sloveno, che è identico
// in tutta la Slovenia fuori autostrada: serve solo se non c'è una località.
const POSIZIONE_RIPIEGO = { lat: 46.0635, lng: 13.2358 };

const $ = (id) => document.getElementById(id);
// token di sessione: evita che il browser riusi risposte salvate prima di un deploy
const SESSIONE = Date.now().toString(36);

const stato = {
  comuni: [],
  comune: null, // residenza: decide area e sconto
  partenza: null, // da dove si parte davvero: decide la distanza
  area: null,
  carburante: "benzina",
  ibrida: false,
  prezzoManuale: null,
  prezzoManualeSI: null,
  italia: null,
  prezziRegionali: { benzina: null, gasolio: null },
  prezziLocali: { benzina: null, gasolio: null },
  richiestaLocale: 0,
  slovenia: null,
  litri: 50,
  consumo: 15,
  prezzoManualeErrato: false,
  prezzoManualeSIErrato: false,
  dati: null,
  richiestaItalia: 0,
  richiestaSlovenia: 0,
};

// ---------------------------------------------------------------- formattazione
const num = (v, d = 2) =>
  Number.isFinite(v)
    ? v.toLocaleString("it-IT", { minimumFractionDigits: d, maximumFractionDigits: d })
    : "—";
const euro = (v, d = 2) => (Number.isFinite(v) ? `${num(v, d)} €` : "—");
const prezzo = (v) => (Number.isFinite(v) ? `${num(v, 3)} €/l` : "—");

// ---------------------------------------------------------------- distributori
// data e ora dell'ultimo prezzo comunicato dal gestore all'Osservaprezzi
const quando = (iso) => {
  const d = iso ? new Date(iso) : null;
  return d && Number.isFinite(d.getTime())
    ? new Intl.DateTimeFormat("it-IT", { dateStyle: "short", timeStyle: "short", timeZone: "Europe/Rome" }).format(d)
    : "";
};

// quanti giorni sono passati: un prezzo fermo da mesi va detto, non nascosto
const giorniDa = (iso) => {
  const d = iso ? new Date(iso) : null;
  return d && Number.isFinite(d.getTime()) ? Math.floor((Date.now() - d.getTime()) / 86400000) : null;
};
const prezzoVecchio = (iso) => {
  const g = giorniDa(iso);
  return g !== null && g >= 30;
};

const coordinate = (i) => (Number.isFinite(i?.lat) && Number.isFinite(i?.lng) ? `${i.lat},${i.lng}` : "");

function collegaMaps(elemento, impianto) {
  const coords = coordinate(impianto);
  elemento.hidden = !coords;
  if (coords) {
    elemento.href = `https://www.google.com/maps/dir/?api=1&destination=${coords}&travelmode=driving`;
  } else {
    elemento.removeAttribute("href");
  }
}

// Nome del distributore, collegato a Google Maps quando ci sono le coordinate.
function nodoNome(impianto) {
  const coords = coordinate(impianto);
  const nodo = coords ? document.createElement("a") : document.createTextNode(impianto?.nome || "");
  if (coords) {
    nodo.className = "percorso-distributore";
    nodo.href = `https://www.google.com/maps/search/?api=1&query=${coords}`;
    nodo.target = "_blank";
    nodo.rel = "noreferrer";
    nodo.textContent = impianto.nome;
    nodo.setAttribute("aria-label", `${impianto.nome} su Google Maps`);
  }
  return nodo;
}

// Blocco distributore: nome in evidenza e riga di dettagli sotto.
function riempiDistributore(blocco, impianto, dettagli) {
  blocco.hidden = !impianto;
  if (!impianto) return;
  blocco.querySelector(".distributore__nome").replaceChildren(nodoNome(impianto));
  blocco.querySelector(".distributore__meta").textContent = dettagli || "";
}

const normalizza = (s) =>
  s
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();

// ---------------------------------------------------------------- comuni
async function caricaComuni() {
  const res = await fetch("./data/comuni.json");
  const dati = await res.json();
  stato.comuni = dati
    .map((c) => ({ ...c, chiave: normalizza(c.nome) }))
    .sort((a, b) => a.nome.localeCompare(b.nome, "it"));
}

function cercaEsatto(testo) {
  const n = normalizza(testo);
  if (!n) return null;
  return stato.comuni.find((c) => c.chiave === n) ?? null;
}

function filtraComuni(q) {
  const n = normalizza(q);
  if (!n) return [];
  const inizio = [];
  const dentro = [];
  for (const c of stato.comuni) {
    if (c.chiave.startsWith(n)) inizio.push(c);
    else if (c.chiave.includes(n)) dentro.push(c);
  }
  return [...inizio, ...dentro].slice(0, 8);
}

// Selettore con lista filtrata, riutilizzato per residenza e partenza.
function creaCombo({ inputId, listId, onScegli, onTesto, completo }) {
  const input = $(inputId);
  const lista = $(listId);
  const risultati = lista.parentElement;
  let voci = [];
  let attivo = -1;

  function disegna(q) {
    voci = filtraComuni(q);
    attivo = -1;
    lista.innerHTML = "";

    if (!voci.length) {
      if (!q.trim()) return chiudi();
      const li = document.createElement("li");
      li.className = "combo__empty";
      li.textContent = "Nessun comune trovato";
      lista.append(li);
      risultati.hidden = false;
      input.setAttribute("aria-expanded", "true");
      return;
    }

    voci.forEach((c, i) => {
      const li = document.createElement("li");
      li.id = `${listId}-opt-${i}`;
      li.setAttribute("role", "option");
      li.setAttribute("aria-selected", "false");
      li.append(document.createTextNode(c.nome));
      if (c.area !== null) {
        const badge = document.createElement("span");
        badge.textContent = `Area ${c.area}`;
        li.append(badge);
      }
      li.addEventListener("mousedown", (e) => {
        e.preventDefault();
        scegli(c);
      });
      lista.append(li);
    });

    risultati.hidden = false;
    input.setAttribute("aria-expanded", "true");
  }

  function chiudi() {
    risultati.hidden = true;
    input.setAttribute("aria-expanded", "false");
    input.removeAttribute("aria-activedescendant");
    attivo = -1;
  }

  function evidenzia(i) {
    if (!voci.length) return;
    attivo = Math.max(0, Math.min(i, voci.length - 1));
    for (const li of lista.children) li.setAttribute("aria-selected", "false");
    const voce = lista.children[attivo];
    if (voce) {
      voce.setAttribute("aria-selected", "true");
      voce.scrollIntoView({ block: "nearest" });
      input.setAttribute("aria-activedescendant", voce.id);
    }
  }

  function scegli(c, daTastiera = false) {
    chiudi();
    onScegli(c);
    // Su telefono la tastiera virtuale resta aperta finché il campo ha il focus
    // e copre proprio le tabelle appena aggiornate: la si chiude subito.
    // Da tastiera invece il focus resta nel campo, così Tab prosegue da qui.
    if (!daTastiera && document.activeElement === input) input.blur();
  }

  input.addEventListener("input", () => {
    disegna(input.value);
    onTesto?.(input.value);
  });

  // un clic seleziona tutto il testo: si scrive sopra senza cancellare a mano.
  // Se il campo contiene già un comune valido si sovrascrive anche al secondo
  // clic (chi apre il campo vuole cambiare luogo), altrimenti resta il cursore.
  input.addEventListener("mousedown", (e) => {
    const pieno = Boolean(completo?.(input.value));
    if (document.activeElement === input && !pieno) return;
    e.preventDefault();
    input.focus();
    input.select();
  });

  input.addEventListener("focus", () => {
    input.select();
    if (input.value.trim()) disegna(input.value);
  });

  input.addEventListener("blur", () => setTimeout(chiudi, 120));

  input.addEventListener("keydown", (e) => {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      if (risultati.hidden) disegna(input.value);
      evidenzia(attivo + 1);
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      evidenzia(attivo - 1);
    } else if (e.key === "Enter") {
      if (attivo >= 0 && voci[attivo]) {
        e.preventDefault();
        scegli(voci[attivo], true);
      } else {
        const esatto = cercaEsatto(input.value);
        if (esatto) {
          e.preventDefault();
          scegli(esatto, true);
        }
      }
    } else if (e.key === "Escape") {
      chiudi();
    }
  });

  return {
    imposta(valore) {
      input.value = valore;
    },
    svuota() {
      input.value = "";
    },
    chiudi,
  };
}

// ---------------------------------------------------------------- dati
// Il sito è statico: i prezzi non arrivano da API interrogate in tempo reale,
// ma da /data/prezzi.json, che GitHub Actions rigenera tre volte al giorno.
// Serve perché MIMIT e goriva.si non permettono al browser di leggerli.
const FILE_DATI = "./data/prezzi.json";

async function caricaDati() {
  try {
    const res = await fetch(FILE_DATI, { cache: "no-cache" });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    stato.dati = await res.json();
  } catch (e) {
    stato.dati = { errore: e.message };
  }
  mostraAggiornamento();
  render();
  return stato.dati;
}

const datiPronti = () => (stato.dati && !stato.dati.errore ? stato.dati : null);

function mostraAggiornamento() {
  const generato = datiPronti()?.generato;
  const data = Date.parse(generato);
  const messaggio = Number.isFinite(data)
    ? `Dati di confronto Italia e Slovenia preparati il ${quando(generato)}${Date.now() - data > 86400000 ? " · Dati preparati oltre 24 ore fa" : ""}`
    : "Dati del confronto non caricati. Ricarica la pagina.";
  const nodo = $("aggiornato");
  nodo.textContent = messaggio;
  nodo.hidden = false;
}

async function caricaPrezziRegionali() {
  const dati = stato.dati ?? (await caricaDati());
  const pronti = dati && !dati.errore ? dati : null;
  for (const fuel of ["benzina", "gasolio"]) {
    stato.prezziRegionali[fuel] = pronti?.italia?.[fuel] ?? {
      errore: pronti
        ? "Prezzi regionali assenti in questo aggiornamento."
        : `Dati non caricati: ${dati?.errore ?? "errore di rete"}`,
    };
  }
  render();
}

async function caricaPrezziLocali() {
  const richiesta = ++stato.richiestaLocale;
  const comune = stato.comune;
  if (!comune) return;
  const dati = stato.dati ?? (await caricaDati());
  if (richiesta !== stato.richiestaLocale) return;
  const voce = dati?.comuni?.[comune.nome] ?? null;
  for (const fuel of ["benzina", "gasolio"]) {
    stato.prezziLocali[fuel] = voce?.[fuel] ?? {
      errore: dati?.errore
        ? `Dati non caricati: ${dati.errore}`
        : "Nessun prezzo MIMIT per questo comune. Inserisci il prezzo alla pompa nelle opzioni del calcolatore.",
      codice: "nessun_prezzo_locale",
    };
  }
  stato.italia = stato.prezziLocali[stato.carburante];
  render();
}

// il viaggio parte dal comune scelto come partenza, se c'è; altrimenti da casa
function localitaPartenza() {
  return stato.partenza ?? stato.comune ?? null;
}

// Distributori italiani raggiungibili dal comune di partenza: la pipeline ha già
// tenuto solo quelli che possono risultare convenienti su qualche combinazione
// di litri e consumo, con km e minuti di sola andata.
function candidatiItalia(carburante) {
  const base = localitaPartenza();
  if (!base) return null;
  const voci = stato.dati?.comuni?.[base.nome]?.it?.[carburante]?.candidati;
  if (!Array.isArray(voci) || !voci.length) return null;
  const anagrafica = stato.dati?.impiantiIT || {};
  const elenco = voci
    .map((v) => {
      const a = anagrafica[String(v.id)] || {};
      return {
        id: v.id,
        nome: a.n || "Distributore",
        indirizzo: a.i || "",
        lat: a.lat,
        lng: a.lng,
        prezzo: v.p,
        self: Boolean(v.s),
        verifica: Boolean(v.v),
        aggiornato: a.u || null,
        andataKm: v.km,
        ritornoKm: +(v.km * 2).toFixed(1),
        andataMin: v.m,
      };
    })
    .filter((v) => Number.isFinite(v.prezzo));
  return elenco.length ? elenco : null;
}

// Distributori sloveni raggiungibili dalla località di partenza: come per
// l'Italia, la pipeline ha già salvato una shortlist di impianti con il loro
// prezzo, km e minuti di sola andata. Dal 16 dicembre 2026 ogni distributore
// sloveno ha il suo prezzo.
function candidatiSlovenia(carburante) {
  const base = localitaPartenza();
  if (!base) return null;
  const voci = stato.dati?.comuni?.[base.nome]?.si?.[carburante]?.candidati;
  if (!Array.isArray(voci) || !voci.length) return null;
  const anagrafica = stato.dati?.impiantiSI || {};
  const elenco = voci
    .map((v) => {
      const a = anagrafica[String(v.id)] || {};
      return {
        id: v.id,
        nome: a.n || "Distributore",
        indirizzo: a.i || "",
        lat: a.lat,
        lng: a.lng,
        prezzo: v.p,
        verifica: Boolean(v.v),
        stima: Boolean(v.stima),
        andataKm: v.km,
        ritornoKm: +(v.km * 2).toFixed(1),
        andataMin: v.m,
      };
    })
    .filter((v) => Number.isFinite(v.prezzo));
  return elenco.length ? elenco : null;
}

async function caricaSlovenia() {
  const richiesta = ++stato.richiestaSlovenia;
  const base = localitaPartenza();
  const conCoordinate = Boolean(base?.lat);
  const dati = stato.dati ?? (await caricaDati());
  if (richiesta !== stato.richiestaSlovenia) return;

  if (dati?.errore) stato.slovenia = { errore: `Dati non caricati: ${dati.errore}` };
  else if (!base) stato.slovenia = { errore: "Scegli il comune di partenza per il distributore sloveno." };
  else if (!conCoordinate) stato.slovenia = { errore: "Distanza non disponibile per questo comune." };
  else stato.slovenia = dati?.comuni?.[base.nome]?.si ?? { errore: "Nessun distributore sloveno trovato per questa località." };
  render();
}

// ---------------------------------------------------------------- calcolo
function calcola() {
  const area = stato.area;
  const carburante = stato.carburante;
  const it = stato.italia;

  const scontoBase = area !== null ? SCONTI[area][carburante] : null;
  const sconto = scontoBase === null ? null : scontoBase + (stato.ibrida ? BONUS_IBRIDA : 0);

  const valido = Number.isFinite(stato.litri) && stato.litri >= 1 && stato.litri <= 200 && Number.isFinite(stato.consumo) && stato.consumo >= 3 && stato.consumo <= 40 && !stato.prezzoManualeErrato && !stato.prezzoManualeSIErrato;

  // ---- Italia: il distributore più conveniente, viaggio compreso.
  // Prezzo scritto a mano > distributore migliore nel raggio > mediana del comune.
  // Con litri o consumo non validi non c'è un totale da confrontare: nessun
  // distributore viene consigliato finché i valori non tornano validi.
  const candidati =
    valido && !Number.isFinite(stato.prezzoManuale) && sconto !== null ? candidatiItalia(carburante) : null;
  let impiantoIT = null;
  let impiantoIT2 = null;
  if (Number.isFinite(stato.prezzoManuale)) {
    impiantoIT = { prezzo: stato.prezzoManuale, ritornoKm: 0, andataMin: 0, manuale: true, nome: "" };
  } else if (candidati) {
    const costo = (v) => {
      const effettivo = Math.max(0, v.prezzo - sconto);
      // senza litri/consumo validi non c'è un totale da minimizzare: si ordina per prezzo
      return valido ? effettivo * stato.litri + (v.ritornoKm / stato.consumo) * effettivo : effettivo;
    };
    const migliore = (elenco) =>
      elenco.length
        ? elenco.reduce((a, v) => (!a || costo(v) < a._totale ? { ...v, _totale: costo(v) } : a), null)
        : null;

    const daVerificare = (v) => v.verifica || prezzoVecchio(v.aggiornato);
    impiantoIT = migliore(candidati.filter((v) => !daVerificare(v)));
    const dubbio = migliore(candidati.filter(daVerificare));
    if (dubbio && (!impiantoIT || dubbio._totale < impiantoIT._totale)) {
      impiantoIT2 = {
        ...dubbio,
        risparmio: impiantoIT && valido ? +(impiantoIT._totale - dubbio._totale).toFixed(2) : null,
      };
    }
  }

  const prezzoPompa = impiantoIT ? impiantoIT.prezzo : it?.media ?? null;
  const prezzoEff = prezzoPompa !== null && sconto !== null ? Math.max(0, prezzoPompa - sconto) : null;
  const soloPieno = prezzoEff !== null && (!impiantoIT || impiantoIT.manuale);
  const costoViaggioIT =
    valido && !soloPieno && prezzoEff !== null && Number.isFinite(impiantoIT?.ritornoKm)
      ? (impiantoIT.ritornoKm / stato.consumo) * prezzoEff
      : null;
  const totaleIT = valido && prezzoEff !== null ? prezzoEff * stato.litri + (costoViaggioIT ?? 0) : null;

  // ---- Slovenia: distributore più conveniente o prezzo scritto a mano.
  // Come per l'Italia: con un prezzo sloveno inserito si usa quello e non si
  // aggiunge il viaggio; altrimenti vale il distributore reale da goriva.si.
  let impiantoSI = null;
  if (Number.isFinite(stato.prezzoManualeSI)) {
    impiantoSI = { prezzo: stato.prezzoManualeSI, ritornoKm: 0, andataMin: 0, manuale: true, nome: "" };
  } else {
    const candidatiSI = candidatiSlovenia(carburante);
    if (candidatiSI) {
      // Se il confronto è sul solo pieno, il viaggio non entra nel totale e non
      // deve guidare la scelta dell'impianto: si prende quello con il prezzo più basso.
      const costoSI = (v) => (valido ? v.prezzo * (stato.litri + (soloPieno ? 0 : v.ritornoKm / stato.consumo)) : v.prezzo);
      const credibiliSI = candidatiSI.filter((v) => !v.verifica);
      const elencoSI = credibiliSI.length ? credibiliSI : candidatiSI;
      impiantoSI = elencoSI.reduce(
        (a, v) => (!a || costoSI(v) < a._totale ? { ...v, _totale: costoSI(v) } : a),
        null,
      );
    }
  }

  const prezzoSI = impiantoSI ? impiantoSI.prezzo : null;
  const totaleCarburanteSI = valido && prezzoSI !== null ? prezzoSI * stato.litri : null;

  // i km del viaggio sloveno arrivano dai dati, non più da un campo da compilare
  const km = Number.isFinite(impiantoSI?.ritornoKm) ? impiantoSI.ritornoKm : null;
  const litriViaggio = Number.isFinite(km) && valido ? km / stato.consumo : null;
  const costoViaggio =
    !soloPieno && litriViaggio !== null && prezzoSI !== null ? litriViaggio * prezzoSI : null;
  const totaleSI =
    totaleCarburanteSI !== null && (soloPieno || costoViaggio !== null)
      ? totaleCarburanteSI + (costoViaggio ?? 0)
      : null;

  return {
    soloPieno,
    sconto,
    prezzoPompa,
    prezzoEff,
    impiantoIT: impiantoIT ? { ...impiantoIT, _totale: undefined } : null,
    impiantoIT2: impiantoIT2 ? { ...impiantoIT2, _totale: undefined } : null,
    impiantoSI: impiantoSI ? { ...impiantoSI, _totale: undefined } : null,
    costoViaggioIT,
    totaleIT,
    prezzoSI,
    totaleCarburanteSI,
    costoViaggio,
    totaleSI,
    km,
    minutiSI: impiantoSI?.andataMin ?? null,
  };
}

function descriviSoglia(c) {
  const differenzaLitro = c.prezzoEff - c.prezzoSI;
  const differenzaViaggio = c.costoViaggio - (c.costoViaggioIT ?? 0);
  if (Math.abs(differenzaLitro) < 1e-9) {
    if (Math.abs(differenzaViaggio) < 1e-9) return "Stesso prezzo al litro e stesso costo di viaggio.";
    const paese = differenzaViaggio < 0 ? "la Slovenia" : "l’Italia";
    return `A parità di prezzo al litro, conviene <strong>${paese}</strong>: il viaggio costa ${euro(Math.abs(differenzaViaggio))} in meno.`;
  }
  if (differenzaLitro > 0 && differenzaViaggio <= 0) {
    return "Con i dati mostrati, la Slovenia conviene a ogni quantità: il carburante costa meno e il viaggio non costa di più.";
  }
  if (differenzaLitro < 0 && differenzaViaggio >= 0) {
    return "Con i dati mostrati, l’Italia conviene a ogni quantità: il carburante costa meno e il viaggio non costa di più.";
  }
  const soglia = differenzaViaggio / differenzaLitro;
  // È una quantità di carburante, non un risparmio in euro: le due cifre
  // possono somigliarsi, quindi il testo dice esplicitamente che è in litri.
  const verso = differenzaLitro > 0 ? "oltre" : "sotto";
  return `Con i dati mostrati, la soglia di convenienza è di <strong>${num(soglia, 1)} litri</strong>: ${verso} quella quantità conviene ${differenzaLitro > 0 ? "la Slovenia" : "l’Italia"}.`;
}

// ---------------------------------------------------------------- rendering
const BANDIERE = {
  it: `<svg class="bandierina" viewBox="0 0 21 14" aria-hidden="true"><rect width="21" height="14" fill="#fff"/><rect width="7" height="14" fill="#009246"/><rect x="14" width="7" height="14" fill="#ce2b37"/><rect x=".35" y=".35" width="20.3" height="13.3" rx="1.6" fill="none" stroke="rgba(0,0,0,.18)" stroke-width=".7"/></svg>`,
  si: `<svg class="bandierina" viewBox="0 0 21 14" aria-hidden="true"><rect width="21" height="14" fill="#fff"/><rect y="4.67" width="21" height="4.66" fill="#005da4"/><rect y="9.33" width="21" height="4.67" fill="#ed1c24"/><path d="M5.4 3.2h3.4v3.3c0 1.6-1.7 2.4-1.7 2.4S5.4 8.1 5.4 6.5Z" fill="#fff" stroke="#005da4" stroke-width=".6"/><path d="M5.9 6.4 7.1 4.7l1.2 1.7Z" fill="#005da4"/><rect x=".35" y=".35" width="20.3" height="13.3" rx="1.6" fill="none" stroke="rgba(0,0,0,.18)" stroke-width=".7"/></svg>`,
};

const NOMI_PROVINCE = { GO: "Gorizia", PN: "Pordenone", TS: "Trieste", UD: "Udine" };
const mediaProvinciale = (sigla) => `Media provinciale di ${NOMI_PROVINCE[sigla] ?? sigla}`;

function aggiornaDomandaGemini() {
  const nome = stato.carburante === "gasolio" ? "gasolio" : "benzina 95";
  $("domanda-gemini").value = `Come cambieranno nei prossimi giorni i prezzi di ${nome} in Italia (Friuli-Venezia Giulia) e in Slovenia? Sale, scende o resta stabile, di quanto circa in €/l? Quale dei due paesi converrà di più? In Slovenia dal 16 dicembre 2026 i prezzi sono liberi: ogni distributore fissa il suo prezzo e può cambiarlo quando vuole, senza aggiornamenti a scadenza fissa. Usa notizie recenti e i dati di goriva.si (https://goriva.si/) e MIMIT. Non ripetere i prezzi di oggi: dai solo la previsione. Rispondi in italiano, in massimo due frasi e 45 parole. Su una riga separata aggiungi il link diretto alla fonte e la data dei dati. Non inventare fonti o date.`;
}

function render() {
  const c = calcola();
  for (const [id, ok] of [["litri", Number.isFinite(stato.litri)], ["consumo", Number.isFinite(stato.consumo)], ["prezzo-it", !stato.prezzoManualeErrato], ["prezzo-si", !stato.prezzoManualeSIErrato]]) {
    $(id).setAttribute("aria-invalid", String(!ok));
  }
  const it = stato.italia;
  const si = stato.slovenia;
  const base = localitaPartenza();

  // Una tabella per carburante: media FVG, il tuo comune scontato, Slovenia.
  for (const fuel of ["benzina", "gasolio"]) {
    const reg = stato.prezziRegionali[fuel];
    const loc = stato.prezziLocali[fuel];
    const sconto = stato.area !== null ? SCONTI[stato.area][fuel] + (stato.ibrida ? BONUS_IBRIDA : 0) : null;
    const manuale = fuel === stato.carburante && Number.isFinite(stato.prezzoManuale);
    const baseLocale = manuale ? stato.prezzoManuale : Number.isFinite(loc?.media) ? loc.media : null;
    const fonteLocale = manuale
      ? "Prezzo inserito"
      : loc?.provinciaStima
        ? mediaProvinciale(loc.provinciaStima)
        : Number.isFinite(loc?.media)
          ? "Mediana comunale"
          : "";
    const finale = baseLocale !== null && sconto !== null ? Math.max(0, baseLocale - sconto) : null;
    const valoreReg = Number.isFinite(reg?.media) ? reg.media : null;
    // media degli impianti sloveni: il confronto del calcolatore usa quello scelto
    const valoreSI = Number.isFinite(stato.dati?.slovenia?.[fuel]) ? stato.dati.slovenia[fuel] : null;

    $("fvg-" + fuel).textContent = valoreReg !== null ? prezzo(valoreReg) : reg?.errore ? "Non disponibile" : "Caricamento…";
    $("si-" + fuel).textContent = valoreSI !== null ? prezzo(valoreSI) : stato.dati?.errore ? "Non disponibile" : "Caricamento…";

    const rigaTua = $("riga-tua-" + fuel);
    rigaTua.hidden = !stato.comune;
    $("tua-comune-" + fuel).textContent = stato.comune ? stato.comune.nome : "Il tuo comune";
    $("tua-nota-" + fuel).textContent =
      [fonteLocale, sconto === null ? "" : `Area ${stato.area} − ${prezzo(sconto)}${stato.ibrida ? " · ibrida" : ""}`].filter(Boolean).join(" · ");
    $("tua-" + fuel).textContent =
      finale !== null ? prezzo(finale) : loc?.codice === "nessun_prezzo_locale" ? "Nessun prezzo locale" : loc?.errore ? "Non disponibile" : stato.comune ? "…" : "—";

    // badge con il risparmio della riga più economica rispetto alla seconda
    for (const riga of $("fvg-" + fuel).closest("table").querySelectorAll(".prezzi-riga")) {
      const badge = riga.querySelector(".prezzi-badge");
      if (badge) badge.hidden = true;
    }
    const ordinate = [
      [$("fvg-" + fuel).closest("tr"), valoreReg],
      [rigaTua, rigaTua.hidden ? null : finale],
      [$("si-" + fuel).closest("tr"), valoreSI],
    ]
      .filter(([, v]) => Number.isFinite(v))
      .sort((a, b) => a[1] - b[1]);

    // solo con tre voci a confronto: sulla sola media regionale il risparmio non sarebbe reale
    if (ordinate.length >= 3) {
      const risparmio = ordinate[1][1] - ordinate[0][1];
      const badge = ordinate[0][0].querySelector(".prezzi-badge");
      if (badge && risparmio >= 0.001) {
        badge.textContent = `− ${num(risparmio, 3)} €/l`;
        badge.hidden = false;
      }
    }
  }

  const quantita = Number.isFinite(stato.litri)
    ? `${num(stato.litri, 0)} ${stato.litri === 1 ? "litro" : "litri"} di ${stato.carburante}`
    : "—";

  // ---- Italia
  $("it-pompa").textContent = prezzo(c.prezzoPompa);
  $("it-sconto").textContent =
    c.sconto === null ? "—" : `− ${prezzo(c.sconto)}${stato.ibrida ? " (ibrida)" : ""}`;
  $("it-eff").textContent = prezzo(c.prezzoEff);
  $("it-carburante").textContent = euro(
    c.totaleIT === null ? null : c.totaleIT - (Number.isFinite(c.costoViaggioIT) ? c.costoViaggioIT : 0),
  );
  $("it-viaggio").textContent = c.impiantoIT && !c.impiantoIT.manuale
    ? (c.impiantoIT.ritornoKm > 0 ? `${num(c.impiantoIT.ritornoKm, 0)} km` : "Nessun viaggio")
    : "—";
  $("it-minuti").textContent = c.impiantoIT
    ? (c.impiantoIT.ritornoKm > 0 ? `${num(c.impiantoIT.andataMin, 0)} min` : "—")
    : "—";
  $("it-costo-viaggio").textContent = euro(c.costoViaggioIT);
  $("it-litri").textContent = Number.isFinite(stato.litri) ? `per ${quantita}` : quantita;
  $("it-totale").textContent = euro(c.totaleIT);
  $("it-viaggio-incluso").hidden = !Number.isFinite(c.totaleIT) || (!c.soloPieno && !(c.costoViaggioIT > 0));
  $("it-viaggio-incluso").textContent = c.soloPieno ? "Viaggio escluso per entrambi" : "Viaggio incluso";

  const notaIT = $("it-nota");
  const sceltoIT = c.impiantoIT && !c.impiantoIT.manuale ? c.impiantoIT : null;
  const aggiornatoIT = quando(sceltoIT?.aggiornato);
  riempiDistributore(
    $("it-distributore"),
    sceltoIT,
    sceltoIT
      ? [
        sceltoIT.indirizzo,
        `${num(sceltoIT.andataKm, 1)} km all’andata`,
        `${num(sceltoIT.andataMin, 0)} min`,
        sceltoIT.self ? "self service" : "",
        aggiornatoIT ? `prezzo aggiornato il ${aggiornatoIT}${prezzoVecchio(sceltoIT.aggiornato) ? " (oltre un mese fa)" : ""}` : "",
      ].filter(Boolean).join(" · ")
      : "",
  );
  if (c.impiantoIT?.manuale) {
    notaIT.textContent = "Prezzo alla pompa inserito da te.";
  } else if (c.impiantoIT) {
    notaIT.textContent = "";
  } else if (it?.provinciaStima) {
    notaIT.textContent = `Prezzo stimato. ${mediaProvinciale(it.provinciaStima)}: ${prezzo(it.media)}.`;
  } else if (it?.errore) {
    notaIT.textContent = `${it.errore} Puoi anche scrivere il prezzo a mano.`;
  } else if (it) {
    notaIT.textContent = `Mediana di ${it.impianti} impianti nel comune${it.self ? " (self service)" : ""}: ${prezzo(it.media)}.`;
  } else {
    notaIT.textContent = "";
  }
  collegaMaps($("it-maps"), c.impiantoIT?.manuale ? null : c.impiantoIT);

  // Prezzo alternativo da verificare prima di partire.
  const secondo = c.impiantoIT2;
  const aggiornato2 = quando(secondo?.aggiornato);
  riempiDistributore(
    $("it-alternativa"),
    secondo,
    secondo
      ? [
        secondo.indirizzo,
        `${num(secondo.andataKm, 1)} km all’andata`,
        `${num(secondo.andataMin, 0)} min`,
        `${prezzo(secondo.prezzo)}${aggiornato2 ? ` aggiornato il ${aggiornato2}${prezzoVecchio(secondo.aggiornato) ? " (oltre un mese fa)" : ""}` : ""}`,
        secondo.verifica ? "oltre il 15% sotto il riferimento provinciale" : "",
        Number.isFinite(secondo.risparmio)
          ? `costerebbe ${euro(secondo.risparmio)} in meno, ma solo se il prezzo fosse confermato`
          : "",
      ].filter(Boolean).join(" · ")
      : "",
  );
  collegaMaps($("it-alternativa-maps"), secondo || null);

  // ---- Slovenia
  $("si-prezzo").textContent = prezzo(c.prezzoSI);
  $("si-eff").textContent = prezzo(c.prezzoSI);
  $("si-carburante").textContent = euro(c.totaleCarburanteSI);
  const manualeSI = Boolean(c.impiantoSI?.manuale);
  $("si-viaggio").textContent = manualeSI
    ? "Nessun viaggio"
    : Number.isFinite(c.km)
      ? (c.km > 0 ? `${num(c.km, 0)} km` : "Nessun viaggio")
      : "—";
  $("si-minuti").textContent = !manualeSI && c.km > 0 && Number.isFinite(c.minutiSI) ? `${num(c.minutiSI, 0)} min` : "—";
  $("si-costo-viaggio").textContent = euro(c.costoViaggio);
  $("si-totale").textContent = euro(c.totaleSI);
  $("si-viaggio-incluso").hidden = !Number.isFinite(c.totaleSI) || (!c.soloPieno && !(c.costoViaggio > 0));
  $("si-viaggio-incluso").textContent = c.soloPieno ? "Viaggio escluso per entrambi" : "Viaggio incluso";

  const impianto = c.impiantoSI && !c.impiantoSI.manuale ? c.impiantoSI : null;
  const percorso = impianto && base && Number.isFinite(base.lat) && Number.isFinite(base.lng);
  const dettagliSI = percorso
    ? [
      impianto.indirizzo,
      Number.isFinite(impianto.andataKm)
        ? `${num(impianto.andataKm, 1)} km all’andata${impianto.stima ? " (stima)" : ""}`
        : "",
      Number.isFinite(impianto.andataMin) ? `${num(impianto.andataMin, 0)} min` : "",
    ].filter(Boolean).join(" · ")
    : "";
  const senzaDistanza = base && !percorso && !Number.isFinite(base.lat)
    ? "Distanza non disponibile per questo comune."
    : "";

  const notaSI = $("si-nota");
  if (manualeSI) notaSI.textContent = "Prezzo sloveno inserito da te.";
  else if (si?.errore) notaSI.textContent = si.errore;
  else notaSI.textContent = percorso ? "" : senzaDistanza;

  riempiDistributore($("si-distributore"), percorso ? impianto : null, dettagliSI);
  collegaMaps($("si-maps"), impianto);

  // ---- verdetto
  const v = $("verdetto");
  const etichetta = v.querySelector(".verdict__label");
  const valore = v.querySelector(".verdict__value");
  let vincitore = null;
  v.className = "verdict";

  if (!Number.isFinite(stato.litri) || !Number.isFinite(stato.consumo) || stato.prezzoManualeErrato || stato.prezzoManualeSIErrato) {
    etichetta.textContent = "Controlla i valori";
    valore.textContent = "Correggi i campi evidenziati";
    v.classList.add("verdict--pari");
  } else if (!stato.comune) {
    etichetta.textContent = stato.prezzoManuale !== null || stato.prezzoManualeSI !== null ? "Manca il comune" : "Per iniziare";
    valore.textContent = "Scegli il comune per calcolare lo sconto";
    v.classList.add("verdict--pari");
  } else if (c.totaleIT === null && c.totaleSI === null) {
    const errore = it?.errore || si?.errore;
    if (errore) {
      etichetta.textContent = "Dati non disponibili";
      valore.textContent = "Controlla il comune o scrivi il prezzo";
      v.classList.add("verdict--pari");
    } else {
      etichetta.textContent = "In attesa dei dati";
      valore.textContent = "Sto recuperando i prezzi…";
    }
  } else if (c.totaleSI === null) {
    if (!si) {
      etichetta.textContent = "In attesa dei dati";
      valore.textContent = "Sto recuperando il prezzo sloveno…";
    } else if (si.errore || !Number.isFinite(c.prezzoSI)) {
      etichetta.textContent = "Slovenia non disponibile";
      valore.textContent = "Confronto non possibile";
      v.classList.add("verdict--pari");
    } else {
      // il prezzo sloveno c'è ma il distributore non ha il percorso: niente verdetto
      etichetta.textContent = "Manca il percorso";
      valore.textContent = "Distributore sloveno non disponibile";
      v.classList.add("verdict--pari");
    }
  } else if (c.totaleIT === null) {
    etichetta.textContent = "Manca il prezzo italiano";
    valore.textContent = "Scrivilo o scegli il comune";
    v.classList.add("verdict--pari");
  } else {
    const differenza = c.totaleIT - c.totaleSI;
    // "circa" solo se il confronto usa davvero un prezzo stimato, non un impianto
    const risparmio = !c.impiantoIT && it?.provinciaStima ? "Risparmi circa" : "Risparmi";
    if (Math.abs(differenza) < 0.05) {
      etichetta.textContent = "Praticamente identici";
      valore.textContent = `Differenza di ${euro(Math.abs(differenza))}`;
      v.classList.add("verdict--pari");
    } else if (differenza > 0) {
      etichetta.textContent = "Conviene la Slovenia";
      valore.textContent = `${risparmio} ${euro(differenza)}`;
      vincitore = "si";
    } else {
      etichetta.textContent = "Conviene l'Italia";
      valore.textContent = `${risparmio} ${euro(-differenza)}`;
      vincitore = "it";
    }
  }

  if (vincitore) v.classList.add(`verdict--${vincitore}`);
  const bandiera = $("verdetto-bandiera");
  bandiera.hidden = vincitore === null;
  bandiera.innerHTML = vincitore ? BANDIERE[vincitore] : "";

  const primo = vincitore ?? "it";
  for (const prefisso of ["riga"]) {
    const elemento = $(`${prefisso}-${primo}`);
    const elenco = elemento.parentElement;
    if (elenco.firstElementChild !== elemento) elenco.prepend(elemento);
  }

  const notaConfronto = $("verdetto-solo-pieno");
  notaConfronto.hidden = !c.soloPieno || !Number.isFinite(c.totaleIT) || !Number.isFinite(c.totaleSI);
  notaConfronto.textContent = vincitore ? "Risparmio sul pieno" : "Confronto sul pieno";

  // ---- barre
  const barre = $("barre");
  if (c.totaleIT !== null && c.totaleSI !== null) {
    barre.hidden = false;
    const massimo = Math.max(c.totaleIT, c.totaleSI);
    $("barra-it").style.width = `${(c.totaleIT / massimo) * 100}%`;
    $("barra-si").style.width = `${(c.totaleSI / massimo) * 100}%`;
    $("barra-it-cifra").textContent = euro(c.totaleIT);
    $("barra-si-cifra").textContent = euro(c.totaleSI);
  } else {
    barre.hidden = true;
  }

  // ---- punto di pareggio e stima dei prezzi
  const be = $("breakeven");
  const sogliaRisultato = $("soglia-risultato");
  const mostraSoglia = !c.soloPieno && c.totaleIT !== null && c.totaleSI !== null;
  const mostraStima = c.totaleIT !== null && c.totaleSI !== null;
  $("stima-prezzi").hidden = !mostraStima;
  aggiornaDomandaGemini();
  be.hidden = !mostraSoglia && !mostraStima;
  $("soglia-titolo").hidden = !mostraSoglia;
  sogliaRisultato.hidden = !mostraSoglia;
  if (mostraSoglia) sogliaRisultato.innerHTML = descriviSoglia(c);

  aggiornaHint();
}

function aggiornaHint() {
  const c = stato.comune;

  const hintComune = $("hint-comune");
  if (c && stato.area !== null) {
    hintComune.textContent = `${c.nome} · Area ${stato.area} — sconto ${prezzo(SCONTI[stato.area][stato.carburante])} sulla ${stato.carburante === "gasolio" ? "gasolio" : "benzina"}.`;
    hintComune.className = "hint hint--ok";

  } else {
    hintComune.textContent = "Scegli il tuo comune per applicare lo sconto della tua area.";
    hintComune.className = "hint";
  }

  const hintPartenza = $("hint-partenza");
  if (stato.partenza && c && stato.partenza.istat !== c.istat) {
    hintPartenza.textContent = `Parto da ${stato.partenza.nome}: distanza e distributore calcolati da lì. Lo sconto resta quello di ${c.nome}.`;
    hintPartenza.className = "hint hint--ok";
  } else if (stato.partenza) {
    hintPartenza.textContent = "Parto dal comune di residenza.";
    hintPartenza.className = "hint";
  } else {
    hintPartenza.textContent =
      "Se parti da un altro posto, scrivilo qui: ricalcolo i distributori consigliati in Italia e in Slovenia.";
    hintPartenza.className = "hint";
  }

  const hintPrezzo = $("hint-prezzo");
  if (stato.prezzoManualeErrato) {
    hintPrezzo.textContent = "Prezzo fuori intervallo: usa un valore fra 0,50 e 3,50 €/l.";
    hintPrezzo.className = "hint hint--warn";
  } else if (stato.prezzoManuale !== null) {
    hintPrezzo.textContent = "Stai usando il prezzo che hai inserito.";
    hintPrezzo.className = "hint";
  } else if (stato.italia?.media) {
    const riferimento = stato.italia.provinciaStima ? mediaProvinciale(stato.italia.provinciaStima) : "Mediana del comune";
    hintPrezzo.textContent = `${riferimento}: ${prezzo(stato.italia.media)}. Lascia vuoto per usare il confronto automatico.`;
    hintPrezzo.className = "hint hint--ok";
  } else if (stato.italia?.errore) {
    hintPrezzo.textContent = "Prezzo non disponibile: scrivi il prezzo alla pompa.";
    hintPrezzo.className = "hint hint--warn";
  } else {
    hintPrezzo.textContent = "Lascia vuoto per usare il confronto automatico.";
    hintPrezzo.className = "hint";
  }

  const hintPrezzoSI = $("hint-prezzo-si");
  if (stato.prezzoManualeSIErrato) {
    hintPrezzoSI.textContent = "Prezzo fuori intervallo: usa un valore fra 0,50 e 3,50 €/l.";
    hintPrezzoSI.className = "hint hint--warn";
  } else if (stato.prezzoManualeSI !== null) {
    hintPrezzoSI.textContent = "Stai usando il prezzo sloveno che hai inserito.";
    hintPrezzoSI.className = "hint";
  } else {
    hintPrezzoSI.textContent = "Lascia vuoto per usare il distributore sloveno consigliato.";
    hintPrezzoSI.className = "hint";
  }
}

// ---------------------------------------------------------------- eventi
async function ricarica() {
  ++stato.richiestaItalia;
  ++stato.richiestaSlovenia;
  stato.italia = null;
  stato.slovenia = null;
  render();
  await Promise.all([caricaPrezziLocali(), caricaSlovenia(), caricaPrezziRegionali()]);
  render();
}

async function ricaricaSlovenia() {
  ++stato.richiestaSlovenia;
  stato.slovenia = null;
  render();
  await caricaSlovenia();
  render();
}

let comboResidenza;
let comboPartenza;

// I due prezzi scritti a mano sono indipendenti ma si azzerano insieme:
// un valore inserito per un comune o un carburante non vale per un altro.
function azzeraPrezziManuali() {
  stato.prezzoManuale = null;
  stato.prezzoManualeErrato = false;
  stato.prezzoManualeSI = null;
  stato.prezzoManualeSIErrato = false;
  $("prezzo-it").value = "";
  $("prezzo-si").value = "";
}

function scegliResidenza(c) {
  stato.comune = c;
  ++stato.richiestaLocale;
  stato.prezziLocali = { benzina: null, gasolio: null };
  comboResidenza.imposta(c.nome);

  stato.area = c.area;

  // la partenza torna al comune di residenza
  stato.partenza = c;
  comboPartenza.imposta(c.nome);
  $("partenza").disabled = false;

  azzeraPrezziManuali();

  ricarica();
}

function scegliPartenza(c) {
  stato.partenza = c;
  comboPartenza.imposta(c.nome);
  ricaricaSlovenia();
}

function agganciaEventi() {
  comboResidenza = creaCombo({
    inputId: "comune",
    listId: "suggerimenti",
    completo: (v) => Boolean(cercaEsatto(v)),
    onScegli: scegliResidenza,
    onTesto: (testo) => {
      const esatto = cercaEsatto(testo);
      if (esatto) {
        if (stato.comune?.istat !== esatto.istat) scegliResidenza(esatto);
        return;
      }
      if (stato.comune) {
        ++stato.richiestaItalia;
        ++stato.richiestaSlovenia;
        stato.italia = null;
        stato.slovenia = null;
        stato.comune = null;
        stato.area = null;
        stato.partenza = null;
        comboPartenza.svuota();
        $("partenza").disabled = true;
        ++stato.richiestaLocale;
        stato.prezziLocali = { benzina: null, gasolio: null };
        render();
      }
    },
  });

  comboPartenza = creaCombo({
    inputId: "partenza",
    listId: "suggerimenti-partenza",
    completo: (v) => Boolean(cercaEsatto(v)),
    onScegli: scegliPartenza,
    onTesto: (testo) => {
      const esatto = cercaEsatto(testo);
      if (esatto) {
        if (stato.partenza?.istat !== esatto.istat) scegliPartenza(esatto);
        return;
      }
      // campo svuotato o testo non riconosciuto: si torna a partire da casa
      if (stato.partenza !== null) {
        stato.partenza = null;
        ricaricaSlovenia();
      }
    },
  });

  for (const r of document.querySelectorAll('input[name="carburante"]')) {
    r.addEventListener("change", (e) => {
      stato.carburante = e.target.value;
      stato.italia = stato.prezziLocali[stato.carburante];
      azzeraPrezziManuali();
      ricaricaSlovenia();
    });
  }

  $("ibrida").addEventListener("change", (e) => {
    stato.ibrida = e.target.checked;
    render();
  });

  $("prezzo-it").addEventListener("input", (e) => {
    const v = e.target.valueAsNumber;
    stato.prezzoManualeErrato = e.target.validity.badInput || (e.target.value.trim() !== "" && (!Number.isFinite(v) || v < 0.5 || v > 3.5));
    stato.prezzoManuale = e.target.value.trim() === "" || stato.prezzoManualeErrato ? null : v;
    render();
  });

  $("prezzo-si").addEventListener("input", (e) => {
    const v = e.target.valueAsNumber;
    stato.prezzoManualeSIErrato = e.target.validity.badInput || (e.target.value.trim() !== "" && (!Number.isFinite(v) || v < 0.5 || v > 3.5));
    stato.prezzoManualeSI = e.target.value.trim() === "" || stato.prezzoManualeSIErrato ? null : v;
    render();
  });

  $("litri").addEventListener("input", (e) => {
    const v = e.target.valueAsNumber;
    stato.litri = Number.isFinite(v) && v >= 1 && v <= 200 ? v : NaN;
    render();
  });

  $("consumo").addEventListener("input", (e) => {
    const v = e.target.valueAsNumber;
    stato.consumo = Number.isFinite(v) && v >= 3 && v <= 40 ? v : NaN;
    render();
  });

  $("form").addEventListener("submit", (e) => e.preventDefault());
}

// ---------------------------------------------------------------- avvio
async function avvia() {
  agganciaEventi();
  try {
    await caricaComuni();
  } catch {
    $("hint-comune").textContent = "Elenco comuni non disponibile.";
  }
  render();
  await caricaDati();
  await Promise.all([caricaSlovenia(), caricaPrezziRegionali()]);
  render();
}

$("apri-gemini").addEventListener("click", async () => {
  const statoCopia = $("esito-copia-gemini");
  try {
    await navigator.clipboard.writeText($("domanda-gemini").value);
    statoCopia.textContent = "Domanda copiata. Incollala in Gemini.";
  } catch {
    statoCopia.textContent = "Copia la domanda dal campo di testo e incollala in Gemini.";
  }
});

avvia();

// Un piccolo rimbalzo quando si raggiunge il fondo della pagina.
const contenuto = document.querySelector("main");
const movimentoRidotto = window.matchMedia("(prefers-reduced-motion: reduce)");
let eraInFondo = false;
let ultimoRimbalzo = -Infinity;
window.addEventListener("scroll", () => {
  const limite = document.documentElement.scrollHeight - window.innerHeight;
  // Ignora la variazione di pochi pixel prodotta dal rimbalzo stesso.
  const inFondo = limite > 2 && window.scrollY >= limite - (eraInFondo ? 8 : 2);
  const adesso = performance.now();
  if (inFondo && !eraInFondo && !movimentoRidotto.matches && adesso - ultimoRimbalzo >= 700) {
    ultimoRimbalzo = adesso;
    contenuto.classList.add("rimbalzo-fine");
    window.setTimeout(() => contenuto.classList.remove("rimbalzo-fine"), 520);
  }
  eraInFondo = inFondo;
}, { passive: true });

// Il sito è installabile come app: registra il service worker che tiene una
// copia della pagina per l'uso senza rete. I prezzi restano online.
if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("./sw.js").catch(() => {});
  });
}
