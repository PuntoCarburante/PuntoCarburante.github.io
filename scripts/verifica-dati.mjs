// Controllo di completezza prima della pubblicazione su GitHub Pages.
// Non usa numeri scritti a mano: la lista dei comuni attesi è public/data/comuni.json.
// Esce con codice 1 (e un elenco dei problemi) se il JSON non è pubblicabile.
import { readFileSync } from "node:fs";

const leggi = (percorso) => JSON.parse(readFileSync(new URL(percorso, import.meta.url), "utf8"));

const attesi = leggi("../public/data/comuni.json").map((c) => c.nome);
const dati = leggi("../public/data/prezzi.json");
const problemi = [];
const numero = (v) => typeof v === "number" && Number.isFinite(v) && v > 0;

if (!(Date.parse(dati.generato) > 0)) problemi.push("`generato` mancante o non è una data");

// Slovenia: dal 16 dicembre 2026 i prezzi sono liberi e ogni distributore ha il
// suo. In cima restano le mediane degli impianti sloveni; il confronto usa i
// candidati salvati per ogni comune, come per i distributori italiani.
for (const carburante of ["benzina", "gasolio"]) {
  if (!numero(dati.italia?.[carburante]?.media)) problemi.push(`media regionale ${carburante} mancante`);
  if (!numero(dati.slovenia?.[carburante])) problemi.push(`mediana slovena ${carburante} mancante`);
}

const impianti = dati.impiantiIT ?? {};
const impiantiSI = dati.impiantiSI ?? {};
const mancanti = [];
const senzaImpianti = [];
let candidati = 0;
let candidatiSI = 0;

for (const nome of attesi) {
  const voce = dati.comuni?.[nome];
  if (!voce) {
    mancanti.push(nome);
    continue;
  }
  const difetti = [];
  if (!numero(voce.benzina?.media)) difetti.push("benzina");
  if (!numero(voce.gasolio?.media)) difetti.push("gasolio");
  for (const carburante of ["benzina", "gasolio"]) {
    const elenco = voce.si?.[carburante]?.candidati;
    if (!Array.isArray(elenco) || !elenco.length) {
      difetti.push(`distributori sloveni ${carburante}`);
      continue;
    }
    for (const v of elenco) {
      candidatiSI++;
      const dove = `${nome} ${carburante}: distributore sloveno ${v.id}`;
      const a = impiantiSI[String(v.id)];
      if (!a || typeof a.n !== "string" || !a.n.trim() || !numero(a.lat) || !numero(a.lng)) {
        problemi.push(`${dove} senza anagrafica o coordinate`);
        continue;
      }
      if (!numero(v.p) || v.p < 0.9 || v.p > 3.5) problemi.push(`${dove}: prezzo fuori intervallo (${v.p})`);
      if (!Number.isFinite(v.km) || !(v.km > 0) || v.km > 120) problemi.push(`${dove}: distanza non valida (${v.km} km)`);
      if (!Number.isFinite(v.m) || v.m < 1) problemi.push(`${dove}: minuti non validi (${v.m})`);
      if (v.v !== 0 && v.v !== 1) problemi.push(`${dove}: segnalazione «prezzo da verificare» assente o non valida (${v.v})`);
      if (v.stima !== 0 && v.stima !== 1) problemi.push(`${dove}: segnalazione «distanza stimata» assente o non valida (${v.stima})`);
    }
  }
  if (difetti.length) mancanti.push(`${nome} (${difetti.join(", ")})`);

  // Distributori italiani: se sparissero, il sito tornerebbe in silenzio alla sola
  // media comunale. Qui si controlla che ogni candidato esista davvero, che stia
  // nel raggio stradale deciso e che abbia un tempo di percorrenza.
  let almenoUno = false;
  for (const carburante of ["benzina", "gasolio"]) {
    const elenco = voce.it?.[carburante]?.candidati;
    if (!Array.isArray(elenco) || !elenco.length) continue;
    almenoUno = true;
    for (const v of elenco) {
      candidati++;
      const dove = `${nome} ${carburante}: impianto ${v.id}`;
      const a = impianti[String(v.id)];
      if (!a || !numero(a.lat) || !numero(a.lng)) {
        problemi.push(`${dove} senza anagrafica o coordinate`);
        continue;
      }
      if (!numero(v.p) || v.p < 0.9 || v.p > 3.5) problemi.push(`${dove}: prezzo fuori intervallo (${v.p})`);
      if (!Number.isFinite(v.km) || !(v.km > 0) || v.km > 50) problemi.push(`${dove}: distanza non valida (${v.km} km)`);
      if (!Number.isFinite(v.m) || v.m < 1) problemi.push(`${dove}: minuti non validi (${v.m})`);
      if (v.v !== 0 && v.v !== 1) problemi.push(`${dove}: segnalazione «prezzo da verificare» assente o non valida (${v.v})`);
      if (!(Date.parse(a.u) > 0)) problemi.push(`${dove}: data di aggiornamento del prezzo mancante o non valida (${a.u})`);
    }
  }
  if (!almenoUno) senzaImpianti.push(nome);
}

if (mancanti.length) {
  problemi.push(`${mancanti.length}/${attesi.length} comuni incompleti: ${mancanti.slice(0, 8).join("; ")}${mancanti.length > 8 ? " …" : ""}`);
}
if (candidati < 100) problemi.push(`distributori italiani quasi assenti (${candidati} candidati)`);
if (candidatiSI < 100) problemi.push(`distributori sloveni quasi assenti (${candidatiSI} candidati)`);
if (senzaImpianti.length > 15) {
  problemi.push(`${senzaImpianti.length}/${attesi.length} comuni senza distributori italiani: ${senzaImpianti.slice(0, 8).join("; ")}${senzaImpianti.length > 8 ? " …" : ""}`);
}

// I codici di tracciamento devono essere nell'HTML che finisce online: se
// sparissero, la verifica di Google decadrebbe e Cloudflare smetterebbe di
// misurare le visite senza che nessuno se ne accorga.
const leggiHtml = (pagina) => readFileSync(new URL(`../public/${pagina}`, import.meta.url), "utf8");
const TAG_GOOGLE =
  '<meta content="yjXk4EXRgt1ayw8GAGrjVf_44HPc2qqikiYhl3a6siw" name="google-site-verification"/>';
if (!leggiHtml("index.html").includes(TAG_GOOGLE)) {
  problemi.push("tag di verifica Google assente da public/index.html");
}
const BEACON_CLOUDFLARE =
  'data-cf-beacon=\'{"token": "70a9c44a1c304a09aee95241f3a8d747"}\'';
for (const pagina of ["index.html", "informazioni.html"]) {
  if (!leggiHtml(pagina).includes(BEACON_CLOUDFLARE)) {
    problemi.push(`beacon di Cloudflare Web Analytics assente da public/${pagina}`);
  }
}

if (problemi.length) {
  console.error("JSON non pubblicabile:");
  for (const p of problemi) console.error(` - ${p}`);
  process.exit(1);
}
console.log(
  `JSON completo: ${attesi.length} comuni, entrambi i carburanti, prezzi per distributore in Slovenia, distanze e tempi; ` +
    `${candidati} distributori italiani su ${Object.keys(impianti).length} impianti, ` +
    `${candidatiSI} distributori sloveni su ${Object.keys(impiantiSI).length} impianti. Generato ${dati.generato}.`,
);
