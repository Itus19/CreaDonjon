// V4-58 : un lignage est une fiche à part, sous son espèce. Les personnages qui
// avaient choisi leur lignage dans le choix d'un trait d'espèce
// (`gnomish-lineage.lineage = rock-gnome`) prennent pour espèce la fiche de
// lignage (`gnomish-lineage-rock-gnome`) ; la caractéristique d'incantation
// de ses sorts change de clé avec elle (`<fiche>.ability`).
// La réécriture est celle de `convertirLignage` (src/core/rules/lignages.ts,
// testée) ; ce script ne fait que lire et écrire.
// À lancer APRÈS l'import SRD de V4-58 (les fiches de lignage portent alors
// leurs sorts et leur caractéristique).
//
// Consommation (docs/QUOTAS.md) : une lecture des blocs `character` (62
// aujourd'hui) ; avec --write, une écriture par personnage converti (3
// attendus), avec la garde de version des blocs. Relançable : un personnage
// déjà converti est sauté.
//
// À blanc par défaut ; `--write` écrit.
// Lancement : npx tsx --env-file=.env.local scripts/convertir-lignages-v4-58.ts [--write]

import { createClient } from "@supabase/supabase-js";
import { convertirLignage } from "../src/core/rules/lignages";

async function main() {
  const ecrire = process.argv.includes("--write");
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const cle = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !cle) throw new Error("NEXT_PUBLIC_SUPABASE_URL et SUPABASE_SERVICE_ROLE_KEY doivent être définies.");
  const supabase = createClient(url, cle, { auth: { persistSession: false } });

  const { data: blocs, error } = await supabase.from("blocks").select("id, entity_id, version, data").eq("block_type", "character");
  if (error) throw new Error(error.message);
  let convertis = 0;
  const refus: string[] = [];
  for (const b of blocs ?? []) {
    const r = convertirLignage(b.data);
    if (r.kind === "inchange") continue;
    if (r.kind === "refus") {
      refus.push(`${b.entity_id} : ${r.raison}`);
      continue;
    }
    console.log(`${b.entity_id} : ${r.avant ?? "(aucune)"} -> ${r.apres}`);
    convertis++;
    if (!ecrire) continue;
    const { data: ecrit, error: e2 } = await supabase
      .from("blocks")
      .update({ data: r.data, version: b.version + 1 })
      .eq("id", b.id)
      .eq("version", b.version)
      .select("id")
      .maybeSingle();
    if (e2) throw new Error(e2.message);
    if (!ecrit) refus.push(`${b.entity_id} : modifié pendant la conversion, à relancer`);
  }
  console.log(`${blocs?.length ?? 0} personnages lus, ${convertis} ${ecrire ? "convertis" : "à convertir"}, ${refus.length} refus.`);
  for (const r of refus) console.log(`  refus : ${r}`);
}

main().catch((e: unknown) => {
  console.error(e);
  process.exit(1);
});
