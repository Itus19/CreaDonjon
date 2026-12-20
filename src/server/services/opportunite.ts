import "server-only";
import { epuisementDesEtats, malusDEpuisement } from "@/src/core/rules/epuisement";
import { cauchemarDeLaHorde } from "@/src/server/services/rodeurEnCombat";
import { definitionsDEtatsDeLaCampagne } from "@/src/server/services/definitionsDEtats";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database, Json } from "@/src/types/database";
import type { Locale } from "@/src/i18n/request";
import type { SceneState } from "@/src/core/rules/scene";
import { distance, type Point } from "@/src/core/rules/geometry";
import {
  allongeDuPnj,
  attaquantsDOpportunite,
  BONUS_DE_BOUCLIER,
  paradeRetourneLeCoup,
  reactionDeCa,
  reactionLibreCeRound,
  sortDeLAllongeSurLeTrajet,
  sortDuContact,
  type Zone,
} from "@/src/core/rules/opportunite";
import { esquiveActive, SHIELD_MARKER } from "@/src/core/rules/actionsCommunes";
import { DAMAGE_TYPE_LABELS_FR, moyenneDegats, npcAttacks, resoudreAttaquePnj, type NpcAttack } from "@/src/core/rules/npcRolls";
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
import { fenetreSurAttaqueDePnj } from "@/src/server/services/soloRollWindow";
import { getOrOpenSessionForCampaign } from "@/src/server/services/sessions";
import { insertSessionEvent, nextEventSeq } from "@/src/server/repos/sessions";

type TypedClient = SupabaseClient<Database>;

// V4-109 : la réaction d'un participant vit dans `reactionDuParticipant.ts` (sans cycle d'import) ; ré-exportée ici.
export { depenserReaction, peutReagir, usageDe } from "@/src/server/services/reactionDuParticipant";
import { depenserReaction, peutReagir, usageDe } from "@/src/server/services/reactionDuParticipant";
import { depenserUneTeteReactive, etatDesTetes, reactionDOpportunite, tetesMultiplesDe, tetesReactivesDe } from "@/src/core/rules/tetesMultiples";
import type { DefinitionsDEtats } from "@/src/core/rules/etats";
import { opportuniteInterdite } from "@/src/core/rules/barbare";
import { alliesDuDetournement, detournementDe, deviationDe, deviationDeclenchee, lancerLesDegats, poursuiteDe, poursuiteDeclenchee, tailleDeLaLigne } from "@/src/core/rules/declencheursDeMonstre";
import { arriveeDansLaPiece, vuDansLaPiece } from "@/src/core/rules/teleportation";
import { creatureResourcesFrom, depenserUsage, usagesRestants } from "@/src/core/rules/creatureRecharge";
import { rollDice } from "@/src/core/dice/roll";
import type { SpacePlan } from "@/src/core/worldgen/spacePlan";
import { sanctuaireDe } from "@/src/core/rules/renfortsPnj";
import { deNom } from "@/src/core/rules/conduite";

/** V4-130 : une créature stupéfiée par un Coup brutal ne fait pas d'attaque d'opportunité. */
function peutFrapperEnOpportunite(p: CombatParticipantRow, scene: Parameters<typeof peutReagir>[1], definitions: DefinitionsDEtats): boolean {
  const etats = Array.isArray(p.conditions) ? p.conditions.filter((c): c is string => typeof c === "string") : [];
  return peutReagir(p, scene, definitions) && !opportuniteInterdite(etats);
}

/** La meilleure attaque au contact d'une fiche allégée (celle que `tactiqueDuPnj` prendrait). */
function meilleureAuContact(fiche: StatblockBlockData): NpcAttack | null {
  return [...npcAttacks(fiche.actions).filter((a) => a.melee)].sort((a, b) => moyenneDegats(b) - moyenneDegats(a))[0] ?? null;
}


/** Comment le personnage est parti : sur le plan (sa place avant et après), ou d'une zone à l'autre, par présent. */
export type DepartDuPj =
  | { kind: "plan"; avant: Point; apres: Point; at: Readonly<Record<string, Point>>; /** Le chemin marché, qui contourne le mobilier (`walkPath`) ; à défaut, la ligne droite. */ trajet?: readonly Point[] }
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
 * Un coup qui touche ouvre la fenêtre de réaction du personnage (Bouclier) ;
 * sa reprise est `reprendreOpportunites`.
 *
 * Coût (docs/QUOTAS.md) : seulement quand le personnage s'éloigne en combat ;
 * le combat, ses lignes, la scène, les fiches allégées de ceux qu'il quitte ;
 * puis, par attaque portée, une écriture de la ligne de l'attaquant, et les
 * écritures des PV par le cœur commun.
 */
/**
 * V4-184 (Têtes réactives de l'hydre) : la réaction qui porte une attaque d'opportunité, la sienne ou une de plus
 * par tête vivante au-delà de la première ; `null` : plus aucune ce round.
 */
