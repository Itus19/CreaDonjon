import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import type { Locale } from "@/src/i18n/request";
import { actionsChiffrees, creatureProfile, niveauDuConvoque, varianteDeLEtiquette } from "@/src/core/rules/convocation";
import { ficheDuCompagnon } from "@/src/core/rules/compagnonPrimitif";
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
  const nombres = actorNumbersFor(ctx, p.ligne.source_rule_key ?? "");
  const variante = varianteDeLEtiquette(monstre.statBlock, p.ligne.label);
  // V4-166 : « 1d8 + niveau du sort » (la monture d'outre-monde) a besoin du niveau, relu dans ses PV.
  const niveau = niveauDuConvoque(monstre.statBlock, nombres, variante, p.ligne.hp_max);
  const refs = niveau === null ? nombres : { ...nombres, "slot.level": niveau };
  // V4-197 (Lien primal) : la bête du rôdeur ajoute le bonus de maîtrise à ses sauvegardes et à ses tests ; sa fiche
  // prend aussi la CA, les PV et la maîtrise du profil (les sauvegardes et compétences de l'écran du MJ et des jets).
  const offert = ctx.sheet.compagnon;
  const statBlock = offert && p.ligne.rule_key && offert.creatures.includes(p.ligne.rule_key) ? ficheDuCompagnon(monstre.statBlock, creatureProfile(monstre.statBlock, refs, variante), offert.primalBond) : monstre.statBlock;
  return { ...monstre, statBlock, actions: actionsChiffrees(monstre.actions, monstre.statBlock, refs, variante) };
}
