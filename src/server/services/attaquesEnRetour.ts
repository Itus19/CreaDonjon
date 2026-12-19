import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import type { Locale } from "@/src/i18n/request";
import { listCombatParticipants } from "@/src/server/repos/combats";
import { jetAuPassageDuPj } from "@/src/server/services/jetDuPjEnReaction";
import { applyResolvedEffects } from "@/src/server/services/targetedRoll";

type TypedClient = SupabaseClient<Database>;

/**
 * V4-197 (Défense glorieuse, Esprit de la vengeance) — les attaques en retour d'une réaction jouée dans la fenêtre
 * d'un jet (opération `weapon_attack`) : le personnage frappe l'auteur du jet avec l'arme qu'il tient (le même jet
 * que Représailles, `jetAuPassageDuPj`), puis les dégâts touchent sa ligne de combat. Rend les phrases du journal.
 *
 * Coût (docs/QUOTAS.md) : rien sans attaque en retour ; sinon les lignes du combat, la fiche du personnage, ses
 * jets enregistrés, et l'écriture des dégâts.
 */
export async function jouerLesAttaquesEnRetour(
  supabase: TypedClient,
  p: { campaignId: string; combatId: string | null; callerId: string; callerIsGm: boolean; locale: Locale; retours: readonly { actorId: string; cible: string; melee: boolean }[] },
): Promise<string[]> {
  if (p.retours.length === 0 || !p.combatId) return [];
  const lignes = await listCombatParticipants(supabase, p.combatId);
  const faits: string[] = [];
  for (const r of p.retours) {
    const cible = r.cible.startsWith("participant:") ? lignes.find((l) => l.id === r.cible.slice("participant:".length)) : lignes.find((l) => l.entity_id === r.cible);
    const moi = lignes.find((l) => l.entity_id === r.actorId);
    if (!cible || !moi || cible.hp_current === 0) continue;
    const coup = await jetAuPassageDuPj(supabase, { campaignId: p.campaignId, locale: p.locale, entityId: r.actorId, label: moi.label, cible: { label: cible.label, ac: cible.ac } });
    faits.push(coup.phrase);
    if (coup.degats <= 0) continue;
    const { changes } = await applyResolvedEffects(supabase, {
      campaignId: p.campaignId,
      callerId: p.callerId,
      actor: null,
      scene: null,
      spend: null,
      effects: [{ action: "deal_damage", who: `participant:${cible.id}`, amount: coup.degats }],
      note: "Attaque en retour",
      fromEventId: null,
      combatId: p.combatId,
      participants: lignes,
      ...(p.callerIsGm ? { gmJournal: true } : { signedWrites: { ownEntityIds: new Set<string>() } }),
    });
    faits.push(...changes);
  }
  return faits;
}
