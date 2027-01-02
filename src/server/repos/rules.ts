import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database, Json } from "@/src/types/database";
import type { OverrideAction } from "@/src/core/rules/resolve";
import { marquerReglesEcrites } from "@/src/server/repos/epoqueDesRegles";

type TypedClient = SupabaseClient<Database>;

export interface RulesetRow {
  id: string;
  name: string;
  parent_ruleset_id: string | null;
  is_official_base: boolean;
  base_system: string;
  content_origin: string;
}

export async function getRulesetById(supabase: TypedClient, id: string): Promise<RulesetRow | null> {
  const { data, error } = await supabase
    .from("rulesets")
    .select("id, name, parent_ruleset_id, is_official_base, base_system, content_origin")
    .eq("id", id)
    .maybeSingle();
  if (error) throw new Error(error.message);
  return data;
}

/** V5-32 — cette personne peut-elle inscrire une fiche dans CE ruleset, sans qu'il se copie en une version neuve (ruleset publié) ? */
export async function rulesetOuvertA(supabase: TypedClient, rulesetId: string, userId: string): Promise<boolean> {
  const { data, error } = await supabase.from("rulesets").select("created_by, published_at, is_official_base").eq("id", rulesetId).maybeSingle();
  if (error) throw new Error(error.message);
  return data !== null && data.created_by === userId && data.published_at === null && !data.is_official_base;
}

/** Ruleset officiel de base d'un systeme donne ('dnd_srd_51'|'dnd_srd_52') — `null` si aucun (base custom sans officiel). Un seul par systeme en pratique (verrou officiel, SCHEMA.md §9.5). */
export async function getOfficialBaseRulesetId(supabase: TypedClient, baseSystem: string): Promise<string | null> {
  const { data, error } = await supabase
    .from("rulesets")
    .select("id")
    .eq("is_official_base", true)
    .eq("base_system", baseSystem)
    .maybeSingle();
  if (error) throw new Error(error.message);
  return data?.id ?? null;
}

export interface SelectableRulesetRow {
  id: string;
  name: string;
  is_official_base: boolean;
  base_system: string;
  version: number;
  published_at: string | null;
  content_origin: string;
  /** V3.1-57 : pour ranger les variantes en arbre sous leur base. */
  parent_ruleset_id: string | null;
  /** AG-18 : non nul pour la copie d'un ruleset propre à un monde (ADR 0106). */
  copied_from_ruleset_id: string | null;
}

/**
 * Rulesets qu'un utilisateur peut choisir comme actif pour un de ses mondes
 * (V1-C5) : les officiels (2014, 2024) et les variantes qu'il a lui-meme
 * creees. Filtre applicatif explicite plutot que de s'appuyer sur la seule
 * RLS (`rulesets_select`) : celle-ci autorise aussi la lecture d'un ruleset
 * lie a une campagne/un monde dont l'utilisateur est simple membre, ce qui
 * polluerait ce selecteur avec des variantes qui ne lui appartiennent pas.
 */
export async function listSelectableRulesets(supabase: TypedClient, userId: string): Promise<SelectableRulesetRow[]> {
  const { data, error } = await supabase
    .from("rulesets")
    .select("id, name, is_official_base, base_system, version, published_at, content_origin, parent_ruleset_id, copied_from_ruleset_id")
    .or(`is_official_base.eq.true,created_by.eq.${userId}`)
    .order("is_official_base", { ascending: false })
    .order("name", { ascending: true });
  if (error) throw new Error(error.message);
  return data;
}

/**
 * Nouvelle variante vierge (aucune surcharge encore) enracinee sur un
 * ruleset parent — RLS (`rulesets_write`) exige `created_by = auth.uid()`.
 * `contentOrigin` : jamais `official_srd` ici (reserve a l'import SRD,
 * jamais a une creation utilisateur) — `user_created` (regle maison) ou
 * `personal_reference` (V1-D5, specs/ruleset-personnel.md), verrouille une
 * fois pose (`rulesets_forbid_personal_reference_downgrade`, migration
 * 20260817130001 : aucune bascule hors de `personal_reference`).
 */
export async function insertRulesetVariant(
  supabase: TypedClient,
  params: {
    name: string;
    baseSystem: string;
    parentRulesetId: string;
    createdBy: string;
    contentOrigin: "user_created" | "personal_reference";
  }
): Promise<{ id: string }> {
  const { data, error } = await supabase
    .from("rulesets")
    .insert({
      name: params.name,
      base_system: params.baseSystem,
      parent_ruleset_id: params.parentRulesetId,
      is_official_base: false,
      created_by: params.createdBy,
      content_origin: params.contentOrigin,
    })
    .select("id")
    .single();
  if (error) throw new Error(error.message);
  return data;
}

export type DeleteRulesetOutcome = "deleted" | "not_found" | "in_use";

/**
 * Supprime une variante (V1-C5 suite). Trois issues, jamais une exception
 * pour les deux dernieres — ce sont des refus attendus, pas une panne :
 * - `not_found` : RLS (`rulesets_write`, `created_by = auth.uid()`) a
 *   bloque en silence (0 ligne supprimee) — recouvre a la fois "n'existe
 *   pas" et "appartient a quelqu'un d'autre", indiscernables depuis l'exterieur.
 * - `in_use` : contrainte de cle etrangere refusee (23503) — un monde ou
 *   une campagne pointe encore dessus (`worlds.default_ruleset_id`,
 *   `campaigns.ruleset_id`, aucune n'a de `on delete cascade`), ou une
 *   autre variante a `parent_ruleset_id` pointant ici. Pas de verification
 *   prealable de chacun de ces trois cas : la contrainte fait deja ce
 *   travail de maniere atomique, la dupliquer cote application ouvrirait
 *   une fenetre de race (verifie -> plus vrai -> supprime quand meme).
 */
export async function deleteRuleset(supabase: TypedClient, id: string): Promise<DeleteRulesetOutcome> {
  const { error, count } = await supabase.from("rulesets").delete({ count: "exact" }).eq("id", id);
  if (error) {
    if (error.code === "23503") return "in_use";
    throw new Error(error.message);
  }
  return (count ?? 0) > 0 ? "deleted" : "not_found";
}

