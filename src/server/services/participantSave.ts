import "server-only";
import { epuisementDesEtats, malusDEpuisement } from "@/src/core/rules/epuisement";
import { malusDuRetourDuPnj } from "@/src/server/services/malusDuRetour";
import { definitionsDEtatsDeLaCampagne } from "@/src/server/services/definitionsDEtats";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import type { Locale } from "@/src/i18n/request";
import type { BonusDie } from "@/src/core/rules/sheet";
import type { Ability, Skill } from "@/src/core/rules/abilities";
import { monsterSaveBonus } from "@/src/core/rules/targeting";
import { zActionsBlockData, zLegendaryActionsBlockData, zStatBlockBlockData, zTraitsBlockData, type StatBlockBlockData } from "@/src/core/schemas/rule-blocks";
import type { formatFormulaNode } from "@/src/core/formula/format";
import type { CombatParticipantRow } from "@/src/server/repos/combats";
import { resolveCharacterActionContext } from "@/src/server/services/characterActions";
import { getRuleEntryForWorld } from "@/src/server/services/rules";
import { withReceivedAuras } from "@/src/server/services/combatAuras";
import { faitsDeSauvegarde, jetEnSituation, modificateursDesTraits, sauvegardeEnSituation, type SourceDeSauvegarde } from "@/src/core/rules/situation";
import { combinerTous, type Avantage } from "@/src/core/rules/etats";
import { ceQueDonnentSesEffets } from "@/src/core/rules/effetsDuPnj";
import { effectFromRow } from "@/src/core/rules/durableEffects";
import { listFeatureEffectsForBearers } from "@/src/server/repos/activeEffects";
import { entreesDeLaVariante, varianteDeLEtiquette } from "@/src/core/rules/convocation";
import type { CreatureActionPlay, CreatureUsage } from "@/src/core/schemas/rule-blocks/creatureBlocks";
import { dansSonAntre, resistancesDeLaLigne } from "@/src/core/rules/legendaires";

type TypedClient = SupabaseClient<Database>;

/**
 * La sauvegarde d'un participant du combat, et les blocs d'un monstre. Sortis
 * du service des jets ciblés (V3.1-195) : la bascule de tour en a besoin pour
 * le JS répété, et ce service importe celui des combats.
 */

export interface MonsterBlocks {
  statBlock: StatBlockBlockData | null;
  actions: { name: string; description?: string; attack_bonus?: number; damage?: { dice: Parameters<typeof formatFormulaNode>[0]; type?: string }[]; /** V4-258 : ce que l'action fait, en briques. */ play?: CreatureActionPlay }[];
  /** V4-119 : ses traits (le trait « Maîtrise des armes » donne les bottes), lus dans la même entrée. */
  traits: { id?: string; name: string; description?: string; usage?: CreatureUsage }[];
}

export async function loadMonsterBlocks(supabase: TypedClient, params: { worldId: string; ruleKey: string; locale: Locale }): Promise<MonsterBlocks | null> {
  const entry = await getRuleEntryForWorld(supabase, params.worldId, params.ruleKey, params.locale);
  if (!entry) return null;
  const bloc = (type: string) => entry.blocks.find((b) => b.blockType === type)?.data;
  const stat = zStatBlockBlockData.safeParse(bloc("stat_block"));
  const actions = zActionsBlockData.safeParse(bloc("actions"));
  const legendary = zLegendaryActionsBlockData.safeParse(bloc("legendary_actions"));
  const traits = zTraitsBlockData.safeParse(bloc("traits"));
  return {
    traits: traits.success ? traits.data.traits : [],
    statBlock: stat.success ? stat.data : null,
    actions: [...(actions.success ? actions.data.actions : []), ...(legendary.success ? legendary.data.actions : [])],
  };
}

/** V4-258 : ses traits, moins ceux des autres formes quand c'est une créature convoquée sous une forme (l'étiquette de sa ligne la dit). */
export function traitsDeLaLigne<T extends { name: string }>(monstre: { statBlock: StatBlockBlockData | null; traits: T[] }, label: string): T[] {
  return monstre.statBlock?.profile_formulas ? entreesDeLaVariante(monstre.traits, monstre.statBlock, varianteDeLEtiquette(monstre.statBlock, label)) : monstre.traits;
}

/** V4-106 (E6) : ce que les modificateurs en situation de la cible font à sa sauvegarde ; `normal` sans source connue. */
export interface SituationDeSauvegarde {
  avantage: Avantage;
  bonus: number;
  raisons: string[];
}
const SANS_SITUATION: SituationDeSauvegarde = { avantage: "normal", bonus: 0, raisons: [] };

