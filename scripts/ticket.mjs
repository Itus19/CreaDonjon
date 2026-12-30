/**
 * V3.2-149 — affiche UN ticket du backlog, et rien d'autre.
 *
 * Usage : `npm run ticket -- V3.2-147` (ou V4-5, V3.1-225, V3-A4).
 *
 * Pourquoi : lire tout un fichier de partie (V3.1, V3) pour un seul ticket coûte
 * jusqu'à ~12 000 jetons (docs/audit/2026-12-05-consommation-tokens.md).
 * Le script cherche le titre `### … <numéro> —` dans les dossiers de
 * backlog actifs et imprime jusqu'au titre suivant de même niveau ou plus haut.
 * Sort en erreur (code 1) si le numéro est absent ou mal formé.
 */
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";

const DOSSIERS = ["docs/backlog-v6", "docs/backlog-v5", "docs/backlog-v4", "docs/backlog-v3.2", "docs/backlog-v3.1", "docs/backlog-v3"];

const numero = process.argv[2];
if (!numero || !/^(V3(\.\d)?-[A-Z]?\d+|V[456]-\d+)$/.test(numero)) {
  console.error("Usage : npm run ticket -- V3.2-147");
  process.exit(1);
}

// Le numéro doit être suivi d'un tiret long : « V3.2-14 » ne prend pas « V3.2-147 ».
const echappe = numero.replace(/\./g, "\\.");
const titre = new RegExp(`^(#{1,4}) .*\\b${echappe} —`);

// V3.2 range un fichier par ticket dans un dossier par thème (V3.2-156) ;
// V3.1 et V3 gardent un fichier par partie. On parcourt donc les sous-dossiers.
function fichiersMd(dossier) {
  return readdirSync(dossier)
    .sort()
    .flatMap((nom) => {
      const chemin = join(dossier, nom);
      if (statSync(chemin).isDirectory()) return fichiersMd(chemin);
      return nom.endsWith(".md") ? [chemin] : [];
    });
}

for (const dossier of DOSSIERS) {
  for (const chemin of fichiersMd(dossier)) {
    const lignes = readFileSync(chemin, "utf8").split("\n");
    const debut = lignes.findIndex((l) => titre.test(l));
    if (debut === -1) continue;
    const niveau = titre.exec(lignes[debut])[1].length;
    let fin = lignes.length;
    for (let i = debut + 1; i < lignes.length; i++) {
      const m = /^(#{1,6}) /.exec(lignes[i]);
      if (m && m[1].length <= niveau) {
        fin = i;
        break;
      }
    }
    console.log(`${chemin}:${debut + 1}\n`);
    const corps = lignes.slice(debut, fin);
    // Le séparateur « --- » qui suit le ticket n'en fait pas partie.
    while (corps.length && /^(---)?\s*$/.test(corps[corps.length - 1])) corps.pop();
    console.log(corps.join("\n"));
    process.exit(0);
  }
}

console.error(`Ticket ${numero} introuvable dans ${DOSSIERS.join(", ")}.`);
process.exit(1);
