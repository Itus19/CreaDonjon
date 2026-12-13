import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database, Json } from "@/src/types/database";
import { premiereTournure } from "@/src/core/rules/actionsCommunes";
import { ACTIONS_SRD } from "@/src/core/rules/actionsSrd";
import { suiteDuTour } from "@/src/core/rules/tourSolo";
import { interagirAvecUnObjet, ONCE_INTERACTION } from "@/src/core/rules/turnBudget";
import { updateCombatParticipant } from "@/src/server/repos/combats";
import { daterDuTour, lireTourDuPj } from "@/src/server/services/turnBudgetWrite";
import type { ActionCommuneJouee } from "@/src/server/services/actionsCommunesSolo";
import { INTERACTIONS_FR } from "@/src/i18n/fr";

type TypedClient = SupabaseClient<Database>;

const LEXIQUE = { interaction: INTERACTIONS_FR } as const;

/**
 * V4-90 — l'interaction gratuite avec un objet, par la phrase, en combat
 * (« je dégaine », « j'ouvre la porte ») : la première du tour ne coûte rien,
 * la suivante prend l'action (l'action Utilisation). Datée dans
 * `turn_usage.once` (`ONCE_INTERACTION`), le geste compté dans le tour.
 * `null` : pas une interaction, ou le personnage n'est pas au combat.
 * Coût : le combat et ses lignes, une écriture de la ligne du personnage.
 */
export async function interactionSolo(supabase: TypedClient, params: { campaignId: string; entityId: string; text: string }): Promise<ActionCommuneJouee | null> {
  if (!premiereTournure(params.text, LEXIQUE, ["interaction"])) return null;
  const lu = await lireTourDuPj(supabase, params);
  if (!lu) return null;
  const neuf = !suiteDuTour(lu.budget, lu.stamp);
  const dejaPrises = lu.usage.once[ONCE_INTERACTION] === lu.stamp ? 1 : 0;
  const r = interagirAvecUnObjet(lu.budget, { dejaPrises, gratuitesParTour: ACTIONS_SRD.interaction.gratuitesParTour });
  const budget = { ...r.budget, gestures: (lu.budget.gestures ?? 0) + 1 };
  const usage = { ...lu.usage, once: daterDuTour(lu.usage.once, [ONCE_INTERACTION], lu.stamp), budget };
  await updateCombatParticipant(supabase, lu.ligne.id, { turnUsage: usage as unknown as Json });
  const qui = lu.ligne.label;
  const fait =
    r.payee === "gratuite"
      ? `${qui} interagit avec un objet (interaction gratuite du tour, rien n'est dépensé).`
      : `${qui} interagit encore avec un objet : l'interaction gratuite du tour est déjà prise, celle-ci prend son action${r.over ? " (déjà dépensée ce tour-ci)" : ""}.`;
  return { geste: { budget, over: r.over, neuf, lu: { ...lu, usage, budget } }, fait, aide: null };
}
