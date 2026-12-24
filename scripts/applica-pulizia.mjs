// Script una tantum: riapplica le correzioni della revisione al commit precedente
// e riscrive i file. Viene rimosso dallo stesso commit che lo esegue.
import { execFileSync } from "node:child_process";
import { writeFileSync } from "node:fs";

const BASE = "2177d483fbc46e38c89957575bd65f09b88d9a67";
const git = (...a) => execFileSync("git", a, { encoding: "utf8" });
const leggi = (p) => git("show", `${BASE}:${p}`);
const scrivi = (p, testo) => {
  writeFileSync(p, testo);
  console.log("Aggiornato", p);
};
const sostituisci = (testo, coppie) => {
  for (const [a, b] of coppie) {
    if (!testo.includes(a)) throw new Error(`Testo non trovato: ${a.slice(0, 70)}`);
    testo = testo.split(a).join(b);
  }
  return testo;
};
const taglia = (testo, inizio, fine) => {
  const i = testo.indexOf(inizio);
  const j = testo.indexOf(fine, i + inizio.length);
  if (i < 0 || j < 0) throw new Error(`Blocco non trovato: ${inizio.slice(0, 50)} / ${fine.slice(0, 50)}`);
  return testo.slice(0, i) + testo.slice(j);
};

// ---------------------------------------------------------------- app.js
{
  let t = leggi("public/app.js");
  t = t.replace(
    "const BONUS_IBRIDA = 0.05; // €/litro per veicoli ibridi / basse emissioni\n// Posizione di ripiego (Udine) per leggere il prezzo sloveno, che è identico\n// in tutta la Slovenia fuori autostrada: serve solo se non c'è una località.\nconst POSIZIONE_RIPIEGO = { lat: 46.0635, lng: 13.2358 };\n",
    "const BONUS_IBRIDA = 0.05; // €/litro per veicoli ibridi / basse emissioni\n",
  );
  t = t.replace("  dati: null,\n  richiestaItalia: 0,\n  richiestaSlovenia: 0,", "  dati: null,\n  richiestaSlovenia: 0,");
  t = t.replace(
    '  const res = await fetch("./data/comuni.json");\n  const dati = await res.json();',
    '  const res = await fetch("./data/comuni.json");\n  if (!res.ok) throw new Error(`HTTP ${res.status}`);\n  const dati = await res.json();',
  );
  t = t.replace(
    "  const scontoBase = area !== null ? SCONTI[area][carburante] : null;",
    "  const scontoBase = area !== null ? SCONTI[area]?.[carburante] ?? null : null;",
  );
  t = t.replace(
    "    const sconto = stato.area !== null ? SCONTI[stato.area][fuel] + (stato.ibrida ? BONUS_IBRIDA : 0) : null;",
    "    const sconto = stato.area !== null && SCONTI[stato.area]\n      ? SCONTI[stato.area][fuel] + (stato.ibrida ? BONUS_IBRIDA : 0)\n      : null;",
  );
  t = t.replace(
    '  const primo = vincitore ?? "it";\n  for (const prefisso of ["riga"]) {\n    const elemento = $(`${prefisso}-${primo}`);\n    const elenco = elemento.parentElement;\n    if (elenco.firstElementChild !== elemento) elenco.prepend(elemento);\n  }',
    '  const rigaPrima = $(`riga-${vincitore ?? "it"}`);\n  const elencoRighe = rigaPrima.parentElement;\n  if (elencoRighe.firstElementChild !== rigaPrima) elencoRighe.prepend(rigaPrima);',
  );
  t = t.replace(
    '  if (c && stato.area !== null) {\n    hintComune.textContent = `${c.nome} · Area ${stato.area} — sconto ${prezzo(SCONTI[stato.area][stato.carburante])} sulla ${stato.carburante === "gasolio" ? "gasolio" : "benzina"}.`;',
    '  if (c && stato.area !== null && SCONTI[stato.area]) {\n    hintComune.textContent = `${c.nome} · Area ${stato.area} — sconto ${prezzo(SCONTI[stato.area][stato.carburante])} sulla ${stato.carburante === "gasolio" ? "gasolio" : "benzina"}.`;',
  );
  t = t.replace(/^[ \t]*\+\+stato\.richiestaItalia;\n/gm, "");
  t = t.replace(
    "// Il sito è installabile come app: registra il service worker che tiene una\n// copia della pagina per l'uso senza rete. I prezzi restano online.",
    "// Il sito è installabile come app: registra il service worker che tiene una\n// copia di pagine, comuni e ultimi prezzi per l'uso senza rete.",
  );
  if (t.includes("richiestaItalia") || t.includes("POSIZIONE_RIPIEGO")) throw new Error("app.js: residui");
  scrivi("public/app.js", t);
}

// ---------------------------------------------------------------- index.html
{
  let t = leggi("public/index.html");
  t = t.replaceAll("?v=67", "?v=68");
  t = t.replace('class="prezzo-ufficiale" id="stima-prezzi"', 'class="stima-prezzi" id="stima-prezzi"');
  scrivi("public/index.html", t);
}