/**
 * Le bonus de sauvegarde d'une cible : un PJ par sa fiche, un monstre par son bloc de stats, sinon 0 (et on le dit).
 * V4-106 (E6) : avec la `source` de la sauvegarde (un sort, les états qu'elle évite), `situation` dit ce qu'y font
 * la fiche du PJ (Résistance naine) ou les traits du monstre (Résistance à la magie), déjà lus ici : aucune lecture de plus.
 */
export async function targetSaveBonus(
  supabase: TypedClient,
  params: { target: CombatParticipantRow; isPc: boolean; ability: string; /** V4-182 : un test de compétence (Acrobaties à l'atterrissage) au lieu d'une sauvegarde. */ skill?: Skill; campaignId: string; worldId: string; locale: Locale; source?: SourceDeSauvegarde }
): Promise<{ bonus: number; hint: string | null; dice: BonusDie[]; situation: SituationDeSauvegarde; /** V4-115 (F3) : ses Résistances légendaires restantes (un monstre qui a le trait). */ legendaire?: number }> {
  const ability = params.ability.toLowerCase();
  const etats = Array.isArray(params.target.conditions) ? params.target.conditions.filter((c): c is string => typeof c === "string") : [];
  const faits = params.source ? faitsDeSauvegarde(params.source, etats, await definitionsDEtatsDeLaCampagne(supabase, params.campaignId)) : null;
  if (params.target.entity_id && params.isPc) {
    const brute = await resolveCharacterActionContext(supabase, params.target.entity_id, params.campaignId, params.locale);
    // V3.1-169 (ADR 0077) : les auras reçues sur le plan (Aura de protection) comptent pour la sauvegarde.
    const ctx = brute ? await withReceivedAuras(supabase, brute, { campaignId: params.campaignId, locale: params.locale, callerIsGm: true }) : null;
    if (params.skill && ctx) {
      const competence = ctx.sheet.skills[params.skill];
      return { bonus: competence.mod, hint: null, dice: competence.dice, situation: SANS_SITUATION };
    }
    const save = ctx?.sheet.savingThrows[ability as keyof typeof ctx.sheet.savingThrows];
    // V3.1-156 (ADR 0074) : un PJ béni ajoute son 1d4, lancé par le serveur avec le d20.
    if (save && ctx) return { bonus: save.mod, hint: null, dice: save.dice, situation: faits ? sauvegardeEnSituation(ctx.sheet, ability as Ability, faits) : SANS_SITUATION };
  }
  if (params.target.rule_key) {
    const monster = await loadMonsterBlocks(supabase, { worldId: params.worldId, ruleKey: params.target.rule_key, locale: params.locale });
    if (monster?.statBlock) {
      const situation = faits ? jetEnSituation(modificateursDesTraits(traitsDeLaLigne(monster, params.target.label)), ["save", `save.${ability}`], faits) : SANS_SITUATION;
      const legendaire = resistancesDeLaLigne(params.target.resources_used, monster.traits.map((t) => ({ ...(t.id ? { id: t.id } : {}), name: t.name, text: t.description ?? "", ...(t.usage ? { usage: t.usage } : {}) })), dansSonAntre(params.target.conditions));
      // V4-94 : son Épuisement (marque de sa ligne) retranche 2 par niveau.
      const epuisement =
        malusDEpuisement(epuisementDesEtats(params.target.conditions as readonly unknown[] | null)) +
        // V4-175 : revenu d'entre les morts (Rappel à la vie), son malus aux Tests d20.
        (await malusDuRetourDuPnj(supabase, { campaignId: params.campaignId, entityId: params.target.entity_id, participantId: params.target.id }));
      // V4-193 : ses effets qui durent (Bénédiction : 1d4 lancé avec le d20). Coût (QUOTAS) : une lecture de ses effets.
      const effets = (await listFeatureEffectsForBearers(supabase, { campaignId: params.campaignId, entityIds: [], participantIds: [params.target.id] })).flatMap((r) => {
        const e = effectFromRow(r, `participant:${params.target.id}`);
        return e ? [e] : [];
      });
      const parSesEffets = effets.length > 0 ? ceQueDonnentSesEffets(effets, `participant:${params.target.id}`).sauvegarde(ability as Ability) : null;
      const situationAvecEffets =
        parSesEffets && parSesEffets.etat !== "normal"
          ? { ...situation, avantage: combinerTous(situation.avantage, parSesEffets.etat), raisons: [...situation.raisons, "ses effets qui durent"] }
          : situation;
      return {
        bonus: monsterSaveBonus(monster.statBlock, ability) + epuisement + (parSesEffets?.valeur ?? 0),
        hint: null,
        dice: parSesEffets?.des ?? [],
        situation: situationAvecEffets,
        ...(legendaire !== undefined ? { legendaire } : {}),
      };
    }
  }
  return { bonus: 0, hint: `Sauvegarde de ${params.target.label} sans fiche ni bloc de stats : bonus compté à 0.`, dice: [], situation: SANS_SITUATION };
}
