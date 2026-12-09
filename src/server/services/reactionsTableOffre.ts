import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database, Json } from "@/src/types/database";
import type { Locale } from "@/src/i18n/request";
import { distance } from "@/src/core/rules/geometry";
import { poserOffreDeReaction } from "@/src/core/rules/reactionsAuxEvenements";
import { turnStamp, turnUsageOf } from "@/src/core/rules/rollWindow";
import { updateCombatParticipant, type CombatParticipantRow, type CombatRow } from "@/src/server/repos/combats";
import { resolveCharacterActionContext } from "@/src/server/services/characterActions";
import { reactionsDuPj } from "@/src/server/services/reactionsDuPj";

type TypedClient = SupabaseClient<Database>;

const position = (p: CombatParticipantRow) => (p.pos_x === null || p.pos_y === null ? null : { x: Number(p.pos_x), y: Number(p.pos_y) });

/**
 * V4-109 (esquisse A, choix de l'auteur) — à la table, un monstre vient de toucher un personnage au
 * corps à corps : si sa fiche a une réaction aux dégâts subis qui rend le coup (Représailles), l'offre
 * se pose sous SA ligne (`turn_usage.once`, clé `reaction:<règle>:<monstre>`), que le MJ voit dans le
 * suivi d'initiative et la joueuse dans son écran de combat. Rien n'est lancé d'office.
 *
 * Coût (docs/QUOTAS.md) : appelé seulement après des dégâts au contact d'un monstre sur un personnage
 * debout ; la fiche du personnage, son état de jeu ; une écriture de sa ligne s'il a une telle réaction.
 */
export async function proposerReactionsALaTable(
  supabase: TypedClient,
  p: { campaignId: string; combat: CombatRow; reacteur: CombatParticipantRow; source: CombatParticipantRow; locale: Locale }
): Promise<string[]> {
  if (p.combat.status !== "running" || !p.reacteur.entity_id) return [];
  const ctx = await resolveCharacterActionContext(supabase, p.reacteur.entity_id, p.campaignId, p.locale);
  if (!ctx) return [];
  const ici = position(p.reacteur);
  const la = position(p.source);
  const offres = (
    await reactionsDuPj(supabase, {
      ctx,
      campaignId: p.campaignId,
      combat: p.combat,
      ligne: p.reacteur,
      evenement: { event: "damaged", relation: "self", distanceM: ici && la ? distance(ici, la) : null },
    })
  ).filter((o) => (o.activation.event_operations ?? []).some((op) => op.op === "weapon_attack"));
  const offre = offres[0];
  if (!offre) return [];
  const usage = poserOffreDeReaction(turnUsageOf(p.reacteur.turn_usage), { regle: offre.regle, sourceId: p.source.id }, turnStamp(p.combat.round, p.combat.turn_index));
  // Posée au geste du MJ (les dégâts d'un monstre), donc écrite directement.
  await updateCombatParticipant(supabase, p.reacteur.id, { turnUsage: usage as unknown as Json });
  return [`${p.reacteur.label} peut rendre le coup à ${p.source.label} (${offre.label}).`];
}
