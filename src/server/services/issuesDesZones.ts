import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import type { Locale } from "@/src/i18n/request";
import type { CoupDue } from "@/src/core/rules/zones";
import { conditionsWithSource, effetsAvecSource, etatsDeLaLanceuse, saveRuleOutcome } from "@/src/core/rules/forcedSaveFailure";
import { listFeatureEffectsForBearers } from "@/src/server/repos/activeEffects";
import type { CombatParticipantRow } from "@/src/server/repos/combats";
import { resolveCharacterActionContext, type CharacterActionContext } from "@/src/server/services/characterActions";
import { aurasDeLaLanceusePourSauvegardes } from "@/src/server/services/combatAuras";
import { readCombatEffectsForEngine } from "@/src/server/services/engineSigning";
import { etatsDeLaLanceuseCeTour } from "@/src/server/services/etatsAuLancer";

type TypedClient = SupabaseClient<Database>;
type Issue = "fail" | "disadvantage";

/**
 * V4-197 (Auréole) — ce que le lanceur d'une zone qui dure impose à la sauvegarde de chaque tour, comme au lancer
 * (`saveRuleOutcome`) : le type des dégâts du coup vaut ceux du sort. Seulement pour un lanceur qui est un personnage
 * (un PNJ n'a pas ces aptitudes). Coût (QUOTAS) : la fiche du lanceur, une fois par lot ; les effets du combat,
 * seulement s'il a une telle règle. Rend une fonction à appeler pour chaque coup.
 */
export function issuesImposeesParLesZones(
  supabase: TypedClient,
  p: { campaignId: string; combatId: string; lignes: readonly CombatParticipantRow[]; pcEntityIds: ReadonlySet<string>; callerIsGm: boolean; locale?: Locale; /** V4-197 : le solo, au tour des PNJ. */ horsDuTourDeLaLanceuse?: boolean },
): (du: CoupDue, cible: CombatParticipantRow) => Promise<Issue | null> {
  const fiches = new Map<string, Promise<CharacterActionContext | null>>();
  let effets: Promise<Awaited<ReturnType<typeof readCombatEffectsForEngine>>> | null = null;
  // V4-197 (Embuscade magique) : à la table, un coup pendant le tour où la lanceuse a lancé ce sort garde ses états du lancer.
  // En solo, les zones ne frappent ici qu'au tour des PNJ : rien n'est relu.
  const casterConditionsDe = (source: string, regles: Parameters<typeof etatsDeLaLanceuseCeTour>[1]["regles"], spellKey: string, actuels: string[]) =>
    p.horsDuTourDeLaLanceuse || spellKey === ""
      ? Promise.resolve(actuels)
      : etatsDeLaLanceuseCeTour(supabase, { campaignId: p.campaignId, entityId: source, callerIsGm: p.callerIsGm, regles, spellKey, casterConditions: actuels, tour: "table" });
  const etats = (row: CombatParticipantRow | undefined) => (Array.isArray(row?.conditions) ? row.conditions.filter((c): c is string => typeof c === "string") : []);
  return async (du, cible) => {
    const source = du.zone.source;
    if (!du.coup.save || !p.pcEntityIds.has(source)) return null;
    if (!fiches.has(source)) fiches.set(source, resolveCharacterActionContext(supabase, source, p.campaignId, p.locale ?? "fr"));
    const ctx = await fiches.get(source)!;
    const regles = ctx ? ctx.sheet.features.flatMap((f) => f.forcedSaveFailures ?? []) : [];
    if (!ctx || regles.length === 0) return null;
    // Une joueuse ne lit pas les effets d'un monstre : le moteur les lit pour elle (lecture signée, ADR 0073).
    effets ??= p.callerIsGm
      ? listFeatureEffectsForBearers(supabase, { campaignId: p.campaignId, entityIds: [...p.pcEntityIds], participantIds: p.lignes.map((l) => l.id) })
      : readCombatEffectsForEngine(supabase, { campaignId: p.campaignId, combatId: p.combatId });
    const tous = await effets;
    const lanceuse = p.lignes.find((l) => l.entity_id === source);
    const surLanceuse = tous.filter((e) => e.entity_id === source || (lanceuse !== undefined && e.combat_participant_id === lanceuse.id));
    const surCible = tous.filter((e) => (e.entity_id !== null && e.entity_id === cible.entity_id) || e.combat_participant_id === cible.id);
    const dansLAura = await aurasDeLaLanceusePourSauvegardes(supabase, { campaignId: p.campaignId, regles, ctx, lanceuse, cibles: [cible] });
    return saveRuleOutcome(regles, {
      spellKey: du.zone.ruleKey ?? "",
      casterId: source,
      targetConditions: conditionsWithSource(etats(cible), surCible),
      targetEffects: effetsAvecSource(surCible),
      casterConditions: await casterConditionsDe(source, regles, du.zone.ruleKey ?? "", etatsDeLaLanceuse(conditionsWithSource(etats(lanceuse), surLanceuse).map((c) => c.key))),
      casterEffects: ctx.activeEffects.map((e) => e.effectId),
      withinAurasOf: dansLAura.get(cible.id) ?? [],
      spellDamageTypes: du.coup.damage ? [du.coup.damage.damage_type] : [],
    });
  };
}