function reactionPourLOpportunite(p: CombatParticipantRow, fiche: StatblockBlockData, round: number): "ordinaire" | "parTete" | null {
  const usage = usageDe(p);
  const libre = reactionLibreCeRound(usage, round);
  if (libre || !tetesReactivesDe(fiche.traits)) return libre ? "ordinaire" : null;
  const profil = tetesMultiplesDe(fiche.traits);
  const etats = Array.isArray(p.conditions) ? p.conditions.filter((c): c is string => typeof c === "string") : [];
  const vivantes = profil ? etatDesTetes(etats, profil, p.hp_max ?? 0).vivantes : 1;
  return reactionDOpportunite({ reactionLibre: false, once: usage.once, round, vivantes });
}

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
      return ou !== undefined && sortDeLAllongeSurLeTrajet({ trajet: params.depart.trajet ?? [params.depart.avant, params.depart.apres], ennemi: ou, allonge: allongeDuPnj(fiche.actions) });
    }
    const avant = params.depart.avant.get(p.entity_id!);
    const apres = params.depart.apres.get(p.entity_id!);
    return avant !== undefined && apres !== undefined && sortDuContact(avant, apres);
  };
  const definitions = await definitionsDEtatsDeLaCampagne(supabase, params.campaignId);
  const ids = attaquantsDOpportunite({
    desengage: budget.disengaged === true,
    menaces: ennemis.flatMap((p) => {
      const fiche = fiches.get(p.entity_id!);
      if (!fiche) return [];
      return [{ id: p.id, sortDeSonAllonge: quitte(p, fiche), reactionLibre: reactionPourLOpportunite(p, fiche, combat.round) !== null, peutAgir: peutFrapperEnOpportunite(p, scene, definitions), aUneAttaqueAuContact: meilleureAuContact(fiche) !== null }];
    }),
  });
  if (ids.length === 0) return [];
  return porterLesCoups(supabase, { campaignId: params.campaignId, callerId: params.callerId, locale: params.locale }, { combat, lignes, scene, pj, fiches }, ids, null);
}

/**
 * V4-67 (CAP §2 ter) — le personnage avance sur le plan et entre dans
 * l'allonge d'un PNJ qui se tenait prêt (`scene.actionsPreparees`, déclencheur
 * « approche ») : celui-ci frappe avec sa réaction, comme une attaque
 * d'opportunité (même jet serveur, même fenêtre de Bouclier). Rend les faits et
 * les participants dont l'action est partie (l'appelant les retire de la scène).
 *
 * Coût : seulement quand un PNJ du combat se tient prêt et que le personnage
 * avance ; le combat, ses lignes, les fiches allégées de ceux qui guettent ;
 * puis ce que coûtent les coups.
 */
export async function pretsContreLePj(
  supabase: TypedClient,
  params: { campaignId: string; callerId: string; combatId: string; pcEntityId: string; avant: Point; apres: Point; at: Readonly<Record<string, Point>>; locale: Locale; scene: SceneState }
): Promise<{ faits: string[]; declenches: string[] }> {
  const guetteurs = (params.scene.actionsPreparees ?? []).filter((p) => p.combatId === params.combatId && p.declencheur === "approche" && p.action === "attaque");
  if (guetteurs.length === 0) return { faits: [], declenches: [] };
  const [combat, lignes] = await Promise.all([getCombatById(supabase, params.combatId), listCombatParticipants(supabase, params.combatId)]);
  if (!combat || combat.status !== "running") return { faits: [], declenches: [] };
  const pj = lignes.find((p) => p.entity_id === params.pcEntityId);
  if (!pj) return { faits: [], declenches: [] };
  const candidats = lignes.filter((p) => p.is_ally !== pj.is_ally && p.entity_id !== null && guetteurs.some((g) => g.participantId === p.id));
  const fiches = new Map<string, StatblockBlockData>();
  for (const b of candidats.length > 0 ? await listBlocksByTypeForEntities(supabase, candidats.map((p) => p.entity_id!), "statblock") : []) {
    const lu = zStatblockBlockData.safeParse(b.data);
    if (lu.success) fiches.set(b.entity_id, lu.data);
  }
  const definitions = await definitionsDEtatsDeLaCampagne(supabase, params.campaignId);
  const ids = candidats.flatMap((p) => {
    const fiche = fiches.get(p.entity_id!);
    const ou = params.at[p.id];
    if (!fiche || !ou) return [];
    const allonge = allongeDuPnj(fiche.actions);
    const entre = distance(params.avant, ou) > allonge + 0.01 && distance(params.apres, ou) <= allonge + 0.01;
    const libre = peutFrapperEnOpportunite(p, params.scene, definitions) && reactionLibreCeRound(usageDe(p), combat.round) && meilleureAuContact(fiche) !== null;
    return entre && libre ? [p.id] : [];
  });
  if (ids.length === 0) return { faits: [], declenches: [] };
  const faits = await porterLesCoups(supabase, { campaignId: params.campaignId, callerId: params.callerId, locale: params.locale }, { combat, lignes, scene: params.scene, pj, fiches, preparee: true }, ids, null);
  return { faits, declenches: ids };
}

