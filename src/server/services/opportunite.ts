import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database, Json } from "@/src/types/database";
import type { Locale } from "@/src/i18n/request";
import type { SceneState } from "@/src/core/rules/scene";
import { distance, type Point } from "@/src/core/rules/geometry";
import {
  allongeDuPnj,
  attaquantsDOpportunite,
  paradeRetourneLeCoup,
  reactionDeCa,
  reactionLibreCeRound,
  sortDeLAllonge,
  sortDuContact,
  type Zone,
} from "@/src/core/rules/opportunite";
import { esquiveActive } from "@/src/core/rules/actionsCommunes";
import { DAMAGE_TYPE_LABELS_FR, empecheDAgir, moyenneDegats, npcAttacks, resoudreAttaquePnj, type NpcAttack } from "@/src/core/rules/npcRolls";
import { EMPTY_TURN_USAGE, recordUse, turnStamp, zTurnUsage, type TurnUsage } from "@/src/core/rules/rollWindow";
import { budgetForTurn, ownTurnStamp } from "@/src/core/rules/turnBudget";
import type { ResolvedEffect } from "@/src/core/rules/triggers";
import { zStatblockBlockData, type StatblockBlockData } from "@/src/core/schemas/blocks/statblock";
import { listBlocksByTypeForEntities } from "@/src/server/repos/blocks";
import { getCombatById, listCombatParticipants, updateCombatParticipant, type CombatParticipantRow, type CombatRow } from "@/src/server/repos/combats";
import { getSceneState } from "@/src/server/repos/sceneStates";
import { orderParticipants } from "@/src/server/services/combats";
import { serverRng } from "@/src/server/services/rng";
import { applyResolvedEffects } from "@/src/server/services/targetedRoll";
import { jetsDeConcentration } from "@/src/server/services/concentrationDesPnj";

type TypedClient = SupabaseClient<Database>;

const usageDe = (p: CombatParticipantRow): TurnUsage => {
  const lu = zTurnUsage.safeParse(p.turn_usage);
  return lu.success ? lu.data : EMPTY_TURN_USAGE;
};

const conditionsDe = (p: CombatParticipantRow): string[] => (Array.isArray(p.conditions) ? p.conditions.filter((c): c is string => typeof c === "string") : []);

/** Sa réaction est dépensée : la date du round sur sa ligne (`reaction_at`, ADR 0075). Une écriture. */
export async function depenserReaction(supabase: TypedClient, p: CombatParticipantRow, combat: CombatRow): Promise<void> {
  const usage = recordUse(usageDe(p), { key: null, reaction: true, stamp: turnStamp(combat.round, combat.turn_index) });
  await updateCombatParticipant(supabase, p.id, { turnUsage: usage as unknown as Json });
}

/** La meilleure attaque au contact d'une fiche allégée (celle que `tactiqueDuPnj` prendrait). */
function meilleureAuContact(fiche: StatblockBlockData): NpcAttack | null {
  return [...npcAttacks(fiche.actions).filter((a) => a.melee)].sort((a, b) => moyenneDegats(b) - moyenneDegats(a))[0] ?? null;
}

/** Peut-il réagir ? Debout, ni Neutralisé, ni en fuite, ni rendu (ADR 0122). */
function peutReagir(p: CombatParticipantRow, scene: SceneState | null): boolean {
  if ((p.hp_current ?? 0) <= 0 || empecheDAgir(conditionsDe(p)) !== null) return false;
  const esprit = p.entity_id && scene?.combatMinds ? scene.combatMinds.esprits[p.entity_id] : undefined;
  return !esprit || esprit.etat === "combat";
}

/** Comment le personnage est parti : sur le plan (sa place avant et après), ou d'une zone à l'autre, par présent. */
export type DepartDuPj =
  | { kind: "plan"; avant: Point; apres: Point; at: Readonly<Record<string, Point>> }
  | { kind: "zones"; avant: ReadonlyMap<string, Zone>; apres: ReadonlyMap<string, Zone> };

