// V4-59 : les fiches d'objet magique écrites en base hors de l'import SRD (règles
// personnelles « DnD 2024 », variantes) prennent la forme de V4-59 :
//   - une restriction d'harmonisation que le moteur sait juger (« druide ou
//     rôdeur », « lanceur de sorts ») devient `attunement_by`, lue par le
//     moteur ; le texte d'origine reste dans `attunement_restriction` ;
//   - une fiche qui porte une restriction demande l'harmonisation
//     (`requires_attunement`), ce que l'import n'avait pas toujours posé.
// Les charges et les sorts lancés restent du texte : leur saisie passe par
// l'éditeur de fiche (V4-63) ou la conversion assistée, pas par un script.
// Les rulesets officiels ne sont jamais modifiés (règle 18) : l'import SRD les
// réécrit (`npx tsx scripts/ingest-srd.ts --only=Magic-Items`).
// Aucun texte de règle dans ce fichier ; la sortie liste les clés et le texte
// de restriction déjà en base.
//
// Consommation (docs/QUOTAS.md) : une lecture des rulesets, une des fiches
// `magic_item` par ruleset, une des blocs par lot de 200 ; avec --write, une
// écriture par bloc converti (une quinzaine aujourd'hui). Relançable : un bloc
// déjà converti n'est pas réécrit.
//
// À blanc par défaut ; `--write` écrit.
// Lancement : npx tsx --env-file=.env.local scripts/convertir-objets-v4-59.ts [--write]

import { createClient } from "@supabase/supabase-js";
import { attunementByDuTexteFr, attunementByFromSrd } from "../src/core/rules/objetQuiLance";
import { zItemPropertiesBlockData } from "../src/core/schemas/rule-blocks/blocks";

async function main() {
  const ecrire = process.argv.includes("--write");
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const cle = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !cle) throw new Error("NEXT_PUBLIC_SUPABASE_URL et SUPABASE_SERVICE_ROLE_KEY doivent être définies.");
  const supabase = createClient(url, cle, { auth: { persistSession: false } });
  const illisibles: string[] = [];
  const enTexte: string[] = [];
  let convertis = 0;

  const { data: rulesets, error: e0 } = await supabase.from("rulesets").select("id, name").eq("is_official_base", false);
  if (e0) throw new Error(e0.message);
  for (const rs of rulesets ?? []) {
    const { data: fiches, error: e1 } = await supabase.from("ruleset_entries").select("id, entry_key").eq("ruleset_id", rs.id).eq("entry_type", "magic_item").order("id");
    if (e1) throw new Error(e1.message);
    for (let i = 0; i < (fiches ?? []).length; i += 200) {
      const lot = fiches!.slice(i, i + 200);
      const { data: blocs, error: e2 } = await supabase
        .from("ruleset_entry_blocks")
        .select("id, entry_id, data")
        .eq("block_type", "item_properties")
        .in("entry_id", lot.map((f) => f.id));
      if (e2) throw new Error(e2.message);
      for (const b of blocs ?? []) {
        const cleFiche = lot.find((f) => f.id === b.entry_id)?.entry_key ?? b.entry_id;
        const lu = zItemPropertiesBlockData.safeParse(b.data);
        if (!lu.success) {
          illisibles.push(`${rs.name} / ${cleFiche} : ${lu.error.issues[0]?.message ?? "illisible"}`);
          continue;
        }
        const restriction = lu.data.attunement_restriction;
        if (!restriction) continue;
        const par = lu.data.attunement_by ?? attunementByDuTexteFr(restriction) ?? attunementByFromSrd(restriction);
        const data = { ...lu.data, requires_attunement: true, ...(par ? { attunement_by: par } : {}) };
        if (!par) enTexte.push(`${rs.name} / ${cleFiche} : « ${restriction} »`);
        if (lu.data.requires_attunement === true && (lu.data.attunement_by !== undefined || !par)) continue;
        convertis++;
        console.log(`  ${rs.name} / ${cleFiche} : harmonisation${par ? ` par ${par.spellcaster ? "un lanceur de sorts" : par.classes?.join(", ")}` : ""}`);
        if (!ecrire) continue;
        const { error: e3 } = await supabase.from("ruleset_entry_blocks").update({ data }).eq("id", b.id);
        if (e3) throw new Error(e3.message);
      }
    }
  }
  console.log(`\n${convertis} fiche(s) ${ecrire ? "convertie(s)" : "à convertir"}.`);
  for (const t of enTexte) console.log(`  reste en texte (jugée à la table) : ${t}`);
  for (const t of illisibles) console.log(`  illisible : ${t}`);
}

main().catch((e: unknown) => {
  console.error(e);
  process.exit(1);
});
