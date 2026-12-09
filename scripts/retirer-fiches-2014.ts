// V4-69 — Retire du ruleset « SRD 5.2.1 (2024) » les fiches d'aptitude de classe venues de la base 2014.
//
// Pourquoi un script et pas la purge de l'import : `--only` ne purge rien (il écrirait un lot partiel) et
// l'import complet dépasse le délai de la base depuis le conteneur (Monstres). Ce script fait donc la
// suppression à part, une fois, avant `npx tsx scripts/ingest-srd.ts --only=Features,Feats,Classes`.
//
// Règle : toute fiche `feature` dont `source_raw.url` commence par `/api/2014/features/` ET qui a une classe
// part, SAUF les 29 options gardées (voir GARDEES) et les clés que l'import 2024 réécrit lui-même (REECRITES).
// Le tableau fiche par fiche est dans docs/audit/2026-12-09-fiches-2014-triees.md.
//
// Usage : npx tsx scripts/retirer-fiches-2014.ts [--sauvegarde=chemin.json] [--write]
// Sans --write : rien n'est supprimé, le script dit ce qu'il ferait.
import { createClient } from "@supabase/supabase-js";
import { writeFileSync } from "node:fs";

const RULESET_NAME = "SRD 5.2.1 (2024)";

/** Options 2024 existantes dont le texte 2014 reste à réécrire (V4-57) : on les garde. */
const GARDEES = new Set([
  "metamagic-careful-spell", "metamagic-distant-spell", "metamagic-empowered-spell", "metamagic-extended-spell",
  "metamagic-heightened-spell", "metamagic-quickened-spell", "metamagic-subtle-spell", "metamagic-twinned-spell",
  "pact-of-the-blade", "pact-of-the-chain", "pact-of-the-tome",
  "eldritch-invocation-agonizing-blast", "eldritch-invocation-armor-of-shadows", "eldritch-invocation-ascendant-step",
  "eldritch-invocation-devils-sight", "eldritch-invocation-eldritch-spear", "eldritch-invocation-fiendish-vigor",
  "eldritch-invocation-gaze-of-two-minds", "eldritch-invocation-lifedrinker", "eldritch-invocation-mask-of-many-faces",
  "eldritch-invocation-master-of-myriad-forms", "eldritch-invocation-misty-visions", "eldritch-invocation-one-with-shadows",
  "eldritch-invocation-otherworldly-leap", "eldritch-invocation-repelling-blast", "eldritch-invocation-thirsting-blade",
  "eldritch-invocation-visions-of-distant-realms", "eldritch-invocation-whispers-of-the-grave", "eldritch-invocation-witch-sight",
]);

/**
 * Clé occupée à tort par une aptitude 2014 alors que l'import 2024 y écrit le don du même nom
 * (`ability-score-improvement`, que les personnages citent comme don) : on la laisse, l'import la remplace
 * en place et garde ainsi son nom français.
 */
const REECRITES = new Set(["ability-score-improvement"]);

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const cle = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !cle) throw new Error("NEXT_PUBLIC_SUPABASE_URL et SUPABASE_SERVICE_ROLE_KEY doivent être définies.");
const supabase = createClient(url, cle, { auth: { persistSession: false } });

const ecrire = process.argv.includes("--write");
const sauvegarde = process.argv.find((a) => a.startsWith("--sauvegarde="))?.slice("--sauvegarde=".length);

async function main() {
  const { data: rulesets, error: erreurRuleset } = await supabase.from("rulesets").select("id").eq("name", RULESET_NAME);
  if (erreurRuleset || rulesets?.length !== 1) throw new Error(erreurRuleset?.message ?? `ruleset « ${RULESET_NAME} » introuvable ou ambigu`);
  const rulesetId = rulesets[0].id as string;

  const aRetirer: { id: string; entry_key: string; source_raw: unknown }[] = [];
  for (let page = 0; ; page++) {
    const { data, error } = await supabase
      .from("ruleset_entries")
      .select("id,entry_key,source_raw")
      .eq("ruleset_id", rulesetId)
      .eq("entry_type", "feature")
      .range(page * 500, page * 500 + 499);
    if (error) throw new Error(error.message);
    for (const e of data) {
      const brut = e.source_raw as { url?: unknown; class?: unknown } | null;
      const edition2014 = typeof brut?.url === "string" && brut.url.startsWith("/api/2014/features/");
      if (!edition2014 || !brut?.class) continue; // seulement les aptitudes de classe 2014
      if (GARDEES.has(e.entry_key) || REECRITES.has(e.entry_key)) continue;
      aRetirer.push(e);
    }
    if (data.length < 500) break;
  }

  console.log(`${aRetirer.length} fiche(s) d'aptitude de classe 2014 à retirer de « ${RULESET_NAME} » (${GARDEES.size} options gardées, ${REECRITES.size} clé réécrite par l'import).`);
  if (!ecrire) {
    console.log("Essai à blanc (aucune suppression). Relancer avec --write pour retirer ; --sauvegarde=fichier.json garde une copie.");
    return;
  }

  if (sauvegarde) {
    // Copie complète (fiches, blocs, traductions) pour pouvoir tout remettre si besoin.
    const ids = aRetirer.map((e) => e.id);
    const copie: Record<string, unknown[]> = { entrees: aRetirer, blocs: [], traductions: [] };
    for (let i = 0; i < ids.length; i += 100) {
      const lot = ids.slice(i, i + 100);
      const { data: blocs, error: e1 } = await supabase.from("ruleset_entry_blocks").select("*").in("entry_id", lot);
      if (e1) throw new Error(e1.message);
      const { data: trad, error: e2 } = await supabase.from("ruleset_entry_translations").select("*").in("entry_id", lot);
      if (e2) throw new Error(e2.message);
      copie.blocs.push(...blocs);
      copie.traductions.push(...trad);
    }
    writeFileSync(sauvegarde, JSON.stringify(copie));
    console.log(`Sauvegarde écrite : ${sauvegarde} (${copie.blocs.length} blocs, ${copie.traductions.length} traductions).`);
  }

  // Une fiche officielle ne se supprime pas en direct (garde de la base) : on passe par la même fonction
  // que la purge de l'import, qui supprime tout ce qui n'est PAS dans la liste de clés à garder.
  const aSupprimer = new Set(aRetirer.map((e) => e.entry_key));
  const aGarder: string[] = [];
  for (let page = 0; ; page++) {
    const { data, error } = await supabase.from("ruleset_entries").select("entry_key").eq("ruleset_id", rulesetId).range(page * 500, page * 500 + 499);
    if (error) throw new Error(error.message);
    for (const e of data) if (!aSupprimer.has(e.entry_key)) aGarder.push(e.entry_key);
    if (data.length < 500) break;
  }
  const { data: supprimees, error } = await supabase.rpc("import_prune_stale_entries", { p_ruleset_id: rulesetId, p_valid_keys: aGarder });
  if (error) throw new Error(`suppression : ${error.message}`);
  if (supprimees !== aRetirer.length) throw new Error(`${supprimees} fiche(s) supprimée(s) au lieu de ${aRetirer.length} : à vérifier`);
  console.log(`${aRetirer.length} fiche(s) retirée(s) (blocs, traductions et renvois suivent en cascade).`);
}

main().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