/**
 * V4-65 — le personnage quitte l'allonge d'ennemis sans s'être désengagé :
 * chacun qui le peut lui porte une attaque d'opportunité (`attaquantsDOpportunite`),
 * jouée par le serveur comme une attaque de son tour (`resoudreAttaquePnj`,
 * `serverRng`, règle 8), payée sur sa réaction du round. Les dégâts passent
 * par le cœur commun (`applyResolvedEffects`) ; touché, le personnage
 * concentré fait son jet de Constitution (`jetsDeConcentration`).
 *
 * Se désengager (V4-66) : `disengaged` sur le budget du tour du personnage.
 * Limite : Bouclier ne s'offre pas contre une attaque d'opportunité (la
 * fenêtre du tour des PNJ ne sait pas encore reprendre un déplacement).
 *
 * Coût (docs/QUOTAS.md) : seulement quand le personnage s'éloigne en combat ;
 * le combat, ses lignes, la scène, les fiches allégées de ceux qu'il quitte ;
 * puis, par attaque portée, une écriture de la ligne de l'attaquant, et les
 * écritures des PV par le cœur commun.
 */
export async function opportunitesContreLePj(
  supabase: TypedClient,
  params: { campaignId: string; callerId: string; combatId: string; pcEntityId: string; depart: DepartDuPj; locale: Locale; scene?: SceneState | null }
): Promise<string[]> {
  const [combat, lignes, scene] = await Promise.all([
    getCombatById(supabase, params.combatId),
    listCombatParticipants(supabase, params.combatId),
    params.scene !== undefined ? Promise.resolve(params.scene) : getSceneState(supabase, params.campaignId),
  ]);
  if (!combat || combat.status !== "running") return [];
  const ordre = orderParticipants(lignes);
  const rangPj = ordre.findIndex((p) => p.entity_id === params.pcEntityId);
  const pj = ordre[rangPj];
  if (!pj) return [];
  const budget = budgetForTurn(usageDe(pj).budget, ownTurnStamp({ round: combat.round, turnIndex: combat.turn_index }, rangPj));

  const ennemis = lignes.filter((p) => p.is_ally !== pj.is_ally && p.entity_id !== null);
  const fiches = new Map<string, StatblockBlockData>();
  if (ennemis.length > 0) {
    for (const b of await listBlocksByTypeForEntities(supabase, ennemis.map((p) => p.entity_id!), "statblock")) {
      const lu = zStatblockBlockData.safeParse(b.data);
      if (lu.success) fiches.set(b.entity_id, lu.data);
    }
  }
  const quitte = (p: CombatParticipantRow, fiche: StatblockBlockData): boolean => {
    if (params.depart.kind === "plan") {
      const ou = params.depart.at[p.id];
      return ou !== undefined && sortDeLAllonge({ avant: distance(ou, params.depart.avant), apres: distance(ou, params.depart.apres), allonge: allongeDuPnj(fiche.actions) });
    }
    const avant = params.depart.avant.get(p.entity_id!);
    const apres = params.depart.apres.get(p.entity_id!);
    return avant !== undefined && apres !== undefined && sortDuContact(avant, apres);
  };
  const ids = attaquantsDOpportunite({
    desengage: budget.disengaged === true,
    menaces: ennemis.flatMap((p) => {
      const fiche = fiches.get(p.entity_id!);
      if (!fiche) return [];
      return [{ id: p.id, sortDeSonAllonge: quitte(p, fiche), reactionLibre: reactionLibreCeRound(usageDe(p), combat.round), peutAgir: peutReagir(p, scene), aUneAttaqueAuContact: meilleureAuContact(fiche) !== null }];
    }),
  });
  if (ids.length === 0) return [];

  const faits: string[] = [];
  const effets: ResolvedEffect[] = [];
  const coups: number[] = [];
  let pv = pj.hp_current ?? 0;
  const esquive = esquiveActive(Array.isArray(pj.conditions) ? pj.conditions.filter((c): c is string => typeof c === "string") : []);
  for (const id of ids) {
    if (pv <= 0) break;
    const p = lignes.find((l) => l.id === id)!;
    const attaque = meilleureAuContact(fiches.get(p.entity_id!)!)!;
    // V4-66 : le personnage qui esquive (Esquiver, puis il recule) subit l'attaque au désavantage.
    const jet = resoudreAttaquePnj(attaque, pj.ac, serverRng, {}, esquive ? "disadvantage" : "normal");
    await depenserReaction(supabase, p, combat);
    const types = [...new Set(attaque.damage.map((d) => DAMAGE_TYPE_LABELS_FR[d.type] ?? d.type))].join(" et ");
    const verdict = jet.touche === null ? "" : jet.touche ? ` contre CA ${pj.ac} — touché` : ` contre CA ${pj.ac} — raté`;
    faits.push(
      `${pj.label} quitte l'allonge de ${p.label} : attaque d'opportunité avec ${attaque.name}${esquive ? " (esquive : désavantage)" : ""}, ${jet.total} (dé : ${jet.naturel})${verdict}` +
        `${jet.critique ? " — critique" : ""}.` +
        (jet.touche ? ` Dégâts : ${jet.degats}${types ? ` ${types}` : ""}.` : "")
    );
    if (jet.touche && jet.degats > 0) {
      effets.push({ action: "deal_damage", who: `participant:${pj.id}`, amount: jet.degats });
      pv = Math.max(0, pv - jet.degats);
      coups.push(jet.degats);
    }
  }
  if (effets.length === 0) return faits;
  const { changes } = await applyResolvedEffects(supabase, {
    campaignId: params.campaignId,
    callerId: params.callerId,
    actor: null,
    scene,
    spend: null,
    effects: effets,
    note: "Attaque d'opportunité",
    fromEventId: null,
    combatId: combat.id,
    participants: lignes,
  });
  faits.push(...changes);
  if (pj.entity_id) {
    faits.push(...(await jetsDeConcentration(supabase, { campaignId: params.campaignId, callerId: params.callerId, pjEntityId: pj.entity_id, pjLabel: pj.label, coups, aTerre: pv <= 0, locale: params.locale })));
  }
  return faits;
}

