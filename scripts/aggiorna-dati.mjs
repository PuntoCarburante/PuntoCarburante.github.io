// Prepara public/data/prezzi.json per il sito statico su GitHub Pages.
//
// Perché esiste: MIMIT e goriva.si non mandano header CORS, quindi il browser
// non può leggerli. Questo script gira in GitHub Actions (dove il CORS non
// esiste), calcola i numeri una volta e li scrive in un file che il sito legge
// dallo stesso origin.
//
// Uso: node scripts/aggiorna-dati.mjs [--prova]
//   --prova  non scrive il file, stampa solo un riepilogo

import fs from "node:fs/promises";
import path from "node:path";

const MIMIT_AREA = "https://carburanti.mise.gov.it/ospzApi/search/area";
const GORIVA_SEARCH = "https://goriva.si/api/v1/search/";
const OSRM = "https://router.project-osrm.org/table/v1/driving/";
const UA = "puntocarburante-dati/1.0 (+https://github.com/)";
const REGIONE_FVG = 15;
const FATTORE_STIMA = 1.4;
const CENTRO_FVG = { lat: 46.09, lng: 13.08 };
const RAGGIO_SI = 250000;
const CONCORRENZA = 5;
const USCITA = path.join("public", "data", "prezzi.json");

// Italia: gli impianti veri, non solo la mediana comunale.
// Raggio d'aria solo per scremare prima di chiedere la strada; il limite vero è
// quello stradale di sola andata.
const RAGGIO_ARIA_IT = 70000;
const RAGGIO_STRADA_IT = 50;
const SALVATI_IT = 5;
const VELOCITA_STIMA = 60; // km/h usati solo quando OSRM non risponde
// Sotto questa frazione della mediana provinciale il prezzo MIMIT è trattato come
// da verificare: resta in tabella come secondo risultato, non come consiglio.
const SOGLIA_SOSPETTO = 0.85;

// Slovenia: dal 16 dicembre 2026 i prezzi sono liberi, ogni distributore ha il
// suo. Stessa logica dell'Italia: per ogni comune una shortlist di impianti.
const RAGGIO_ARIA_SI = 150000; // aria, solo per scremare prima di chiedere la strada
const RAGGIO_STRADA_SI = 120; // km di sola andata
const SALVATI_SI = 5;
const SOGLIA_SOSPETTO_SI = 0.85;

// stessi valori del sito (app.js): devono restare allineati
const SCONTI = {
  0: { benzina: 0.39, gasolio: 0.3 },
  1: { benzina: 0.29, gasolio: 0.2 },
  2: { benzina: 0.22, gasolio: 0.16 },
};
const BONUS_IBRIDA = 0.05;

// La scelta del distributore dipende da litri e consumo: la shortlist salvata
// è l'unione dei vincitori su questa griglia, così il sito può ricalcolare il
// minimo esatto per i valori scelti dall'utente.
const GRIGLIA_LITRI = [5, 10, 15, 20, 25, 30, 40, 50, 60, 80, 100, 120, 150, 180, 200];
const GRIGLIA_CONSUMI = [3, 4, 5, 6, 8, 10, 12, 15, 18, 20, 25, 30, 35, 40];

const prova = process.argv.includes("--prova");

// ---------------------------------------------------------------- util
const median = (xs) => {
  const s = [...xs].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};
const normalizza = (nome) =>
  (nome || "").normalize("NFD").replace(/[^A-Za-z0-9]/g, "").toUpperCase();
const ore = () => new Date().toISOString().replace("T", " ").slice(0, 16);
const log = (...a) => console.log(`[${ore()}]`, ...a);

async function prendi(url, opzioni = {}, ms = 20000) {
  const res = await fetch(url, {
    ...opzioni,
    headers: { "user-agent": UA, ...(opzioni.headers || {}) },
    signal: AbortSignal.timeout(ms),
  });
  return res;
}

// ---------------------------------------------------------------- MIMIT
async function impiantiMimit(fuelType) {
  const res = await prendi(MIMIT_AREA, {
    method: "POST",
    headers: { "content-type": "application/json", accept: "application/json" },
    body: JSON.stringify({ region: REGIONE_FVG, province: "", town: "", fuelType }),
  });
  if (!res.ok) throw new Error(`MIMIT HTTP ${res.status}`);
  const data = await res.json();
  if (data.success === false || !Array.isArray(data.results)) throw new Error("Risposta MIMIT non valida");
  return data.results;
}

