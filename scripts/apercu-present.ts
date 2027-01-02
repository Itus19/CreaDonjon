// V4-364 (specs/histoire-du-monde.md §33.2 bis) — le banc court du présent décidé.
//
// Aucune base, aucun réseau. Pour chaque graine : mille ans d'histoire, puis
// dix années jouées sans personnage autour d'un royaume sur trois, deux fois :
// une fois où les personnes proches décident, une fois où elles penchent un
// tirage. Une ligne par fourchette ; le code de sortie est non nul s'il y a un
// écart. Environ une minute et demie. Coût (QUOTAS) : nul.
//
// Lancement : npm run apercu:present -- carte.json [graines, 10] [années, 10]

import { readFileSync } from "node:fs";
import { zAzgaarExport } from "../src/core/worldgen/azgaar/import";
import { mondeDeLaCarte } from "../src/core/worldgen/azgaar/mondeDeLaCarte";
import { additionner, ANNEES_DU_BANC_COURT, bancCourt, jugerLeBancCourt, regnesEnCours, type ReleveCourt } from "../src/core/worldgen/history/sim/coherence/bancCourt";
import { runSimulation } from "../src/core/worldgen/history/sim/pas";
import { deriveSeed } from "../src/core/worldgen/seed";

/** V5-17 : la carte, avec ce que sa géométrie dit de sa terre. */
const lireLaCarte = (fichier: string) => {
  const json: unknown = JSON.parse(readFileSync(fichier, "utf8"));
  return mondeDeLaCarte(json, zAzgaarExport.parse(json)).world;
};

const [carte, g, a] = process.argv.slice(2);
if (!carte) throw new Error("Donne l'export de la carte : npm run apercu:present -- carte.json");
const [graines, annees] = [Number(g ?? 10), Number(a ?? ANNEES_DU_BANC_COURT)];
if (!Number.isInteger(graines) || graines < 1 || graines > 100) throw new Error("Le nombre de graines doit être un entier de 1 à 100.");
if (!Number.isInteger(annees) || annees < 1 || annees > 100) throw new Error("La durée doit être un entier de 1 à 100 ans.");

const world = lireLaCarte(carte);
const releves: { decide: ReleveCourt; penche: ReleveCourt }[] = [];
for (let k = 0; k < graines; k++) {
  const w = { ...world, seed: k === 0 ? world.seed : deriveSeed(world.seed, "coherence", k), personnes: "vivent" as const, politique: "alive" as const, diplomatie: "alive" as const };
  const { instantane, journal, journalAuPresent } = runSimulation(w, { years: 1_000, instantane: true });
  const present = instantane!;
  const regnants = regnesEnCours(journal.slice(0, journalAuPresent));
  const vivants = present.states.filter((s, e) => s.founded && s.mort === null && present.politique.maitre.includes(e));
  for (const s of vivants.filter((_, i) => i % 3 === 0)) releves.push(bancCourt(w, present, regnants, s.id, annees));
}
const total = { decide: additionner(releves.map((r) => r.decide)), penche: additionner(releves.map((r) => r.penche)) };
const nombre = (x: number) => (Number.isInteger(x) ? String(x) : x.toFixed(2));
console.log(`Banc court : ${graines} graines, ${releves.length} cercles, ${annees} années jouées ; ${total.decide.etats} royaumes et ${total.decide.gens} personnes suivies en tout, ${total.decide.grandes} grandes décisions.\n`);
console.log(`  ${"".padEnd(12)}${"décident".padStart(10)}${"penchent".padStart(10)}  fourchette`);
let ecarts = 0;
for (const l of jugerLeBancCourt(total)) {
  const ecart = l.valeur < l.min || l.valeur > l.max;
  if (ecart) ecarts += 1;
  console.log(`  ${l.cle.padEnd(12)}${nombre(l.valeur).padStart(10)}${(l.repere === null ? "-" : nombre(l.repere)).padStart(10)}  ${nombre(l.min)} à ${nombre(l.max)}${ecart ? "  écart" : ""}`);
}
const parSaison = (total.decide.ms - total.penche.ms) / releves.length / annees / 4;
console.log(`\nTemps : ${parSaison.toFixed(2)} ms de plus par saison jouée, pour un cercle.`);
process.exitCode = ecarts > 0 ? 1 : 0;