/**
 * V4-65 — la réaction de bloc de stats qui ajoute à la CA (Parade) : quand le
 * coup du personnage touche un PNJ ou un monstre qui la porte, le serveur la
 * joue s'il le peut (réaction libre ce round, debout, arme en main quand le
 * texte le demande, attaque au corps à corps quand le texte le demande) et
 * seulement si elle fait rater le coup (`paradeRetourneLeCoup`) : le moteur
 * ne gaspille pas sa réaction. Une par round, datée sur sa ligne.
 *
 * Coût : seulement quand une attaque du personnage touche, en combat ; la
 * scène, le combat, ses lignes, la fiche allégée de la cible ; une écriture
 * si la parade joue.
 */
export async function paradeDuPnj(
  supabase: TypedClient,
  params: { campaignId: string; targetId: string; total: number; naturel: number; critRange: number; ca: number; corpsACorps: boolean }
): Promise<{ fait: string; ca: number } | null> {
  const scene = await getSceneState(supabase, params.campaignId);
  if (!scene?.activeCombatId) return null;
  const [combat, lignes] = await Promise.all([getCombatById(supabase, scene.activeCombatId), listCombatParticipants(supabase, scene.activeCombatId)]);
  if (!combat || combat.status !== "running") return null;
  const cible = params.targetId.startsWith("participant:")
    ? lignes.find((p) => p.id === params.targetId.slice("participant:".length))
    : lignes.find((p) => p.entity_id !== null && `entity:${p.entity_id}` === params.targetId);
  if (!cible?.entity_id || !peutReagir(cible, scene) || !reactionLibreCeRound(usageDe(cible), combat.round)) return null;
  const bloc = (await listBlocksByTypeForEntities(supabase, [cible.entity_id], "statblock"))[0];
  const fiche = bloc ? zStatblockBlockData.safeParse(bloc.data) : null;
  if (!fiche?.success) return null;
  const reaction = reactionDeCa(fiche.data.reactions);
  if (!reaction) return null;
  if (reaction.corpsACorpsSeulement && !params.corpsACorps) return null;
  if (reaction.armeEnMain && meilleureAuContact(fiche.data) === null) return null;
  if (!paradeRetourneLeCoup({ total: params.total, naturel: params.naturel, critRange: params.critRange, ca: params.ca, bonus: reaction.bonus })) return null;
  await depenserReaction(supabase, cible, combat);
  const ca = params.ca + reaction.bonus;
  return { fait: `${cible.label} réagit (${reaction.nom} : +${reaction.bonus} à la CA, ${ca}) : le coup est paré.`, ca };
}