// "via verdi 9 33070 - BUDOIA PN" -> { comune: "BUDOIA", prov: "PN" }
function localita(address) {
  const coda = (address || "").split(/\s+-\s+/).at(-1)?.trim() || "";
  const m = coda.match(/^(.+?)\s+([A-Z]{2})$/);
  return m ? { comune: m[1].trim(), prov: m[2].toUpperCase() } : null;
}

function prezziPerImpianto(impianto, fuelId) {
  return (impianto.fuels || [])
    .filter((f) => f.fuelId === fuelId && Number.isFinite(f.price) && f.price >= 0.9 && f.price <= 3.5)
    .map((f) => ({ price: f.price, isSelf: !!f.isSelf, id: impianto.id }));
}

function sintesi(prezzi, fonte, extra = {}) {
  if (!prezzi.length) return null;
  const self = prezzi.filter((p) => p.isSelf);
  const usati = self.length >= 2 ? self : prezzi;
  return {
    media: +median(usati.map((p) => p.price)).toFixed(3),
    min: +Math.min(...usati.map((p) => p.price)).toFixed(3),
    max: +Math.max(...usati.map((p) => p.price)).toFixed(3),
    impianti: new Set(usati.map((p) => p.id)).size,
    self: self.length >= 2,
    fonte,
    ...extra,
  };
}

async function datiItalia() {
  const [benzinaImpianti, gasolioImpianti] = await Promise.all([
    impiantiMimit("1-x"),
    impiantiMimit("2-x"),
  ]);
  log(`MIMIT: ${benzinaImpianti.length} impianti benzina, ${gasolioImpianti.length} gasolio`);
  const impianti = impiantiDaMimit(benzinaImpianti, gasolioImpianti);
  log(`MIMIT: ${impianti.length} impianti con coordinate e almeno un prezzo`);
  if (!impianti.length) throw new Error("MIMIT: nessun impianto con coordinate e prezzi validi");

  const perChiave = new Map(); // "NOME|PR" -> { benzina: [], gasolio: [] }
  const perProvincia = new Map(); // "PR" -> { benzina: [], gasolio: [] }
  const regionale = { benzina: [], gasolio: [] };

  const aggiungi = (impianti, fuelId, carburante) => {
    for (const impianto of impianti) {
      const prezzi = prezziPerImpianto(impianto, fuelId);
      if (!prezzi.length) continue;
      regionale[carburante].push(...prezzi);
      const loc = localita(impianto.address);
      if (!loc) continue;
      const chiave = `${normalizza(loc.comune)}|${loc.prov}`;
      if (!perChiave.has(chiave)) perChiave.set(chiave, { benzina: [], gasolio: [] });
      perChiave.get(chiave)[carburante].push(...prezzi);
      if (!perProvincia.has(loc.prov)) perProvincia.set(loc.prov, { benzina: [], gasolio: [] });
      perProvincia.get(loc.prov)[carburante].push(...prezzi);
    }
  };
  aggiungi(benzinaImpianti, 1, "benzina");
  aggiungi(gasolioImpianti, 2, "gasolio");

  const comuni = JSON.parse(await fs.readFile(path.join("public", "data", "comuni.json"), "utf8"));
  const perComune = new Map();
  let daComune = 0;
  let daProvincia = 0;
  let senzaPrezzi = 0;

  for (const c of comuni) {
    const proprio = perChiave.get(`${normalizza(c.nome)}|${c.prov}`);
    const provinciale = perProvincia.get(c.prov);
    const voci = {};
    for (const carburante of ["benzina", "gasolio"]) {
      let voce = proprio ? sintesi(proprio[carburante], "Osservaprezzi carburanti — MIMIT") : null;
      if (voce) daComune++;
      else if (provinciale) {
        voce = sintesi(provinciale[carburante], `MIMIT — mediana provinciale (${c.prov})`, {
          provinciaStima: c.prov,
        });
        if (voce) daProvincia++;
      }
      if (!voce) senzaPrezzi++;
      voci[carburante] = voce;
    }
    perComune.set(c.nome, voci);
  }
  log(`Italia per comune: ${daComune} da comune, ${daProvincia} da provincia, ${senzaPrezzi} senza prezzi`);

  // riferimento per capire se un prezzo è implausibile
  const medianeProvinciali = { benzina: {}, gasolio: {} };
  for (const carburante of ["benzina", "gasolio"]) {
    for (const [prov, voci] of perProvincia) {
      const self = voci[carburante].filter((p) => p.isSelf);
      const usati = self.length >= 2 ? self : voci[carburante];
      if (usati.length) medianeProvinciali[carburante][prov] = +median(usati.map((p) => p.price)).toFixed(3);
    }
  }

  return {
    regionale: {
      benzina: sintesi(regionale.benzina, "MIMIT — mediana FVG"),
      gasolio: sintesi(regionale.gasolio, "MIMIT — mediana FVG"),
    },
    perComune,
    comuni,
    impianti,
    medianeProvinciali,
  };
}