export interface RulesetOverrideRow {
  block_type: string | null;
  action: string;
  payload: Json;
  patch: Json;
}

/**
 * Surcharges d'UNE cle, dans UN ruleset precis (V1-A4, SCHEMA.md §9.4) —
 * aucune remontee de chaine ici, c'est le travail du service appelant
 * (resolveRulesetChain), qui les collecte a chaque niveau de la chaine et
 * les applique dans l'ordre racine -> feuille via src/core/rules/resolve.ts.
 */
export async function listOverridesForRuleset(
  supabase: TypedClient,
  rulesetId: string,
  entryKey: string
): Promise<RulesetOverrideRow[]> {
  const { data, error } = await supabase
    .from("ruleset_overrides")
    .select("block_type, action, payload, patch, created_at")
    .eq("ruleset_id", rulesetId)
    .eq("entry_key", entryKey)
    .order("created_at");
  if (error) throw new Error(error.message);
  // `created_at` n'est PAS fiable pour ordonner deux `add_block` entre eux
  // (retour utilisateur : l'ordre des blocs d'une fiche maison ne suivait
  // pas l'ordre saisi — trouve en pratique sur une fiche recreee : le bloc
  // `background` gardait le timestamp de sa toute PREMIERE ecriture malgre
  // plusieurs recreations, l'upsert sur le meme index unique
  // `(entry_key, block_type)` ne rafraichissant que payload/patch, jamais
  // `created_at` — deux `add_block` distants dans le temps pouvaient donc se
  // retrouver dans le mauvais ordre l'un par rapport a l'autre). Seul
  // `display_order` (deja porte par le payload d'un `add_block`, ecrit par
  // l'appelant a chaque import — l'ordre reellement voulu) fait foi entre
  // deux `add_block` ; les autres actions (`add_entry`/`disable_entry`,
  // `patch_block`/`replace_block`/`remove_block`) gardent l'ordre
  // chronologique — leur position ne deplace jamais un bloc dans la liste
  // finale, `applyOverrides` les applique en place sur le bloc deja present.
  return sortOverrideRows(data);
}

/**
 * L'ordre d'écriture, et la fiche avant ses blocs. Un `add_entry` passe
 * toujours devant : sans fiche, `applyOverrides` ignore les blocs. Une variante
 * copiée (une partie qui naît) écrit toutes ses lignes dans la même
 * transaction, donc à la même date : à date égale, ce qui porte sur la fiche
 * entière (`block_type` vide) passe devant ce qui porte sur un bloc.
 */
type Datee = { block_type: string | null; action: string; created_at: string };
function ordreDEcriture(a: Datee, b: Datee): number {
  const ajout = Number(b.action === "add_entry") - Number(a.action === "add_entry");
  if (ajout !== 0) return ajout;
  if (a.created_at !== b.created_at) return a.created_at < b.created_at ? -1 : 1;
  return Number(a.block_type !== null) - Number(b.block_type !== null);
}

export function sortOverrideRows(rows: { block_type: string | null; action: string; payload: Json; patch: Json | null; created_at: string }[]): RulesetOverrideRow[] {
  return [...rows]
    .sort((a, b) => {
      if (a.action === "add_block" && b.action === "add_block") {
        const orderA = (a.payload as { display_order?: number } | null)?.display_order ?? 0;
        const orderB = (b.payload as { display_order?: number } | null)?.display_order ?? 0;
        if (orderA !== orderB) return orderA - orderB;
      }
      return ordreDEcriture(a, b);
    })
    .map(({ block_type, action, payload, patch }) => ({ block_type, action, payload, patch }));
}

/**
 * Meme regle, surcharges de PLUSIEURS rulesets en une seule requete (audit
 * de performance) — remplace `listOverridesForRuleset` appele niveau par
 * niveau sur toute une chaine deja connue (`resolveEntryBlocksInRuleset`,
 * `getRuleEntryForWorld`, `resolveHomebrewEntryDisplay`) : un personnage
 * resout une dizaine de cles en parallele, chacune remontant toute la
 * chaine — jusqu'a 8 requetes sequentielles par cle rien que pour ça.
 */
export async function listOverridesAcrossRulesets(
  supabase: TypedClient,
  rulesetIds: string[],
  entryKey: string
): Promise<Map<string, RulesetOverrideRow[]>> {
  const result = new Map<string, RulesetOverrideRow[]>();
  if (rulesetIds.length === 0) return result;
  const { data, error } = await supabase
    .from("ruleset_overrides")
    .select("ruleset_id, block_type, action, payload, patch, created_at")
    .in("ruleset_id", rulesetIds)
    .eq("entry_key", entryKey);
  if (error) throw new Error(error.message);
  const byRuleset = new Map<string, typeof data>();
  for (const row of data) {
    const list = byRuleset.get(row.ruleset_id) ?? [];
    list.push(row);
    byRuleset.set(row.ruleset_id, list);
  }
  for (const [rulesetId, rows] of byRuleset) {
    result.set(rulesetId, sortOverrideRows(rows));
  }
  return result;
}

/**
 * Meme regle, PLUSIEURS cles a la fois (audit de performance) — remplace
 * `listOverridesAcrossRulesets` appele une fois par cle
 * (`fetchEquipmentBlocks`, un objet d'inventaire a la fois).
 */
export async function listOverridesAcrossRulesetsForKeys(
  supabase: TypedClient,
  rulesetIds: string[],
  entryKeys: string[]
): Promise<Map<string, Map<string, RulesetOverrideRow[]>>> {
  const result = new Map<string, Map<string, RulesetOverrideRow[]>>();
  if (rulesetIds.length === 0 || entryKeys.length === 0) return result;
  const { data, error } = await supabase
    .from("ruleset_overrides")
    .select("ruleset_id, entry_key, block_type, action, payload, patch, created_at")
    .in("ruleset_id", rulesetIds)
    .in("entry_key", entryKeys);
  if (error) throw new Error(error.message);
  const byKeyThenRuleset = new Map<string, Map<string, typeof data>>();
  for (const row of data) {
    const byRuleset = byKeyThenRuleset.get(row.entry_key) ?? new Map<string, typeof data>();
    const list = byRuleset.get(row.ruleset_id) ?? [];
    list.push(row);
    byRuleset.set(row.ruleset_id, list);
    byKeyThenRuleset.set(row.entry_key, byRuleset);
  }
  for (const [entryKey, byRuleset] of byKeyThenRuleset) {
    const sorted = new Map<string, RulesetOverrideRow[]>();
    for (const [rulesetId, rows] of byRuleset) sorted.set(rulesetId, sortOverrideRows(rows));
    result.set(entryKey, sorted);
  }
  return result;
}

