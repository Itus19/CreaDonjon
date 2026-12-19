// V4-53 — Import des règles personnelles (contenu des livres de l'auteur,
// hors SRD) dans un ruleset `personal_reference`.
//
// Ce script ne contient AUCUNE règle : il lit les fichiers JSON d'un dossier
// hors de Git (par défaut `data/personnel/`, ignoré par .gitignore,
// specs/ruleset-personnel.md §3.4) et les écrit dans le ruleset désigné. La
// forme des fiches vient du noyau (`src/core/rules/personalRulesImport.ts`).
//
// Lancement (simulation par défaut, rien n'est écrit) :
//   npx tsx --env-file=.env.local scripts/importer-regles-personnelles.ts --ruleset=<uuid>
//   npx tsx --env-file=.env.local scripts/importer-regles-personnelles.ts --ruleset=<uuid> --dossier=/chemin/vers/regles --write
// Options :
//   --dossier=<chemin>     dossier des fichiers JSON (défaut : data/personnel)
//   --write                écrit vraiment
//   --remplacer=k1,k2      fiches maison (saisies à la main dans la variante) que l'import remplace ;
//                          leurs briques jouables que l'import n'écrit pas restent
//   --rendre-personnel     passe la variante en `personal_reference` (irréversible) et révoque ses liens de partage
//
// V4-197 — Un fichier `mecanique-*.json` du dossier ne porte pas de fiches mais
// leurs briques jouables, par clé de fiche (même forme que les fichiers de
// briques du SRD) : elles sont posées sur les fiches du lot (`appliquerMecanique`)
// avant l'écriture. Une brique mal écrite arrête tout ; une clé sans fiche est listée.
//
// Écriture : `import_srd_entries` (service, migration 20260730180001), la même
// fonction que l'import du SRD : upsert par `entry_key`, blocs remplacés en
// entier, donc idempotent. Ici elle écrit une VARIANTE, jamais un ruleset
// officiel : le script refuse une cible officielle (règle 18). Il ne purge
// rien : une fiche absente des fichiers reste en base.
//
// Consommation (docs/QUOTAS.md) : lecture d'environ 5 pages de la base
// officielle et de la variante, puis une écriture par lot de 20 fiches
// (environ 13 appels pour 250 fiches), et quelques comptages. Moins de 30
// requêtes en tout, aucune boucle.

import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, resolve } from "node:path";
import { createClient } from "@supabase/supabase-js";
import {
  appliquerMecanique,
  disambiguateKeys,
  duplicateKeys,
  findConflicts,
  PERSONAL_FAMILIES,
  referencedRuleKeys,
  transformPersonalFile,
  type ExistingEntry,
  type IncompleteEntry,
  type PersonalEntry,
  type PersonalFamily,
  type RejectedRecord,
} from "../src/core/rules/personalRulesImport";

const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL;
const SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!SUPABASE_URL || !SERVICE_ROLE_KEY) {
  throw new Error("NEXT_PUBLIC_SUPABASE_URL et SUPABASE_SERVICE_ROLE_KEY doivent être définies (voir .env.local).");
}
const supabase = createClient(SUPABASE_URL, SERVICE_ROLE_KEY, { auth: { persistSession: false } });

function arg(name: string): string | undefined {
  const found = process.argv.find((a) => a.startsWith(`--${name}=`));
  return found ? found.slice(name.length + 3) : undefined;
}

const WRITE = process.argv.includes("--write");
const MAKE_PERSONAL = process.argv.includes("--rendre-personnel");
const RULESET_ID = arg("ruleset");
const FOLDER = resolve(arg("dossier") ?? "data/personnel");
const REPLACE = new Set((arg("remplacer") ?? "").split(",").map((k) => k.trim()).filter(Boolean));
const BATCH = 20;
const PAGE = 1000;

if (!RULESET_ID) throw new Error("--ruleset=<uuid> est obligatoire : le ruleset personnel qui reçoit les fiches.");

const REASONS: Record<string, string> = {
  official_key: "même clé qu'une fiche officielle",
  official_name: "même nom anglais qu'une fiche officielle (homonyme)",
  homebrew_key: "même clé qu'une fiche maison de la variante (--remplacer pour l'écraser)",
};

