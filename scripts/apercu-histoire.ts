// G-6 (specs/generation-du-monde.md §9), V3.2-186 (specs/histoire-du-monde.md §9)
// — l'aperçu de l'histoire simulée.
//
// Aucune base, aucun réseau : le script simule l'histoire du monde de test (ou
// d'une carte Azgaar exportée en JSON « Complet »), affiche un tableau siècle
// par siècle, le temps de calcul, puis la chronique telle qu'elle entrerait
// dans la frise. Coût (QUOTAS) : nul.
//
// Lancement : npm run apercu:histoire -- [graine] [années] [carte.json]
//   npm run apercu:histoire                         monde de test, 300 ans
//   npm run apercu:histoire -- 42 600               graine 42, 600 ans
//   npm run apercu:histoire -- - 2000 anteau.json   graine de la carte, 2 000 ans, sans la frise

import { readFileSync } from "node:fs";
import { zAzgaarExport } from "../src/core/worldgen/azgaar/import";
import { mondeDeLaCarte } from "../src/core/worldgen/azgaar/mondeDeLaCarte";
import { MONDE_ESSAI } from "../src/core/worldgen/history/mondeEssai";
import { summarizeByCentury } from "../src/core/worldgen/history/sim/journal";
import { COUCHES, type Couche } from "../src/core/worldgen/history/sim/couches";
import { CRANS_DU_TRAFIC } from "../src/core/worldgen/history/sim/crans";
import { traficDuLien } from "../src/core/worldgen/history/sim/mesures";
import { runSimulation } from "../src/core/worldgen/history/sim/pas";
import { ecartDeLEtat, fenetreDeConvergence } from "../src/core/worldgen/history/sim/convergence";
import { indexerMonde } from "../src/core/worldgen/history/sim/monde";
import { ecartsDesMoeurs, moresAuRang } from "../src/core/worldgen/history/sim/moeurs";
import { presentDeLaSimulation } from "../src/core/worldgen/history/sim/resume";
import { ecartDesRepartitions, repartitionMelee, repartitionsDeLaVille } from "../src/core/worldgen/traits";
import { divergenceDesReponses, tracesDeLaVille } from "../src/core/worldgen/history/sim/reponses";
import { phraseDesMoeurs } from "../src/core/worldgen/moeurs";
import { origineDeLaTrace, TRACES } from "../src/core/worldgen/reponses";
import { RUINES_DE_TERRE, type NatureDeRuine } from "../src/core/worldgen/milieu";
import { simulateHistory } from "../src/core/worldgen/history/simulate";
import { chronicleToTimelineEntries } from "../src/core/worldgen/history/timeline";

/** V5-17 : la carte, avec ce que sa géométrie dit de sa terre. */
const lireLaCarte = (fichier: string) => {
  const json: unknown = JSON.parse(readFileSync(fichier, "utf8"));
  return mondeDeLaCarte(json, zAzgaarExport.parse(json)).world;
};

const [seedArg, yearsArg, mapArg] = process.argv.slice(2);
const base = mapArg === undefined ? MONDE_ESSAI : lireLaCarte(mapArg);
const seed = seedArg === undefined || seedArg === "-" ? base.seed : Number(seedArg);
const years = yearsArg === undefined ? 300 : Number(yearsArg);
if (!Number.isInteger(seed) || seed < 0 || seed > 0xffffffff) throw new Error("La graine doit être un entier de 0 à 2^32 - 1.");

