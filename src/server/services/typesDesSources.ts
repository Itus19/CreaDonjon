import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import type { Locale } from "@/src/i18n/request";
import { effectFromRow, type StoredEffectRow } from "@/src/core/rules/durableEffects";
import { conditionsWithSource } from "@/src/core/rules/forcedSaveFailure";
import { typeDeCreatureSrd } from "@/src/core/rules/targetRestriction";
import { estObjetDeSort } from "@/src/core/rules/targeting";
import { zStatblockBlockData } from "@/src/core/schemas/blocks/statblock";
import type { BriquesDEffet } from "@/src/core/rules/etats";
import type { CombatParticipantRow } from "@/src/server/repos/combats";
import { listBlocksByTypeForEntities } from "@/src/server/repos/blocks";
import { loadMonsterBlocks } from "@/src/server/services/participantSave";

type TypedClient = SupabaseClient<Database>;

/**
 * V4-193 (Protection contre le mal et le bien) — les protections d'un porteur contre les états d'une source de
 * certains types, et le type de chaque source des états qu'il porte : de quoi lire, dans `profilDEtats`, qu'un Charmé
 * posé par un Fiélon n'a aucun effet. Coût (QUOTAS) : rien sans protection (le cas courant) ; sinon une lecture des
 * fiches allégées des sources, et le bloc de stats de chaque monstre source.
 */
export async function protectionsSelonLaSource(
  supabase: TypedClient,
  p: { porteur: CombatParticipantRow | undefined; cles: readonly string[]; effets: readonly StoredEffectRow[]; lignes: readonly CombatParticipantRow[]; worldId: string; locale: Locale },
): Promise<{ effets: BriquesDEffet[]; typeDeLaSource: (id: string) => string | null } | null> {
  const protections = p.effets.flatMap((r): BriquesDEffet[] => {
    const e = effectFromRow(r, "porteur");
    return e?.immuniteContre ? [{ sourceId: e.source, immuniteContre: e.immuniteContre }] : [];
  });
  if (protections.length === 0) return null;
  const types = new Map<string, string>();
  const sources = conditionsWithSource(p.cles, p.effets).flatMap((c) => (c.sourceId ? [c.sourceId] : []));
  const lignes = sources.flatMap((id) => {
    const nu = id.startsWith("participant:") ? id.slice("participant:".length) : id;
    const l = p.lignes.find((x) => x.id === nu || x.entity_id === nu);
    return l && l.id !== p.porteur?.id ? [{ id, l }] : [];
  });
  const parEntite = lignes.filter((x) => x.l.entity_id && !x.l.rule_key);
  const fiches = parEntite.length > 0 ? await listBlocksByTypeForEntities(supabase, parEntite.map((x) => x.l.entity_id!), "statblock") : [];
  for (const { id, l } of lignes) {
    let brut: string | undefined;
    if (l.rule_key) brut = (await loadMonsterBlocks(supabase, { worldId: p.worldId, ruleKey: l.rule_key, locale: p.locale }))?.statBlock?.creature_type;
    else if (l.entity_id) {
      const f = zStatblockBlockData.safeParse(fiches.find((b) => b.entity_id === l.entity_id)?.data);
      brut = f.success ? f.data.creature_type : undefined;
    }
    const type = brut ? typeDeCreatureSrd(brut) : null;
    if (type) types.set(id, type);
  }
  return { effets: protections, typeDeLaSource: (id) => types.get(id) ?? null };
}

/**
 * V4-193 (Cercle magique) — le type de créature d'une ligne (clé du SRD), pour une barrière par type : le bloc de
 * stats d'un monstre du SRD, sinon la fiche allégée d'un PNJ. Un PJ, un objet de sort, une fiche illisible : `null`.
 * Coût (QUOTAS) : une lecture, seulement quand une barrière par type est posée.
 */
export async function typeDeLaLigne(
  supabase: TypedClient,
  p: { ligne: CombatParticipantRow; pcEntityIds: ReadonlySet<string>; worldId: string; locale: Locale },
): Promise<string | null> {
  const l = p.ligne;
  if (estObjetDeSort(l) || (l.entity_id !== null && p.pcEntityIds.has(l.entity_id))) return null;
  let brut: string | undefined;
  if (l.rule_key) brut = (await loadMonsterBlocks(supabase, { worldId: p.worldId, ruleKey: l.rule_key, locale: p.locale }))?.statBlock?.creature_type;
  else if (l.entity_id) {
    const f = zStatblockBlockData.safeParse((await listBlocksByTypeForEntities(supabase, [l.entity_id], "statblock"))[0]?.data);
    brut = f.success ? f.data.creature_type : undefined;
  }
  return brut ? typeDeCreatureSrd(brut) : null;
}