/**
 * V4-184 — la Poursuite du nalfeshnie : le personnage finit son pas sur le plan à 36 m au plus d'un ennemi qui
 * a cette réaction, le voit, et n'est pas déjà à 3 m de lui : celui-ci se téléporte (Téléport, 36 m, une place
 * libre qu'il voit) au plus près du personnage, à 3 m au plus. Sa réaction est dépensée. Rend les faits et les
 * places nouvelles (l'appelant recalcule les zones). Coût : seulement quand le personnage bouge en combat sur le
 * plan ; le combat, ses lignes, les fiches allégées des ennemis ; une écriture de place et de réaction par poursuite.
 */
export async function poursuitesContreLePj(
  supabase: TypedClient,
  params: { campaignId: string; callerId: string; combatId: string; pcEntityId: string; apres: Point; at: Readonly<Record<string, Point>>; plan: SpacePlan; scene: SceneState }
): Promise<{ faits: string[]; places: Record<string, Point> }> {
  const rien = { faits: [], places: {} };
  const [combat, lignes] = await Promise.all([getCombatById(supabase, params.combatId), listCombatParticipants(supabase, params.combatId)]);
  if (!combat || combat.status !== "running") return rien;
  const pj = lignes.find((p) => p.entity_id === params.pcEntityId);
  if (!pj) return rien;
  const candidats = lignes.filter((p) => p.is_ally !== pj.is_ally && p.entity_id !== null && (p.hp_current ?? 0) > 0 && params.at[p.id] !== undefined);
  if (candidats.length === 0) return rien;
  const profils = new Map<string, NonNullable<ReturnType<typeof poursuiteDe>>>();
  for (const b of await listBlocksByTypeForEntities(supabase, [...new Set(candidats.map((p) => p.entity_id!))], "statblock")) {
    const lu = zStatblockBlockData.safeParse(b.data);
    const profil = lu.success ? poursuiteDe(lu.data.reactions, lu.data.actions) : null;
    if (profil) profils.set(b.entity_id, profil);
  }
  if (profils.size === 0) return rien;
  const definitions = await definitionsDEtatsDeLaCampagne(supabase, params.campaignId);
  const at: Record<string, Point> = { ...params.at, [pj.id]: params.apres };
  const faits: string[] = [];
  const places: Record<string, Point> = {};
  for (const p of candidats) {
    const profil = profils.get(p.entity_id!);
    const ici = at[p.id];
    if (!profil || !ici) continue;
    const declenchee = poursuiteDeclenchee(profil, {
      distance: distance(ici, params.apres),
      voit: vuDansLaPiece(params.plan, ici, params.apres),
      reactionLibre: peutReagir(p, params.scene, definitions) && reactionLibreCeRound(usageDe(p), combat.round),
    });
    if (!declenchee) continue;
    const arrivee = arriveeDansLaPiece({ plan: params.plan, at, moiId: p.id, porteeM: profil.saut, vise: { pres: params.apres } });
    if (!arrivee || distance(arrivee, params.apres) > profil.pres + 0.01) continue;
    await depenserReaction(supabase, p, combat, params.callerId);
    await updateCombatParticipant(supabase, p.id, { position: arrivee });
    at[p.id] = arrivee;
    places[p.id] = arrivee;
    faits.push(`${p.label} réagit (${profil.nom}) et se téléporte à côté ${deNom(pj.label)}.`);
  }
  return { faits, places };
}

/**
 * V4-184 — Dévier le projectile (géant de pierre, réaction, Recharge 5-6) : touché par l'attaque à distance du
 * personnage, dans un type qu'il dévie (contondant, perforant, tranchant), il réduit les dégâts de 1d10 + 6 (dés
 * du serveur). Réduits à 0, il renvoie la force du coup au personnage (le tireur, qu'il voit) : sauvegarde de
 * Dextérité DD 17 au d20 du serveur, ratée 1d10 + 6 force. Sa réaction et sa recharge sont dépensées.
 * `null` : pas de déviation. Coût : la scène, le combat et ses lignes, la fiche de la cible ; deux écritures.
 */