export interface EntryLevelOverrideRow {
  entry_key: string;
  action: string;
  payload: Json;
}

/**
 * Surcharges de niveau ENTREE (`add_entry`/`disable_entry`, `block_type is
 * null`) d'UN ruleset, toutes cles confondues (V1-D4) — complement de
 * `listOverridesForRuleset`, qui exige de connaitre la cle d'avance. Sert au
 * listing (barre laterale, auto-completion) : une fiche maison n'a par
 * definition aucune cle connue tant qu'elle n'est pas apparue dans une liste.
 * Ne remonte pas la chaine : meme convention que le reste de ce fichier,
 * c'est au service appelant de la parcourir niveau par niveau.
 */
export async function listEntryLevelOverridesForRuleset(
  supabase: TypedClient,
  rulesetId: string
): Promise<EntryLevelOverrideRow[]> {
  const { data, error } = await supabase
    .from("ruleset_overrides")
    .select("entry_key, action, payload")
    .eq("ruleset_id", rulesetId)
    .is("block_type", null)
    .in("action", ["add_entry", "disable_entry"]);
  if (error) throw new Error(error.message);
  return data;
}

export interface UpsertRulesetOverrideParams {
  rulesetId: string;
  entryKey: string;
  blockType: string | null;
  action: OverrideAction;
  payload: Json;
  patch: Json;
  note: string | null;
}

/**
 * Ecrit une surcharge via `app.upsert_ruleset_override` (migration
 * 20260803090001, V1-A4) plutot qu'un insert direct dans
 * `ruleset_overrides` : la fonction verifie le verrou officiel et gere le
 * fork-sur-publication cote serveur (`security definer`, `auth.uid()` lu a
 * l'interieur) — dupliquer cette logique cote TypeScript ouvrirait une
 * fenetre pour la contourner. Renvoie l'id du ruleset qui a reellement
 * recu la ligne : identique a `rulesetId` si le brouillon etait encore
 * modifiable, differe si l'appel a du forker une nouvelle version (ruleset
 * deja publie) — l'appelant doit reutiliser cet id pour toute surcharge
 * suivante visant la meme fiche (ex: `add_entry` puis `add_block`).
 *
 * `blockType`/`note` castes en `string` au point d'appel : le generateur de
 * types Supabase ne modelise jamais la nullabilite d'un parametre de
 * fonction (seulement celle des colonnes de table), alors que
 * `block_type is null` est la forme valide pour `add_entry`/`disable_entry`/
 * `replace_entry` (SCHEMA.md §9.4, contrainte `overrides_block_required`).
 */
export async function upsertRulesetOverride(
  supabase: TypedClient,
  params: UpsertRulesetOverrideParams
): Promise<string> {
  const { data, error } = await supabase.rpc("upsert_ruleset_override", {
    p_ruleset_id: params.rulesetId,
    p_entry_key: params.entryKey,
    p_block_type: params.blockType as unknown as string,
    p_action: params.action,
    p_payload: params.payload,
    p_patch: params.patch,
    p_note: params.note as unknown as string,
  });
  if (error) throw new Error(error.message);
  marquerReglesEcrites();
  return data;
}

/**
 * AG-18 (ADR 0106) — copie un ruleset de l'appelant pour un monde : le
 * ruleset, ses surcharges et la référence, d'un seul tenant (RPC). La base
 * refuse une base officielle et le ruleset d'un autre compte.
 */
export async function copyRulesetForWorld(supabase: TypedClient, sourceId: string, name: string): Promise<string> {
  const { data, error } = await supabase.rpc("copy_ruleset_for_world", { p_source_id: sourceId, p_name: name });
  if (error) throw new Error(error.message);
  marquerReglesEcrites();
  return data;
}

/** AG-18 — la source et la référence d'une copie ; `null` si ce n'est pas une copie lisible. */
export async function getRulesetCopyInfo(supabase: TypedClient, rulesetId: string): Promise<{ sourceId: string; baseline: Json | null } | null> {
  const { data, error } = await supabase.from("rulesets").select("copied_from_ruleset_id, copy_baseline").eq("id", rulesetId).maybeSingle();
  if (error) throw new Error(error.message);
  if (!data?.copied_from_ruleset_id) return null;
  return { sourceId: data.copied_from_ruleset_id, baseline: data.copy_baseline };
}

/** AG-18 — l'empreinte de chaque règle d'un ruleset (RPC, sous la RLS de l'appelant). */
export async function listOverrideDigests(supabase: TypedClient, rulesetId: string): Promise<{ entryKey: string; digest: string; label: string }[]> {
  const lues: { entryKey: string; digest: string; label: string }[] = [];
  // Par pages : la base ne rend pas plus de mille lignes à la fois.
  for (;;) {
    const { data, error } = await supabase.rpc("ruleset_override_digests", { p_ruleset_id: rulesetId }).order("entry_key").range(lues.length, lues.length + 999);
    if (error) throw new Error(error.message);
    lues.push(...data.map((d) => ({ entryKey: d.entry_key, digest: d.digest, label: d.label })));
    if (data.length < 1000) return lues;
  }
}

/** AG-18 — reprendre (`take`) ou garder la sienne pour une règle d'une copie ; `false` si la source a changé depuis l'affichage. */
export async function syncRulesetCopyEntry(
  supabase: TypedClient,
  params: { copyId: string; entryKey: string; take: boolean; expectedDigest: string | null }
): Promise<boolean> {
  const { data, error } = await supabase.rpc("sync_ruleset_copy_entry", {
    p_copy_id: params.copyId,
    p_entry_key: params.entryKey,
    p_take: params.take,
    p_expected_digest: params.expectedDigest as unknown as string,
  });
  if (error) throw new Error(error.message);
  marquerReglesEcrites();
  return data;
}

