// V4-223 (specs/histoire-du-monde.md §12.8, §12.9, §13.9) — le banc de cohérence.
//
// Aucune base, aucun réseau : le script simule l'histoire complète, 2 000 ans,
// sur Anteau (si l'export est donné : sa graine et neuf autres) et sur vingt
// graines du monde d'essai, puis évalue chaque vérification de
// `src/core/worldgen/history/sim/coherence/`. Une ligne par vérification : la
// valeur sur Anteau (graines agrégées), sur le monde d'essai (de même), la
// fourchette, et « écart » le cas échéant. Le code de sortie est non nul s'il y
// a un écart. Coût (QUOTAS) : nul.
//
// V4-232 : les fourchettes se jugent sur Anteau seul. Le monde d'essai n'a que
// cinq villes et deux États : ses parts y bougent par cinquièmes. Il garde les
// règles strictes (une cible à zéro, un invariant) et le garde-fou du pire monde.
//
// Lancement : npm run apercu:coherence -- [carte.json] [graines d'essai] [années] [graines d'Anteau]
//   npm run apercu:coherence                              monde d'essai seul
//   npm run apercu:coherence -- anteau.json               dix graines d'Anteau, vingt d'essai, 2 000 ans
//   npm run apercu:coherence -- anteau.json 1 2000 1      Anteau et sa seule graine : le budget
//   npm run apercu:coherence -- - 10 300                  dix graines d'essai, 300 ans
//
// V4-279 : chaque graine est simulée une seconde fois, alliances vivantes, pour
// le thème « alliances » ; le surcoût en temps se lit en fin de page.
//
// V4-266 : et une troisième fois au présent libre, pour le thème « présent libre ».
//
// V4-268 : et une quatrième, au réglage « décident », jugée aux mêmes fourchettes.
//
// V4-364 : le présent décidé a son propre banc, court : `npm run apercu:present`.
//
// V4-262 : écrit en plus le relevé (.json) et sa page lisible (.html, à ouvrir
// d'un double-clic) dans node_modules/.cache/, ou là où dit --sortie page.html ;
// --avec ancien.json met un relevé d'avant à côté de celui-ci.

import { existsSync, readFileSync } from "node:fs";
import { zAzgaarExport } from "../src/core/worldgen/azgaar/import";
import { mondeDeLaCarte } from "../src/core/worldgen/azgaar/mondeDeLaCarte";
import { MONDE_ESSAI } from "../src/core/worldgen/history/mondeEssai";
import { deriveSeed } from "../src/core/worldgen/seed";
import { evaluer, passer, VERIFICATIONS, type Passage, type Resultat, type Verification } from "../src/core/worldgen/history/sim/coherence";
import { ecrireLeReleve, lireLesOptions } from "./partie/fichiers";
import { courbesDe, mesuresDe, tempsDe, type MesureDeCoherence } from "./partie/page";

/** V5-17 : la carte, avec ce que sa géométrie dit de sa terre. */
const lireLaCarte = (fichier: string) => {
  const json: unknown = JSON.parse(readFileSync(fichier, "utf8"));
  return mondeDeLaCarte(json, zAzgaarExport.parse(json)).world;
};

const { positionnels: [carteArg, grainesArg, anneesArg, grainesCarteArg], sortie, avec } = lireLesOptions(process.argv.slice(2));
const graines = grainesArg === undefined ? 20 : Number(grainesArg);
const grainesCarte = grainesCarteArg === undefined ? 10 : Number(grainesCarteArg);
const annees = anneesArg === undefined ? 2_000 : Number(anneesArg);
if (!Number.isInteger(graines) || graines < 1 || graines > 100) throw new Error("Le nombre de graines doit être un entier de 1 à 100.");
if (!Number.isInteger(grainesCarte) || grainesCarte < 1 || grainesCarte > 100) throw new Error("Le nombre de graines d'Anteau doit être un entier de 1 à 100.");
if (!Number.isInteger(annees) || annees < 10 || annees > 2_000) throw new Error("La durée doit être un entier de 10 à 2 000 ans.");

const t0 = performance.now();
/** Le premier passage est celui de la graine d'Anteau, seul chronométré. */
const anteau: Passage[] = [];
if (carteArg !== undefined && carteArg !== "-") {
  if (!existsSync(carteArg)) throw new Error(`Carte introuvable : ${carteArg}`);
  const world = lireLaCarte(carteArg);
  anteau.push(passer(world, annees, { chrono: true }));
  for (let k = 1; k < grainesCarte; k++) anteau.push(passer({ ...world, seed: deriveSeed(world.seed, "coherence", k) }, annees));
}
/** V4-279 : les mêmes graines, alliances vivantes ; le premier passage donne le surcoût. */
const allies: Passage[] = anteau.map((p, k) => passer({ ...p.world, diplomatie: "alive" }, annees, k === 0 ? { chrono: true } : {}));
const tAnteau = performance.now() - t0;
const essais: Passage[] = [];
for (let k = 0; k < graines; k++) essais.push(passer({ ...MONDE_ESSAI, seed: deriveSeed(MONDE_ESSAI.seed, "coherence", k) }, annees));
const essaisAllies: Passage[] = essais.map((p) => passer({ ...p.world, diplomatie: "alive" }, annees));
/** V4-266 : les mêmes graines, présent libre ; V5-17 : comme à la création d'un monde, la terre y décide des tailles. */
const libres: Passage[] = anteau.map((p) => passer({ ...p.world, presentLibre: true, ...(p.world.sites.every((s) => s.land) ? { terreLibre: true } : {}) }, annees));
const essaisLibres: Passage[] = essais.map((p) => passer({ ...p.world, presentLibre: true }, annees));
/** V4-268 : les mêmes graines, les personnes en place décident. */
const decides: Passage[] = anteau.map((p, k) => passer({ ...p.world, personnes: "decident" }, annees, k === 0 ? { chrono: true } : {}));
const essaisDecides: Passage[] = essais.map((p) => passer({ ...p.world, personnes: "decident" }, annees));
const tTotal = performance.now() - t0;