export async function devierLeProjectile(
  supabase: TypedClient,
  params: { campaignId: string; callerId: string; targetId: string; degats: number; aDistance: boolean; type: string | null; tireur: { cle: string; nom: string; sauvegardeDex: number } }
): Promise<{ degats: number; faits: string[]; effets: ResolvedEffect[] } | null> {
  if (!params.aDistance || params.degats <= 0 || !params.type) return null;
  const scene = await getSceneState(supabase, params.campaignId);
  if (!scene?.activeCombatId) return null;
  const [combat, lignes] = await Promise.all([getCombatById(supabase, scene.activeCombatId), listCombatParticipants(supabase, scene.activeCombatId)]);
  if (!combat || combat.status !== "running") return null;
  const geant = params.targetId.startsWith("participant:")
    ? lignes.find((p) => p.id === params.targetId.slice("participant:".length))
    : lignes.find((p) => p.entity_id !== null && `entity:${p.entity_id}` === params.targetId);
  if (!geant?.entity_id) return null;
  const [bloc] = await listBlocksByTypeForEntities(supabase, [geant.entity_id], "statblock");
  const fiche = bloc ? zStatblockBlockData.safeParse(bloc.data) : null;
  if (!fiche?.success) return null;
  const profil = deviationDe(fiche.data.reactions);
  if (!profil || !deviationDeclenchee(profil, { aDistance: params.aDistance, type: params.type, degats: params.degats })) return null;
  const utilises = (geant.resources_used ?? {}) as Record<string, number>;
  const ressource = profil.usage ? creatureResourcesFrom(fiche.data.reactions).find((r) => r.key === profil.usage) : undefined;
  if (ressource && usagesRestants(utilises, ressource) <= 0) return null;
  if (!peutReagir(geant, scene, await definitionsDEtatsDeLaCampagne(supabase, params.campaignId)) || !reactionLibreCeRound(usageDe(geant), combat.round)) return null;
  await depenserReaction(supabase, geant, combat, params.callerId);
  if (ressource) await updateCombatParticipant(supabase, geant.id, { resourcesUsed: depenserUsage(utilises, ressource.key) as unknown as Json });
  const [reduite] = lancerLesDegats([profil.reduction], serverRng);
  const reste = Math.max(0, params.degats - reduite!.montant);
  const faits = [`${geant.label} réagit (${profil.nom}) : il dévie le projectile, les dégâts baissent de ${reduite!.montant} (${params.degats} → ${reste}).`];
  const effets: ResolvedEffect[] = [];
  if (reste === 0 && profil.renvoi) {
    const de = rollDice(1, 20, serverRng).total;
    const total = de + params.tireur.sauvegardeDex;
    const reussi = total >= profil.renvoi.dd;
    const [renvoi] = lancerLesDegats([profil.renvoi.degats], serverRng);
    const lu = `sauvegarde de ${ABILITY_FR[profil.renvoi.ability]} : ${total} (dé : ${de}) contre DD ${profil.renvoi.dd}`;
    if (reussi) faits.push(`Il renvoie la force du coup sur ${params.tireur.nom} (${lu}) : réussie, sans dégâts.`);
    else {
      faits.push(`Il renvoie la force du coup sur ${params.tireur.nom} (${lu}) : ratée, ${renvoi!.montant} dégâts de force.`);
      effets.push({ action: "deal_damage", who: params.tireur.cle, amount: renvoi!.montant, damage_type: profil.renvoi.degats.type });
    }
  }
  return { degats: reste, faits, effets };
}

const ABILITY_FR: Readonly<Record<string, string>> = { str: "Force", dex: "Dextérité", con: "Constitution", int: "Intelligence", wis: "Sagesse", cha: "Charisme" };

interface ContexteDesCoups {
  combat: CombatRow;
  lignes: CombatParticipantRow[];
  scene: SceneState | null;
  pj: CombatParticipantRow;
  fiches: ReadonlyMap<string, StatblockBlockData>;
  /** V4-67 : ces coups sont des actions préparées (Se tenir prêt), pas des attaques d'opportunité. */
  preparee?: true;
}

/**
 * Les attaques d'opportunité de `ids`, dans l'ordre, puis leurs dégâts d'un seul passage par le cœur commun.
 * Un coup qui touche ouvre la fenêtre de réaction du personnage (Bouclier, V3.2-221) : les dégâts acquis
 * jusque-là s'appliquent, ce coup et ceux qui restent attendent la reprise (`reprendreOpportunites`).
 * `dejaPorte` : les dégâts du coup tranché par la reprise.
 */