// ---------------------------------------------------------------- informazioni.html
{
  let t = leggi("public/informazioni.html");
  t = t.replaceAll("?v=67", "?v=68");
  t = t.replace("Per la versione definitiva, GitHub Pages registra", "GitHub Pages registra");
  t = t.replace(
    "<a href=\"https://docs.github.com/en/site-policy/privacy-policies/github-general-privacy-statement\">",
    "<a href=\"https://docs.github.com/en/site-policy/privacy-policies/github-general-privacy-statement\" rel=\"noreferrer\">",
  );
  scrivi("public/informazioni.html", t);
}

// ---------------------------------------------------------------- sw.js
{
  let t = leggi("public/sw.js");
  t = t.replace("const CACHE = `${PREFISSO}67`;", "const CACHE = `${PREFISSO}68`;");
  t = t.replaceAll("?v=67", "?v=68");
  t = t.replace(
    "    const chiavi = await caches.keys();\n    await Promise.all(chiavi.filter((chiave) =>",
    "    const chiavi = await caches.keys();\n    // Cancella anche le vecchie copie dell'epoca in cui il sito si chiamava PienoFVG.\n    await Promise.all(chiavi.filter((chiave) =>",
  );
  scrivi("public/sw.js", t);
}

// ---------------------------------------------------------------- aggiorna-dati.mjs
{
  let t = leggi("scripts/aggiorna-dati.mjs");
  t = sostituisci(t, [
    [
      '  log(`MIMIT: ${impianti.length} impianti con coordinate e almeno un prezzo`);\n',
      '  log(`MIMIT: ${impianti.length} impianti con coordinate e almeno un prezzo`);\n  if (!impianti.length) throw new Error("MIMIT: nessun impianto con coordinate e prezzi validi");\n',
    ],
    ["MIMIT — media aritmetica provinciale", "MIMIT — mediana provinciale"],
    ["MIMIT — media aritmetica FVG", "MIMIT — mediana FVG"],
    ['          n: imp.name || "Distributore",\n          b: imp.brand || "",\n', '          n: imp.name || "Distributore",\n'],
    [
      '  log(`goriva.si: ${stazioni.size} impianti scaricati, ${conPrezzi.length} con prezzi validi (${benzina} benzina, ${gasolio} gasolio)`);\n  return conPrezzi;',
      '  log(`goriva.si: ${stazioni.size} impianti scaricati, ${conPrezzi.length} con prezzi validi (${benzina} benzina, ${gasolio} gasolio)`);\n  if (!conPrezzi.length) throw new Error("goriva.si: nessun impianto sloveno con prezzi validi");\n  return conPrezzi;',
    ],
    [
      "async function sloveniaPerComune(comuni, stazioni) {\n  const mediana = {\n    benzina: +median(stazioni.map((s) => s.benzina).filter(Number.isFinite)).toFixed(3),\n    gasolio: +median(stazioni.map((s) => s.gasolio).filter(Number.isFinite)).toFixed(3),\n  };",
      "async function sloveniaPerComune(comuni, stazioni) {\n  const prezziBenzina = stazioni.map((s) => s.benzina).filter(Number.isFinite);\n  const prezziGasolio = stazioni.map((s) => s.gasolio).filter(Number.isFinite);\n  if (!prezziBenzina.length || !prezziGasolio.length) {\n    throw new Error(\"goriva.si: manca il prezzo benzina o gasolio\");\n  }\n  const mediana = {\n    benzina: +median(prezziBenzina).toFixed(3),\n    gasolio: +median(prezziGasolio).toFixed(3),\n  };",
    ],
  ]);
  scrivi("scripts/aggiorna-dati.mjs", t);
}

// ---------------------------------------------------------------- styles.css
{
  let t = leggi("public/styles.css");
  t = taglia(t, ".facts {\n", "/* ---------------------------------------------------------------- layout */\n");
  t = taglia(t, ".field--row {\n", "label,\n.field > label {");
  t = taglia(t, ".field__head {\n", ".combo__icon {");
  t = taglia(t, "/* aree */\n", "/* segmented */\n");
  t = taglia(t, "/* cards confronto */\n", ".tag {\n");
  t = taglia(t, ".percorso {\n", ".percorso-distributore {\n");
  t = taglia(t, ".confronto h2 {\n", ".nota {\n");
  t = taglia(t, "/* ---------------------------------------------------------------- footer */\n", "/* Evidenzia subito i campi numerici non validi. */\n");
  t = taglia(t, ".distributore__titolo {\n", ".distributore__nome {\n");
  t = taglia(t, "/* Rifornimenti: nome e percorso si leggono prima dell’azione Maps. */\n", "/* ------------------------------------------------- confronto a tabella (v28) */\n");
  t = t.replace(".advanced > .field + .field, .advanced > .switch, .advanced > .areas { margin-top: 1rem; }\n", "");
  t = t.replace(".fonti .advanced { background: transparent; }\n.fonti .advanced > summary { font-size: .95rem; }\n", "");
  t = t.replace(".info-email { overflow-wrap: anywhere; }\n", "");
  t = t.replaceAll("prezzo-ufficiale", "stima-prezzi");
  t = t.replace("/* PuntoCarburante · test restyling mobile-first */", "/* PuntoCarburante · restyling mobile-first */");
  scrivi("public/styles.css", t);
}

// Controllo finale: sintassi dei file toccati.
execFileSync(process.execPath, ["--check", "public/app.js"]);
execFileSync(process.execPath, ["--check", "public/sw.js"]);
execFileSync(process.execPath, ["--check", "scripts/aggiorna-dati.mjs"]);
console.log("Pulizia applicata.");
