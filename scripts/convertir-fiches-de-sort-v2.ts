// V4-55 : passe en version 2 (ADR 0152) les fiches de sort écrites en base
// hors de l'import SRD, que l'import ne réécrit pas :
//   1. les blocs `spell_casting` et `effects` des fiches de sort des rulesets
//      non officiels (règles personnelles « DnD 2024 », variantes) ;
//   2. les surcharges de variante qui portent ces blocs : `add_block` et
//      `replace_block` (payload.data), `add_entry` et `replace_entry`
//      (payload.blocks : fiches maison, versions maison).
// Une surcharge `patch_block` sur ces blocs n'est pas convertible sans la
// fiche qu'elle corrige : elle est listée, jamais touchée.
// Les rulesets officiels ne sont jamais modifiés (règle 18) : l'import SRD
// les réécrit lui-même (`npx tsx scripts/ingest-srd.ts --only=Spells`).
// Aucun texte de règle dans ce fichier ni dans sa sortie (noms de clés seuls).
//
// Consommation (docs/QUOTAS.md) : une lecture des rulesets, une des fiches de
// sort par lot de 200, une des blocs par lot, une des surcharges ; avec
// --write, une écriture par bloc ou surcharge convertie (une centaine au plus
// aujourd'hui). Relançable : ce qui est déjà en v2 n'est pas réécrit.
//
// À blanc par défaut (chaque conversion listée) ; `--write` écrit.
// Lancement : npx tsx --env-file=.env.local scripts/convertir-fiches-de-sort-v2.ts [--write]

import { createClient } from "@supabase/supabase-js";
import { upgradeSpellBlockList } from "../src/core/rules/spellForm";

const BLOCS_DE_SORT = ["spell_casting", "effects"];

type Bloc = { block_type: string; data: unknown };
const estObjet = (v: unknown): v is Record<string, unknown> => v !== null && typeof v === "object" && !Array.isArray(v);

async function main() {
  const ecrire = process.argv.includes("--write");
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const cle = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !cle) throw new Error("NEXT_PUBLIC_SUPABASE_URL et SUPABASE_SERVICE_ROLE_KEY doivent être définies.");
  const supabase = createClient(url, cle, { auth: { persistSession: false } });
  const illisibles: string[] = [];
  let convertis = 0;

  // 1. Les fiches de sort des rulesets non officiels.
  const { data: rulesets, error: e0 } = await supabase.from("rulesets").select("id, name").eq("is_official_base", false);
  if (e0) throw new Error(e0.message);
  for (const rs of rulesets ?? []) {
    const { data: sorts, error: e1 } = await supabase.from("ruleset_entries").select("id, entry_key").eq("ruleset_id", rs.id).eq("entry_type", "spell").order("id");
    if (e1) throw new Error(e1.message);
    let n = 0;
    for (let i = 0; i < (sorts ?? []).length; i += 200) {
      const lot = sorts!.slice(i, i + 200);
      const { data: lignes, error: e2 } = await supabase
        .from("ruleset_entry_blocks")
        .select("id, entry_id, block_type, schema_version, data")
        .in("entry_id", lot.map((s) => s.id));
      if (e2) throw new Error(e2.message);
      for (const sort of lot) {
        const siens = (lignes ?? []).filter((l) => l.entry_id === sort.id);
        const r = upgradeSpellBlockList(siens);
        for (const err of r.errors) illisibles.push(`${rs.name} / ${sort.entry_key} : ${err}`);
        for (const [k, ligne] of r.blocks.entries()) {
          const avant = siens[k]!;
          const aVersionner = BLOCS_DE_SORT.includes(ligne.block_type) && (ligne !== avant || avant.schema_version !== 2) && !r.errors.some((e) => e.startsWith(ligne.block_type));
          if (!aVersionner) continue;
          n++;
          console.log(`  ${rs.name} / ${sort.entry_key} : ${ligne.block_type} → v2`);
          if (ecrire) {
            const { error: e3 } = await supabase.from("ruleset_entry_blocks").update({ data: ligne.data, schema_version: 2 }).eq("id", avant.id);
            if (e3) throw new Error(`${sort.entry_key} : ${e3.message}`);
          }
        }
      }
    }
    if (n > 0) console.log(`${rs.name} : ${n} bloc(s) ${ecrire ? "converti(s)" : "à convertir"}.\n`);
    convertis += n;
  }

  // 2. Les surcharges de variante.
  const { data: surcharges, error: e4 } = await supabase.from("ruleset_overrides").select("id, ruleset_id, entry_key, block_type, action, payload");
  if (e4) throw new Error(e4.message);
  for (const o of surcharges ?? []) {
    const nom = `surcharge ${o.action} ${o.entry_key}${o.block_type ? ` / ${o.block_type}` : ""}`;
    let payload: unknown = null;
    if ((o.action === "add_block" || o.action === "replace_block") && BLOCS_DE_SORT.includes(o.block_type ?? "") && estObjet(o.payload)) {
      const r = upgradeSpellBlockList([{ block_type: o.block_type!, data: o.payload.data }]);
      if (r.errors.length) illisibles.push(`${nom} : ${r.errors.join(", ")}`);
      if (r.changed) payload = { ...o.payload, data: r.blocks[0]!.data };
    } else if (o.action === "patch_block" && BLOCS_DE_SORT.includes(o.block_type ?? "")) {
      illisibles.push(`${nom} : correctif partiel, à refaire à la main sur la fiche v2`);
    } else if ((o.action === "add_entry" || o.action === "replace_entry") && estObjet(o.payload) && Array.isArray(o.payload.blocks)) {
      const blocs = (o.payload.blocks as unknown[]).filter((b): b is Bloc => estObjet(b) && typeof b.block_type === "string");
      if (!blocs.some((b) => BLOCS_DE_SORT.includes(b.block_type))) continue;
      const r = upgradeSpellBlockList(blocs);
      if (r.errors.length) illisibles.push(`${nom} : ${r.errors.join(", ")}`);
      if (r.changed) payload = { ...o.payload, blocks: r.blocks };
    }
    if (payload === null) continue;
    convertis++;
    console.log(`  ${nom} → v2`);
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
