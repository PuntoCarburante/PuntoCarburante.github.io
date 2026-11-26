// Genera public/data/comuni.json
//   area di contribuzione -> carburanti.regione.fvg.it/riduzioni.asp?txArea=0|1|2
//   nome ufficiale + sigla -> dataset comuni italiani (ISTAT)
//   coordinate             -> Wikipedia (centro del comune), fallback impianti MIMIT
//
// Uso: node scripts/build-data.mjs
import { writeFile, mkdir } from "node:fs/promises";

const MIMIT = "https://carburanti.mise.gov.it/ospzApi/search/area";
const WIKI = "https://it.wikipedia.org/w/api.php";
const UA = "fvg-carburanti-test/1.0 (progetto dimostrativo)";
const PROV_BY_ISTAT = { "030": "UD", "031": "GO", "032": "TS", "093": "PN" };

const clean = (s) => s.replace(/\s+/g, " ").trim();
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function getText(url, enc = "latin1") {
  const r = await fetch(url, { headers: { "User-Agent": UA } });
  if (!r.ok) throw new Error(`${url} -> HTTP ${r.status}`);
  return new TextDecoder(enc).decode(await r.arrayBuffer());
}

// istat (5 cifre) -> nome come mostrato nel select regionale
function parseIstats(html) {
  const map = new Map();
  for (const m of html.matchAll(/<option value="(\d{5})">([^<]*)<\/option>/gi)) {
    map.set(m[1], clean(m[2]));
  }
  return map;
}

