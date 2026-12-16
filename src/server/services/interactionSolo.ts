import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database, Json } from "@/src/types/database";
import { premiereTournure } from "@/src/core/rules/actionsCommunes";
import { ACTIONS_SRD } from "@/src/core/rules/actionsSrd";
import { suiteDuTour } from "@/src/core/rules/tourSolo";
import { interagirAvecUnObjet } from "@/src/core/rules/turnBudget";
import { updateCombatParticipant } from "@/src/server/repos/combats";
import { lireTourDuPj } from "@/src/server/services/turnBudgetWrite";
import type { ActionCommuneJouee } from "@/src/server/services/actionsCommunesSolo";
import { INTERACTIONS_FR } from "@/src/i18n/fr";

type TypedClient = SupabaseClient<Database>;

const LEXIQUE = { interaction: INTERACTIONS_FR } as const;

/**
 * V4-90 — l'interaction gratuite avec un objet, par la phrase, en combat
 * (« je dégaine », « j'ouvre la porte ») : la première du tour ne coûte rien,
 * la suivante prend l'action (l'action Utilisation). Comptée sur le budget
 * du tour (`interaction`), le geste compté dans le tour.
 * `null` : pas une interaction, ou le personnage n'est pas au combat.
 * Coût : le combat et ses lignes, une écriture de la ligne du personnage.
 */
export async function interactionSolo(supabase: TypedClient, params: { campaignId: string; entityId: string; text: string }): Promise<ActionCommuneJouee | null> {
  if (!premiereTournure(params.text, LEXIQUE, ["interaction"])) return null;
  const r = await interagirEnSolo(supabase, params);
  if (!r) return null;
  const qui = r.qui;
  const fait =
    r.payee === "gratuite"
      ? `${qui} interagit avec un objet (interaction gratuite du tour, rien n'est dépensé).`
      : `${qui} interagit encore avec un objet : l'interaction gratuite du tour est déjà prise, celle-ci prend son action${r.geste.over ? " (déjà dépensée ce tour-ci)" : ""}.`;
  return { geste: r.geste, fait, aide: null };
}

/**
 * L'interaction avec un objet du personnage en solo, comptée sur son tour (la
 * gratuite, puis l'action) : partagée par la phrase « j'ouvre la porte » et
 * les gestes qui en sont une (V4-187 : éteindre sa torche). `null` hors combat.
 */
export async function interagirEnSolo(
  supabase: TypedClient,
  params: { campaignId: string; entityId: string },
): Promise<{ geste: ActionCommuneJouee["geste"]; payee: "gratuite" | "action"; qui: string } | null> {
  const lu = await lireTourDuPj(supabase, params);
  if (!lu) return null;
  const neuf = !suiteDuTour(lu.budget, lu.stamp);
  const r = interagirAvecUnObjet(lu.budget, { gratuitesParTour: ACTIONS_SRD.interaction.gratuitesParTour });
  const budget = { ...r.budget, gestures: (lu.budget.gestures ?? 0) + 1 };
  const usage = { ...lu.usage, budget };
  await updateCombatParticipant(supabase, lu.ligne.id, { turnUsage: usage as unknown as Json });
  return { geste: { budget, over: r.over, neuf, lu: { ...lu, usage, budget } }, payee: r.payee, qui: lu.ligne.label };
}
