// V4-57 : remet dans la forme de V4-57 (ADR 0155) les sous-classes écrites en
// base hors de l'import SRD, que l'import ne réécrit pas (règles personnelles
// « DnD 2024 », sous-classes maison des variantes) :
//   1. chaque aptitude encore écrite dans la sous-classe (bloc
//      `subclass_features` v1 : nom, niveau, texte, sorts) devient une fiche
//      `feature` de clé `<sous-classe>-<identifiant du nom>`, avec son texte
//      (`description`) et ses sorts toujours préparés (`granted_spells`) ;
//   2. le bloc `subclass_features` de la sous-classe passe en v2 : des renvois
//      `{feature, level}` vers ces fiches.
// Une aptitude qui existe déjà sous cette clé (fiche ou fiche maison posée en
// surcharge, comme celles de l'Arnaqueur arcanique) est citée telle quelle,
// jamais recréée : ses briques restent.
// La fabrique est celle de l'import personnel (`buildPersonalSubclass`) : une
// sous-classe convertie ici est identique à une sous-classe réimportée.
// Les rulesets officiels ne sont jamais modifiés (règle 18) : l'import SRD les
// réécrit (`npx tsx scripts/ingest-srd.ts --only=Classes,Subclasses,Features`).
// Aucun texte de règle dans ce fichier ni dans sa sortie (clés seules).
//
// Consommation (docs/QUOTAS.md) : une lecture des rulesets, puis par ruleset
// qui a des sous-classes : une des sous-classes, une de leurs blocs, une des
// clés de fiches, une des surcharges ; avec --write, un appel
// `import_srd_entries` par lot de 50 fiches (184 aptitudes aujourd'hui, donc 4)
// et une écriture par bloc converti (36). Relançable : un bloc déjà en v2 est
// sauté, une fiche déjà là n'est pas recréée.
//
// À blanc par défaut (chaque conversion listée) ; `--write` écrit.
// Lancement : npx tsx --env-file=.env.local scripts/convertir-sous-classes-v4-57.ts [--write]

import { createClient } from "@supabase/supabase-js";
import { buildPersonalSubclass, type PersonalEntry } from "../src/core/rules/personalRulesImport";
import { zSubclassFeaturesBlockData } from "../src/core/schemas/rule-blocks";

const LOT = 50;
const estObjet = (v: unknown): v is Record<string, unknown> => v !== null && typeof v === "object" && !Array.isArray(v);

