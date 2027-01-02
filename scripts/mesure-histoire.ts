// V4-264 — ce que coûte l'histoire du monde sur une machine donnée : le temps
// de chaque couche, de la chronique entière, d'une année et d'une saison de
// jeu, et le poids de ce qu'on garde. Aucune base, aucun réseau.
//
//   npm run mesure:histoire -- anteau.json            trois passages chronométrés
//   npm run mesure:histoire -- anteau.json 5 vivant   cinq passages, les réglages vivants seuls
//
// Il se mesure compilé (comme `apercu:budget`) et moteur chaud : un premier
// passage ne compte pas (sauf si l'on n'en demande qu'un), puis chaque nombre
// est le meilleur des suivants. L'étalon dit la vitesse de la machine.
// Deux mondes : réglages simples (ceux des budgets de `coherence/`), et les
// réglages de l'histoire tous allumés, le plus lourd qu'une création demande.

import { readFileSync } from "node:fs";
import { cpus } from "node:os";
import { zAzgaarExport } from "../src/core/worldgen/azgaar/import";
import { mondeDeLaCarte } from "../src/core/worldgen/azgaar/mondeDeLaCarte";
import { rattraperLesVilles, villesAuMemePas } from "../src/core/worldgen/history/rattrapage";
import { simulateHistory } from "../src/core/worldgen/history/simulate";
import { compresserInstantane, decompresserInstantane, depuisInstantane, versInstantane } from "../src/core/worldgen/history/sim/instantane";
import { dureeDUnEtalon } from "../src/core/worldgen/history/sim/coherence/etalon";
import { MONDE_ESSAI } from "../src/core/worldgen/history/mondeEssai";
import { avancerDUnAn, runSimulation } from "../src/core/worldgen/history/sim/pas";
import type { AbstractWorld } from "../src/core/worldgen/world";

const ANS = 2_000;
const [carte, passagesArg, seul] = process.argv.slice(2);
if (!carte) throw new Error("Usage : npm run mesure:histoire -- carte.json [passages] [simple|vivant]");
const passages = passagesArg === undefined ? 3 : Number(passagesArg);
if (!Number.isInteger(passages) || passages < 1 || passages > 20) throw new Error("Le nombre de passages doit être un entier de 1 à 20.");

const json: unknown = JSON.parse(readFileSync(carte, "utf8"));
const simple = mondeDeLaCarte(json, zAzgaarExport.parse(json)).world;
const vivant: AbstractWorld = { ...simple, diplomatie: "alive", politique: "alive", parente: "alive", ombre: "alive", travail: "alive", savoirs: "alive", parole: "alive", fois: "alive", finances: "alive", personnes: "vivent", langues: "peoples", guilde: "regional", grandDonjon: "un", canalisation: "learned" };

const ko = (v: unknown) => Math.round(Buffer.byteLength(typeof v === "string" ? v : JSON.stringify(v)) / 1024);
const ms = (f: () => void) => {
  const t = performance.now();
  f();
  return performance.now() - t;
};
const meilleur = (n: number, f: () => void) => Math.min(...Array.from({ length: n }, () => ms(f)));

async function mesurer(world: AbstractWorld) {
  if (passages > 1) runSimulation(world, { years: ANS });
  const couches: Record<string, number> = {};
  let simulation = Infinity;
  for (let k = 0; k < passages; k++) {
    const chrono: Record<string, number> = {};
    runSimulation(world, { years: ANS, chrono });
    for (const [c, t] of Object.entries(chrono)) couches[c] = Math.min(couches[c] ?? Infinity, t);
    simulation = Math.min(simulation, Object.values(chrono).reduce((a, b) => a + b, 0));
  }
  let chronique = simulateHistory(MONDE_ESSAI, { years: 10 });
  const entiere = meilleur(Math.min(passages, 2), () => void (chronique = simulateHistory(world, { years: ANS })));

  const instantane = versInstantane(runSimulation(world, { years: ANS, instantane: true }).state);
  const garde = await compresserInstantane(instantane);
  const t = performance.now();
  await decompresserInstantane(garde);
  const relire = performance.now() - t;
  const annee = meilleur(10, () => void avancerDUnAn(depuisInstantane(instantane), world, instantane.derniereAnnee + 1));
  const ville = [...world.sites].sort((a, b) => b.settlement.population - a.settlement.population)[0]!.id;
  const siteIds = villesAuMemePas(world, ville);
  const saison = meilleur(10, () => void rattraperLesVilles({ instantane, world, siteIds, jusqua: { annee: instantane.derniereAnnee + 1, saison: 1 }, graineDePartie: 1 }));
  return {
    temps: { simulation, entiere, annee, saison, relireLInstantane: relire },
    couches,
    tailles: { monde: ko(world), resume: ko(chronique.summary ?? null), instantane: ko(garde) },
    frise: chronique.events.length,
    villesRattrapees: siteIds.length,
  };
}

async function main() {
  console.log(`${cpus()[0]?.model ?? "?"}, ${cpus().length} cœurs, Node ${process.versions.node}, meilleur de ${passages} passages, ${simple.sites.length} villes, ${ANS} ans. Un étalon : ${Math.round(dureeDUnEtalon())} ms.`);
  for (const [nom, world] of [["simple", simple], ["vivant", vivant]] as const) {
    if (seul !== undefined && seul !== nom) continue;
    const r = await mesurer(world);
    console.log(`\nRéglages « ${nom} » : ${r.frise} faits à la frise, ${r.villesRattrapees} villes rattrapées pour une saison.`);
    console.log(`  couches (ms)  ${Object.entries(r.couches).map(([c, t]) => `${c} ${Math.round(t)}`).join(", ")}`);
    console.log(`  temps (ms)    ${Object.entries(r.temps).map(([c, t]) => `${c} ${Math.round(t)}`).join(", ")}`);
    console.log(`  un étalon, après : ${Math.round(dureeDUnEtalon())} ms`);
    console.log(`  tailles (ko)  ${Object.entries(r.tailles).map(([c, t]) => `${c} ${t}`).join(", ")}`);
  }
}

main().catch((e: unknown) => {
  console.error(e);
  process.exitCode = 1;
});
