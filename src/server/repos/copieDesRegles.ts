import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import { marquerReglesEcrites } from "@/src/server/repos/epoqueDesRegles";

/**
 * V5-73 — lire ses règles à la table, les écrire sur la machine. Chaque
 * fonction reçoit UN client, donc un seul côté (ADR 0238, I6) ; la RLS
 * s'applique à la lecture comme à l'écriture.
 */
type TypedClient = SupabaseClient<Database>;
type Tables = Database["public"]["Tables"];
export type LigneRuleset = Tables["rulesets"]["Row"];
export type LigneSurcharge = Tables["ruleset_overrides"]["Row"];
export type LigneFiche = Tables["ruleset_entries"]["Row"];
export type LigneBloc = Tables["ruleset_entry_blocks"]["Row"];
export type LigneTraduction = Tables["ruleset_entry_translations"]["Row"];
export type LigneRenvoi = Tables["ruleset_entry_refs"]["Row"];

/** Les colonnes que CETTE version de l'app connaît : une colonne neuve en ligne n'arrête pas la copie. */
const COLONNES = {
  rulesets: "id, name, base_system, parent_ruleset_id, version, is_official_base, lineage_id, published_at, created_by, created_at, content_origin, copied_from_ruleset_id, copy_baseline",
  surcharges: "id, ruleset_id, entry_key, block_type, action, payload, patch, note, created_by, created_at",
  fiches: "id, ruleset_id, entry_key, entry_type, ai_digest, ai_digest_generated_at, source_attribution, source_raw, created_at, updated_at",
  blocs: "id, entry_id, block_type, schema_version, display, data, display_order, created_at, updated_at",
  renvois: "id, source_entry_id, target_key, target_entry_id, ref_kind, origin, path, note, created_at",
} as const;

const PAGE = 1000;
/** Les identifiants d'un `in.(…)` passent dans l'adresse : au-delà, elle devient trop longue. */
const LOT = 80;

type Reponse<T> = { data: T[] | null; error: { message: string } | null };

async function toutes<T>(page: (debut: number, fin: number) => PromiseLike<Reponse<T>>): Promise<T[]> {
  const lignes: T[] = [];
  for (let debut = 0; ; debut += PAGE) {
    const { data, error } = await page(debut, debut + PAGE - 1);
    if (error) throw new Error(error.message);
    lignes.push(...(data ?? []));
    if ((data?.length ?? 0) < PAGE) return lignes;
  }
}

function lots<T>(valeurs: readonly T[], taille = LOT): T[][] {
  return Array.from({ length: Math.ceil(valeurs.length / taille) }, (_, i) => valeurs.slice(i * taille, (i + 1) * taille));
}

async function parLots<T>(valeurs: readonly string[], lire: (lot: string[]) => Promise<T[]>): Promise<T[]> {
  const lignes: T[] = [];
  for (const lot of lots(valeurs)) lignes.push(...(await lire(lot)));
  return lignes;
}

/** Les bases officielles et les rulesets créés par cette personne, rien d'autre. */
export const listerSesRulesets = (supabase: TypedClient, userId: string): Promise<LigneRuleset[]> =>
  toutes((a, b) => supabase.from("rulesets").select(COLONNES.rulesets).or(`is_official_base.eq.true,created_by.eq.${userId}`).order("id").range(a, b));

export const listerLesFiches = (supabase: TypedClient, rulesetId: string): Promise<{ id: string; updated_at: string }[]> =>
  toutes((a, b) => supabase.from("ruleset_entries").select("id, updated_at").eq("ruleset_id", rulesetId).order("id").range(a, b));

export const listerLesDatesDesBlocs = (supabase: TypedClient, rulesetId: string): Promise<{ id: string; entry_id: string; updated_at: string }[]> =>
  toutes((a, b) => supabase.from("ruleset_entry_blocks").select("id, entry_id, updated_at, ruleset_entries!inner()").eq("ruleset_entries.ruleset_id", rulesetId).order("id").range(a, b));

/** Les traductions n'ont pas de date : elles se relisent toutes. */
export const listerLesTraductions = (supabase: TypedClient, rulesetId: string): Promise<LigneTraduction[]> =>
  toutes((a, b) => supabase.from("ruleset_entry_translations").select("entry_id, locale, name, blocks, source, ruleset_entries!inner()").eq("ruleset_entries.ruleset_id", rulesetId).order("entry_id").order("locale").range(a, b));