// Anagrafica compatta degli impianti: i nomi e gli indirizzi stanno qui una volta
// sola, così i comuni possono limitarsi a citarli.
function impiantiDaMimit(benzinaImpianti, gasolioImpianti) {
  const perId = new Map();
  const registra = (lista, fuelId, carburante) => {
    for (const imp of lista) {
      const lat = imp?.location?.lat;
      const lng = imp?.location?.lng;
      if (!Number.isFinite(lat) || !Number.isFinite(lng)) continue;
      const prezzi = prezziPerImpianto(imp, fuelId);
      if (!prezzi.length) continue;
      // il self service costa meno quasi sempre: se c'è, è quello che si paga
      const self = prezzi.find((p) => p.isSelf);
      const scelto = self ?? prezzi[0];
      if (!perId.has(imp.id)) {
        perId.set(imp.id, {
          n: imp.name || "Distributore",
          i: imp.address || "",
          lat: +lat.toFixed(5),
          lng: +lng.toFixed(5),
          // quando il gestore ha comunicato l'ultimo prezzo all'Osservaprezzi
          u: imp.insertDate || null,
        });
      }
      const voce = perId.get(imp.id);
      voce[carburante] = scelto.price;
      voce[`${carburante}Self`] = Boolean(self);
    }
  };
  registra(benzinaImpianti, 1, "benzina");
  registra(gasolioImpianti, 2, "gasolio");
  return [...perId.entries()].map(([id, v]) => ({ id, ...v }));
}

