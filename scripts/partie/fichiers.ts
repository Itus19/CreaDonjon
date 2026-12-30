import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import { pageDuReleve, type Releve } from "./page";

/** V4-262 — Ce que les trois bancs partagent : `--sortie page.html` et `--avec ancien.json`, le reste dans l'ordre. */
export interface OptionsDeReleve {
  sortie?: string;
  avec?: string;
}

export function lireLesOptions(args: readonly string[]): OptionsDeReleve & { positionnels: (string | undefined)[] } {
  const rendu: OptionsDeReleve & { positionnels: (string | undefined)[] } = { positionnels: [] };
  for (let i = 0; i < args.length; i++) {
    const a = args[i]!;
    if (a !== "--sortie" && a !== "--avec") {
      rendu.positionnels.push(a);
      continue;
    }
    const valeur = args[++i];
    if (valeur === undefined) throw new Error(`${a} attend un chemin.`);
    if (a === "--sortie") rendu.sortie = valeur;
    else rendu.avec = valeur;
  }
  return rendu;
}

/** Écrit le relevé et sa page ; avec un relevé d'avant, la page montre l'ancien (A) et le nouveau (B). */
export function ecrireLeReleve(nom: string, releve: Releve, options: OptionsDeReleve): void {
  const page = options.sortie ?? `node_modules/.cache/${nom}.html`;
  if (!page.endsWith(".html")) throw new Error("--sortie attend un fichier .html.");
  let avant: Releve | null = null;
  if (options.avec) {
    avant = JSON.parse(readFileSync(options.avec, "utf8")) as Releve;
    if (avant.__v !== 1) throw new Error(`${options.avec} n'est pas un relevé de ces bancs.`);
  }
  mkdirSync(dirname(page), { recursive: true });
  const json = page.replace(/\.html$/, ".json");
  writeFileSync(json, JSON.stringify(releve));
  writeFileSync(page, pageDuReleve(avant ? [avant, releve] : [releve]));
  console.log(`\nPage à ouvrir : ${page}\nRelevé à garder pour comparer : ${json}\n`);
}