export const lireLesSurcharges = (supabase: TypedClient, rulesetId: string, cles: readonly string[]): Promise<LigneSurcharge[]> =>
  parLots(cles, (lot) => toutes((a, b) => supabase.from("ruleset_overrides").select(COLONNES.surcharges).eq("ruleset_id", rulesetId).in("entry_key", lot).order("id").range(a, b)));

export const lireLesFiches = (supabase: TypedClient, ids: readonly string[]): Promise<LigneFiche[]> =>
  parLots(ids, (lot) => toutes((a, b) => supabase.from("ruleset_entries").select(COLONNES.fiches).in("id", lot).order("id").range(a, b)));

export const lireLesBlocs = (supabase: TypedClient, ids: readonly string[]): Promise<LigneBloc[]> =>
  parLots(ids, (lot) => toutes((a, b) => supabase.from("ruleset_entry_blocks").select(COLONNES.blocs).in("entry_id", lot).order("id").range(a, b)));

export const lireLesRenvois = (supabase: TypedClient, ids: readonly string[]): Promise<LigneRenvoi[]> =>
  parLots(ids, (lot) => toutes((a, b) => supabase.from("ruleset_entry_refs").select(COLONNES.renvois).in("source_entry_id", lot).order("id").range(a, b)));

function verifier({ error }: { error: { message: string } | null }, quoi: string): void {
  if (error) throw new Error(`${quoi} : ${error.message}`);
}

export async function ecrireLeRuleset(supabase: TypedClient, ligne: LigneRuleset): Promise<void> {
  verifier(await supabase.from("rulesets").upsert(ligne), "Ruleset non copié");
  marquerReglesEcrites();
}

/** Remplace toutes les surcharges de ces clés. Coupé entre les deux, la prochaine copie les repose. */
export async function remplacerLesSurcharges(supabase: TypedClient, rulesetId: string, cles: readonly string[], lignes: readonly LigneSurcharge[]): Promise<void> {
  for (const lot of lots(cles)) {
    verifier(await supabase.from("ruleset_overrides").delete().eq("ruleset_id", rulesetId).in("entry_key", lot), "Règles non remplacées");
    const dedans = new Set(lot);
    const aPoser = lignes.filter((l) => dedans.has(l.entry_key));
    if (aPoser.length > 0) verifier(await supabase.from("ruleset_overrides").insert(aPoser), "Règles non copiées");
  }
  marquerReglesEcrites();
}

/** Une fiche citée par une révision ne s'efface pas : elle reste, comme en ligne. */
export async function retirerLesFiches(supabase: TypedClient, ids: readonly string[]): Promise<void> {
  for (const id of ids) {
    const { error } = await supabase.from("ruleset_entries").delete().eq("id", id);
    if (error && error.code !== "23503") throw new Error(`Fiche non retirée : ${error.message}`);
  }
  if (ids.length > 0) marquerReglesEcrites();
}

/** Pose les fiches, puis remplace leurs blocs et leurs renvois. */
export async function ecrireLesFiches(
  supabase: TypedClient,
  p: { fiches: readonly LigneFiche[]; blocs: readonly LigneBloc[]; renvois: readonly LigneRenvoi[] }
): Promise<void> {
  // Toutes les fiches avant le reste : un renvoi vise une fiche du même ruleset.
  for (const lot of lots(p.fiches)) verifier(await supabase.from("ruleset_entries").upsert(lot), "Fiches non copiées");
  for (const lot of lots(p.fiches)) {
    const ids = lot.map((f) => f.id);
    const dedans = new Set(ids);
    verifier(await supabase.from("ruleset_entry_blocks").delete().in("entry_id", ids), "Blocs non remplacés");
    verifier(await supabase.from("ruleset_entry_refs").delete().in("source_entry_id", ids), "Renvois non remplacés");
    const blocs = p.blocs.filter((b) => dedans.has(b.entry_id));
    const renvois = p.renvois.filter((r) => dedans.has(r.source_entry_id));
    if (blocs.length > 0) verifier(await supabase.from("ruleset_entry_blocks").insert(blocs), "Blocs non copiés");
    if (renvois.length > 0) verifier(await supabase.from("ruleset_entry_refs").insert(renvois), "Renvois non copiés");
  }
  if (p.fiches.length > 0) marquerReglesEcrites();
}

export async function ecrireLesTraductions(supabase: TypedClient, lignes: readonly LigneTraduction[]): Promise<void> {
  for (const lot of lots(lignes, 200)) verifier(await supabase.from("ruleset_entry_translations").upsert(lot, { onConflict: "entry_id,locale" }), "Traductions non copiées");
}