/** Fige la version courante du ruleset (V1-A4, SCHEMA.md §9.4/§3.4) — idempotent, aucun effet si deja publie. */
export async function publishRuleset(supabase: TypedClient, rulesetId: string): Promise<void> {
  const { error } = await supabase.rpc("publish_ruleset", { p_ruleset_id: rulesetId });
  if (error) throw new Error(error.message);
  marquerReglesEcrites();
}

export interface RulesetEntryRow {
  id: string;
  ruleset_id: string;
  entry_key: string;
  entry_type: string;
  source_attribution: string | null;
  source_raw: Json;
}

/**
 * Une regle par cle, dans UN ruleset precis — aucune remontee de chaine de
 * parente ici (c'est la resolution de surcharge de specs/regles-blocs.md
 * §8, V1-A4, pas ce ticket). Le service appelant decide s'il rappelle
 * cette fonction sur le ruleset parent.
 */
export async function getRulesetEntryByKey(
  supabase: TypedClient,
  rulesetId: string,
  entryKey: string
): Promise<RulesetEntryRow | null> {
  const { data, error } = await supabase
    .from("ruleset_entries")
    .select("id, ruleset_id, entry_key, entry_type, source_attribution, source_raw")
    .eq("ruleset_id", rulesetId)
    .eq("entry_key", entryKey)
    .maybeSingle();
  if (error) throw new Error(error.message);
  return data;
}

/**
 * Meme regle, cherchee en une seule requete a travers PLUSIEURS rulesets —
 * pense pour une chaine d'heritage deja connue de l'appelant (audit de
 * performance, retour utilisateur). Remplace un `getRulesetEntryByKey`
 * appele une fois par niveau de chaine, sequentiellement, jusqu'a trouver
 * une reponse (`getRuleEntryForWorld`/`resolveEntryBlocksInRuleset`) : sur
 * une chaine base -> variante -> variante personnelle, chercher une regle
 * officielle (la grande majorite du contenu) marchait jusqu'a 8 requetes en
 * serie pour finir par trouver la reponse au niveau le plus ancestral.
 * `rulesetIds` doit rester dans l'ordre feuille -> racine : l'appelant
 * choisit la ligne du ruleset le plus specifique qui a une reponse parmi
 * celles renvoyees, jamais cette fonction (elle ne connait pas cet ordre).
 */
export async function getRulesetEntryByKeyAcrossRulesets(
  supabase: TypedClient,
  rulesetIds: string[],
  entryKey: string
): Promise<RulesetEntryRow[]> {
  if (rulesetIds.length === 0) return [];
  const { data, error } = await supabase
    .from("ruleset_entries")
    .select("id, ruleset_id, entry_key, entry_type, source_attribution, source_raw")
    .in("ruleset_id", rulesetIds)
    .eq("entry_key", entryKey);
  if (error) throw new Error(error.message);
  return data;
}

/**
 * Meme regle, PLUSIEURS cles a la fois a travers toute une chaine (audit de
 * performance) — remplace `getRulesetEntryByKeyAcrossRulesets` appele une
 * fois par cle (`fetchEquipmentBlocks`, un aller-retour par objet
 * d'inventaire, en parallele mais quand meme un aller-retour chacun).
 */
export async function getRulesetEntriesByKeysAcrossRulesets(
  supabase: TypedClient,
  rulesetIds: string[],
  entryKeys: string[]
): Promise<RulesetEntryRow[]> {
  if (rulesetIds.length === 0 || entryKeys.length === 0) return [];
  const { data, error } = await supabase
    .from("ruleset_entries")
    .select("id, ruleset_id, entry_key, entry_type, source_attribution, source_raw")
    .in("ruleset_id", rulesetIds)
    .in("entry_key", entryKeys);
  if (error) throw new Error(error.message);
  return data;
}

/**
 * V4-58 : les clés des fiches de lignage d'une espèce (Drow, Haut-elfe… pour
 * l'Elfe), lues sur `source_raw.species.index` comme le sommaire, dans tous
 * les rulesets de la chaîne. Une requête, filtrée côté base.
 */
export async function listLineageKeysAcrossRulesets(supabase: TypedClient, rulesetIds: string[], speciesKey: string): Promise<string[]> {
  if (rulesetIds.length === 0) return [];
  const { data, error } = await supabase
    .from("ruleset_entries")
    .select("entry_key")
    .in("ruleset_id", rulesetIds)
    .eq("entry_type", "species")
    .eq("source_raw->species->>index", speciesKey);
  if (error) throw new Error(error.message);
  return [...new Set(data.map((r) => r.entry_key))];
}

/**
 * Un lot de cles/ids en plusieurs requetes PARALLELES plutot que
 * sequentielles (V2-G1, retour utilisateur : "lenteur generale" — chaque
 * paire de lots attendait la precedente avant de lancer la suivante, un
 * total qui peut depasser dix allers-retours des qu'un ruleset officiel
 * approche ou depasse le millier d'entrees, mesure a ~4s pour le SRD 2024
 * complet). Chaque lot ne depend d'aucun autre : les lancer ensemble ne
 * change rien au resultat, seulement au temps d'attente.
 */
async function fetchBatched<T, R>(items: T[], batchSize: number, fetchBatch: (batch: T[]) => Promise<R[]>): Promise<R[]> {
  const batches: T[][] = [];
  for (let i = 0; i < items.length; i += batchSize) batches.push(items.slice(i, i + batchSize));
  const results = await Promise.all(batches.map(fetchBatch));
  return results.flat();
}

// Meme borne que TRANSLATION_BATCH_SIZE plus bas : defensif, les cles
// ciblees par les renvois d'une seule entree restent en pratique tres en
// dessous (quelques dizaines pour une classe), mais la marge ne coute rien.
const ENTRY_KEYS_BATCH_SIZE = 200;