async function porterLesCoups(
  supabase: TypedClient,
  base: { campaignId: string; callerId: string; locale: Locale },
  ctx: ContexteDesCoups,
  ids: readonly string[],
  dejaPorte: number | null
): Promise<string[]> {
  const { combat, lignes, scene, pj } = ctx;
  const faits: string[] = [];
  const effets: ResolvedEffect[] = [];
  const coups: number[] = [];
  let pv = pj.hp_current ?? 0;
  const blesser = (degats: number) => {
    effets.push({ action: "deal_damage", who: `participant:${pj.id}`, amount: degats });
    pv = Math.max(0, pv - degats);
    coups.push(degats);
  };
  if (dejaPorte !== null && dejaPorte > 0) blesser(dejaPorte);
  // V4-66 : le personnage qui esquive (Esquiver, puis il recule) subit les attaques au désavantage.
  const definitions = await definitionsDEtatsDeLaCampagne(supabase, base.campaignId);
  const esquive = esquiveActive(Array.isArray(pj.conditions) ? pj.conditions.filter((c): c is string => typeof c === "string") : []);
  // V4-173 (Cauchemar de la horde) : les attaques d'opportunité contre le rôdeur ont le Désavantage (pas les actions préparées).
  const horde = !ctx.preparee && (await cauchemarDeLaHorde(supabase, { entityId: pj.entity_id, campaignId: base.campaignId, locale: base.locale }));
  const desavantage = esquive || horde;
  const pourquoi = esquive ? " (esquive : désavantage)" : horde ? " (Cauchemar de la horde : désavantage)" : "";
  for (const [i, id] of ids.entries()) {
    if (pv <= 0) break;
    const p = lignes.find((l) => l.id === id);
    const fiche = p?.entity_id ? ctx.fiches.get(p.entity_id) : undefined;
    const attaque = fiche ? meilleureAuContact(fiche) : null;
    const reaction = p && fiche ? (ctx.preparee ? (reactionLibreCeRound(usageDe(p), combat.round) ? "ordinaire" : null) : reactionPourLOpportunite(p, fiche, combat.round)) : null;
    if (!p || !attaque || !peutFrapperEnOpportunite(p, scene, definitions) || reaction === null) continue;
    // V4-94 : son Épuisement (marque de sa ligne) retranche 2 par niveau.
    const epuise = malusDEpuisement(epuisementDesEtats(p.conditions as readonly unknown[] | null));
    const jet = resoudreAttaquePnj(epuise !== 0 ? { ...attaque, attackBonus: attaque.attackBonus + epuise } : attaque, pj.ac, serverRng, {}, desavantage ? "disadvantage" : "normal");
    if (reaction === "ordinaire") await depenserReaction(supabase, p, combat, base.callerId);
    else {
      const usage = usageDe(p);
      const apres = { ...usage, once: depenserUneTeteReactive(usage.once, combat.round) };
      await updateCombatParticipant(supabase, p.id, { turnUsage: apres as unknown as Json });
      p.turn_usage = apres as unknown as CombatParticipantRow["turn_usage"];
      faits.push(`${p.label} frappe d'une autre tête (Têtes réactives).`);
    }
    const types = [...new Set(attaque.damage.map((d) => DAMAGE_TYPE_LABELS_FR[d.type] ?? d.type))].join(" et ");
    const phrase = ctx.preparee
      ? `${pj.label} arrive à la portée de ${p.label}, qui tenait une attaque prête : coup avec ${attaque.name}${pourquoi}, ${jet.total} (dé : ${jet.naturel})`
      : `${pj.label} quitte l'allonge de ${p.label} : attaque d'opportunité avec ${attaque.name}${pourquoi}, ${jet.total} (dé : ${jet.naturel})`;
    let touche = jet.touche;
    // Touché : le personnage peut-il réagir (Bouclier) ? Le serveur demande, il ne lance pas d'office (décision du 7 décembre).
    if (touche && pj.entity_id && pj.ac !== null) {
      const fenetre = await fenetreSurAttaqueDePnj(supabase, {
        campaignId: base.campaignId,
        callerId: base.callerId,
        locale: base.locale,
        pcEntityId: pj.entity_id,
        pnjParticipantId: p.id,
        label: ctx.preparee ? `${p.label} : action préparée` : `${p.label} : attaque d'opportunité`,
        natural: jet.naturel,
        total: jet.total,
        ac: pj.ac,
        critRange: 20,
        opportunite: { degats: jet.degats, types, critique: jet.critique, phrase: `${phrase} contre CA ${pj.ac}`, restants: ids.slice(i + 1) },
      });
      if (fenetre.kind === "window") {
        faits.push(`${phrase} contre CA ${pj.ac} : le coup attend la réaction de ${pj.label}.`);
        break;
      }
      touche = fenetre.touche;
    }
    faits.push(`${phrase}${verdictDuCoup({ touche, ca: pj.ac, critique: jet.critique, degats: jet.degats, types })}`);
    if (touche && jet.degats > 0) blesser(jet.degats);
  }
  if (effets.length === 0) return faits;
  const { changes } = await applyResolvedEffects(supabase, {
    campaignId: base.campaignId,
    callerId: base.callerId,
    actor: null,
    scene,
    spend: null,
    effects: effets,
    note: ctx.preparee ? "Action préparée" : "Attaque d'opportunité",
    fromEventId: null,
    combatId: combat.id,
    participants: lignes,
  });
  faits.push(...changes);
  if (pj.entity_id) {
    faits.push(...(await jetsDeConcentration(supabase, { campaignId: base.campaignId, callerId: base.callerId, pjEntityId: pj.entity_id, pjLabel: pj.label, coups, aTerre: pv <= 0, locale: base.locale })));
  }
  return faits;
}

/** La fin de la phrase d'un coup : « contre CA 13 — touché — critique. Dégâts : 7 tranchants. » */
function verdictDuCoup(c: { touche: boolean | null; ca: number | null; critique: boolean; degats: number; types: string }): string {
  const verdict = c.touche === null ? "" : c.touche ? ` contre CA ${c.ca} — touché` : ` contre CA ${c.ca} — raté`;
  return `${verdict}${c.touche && c.critique ? " — critique" : ""}.` + (c.touche ? ` Dégâts : ${c.degats}${c.types ? ` ${c.types}` : ""}.` : "");
}

