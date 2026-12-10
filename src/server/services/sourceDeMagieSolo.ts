import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import {
  FONT_OF_MAGIC,
  SORCERY_POINTS,
  conversionDemandee,
  convertirEmplacement,
  creationDemandee,
  creerEmplacement,
} from "@/src/core/rules/ensorceleur";
import { suiteDuTour } from "@/src/core/rules/tourSolo";
import type { CharacterActionContext } from "@/src/server/services/characterActions";
import type { ActionCommuneJouee } from "@/src/server/services/actionsCommunesSolo";
import { applyRuntimeStateChange, getEntityRuntimeState } from "@/src/server/services/runtimeState";
import { getOrOpenSessionForCampaign } from "@/src/server/services/sessions";
import { depenserGesteSolo, lireTourDuPj } from "@/src/server/services/turnBudgetWrite";

type TypedClient = SupabaseClient<Database>;

/**
 * V4-134 — Source de magie dans le tour solo, par la phrase :
 *
 * - « je convertis un emplacement du niveau 2 en points » : sans action, en
 *   combat comme hors combat ; sans niveau nommé, le plus bas qui reste ;
 * - « je crée un emplacement du niveau 3 » : une action Bonus en combat ;
 *   sans niveau nommé, le niveau 1. L'emplacement créé baisse le compte des
 *   emplacements dépensés (sous zéro au besoin) : le repos long le fait
 *   disparaître en remettant ce compte à zéro.
 *
 * Rend `null` quand la phrase ne demande rien de tel, ou que la fiche n'a
 * pas Source de magie. En combat, rend le geste (le compte du tour) comme
 * les actions communes ; hors combat, seulement le fait (`geste: null`).
 *
 * Coût (docs/QUOTAS.md) : rien sans Source de magie sur la fiche. Sinon une
 * lecture et une écriture de l'état de jeu ; en combat, le combat et ses
 * lignes, et une écriture de la ligne pour l'action Bonus.
 */
export type SourceDeMagieJouee = { geste: ActionCommuneJouee["geste"] | null; fait: string };

export async function sourceDeMagieSolo(
  supabase: TypedClient,
  p: { ctx: CharacterActionContext; campaignId: string; callerId: string; text: string; enCombat: boolean }
): Promise<SourceDeMagieJouee | null> {
  // La phrase d'abord (rien à lire pour toute autre phrase), puis l'aptitude.
  const creation = creationDemandee(p.text);
  const conversion = creation === null ? conversionDemandee(p.text) : null;
  if (creation === null && conversion === null) return null;
  if (!p.ctx.sheet.features.some((f) => f.key === FONT_OF_MAGIC)) return null;

  const qui = p.ctx.entityName;
  const etat = await getEntityRuntimeState(supabase, p.ctx.entityId, p.campaignId);
  const pointsMax = p.ctx.sheet.resources.find((r) => r.key === SORCERY_POINTS)?.max ?? 0;
  const pointsUtilises = etat.resources[SORCERY_POINTS] ?? 0;
  const emplacements = p.ctx.sheet.spellcasting?.slots ?? {};
  const utilisesDe = (n: number) => etat.spell_slots_used[String(n)] ?? 0;

  let fait: string;
  let patch: { spell_slots_used: Record<string, number>; resources: Record<string, number> } | null = null;
  let note = "";
  if (conversion !== null) {
    const niveau = conversion > 0 ? conversion : (Object.keys(emplacements).map(Number).sort((a, b) => a - b).find((n) => utilisesDe(n) < (emplacements[n] ?? 0)) ?? 1);
    const r = convertirEmplacement({ niveau, emplacementsUtilises: utilisesDe(niveau), emplacementsMax: emplacements[niveau] ?? 0, pointsUtilises, pointsMax });
    if (r.ok) {
      patch = { spell_slots_used: { ...etat.spell_slots_used, [String(niveau)]: r.emplacementsUtilises }, resources: { ...etat.resources, [SORCERY_POINTS]: r.pointsUtilises } };
      note = `Source de magie : emplacement du niveau ${niveau} converti en ${r.gagnes} point(s) de sorcellerie`;
      fait = `${qui} convertit un emplacement de sort du niveau ${niveau} en ${r.gagnes} point${r.gagnes > 1 ? "s" : ""} de sorcellerie (sans action).`;
    } else {
      fait = r.raison === "aucun_emplacement" ? `${qui} n'a plus d'emplacement de sort du niveau ${niveau} à convertir.` : `${qui} a déjà tous ses points de sorcellerie : convertir un emplacement ne servirait à rien.`;
    }
  } else {
    const niveau = creation && creation > 0 ? creation : 1;
    const niveauEnsorceleur = p.ctx.characterData.classes.find((c) => c.class.kind === "rule" && c.class.key === "sorcerer")?.level ?? 0;
    const r = creerEmplacement({ niveau, niveauEnsorceleur, emplacementsUtilises: utilisesDe(niveau), pointsUtilises, pointsMax });
    if (r.ok) {
      patch = { spell_slots_used: { ...etat.spell_slots_used, [String(niveau)]: r.emplacementsUtilises }, resources: { ...etat.resources, [SORCERY_POINTS]: r.pointsUtilises } };
      note = `Source de magie : emplacement du niveau ${niveau} créé pour ${r.cout} point(s) de sorcellerie`;
      fait = `${qui} crée un emplacement de sort du niveau ${niveau} pour ${r.cout} points de sorcellerie${p.enCombat ? " (action Bonus)" : ""} ; il disparaîtra au prochain repos long.`;
    } else {
      fait =
        r.raison === "points_insuffisants"
          ? `${qui} n'a pas assez de points de sorcellerie pour créer un emplacement du niveau ${niveau}.`
          : r.raison === "niveau_insuffisant"
            ? `${qui} n'a pas encore le niveau d'Ensorceleur pour créer un emplacement du niveau ${niveau}.`
            : "Source de magie ne crée pas d'emplacement au-delà du niveau 5.";
    }
  }

  // En combat, l'action Bonus de la création se paie d'abord : un état qui l'interdit n'écrit rien.
  let geste: SourceDeMagieJouee["geste"] = null;
  if (p.enCombat) {
    if (creation !== null && patch) {
      const paye = await depenserGesteSolo(supabase, { campaignId: p.campaignId, entityId: p.ctx.entityId, cout: { kind: "bonus" }, attacksPerAction: p.ctx.sheet.attacksPerAction });
      if (!paye) return null;
      geste = paye;
      if ("interdit" in paye && paye.interdit) return { geste, fait: `${qui} ne peut pas prendre d'action Bonus pour créer un emplacement.` };
    } else {
      const lu = await lireTourDuPj(supabase, { campaignId: p.campaignId, entityId: p.ctx.entityId });
      if (!lu) return null;
      geste = { budget: lu.budget, over: false, neuf: !suiteDuTour(lu.budget, lu.stamp), lu };
    }
  }
  if (patch) {
    await applyRuntimeStateChange(supabase, {
      entityId: p.ctx.entityId,
      campaignId: p.campaignId,
      patch,
      note,
      sessionId: await getOrOpenSessionForCampaign(supabase, p.campaignId),
      actor: "player",
      actorUserId: p.callerId,
    });
  }
  return { geste, fait };
}