/**
 * Plusieurs entrees d'UN ruleset par leur entry_key, en un ou plusieurs
 * appels plutot qu'un par cle (resolution des renvois sortants, V1-A3). Ne
 * remonte pas la chaine de parente : l'appelant retombe sur
 * getRulesetEntryByKey pour les cles absentes du resultat (rare tant que
 * les surcharges, V1-A4, n'existent pas).
 */
export async function listRulesetEntriesByKeys(
  supabase: TypedClient,
  rulesetId: string,
  entryKeys: string[]
): Promise<RulesetEntryRow[]> {
  return fetchBatched(entryKeys, ENTRY_KEYS_BATCH_SIZE, async (batch) => {
    const { data, error } = await supabase
      .from("ruleset_entries")
      .select("id, ruleset_id, entry_key, entry_type, source_attribution, source_raw")
      .eq("ruleset_id", rulesetId)
      .in("entry_key", batch);
    if (error) throw new Error(error.message);
    return data;
  });
}

/**
 * V3.1-116 : les clés des dons d'une catégorie (`origin`, `general`…) d'UN
 * ruleset, lue dans `source_raw.type` du SRD. Les dons sont des fiches
 * `feature` comme les aptitudes : le type seul ne les distingue pas. Un don
 * maison qui ne vit que dans `ruleset_overrides` n'y figure pas.
 */
export async function listFeatKeysByCategory(supabase: TypedClient, rulesetId: string, category: string): Promise<string[]> {
  // V4-56 : la catégorie vit dans le bloc `feat` (plus dans `source_raw.type`), saisissable et surchargeable.
  const { data, error } = await supabase
    .from("ruleset_entry_blocks")
    .select("id, ruleset_entries!inner(entry_key, ruleset_id)")
    .eq("ruleset_entries.ruleset_id", rulesetId)
    .eq("block_type", "feat")
    .eq("data->>category", category);
  if (error) throw new Error(error.message);
  return ((data ?? []) as unknown as { ruleset_entries: { entry_key: string } }[]).map((r) => r.ruleset_entries.entry_key);
}

export interface RulesetEntrySummaryRow {
  id: string;
  entry_key: string;
  entry_type: string;
  source_raw: Json;
  /** V3-R8 : seulement si une langue est demandee a `listRulesetEntries` ; `null` sans traduction dans cette langue. */
  translated_name?: string | null;
}

export interface RulesetEntryChipRow {
  id: string;
  entry_key: string;
  entry_type: string;
  source_raw: Json;
  ai_digest: string | null;
}

/**
 * Entrees d'UN ruleset par cle, avec leur resume `ai_digest` (V1-B2,
 * resolution de `<RuleChip>`) — variante de `listRulesetEntriesByKeys` qui
 * n'a pas besoin de ce champ pour les renvois (V1-A3). Aucune remontee de
 * chaine ici, meme convention que le reste de ce fichier.
 */
export async function listRulesetEntryChipsByKeys(
  supabase: TypedClient,
  rulesetId: string,
  entryKeys: string[]
): Promise<RulesetEntryChipRow[]> {
  if (entryKeys.length === 0) return [];
  return fetchBatched(entryKeys, ENTRY_KEYS_BATCH_SIZE, async (batch) => {
    const { data, error } = await supabase
      .from("ruleset_entries")
      .select("id, entry_key, entry_type, source_raw, ai_digest")
      .eq("ruleset_id", rulesetId)
      .in("entry_key", batch);
    if (error) throw new Error(error.message);
    return data;
  });
}

const LIST_PAGE_SIZE = 1000;

/**
 * Pour la barre laterale de consultation (onglet Regles) : toutes les
 * entrees d'UN ruleset, aucune remontee de chaine ici (voir le service
 * appelant). Pagine explicitement : PostgREST plafonne une reponse a 1000
 * lignes par defaut (supabase/config.toml, max_rows) — un simple
 * `.select()` sur les 1790 entrees du SRD 5.1 tronquerait silencieusement
 * la liste, sans erreur, juste des regles absentes au hasard de l'ordre
 * renvoye (constate en verifiant dans le navigateur : Fireball manquait).
 */
/**
 * Plafond de pages apres la premiere (jusqu'a 10 000 entrees, largement
 * assez pour tout ruleset reel).
 *
 * V3-R6, mesure du 12 octobre (`pg_stat_statements`) : ces 9 pages partaient
 * d'office en parallele des que la premiere etait pleine (V2-G1). Pour le
 * SRD 2024 (~1 900 entrees), 8 revenaient vides, mais chacune coutait ~460 ms
 * de base : avec `OFFSET`, Postgres parcourt les lignes sautees et evalue la
 * RLS (`can_read_ruleset`) sur chacune. 10 requetes par liste, dont 8 pour
 * rien : 92 % du temps base mesure sur les regles.
 */
const MAX_EXTRA_PAGES = 9;

/**
 * V3.1-62 (docs/QUOTAS.md, Q4) : les listes ne lisent de `source_raw` que ces
 * champs — nom, classe ou espece parente (sous-classes, sous-especes),
 * caracteristiques d'un monstre. Le texte SRD complet pesait 2,45 Mo pour le
 * ruleset 2024, transporte a chaque ouverture de l'Initiative (deux fois),
 * de l'outil Rencontres et de la liste des regles, pour n'en garder que
 * quelques octets par entree. PostgREST extrait les champs cote base
 * (`source_raw->name`), et `source_raw` est recompose avec eux seuls : les
 * lecteurs (`entryNameFrom`, `subclassParentClassKey`, `monsterFieldsFrom`...)
 * ne changent pas.
 */
const SOURCE_RAW_LIST_SELECT = [
  "id",
  "entry_key",
  "entry_type",
  "raw_name:source_raw->name",
  "raw_class_index:source_raw->class->index",
  "raw_species_index:source_raw->species->index",
  "raw_race_index:source_raw->race->index",
  "raw_xp:source_raw->xp",
  "raw_challenge_rating:source_raw->challenge_rating",
  "raw_type:source_raw->type",
  "raw_size:source_raw->size",
].join(", ");

