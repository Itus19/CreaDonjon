import "server-only";
import { definitionsDEtatsDeLaCampagne } from "@/src/server/services/definitionsDEtats";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database, Json } from "@/src/types/database";
import { CLE_ETAT_POSE, cleDEtat, demandeUneSource } from "@/src/core/rules/etats";
import { effectToRow, type ActiveDurableEffect } from "@/src/core/rules/durableEffects";
import { deleteFeatureEffect, insertFeatureEffect, listFeatureEffectsForBearers } from "@/src/server/repos/activeEffects";
import { zStoredEffectPayload } from "@/src/core/rules/durableEffects";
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
  if (!p.pose || !p.pose.sourceId || !demandeUneSource(p.pose.etat, await definitionsDEtatsDeLaCampagne(supabase, p.campaignId))) return { source: null };
  const brut = etatsDe(p.ligne).find((c) => cleDEtat(c) === cleDEtat(p.pose!.etat));
  const source = p.lignes.find((l) => l.id === p.pose!.sourceId && l.id !== p.ligne.id);
  if (!brut || !source) return { source: null };
  await poserEtatAvecSource(supabase, { campaignId: p.campaignId, ligneId: p.ligne.id, etat: brut, source: { id: source.id, label: source.label }, round: p.round });
  return { source: source.label };
}

/**
 * V4-68 — poser l'effet qui tient un état à source sur une ligne (le même que
 * le MJ pose à la main) : une empoignade réussie, par le personnage ou par un
 * PNJ. La ligne doit porter l'état (écrit avant ou après, dans le même tour) :
 * `conditionsWithSource` les rapproche par la chaîne de l'état.
 *
 * Coût : une écriture.
 */
export async function poserEtatAvecSource(
  supabase: TypedClient,
  p: { campaignId: string; ligneId: string; etat: string; source: { id: string; label: string }; round: number | null }
): Promise<void> {
  const effet: ActiveDurableEffect = {
    instanceId: `${CLE_ETAT_POSE(p.etat)}:participant:${p.ligneId}`,
    effectId: CLE_ETAT_POSE(p.etat),
    activationId: CLE_ETAT_POSE(p.etat),
    label: `${p.etat} (par ${p.source.label})`,
    bearer: `participant:${p.ligneId}`,
    source: `participant:${p.source.id}`,
    // La chaîne telle que la ligne la porte : `conditionsWithSource` les rapproche à l'identique.
    conditions: [p.etat],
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
  const row = effectToRow(effet, CLE_ETAT_POSE(p.etat));
  await insertFeatureEffect(supabase, {
    campaignId: p.campaignId,
    bearer: { participantId: p.ligneId },
    label: row.label,
    sourceKey: row.source_key,
    modifiers: row.modifiers as unknown as Json,
    duration: row.duration as unknown as Json,
    payload: row.payload as unknown as Json,
  });
}

/**
 * V4-68 — les empoignades tenues, lues dans les effets des lignes qui portent
 * Empoigné : pour chaque prise, la ligne empoignée, la ligne de l'agrippeur et
 * l'effet qui les lie (à retirer quand la prise cesse). Une empoignade sans
 * source (posée à la main sans « par qui », ou par une attaque) n'y est pas.
 *
 * Coût : une lecture des effets, seulement si une ligne porte Empoigné.
 */
export async function empoignadesTenues(
  supabase: TypedClient,
  p: { campaignId: string; lignes: readonly CombatParticipantRow[] }
): Promise<{ cibleId: string; sourceId: string; effetId: string }[]> {
  const prises = p.lignes.filter((l) => etatsDe(l).some((c) => cleDEtat(c) === "grappled"));
  if (prises.length === 0) return [];
  const effets = await listFeatureEffectsForBearers(supabase, { campaignId: p.campaignId, entityIds: [], participantIds: prises.map((l) => l.id) });
  return effets.flatMap((e) => {
    const prise = priseDeLEffet(e);
    return prise ? [prise] : [];
  });
}

/** L'empoignade qu'un effet tient, s'il en tient une (posée avec sa source) : sans lecture, sur des effets déjà lus. */
export function priseDeLEffet(e: { id: string; source_key: string | null; combat_participant_id: string | null; payload: unknown }): { cibleId: string; sourceId: string; effetId: string } | null {
  if (e.source_key !== CLE_ETAT_POSE("grappled") || !e.combat_participant_id) return null;
  const source = sourceDeLEffet(e.payload);
  if (!source?.startsWith("participant:")) return null;
  return { cibleId: e.combat_participant_id, sourceId: source.slice("participant:".length), effetId: e.id };
}

function sourceDeLEffet(payload: unknown): string | null {
  const lu = zStoredEffectPayload.safeParse(payload);
  return lu.success ? lu.data.source : null;
}
