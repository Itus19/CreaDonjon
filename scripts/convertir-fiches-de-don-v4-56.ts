// V4-56 : remet dans la forme de V4-56 les fiches de don écrites en base hors
// de l'import SRD, que l'import ne réécrit pas :
//   1. les fiches `feature` des rulesets non officiels (règles personnelles
//      « DnD 2024 », variantes) : `prerequisites` v1 → v2, bloc `feat` ajouté
//      d'après `source_raw.type`, hausse de caractéristique du Manuel saisi
//      (`source_raw.ability_increase`) ajoutée en bloc `choices` ;
//   2. les surcharges de variante : `add_block` et `replace_block` sur
//      `prerequisites` (payload.data), `add_entry` et `replace_entry`
//      (payload.blocks : fiches maison, versions maison).
// Une surcharge `patch_block` sur `prerequisites` n'est pas convertible sans
// la fiche qu'elle corrige : elle est listée, jamais touchée.
// Les rulesets officiels ne sont jamais modifiés (règle 18) : l'import SRD les
// réécrit (`npx tsx scripts/ingest-srd.ts --only=Feats,Conditions`).
// Aucun texte de règle dans ce fichier ni dans sa sortie (noms de clés seuls).
//
// Consommation (docs/QUOTAS.md) : une lecture des rulesets, une des fiches
// `feature` par ruleset, une des blocs par lot de 200, une des surcharges ;
// avec --write, une écriture par bloc converti ou ajouté (une centaine au plus
// aujourd'hui : 58 dons personnels). Relançable : ce qui est déjà converti
// n'est pas réécrit.
//
// À blanc par défaut (chaque conversion listée) ; `--write` écrit.
// Lancement : npx tsx --env-file=.env.local scripts/convertir-fiches-de-don-v4-56.ts [--write]

import { createClient } from "@supabase/supabase-js";
import { upgradeFeatBlockList, upgradeFeatEntry, type FeatRow } from "../src/core/rules/featForm";
import { prerequisitesV1ToV2 } from "../src/core/schemas/rule-blocks/featBlocks";

const estObjet = (v: unknown): v is Record<string, unknown> => v !== null && typeof v === "object" && !Array.isArray(v);

async function main() {
  const ecrire = process.argv.includes("--write");
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const cle = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !cle) throw new Error("NEXT_PUBLIC_SUPABASE_URL et SUPABASE_SERVICE_ROLE_KEY doivent être définies.");
  const supabase = createClient(url, cle, { auth: { persistSession: false } });
  const illisibles: string[] = [];
  let convertis = 0;

  // 1. Les fiches `feature` des rulesets non officiels.
  const { data: rulesets, error: e0 } = await supabase.from("rulesets").select("id, name").eq("is_official_base", false);
  if (e0) throw new Error(e0.message);
  for (const rs of rulesets ?? []) {
    const { data: fiches, error: e1 } = await supabase.from("ruleset_entries").select("id, entry_key, source_raw").eq("ruleset_id", rs.id).eq("entry_type", "feature").order("id");
    if (e1) throw new Error(e1.message);
    let n = 0;
    for (let i = 0; i < (fiches ?? []).length; i += 200) {
      const lot = fiches!.slice(i, i + 200);
      const { data: lignes, error: e2 } = await supabase
        .from("ruleset_entry_blocks")
        .select("id, entry_id, block_type, schema_version, data")
        .in("entry_id", lot.map((f) => f.id));
      if (e2) throw new Error(e2.message);
      for (const fiche of lot) {
        const siens = (lignes ?? []).filter((l) => l.entry_id === fiche.id);
        const r = upgradeFeatEntry(fiche.source_raw, siens as FeatRow[]);
        for (const err of r.errors) illisibles.push(`${rs.name} / ${fiche.entry_key} : ${err}`);
        for (const u of r.updates) {
          n++;
          console.log(`  ${rs.name} / ${fiche.entry_key} : ${siens[u.index]!.block_type} → v${u.schema_version}`);
          if (ecrire) {
            const { error } = await supabase.from("ruleset_entry_blocks").update({ data: u.data, schema_version: u.schema_version }).eq("id", siens[u.index]!.id);
            if (error) throw new Error(`${fiche.entry_key} : ${error.message}`);
          }
        }
        for (const ins of r.inserts) {
          n++;
          console.log(`  ${rs.name} / ${fiche.entry_key} : + ${ins.block_type}`);
          if (ecrire) {
            const { error } = await supabase.from("ruleset_entry_blocks").insert({
              entry_id: fiche.id,
              block_type: ins.block_type,
              schema_version: 1,
              display: { label: ins.label, layout: ins.layout },
              data: ins.data,
              display_order: ins.display_order,
            });
            if (error) throw new Error(`${fiche.entry_key} : ${error.message}`);
          }
        }
      }
    }
    if (n > 0) console.log(`${rs.name} : ${n} bloc(s) ${ecrire ? "écrit(s)" : "à écrire"}.\n`);
    convertis += n;
  }

  // 2. Les surcharges de variante.
  const { data: surcharges, error: e4 } = await supabase.from("ruleset_overrides").select("id, entry_key, block_type, action, payload");
  if (e4) throw new Error(e4.message);
  for (const o of surcharges ?? []) {
    const nom = `surcharge ${o.action} ${o.entry_key}${o.block_type ? ` / ${o.block_type}` : ""}`;
    let payload: unknown = null;
    if ((o.action === "add_block" || o.action === "replace_block") && o.block_type === "prerequisites" && estObjet(o.payload)) {
      if (estObjet(o.payload.data) && Array.isArray(o.payload.data.all)) continue;
      try {
        payload = { ...o.payload, data: prerequisitesV1ToV2(o.payload.data) };
      } catch (err) {
        illisibles.push(`${nom} : ${err instanceof Error ? err.message : String(err)}`);
      }
    } else if (o.action === "patch_block" && o.block_type === "prerequisites") {
      illisibles.push(`${nom} : correctif partiel, à refaire à la main sur la fiche v2`);
    } else if ((o.action === "add_entry" || o.action === "replace_entry") && estObjet(o.payload) && Array.isArray(o.payload.blocks)) {
      const blocs = (o.payload.blocks as unknown[]).filter((b): b is FeatRow => estObjet(b) && typeof b.block_type === "string");
      const r = upgradeFeatBlockList(o.payload.source_raw ?? null, blocs);
      if (r.errors.length) illisibles.push(`${nom} : ${r.errors.join(", ")}`);
      if (r.blocks) payload = { ...o.payload, blocks: r.blocks };
    }
    if (payload === null) continue;
    convertis++;
    console.log(`  ${nom} → forme V4-56`);
    if (ecrire) {
      const { error: e5 } = await supabase.from("ruleset_overrides").update({ payload }).eq("id", o.id);
      if (e5) throw new Error(`${nom} : ${e5.message}`);
    }
  }

  console.log(`\n${convertis} conversion(s) ${ecrire ? "écrite(s)" : "à écrire"}.`);
  if (illisibles.length) {
    console.log(`${illisibles.length} élément(s) non convertible(s), laissé(s) intact(s) :`);
    for (const x of illisibles) console.log(`  ${x}`);
  }
  if (!ecrire) console.log("\nÀ blanc : rien n'est écrit. Relancer avec --write.");
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