// Per ogni comune (usato come punto di partenza) sceglie gli impianti italiani
// che possono risultare convenienti, con km e minuti di sola andata.
async function italiaPerComune(comuni, impianti, mediane = { benzina: {}, gasolio: {} }) {
  const risultati = new Map();
  const usati = new Map();
  let senzaDistanza = 0;
  let senzaCandidati = 0;
  let fatti = 0;
  const coda = [...comuni];

  async function uno(c) {
    const vicini = impianti
      .map((s) => ({ s, aria: distanzaAria(c, s) }))
      .filter((v) => v.aria <= RAGGIO_ARIA_IT)
      .sort((a, b) => a.aria - b.aria);
    if (!vicini.length) {
      senzaCandidati++;
      return;
    }

    // solo i punti non dominati: al massimo poche decine per comune
    const daMisurare = new Map();
    for (const carburante of ["benzina", "gasolio"]) {
      for (const v of frontiera(vicini, carburante)) daMisurare.set(v.s.id, v.s);
    }
    const destinazioni = [...daMisurare.values()].slice(0, 40);

    let tratte;
    try {
      tratte = await distanzeStrada(c, destinazioni);
    } catch (e) {
      log(`Italia: ${c.nome} senza strada (${e.message})`);
      senzaDistanza++;
      return;
    }

    const misurati = destinazioni
      .map((s, i) => ({
        s,
        aria: vicini.find((v) => v.s.id === s.id)?.aria ?? 0,
        km: tratte[i].d / 1000,
        min: tratte[i].t / 60,
      }))
      .filter((v) => Number.isFinite(v.km) && v.km > 0 && v.km <= RAGGIO_STRADA_IT);

    const uscita = {};
    for (const carburante of ["benzina", "gasolio"]) {
      const disponibili = misurati.filter((v) => Number.isFinite(v.s[carburante]));
      if (!disponibili.length) continue;
      const base = SCONTI[c.area]?.[carburante];
      if (!Number.isFinite(base)) continue;

      // unione dei vincitori su litri × consumo (con e senza bonus ibrida)
      const scelti = new Set();
      for (const sconto of [base, base + BONUS_IBRIDA]) {
        for (const litri of GRIGLIA_LITRI) {
          for (const consumo of GRIGLIA_CONSUMI) {
            let migliore = null;
            for (const v of disponibili) {
              const effettivo = v.s[carburante] - sconto;
              if (!(effettivo > 0)) continue;
              const totale = effettivo * (litri + (2 * v.km) / consumo);
              if (!migliore || totale < migliore.totale) migliore = { totale, v };
            }
            if (migliore) scelti.add(migliore.v.s.id);
          }
        }
      }
      // reti di sicurezza: il più vicino e il più economico nel raggio
      scelti.add(disponibili.reduce((a, b) => (a.km <= b.km ? a : b)).s.id);
      scelti.add(disponibili.reduce((a, b) => (a.s[carburante] <= b.s[carburante] ? a : b)).s.id);

      // prezzi troppo sotto la mediana provinciale: restano in tabella come
      // secondo risultato da verificare, non diventano il consiglio
      const riferimento = mediane?.[carburante]?.[c.prov] ?? null;
      const sospetto = (v) => Number.isFinite(riferimento) && v.s[carburante] < riferimento * SOGLIA_SOSPETTO;

      const perId = new Map(disponibili.map((v) => [v.s.id, v]));
      const miglioreDi = (elenco) =>
        elenco.length ? elenco.reduce((a, b) => (a.s[carburante] <= b.s[carburante] ? a : b)) : null;
      // sempre presenti: il migliore credibile, il migliore da verificare e il
      // più comodo sotto 1,5 km
      const obbligatori = [
        miglioreDi(disponibili.filter((v) => !sospetto(v))),
        miglioreDi(disponibili.filter((v) => sospetto(v))),
        miglioreDi(disponibili.filter((v) => v.km <= 1.5)),
      ]
        .filter(Boolean)
        .map((v) => perId.get(v.s.id));
      const resto = [...scelti]
        .map((id) => perId.get(id))
        .filter(Boolean)
        .sort((a, b) => a.s[carburante] - b.s[carburante] || a.km - b.km);
      const visti = new Set();
      const sceltiFinali = [];
      for (const v of [...obbligatori, ...resto]) {
        if (visti.has(v.s.id)) continue;
        visti.add(v.s.id);
        sceltiFinali.push(v);
        if (sceltiFinali.length >= SALVATI_IT) break;
      }

      const candidati = sceltiFinali.map((v) => {
        usati.set(v.s.id, v.s);
        return {
          id: v.s.id,
          p: v.s[carburante],
          // un impianto a poche decine di metri non deve diventare "0 km"
          km: Math.max(0.1, +v.km.toFixed(1)),
          m: Math.max(1, Math.round(v.min)),
          s: Boolean(v.s[`${carburante}Self`]),
          v: sospetto(v) ? 1 : 0,
        };
      });
      if (candidati.length) uscita[carburante] = { candidati };
    }

    if (Object.keys(uscita).length) risultati.set(c.nome, uscita);
    else senzaCandidati++;
  }

  await Promise.all(
    Array.from({ length: CONCORRENZA }, async () => {
      while (coda.length) {
        const c = coda.shift();
        await uno(c);
        fatti++;
        if (fatti % 25 === 0) log(`Italia: ${fatti}/${comuni.length} comuni`);
      }
    }),
  );
  log(`Italia: ${risultati.size} comuni con distributori, ${usati.size} impianti usati, ${senzaDistanza} senza strada, ${senzaCandidati} senza candidati`);
  return { risultati, usati };
}