async function main() {
  const ecrire = process.argv.includes("--write");
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const cle = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !cle) throw new Error("NEXT_PUBLIC_SUPABASE_URL et SUPABASE_SERVICE_ROLE_KEY doivent être définies.");
  const supabase = createClient(url, cle, { auth: { persistSession: false } });
  const illisibles: string[] = [];
  let blocsConvertis = 0;
  let fichesCreees = 0;
  let fichesReprises = 0;

  const { data: rulesets, error: e0 } = await supabase.from("rulesets").select("id, name").eq("is_official_base", false);
  if (e0) throw new Error(e0.message);
  for (const rs of rulesets ?? []) {
    const { data: sousClasses, error: e1 } = await supabase
      .from("ruleset_entries")
      .select("id, entry_key, source_raw")
      .eq("ruleset_id", rs.id)
      .eq("entry_type", "subclass");
    if (e1) throw new Error(e1.message);
    if (!sousClasses?.length) continue;

    const { data: blocs, error: e2 } = await supabase
      .from("ruleset_entry_blocks")
      .select("id, entry_id, schema_version, data")
      .eq("block_type", "subclass_features")
      .in("entry_id", sousClasses.map((s) => s.id));
    if (e2) throw new Error(e2.message);

    // Les clés déjà prises dans ce ruleset : fiches importées et fiches maison en surcharge.
    const { data: fiches, error: e3 } = await supabase.from("ruleset_entries").select("entry_key").eq("ruleset_id", rs.id);
    if (e3) throw new Error(e3.message);
    const { data: surcharges, error: e4 } = await supabase
      .from("ruleset_overrides")
      .select("entry_key")
      .eq("ruleset_id", rs.id)
      .eq("action", "add_entry");
    if (e4) throw new Error(e4.message);
    const prises = new Set([...(fiches ?? []).map((f) => f.entry_key), ...(surcharges ?? []).map((o) => o.entry_key)]);

    const aCreer: PersonalEntry[] = [];
    const aReecrire: { id: string; key: string; data: unknown }[] = [];
    for (const sc of sousClasses) {
      const bloc = (blocs ?? []).find((b) => b.entry_id === sc.id);
      if (!bloc) continue;
      if (zSubclassFeaturesBlockData.safeParse(bloc.data).success) continue; // déjà en v2
      const v1 = estObjet(bloc.data) && Array.isArray(bloc.data.features) ? bloc.data.features : null;
      if (!v1 || !estObjet(sc.source_raw)) {
        illisibles.push(`${rs.name} / ${sc.entry_key} : ni aptitudes v1 ni fiche brute lisibles`);
        continue;
      }
      try {
        // Le bloc en base fait foi (il a pu être retouché au formulaire depuis l'import).
        const { entry, features } = buildPersonalSubclass({ ...sc.source_raw, index: sc.entry_key, features: v1 });
        const nouveau = entry.blocks.find((b) => b.block_type === "subclass_features");
        if (!nouveau) throw new Error("bloc d'aptitudes absent après conversion");
        for (const f of features) {
          if (prises.has(f.entry_key)) {
            fichesReprises++;
            console.log(`  ${rs.name} / ${f.entry_key} : déjà là, citée`);
          } else {
            fichesCreees++;
            prises.add(f.entry_key);
            aCreer.push(f);
            console.log(`  ${rs.name} / ${f.entry_key} : + fiche d'aptitude${f.blocks.some((b) => b.block_type === "granted_spells") ? " (sorts toujours préparés)" : ""}`);
          }
        }
        aReecrire.push({ id: bloc.id, key: sc.entry_key, data: nouveau.data });
        console.log(`  ${rs.name} / ${sc.entry_key} : subclass_features → v2 (${features.length} renvoi(s))`);
      } catch (err) {
        illisibles.push(`${rs.name} / ${sc.entry_key} : ${err instanceof Error ? err.message : String(err)}`);
      }
    }

    if (ecrire) {
      // Les fiches d'abord : un renvoi ne pointe jamais dans le vide.
      for (let i = 0; i < aCreer.length; i += LOT) {
        const lot = aCreer.slice(i, i + LOT).map((e) => ({
          entry_key: e.entry_key,
          entry_type: e.entry_type,
          ai_digest: e.ai_digest,
          source_attribution: e.source_attribution,
          source_raw: e.source_raw,
          blocks: e.blocks,
          refs: e.refs,
        }));
        const { error } = await supabase.rpc("import_srd_entries", { p_ruleset_id: rs.id, p_entries: lot });
        if (error) throw new Error(`${rs.name}, lot ${i / LOT + 1} : ${error.message}`);
      }
      for (const r of aReecrire) {
        const { error } = await supabase.from("ruleset_entry_blocks").update({ data: r.data, schema_version: 2 }).eq("id", r.id);
        if (error) throw new Error(`${rs.name} / ${r.key} : ${error.message}`);
      }
    }
    blocsConvertis += aReecrire.length;
  }

  console.log(
    `\n${blocsConvertis} sous-classe(s), ${fichesCreees} fiche(s) d'aptitude ${ecrire ? "écrite(s)" : "à écrire"}, ${fichesReprises} déjà là.`
  );
  if (illisibles.length) {
    console.log(`${illisibles.length} sous-classe(s) non convertible(s), laissée(s) intacte(s) :`);
    for (const x of illisibles) console.log(`  ${x}`);
  }
  if (!ecrire) console.log("\nÀ blanc : rien n'est écrit. Relancer avec --write.");
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
