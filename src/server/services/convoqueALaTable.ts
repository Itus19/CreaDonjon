import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import type { Locale } from "@/src/i18n/request";
import { actionsChiffrees, varianteDeLEtiquette } from "@/src/core/rules/convocation";
import type { ActionEntry, StatBlockBlockData } from "@/src/core/schemas/rule-blocks";
import { getCombatParticipantById, type CombatParticipantRow } from "@/src/server/repos/combats";
import { actorNumbersFor } from "@/src/server/services/actorNumbers";
import { resolveCharacterActionContext } from "@/src/server/services/characterActions";

type TypedClient = SupabaseClient<Database>;

/**
 * V4-197 (Compagnon primitif, à la table) — les actions d'une créature convoquée, chiffrées avec les nombres de son
 * maître (`actionsChiffrees`) : la carte de la créature pilotée et le jet de la table lisent le même bonus et les
 * mêmes dés. Une créature sans profil en formules, ou sans maître à fiche, reste telle quelle.
 *
 * Coût (QUOTAS) : rien sans profil en formules ; sinon la ligne du maître (déjà lue si `participants` la porte) et sa fiche.
 */
export async function chiffrerLeConvoque<A extends Pick<ActionEntry, "name" | "attack_bonus" | "damage"> & { description?: string }, T extends { statBlock: StatBlockBlockData | null; actions: A[] }>(
  supabase: TypedClient,
  p: { ligne: CombatParticipantRow; campaignId: string; locale: Locale; participants?: readonly CombatParticipantRow[] },
  monstre: T,
): Promise<T> {
  if (!p.ligne.summoned_by || !monstre.statBlock?.profile_formulas) return monstre;
  const maitre = p.participants?.find((l) => l.id === p.ligne.summoned_by) ?? (await getCombatParticipantById(supabase, p.ligne.summoned_by));
  const ctx = maitre?.entity_id ? await resolveCharacterActionContext(supabase, maitre.entity_id, p.campaignId, p.locale) : null;
  if (!ctx) return monstre;
  const refs = actorNumbersFor(ctx, p.ligne.source_rule_key ?? "");
  return { ...monstre, actions: actionsChiffrees(monstre.actions, monstre.statBlock, refs, varianteDeLEtiquette(monstre.statBlock, p.ligne.label)) };
}