/**
 * V4-65 — la reprise d'une attaque d'opportunité suspendue par la réaction du personnage (origine
 * `solo_opportunity`) : le coup tranché par le jet modifié (Bouclier : +5 à la CA), puis les attaques
 * d'opportunité qui restaient, comme au départ. Le tout s'écrit au journal de la partie (le fil le montre).
 *
 * Coût : la scène, le combat, ses lignes, les fiches allégées de ceux qui restent ; puis comme au départ ;
 * une ligne de journal.
 */
export async function reprendreOpportunites(
  supabase: TypedClient,
  params: {
    campaignId: string;
    callerId: string;
    locale: Locale;
    pcEntityId: string;
    touche: boolean;
    opportunite: { degats: number; types: string; critique: boolean; phrase: string; restants: string[] };
  }
): Promise<string[]> {
  const scene = await getSceneState(supabase, params.campaignId);
  const combatId = scene?.activeCombatId;
  const [combat, lignes] = combatId ? await Promise.all([getCombatById(supabase, combatId), listCombatParticipants(supabase, combatId)]) : [null, []];
  const pj = lignes.find((p) => p.entity_id === params.pcEntityId);
  const o = params.opportunite;
  const faits = [`${o.phrase}${params.touche ? ` — touché${o.critique ? " — critique" : ""}. Dégâts : ${o.degats}${o.types ? ` ${o.types}` : ""}.` : " — raté."}`];
  if (combat && combat.status === "running" && pj) {
    const fiches = new Map<string, StatblockBlockData>();
    const restants = lignes.filter((p) => o.restants.includes(p.id) && p.entity_id !== null);
    if (restants.length > 0) {
      for (const b of await listBlocksByTypeForEntities(supabase, restants.map((p) => p.entity_id!), "statblock")) {
        const lu = zStatblockBlockData.safeParse(b.data);
        if (lu.success) fiches.set(b.entity_id, lu.data);
      }
    }
    faits.push(...(await porterLesCoups(supabase, params, { combat, lignes, scene, pj, fiches }, o.restants, params.touche ? o.degats : null)));
  }
  const sessionId = await getOrOpenSessionForCampaign(supabase, params.campaignId);
  await insertSessionEvent(supabase, {
    sessionId,
    seq: await nextEventSeq(supabase, sessionId),
    kind: "rule_application",
    actor: "system",
    actorUserId: null,
    payload: { __v: 1, source: "opportunity", ...(combatId ? { combat_id: combatId } : {}), changes_text: faits, hints_text: [], ignored_text: [] } as unknown as Json,
  });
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
  params: { campaignId: string; callerId: string; targetId: string; total: number; naturel: number; critRange: number; ca: number; corpsACorps: boolean }
): Promise<{ fait: string; ca: number } | null> {
  const scene = await getSceneState(supabase, params.campaignId);
  if (!scene?.activeCombatId) return null;
  const [combat, lignes] = await Promise.all([getCombatById(supabase, scene.activeCombatId), listCombatParticipants(supabase, scene.activeCombatId)]);
  if (!combat || combat.status !== "running") return null;
  const cible = params.targetId.startsWith("participant:")
    ? lignes.find((p) => p.id === params.targetId.slice("participant:".length))
    : lignes.find((p) => p.entity_id !== null && `entity:${p.entity_id}` === params.targetId);
  if (!cible?.entity_id) return null;
  // V4-140 : son Bouclier, lancé plus tôt dans ce round, tient jusqu'au début de son prochain tour (+5, sans réaction de plus).
  const etatsCible = Array.isArray(cible.conditions) ? cible.conditions.filter((c): c is string => typeof c === "string") : [];
  if (etatsCible.includes(SHIELD_MARKER)) {
    if (!paradeRetourneLeCoup({ total: params.total, naturel: params.naturel, critRange: params.critRange, ca: params.ca, bonus: BONUS_DE_BOUCLIER })) return null;
    return { fait: `Le Bouclier de ${cible.label} tient encore (+${BONUS_DE_BOUCLIER} à la CA, ${params.ca + BONUS_DE_BOUCLIER}) : le coup est arrêté.`, ca: params.ca + BONUS_DE_BOUCLIER };
  }
  if (!peutReagir(cible, scene, await definitionsDEtatsDeLaCampagne(supabase, params.campaignId)) || !reactionLibreCeRound(usageDe(cible), combat.round)) return null;
  const bloc = (await listBlocksByTypeForEntities(supabase, [cible.entity_id], "statblock"))[0];
  const fiche = bloc ? zStatblockBlockData.safeParse(bloc.data) : null;
  if (!fiche?.success) return null;
  const reaction = reactionDeCa(fiche.data.reactions);
  if (!reaction) return null;
  if (reaction.corpsACorpsSeulement && !params.corpsACorps) return null;
  if (reaction.armeEnMain && meilleureAuContact(fiche.data) === null) return null;
  // V4-139 : Bouclier en réaction compte ses utilisations du jour ; V4-140 : sous la clé de l'action quand elle les partage.
  const utilises = typeof cible.resources_used === "object" && cible.resources_used !== null && !Array.isArray(cible.resources_used) ? (cible.resources_used as Record<string, number>) : {};
  const dejaBouclier = reaction.bouclier ? (utilises[reaction.bouclier.cle] ?? 0) : 0;
  if (reaction.bouclier && reaction.bouclier.usages !== null && dejaBouclier >= reaction.bouclier.usages) return null;
  if (!paradeRetourneLeCoup({ total: params.total, naturel: params.naturel, critRange: params.critRange, ca: params.ca, bonus: reaction.bonus })) return null;
  await depenserReaction(supabase, cible, combat, params.callerId);
  if (reaction.bouclier && reaction.bouclier.usages !== null) await updateCombatParticipant(supabase, cible.id, { resourcesUsed: { ...utilises, [reaction.bouclier.cle]: dejaBouclier + 1 } as unknown as Json });
  // V4-140 : le sort dure jusqu'au début de son prochain tour (la marque tombe comme l'esquive).
  if (reaction.bouclier) await updateCombatParticipant(supabase, cible.id, { conditions: [...etatsCible, SHIELD_MARKER] as unknown as Json });
  const ca = params.ca + reaction.bonus;
  return {
    fait: reaction.bouclier
      ? `${cible.label} réagit : il lance Bouclier (${reaction.nom}, +${reaction.bonus} à la CA, ${ca}) : le coup est arrêté.`
      : `${cible.label} réagit (${reaction.nom} : +${reaction.bonus} à la CA, ${ca}) : le coup est paré.`,
    ca,
  };
}


