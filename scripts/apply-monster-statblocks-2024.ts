// V1-D6 : convertit scripts/data/monster-statblocks-2024-en.json (sortie de
// extract-monster-statblocks-en.ts, deja verifiee a la main sur un
// echantillon) vers la forme brute attendue par ingest-srd.ts (meme forme
// que les 3 monstres deja authentiquement 2024 dans data/srd/srd-2024.json
// — voir Aboleth), puis les fusionne dans ce fichier par `index`.
//
// N'ecrit JAMAIS directement en base : `ruleset_entries`/`ruleset_entry_blocks`
// d'un ruleset officiel sont verrouilles par un trigger Postgres
// (docs/SCHEMA.md §9.5), seules les migrations d'import SRD sont autorisees
// a le contourner. Le chemin sanctionne est donc : corriger le fichier
// source JSON, puis rejouer `npm run ingest:srd` (deja idempotent, deja
// verifie en V1-A2).
//
// Lancement : npx tsx scripts/apply-monster-statblocks-2024.ts

import { readFileSync, writeFileSync } from "node:fs";
import { toRawMonster, type ParsedMonster } from "./lib/statblock-en";


/**
 * L'`entry_key` en base est parfois deja desambigue par ingest-srd.ts
 * (suffixe `-monster` quand l'index brut collisionne avec une autre
 * categorie, ex. "druid" classe vs "druid" monstre -> "druid-monster").
 * Ecrire ce suffixe comme `index` brut dans srd-2024.json casse le
 * merge-par-index (`mergeByIndex` compare a l'index NON suffixe de
 * srd-2014.json) : l'entree corrigee s'ajoute alors a cote de la base
 * 2014 au lieu de la remplacer, et ingest-srd.ts desambigue une SECONDE
 * fois en cascade ("druid-monster" -> "druid-monster-monster"), une
 * vraie collision constatee et corrigee ici (V1-D6). Retire le suffixe
 * quand la forme nue existe reellement dans la base 2014.
 */
function rawIndexFor(entryKey: string, baseIndices: Set<string>): string {
  if (entryKey.endsWith("-monster")) {
    const bare = entryKey.slice(0, -"-monster".length);
    if (baseIndices.has(bare)) return bare;
  }
  return entryKey;
}

const ALREADY_AUTHENTIC_2024 = new Set(["aboleth", "adult-black-dragon", "adult-blue-dragon"]);

function main() {
  // Argument optionnel : chemin du fichier source, pour reutiliser ce
  // script sur un lot different sans dupliquer sa logique de fusion (ex.
  // V1-D3b vingtieme passe, nouveaux monstres jamais presents en base plutot
  // que corrections de monstres deja importes en repli 2014).
  const inputPath = process.argv[2] ?? "scripts/data/monster-statblocks-2024-en.json";
  const parsed: ParsedMonster[] = JSON.parse(readFileSync(inputPath, "utf-8"));
  const srd2024 = JSON.parse(readFileSync("data/srd/srd-2024.json", "utf-8"));
  const srd2014 = JSON.parse(readFileSync("data/srd/srd-2014.json", "utf-8"));
  const baseIndices = new Set<string>((srd2014.Monsters ?? []).map((m: Record<string, unknown>) => String(m.index)));

  const existing: Record<string, unknown>[] = srd2024.Monsters ?? [];
  const byIndex = new Map<string, Record<string, unknown>>();
  for (const m of existing) byIndex.set(String(m.index), m);

  let replaced = 0;
  let added = 0;
  let skipped = 0;
  for (const m of parsed) {
    if (ALREADY_AUTHENTIC_2024.has(m.entry_key)) {
      skipped++;
      continue;
    }
    const index = rawIndexFor(m.entry_key, baseIndices);
    const raw = toRawMonster(m, index);
    if (byIndex.has(index)) replaced++;
    else added++;
    byIndex.set(index, raw);
  }

  srd2024.Monsters = [...byIndex.values()];
  writeFileSync("data/srd/srd-2024.json", JSON.stringify(srd2024, null, 2) + "\n", "utf-8");

  console.log(`Monsters dans data/srd/srd-2024.json : ${existing.length} -> ${srd2024.Monsters.length}`);
  console.log(`${replaced} remplaces (etaient en repli 2014), ${added} ajoutes, ${skipped} ecartes (deja authentiquement 2024).`);
  console.log("\nRelancer `npm run ingest:srd` pour appliquer en base.");
}

main();