interface RulesetRow {
  id: string;
  name: string;
  parent_ruleset_id: string | null;
  is_official_base: boolean;
  content_origin: string;
  published_at: string | null;
}

async function getRuleset(id: string): Promise<RulesetRow> {
  const { data, error } = await supabase
    .from("rulesets")
    .select("id, name, parent_ruleset_id, is_official_base, content_origin, published_at")
    .eq("id", id)
    .single();
  if (error || !data) throw new Error(`Ruleset ${id} introuvable : ${error?.message ?? "aucune ligne"}`);
  return data as RulesetRow;
}

/** Les fiches d'un ruleset, par pages (un ruleset officiel en compte plusieurs milliers). */
async function listEntries(rulesetId: string): Promise<ExistingEntry[]> {
  const all: ExistingEntry[] = [];
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await supabase
      .from("ruleset_entries")
      .select("entry_key, entry_type, raw_name:source_raw->>name, raw_type:source_raw->>type")
      .eq("ruleset_id", rulesetId)
      .order("entry_key")
      .range(from, from + PAGE - 1);
    if (error) throw new Error(`Lecture des fiches de ${rulesetId} : ${error.message}`);
    const rows = (data ?? []) as unknown as { entry_key: string; entry_type: string; raw_name: string | null; raw_type: string | null }[];
    for (const r of rows) all.push({ key: r.entry_key, entryType: r.entry_type, name: r.raw_name, rawType: r.raw_type });
    if (rows.length < PAGE) return all;
  }
}

/** Fiches maison (surcharges `add_entry` / `replace_entry`) d'un ruleset. */
async function listHomebrewKeys(rulesetId: string): Promise<Set<string>> {
  const { data, error } = await supabase
    .from("ruleset_overrides")
    .select("entry_key")
    .eq("ruleset_id", rulesetId)
    .in("action", ["add_entry", "replace_entry"]);
  if (error) throw new Error(`Lecture des surcharges : ${error.message}`);
  return new Set((data ?? []).map((r) => r.entry_key));
}

function readFolder(folder: string): {
  entries: { family: PersonalFamily; entry: PersonalEntry; file: string }[];
  incomplete: (IncompleteEntry & { file: string })[];
  rejected: (RejectedRecord & { file: string })[];
  mecaniques: string[];
} {
  if (!statSync(folder, { throwIfNoEntry: false })?.isDirectory()) throw new Error(`Dossier introuvable : ${folder}`);
  const tous = readdirSync(folder).filter((f) => f.endsWith(".json")).sort();
  const files = tous.filter((f) => !f.startsWith("mecanique-"));
  if (files.length === 0) throw new Error(`Aucun fichier .json dans ${folder}`);
  const out: ReturnType<typeof readFolder> = { entries: [], incomplete: [], rejected: [], mecaniques: tous.filter((f) => f.startsWith("mecanique-")) };
  for (const file of files) {
    let content: unknown;
    try {
      content = JSON.parse(readFileSync(join(folder, file), "utf-8"));
    } catch (error) {
      out.rejected.push({ file, family: null, entryKey: "?", name: "?", message: `JSON illisible : ${error instanceof Error ? error.message : String(error)}` });
      continue;
    }
    const result = transformPersonalFile(content);
    out.entries.push(...result.entries.map((e) => ({ ...e, file })));
    out.incomplete.push(...result.incomplete.map((e) => ({ ...e, file })));
    out.rejected.push(...result.rejected.map((e) => ({ ...e, file })));
  }
  return out;
}

async function revokeShareLinks(rulesetId: string): Promise<number> {
  const [{ data: worlds, error: wErr }, { data: campaigns, error: cErr }] = await Promise.all([
    supabase.from("worlds").select("id").eq("default_ruleset_id", rulesetId),
    supabase.from("campaigns").select("world_id").eq("ruleset_id", rulesetId),
  ]);
  if (wErr || cErr) throw new Error(`Lecture des mondes : ${(wErr ?? cErr)?.message}`);
  const worldIds = [...new Set([...(worlds ?? []).map((w) => w.id), ...(campaigns ?? []).map((c) => c.world_id)])];
  if (worldIds.length === 0) return 0;
  const { data, error } = await supabase
    .from("share_links")
    .update({ revoked_at: new Date().toISOString() })
    .in("world_id", worldIds)
    .is("revoked_at", null)
    .select("id");
  if (error) throw new Error(`Révocation des liens : ${error.message}`);
  return (data ?? []).length;
}