interface SlimEntryRow {
  id: string;
  entry_key: string;
  entry_type: string;
  raw_name: Json;
  raw_class_index: Json;
  raw_species_index: Json;
  raw_race_index: Json;
  raw_xp: Json;
  raw_challenge_rating: Json;
  raw_type: Json;
  raw_size: Json;
  /** Jointure externe (V3-R8) : vide quand l'entree n'a pas de traduction dans la langue demandee. */
  ruleset_entry_translations?: { name: string }[];
}

function slimSourceRaw(row: SlimEntryRow): Json {
  const raw: { [key: string]: Json } = {};
  if (row.raw_name !== null) raw.name = row.raw_name;
  if (row.raw_class_index !== null) raw.class = { index: row.raw_class_index };
  if (row.raw_species_index !== null) raw.species = { index: row.raw_species_index };
  if (row.raw_race_index !== null) raw.race = { index: row.raw_race_index };
  if (row.raw_xp !== null) raw.xp = row.raw_xp;
  if (row.raw_challenge_rating !== null) raw.challenge_rating = row.raw_challenge_rating;
  if (row.raw_type !== null) raw.type = row.raw_type;
  if (row.raw_size !== null) raw.size = row.raw_size;
  return raw;
}

/**
 * Toutes les entrees d'UN ruleset (ou celles des types demandes), avec un
 * `source_raw` reduit aux champs de liste (`SOURCE_RAW_LIST_SELECT`). Pour le
 * texte complet d'une fiche, passer par une lecture par cle.
 */
export async function listRulesetEntries(
  supabase: TypedClient,
  rulesetId: string,
  options: { entryTypes?: readonly string[]; locale?: string } = {}
): Promise<RulesetEntrySummaryRow[]> {
  // V3-R8 (mesure du 12 octobre) : le nom traduit vient DANS la requete de la
  // liste, par jointure externe filtree sur la langue, au lieu d'une seconde
  // serie de requetes par paquets de 200 identifiants (10 pour le SRD 2024).
  // La jointure ne filtre pas les entrees : une entree sans traduction revient
  // avec un tableau vide, la pagination reste exacte.
  const avecTraduction = options.locale !== undefined;
  const fetchPage = async (from: number): Promise<RulesetEntrySummaryRow[]> => {
    let query = supabase
      .from("ruleset_entries")
      .select(avecTraduction ? `${SOURCE_RAW_LIST_SELECT}, ruleset_entry_translations(name)` : SOURCE_RAW_LIST_SELECT)
      .eq("ruleset_id", rulesetId);
    if (avecTraduction) query = query.eq("ruleset_entry_translations.locale", options.locale!);
    if (options.entryTypes) query = query.in("entry_type", [...options.entryTypes]);
    const { data, error } = await query
      // `.order()` explicite (bug reel trouve en verifiant la sous-espece,
      // V2-G1 suite) — sans lui, Postgres ne garantit AUCUN ordre stable
      // entre deux executions de la meme requete : deux `.range()` qui se
      // pensent contigus peuvent alors se chevaucher ou laisser un trou,
      // des entrees apparaissant/disparaissant au hasard d'un appel a
      // l'autre (constate : nain/elfe/humain/halfelin manquants une fois
      // sur plusieurs, jamais les memes). `id` est la cle primaire, jamais
      // ambigu contrairement a `entry_key` qui pourrait un jour ne pas etre
      // unique a lui seul.
      .order("id")
      .range(from, from + LIST_PAGE_SIZE - 1);
    if (error) throw new Error(error.message);
    // Le selecteur est une chaine construite : supabase-js ne peut pas en deduire le type des colonnes extraites.
    const rows = (data ?? []) as unknown as SlimEntryRow[];
    return rows.map((row) => ({
      id: row.id,
      entry_key: row.entry_key,
      entry_type: row.entry_type,
      source_raw: slimSourceRaw(row),
      ...(avecTraduction ? { translated_name: row.ruleset_entry_translations?.[0]?.name ?? null } : {}),
    }));
  };

  // Page apres page, et on s'arrete a la premiere incomplete : elle dit
  // qu'il n'y a rien apres. Pour le SRD 2024, deux allers-retours, comme
  // avec l'ancien tir parallele (la premiere page, puis les autres), mais
  // deux requetes au lieu de dix. L'ancienne lenteur des pages sequentielles
  // (V2-G1, ~4 s) venait d'une boucle qui allait jusqu'a une page VIDE : un
  // aller-retour de plus.
  const toutes: RulesetEntrySummaryRow[] = [];
  for (let page = 0; page <= MAX_EXTRA_PAGES; page++) {
    const lignes = await fetchPage(page * LIST_PAGE_SIZE);
    toutes.push(...lignes);
    if (lignes.length < LIST_PAGE_SIZE) break;
  }
  return toutes;
}

export interface EntryTranslationRow {
  entry_id: string;
  locale: string;
  name: string;
  source: string;
}

export interface EntryTranslationWithBlocksRow extends EntryTranslationRow {
  /** Surcharges de contenu par block_type (V1-A5) — ex: { description: { segments: [...] } }, texte officiel verifie mot pour mot. */
  blocks: Json;
}

/** Traduction d'une seule entree (fiche de regle) : `null` si aucune traduction n'existe pour cette locale — l'appelant retombe sur le nom source (anglais). */
export async function getEntryTranslation(
  supabase: TypedClient,
  entryId: string,
  locale: string
): Promise<EntryTranslationWithBlocksRow | null> {
  const { data, error } = await supabase
    .from("ruleset_entry_translations")
    .select("entry_id, locale, name, source, blocks")
    .eq("entry_id", entryId)
    .eq("locale", locale)
    .maybeSingle();
  if (error) throw new Error(error.message);
  return data;
}

// 500 UUID dans un .in() depasse la limite d'en-tetes HTTP par defaut de
// undici (16 Ko) : constate en production (HeadersOverflowError, URL de
// 19627 caracteres). 200 est confirme sur : marge large avant la limite.
const TRANSLATION_BATCH_SIZE = 200;

/**
 * Meme lecture que `getEntryTranslation` (avec les surcharges `blocks`, pas
 * seulement nom/source comme `listTranslationsForEntries`), pour PLUSIEURS
 * entrees en lot — assistant de creation de personnage, meme raison que
 * `listBlocksForRulesetEntries`.
 */