// ---------------------------------------------------------------- goriva.si
async function stazioniSlovenia() {
  const stazioni = new Map();
  let url = `${GORIVA_SEARCH}?position=${CENTRO_FVG.lat},${CENTRO_FVG.lng}&radius=${RAGGIO_SI}`;
  for (let pagina = 1; pagina <= 60 && url; pagina++) {
    const res = await prendi(url, { headers: { accept: "application/json" } }, 25000);
    if (!res.ok) throw new Error(`goriva.si HTTP ${res.status} (pagina ${pagina})`);
    const data = await res.json();
    for (const s of data.results || []) {
      if (Number.isFinite(s.lat) && Number.isFinite(s.lng)) stazioni.set(s.pk, s);
    }
    url = data.next || null;
  }
  const valido = (v) => Number.isFinite(v) && v > 0.5 && v < 3.5;
  const conPrezzi = [...stazioni.values()]
    .filter((s) => valido(s.prices?.["95"]) || valido(s.prices?.["dizel"]))
    .map((s) => ({
      ...s,
      // stesse chiavi degli impianti italiani, così la shortlist riusa la stessa logica
      benzina: valido(s.prices?.["95"]) ? s.prices["95"] : null,
      gasolio: valido(s.prices?.["dizel"]) ? s.prices["dizel"] : null,
    }));
  const benzina = conPrezzi.filter((s) => Number.isFinite(s.benzina)).length;
  const gasolio = conPrezzi.filter((s) => Number.isFinite(s.gasolio)).length;
  log(`goriva.si: ${stazioni.size} impianti scaricati, ${conPrezzi.length} con prezzi validi (${benzina} benzina, ${gasolio} gasolio)`);
  if (!conPrezzi.length) throw new Error("goriva.si: nessun impianto sloveno con prezzi validi");
  return conPrezzi;
}