const world = { ...base, seed };
let villesAnnees = 0;
const ecartParAnnee: number[] = [];
const popParAnnee: number[] = [];
const vivantesParAnnee: number[] = [];
const richesseParAnnee: number[] = [];
const tresorParAnnee: number[] = [];
const etatsParAnnee: number[] = [];
const stabiliteParAnnee: number[] = [];
const enGuerreParAnnee: number[] = [];
// V3.2-192 — la courbe de l'écart au présent sur la fenêtre de convergence.
const fenetre = fenetreDeConvergence(world.presentYear, years);
const mondeIndexe = indexerMonde(world);
const pasEcart = Math.max(1, Math.floor((world.presentYear - fenetre.debut) / 10));
const courbe: string[] = [];
const t0 = performance.now();
const sim = runSimulation(world, {
  years,
  onYear: (state, year) => {
    for (const site of state.sites) if (site.founded) villesAnnees += 1;
    ecartParAnnee.push(state.climat.global);
    let pop = 0;
    let vivantes = 0;
    state.sites.forEach((site, i) => {
      if (!site.founded) return;
      pop += state.population.pop[i];
      vivantes += 1;
    });
    popParAnnee.push(pop);
    vivantesParAnnee.push(vivantes);
    // V3.2-190 — la richesse moyenne des villes (pondérée par leur population) et le trésor moyen des États qui existent.
    let riche = 0;
    state.sites.forEach((site, i) => {
      if (site.founded) riche += state.economie.richesse[i] * state.population.pop[i];
    });
    richesseParAnnee.push(riche / Math.max(1, pop));
    const etats = state.states.map((s, e) => (s.founded ? state.economie.tresor[e] : null)).filter((t): t is number => t !== null);
    tresorParAnnee.push(etats.reduce((a, b) => a + b, 0) / Math.max(1, etats.length));
    // V3.2-191 — les États vivants et leur stabilité moyenne.
    const vivants = state.states.filter((s) => s.founded);
    etatsParAnnee.push(vivants.length);
    stabiliteParAnnee.push(vivants.reduce((a, s) => a + s.stabilite, 0) / Math.max(1, vivants.length));
    const enGuerre = new Set<number>();
    for (const w of state.guerres.enCours) for (const e of [...w.chefs, ...w.allies[0], ...w.allies[1]]) enGuerre.add(e);
    enGuerreParAnnee.push(enGuerre.size / Math.max(1, vivants.length));
    // V3.2-192 — l'écart au présent, tous les dixièmes de la fenêtre et à la dernière année.
    if (year < fenetre.debut || ((year - fenetre.debut) % pasEcart !== 0 && year !== world.presentYear - 1)) return;
    const ec = ecartDeLEtat(world, state, mondeIndexe);
    const compte = (k: string) => ec.filter((e) => e.kind === k).length;
    courbe.push(`  ${String(year).padStart(6)}  ${String(compte("maitre")).padStart(12)}  ${String(compte("etat_en_trop")).padStart(10)}  ${String(compte("etat_absent")).padStart(9)}  ${String(compte("ville_hors_carte")).padStart(16)}`);
  },
});
const ms = Math.round(performance.now() - t0);

// Le temps par couche, mesuré dans le pas lui-même, sur une deuxième simulation (la première chauffe le moteur).
const chrono: Partial<Record<Couche, number>> = {};
const t1 = performance.now();
runSimulation(world, { years, chrono });
const chaud = Math.round(performance.now() - t1);

console.log(`${world.sites.length} villes, ${world.states.length} États, ${years} ans (graine ${seed}) : ${sim.journal.length} événements en ${ms} ms.`);
console.log(`Temps (moteur chaud, ${chaud} ms en tout) : ${COUCHES.map((c) => `${c} ${Math.round(chrono[c] ?? 0)} ms`).join(", ")}.\n`);
console.log("  Siècle          Total  Fondations  Guerres  Fins de règne  Écart °C  Sécheresses  Famines  Éruptions  Crues  Séismes  Incendies  Sauterelles  Tempêtes  Épidémies");
for (const row of summarizeByCentury(sim.journal, sim.startYear, world.presentYear)) {
  const k = row.byKind;
  const tranche = ecartParAnnee.slice(row.from - sim.startYear, row.to - sim.startYear + 1);
  const ecart = tranche.reduce((a, b) => a + b, 0) / Math.max(1, tranche.length);
  console.log(
    `  ${`${row.from} à ${row.to}`.padEnd(14)}  ${String(row.total).padStart(5)}  ${String(k.founding ?? 0).padStart(10)}  ${String(k.war ?? 0).padStart(7)}  ${String(k.ruler_death ?? 0).padStart(13)}  ${ecart.toFixed(2).padStart(8)}  ${String(k.drought ?? 0).padStart(11)}  ${String(k.famine ?? 0).padStart(7)}  ${String(k.eruption ?? 0).padStart(9)}  ${String(k.flood ?? 0).padStart(5)}  ${String(k.earthquake ?? 0).padStart(7)}  ${String(k.fire ?? 0).padStart(9)}  ${String(k.locusts ?? 0).padStart(11)}  ${String(k.storm ?? 0).padStart(8)}  ${String(k.epidemic ?? 0).padStart(9)}`,
  );
}

