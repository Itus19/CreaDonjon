import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import type { Locale } from "@/src/i18n/request";
import { soinsBloques } from "@/src/core/rules/soinsBloques";
import {
  MARQUE_REGENERE_A_ZERO,
  budgetEntame,
  marquesDeDegats,
  periodiqueEmpeche,
  regenerationDesTraits,
  regenererAuDebutDuTour,
  rendreLeBudgetLegendaire,
  typesSubis,
  type ActionLegendaire,
  type TraitLu,
} from "@/src/core/rules/legendaires";
import { idDeCreature } from "@/src/core/rules/actionDeCreature";
import { zStatblockBlockData } from "@/src/core/schemas/blocks/statblock";
import { zLegendaryActionsBlockData, zStatBlockBlockData, zTraitsBlockData } from "@/src/core/schemas/rule-blocks";
import { entreesDeLaVariante, varianteDeLEtiquette } from "@/src/core/rules/convocation";
import { listBlocksByTypeForEntities } from "@/src/server/repos/blocks";
import type { CombatParticipantRow } from "@/src/server/repos/combats";
import { getRuleEntryForWorld } from "@/src/server/services/rules";
import { patchCombatParticipant } from "@/src/server/services/combats";

type TypedClient = SupabaseClient<Database>;

/**
 * V4-115 (F3, D11 + F5) — les créatures légendaires et la régénération à la
 * table, autour des fonctions pures de `legendaires.ts`.
 *
 * Coût (QUOTAS) : la fiche d'une créature (un bloc du wiki, ou l'entrée de
 * règle du monstre) est lue au début de son tour seulement quand il y a de
 * quoi faire (PV sous le maximum, marques de dégâts, budget entamé) ; puis une
 * écriture de sa ligne si quelque chose change. À sa chute à 0 PV, une lecture
 * de sa fiche (pour savoir si elle régénère).
 */

export interface FicheDeCreatureLue {
  traits: TraitLu[];
  legendaires: ActionLegendaire[];
  usesLegendaires?: { count: number; lair_count?: number };
}

function etatsDe(row: Pick<CombatParticipantRow, "conditions">): string[] {
  return Array.isArray(row.conditions) ? row.conditions.filter((c): c is string => typeof c === "string") : [];
}

function usagesDe(row: Pick<CombatParticipantRow, "resources_used">): Record<string, number> {
  const brut = row.resources_used;
  if (typeof brut !== "object" || brut === null || Array.isArray(brut)) return {};
  return Object.fromEntries(Object.entries(brut).filter((e): e is [string, number] => typeof e[1] === "number"));
}

/** Les traits et les actions légendaires d'une ligne : sa fiche allégée du wiki, ou la fiche de monstre du ruleset. */
export async function lireFicheDeCreature(supabase: TypedClient, row: CombatParticipantRow, p: { worldId: string; locale: Locale }): Promise<FicheDeCreatureLue | null> {
  if (row.source_kind === "entity" && row.entity_id) {
    const [bloc] = await listBlocksByTypeForEntities(supabase, [row.entity_id], "statblock");
    const lu = bloc ? zStatblockBlockData.safeParse(bloc.data) : null;
    if (!lu?.success) return null;
    return {
      traits: lu.data.traits,
      legendaires: lu.data.legendary_actions.map((a) => ({ id: a.id ?? idDeCreature(a.name), name: a.name, text: a.text, ...(a.play ? { play: a.play } : {}) })),
    };
  }
  if (row.rule_key) {
    const entree = await getRuleEntryForWorld(supabase, p.worldId, row.rule_key, p.locale);
    if (!entree) return null;
    const bloc = (type: string) => entree.blocks.find((b) => b.blockType === type)?.data;
    const lus = zTraitsBlockData.safeParse(bloc("traits"));
    const leg = zLegendaryActionsBlockData.safeParse(bloc("legendary_actions"));
    // V4-197 (Convocation d'aberration) : une créature convoquée sous une forme n'a que les traits de sa forme (la
    // Régénération du slaad, pas celle du tyrannoeillidé), lue de son étiquette.
    const stat = zStatBlockBlockData.safeParse(bloc("stat_block"));
    const forme = row.summoned_by && stat.success ? varianteDeLEtiquette(stat.data, row.label) : null;
    const traits = lus.success && stat.success && forme ? { success: true as const, data: { traits: entreesDeLaVariante(lus.data.traits, stat.data, forme) } } : lus;
    return {
      traits: traits.success ? traits.data.traits.map((t) => ({ ...(t.id ? { id: t.id } : {}), name: t.name, text: t.description, ...(t.usage ? { usage: t.usage } : {}) })) : [],
      legendaires: leg.success ? leg.data.actions.map((a) => ({ id: a.id ?? idDeCreature(a.name), name: a.name, text: a.description, ...(a.play ? { play: a.play } : {}) })) : [],
      ...(leg.success && leg.data.uses ? { usesLegendaires: leg.data.uses } : {}),
    };
  }
  return null;
}

