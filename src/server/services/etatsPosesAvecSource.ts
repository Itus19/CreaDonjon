import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database, Json } from "@/src/types/database";
import { CLE_ETAT_POSE, cleDEtat, demandeUneSource } from "@/src/core/rules/etats";
import { effectToRow, type ActiveDurableEffect } from "@/src/core/rules/durableEffects";
import { deleteFeatureEffect, insertFeatureEffect, listFeatureEffectsForBearers } from "@/src/server/repos/activeEffects";
import type { CombatParticipantRow } from "@/src/server/repos/combats";

type TypedClient = SupabaseClient<Database>;

const etatsDe = (row: CombatParticipantRow) => (Array.isArray(row.conditions) ? row.conditions.filter((c): c is string => typeof c === "string") : []);

/**
 * V4-105 (suite, esquisse A du 9 décembre 2026) — un état à source (Charmé,
 * Effrayé, Empoigné) posé à la main par le MJ avec « par qui » : un effet qui
 * dure sur la ligne, sans durée, qui porte l'état et sa source
 * (`participant:<ligne>`). C'est le même chemin qu'un sort qui effraie :
 * `conditionsWithSource` le relit, et les liens D10 (désavantage tant que la
 * source est en vue, ne peut approcher, ne peut nuire, empoigné par un autre)
 * jouent partout. Un état retiré de la ligne retire son effet.
 *
 * Coût : seulement quand le correctif touche les états ; une lecture des
 * effets de la ligne, une écriture par effet posé ou retiré.
 */
export async function synchroniserEtatsPoses(
  supabase: TypedClient,
  p: {
    campaignId: string;
    ligne: CombatParticipantRow;
    lignes: readonly CombatParticipantRow[];
    round: number | null;
    /** L'état posé à l'instant et la ligne qui en est la source ; `null` : personne en particulier. */
    pose?: { etat: string; sourceId: string | null };
  }
): Promise<{ source: string | null }> {
  const portes = new Set(etatsDe(p.ligne).map(cleDEtat));
  const effets = await listFeatureEffectsForBearers(supabase, { campaignId: p.campaignId, entityIds: [], participantIds: [p.ligne.id] });
  for (const e of effets) {
    if (!e.source_key?.startsWith("etat_pose:")) continue;
    const cle = e.source_key.slice("etat_pose:".length);
    // Retiré de la ligne, ou reposé avec une autre source : l'ancien effet part.
    if (!portes.has(cle) || (p.pose && cleDEtat(p.pose.etat) === cle)) await deleteFeatureEffect(supabase, e.id);
  }
  if (!p.pose || !p.pose.sourceId || !demandeUneSource(p.pose.etat)) return { source: null };
  const brut = etatsDe(p.ligne).find((c) => cleDEtat(c) === cleDEtat(p.pose!.etat));
  const source = p.lignes.find((l) => l.id === p.pose!.sourceId && l.id !== p.ligne.id);
  if (!brut || !source) return { source: null };
  const effet: ActiveDurableEffect = {
    instanceId: `${CLE_ETAT_POSE(brut)}:participant:${p.ligne.id}`,
    effectId: CLE_ETAT_POSE(brut),
    activationId: CLE_ETAT_POSE(brut),
    label: `${brut} (par ${source.label})`,
    bearer: `participant:${p.ligne.id}`,
    source: `participant:${source.id}`,
    // La chaîne telle que la ligne la porte : `conditionsWithSource` les rapproche à l'identique.
    conditions: [brut],
    modifiers: [],
    concentration: false,
    endsOn: [],
    remainingRounds: null,
    untilTurnEnd: null,
    untilRest: false,
    tokenGrants: null,
    tokenUsesLeft: 0,
    startedRound: p.round,
  };
  const row = effectToRow(effet, CLE_ETAT_POSE(brut));
  await insertFeatureEffect(supabase, {
    campaignId: p.campaignId,
    bearer: { participantId: p.ligne.id },
    label: row.label,
    sourceKey: row.source_key,
    modifiers: row.modifiers as unknown as Json,
    duration: row.duration as unknown as Json,
    payload: row.payload as unknown as Json,
  });
  return { source: source.label };
}