console.log("\n  Siècle          Population  Villes vivantes  Fondations  Refondations  Ruines  Exodes");
for (const row of summarizeByCentury(sim.journal, sim.startYear, world.presentYear)) {
  const fin = Math.min(popParAnnee.length - 1, row.to - sim.startYear);
  const k = row.byKind;
  console.log(
    `  ${`${row.from} à ${row.to}`.padEnd(14)}  ${String(Math.round(popParAnnee[fin] ?? 0)).padStart(10)}  ${String(vivantesParAnnee[fin] ?? 0).padStart(15)}  ${String(k.founding ?? 0).padStart(10)}  ${String(k.refounding ?? 0).padStart(12)}  ${String(k.ruin ?? 0).padStart(6)}  ${String(k.exodus ?? 0).padStart(6)}`,
  );
}

console.log("\n  Siècle          États vivants  Stabilité  Naissances  Guerres  En guerre  Villes prises  Capitales  Chutes");
for (const row of summarizeByCentury(sim.journal, sim.startYear, world.presentYear)) {
  const fin = Math.min(etatsParAnnee.length - 1, row.to - sim.startYear);
  const de = row.from - sim.startYear;
  const tranche = stabiliteParAnnee.slice(de, fin + 1);
  console.log(
    `  ${`${row.from} à ${row.to}`.padEnd(14)}  ${String(etatsParAnnee[fin] ?? 0).padStart(13)}  ${(tranche.reduce((a, b) => a + b, 0) / Math.max(1, tranche.length)).toFixed(2).padStart(9)}  ${String(row.byKind.state_birth ?? 0).padStart(10)}  ${String(row.byKind.war_end ?? 0).padStart(7)}  ${`${Math.round((100 * enGuerreParAnnee.slice(de, fin + 1).reduce((a, b) => a + b, 0)) / Math.max(1, fin + 1 - de))} %`.padStart(9)}  ${String(row.byKind.town_taken ?? 0).padStart(13)}  ${String(row.byKind.capital_moved ?? 0).padStart(9)}  ${String(row.byKind.state_fall ?? 0).padStart(6)}`,
  );
}
{
  const paix = sim.journal.flatMap((e) => (e.kind === "war_end" ? [e] : []));
  const duree = paix.reduce((a, e) => a + (e.year - e.warYear + 1), 0) / Math.max(1, paix.length);
  const blanches = paix.filter((e) => e.winner === null).length;
  const carte = sim.monde.siteIds.map((_, i) => i).filter((i) => !sim.monde.horsCarte[i]);
  const changees = carte.filter((i) => sim.state.politique.maitres[i].length > 1).length;
  const tombes = sim.state.states.filter((s) => s.mort !== null).length;
  const part = enGuerreParAnnee.reduce((a, b) => a + b, 0) / Math.max(1, enGuerreParAnnee.length);
  console.log(
    `Guerres : ${paix.length} paix (${blanches} blanches), durée moyenne ${duree.toFixed(1)} ans (cible 2 à 6), part du temps en guerre ${Math.round(100 * part)} % (cible 15 à 30) ; villes de la carte ayant changé de maître : ${Math.round((100 * changees) / Math.max(1, carte.length))} % ; royaumes disparus : ${tombes} ; vassaux au présent : ${sim.state.guerres.suzerain.filter((x) => x >= 0).length}`,
  );
}
{
  const reglement = sim.journal.filter((e) => e.kind === "treaty" || e.kind === "rallying" || e.kind === "independence");
  const villesReglees = reglement.reduce((n, e) => n + (e.kind === "treaty" ? e.siteIds.length : 1), 0);
  const changements = sim.state.politique.maitres.reduce((n, m) => n + Math.max(0, m.length - 1), 0);
  const soulevements = sim.journal.filter((e) => e.kind === "uprising").length;
  console.log(`\nConvergence (fenêtre ${fenetre.debut}, stricte ${fenetre.stricte}, règlement ${fenetre.reglement}) : ${soulevements} soulèvements ; règlement final ${reglement.length} événements, ${villesReglees} villes sur ${changements} changements de maître (${Math.round((100 * villesReglees) / Math.max(1, changements))} %, au plus 20).`);
  console.log("  Année   Mal tenues  En trop  Absents  Hors carte vivantes");
  for (const ligne of courbe) console.log(ligne);
}
console.log(`États du passé : ${sim.state.states.filter((s) => s.passe).map((s) => s.name).join(", ") || "aucun"} ; États de la carte anciens : ${sim.state.states.filter((s) => !s.passe && s.naissance === sim.startYear).length} sur ${world.states.length}`);

