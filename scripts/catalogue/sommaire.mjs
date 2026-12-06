/**
 * V3.2-153 — lire une planche du catalogue par section.
 *
 * Les planches (`docs/catalogue/*.dc.html`) pèsent 20 à 345 Ko : lues en entier,
 * elles coûtent 40 000 à 150 000 jetons à un sous-agent (docs/DELEGATIONS.md).
 *
 *   node scripts/catalogue/sommaire.mjs
 *     réécrit docs/catalogue/SOMMAIRE.md : pour chaque planche, ses sections
 *     (identifiant, titre, composant, taille).
 *   node scripts/catalogue/sommaire.mjs Solo jauges
 *     affiche la seule section `jauges` de Solo.dc.html, avec ses numéros de ligne.
 *
 * Une section va de `<section id="…">` à la balise `</section>` qui la ferme
 * (les sections imbriquées sont comptées).
 */
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const DOSSIER = "docs/catalogue";

function sections(lignes) {
  const trouvees = [];
  for (let i = 0; i < lignes.length; i++) {
    const m = /<section id="([^"]+)"/.exec(lignes[i]);
    if (!m) continue;
    let profondeur = 0;
    let fin = i;
    for (let j = i; j < lignes.length; j++) {
      profondeur += (lignes[j].match(/<section[\s>]/g) ?? []).length;
      profondeur -= (lignes[j].match(/<\/section>/g) ?? []).length;
      if (profondeur <= 0) {
        fin = j;
        break;
      }
    }
    const bloc = lignes.slice(i, fin + 1).join("\n");
    const texte = (re) => (re.exec(bloc)?.[1] ?? "").replace(/<[^>]+>/g, "").trim();
    trouvees.push({
      id: m[1],
      debut: i + 1,
      fin: fin + 1,
      titre: texte(/<h2[^>]*>([\s\S]*?)<\/h2>/),
      composant: texte(/<h2[\s\S]*?<\/h2>\s*<span[^>]*>([\s\S]*?)<\/span>/),
      ko: Math.round(Buffer.byteLength(bloc) / 1024),
    });
  }
  return trouvees;
}

const planches = readdirSync(DOSSIER)
  .filter((n) => n.endsWith(".dc.html"))
  .sort();

const [planche, id] = process.argv.slice(2);

if (planche) {
  const nom = planche.endsWith(".dc.html") ? planche : `${planche}.dc.html`;
  if (!planches.includes(nom)) {
    console.error(`Planche inconnue : ${nom}. Planches : ${planches.join(", ")}`);
    process.exit(1);
  }
  const lignes = readFileSync(join(DOSSIER, nom), "utf8").split("\n");
  const s = sections(lignes).find((x) => x.id === id);
  if (!s) {
    console.error(`Section « ${id ?? ""} » introuvable dans ${nom}. Voir docs/catalogue/SOMMAIRE.md.`);
    process.exit(1);
  }
  console.log(`${join(DOSSIER, nom)}:${s.debut}-${s.fin}\n`);
  console.log(lignes.slice(s.debut - 1, s.fin).join("\n"));
  process.exit(0);
}

const sortie = [
  "# Sommaire des planches du catalogue",
  "",
  "Généré par `node scripts/catalogue/sommaire.mjs` (V3.2-153) : **ne pas éditer à la main**, relancer le script après avoir ajouté, renommé ou supprimé une section.",
  "",
  "**Lire une section, jamais une planche entière** : `npm run catalogue:section -- <Planche> <identifiant>` l'affiche seule, avec ses numéros de ligne ; on la modifie ensuite à ces lignes.",
  "",
];
for (const nom of planches) {
  const contenu = readFileSync(join(DOSSIER, nom), "utf8");
  const liste = sections(contenu.split("\n"));
  sortie.push(`## ${nom} (${Math.round(Buffer.byteLength(contenu) / 1024)} Ko, ${liste.length} sections)`, "");
  if (liste.length === 0) {
    sortie.push("Aucune section `<section id>`.", "");
    continue;
  }
  sortie.push("| Identifiant | Titre | Composant | Ko |", "|---|---|---|---|");
  for (const s of liste) {
    const cellule = (t) => t.replace(/\|/g, "\\|").replace(/\s+/g, " ");
    sortie.push(`| \`${s.id}\` | ${cellule(s.titre)} | ${cellule(s.composant)} | ${s.ko} |`);
  }
  sortie.push("");
}
writeFileSync(join(DOSSIER, "SOMMAIRE.md"), sortie.join("\n"));
console.log(`docs/catalogue/SOMMAIRE.md : ${planches.length} planches.`);
