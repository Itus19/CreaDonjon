import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database, Json } from "@/src/types/database";
import { updateCombatParticipant, type CombatParticipantRow } from "@/src/server/repos/combats";
import { turnUsageOf } from "@/src/core/rules/rollWindow";
import { CLE_DECALAGE_SECOND_TOUR, secondTourLu, type SecondTourDansLOrdre } from "@/src/core/rules/roublard";
import { resolveCharacterActionContext } from "@/src/server/services/characterActions";
import type { Locale } from "@/src/i18n/request";

type TypedClient = SupabaseClient<Database>;

/**
 * V4-126 — Réflexes de voleur à la table (esquisse A). Au round 1, la fiche
 * de chaque personnage du combat qui n'a encore rien de noté est lue une fois :
 * son décalage (cible `initiative.second_turn`, « 0 » sans la règle) se note
 * sur son compte de tour (`CLE_DECALAGE_SECOND_TOUR`). Ensuite, l'ordre du
 * round 1 se lit sur les comptes, sans fiche (`secondsToursDuRound`).
 *
 * Coût (docs/QUOTAS.md) : au début du combat (et à un « Tour suivant » du
 * round 1 pour un personnage ajouté après sans la règle ; avec, l'ajout la note), une fiche et une écriture par
 * personnage ; rien d'autre, et rien à partir du round 2. Rend les lignes à jour.
 */
export async function noterLesSecondsTours(
  supabase: TypedClient,
  params: { campaignId: string; round: number; participants: readonly CombatParticipantRow[]; pcEntityIds: ReadonlySet<string>; locale?: Locale }
): Promise<CombatParticipantRow[]> {
  if (params.round !== 1) return [...params.participants];
  const lignes: CombatParticipantRow[] = [];
  for (const ligne of params.participants) {
    const usage = turnUsageOf(ligne.turn_usage);
    if (!ligne.entity_id || !params.pcEntityIds.has(ligne.entity_id) || ligne.summoned_by || secondTourLu(usage, params.round, ligne.initiative) !== "a_lire") {
      lignes.push(ligne);
      continue;
    }
    const ctx = await resolveCharacterActionContext(supabase, ligne.entity_id, params.campaignId, params.locale ?? "fr");
    const turnUsage = { ...usage, once: { ...usage.once, [CLE_DECALAGE_SECOND_TOUR]: String(ctx?.sheet.secondTurnOffset ?? 0) } };
    await updateCombatParticipant(supabase, ligne.id, { turnUsage: turnUsage as unknown as Json });
    lignes.push({ ...ligne, turn_usage: turnUsage as unknown as Json });
  }
  return lignes;
}

/** Les seconds tours de l'ordre trié au round `round`, lus sur les comptes de tour (aucune lecture). */
export function secondsToursDuRound(ordre: readonly CombatParticipantRow[], round: number): SecondTourDansLOrdre[] {
  const tours: SecondTourDansLOrdre[] = [];
  for (const [index, ligne] of ordre.entries()) {
    const lu = secondTourLu(turnUsageOf(ligne.turn_usage), round, ligne.initiative);
    if (lu && lu !== "a_lire") tours.push({ index, ...lu });
  }
  return tours;
}