// V4-214 — les chemins : ce qui change par siècle, et le passage des liens de terre au présent.
console.log("\n  Siècle          Routes faites  Chemins perdus");
for (const row of summarizeByCentury(sim.journal, sim.startYear, world.presentYear)) {
  console.log(`  ${`${row.from} à ${row.to}`.padEnd(14)}  ${String(row.byKind.road_built ?? 0).padStart(13)}  ${String(row.byKind.road_lost ?? 0).padStart(14)}`);
}
{
  const { liens, siteIds } = sim.monde;
  const crans = Array.from(liens.a, (a, l) => traficDuLien(sim.state, sim.monde, siteIds[a], siteIds[liens.b[l]])?.cran ?? "desert");
  console.log(`Trafic au présent : ${CRANS_DU_TRAFIC.map((c) => `${c} ${Math.round((100 * crans.filter((x) => x === c).length) / Math.max(1, crans.length))} %`).join(", ")}.`);
}

console.log("\n  Siècle          Richesse  Trésor  Âges d'or  Crises");
for (const row of summarizeByCentury(sim.journal, sim.startYear, world.presentYear)) {
  const de = row.from - sim.startYear;
  const a = Math.min(popParAnnee.length, row.to - sim.startYear + 1);
  const moyenne = (xs: number[]) => xs.slice(de, a).reduce((x, y) => x + y, 0) / Math.max(1, a - de);
  const eresEco = sim.journal.filter((e) => e.kind === "economic_era" && e.year >= row.from && e.year <= row.to);
  const ors = eresEco.filter((e) => e.kind === "economic_era" && e.tone === "age_d_or").length;
  console.log(
    `  ${`${row.from} à ${row.to}`.padEnd(14)}  ${moyenne(richesseParAnnee).toFixed(2).padStart(8)}  ${moyenne(tresorParAnnee).toFixed(1).padStart(6)}  ${String(ors).padStart(9)}  ${String(eresEco.length - ors).padStart(6)}`,
  );
}

// V4-35 (spec §14.6) — les mœurs : ce qui rapproche, et le ton des capitales, en mots.
if (sim.state.moeurs) {
  const m = sim.state.moeurs;
  const { proche, loin } = ecartsDesMoeurs(sim);
  const ton = (valeurs: readonly number[], i: number, genre: "f" | "m") => phraseDesMoeurs(moresAuRang(valeurs, i), genre) ?? "aux mœurs mesurées";
  console.log(`\nMœurs : écart ${proche.toFixed(3)} entre villes reliées, ${loin.toFixed(3)} entre villes d'États différents (0 : les mêmes, 1 : opposées en tout).`);
  for (const s of sim.state.states.filter((x) => x.founded && x.mort === null)) {
    const c = sim.monde.siteIds.indexOf(s.capitalSiteId);
    if (c < 0) continue;
    const peuple = sim.monde.peuple[c];
    console.log(`  ${s.name.padEnd(24)} ${ton(m.villes, c, "m")}${peuple < sim.monde.peupleIds.length ? ` (son peuple, au départ : ${ton(m.peuples, peuple, "m")})` : ""}`);
  }
}

