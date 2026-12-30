/**
 * ADR 0196 — avant de publier, demander à la base en ligne si elle a reçu les
 * migrations que cette version attend : la même question que l'app pose à son
 * démarrage, avec les mêmes témoins. À lancer après `npm run construire`.
 */
import { readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";

const POSTE = resolve(import.meta.dirname, "..");
const { verifierLaBase } = await import(pathToFileURL(join(POSTE, "dist/noyau/diagnostic.js")).href);
const { base, portail, temoins } = JSON.parse(readFileSync(join(POSTE, "reglages-du-paquet.json"), "utf8"));
const { etat, manquants } = await verifierLaBase(fetch, base, portail, temoins);

if (etat !== "prete") {
  const quoi = manquants.length > 0 ? `migrations à appliquer : ${[...new Set(manquants.map((t) => t.migration))].join(", ")}` : `réponse : ${etat}`;
  console.log(`::error::La base en ligne n'est pas prête, rien n'est publié (${quoi}).`);
  process.exit(1);
}
console.log(`La base en ligne a les ${temoins.length} derniers témoins.`);
