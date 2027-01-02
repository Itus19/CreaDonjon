// V5-11 (specs/generation-du-monde.md §12.3) — la contrée autour d'une ville, dessinée en caractères, avec ses mesures.
//
// Lit un export « Complet » d'Azgaar (JSON). Aucune base, aucun réseau : coût (QUOTAS) nul.
//
// Lancement : npm run apercu:contree -- <fichier.json> [ville, par son nom ou son identifiant] [côté de la fenêtre en km]
//   npm run apercu:contree -- ~/Téléchargements/Anteau_Full.json Leres 48

import { readFileSync } from "node:fs";
import { zAzgaarExport } from "../src/core/worldgen/azgaar/import";
import { mondeDeLaCarte } from "../src/core/worldgen/azgaar/mondeDeLaCarte";
import { lieuxDuMondeSansHistoire } from "../src/core/worldgen/contree/lieuxDuMonde";
import { mesurerLePays, CIBLES } from "../src/core/worldgen/contree/mesures";
import { indexerLaContree } from "../src/core/worldgen/contree/monde";
import { tirerLaCellule } from "../src/core/worldgen/contree/cellule";
import { placerLesLieux } from "../src/core/worldgen/contree/lieux";
import { cellulesDeLaFenetre, dessiner, fenetreAutour, LEGENDE } from "../src/core/worldgen/contree/fenetre";

const [fichier, nom = "", coteBrut] = process.argv.slice(2);
if (!fichier) throw new Error("Indique le fichier JSON exporté d'Azgaar (Exporter en JSON > Complet).");
const cote = coteBrut === undefined ? 48 : Number(coteBrut);
const json: unknown = JSON.parse(readFileSync(fichier, "utf8"));
const { world, geometrie } = mondeDeLaCarte(json, zAzgaarExport.parse(json));
const geo = geometrie && { ...geometrie, sites: geometrie.sites.filter((s) => world.sites.some((w) => w.id === s.id)) };
if (!geo) throw new Error("Cette carte n'a pas de quoi se dessiner.");

const chrono = <T>(quoi: string, f: () => T): T => {
  const t0 = performance.now();
  const r = f();
  console.log(`${quoi} : ${(performance.now() - t0).toFixed(0)} ms`);
  return r;
};
const monde = chrono("Index du monde", () => indexerLaContree(geo, { seed: world.seed, sites: world.sites, links: world.travelLinks ?? world.links }));
const ville = [...monde.villes.values()].find((v) => v.id === nom || v.name.toLowerCase() === nom.toLowerCase()) ?? [...monde.villes.values()].reduce((a, b) => (b.population > a.population ? b : a));
const fenetre = fenetreAutour(ville, cote);
const numeros = cellulesDeLaFenetre(monde, fenetre);
const poses = chrono("Lieux", () => placerLesLieux(monde, lieuxDuMondeSansHistoire(world).filter((l) => "siteId" in l.ancre && Math.hypot(monde.villes.get(l.ancre.siteId)!.x - ville.x, monde.villes.get(l.ancre.siteId)!.y - ville.y) < 2 * cote)));
const cellules = chrono(`Tirage de ${numeros.length} cellules`, () => numeros.map((c) => tirerLaCellule(monde, c, poses)));

console.log(`\n${ville.name} (${ville.population} âmes), pays de ${monde.pays.get(ville.id)?.length ?? 0} cellules\n`);
console.log(dessiner(fenetre, cellules, [...monde.villes.values()]).join("\n"));
console.log(`\n${LEGENDE}`);
for (const l of cellules.flatMap((c) => c.lieux)) console.log(`  ${l.nom} (${l.genre}) en ${l.i}, ${l.j}`);

const m = mesurerLePays(monde, ville.id);
if (m) {
  console.log(`\nLe pays (${m.regime}) : ${m.ruraux} ruraux`);
  for (const [cle, [min, max]] of Object.entries(CIBLES[m.regime]) as [keyof (typeof CIBLES)["plaine"], readonly [number, number]][]) {
    const v = m[cle];
    console.log(`  ${cle.padEnd(18)} ${v.toFixed(2).padStart(6)}   cible ${min} à ${max} ${v >= min && v <= max ? "" : "  <- manquée"}`);
  }
}
