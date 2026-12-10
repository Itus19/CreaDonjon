// V4-60 : remet dans la forme de la fiche de créature standard (ADR 0160) les
// créatures écrites en base hors de l'import SRD, que l'import ne réécrit pas
// (fiches personnelles « DnD 2024 » : esprits de convocation, modrons…) :
//   1. `stat_block` passe en version 2 : vitesses typées en mètres ;
//   2. chaque action reçoit son `id` et ses briques (`play`), lues dans son
//      texte français ou anglais (attaque, sauvegarde, zone, recharge,
//      usages, multiattaque) ; ce qui ne se lit pas garde son seul coût ;
//   3. chaque trait reçoit son `id` et son usage borné (« 3/jour »).
// La fonction est celle du noyau (`creatureEnFormeStandard`), testée. Les
// rulesets officiels ne sont jamais modifiés (règle 18) : l'import SRD les
// réécrit (`npx tsx scripts/ingest-srd.ts --only=Monsters`).
// Les surcharges (`ruleset_overrides`) qui portent un bloc de créature sont
// listées, jamais devinées : aucune aujourd'hui.
// Aucun texte de règle dans ce fichier ni dans sa sortie (clés seules).
//
// Consommation (docs/QUOTAS.md) : une lecture des rulesets, puis par ruleset
// personnel : une des créatures, une de leurs blocs, une des surcharges ; avec
// --write, une écriture par bloc converti (11 créatures, une trentaine de
// blocs). Relançable : un bloc déjà dans la forme est sauté.
//
// À blanc par défaut (chaque conversion listée) ; `--write` écrit.
// Lancement : npx tsx --env-file=.env.local scripts/convertir-creatures-v4-60.ts [--write]

import { createClient } from "@supabase/supabase-js";
import { creatureEnFormeStandard } from "../src/core/rules/actionDeCreature";
import { parseBlockData } from "../src/core/schemas/rule-blocks/blocks";

const BLOCS = ["stat_block", "actions", "legendary_actions", "traits"];

async function main() {
  const ecrire = process.argv.includes("--write");
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const cle = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !cle) throw new Error("NEXT_PUBLIC_SUPABASE_URL et SUPABASE_SERVICE_ROLE_KEY doivent être définies.");
  const supabase = createClient(url, cle, { auth: { persistSession: false } });
  let convertis = 0;
  const refus: string[] = [];

  const { data: rulesets, error: e0 } = await supabase.from("rulesets").select("id, name").eq("is_official_base", false);
  if (e0) throw new Error(e0.message);
  for (const rs of rulesets ?? []) {
    const { data: surcharges, error: e3 } = await supabase.from("ruleset_overrides").select("entry_key, action, block_type").eq("ruleset_id", rs.id).in("block_type", BLOCS);
    if (e3) throw new Error(e3.message);
    for (const o of surcharges ?? []) refus.push(`${rs.name} / ${o.entry_key} : surcharge ${o.action} du bloc ${o.block_type}, à revoir à la main`);

    const { data: creatures, error: e1 } = await supabase.from("ruleset_entries").select("id, entry_key").eq("ruleset_id", rs.id).eq("entry_type", "monster");
    if (e1) throw new Error(e1.message);
    if (!creatures?.length) continue;
    const { data: blocs, error: e2 } = await supabase
      .from("ruleset_entry_blocks")
      .select("id, entry_id, block_type, schema_version, data")
      .in("entry_id", creatures.map((c) => c.id))
      .in("block_type", BLOCS);
    if (e2) throw new Error(e2.message);

    for (const c of creatures) {
      const siens = (blocs ?? []).filter((b) => b.entry_id === c.id);
      for (const change of creatureEnFormeStandard(siens)) {
        const ligne = siens[change.index]!;
        // La forme écrite doit passer le schéma courant : sinon la ligne reste intacte et le refus est listé.
        const valide = parseBlockData(ligne.block_type, change.data, change.schema_version);
        if (!valide.ok) {
          refus.push(`${rs.name} / ${c.entry_key} / ${ligne.block_type} : ${valide.reason}`);
          continue;
        }
        const actions = Array.isArray((change.data as { actions?: unknown[] }).actions) ? (change.data as { actions: { play?: { effects?: unknown; multiattack?: unknown } }[] }).actions : [];
        const jouees = actions.filter((a) => a.play?.effects || a.play?.multiattack).length;
        console.log(`  ${rs.name} / ${c.entry_key} / ${ligne.block_type} → v${change.schema_version}${actions.length ? ` (${jouees}/${actions.length} jouée(s))` : ""}`);
        convertis++;
        if (ecrire) {
          const { error } = await supabase.from("ruleset_entry_blocks").update({ data: change.data, schema_version: change.schema_version }).eq("id", ligne.id);
          if (error) throw new Error(`${rs.name} / ${c.entry_key} : ${error.message}`);
        }
      }
    }
  }

  console.log(`\n${convertis} bloc(s) ${ecrire ? "réécrit(s)" : "à réécrire"}.`);
  if (refus.length) {
    console.log(`${refus.length} refus, laissé(s) intact(s) :`);
    for (const x of refus) console.log(`  ${x}`);
  }
  if (!ecrire) console.log("\nÀ blanc : rien n'est écrit. Relancer avec --write.");
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});
