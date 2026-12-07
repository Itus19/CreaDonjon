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
import { azgaarToAbstractWorld, zAzgaarExport } from "../src/core/worldgen/azgaar/import";
import { MONDE_ESSAI } from "../src/core/worldgen/history/mondeEssai";
import { summarizeByCentury } from "../src/core/worldgen/history/sim/journal";
import { COUCHES, type Couche } from "../src/core/worldgen/history/sim/couches";
import { runSimulation } from "../src/core/worldgen/history/sim/pas";
import { simulateHistory } from "../src/core/worldgen/history/simulate";
import { chronicleToTimelineEntries } from "../src/core/worldgen/history/timeline";

const [seedArg, yearsArg, mapArg] = process.argv.slice(2);
const base = mapArg === undefined ? MONDE_ESSAI : azgaarToAbstractWorld(zAzgaarExport.parse(JSON.parse(readFileSync(mapArg, "utf8"))));
const seed = seedArg === undefined || seedArg === "-" ? base.seed : Number(seedArg);
const years = yearsArg === undefined ? 300 : Number(yearsArg);
if (!Number.isInteger(seed) || seed < 0 || seed > 0xffffffff) throw new Error("La graine doit être un entier de 0 à 2^32 - 1.");

const world = { ...base, seed };
let villesAnnees = 0;
const ecartParAnnee: number[] = [];
const t0 = performance.now();
const sim = runSimulation(world, {
  years,
  onYear: (state) => {
    for (const site of state.sites) if (site.founded) villesAnnees += 1;
    ecartParAnnee.push(state.climat.global);
  },
});
const ms = Math.round(performance.now() - t0);

// Le temps par couche : la simulation sans elle, retranchée (V3.2-187).
const chrono = (couches: readonly Couche[]) => {
  const t = performance.now();
  runSimulation(world, { years, couches });
  return performance.now() - t;
};
const noyau = chrono(["fondations", "regnes", "guerres"]);
const avecClimat = chrono(["climat", "fondations", "regnes", "guerres"]);
const avecCatastrophes = chrono(["climat", "catastrophes", "fondations", "regnes", "guerres"]);
const tout = chrono(COUCHES);

console.log(`${world.sites.length} villes, ${world.states.length} États, ${years} ans (graine ${seed}) : ${sim.journal.length} événements en ${ms} ms.`);
console.log(`Temps : noyau ${Math.round(noyau)} ms, climat ${Math.round(avecClimat - noyau)} ms, catastrophes ${Math.round(avecCatastrophes - avecClimat)} ms, récoltes ${Math.round(tout - avecCatastrophes)} ms.\n`);
console.log("  Siècle          Total  Fondations  Guerres  Fins de règne  Écart °C  Sécheresses  Famines  Éruptions  Crues  Séismes  Incendies  Sauterelles  Tempêtes  Épidémies");
for (const row of summarizeByCentury(sim.journal, sim.startYear, world.presentYear)) {
  const k = row.byKind;
  const tranche = ecartParAnnee.slice(row.from - sim.startYear, row.to - sim.startYear + 1);
  const ecart = tranche.reduce((a, b) => a + b, 0) / Math.max(1, tranche.length);
  console.log(
    `  ${`${row.from} à ${row.to}`.padEnd(14)}  ${String(row.total).padStart(5)}  ${String(k.founding ?? 0).padStart(10)}  ${String(k.war ?? 0).padStart(7)}  ${String(k.ruler_death ?? 0).padStart(13)}  ${ecart.toFixed(2).padStart(8)}  ${String(k.drought ?? 0).padStart(11)}  ${String(k.famine ?? 0).padStart(7)}  ${String(k.eruption ?? 0).padStart(9)}  ${String(k.flood ?? 0).padStart(5)}  ${String(k.earthquake ?? 0).padStart(7)}  ${String(k.fire ?? 0).padStart(9)}  ${String(k.locusts ?? 0).padStart(11)}  ${String(k.storm ?? 0).padStart(8)}  ${String(k.epidemic ?? 0).padStart(9)}`,
  );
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