/** Cette créature régénère-t-elle encore à 0 PV (le troll) ? Lu à sa chute, pour la marque qui la garde dans l'ordre. */
export async function revientDeZero(supabase: TypedClient, row: CombatParticipantRow, p: { worldId: string; locale: Locale }): Promise<boolean> {
  const fiche = await lireFicheDeCreature(supabase, row, p);
  return fiche ? regenerationDesTraits(fiche.traits)?.revientDeZero === true : false;
}

/**
 * Au début du tour d'une créature, à la table : sa Régénération (sauf après les dégâts qui l'en empêchent ;
 * à 0 PV, seulement si elle en porte la marque), ses marques de dégâts subis qui tombent, son budget
 * d'actions légendaires rendu. Une écriture de sa ligne, journalisée et annulable. Rend les faits.
 */
export async function debutDeTourDeCreature(supabase: TypedClient, p: { row: CombatParticipantRow; isPc: boolean; worldId: string; actorUserId: string; locale: Locale }): Promise<string[]> {
  if (p.isPc) return [];
  const etats = etatsDe(p.row);
  const marques = [...marquesDeDegats(etats), ...(etats.includes(MARQUE_REGENERE_A_ZERO) ? [MARQUE_REGENERE_A_ZERO] : [])];
  const usages = usagesDe(p.row);
  const pv = p.row.hp_current ?? 0;
  const pvMax = p.row.hp_max ?? 0;
  const aFaire = marques.length > 0 || budgetEntame(usages) || (pv > 0 && pv < pvMax);
  if (!aFaire) return [];
  const fiche = await lireFicheDeCreature(supabase, p.row, { worldId: p.worldId, locale: p.locale });
  const faits: string[] = [];
  let soin = 0;
  const regen = fiche ? regenerationDesTraits(fiche.traits) : null;
  if (regen && (pv > 0 || etats.includes(MARQUE_REGENERE_A_ZERO))) {
    const subis = typesSubis(etats);
    const d = regenererAuDebutDuTour(regen, { qui: p.row.label, pv, pvMax, subis, soinsBloques: soinsBloques(etats) });
    soin = d.soin;
    if (d.soin > 0 || d.meurt || soinsBloques(etats) || periodiqueEmpeche(regen.brique, subis)) faits.push(d.fait);
  }
  const budgetRendu = fiche && fiche.legendaires.length > 0 && budgetEntame(usages);
  if (soin === 0 && marques.length === 0 && !budgetRendu) return faits;
  await patchCombatParticipant(supabase, {
    participantId: p.row.id,
    patch: {
      ...(soin > 0 ? { hpCurrent: Math.min(pvMax, pv + soin) } : {}),
      ...(marques.length > 0 ? { conditions: etats.filter((c) => !marques.includes(c)) } : {}),
      ...(budgetRendu ? { resourcesUsed: rendreLeBudgetLegendaire(usages) } : {}),
    },
    actorUserId: p.actorUserId,
    note: faits.length > 0 ? faits.join(" ") : `Début du tour de ${p.row.label}`,
  });
  return faits;
}