// V4-32 (spec §30) — le physique des gens : ce que les lignées font à deux villes reliées, et à deux villes prises loin l'une de l'autre.
const { ancestry } = presentDeLaSimulation(sim, world);
if (ancestry) {
  const gens = new Map(
    ancestry.towns.map(([id, plat]) => {
      const peoples = plat.flatMap((k, q) => (q % 2 === 0 ? [{ key: ancestry.peoples[k][0], share: plat[q + 1], climate: ancestry.peoples[k][1] }] : []));
      return [id, repartitionMelee(repartitionsDeLaVille({ peoples: [], history_present: { ancestry: { seed: ancestry.seed, peoples } } }, { graine: seed, cle: id }))] as const;
    }),
  );
  const ids = sim.monde.siteIds;
  const moyenne = (paires: [number, number][]) => {
    const ecarts = paires.flatMap(([i, j]) => {
      const [a, b] = [gens.get(ids[i]), gens.get(ids[j])];
      return a && b ? [ecartDesRepartitions(a, b)] : [];
    });
    return ecarts.reduce((x, y) => x + y, 0) / Math.max(1, ecarts.length);
  };
  const reliees = moyenne(ids.flatMap((_, i) => sim.monde.voisins[i].map((j) => [i, j] as [number, number])));
  const loin = moyenne(ids.map((_, i) => [i, (i * 7 + 331) % ids.length]));
  console.log(`\nTraits physiques : écart ${reliees.toFixed(3)} entre villes reliées, ${loin.toFixed(3)} entre deux villes au hasard (0 : les mêmes gens, 1 : aucun trait commun) ; ${JSON.stringify(ancestry).length} octets dans le résumé.`);
}

// V4-36 (spec §15.6) — ce que les sociétés ont gardé de leurs crises.
if (sim.state.terres) {
  const parNature = new Map<string, number>();
  for (const e of sim.journal) if (e.kind === "land_ruined") parNature.set(e.nature, (parNature.get(e.nature) ?? 0) + 1);
  const natures = [...parNature].map(([n, k]) => `${RUINES_DE_TERRE[n as NatureDeRuine].etat.toLowerCase()} ${k}`).join(", ");
  const aBout = sim.state.terres.cedee.filter((c, i) => c !== null && sim.state.sites[i].founded).length;
  console.log(`\nTerres qui ont cédé : ${natures || "aucune"} ; ${aBout} villes à la terre à bout au présent ; famines nées surtout de la terre : ${sim.journal.filter((e) => e.kind === "famine" && e.cause?.kind === "terre").length}.`);
}

if (sim.state.reponses) {
  const { parVille, entreCapitales } = divergenceDesReponses(sim);
  console.log(`\nRéponses aux crises : ${sim.journal.filter((e) => e.kind === "response").length} ; ${parVille.toFixed(1)} traces par ville au présent ; deux capitales ne partagent pas ${Math.round(100 * entreCapitales)} % des leurs.`);
  for (const s of sim.state.states.filter((x) => x.founded && x.mort === null)) {
    const c = sim.monde.siteIds.indexOf(s.capitales.at(-1)?.[1] ?? s.capitalSiteId);
    if (c >= 0) console.log(`  ${s.name.padEnd(24)} ${tracesDeLaVille(sim.state, c).map((x) => `${TRACES[x.key].nom} (${origineDeLaTrace(x)})`).join(" ; ") || "rien"}`);
  }
}

