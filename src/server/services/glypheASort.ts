import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import { sortRangeAdmis, sortRangeDansLaPhrase } from "@/src/core/rules/glypheASort";
import type { TrapInstance } from "@/src/core/schemas/blocks/traps";
import { zEffectsBlockData, zSpellCastingBlockData } from "@/src/core/schemas/rule-blocks/blocks";
import { resolveCharacterActionContext } from "@/src/server/services/characterActions";
import { resolveEntryBlocksInRulesetBatch } from "@/src/server/services/rules";
import { resolveRuleNames } from "@/src/server/services/referenceChips";
import { applyRuntimeStateChange, getEntityRuntimeState } from "@/src/server/services/runtimeState";

type TypedClient = SupabaseClient<Database>;
type SortRange = NonNullable<NonNullable<TrapInstance["sort"]>["range"]>;

/**
 * V4-195 (Glyphe à sort) — le sort que le lanceur range dans son glyphe : nommé par la phrase parmi ses sorts connus
 * ou préparés, du 3e niveau au plus et pas au-dessus de l'emplacement du glyphe, avec une charge qui vise une créature
 * ou une zone (pas lui-même). Le sort rangé se lance avec le glyphe : son emplacement est dépensé ici. Coût (QUOTAS) :
 * la fiche du lanceur, les fiches et les noms de ses sorts (un lot chacun), l'état de jeu et son écriture.
 */
export async function rangerLeSortDuGlyphe(
  supabase: TypedClient,
  p: { campaignId: string; casterId: string; callerId: string; text: string; emplacement: number },
): Promise<{ ok: true; range: SortRange } | { ok: false; phrase: string }> {
  const ctx = await resolveCharacterActionContext(supabase, p.casterId, p.campaignId, "fr");
  const sc = ctx?.sheet.spellcasting;
  if (!ctx || !sc) return { ok: false, phrase: "aucun sort à y ranger" };
  // Ses sorts connus ou préparés et ceux de ses aptitudes (comme le grimoire du solo).
  const cles = [...new Set([...(ctx.spellcastingData?.known ?? []).flatMap((k) => (k.ref.kind === "rule" ? [k.ref.key] : [])), ...ctx.sheet.grantedSpells.map((g) => g.key)])];
  const [blocs, noms] = await Promise.all([resolveEntryBlocksInRulesetBatch(supabase, ctx.rulesetId, cles), resolveRuleNames(supabase, ctx.rulesetId, "fr", cles)]);
  const sorts = cles.flatMap((key) => {
    const b = blocs.get(key);
    const casting = zSpellCastingBlockData.safeParse(b?.blocksByType.get("spell_casting"));
    const charge = zEffectsBlockData.safeParse(b?.blocksByType.get("effects"));
    if (!casting.success || !charge.success || charge.data.targets.kind === "self" || charge.data.effects.length === 0) return [];
    return [{ key, nom: noms.get(key) ?? b?.name ?? key, niveau: casting.data.level }];
  });
  const choisi = sortRangeDansLaPhrase(p.text, sorts);
  if (!choisi) return { ok: false, phrase: "la phrase ne nomme aucun sort à y ranger (un sort qui vise une créature ou une zone)" };
  if (!sortRangeAdmis(choisi.niveau, p.emplacement)) return { ok: false, phrase: `${choisi.nom} ne peut pas y être rangé (un sort du 3e niveau au plus, pas au-dessus de l'emplacement du glyphe)` };
  const etat = await getEntityRuntimeState(supabase, p.casterId, p.campaignId);
  const utilises = etat.spell_slots_used[String(choisi.niveau)] ?? 0;
  if (utilises >= (sc.slots[choisi.niveau] ?? 0)) return { ok: false, phrase: `plus d'emplacement de niveau ${choisi.niveau} pour y ranger ${choisi.nom}` };
  await applyRuntimeStateChange(supabase, {
    entityId: p.casterId,
    campaignId: p.campaignId,
    patch: { spell_slots_used: { ...etat.spell_slots_used, [String(choisi.niveau)]: utilises + 1 } },
    note: `Glyphe de garde : ${choisi.nom} rangé dans le glyphe (emplacement de niveau ${choisi.niveau})`,
    actor: "player",
    actorUserId: p.callerId,
  });
  return { ok: true, range: { cle: choisi.key, nom: choisi.nom, niveau: choisi.niveau, attaque: sc.attackBonus } };
}