async function main(): Promise<void> {
  console.log(`${WRITE ? "ÉCRITURE" : "SIMULATION (ajoute --write pour écrire)"} — dossier ${FOLDER}`);

  const target = await getRuleset(RULESET_ID!);
  if (target.is_official_base) throw new Error("Refusé : la cible est un ruleset officiel (règle 18). Désigne la variante personnelle.");
  if (target.published_at) throw new Error("Refusé : cette variante est publiée (figée). Il faudrait d'abord en créer la version suivante dans l'app.");
  if (target.content_origin !== "personal_reference" && !MAKE_PERSONAL) {
    throw new Error(
      `Refusé : « ${target.name} » est en « ${target.content_origin} ». Le contenu d'un livre ne va que dans un ruleset personal_reference ` +
        "(specs/ruleset-personnel.md §2). Relance avec --rendre-personnel pour la convertir (irréversible, révoque ses liens de partage)."
    );
  }

  // La chaîne, jusqu'à la base officielle : ses fiches servent à repérer les doublons.
  const chain: RulesetRow[] = [target];
  while (chain[chain.length - 1].parent_ruleset_id && chain.length < 8) chain.push(await getRuleset(chain[chain.length - 1].parent_ruleset_id!));
  const officialRows = chain.filter((r) => r.is_official_base);
  const middleRows = chain.slice(1).filter((r) => !r.is_official_base);
  console.log(`Cible : « ${target.name} » (${target.content_origin}) — chaîne : ${chain.map((r) => r.name).join(" → ")}`);

  const { entries: tagged, incomplete, rejected, mecaniques } = readFolder(FOLDER);
  const entries = tagged.map((t) => t.entry);
  const official = (await Promise.all(officialRows.map((r) => listEntries(r.id)))).flat();
  for (const r of disambiguateKeys(entries, official)) console.log(`Clé déjà prise par une fiche officielle d'un autre type : ${r.from} devient ${r.to}`);
  // Après le suffixe : la mécanique se saisit sous la clé finale de la fiche (`assassin-subclass-…`).
  for (const file of mecaniques) {
    const { inconnues } = appliquerMecanique(entries, JSON.parse(readFileSync(join(FOLDER, file), "utf-8")) as Record<string, unknown>);
    console.log(`Mécanique ${file} posée${inconnues.length > 0 ? ` ; clés sans fiche : ${inconnues.join(", ")}` : ""}.`);
  }
  const dups = duplicateKeys(entries);
  if (dups.length > 0) throw new Error(`Clés en double dans les fichiers : ${dups.join(", ")}. Corrige les fichiers avant d'importer.`);

  const homebrew = new Set<string>();
  for (const r of [target, ...middleRows]) for (const k of await listHomebrewKeys(r.id)) homebrew.add(k);
  const alreadyImported = new Set((await listEntries(target.id)).map((e) => e.key));

  const conflicts = findConflicts(entries, official, homebrew, REPLACE);
  const conflictKeys = new Set(conflicts.map((c) => c.entryKey));
  const toWrite = tagged.filter((t) => !conflictKeys.has(t.entry.entry_key));

  // Bilan par famille.
  console.log("\nPar type :");
  for (const family of Object.keys(PERSONAL_FAMILIES) as PersonalFamily[]) {
    const all = tagged.filter((t) => t.family === family);
    if (all.length === 0) continue;
    const ok = toWrite.filter((t) => t.family === family);
    const updates = ok.filter((t) => alreadyImported.has(t.entry.entry_key)).length;
    console.log(`  ${PERSONAL_FAMILIES[family].label} : ${all.length} lues, ${ok.length} à écrire (${ok.length - updates} nouvelles, ${updates} mises à jour), ${all.length - ok.length} écartées`);
  }

  if (conflicts.length > 0) {
    console.log("\nÉcartées (doublons, à trancher par l'auteur) :");
    for (const c of conflicts) console.log(`  - ${c.name} [${c.entryKey}] : ${REASONS[c.reason]}${c.existingKey !== c.entryKey ? ` → ${c.existingKey}` : ""}`);
  }
  if (incomplete.length > 0) {
    console.log("\nFiches incomplètes (importées avec leur nom, à compléter) :");
    for (const i of incomplete) console.log(`  - ${i.name} [${i.entryKey}] (${i.file}) : ${i.reason}`);
  }
  if (rejected.length > 0) {
    console.log("\nEntrées illisibles (non importées) :");
    for (const r of rejected) console.log(`  - ${r.name} [${r.entryKey}] (${r.file}) : ${r.message}`);
  }

  const knownKeys = new Set([...official.map((e) => e.key), ...entries.map((e) => e.entry_key), ...homebrew, ...alreadyImported]);
  const unknownRefs = referencedRuleKeys(toWrite.map((t) => t.entry)).filter((k) => !knownKeys.has(k));
  if (unknownRefs.length > 0) {
    console.log(`\nFiches citées (sorts d'une sous-classe, don ou objet d'un historique, trait d'une espèce) mais introuvables dans la chaîne : ${unknownRefs.join(", ")}`);
  }

  if (!WRITE) {
    console.log("\nSimulation terminée : rien n'a été écrit.");
    return;
  }

  if (target.content_origin !== "personal_reference") {
    const { error } = await supabase.from("rulesets").update({ content_origin: "personal_reference" }).eq("id", target.id);
    if (error) throw new Error(`Conversion en personal_reference : ${error.message}`);
    console.log(`\n« ${target.name} » est maintenant en personal_reference.`);
  }
  const revoked = await revokeShareLinks(target.id);
  if (revoked > 0) console.log(`Liens de partage révoqués : ${revoked}`);

  // Une fiche maison remplacée perd sa ligne `add_entry` et les blocs que
  // l'import réécrit ; ses autres blocs (briques jouables : effets, montée en
  // puissance, activation…) restent en surcharge par-dessus la fiche importée.
  for (const key of REPLACE) {
    const imported = toWrite.find((t) => t.entry.entry_key === key)?.entry;
    if (!imported) {
      console.log(`--remplacer=${key} : aucune fiche importée de cette clé, rien n'est retiré.`);
      continue;
    }
    const rewritten = imported.blocks.map((b) => b.block_type);
    const { error: entryError } = await supabase.from("ruleset_overrides").delete().eq("ruleset_id", target.id).eq("entry_key", key).is("block_type", null);
    const { error: blockError } = await supabase.from("ruleset_overrides").delete().eq("ruleset_id", target.id).eq("entry_key", key).in("block_type", rewritten);
    if (entryError || blockError) throw new Error(`Retrait de la fiche maison ${key} : ${(entryError ?? blockError)?.message}`);
    console.log(`Fiche maison remplacée : ${key} (blocs retirés : ${rewritten.join(", ")} ; les autres restent)`);
  }

  for (let i = 0; i < toWrite.length; i += BATCH) {
    const batch = toWrite.slice(i, i + BATCH).map(({ entry }) => ({
      entry_key: entry.entry_key,
      entry_type: entry.entry_type,
      ai_digest: entry.ai_digest,
      source_attribution: entry.source_attribution,
      source_raw: entry.source_raw,
      blocks: entry.blocks,
      refs: entry.refs,
    }));
    const { error } = await supabase.rpc("import_srd_entries", { p_ruleset_id: target.id, p_entries: batch });
    if (error) throw new Error(`Écriture du lot ${i / BATCH + 1} : ${error.message}`);
  }

  // Contrôle : ce qui est réellement en base, par type.
  const after = await listEntries(target.id);
  const byType = new Map<string, number>();
  for (const e of after) byType.set(e.entryType, (byType.get(e.entryType) ?? 0) + 1);
  console.log(`\nÉcrit : ${toWrite.length} fiches. En base dans « ${target.name} », par type : ${[...byType].map(([t, n]) => `${t} ${n}`).join(", ")}`);
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