/** Ce que le monde d'essai juge encore : les règles strictes et le garde-fou du pire monde, pas les parts par ville. */
const jugeSurEssai = (v: Verification, r: Resultat): boolean => v.invariant === true || v.agregat === "max" || r.fourchette.max === 0;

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

console.log(`Banc de cohérence : ${anteau.length > 0 ? `${anteau.length} graine(s) d'Anteau et ` : "(sans Anteau) "}${graines} graines du monde d'essai, ${annees} ans.`);
console.log(`Temps : ${(tTotal / 1000).toFixed(1)} s en tout${anteau.length > 0 ? `, dont ${(tAnteau / 1000).toFixed(1)} s pour Anteau` : ""}.\n`);
let ecarts = 0;
const mesures: MesureDeCoherence[] = [];
for (const { theme, alliances, libre, decident, verifications } of VERIFICATIONS) {
  const surCarte = decident ? decides : libre ? libres : alliances ? allies : anteau;
  const surPetits = decident ? essaisDecides : libre ? essaisLibres : alliances ? essaisAllies : essais;
  console.log(`— ${theme} —`);
  console.log(`  ${"Vérification".padEnd(36)}  ${"Anteau".padStart(12)}  ${"Essai".padStart(12)}  Fourchette`);
  for (const v of verifications) {
    const surAnteau = surCarte.length > 0 ? evaluer(v, v.chrono ? [surCarte[0]] : surCarte) : null;
    const surEssai = evaluer(v, surPetits);
    const enEcart = [surAnteau?.ecart ? "Anteau" : null, surEssai.ecart && jugeSurEssai(v, surEssai) ? "essai" : null].filter((x) => x !== null);
    if (enEcart.length > 0) ecarts += 1;
    const ref = surAnteau ?? surEssai;
    mesures.push({ ...mesuresDe(theme, v, ref), ecart: enEcart.length > 0 });
    console.log(
      `  ${v.cle.padEnd(36)}  ${(surAnteau ? format(surAnteau) : "-").padStart(12)}  ${format(surEssai).padStart(12)}  ${fourchette(ref).padEnd(14)}${enEcart.length > 0 ? `  écart (${enEcart.join(", ")})` : ""}`,
    );
    const details = [...new Set([surAnteau?.detail, surEssai.detail].filter((d): d is string => d !== undefined).flatMap((d) => d.split(", ")))].sort();
    if (enEcart.length > 0) console.log(`      ${v.libelle}${details.length > 0 ? ` : ${details.join(", ")}` : ""}`);
  }
  console.log("");
}
const duree = (p: Passage): number => Object.values(p.chrono ?? {}).reduce((a, b) => a + b, 0);
if (anteau[0] && allies[0]) console.log(`Alliances vivantes : ${(100 * (duree(allies[0]) / duree(anteau[0]) - 1)).toFixed(1)} % de temps en plus (une mesure, à quelques % près).\n`);
if (anteau[0] && decides[0]) console.log(`Personnes qui décident : ${(100 * (duree(decides[0]) / duree(anteau[0]) - 1)).toFixed(1)} % de temps en plus (une mesure, à quelques % près).\n`);
const premier = anteau[0] ?? essais[0];
if (premier) {
  const titre = anteau.length > 0 ? `Banc de cohérence, ${anteau.length} graine(s) d'Anteau, ${annees} ans` : `Banc de cohérence, ${graines} graines du monde d'essai, ${annees} ans`;
  ecrireLeReleve("apercu-coherence", { __v: 1, titre, quand: new Date().toLocaleDateString("fr-FR", { dateStyle: "long" }), courbes: courbesDe(premier), coherence: mesures, temps: tempsDe(premier) }, { sortie, avec });
}
console.log(ecarts === 0 ? "Aucun écart." : `${ecarts} vérification(s) en écart.`);
if (anteau.length === 0) console.log("Sans Anteau, les fourchettes du §12.8 et le budget du §12.9 ne sont pas jugés : donner l'export JSON « Complet » d'Azgaar en premier argument.");
process.exitCode = ecarts === 0 ? 0 : 1;