export async function listEntryTranslationsWithBlocks(
  supabase: TypedClient,
  entryIds: string[],
  locale: string
): Promise<EntryTranslationWithBlocksRow[]> {
  if (entryIds.length === 0) return [];
  return fetchBatched(entryIds, TRANSLATION_BATCH_SIZE, async (batch) => {
    const { data, error } = await supabase
      .from("ruleset_entry_translations")
      .select("entry_id, locale, name, source, blocks")
      .eq("locale", locale)
      .in("entry_id", batch);
    if (error) throw new Error(error.message);
    return data;
  });
}

/** Toutes les traductions disponibles pour un ensemble d'entrees (barre laterale) : pagine l'IN, meme raison que listRulesetEntries. */
export async function listTranslationsForEntries(
  supabase: TypedClient,
  entryIds: string[],
  locale: string
): Promise<EntryTranslationRow[]> {
  return fetchBatched(entryIds, TRANSLATION_BATCH_SIZE, async (batch) => {
    const { data, error } = await supabase
      .from("ruleset_entry_translations")
      .select("entry_id, locale, name, source")
      .eq("locale", locale)
      .in("entry_id", batch);
    if (error) throw new Error(error.message);
    return data;
  });
}

/** Ecriture en lot (script de traduction) : une ligne par (entry_id, locale), jamais deux appels distincts pour la meme cle (primary key composite, upsert). */
export async function upsertEntryTranslations(
  supabase: TypedClient,
  rows: { entryId: string; locale: string; name: string; source: string }[]
): Promise<void> {
  const { error } = await supabase.from("ruleset_entry_translations").upsert(
    rows.map((r) => ({ entry_id: r.entryId, locale: r.locale, name: r.name, source: r.source })),
    { onConflict: "entry_id,locale" }
  );
  if (error) throw new Error(error.message);
}

export interface RulesetEntryBlockRow {
  id: string;
  entry_id: string;
  block_type: string;
  schema_version: number;
  display: Json;
  data: Json;
  display_order: number;
}

export async function listBlocksForRulesetEntry(
  supabase: TypedClient,
  entryId: string
): Promise<RulesetEntryBlockRow[]> {
  const { data, error } = await supabase
    .from("ruleset_entry_blocks")
    .select("id, entry_id, block_type, schema_version, display, data, display_order")
    .eq("entry_id", entryId)
    .order("display_order");
  if (error) throw new Error(error.message);
  return data;
}

/**
 * Meme lecture que `listBlocksForRulesetEntry`, pour PLUSIEURS entrees en un
 * ou plusieurs appels (assistant de creation de personnage, V2-G1 suite) —
 * evite le N+1 d'un appel par sort quand la liste candidate compte plusieurs
 * centaines d'entrees (bug reel trouve en verifiant l'etape Sorts : plusieurs
 * secondes de chargement, chaque cle refaisant tout le travail de
 * `getRuleEntryPageData` — monde, chaine de rulesets, entree, traduction,
 * blocs — depuis zero).
 */
export async function listBlocksForRulesetEntries(supabase: TypedClient, entryIds: string[]): Promise<RulesetEntryBlockRow[]> {
  if (entryIds.length === 0) return [];
  return fetchBatched(entryIds, ENTRY_KEYS_BATCH_SIZE, async (batch) => {
    const { data, error } = await supabase
      .from("ruleset_entry_blocks")
      .select("id, entry_id, block_type, schema_version, display, data, display_order")
      .in("entry_id", batch)
      .order("display_order");
    if (error) throw new Error(error.message);
    return data;
  });
}

export interface RulesetEntryRefRow {
  id: string;
  source_entry_id: string;
  target_key: string;
  target_entry_id: string | null;
  ref_kind: string;
  origin: string;
  path: string | null;
  note: string | null;
}

/** Renvois sortants d'une fiche (V1-A3, SCHEMA.md §9.3) : tout ce que cette entree cite. */
export async function listOutgoingRefs(supabase: TypedClient, entryId: string): Promise<RulesetEntryRefRow[]> {
  const { data, error } = await supabase
    .from("ruleset_entry_refs")
    .select("id, source_entry_id, target_key, target_entry_id, ref_kind, origin, path, note")
    .eq("source_entry_id", entryId);
  if (error) throw new Error(error.message);
  return data;
}

export interface IncomingRefRow extends RulesetEntryRefRow {
  source_entry_key: string;
  source_entry_type: string;
  source_source_raw: Json;
}

/**
 * Renvois entrants vers `targetKey` : tout ce qui cite cette fiche. Deux
 * requetes a plat plutot qu'une jointure imbriquee (meme style que le reste
 * de ce fichier) — `ruleset_entry_refs` n'a que target_key, jamais
 * target_entry_id comme cle de recherche (SCHEMA.md §9.3 : la cle traverse
 * la chaine d'heritage, l'identifiant non), donc on filtre par ruleset_id
 * apres coup plutot que de faire confiance a un cache pouvant dater.
 */
export async function listIncomingRefsForKey(
  supabase: TypedClient,
  rulesetId: string,
  targetKey: string
): Promise<IncomingRefRow[]> {
  const { data: refs, error: refsError } = await supabase
    .from("ruleset_entry_refs")
    .select("id, source_entry_id, target_key, target_entry_id, ref_kind, origin, path, note")
    .eq("target_key", targetKey);
  if (refsError) throw new Error(refsError.message);
  if (refs.length === 0) return [];

  const { data: sources, error: sourcesError } = await supabase
    .from("ruleset_entries")
    .select("id, ruleset_id, entry_key, entry_type, source_raw")
    .in(
      "id",
      refs.map((r) => r.source_entry_id)
    );
  if (sourcesError) throw new Error(sourcesError.message);

  const sourceById = new Map(sources.map((s) => [s.id, s]));
  const result: IncomingRefRow[] = [];
  for (const ref of refs) {
    const source = sourceById.get(ref.source_entry_id);
    if (!source || source.ruleset_id !== rulesetId) continue;
    result.push({
      ...ref,
      source_entry_key: source.entry_key,
      source_entry_type: source.entry_type,
      source_source_raw: source.source_raw,
    });
  }
  return result;
}

