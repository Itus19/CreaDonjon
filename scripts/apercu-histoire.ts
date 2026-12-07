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
import { runSimulation } from "../src/core/worldgen/history/sim/pas";
import { simulateHistory } from "../src/core/worldgen/history/simulate";
import { chronicleToTimelineEntries } from "../src/core/worldgen/history/timeline";

const [seedArg, yearsArg, mapArg] = process.argv.slice(2);
const base = mapArg === undefined ? MONDE_ESSAI : azgaarToAbstractWorld(zAzgaarExport.parse(JSON.parse(readFileSync(mapArg, "utf8"))));
const seed = seedArg === undefined || seedArg === "-" ? base.seed : Number(seedArg);
const years = yearsArg === undefined ? 300 : Number(yearsArg);
if (!Number.isInteger(seed) || seed < 0 || seed > 0xffffffff) throw new Error("La graine doit être un entier de 0 à 2^32 - 1.");

const world = { ...base, seed };
const t0 = performance.now();
const sim = runSimulation(world, { years });
const ms = Math.round(performance.now() - t0);

console.log(`${world.sites.length} villes, ${world.states.length} États, ${years} ans (graine ${seed}) : ${sim.journal.length} événements en ${ms} ms.\n`);
console.log("  Siècle          Total  Fondations  Guerres  Fins de règne");
for (const row of summarizeByCentury(sim.journal, sim.startYear, world.presentYear)) {
  const k = row.byKind;
  console.log(`  ${`${row.from} à ${row.to}`.padEnd(14)}  ${String(row.total).padStart(5)}  ${String(k.founding ?? 0).padStart(10)}  ${String(k.war ?? 0).padStart(7)}  ${String(k.ruler_death ?? 0).padStart(13)}`);
}

if (mapArg === undefined) {
  const chronicle = simulateHistory(world, { years });
  const entries = chronicleToTimelineEntries(chronicle, world);
  console.log(`\nChronique de ${chronicle.startYear} à ${chronicle.presentYear} : ${entries.length} entrées de frise, ${chronicle.dropped} écartées par le plafond.\n`);
  for (const entry of entries) {
    const period = entry.date.end ? `${entry.date.year}-${entry.date.end.year}` : String(entry.date.year);
    console.log(`${period.padStart(9)}  [${(entry.scope ?? "").padEnd(7)}]  ${entry.title}`);
  }
}