const distanzaAria = (a, b) => {
  const R = 6371000;
  const toRad = (g) => (g * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
};

// Distanze e tempi in un colpo solo: la matrice OSRM li restituisce entrambi.
async function distanzeStrada(origine, destinazioni) {
  const coordinate = [origine, ...destinazioni].map((p) => `${p.lng},${p.lat}`).join(";");
  const res = await prendi(
    `${OSRM}${coordinate}?sources=0&annotations=distance,duration`,
    {},
    25000,
  );
  if (!res.ok) throw new Error(`OSRM HTTP ${res.status}`);
  const data = await res.json();
  const metri = data?.distances?.[0];
  const secondi = data?.durations?.[0];
  if (!Array.isArray(metri) || metri.length !== destinazioni.length + 1) throw new Error("matrice OSRM incompleta");
  if (!Array.isArray(secondi) || secondi.length !== destinazioni.length + 1) throw new Error("tempi OSRM incompleti");
  return metri.slice(1).map((d, i) => ({ d, t: secondi[i + 1] }));
}

// Toglie gli impianti dominati: uno più lontano e più caro non conviene mai.
function frontiera(vicini, carburante) {
  const con = vicini
    .filter((v) => Number.isFinite(v.s[carburante]))
    .sort((a, b) => a.aria - b.aria);
  const out = [];
  let migliore = Infinity;
  for (const v of con) {
    if (v.s[carburante] < migliore - 1e-9) {
      out.push(v);
      migliore = v.s[carburante];
    }
  }
  return out.slice(0, 25);
}

// Slovenia: dal 16 dicembre 2026 i prezzi sono liberi, ogni distributore ha il
// suo. Per ogni comune si salva una shortlist di impianti (come per l'Italia):
// l'unione dei vincitori su litri × consumo, più il più vicino e il più
// economico nel raggio stradale. Il sito sceglie poi il minimo esatto.
async function sloveniaPerComune(comuni, stazioni) {
  const prezziBenzina = stazioni.map((s) => s.benzina).filter(Number.isFinite);
  const prezziGasolio = stazioni.map((s) => s.gasolio).filter(Number.isFinite);
  if (!prezziBenzina.length || !prezziGasolio.length) {
    throw new Error("goriva.si: manca il prezzo benzina o gasolio");
  }
  const mediana = {
    benzina: +median(prezziBenzina).toFixed(3),
    gasolio: +median(prezziGasolio).toFixed(3),
  };

  const risultati = new Map();
  const usati = new Map();
  let stima = 0;
  let senzaCandidati = 0;
  const coda = [...comuni];
  let fatti = 0;

  async function uno(c) {
    const vicini = stazioni
      .map((s) => ({ s, aria: distanzaAria(c, s) }))
      .filter((v) => v.aria <= RAGGIO_ARIA_SI)
      .sort((a, b) => a.aria - b.aria);
    if (!vicini.length) {
      senzaCandidati++;
      return;
    }

    // solo i punti non dominati (più lontano e più caro non conviene mai), più
    // il più vicino e il più economico per ciascun carburante
    const daMisurare = new Map();
    for (const carburante of ["benzina", "gasolio"]) {
      for (const v of frontiera(vicini, carburante)) daMisurare.set(v.s.pk, v.s);
      const disponibili = vicini.filter((v) => Number.isFinite(v.s[carburante]));
      // i più vicini in linea d'aria: in montagna la strada più corta non è
      // sempre quella dell'impianto più vicino a volo d'uccello
      for (const v of disponibili.slice(0, 8)) daMisurare.set(v.s.pk, v.s);
      if (disponibili.length) {
        const economico = disponibili.reduce((a, b) => (b.s[carburante] < a.s[carburante] ? b : a));
        daMisurare.set(economico.s.pk, economico.s);
      }
    }
    const destinazioni = [...daMisurare.values()].slice(0, 60);
    if (!destinazioni.length) {
      senzaCandidati++;
      return;
    }

    let tratte = null;
    try {
      tratte = await distanzeStrada(c, destinazioni);
    } catch (e) {
      log(`Slovenia: ${c.nome} senza strada (${e.message})`);
    }
    const approssimata = tratte === null;
    if (approssimata) stima++;

    const misurati = tratte
      ? destinazioni
          .map((s, i) => ({
            s,
            km: (tratte[i]?.d ?? NaN) / 1000,
            min: (tratte[i]?.t ?? NaN) / 60,
            stima: !Number.isFinite(tratte[i]?.t),
          }))
          .filter((v) => Number.isFinite(v.km) && v.km > 0 && v.km <= RAGGIO_STRADA_SI)
      : [];

    const uscita = {};
    for (const carburante of ["benzina", "gasolio"]) {
      let disponibili;
      if (approssimata) {
        // OSRM non risponde: si ripiega sul più vicino in linea d'aria, con stima dichiarata
        const vicino = vicini.find((v) => Number.isFinite(v.s[carburante]));
        if (!vicino) continue;
        const km = Math.max(0.1, (vicino.aria / 1000) * FATTORE_STIMA);
        disponibili = [{ s: vicino.s, km, min: (km / VELOCITA_STIMA) * 60, stima: true }];
      } else {
        disponibili = misurati.filter((v) => Number.isFinite(v.s[carburante]));
      }
      if (!disponibili.length) continue;

      // unione dei vincitori su litri × consumo (la Slovenia non ha sconto)
      const scelti = new Set();
      for (const litri of GRIGLIA_LITRI) {
        for (const consumo of GRIGLIA_CONSUMI) {
          let migliore = null;
          for (const v of disponibili) {
            const totale = v.s[carburante] * (litri + (2 * v.km) / consumo);
            if (!migliore || totale < migliore.totale) migliore = { totale, v };
          }
          if (migliore) scelti.add(migliore.v.s.pk);
        }
      }
      // reti di sicurezza: il più vicino e il più economico nel raggio
      scelti.add(disponibili.reduce((a, b) => (a.km <= b.km ? a : b)).s.pk);
      scelti.add(disponibili.reduce((a, b) => (a.s[carburante] <= b.s[carburante] ? a : b)).s.pk);

      // prezzi molto sotto la mediana nazionale: restano come riserva, ma non
      // diventano il consiglio se c'è un'alternativa credibile
      const sospetto = (v) => v.s[carburante] < mediana[carburante] * SOGLIA_SOSPETTO_SI;
      const perId = new Map(disponibili.map((v) => [v.s.pk, v]));
      const miglioreDi = (elenco) =>
        elenco.length ? elenco.reduce((a, b) => (a.s[carburante] <= b.s[carburante] ? a : b)) : null;
      const obbligatori = [
        miglioreDi(disponibili.filter((v) => !sospetto(v))),
        miglioreDi(disponibili.filter((v) => sospetto(v))),
      ]
        .filter(Boolean)
        .map((v) => perId.get(v.s.pk));
      const resto = [...scelti]
        .map((id) => perId.get(id))
        .filter(Boolean)
        .sort((a, b) => a.s[carburante] - b.s[carburante] || a.km - b.km);
      const visti = new Set();
      const sceltiFinali = [];
      for (const v of [...obbligatori, ...resto]) {
        if (visti.has(v.s.pk)) continue;
        visti.add(v.s.pk);
        sceltiFinali.push(v);
        if (sceltiFinali.length >= SALVATI_SI) break;
      }

      const candidati = sceltiFinali.map((v) => {
        usati.set(v.s.pk, v.s);
        return {
          id: v.s.pk,
          p: v.s[carburante],
          km: Math.max(0.1, +v.km.toFixed(1)),
          m: Math.max(1, Math.round(Number.isFinite(v.min) ? v.min : (v.km / VELOCITA_STIMA) * 60)),
          v: sospetto(v) ? 1 : 0,
          stima: v.stima ? 1 : 0,
        };
      });
      if (candidati.length) uscita[carburante] = { candidati };
    }

    if (Object.keys(uscita).length) risultati.set(c.nome, uscita);
    else senzaCandidati++;
  }

  await Promise.all(
    Array.from({ length: CONCORRENZA }, async () => {
      while (coda.length) {
        const c = coda.shift();
        await uno(c);
        fatti++;
        if (fatti % 25 === 0) log(`Slovenia: ${fatti}/${comuni.length} comuni`);
      }
    }),
  );
  log(`Slovenia: ${risultati.size} comuni con distributori, ${usati.size} impianti usati, ${stima} con distanza stimata, ${senzaCandidati} senza candidati`);
  return { mediana, risultati, usati, stima };
}

// ---------------------------------------------------------------- main
async function main() {
  const { regionale, perComune, comuni, impianti, medianeProvinciali } = await datiItalia();
  const stazioni = await stazioniSlovenia();
  const { mediana, risultati: siPerComune, usati: usatiSI, stima } = await sloveniaPerComune(comuni, stazioni);
  const { risultati: itPerComune, usati } = await italiaPerComune(comuni, impianti, medianeProvinciali);

  const comuniUscita = {};
  for (const c of comuni) {
    const it = perComune.get(c.nome) || {};
    comuniUscita[c.nome] = {
      provinciaStima: it.benzina?.provinciaStima || it.gasolio?.provinciaStima || null,
      benzina: it.benzina,
      gasolio: it.gasolio,
      it: itPerComune.get(c.nome) || null,
      si: siPerComune.get(c.nome) || null,
    };
  }

  const impiantiIT = {};
  for (const [id, s] of usati) impiantiIT[id] = { n: s.n, i: s.i, lat: s.lat, lng: s.lng, u: s.u };

  const impiantiSI = {};
  for (const [id, s] of usatiSI) {
    impiantiSI[id] = {
      n: s.name,
      i: [s.address, s.zip_code, s.direction].filter(Boolean).join(", "),
      lat: +s.lat.toFixed(5),
      lng: +s.lng.toFixed(5),
    };
  }

  const uscita = {
    generato: new Date().toISOString(),
    fonteItalia: "Osservaprezzi carburanti — MIMIT (dati aperti) · distanze e tempi OSRM",
    fonteSlovenia: "goriva.si — portale ufficiale dei prezzi carburanti della Repubblica di Slovenia · distanze e tempi OSRM",
    fonteDistanze: "OSRM (router.project-osrm.org); stima in linea d'aria ×1,4 se non disponibile",
    italia: regionale,
    slovenia: { ...mediana, stazioni: stazioni.length, comuniConStima: stima },
    impiantiIT,
    impiantiSI,
    comuni: comuniUscita,
  };

  const json = JSON.stringify(uscita);
  log(`File pronto: ${(json.length / 1024).toFixed(0)} KB, ${comuni.length} comuni`);
  log(`Regionale: benzina ${regionale.benzina?.media} (${regionale.benzina?.impianti} impianti), gasolio ${regionale.gasolio?.media}`);
  log(`Slovenia: mediana impianti benzina ${mediana.benzina}, gasolio ${mediana.gasolio}; ${usatiSI.size} impianti in shortlist`);

  if (prova) return;
  await fs.mkdir(path.dirname(USCITA), { recursive: true });
  await fs.writeFile(USCITA, JSON.stringify(uscita, null, 0) + "\n", "utf8");
  log(`Scritto ${USCITA}`);
}

main().catch((e) => {
  console.error("Errore:", e.message);
  process.exitCode = 1;
});
