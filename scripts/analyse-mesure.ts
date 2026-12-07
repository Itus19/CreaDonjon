// V3.1-62 — lit le journal d'un `CREADONJON_MESURE=1 npm run dev` et en tire,
// page par page, le tableau des requetes a la base (docs/CABLAGE.md).
//
// Lancement : npx tsx scripts/analyse-mesure.ts <journal-du-serveur> <marqueurs>
//
// Le pilote de mesure ecrit dans un fichier a lui, avant chaque page, une
// ligne `{"page":"<nom>","t":<Date.now()>}` (jamais dans le journal du
// serveur, que le serveur reecrit a sa propre position). Toute ligne
// `[mesure] {...}` (lib/supabase/measuredFetch.ts) partie apres ce marqueur et
// avant le suivant appartient a cette page : chargement initial ET
// chargements lances apres l'affichage (routes /api appelees par la page).
// Mesurer une page a la fois.
//
// V3.2-246 : les lignes d'etape (`lib/mesure/chrono.ts`) sont mises a part et
// donnent un second tableau, tour par tour (et ouverture par ouverture),
// etape par etape, avec la part de l'IA et celle de la base. Sans pilote
// (tours joues a la main), passer `-` comme fichier de marqueurs : seul le
// tableau des etapes est ecrit.

import { readFileSync } from "node:fs";
import { resumerRequetes, type RequeteMesuree } from "../src/core/mesure/vagues";
import { decouperEnTours, type EtapeMesuree } from "../src/core/mesure/etapes";

const [chemin, cheminMarqueurs] = process.argv.slice(2);
if (!chemin || !cheminMarqueurs) throw new Error("Usage : npx tsx scripts/analyse-mesure.ts <journal-du-serveur> <marqueurs>");

interface Ligne extends RequeteMesuree {
  origine: string;
}

const marqueurs = (cheminMarqueurs === "-" ? "" : readFileSync(cheminMarqueurs, "utf8"))
  .split("\n")
  .filter(Boolean)
  .map((l) => JSON.parse(l) as { page: string; t: number })
  .sort((a, b) => a.t - b.t);
const pages: { page: string; lignes: Ligne[] }[] = marqueurs.map((m) => ({ page: m.page, lignes: [] }));
const etapes: EtapeMesuree[] = [];
const requetes: Ligne[] = [];
for (const brute of readFileSync(chemin, "utf8").split("\n")) {
  const mesure = brute.indexOf("[mesure] ");
  if (mesure < 0) continue;
  const brut = JSON.parse(brute.slice(mesure + 9)) as Ligne | EtapeMesuree;
  if ("etape" in brut) {
    etapes.push(brut);
    continue;
  }
  const l = brut;
  if (l.origine === "serveur") requetes.push(l);
  let i = -1;
  while (i + 1 < marqueurs.length && marqueurs[i + 1].t <= l.debut) i++;
  if (i >= 0) pages[i].lignes.push(l);
}

if (pages.length > 0) console.log("| Page | Requêtes (dont middleware) | Auth | Vagues | Durée (ms) | Cumul (ms) | Tables les plus lues |");
if (pages.length > 0) console.log("|---|---|---|---|---|---|---|");
for (const { page, lignes } of pages) {
  const r = resumerRequetes(lignes);
  const mw = lignes.filter((l) => l.origine === "middleware").length;
  const parTable = new Map<string, number>();
  for (const l of lignes) parTable.set(l.chemin, (parTable.get(l.chemin) ?? 0) + 1);
  const tables = [...parTable.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 4)
    .map(([t, n]) => `${t.replace("/rest/v1/", "")} ×${n}`)
    .join(", ");
  console.log(`| ${page} | ${r.requetes} (${mw}) | ${r.auth} | ${r.vagues} | ${r.dureeMs} | ${r.cumulMs} | ${tables} |`);
}

// V3.2-246 : tour par tour, étape par étape.
for (const t of decouperEnTours(etapes, requetes)) {
  const heure = new Date(t.debut).toISOString().slice(11, 19);
  console.log(`\n### ${t.cadre} de ${heure} — ${t.totalMs} ms, dont IA ${t.iaMs} ms ; base ${t.base.requetes} requêtes, ${t.base.vagues} vagues, ${t.base.cumulMs} ms cumulés`);
  console.log("| Étape | ms | Requêtes à la base | ms base (cumul) |");
  console.log("|---|---|---|---|");
  for (const l of t.lignes) {
    const nom = l.profondeur === 0 ? l.etape : `↳ ${l.cadre} : ${l.etape}`;
    console.log(`| ${nom} | ${l.ms} | ${l.cadre === "ia" ? "—" : l.requetes} | ${l.cadre === "ia" ? "—" : l.baseMs} |`);
  }
}