/**
 * V4-176 — Détourner l'attaque (chef gobelin) : visé par une attaque du personnage qui le toucherait, il
 * choisit un allié de taille permise à portée (1,5 m sur le plan ; sans plan, un allié dans la même zone que
 * lui), échange sa place avec lui, et l'allié devient la cible. Sa réaction est dépensée. Comme la Parade, le
 * moteur ne la joue que si le coup l'aurait touché (le dé est déjà connu). `null` : rien ne change.
 * Coût : une lecture de la scène, du combat, des fiches (cible et alliés) ; deux écritures de places au plus.
 */
export async function detournerLAttaque(
  supabase: TypedClient,
  params: { campaignId: string; callerId: string; targetId: string }
): Promise<{ fait: string; cible: CombatParticipantRow } | null> {
  const lu = await detournementPossible(supabase, params);
  const cible = lu?.allies[0];
  if (!lu || !cible) return null;
  await echangerPourLeDetournement(supabase, { gobelin: lu.gobelin, cible, combat: lu.combat, callerId: params.callerId });
  return { fait: `${lu.gobelin.label} réagit (${lu.profil.nom}) : ${cible.label} prend sa place et devient la cible de l'attaque.`, cible };
}

/**
 * V4-184 — ce que Détourner l'attaque permet sur cette cible : le PNJ qui la tient (réaction libre ce round, en
 * état de réagir), sa règle, et les alliés qui peuvent prendre sa place (le plus de PV d'abord). Le solo prend le
 * premier ; la table les offre tous au MJ (esquisse A). `null` : pas de détournement possible. Lecture seule.
 */
