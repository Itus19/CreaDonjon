import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import type { Locale } from "@/src/i18n/request";
import { cibleDeLaProieSuperieure } from "@/src/core/rules/rodeur";
import { distance } from "@/src/core/rules/geometry";
import { perceptionConditions } from "@/src/core/rules/perception";
import { estObjetDeSort } from "@/src/core/rules/targeting";
import { resolveCharacterActionContext } from "@/src/server/services/characterActions";
import { activationLimitAllows, daterPourLeTour } from "@/src/server/services/turnBudgetWrite";
import { getCombatParticipantById, listCombatParticipants, type CombatParticipantRow } from "@/src/server/repos/combats";
import { lisLesMarques, type FaitsDuJet } from "@/src/core/rules/situation";
import { effetsDuCombat, marquesSurLaCible } from "@/src/server/services/marquesEtTransferts";
import type { CharacterActionContext } from "@/src/server/services/characterActions";

/**
 * V4-173 — le rôdeur en combat, partagé par la table et le solo : ce que lisent
 * les attaques (d'opportunité, la Marque) sans passer par les activations, pour
 * que les services de jet l'importent sans boucle.
 */

type TypedClient = SupabaseClient<Database>;

/** La fois du tour de Proie supérieure, dans `turn_usage.once`. */
const CLE_PROIE_SUPERIEURE = "proie-superieure";

/**
 * V4-173 (Cauchemar de la horde) — les attaques d'opportunité contre ce personnage ont-elles le Désavantage ?
 * Lu seulement quand une attaque d'opportunité le vise (sa fiche, une lecture groupée). Partagé par le solo et la table.
 */
export async function cauchemarDeLaHorde(supabase: TypedClient, p: { entityId: string | null; campaignId: string; locale: Locale }): Promise<boolean> {
  if (!p.entityId) return false;
  const ctx = await resolveCharacterActionContext(supabase, p.entityId, p.campaignId, p.locale);
  return ctx?.sheet.opportunityDisadvantage === true;
}

/**
 * V4-173 (Proie supérieure, Chasseur 11) — « une fois par tour, quand vous
 * infligez des dégâts à une créature marquée par votre Marque du chasseur, vous
 * pouvez infliger les dégâts en plus de ce sort à une autre créature que vous
 * voyez à 9 m ou moins de la première ». La seconde créature (nommée, sinon la
 * plus proche des hostiles), et la fois du tour datée. Partagé par la table et
 * le solo. `null` : déjà fait ce tour, ou personne à portée.
 * Coût : le compte du tour du personnage (une lecture), une écriture s'il frappe.
 */
export async function secondeProie(
  supabase: TypedClient,
  p: { campaignId: string; entityId: string; proie: CombatParticipantRow; lignes: readonly CombatParticipantRow[]; pcEntityIds: ReadonlySet<string>; callerIsGm: boolean; nommee: string | null },
): Promise<CombatParticipantRow | null> {
  const acteur = { entityId: p.entityId };
  const libre = await activationLimitAllows(supabase, { campaignId: p.campaignId, actor: acteur, key: CLE_PROIE_SUPERIEURE, per: "turn", callerIsGm: p.callerIsGm });
  const campDe = (l: CombatParticipantRow) => l.is_ally || (l.entity_id !== null && p.pcEntityIds.has(l.entity_id));
  const pos = (l: CombatParticipantRow) => (l.pos_x !== null && l.pos_y !== null ? { x: Number(l.pos_x), y: Number(l.pos_y) } : null);
  const posProie = pos(p.proie);
  const etatsDe = (l: CombatParticipantRow) => (Array.isArray(l.conditions) ? l.conditions.filter((c): c is string => typeof c === "string") : []);
  const choisie = cibleDeLaProieSuperieure({
    dejaCeTour: !libre,
    proie: p.proie.id,
    candidats: p.lignes
      .filter((l) => l.entity_id !== p.entityId && !estObjetDeSort(l))
      .map((l) => {
        const ici = pos(l);
        return {
          id: l.id,
          distanceM: posProie && ici ? distance(posProie, ici) : null,
          vue: !perceptionConditions(etatsDe(l)).some((c) => c === "hidden" || c === "invisible"),
          hostile: !campDe(l),
          pv: l.hp_current ?? 1,
        };
      }),
    nommee: p.nommee,
  });
  const ligne = choisie ? (p.lignes.find((l) => l.id === choisie) ?? null) : null;
  if (ligne) await daterPourLeTour(supabase, { campaignId: p.campaignId, actor: acteur, cles: [CLE_PROIE_SUPERIEURE], callerIsGm: p.callerIsGm });
  return ligne;
}

/**
 * V4-173 — les marques que le personnage a posées sur la cible d'une attaque
 * solo (la Marque du chasseur), pour ses modificateurs en situation (Chasseur
 * précis à l'attaque, dés de la Marque aux dégâts).
 * Rien n'est lu sans règle de sa fiche qui demande une marque, ni hors combat.
 * Coût : la ligne de la cible, les lignes du combat, ses effets.
 */
export async function marquesDeLaCibleSolo(supabase: TypedClient, p: { ctx: CharacterActionContext; targetId: string | null }): Promise<FaitsDuJet | undefined> {
  if (!p.targetId?.startsWith("participant:") || !p.ctx.campaignId || !lisLesMarques(p.ctx.sheet.situationalModifiers)) return undefined;
  const cible = await getCombatParticipantById(supabase, p.targetId.slice("participant:".length));
  if (!cible) return undefined;
  const lignes = await listCombatParticipants(supabase, cible.combat_id);
  const pcIds = new Set([p.ctx.entityId]);
  const effets = await effetsDuCombat(supabase, { campaignId: p.ctx.campaignId, combatId: cible.combat_id, participants: lignes, pcEntityIds: pcIds, callerIsGm: true });
  const { marques, situations } = marquesSurLaCible(effets, cible, p.ctx.entityId, pcIds);
  return { marques, situations, cible: Array.isArray(cible.conditions) ? cible.conditions.filter((c): c is string => typeof c === "string") : [] };
}