export interface EntryBlockFactRow {
  entry_key: string;
  block_type: string;
  /** Seulement pour les types de `dataBlockTypes` (la donnée du bloc) ; `null` ailleurs. */
  data: Json | null;
}

/**
 * V3.1-132 — la vue « règles non jouables » : pour UN ruleset, les règles qui
 * portent un bloc d'un des types donnés, sans lire leurs données — sauf pour
 * `dataBlockTypes` (V3.1-215 : `coverage`, `species_traits`, `actions`,
 * `traits`, petits), lus avec leur donnée. Paginée comme `listRulesetEntries`
 * (plafond PostgREST).
 */
export async function listEntryBlockFacts(
  supabase: TypedClient,
  rulesetId: string,
  blockTypes: readonly string[],
  dataBlockTypes: readonly string[] = ["coverage"]
): Promise<EntryBlockFactRow[]> {
  const sansDonnee = async (): Promise<EntryBlockFactRow[]> => {
    if (blockTypes.length === 0) return [];
    const toutes: EntryBlockFactRow[] = [];
    for (let page = 0; page <= MAX_EXTRA_PAGES; page++) {
      const from = page * LIST_PAGE_SIZE;
      const { data, error } = await supabase
        .from("ruleset_entry_blocks")
        .select("id, block_type, ruleset_entries!inner(entry_key, ruleset_id)")
        .eq("ruleset_entries.ruleset_id", rulesetId)
        .in("block_type", [...blockTypes])
        .order("id")
        .range(from, from + LIST_PAGE_SIZE - 1);
      if (error) throw new Error(error.message);
      const lignes = (data ?? []) as unknown as { id: string; block_type: string; ruleset_entries: { entry_key: string } }[];
      toutes.push(...lignes.map((l) => ({ entry_key: l.ruleset_entries.entry_key, block_type: l.block_type, data: null })));
      if (lignes.length < LIST_PAGE_SIZE) break;
    }
    return toutes;
  };
  const [types, ...avecDonnee] = await Promise.all([
    sansDonnee(),
    ...dataBlockTypes.map(async (t) => (await listEntryBlocksOfType(supabase, rulesetId, t)).map((l) => ({ entry_key: l.entry_key, block_type: t, data: l.data }))),
  ]);
  return [...types, ...avecDonnee.flat()];
}

export interface ChainOverrideRow {
  ruleset_id: string;
  entry_key: string;
  block_type: string | null;
  action: string;
  payload: Json;
  created_at: string;
}

/** V3.1-132 — toutes les surcharges de quelques variantes (une chaîne, sans la base officielle), dans l'ordre d'écriture. Paginée. */
export async function listOverridesForRulesets(supabase: TypedClient, rulesetIds: readonly string[]): Promise<ChainOverrideRow[]> {
  if (rulesetIds.length === 0) return [];
  const toutes: ChainOverrideRow[] = [];
  for (let page = 0; page <= MAX_EXTRA_PAGES; page++) {
    const from = page * LIST_PAGE_SIZE;
    const { data, error } = await supabase
      .from("ruleset_overrides")
      .select("ruleset_id, entry_key, block_type, action, payload, created_at")
      .in("ruleset_id", [...rulesetIds])
      .order("created_at")
      .order("id")
      .range(from, from + LIST_PAGE_SIZE - 1);
    if (error) throw new Error(error.message);
    toutes.push(...data);
    if (data.length < LIST_PAGE_SIZE) break;
  }
  return toutes.sort(ordreDEcriture);
}

/** V3.1-132 — les blocs d'UN type (petit : `coverage`, `resources`, `actions`) des règles d'UN ruleset, avec leurs données. Paginée (plafond PostgREST de 1 000 lignes). */
export async function listEntryBlocksOfType(supabase: TypedClient, rulesetId: string, blockType: string): Promise<{ entry_key: string; data: Json }[]> {
  const toutes: { entry_key: string; data: Json }[] = [];
  for (let page = 0; page <= MAX_EXTRA_PAGES; page++) {
    const from = page * LIST_PAGE_SIZE;
    const { data, error } = await supabase
      .from("ruleset_entry_blocks")
      .select("id, data, ruleset_entries!inner(entry_key, ruleset_id)")
      .eq("ruleset_entries.ruleset_id", rulesetId)
      .eq("block_type", blockType)
      .order("id")
      .range(from, from + LIST_PAGE_SIZE - 1);
    if (error) throw new Error(error.message);
    const lignes = (data ?? []) as unknown as { data: Json; ruleset_entries: { entry_key: string } }[];
    toutes.push(...lignes.map((l) => ({ entry_key: l.ruleset_entries.entry_key, data: l.data })));
    if (lignes.length < LIST_PAGE_SIZE) break;
  }
  return toutes;
}

/**
 * V3.1-215 — pour la couverture d'une sous-classe : chaque aptitude (`feature`,
 * `feat`) d'UN ruleset et la sous-classe que son `source_raw` désigne
 * (`source_raw.subclass.index`). Seul ce champ est extrait (Q4), paginée.
 */
export async function listFeatureSubclassIndexes(supabase: TypedClient, rulesetId: string): Promise<{ entry_key: string; subclass_index: string }[]> {
  const toutes: { entry_key: string; subclass_index: string }[] = [];
  for (let page = 0; page <= MAX_EXTRA_PAGES; page++) {
    const from = page * LIST_PAGE_SIZE;
    const { data, error } = await supabase
      .from("ruleset_entries")
      .select("id, entry_key, raw_subclass:source_raw->subclass->index")
      .eq("ruleset_id", rulesetId)
      .in("entry_type", ["feature", "feat"])
      .order("id")
      .range(from, from + LIST_PAGE_SIZE - 1);
    if (error) throw new Error(error.message);
    const lignes = (data ?? []) as unknown as { entry_key: string; raw_subclass: Json }[];
    for (const l of lignes) if (typeof l.raw_subclass === "string") toutes.push({ entry_key: l.entry_key, subclass_index: l.raw_subclass });
    if (lignes.length < LIST_PAGE_SIZE) break;
  }
  return toutes;
}