// Les cibles de réglage (spec §12.8).
const famines = sim.journal.filter((e) => e.kind === "famine");
const villesAffamees = famines.reduce((n, e) => n + (e.kind === "famine" ? e.siteIds.length : 0), 0);
const longues = famines.filter((e) => e.kind === "famine" && (e.endYear ?? world.presentYear) > e.year).length;
const eres = sim.journal.filter((e) => e.kind === "climate_era");
const volcans = world.volcanoes?.length ?? 0;
console.log(`\nFamines vécues par une ville, par siècle : ${((villesAffamees * 100) / Math.max(1, villesAnnees)).toFixed(2)} (cible 0,5 à 2)`);
console.log(`Part des famines de plus d'un an : ${Math.round((100 * longues) / Math.max(1, famines.length))} % (cible 30 à 50 %)`);
console.log(`Âges froids ou doux : ${eres.length} — ${eres.map((e) => (e.kind === "climate_era" ? `${e.tone} ${e.year}-${e.endYear ?? "…"}` : "")).join(", ") || "aucun"}`);
console.log(`Éruptions par volcan : ${volcans === 0 ? "pas de volcan" : (sim.journal.filter((e) => e.kind === "eruption").length / volcans).toFixed(1)}`);
const grandes = sim.journal.filter((e) => e.kind === "epidemic" && e.siteCount > world.sites.length / 10).length;
console.log(`Grandes épidémies (plus d'une ville sur dix) par siècle : ${((grandes * 100) / years).toFixed(2)} (cible 0,5 à 1,5) ; ${sim.journal.filter((e) => e.kind === "epidemic").length} épidémies en tout`);
const libres = new Set((world.freeSites ?? []).map((f) => f.id));
const enRuine = sim.state.sites.filter((site, i) => !site.founded && sim.state.population.ruinee[i] !== null).length;
const carteEnRuine = sim.state.sites.filter((site, i) => !site.founded && sim.state.population.ruinee[i] !== null && !libres.has(site.id)).length;
const carte = world.sites.length;
const K = sim.state.population.nbParts;
const melees = world.sites.filter((s) => {
  const i = sim.state.sites.findIndex((x) => x.id === s.id);
  if (!sim.state.sites[i]?.founded) return false;
  const parts = sim.state.population.parts.slice(i * K, i * K + K).sort((a, b) => b - a);
  return (parts[1] ?? 0) > 0.1;
}).length;
let pireChute = 0;
for (let y = 100; y < popParAnnee.length; y++) if (popParAnnee[y - 100] > 0) pireChute = Math.max(pireChute, 1 - popParAnnee[y] / popParAnnee[y - 100]);
const horsCarteVivantes = sim.state.sites.filter((s) => s.founded && libres.has(s.id)).length;
console.log(`Ruines au présent : ${enRuine}, soit ${Math.round((100 * enRuine) / carte)} % des villes de la carte (cible 3 à 8 % à 300 ans, 20 à 40 % à 2 000), dont ${carteEnRuine} villes de la carte ; villes hors carte encore vivantes : ${horsCarteVivantes}`);
console.log(`Villes à plusieurs peuples (minorité de plus de 10 %) : ${Math.round((100 * melees) / carte)} % (cible 5 à 15 % à 300 ans, 30 à 60 % à 2 000)`);
console.log(`Pire chute de la population du monde en un siècle : ${Math.round(100 * pireChute)} % (cible moins de 35 %)`);
const chronique = simulateHistory(world, { years });
console.log(`Chronique plafonnée : ${chronique.events.length} événements, dont ${chronique.events.filter((e) => e.kind === "founding").length} fondations.`);

if (mapArg === undefined) {
  const chronicle = chronique;
  const entries = chronicleToTimelineEntries(chronicle, world);
  console.log(`\nChronique de ${chronicle.startYear} à ${chronicle.presentYear} : ${entries.length} entrées de frise, ${chronicle.dropped} écartées par le plafond.\n`);
  for (const entry of entries) {
    const period = entry.date.end ? `${entry.date.year}-${entry.date.end.year}` : String(entry.date.year);
    console.log(`${period.padStart(9)}  [${(entry.scope ?? "").padEnd(7)}]  ${entry.title}`);
  }
}
