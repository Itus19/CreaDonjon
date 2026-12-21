// V4-223 (specs/histoire-du-monde.md §12.8, §12.9, §13.9) — le banc de cohérence.
//
// Aucune base, aucun réseau : le script simule l'histoire complète sur Anteau
// (si l'export est donné) et sur vingt graines du monde d'essai, 2 000 ans,
// puis évalue chaque vérification de `src/core/worldgen/history/sim/coherence/`.
// Une ligne par vérification : la valeur sur Anteau, sur le monde d'essai
// (vingt graines agrégées), la fourchette, et « écart » le cas échéant. Le
// code de sortie est non nul s'il y a un écart. Coût (QUOTAS) : nul.
//
// Lancement : npm run apercu:coherence -- [carte.json] [graines] [années]
//   npm run apercu:coherence                              monde d'essai seul
//   npm run apercu:coherence -- anteau.json               Anteau et vingt graines, 2 000 ans
//   npm run apercu:coherence -- - 10 300                  dix graines, 300 ans

import { existsSync, readFileSync } from "node:fs";
import { azgaarToAbstractWorld, zAzgaarExport } from "../src/core/worldgen/azgaar/import";
import { MONDE_ESSAI } from "../src/core/worldgen/history/mondeEssai";
import { deriveSeed } from "../src/core/worldgen/seed";
import { evaluer, passer, VERIFICATIONS, type Passage, type Resultat } from "../src/core/worldgen/history/sim/coherence";

const [carteArg, grainesArg, anneesArg] = process.argv.slice(2);
const graines = grainesArg === undefined ? 20 : Number(grainesArg);
const annees = anneesArg === undefined ? 2_000 : Number(anneesArg);
if (!Number.isInteger(graines) || graines < 1 || graines > 100) throw new Error("Le nombre de graines doit être un entier de 1 à 100.");
if (!Number.isInteger(annees) || annees < 10 || annees > 2_000) throw new Error("La durée doit être un entier de 10 à 2 000 ans.");

const t0 = performance.now();
let anteau: Passage | null = null;
if (carteArg !== undefined && carteArg !== "-") {
  if (!existsSync(carteArg)) throw new Error(`Carte introuvable : ${carteArg}`);
  const world = azgaarToAbstractWorld(zAzgaarExport.parse(JSON.parse(readFileSync(carteArg, "utf8"))));
  anteau = passer(world, annees, { chrono: true });
}
const tAnteau = performance.now() - t0;
const essais: Passage[] = [];
for (let k = 0; k < graines; k++) essais.push(passer({ ...MONDE_ESSAI, seed: deriveSeed(MONDE_ESSAI.seed, "coherence", k) }, annees));
const tTotal = performance.now() - t0;

const format = (r: Resultat): string => {
  if (r.valeur === null) return "sans objet";
  if (r.pourcent) return `${(100 * r.valeur).toFixed(r.valeur !== 0 && Math.abs(r.valeur) < 0.01 ? 2 : 1)} %`;
  return Math.abs(r.valeur) >= 100 ? String(Math.round(r.valeur)) : r.valeur.toFixed(2);
};
const borne = (r: Resultat, x: number | undefined): string => (x === undefined ? "" : r.pourcent ? `${Math.round(100 * x * 100) / 100} %` : String(x));
const fourchette = (r: Resultat): string => {
  const { min, max } = r.fourchette;
  if (min === undefined && max === undefined) return "lecture";
  if (min === undefined) return `au plus ${borne(r, max)}`;
  if (max === undefined) return `au moins ${borne(r, min)}`;
  return `${borne(r, min)} à ${borne(r, max)}`;
};

console.log(`Banc de cohérence : ${anteau ? "Anteau et " : "(sans Anteau) "}${graines} graines du monde d'essai, ${annees} ans.`);
console.log(`Temps : ${(tTotal / 1000).toFixed(1)} s en tout${anteau ? `, dont ${(tAnteau / 1000).toFixed(1)} s pour Anteau (deux simulations : la mesure, puis le chronomètre à moteur chaud)` : ""}.\n`);
let ecarts = 0;
for (const { theme, verifications } of VERIFICATIONS) {
  console.log(`— ${theme} —`);
  console.log(`  ${"Vérification".padEnd(36)}  ${"Anteau".padStart(12)}  ${"Essai".padStart(12)}  Fourchette`);
  for (const v of verifications) {
    const surAnteau = anteau ? evaluer(v, [anteau]) : null;
    const surEssai = evaluer(v, essais);
    const enEcart = [surAnteau?.ecart ? "Anteau" : null, surEssai.ecart ? "essai" : null].filter((x) => x !== null);
    if (enEcart.length > 0) ecarts += 1;
    const ref = surAnteau ?? surEssai;
    console.log(
      `  ${v.cle.padEnd(36)}  ${(surAnteau ? format(surAnteau) : "-").padStart(12)}  ${format(surEssai).padStart(12)}  ${fourchette(ref).padEnd(14)}${enEcart.length > 0 ? `  écart (${enEcart.join(", ")})` : ""}`,
    );
    const details = [...new Set([surAnteau?.detail, surEssai.detail].filter((d): d is string => d !== undefined).flatMap((d) => d.split(", ")))].sort();
    if (enEcart.length > 0) console.log(`      ${v.libelle}${details.length > 0 ? ` : ${details.join(", ")}` : ""}`);
  }
  console.log("");
}
console.log(ecarts === 0 ? "Aucun écart." : `${ecarts} vérification(s) en écart.`);
if (!anteau) console.log("Sans Anteau, le budget du §12.9 est sans objet : donner l'export JSON « Complet » d'Azgaar en premier argument.");
process.exitCode = ecarts === 0 ? 0 : 1;