export async function detournementPossible(
  supabase: TypedClient,
  params: { campaignId: string; targetId: string }
): Promise<{ gobelin: CombatParticipantRow; profil: NonNullable<ReturnType<typeof detournementDe>>; combat: CombatRow; allies: CombatParticipantRow[] } | null> {
  const scene = await getSceneState(supabase, params.campaignId);
  if (!scene?.activeCombatId) return null;
  const [combat, lignes] = await Promise.all([getCombatById(supabase, scene.activeCombatId), listCombatParticipants(supabase, scene.activeCombatId)]);
  if (!combat || combat.status !== "running") return null;
  const gobelin = params.targetId.startsWith("participant:")
    ? lignes.find((p) => p.id === params.targetId.slice("participant:".length))
    : lignes.find((p) => p.entity_id !== null && `entity:${p.entity_id}` === params.targetId);
  if (!gobelin?.entity_id) return null;
  const autres = lignes.filter((l) => l.id !== gobelin.id && l.is_ally === gobelin.is_ally && (l.hp_current ?? 0) > 0 && l.entity_id !== null);
  if (autres.length === 0) return null;
  const blocs = await listBlocksByTypeForEntities(supabase, [...new Set([gobelin.entity_id, ...autres.map((a) => a.entity_id!)])], "statblock");
  const fiches = new Map(blocs.flatMap((b) => {
    const f = zStatblockBlockData.safeParse(b.data);
    return f.success ? [[b.entity_id, f.data] as const] : [];
  }));
  const profil = detournementDe(fiches.get(gobelin.entity_id)?.reactions ?? []);
  if (!profil) return null;
  if (!peutReagir(gobelin, scene, await definitionsDEtatsDeLaCampagne(supabase, params.campaignId)) || !reactionLibreCeRound(usageDe(gobelin), combat.round)) return null;
  const etatsDe = (l: CombatParticipantRow) => (Array.isArray(l.conditions) ? l.conditions.filter((c): c is string => typeof c === "string") : []);
  const place = (l: CombatParticipantRow): Point | null => (l.pos_x !== null && l.pos_y !== null ? { x: Number(l.pos_x), y: Number(l.pos_y) } : null);
  const zoneDe = (l: CombatParticipantRow) => scene.present?.find((x) => x.entityId === l.entity_id)?.zone ?? null;
  const ici = place(gobelin);
  const possibles = alliesDuDetournement(
    profil,
    autres.flatMap((l): { id: string; taille: ReturnType<typeof tailleDeLaLigne>; pv: number; distance: number | null }[] => {
      const la = place(l);
      // Sans plan : seulement un allié dans la même zone que lui (au contact du personnage comme lui).
      if (!ici || !la) return zoneDe(l) !== null && zoneDe(l) === zoneDe(gobelin) ? [{ id: l.id, taille: tailleDeLaLigne(etatsDe(l), fiches.get(l.entity_id!)?.size), pv: l.hp_current ?? 0, distance: null }] : [];
      return [{ id: l.id, taille: tailleDeLaLigne(etatsDe(l), fiches.get(l.entity_id!)?.size), pv: l.hp_current ?? 0, distance: distance(ici, la) }];
    })
  );
  const allies = possibles.flatMap((a) => lignes.filter((l) => l.id === a.id));
  return allies.length > 0 ? { gobelin, profil, combat, allies } : null;
}

/** V4-184 — le détournement joué : la réaction du PNJ dépensée, les deux places échangées sur le plan. */
export async function echangerPourLeDetournement(
  supabase: TypedClient,
  p: { gobelin: CombatParticipantRow; cible: CombatParticipantRow; combat: CombatRow; callerId: string }
): Promise<void> {
  await depenserReaction(supabase, p.gobelin, p.combat, p.callerId);
  const ici = p.gobelin.pos_x !== null && p.gobelin.pos_y !== null ? { x: Number(p.gobelin.pos_x), y: Number(p.gobelin.pos_y) } : null;
  const la = p.cible.pos_x !== null && p.cible.pos_y !== null ? { x: Number(p.cible.pos_x), y: Number(p.cible.pos_y) } : null;
  if (ici && la) {
    await updateCombatParticipant(supabase, p.gobelin.id, { position: la });
    await updateCombatParticipant(supabase, p.cible.id, { position: ici });
  }
}

/**
 * V4-176 — Sanctuaire (posé par un PNJ lanceur, marque `sanctuaire:<lanceur>:<DD>`) : le personnage qui attaque
 * la créature protégée fait d'abord une sauvegarde de Sagesse (d20 du serveur) ; ratée, il perd son attaque
 * (en solo, le dé déjà jeté, il ne peut plus choisir une autre cible). `null` : pas de Sanctuaire, ou réussie
 * sans rien à dire. Coût : une lecture de la scène et des lignes du combat.
 */
export async function sanctuaireContreLePj(
  supabase: TypedClient,
  params: { campaignId: string; targetId: string; actorName: string; /** Lu seulement sous Sanctuaire. */ saveBonus: number | (() => number); /** V4-184 : ce qui est perdu (un sort). */ perte?: string }
): Promise<{ fait: string; perdue: boolean } | null> {
  const scene = await getSceneState(supabase, params.campaignId);
  if (!scene?.activeCombatId) return null;
  const lignes = await listCombatParticipants(supabase, scene.activeCombatId);
  const cible = params.targetId.startsWith("participant:")
    ? lignes.find((p) => p.id === params.targetId.slice("participant:".length))
    : lignes.find((p) => p.entity_id !== null && `entity:${p.entity_id}` === params.targetId);
  const etats = cible && Array.isArray(cible.conditions) ? cible.conditions.filter((c): c is string => typeof c === "string") : [];
  const sanctuaire = sanctuaireDe(etats);
  if (!cible || !sanctuaire) return null;
  const naturel = serverRng.nextInt(20) + 1;
  const total = naturel + (typeof params.saveBonus === "function" ? params.saveBonus() : params.saveBonus);
  const lu = `sauvegarde de Sagesse : ${total} (dé : ${naturel}) contre DD ${sanctuaire.dd}`;
  return total >= sanctuaire.dd
    ? { fait: `Le Sanctuaire ${deNom(cible.label)} ne retient pas ${params.actorName} (${lu}).`, perdue: false }
    : { fait: `Le Sanctuaire ${deNom(cible.label)} retient ${params.actorName} (${lu}) : ${params.perte ?? "l'attaque est perdue"}.`, perdue: true };
}