// elenco comuni dell'area: un <div> per comune dopo "Nella Area N ci sono i seguenti comuni:"
function parseAreaList(html, area) {
  const marker = new RegExp(`Nella Area ${area} ci sono i seguenti comuni`, "i");
  const m = marker.exec(html);
  if (!m) return [];
  const rest = html.slice(m.index + m[0].length);
  const stop = rest.search(/Regione Autonoma Friuli|<\/body>/i);
  const chunk = stop === -1 ? rest : rest.slice(0, stop);

  const names = [];
  for (const d of chunk.matchAll(
    /<div[^>]*>\s*([A-Za-z\u00c0-\u00de][A-Za-z\u00c0-\u00de'\u2019.\- ]{1,60}?)\s*<br\s*\/?>/g,
  )) {
    const n = clean(d[1]);
    if (n.length > 1 && !n.endsWith(":")) names.push(n);
  }
  return names;
}

async function comuniOfficial() {
  const r = await fetch(
    "https://raw.githubusercontent.com/matteocontrini/comuni-json/master/comuni.json",
    { headers: { "User-Agent": UA } },
  );
  const all = await r.json();
  const out = new Map();
  for (const c of all) {
    if (c.regione?.nome !== "Friuli-Venezia Giulia") continue;
    out.set(c.codice, { nome: c.nome, sigla: c.sigla });
  }
  return out;
}

// Coordinate in batch da Wikipedia. Batch piccoli e retry con attesa crescente:
// oltre un certo ritmo l'API risponde 429 e i comuni resterebbero senza coordinate.
async function wikiCoords(nomi) {
  const out = new Map();
  const PASSO = 25;

  for (let i = 0; i < nomi.length; i += PASSO) {
    const batch = nomi.slice(i, i + PASSO);
    const url =
      `${WIKI}?action=query&format=json&redirects=1&prop=coordinates&colimit=max` +
      `&titles=${encodeURIComponent(batch.join("|"))}`;

    let j = null;
    for (let tentativo = 0; tentativo < 5 && !j; tentativo++) {
      try {
        const r = await fetch(url, { headers: { "User-Agent": UA } });
        if (r.status === 429 || r.status >= 500) {
          await sleep(1200 * (tentativo + 1));
          continue;
        }
        if (!r.ok) break;
        j = await r.json();
      } catch {
        await sleep(1000 * (tentativo + 1));
      }
    }
    await sleep(500);
    if (!j?.query?.pages) {
      console.log(`  wikipedia: batch ${i}-${i + PASSO} non recuperato`);
      continue;
    }

    const byTitle = new Map();
    for (const p of Object.values(j.query.pages)) {
      const c = p.coordinates?.[0];
      if (c && Number.isFinite(c.lat) && Number.isFinite(c.lon)) {
        byTitle.set(p.title, { lat: c.lat, lng: c.lon });
      }
    }
    const norm = new Map((j.query.normalized || []).map((n) => [n.from, n.to]));
    const red = new Map((j.query.redirects || []).map((n) => [n.from, n.to]));

    for (const nome of batch) {
      const passo1 = norm.get(nome) || nome;
      const titolo = red.get(passo1) || passo1;
      const c = byTitle.get(titolo);
      if (c) out.set(nome, c);
    }
    console.log(
      `  wikipedia: ${Math.min(i + PASSO, nomi.length)}/${nomi.length} (trovati ${out.size})`,
    );
  }
  return out;
}

// Fallback: posizione media degli impianti del comune (campo location dell'API MIMIT).
// Ultima spiaggia: ricerca su Wikipedia (gestisce voci disambiguate e
// differenze di maiuscole, es. "Campolongo Al Torre" -> "Campolongo al Torre").
async function coordsDaRicerca(nome) {
  const q = encodeURIComponent(`${nome} Friuli-Venezia Giulia comune`);
  const url = `${WIKI}?action=query&format=json&generator=search&gsrsearch=${q}&gsrlimit=5&prop=coordinates&colimit=max`;
  let r;
  try {
    r = await fetch(url, { headers: { "User-Agent": UA } });
  } catch {
    return null;
  }
  if (!r.ok) return null;
  const j = await r.json().catch(() => null);
  const pages = Object.values(j?.query?.pages || {});
  const atteso = nome.toLowerCase();
  for (const p of pages) {
    const c = p.coordinates?.[0];
    if (!c || !Number.isFinite(c.lat)) continue;
    if (!p.title.toLowerCase().startsWith(atteso)) continue;
    return { lat: c.lat, lng: c.lon };
  }
  return null;
}

async function coordsDaImpianti(town, sigla) {
  const r = await fetch(MIMIT, {
    method: "POST",
    headers: { "Content-Type": "application/json", Accept: "application/json" },
    body: JSON.stringify({ region: 15, province: sigla, town, fuelType: "1-x" }),
  });
  if (!r.ok) return null;
  const j = await r.json();
  const punti = (j.results || [])
    .map((s) => s.location)
    .filter((l) => l && Number.isFinite(l.lat) && Number.isFinite(l.lng));
  if (!punti.length) return null;
  return {
    lat: punti.reduce((a, p) => a + p.lat, 0) / punti.length,
    lng: punti.reduce((a, p) => a + p.lng, 0) / punti.length,
  };
}

async function main() {
  const official = await comuniOfficial();
  console.log("comuni ufficiali FVG:", official.size);

  const areaByIstat = new Map();
  const nomeRegionale = new Map();

  for (const area of [0, 1, 2]) {
    const html = await getText(`https://carburanti.regione.fvg.it/riduzioni.asp?txArea=${area}`);
    const istats = parseIstats(html);
    for (const [k, v] of istats) nomeRegionale.set(k, v);

    const byName = new Map([...istats].map(([k, v]) => [v.toUpperCase(), k]));
    const names = parseAreaList(html, area);
    let abbinati = 0;
    for (const n of names) {
      const istat = byName.get(n.toUpperCase());
      if (istat) {
        areaByIstat.set(istat, area);
        abbinati++;
      }
    }
    console.log(`Area ${area}: ${names.length} comuni (${abbinati} abbinati per nome)`);
  }

  const istats = [...areaByIstat.keys()].sort();
  console.log("comuni con area:", istats.length);

  const anagrafica = istats.map((istat) => {
    const full = "0" + istat;
    const code = full.slice(-6);
    const off = official.get(code);
    const regionale = nomeRegionale.get(istat) || "";
    const nome =
      off?.nome ||
      regionale
        .toLowerCase()
        .replace(/(^|[\s'’-])([a-zà-ù])/g, (_, s, c) => s + c.toUpperCase())
        .replace(/\bS\.\s/g, "San ")
        .trim();
    return {
      nome,
      istat,
      area: areaByIstat.get(istat),
      prov: PROV_BY_ISTAT[full.slice(0, 3)] || null,
    };
  });

  console.log("\ncoordinate da Wikipedia...");
  const coords = await wikiCoords(anagrafica.map((c) => c.nome));

  // Alcuni comuni hanno la voce disambiguata: "Nome (Italia)".
  const mancantiWiki = anagrafica.filter((c) => !coords.has(c.nome)).map((c) => `${c.nome} (Italia)`);
  if (mancantiWiki.length) {
    const recuperati = await wikiCoords(mancantiWiki);
    for (const [titolo, p] of recuperati) {
      coords.set(titolo.replace(/ \(Italia\)$/, ""), p);
    }
  }

  // ricerca puntuale per i comuni con voce disambiguata o non trovata
  const ancoraSenza = anagrafica.filter((c) => !coords.has(c.nome));
  if (ancoraSenza.length) {
    console.log(`ricerca mirata per ${ancoraSenza.length} comuni…`);
    for (const c of ancoraSenza) {
      const p = await coordsDaRicerca(c.nome);
      if (p) coords.set(c.nome, p);
      await sleep(250);
    }
  }

  let senzaCoord = 0;
  for (const c of anagrafica) {
    const p = coords.get(c.nome);
    c.lat = p ? +p.lat.toFixed(5) : null;
    c.lng = p ? +p.lng.toFixed(5) : null;
    if (!c.lat) senzaCoord++;
  }
  console.log(`senza coordinate dopo Wikipedia: ${senzaCoord}`);

  if (senzaCoord) {
    console.log("fallback sugli impianti MIMIT...");
    for (const c of anagrafica.filter((x) => !x.lat)) {
      if (!c.prov) continue;
      try {
        const p = await coordsDaImpianti(c.nome, c.prov);
        if (p) {
          c.lat = +p.lat.toFixed(5);
          c.lng = +p.lng.toFixed(5);
        }
      } catch {
        /* resta senza */
      }
    }
  }

  // Comuni soppressi (non esistono più come enti): uso le coordinate del
  // comune che li ha inglobati, invece di lasciarli senza posizione.
  const ALIAS = { "Campolongo Al Torre": "Campolongo Tapogliano" };
  for (const c of anagrafica.filter((x) => !x.lat)) {
    const successore = ALIAS[c.nome];
    if (!successore) continue;
    const gemello = anagrafica.find((x) => x.nome === successore && x.lat);
    if (gemello) {
      c.lat = gemello.lat;
      c.lng = gemello.lng;
      c.nota = `coordinate di ${successore}`;
    }
  }

  anagrafica.sort((a, b) => a.nome.localeCompare(b.nome, "it"));
  await mkdir("public/data", { recursive: true });
  await writeFile("public/data/comuni.json", JSON.stringify(anagrafica));

  console.log("\nscritto public/data/comuni.json:", anagrafica.length, "comuni");
  console.log("senza coordinate:", anagrafica.filter((c) => !c.lat).length);
  console.log(
    [0, 1, 2]
      .map((a) => `area ${a}: ${anagrafica.filter((c) => c.area === a).length}`)
      .join(" | "),
  );
}

main().catch((e) => {
  console.error("ERRORE:", e);
  process.exit(1);
});
